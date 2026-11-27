// Lantern Keep: Idle Defense - game controller.
import {
  WISPS, WISP_IDS, SANCTUM, SANCTUM_IDS, sanctumCost, wispLevelCost, WISP_MAX_LEVEL, TIER_DMG, TIER_RATE, LEVEL_DMG,
  WAVES_PER_STAGE, REGIONS, STAGES_PER_REGION, regionOf, regionIndex, ENDLESS_UNLOCK_STAGE, BOSS_FOR_STAGE,
  UNLOCKS, DECK_SIZE, EMPOWER_MAX, ENEMIES, SKILLS,
} from './data.js';
import { Battle, SLOT_COUNT, slotCenter } from './battle.js';
import {
  newSave, migrate, computeMods, battleDeck, unlockedWisps, isWispUnlocked, isFeatureUnlocked,
  canBuySanctum, buySanctum, canLevelWisp, levelWisp, computeOffline, offlineRatePerMin, offlineCapHours,
  ensureDaily, questDef, questReward, addQuestProgress, questDone, LUCKY_CHEST_COOLDOWN, luckyChestReward,
} from './meta.js';
import * as sdk from './sdk.js';
import * as audio from './audio.js';
import { t, setLanguage, getLanguage, detectLanguage, applyDom, onLanguageChange, fmt, fmtDuration, LANGS } from './i18n.js';
import { Renderer, wispIcon, enemyIcon } from './render.js';
import { $, $$, icon, esc, openModal, anyModalOpen, closeAllModals, toast, showScreen, vibrate } from './ui.js';

const VERSION = '1.0.0';
const SAVE_KEY = 'lanternkeep_save_v1';
const FREE_CHEST_COOLDOWN = 60 * 60 * 1000; // when ads are unavailable

let save = newSave();
let screen = 'loading';
let tab = 'play';
let battle = null;
let renderer = null;
let rafId = 0;
let lastFrame = 0;
let acc = 0;
let frameSkip = 0;
let paused = false;
let pendingOffline = null;
let saveTimer = 0;
let hudCache = {};
let resultShown = false;
let tutorialState = null;

// ------------------------------------------------------------------ save
function loadSave() {
  let raw = null;
  try { raw = sdk.storageGet(SAVE_KEY); } catch (e) { raw = null; }
  if (raw) {
    try { save = migrate(JSON.parse(raw)); } catch (e) { console.warn('save corrupt, starting fresh', e); save = newSave(); }
  } else save = newSave();
}
function persist() {
  try { sdk.storageSet(SAVE_KEY, JSON.stringify(save)); } catch (e) { console.warn('save failed', e); }
}
function persistSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(persist, 400); }

// ------------------------------------------------------------------ boot
async function boot() {
  sdk.loadingStart();
  setLoad(20);
  await sdk.initSdk();
  setLoad(45);
  loadSave();
  ensureDaily(save);
  const lang = save.settings.lang || detectLanguage();
  await setLanguage(lang);
  setLoad(80);
  audio.setSfx(save.settings.sfx);
  audio.setMusic(save.settings.music);
  audio.setExternalMute(sdk.platformMuted());
  sdk.on('mute', (m) => audio.setExternalMute(m));
  sdk.on('pause', () => { audio.setExternalMute(true); pauseLoop(true); });
  sdk.on('resume', () => { audio.setExternalMute(sdk.platformMuted()); pauseLoop(false); });

  renderer = new Renderer($('#field'));
  bindStatic();
  pendingOffline = computeOffline(save);
  save.lastSeen = Date.now();
  persist();
  setLoad(100);
  sdk.loadingStop();
  applyDom();
  updateTitleLang();
  showScreen('title'); screen = 'title';
  setInterval(tick1s, 1000);
}
function setLoad(p) { const f = $('#load-fill'); if (f) f.style.width = p + '%'; }

function bindStatic() {
  // Unlock audio on the first touch anywhere (iOS requirement).
  const unlock = () => audio.unlockAudio();
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchend', unlock, { passive: true });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

  $('#btn-start').addEventListener('click', () => {
    audio.unlockAudio(); audio.sfx('tap');
    if (save.tutorial < 99 && save.cleared === 0) startBattle(1, false);
    else goHome();
  });
  $('#btn-title-lang').addEventListener('click', () => {
    const i = LANGS.findIndex((l) => l.id === getLanguage());
    changeLanguage(LANGS[(i + 1) % LANGS.length].id);
  });
  $('#btn-settings').addEventListener('click', () => { audio.sfx('tap'); openSettings(); });
  $('#cur-moon').addEventListener('click', openItemGuide);
  $('#cur-essence').addEventListener('click', openItemGuide);
  $$('.nav-btn').forEach((b) => b.addEventListener('click', () => { audio.sfx('tap'); setTab(b.dataset.tab); }));

  // Battle HUD
  $('#btn-pause').addEventListener('click', () => { audio.sfx('tap'); openPause(); });
  $('#btn-summon').addEventListener('click', onSummon);
  $('#btn-flare').addEventListener('click', () => onSkill('flare'));
  $('#btn-stillness').addEventListener('click', () => onSkill('stillness'));
  $$('.tog[data-tog]').forEach((b) => b.addEventListener('click', () => onToggle(b.dataset.tog)));
  $('#tog-speed').addEventListener('click', () => {
    save.toggles.speed = save.toggles.speed === 1 ? 2 : 1; audio.sfx('tap'); persistSoon(); hudCache = {};
  });
  $('#empower-row').addEventListener('click', (e) => {
    const b = e.target.closest('.emp-btn'); if (!b || !battle) return;
    if (battle.doEmpower(b.dataset.el)) { audio.sfx('upgrade'); vibrate(save.settings.vibrate, 10); } else audio.sfx('error');
    hudCache = {};
  });
  bindFieldInput();

  window.addEventListener('resize', onResize);
  if (window.ResizeObserver) new ResizeObserver(() => onResize()).observe($('#field-wrap'));
  window.addEventListener('orientationchange', () => setTimeout(onResize, 200));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', () => { save.lastSeen = Date.now(); persist(); });
  onLanguageChange(() => { applyDom(); updateTitleLang(); if (screen === 'home') renderHome(); if (screen === 'battle') { buildEmpowerRow(); hudCache = {}; updateTutorial(true); } });
}

function updateTitleLang() { const el = $('#title-lang-name'); if (el) el.textContent = LANGS.find((l) => l.id === getLanguage()).name; }

async function changeLanguage(id) {
  save.settings.lang = id;
  persistSoon();
  await setLanguage(id);
}

function onVisibility() {
  if (document.hidden) {
    save.lastSeen = Date.now();
    persist();
    audio.setHiddenMute(true);
    if (screen === 'battle') pauseLoop(true);
  } else {
    audio.setHiddenMute(false);
    const off = computeOffline(save);
    if (off) pendingOffline = mergeOffline(pendingOffline, off);
    save.lastSeen = Date.now();
    if (screen === 'battle' && !anyModalOpen()) pauseLoop(false);
    if (screen === 'home') maybeShowOffline();
  }
}
function mergeOffline(a, b) { if (!a) return b; return { seconds: a.seconds + b.seconds, moon: a.moon + b.moon, essence: a.essence + b.essence, capped: a.capped || b.capped }; }

function tick1s() {
  if (document.hidden) return;
  save.lastSeen = Date.now();
  if (screen === 'battle' && !paused) save.stats.playSeconds++;
  if (screen === 'home' && tab === 'play') updateChestButton();
  if (Date.now() % 15000 < 1000) persist();
  if (ensureDaily(save) && screen === 'home') renderHome();
}

// ------------------------------------------------------------------ home
function goHome() {
  stopLoop();
  battle = null;
  sdk.gameplayStop();
  showScreen('home'); screen = 'home';
  renderHome();
  maybeShowOffline();
}
function setTab(id) {
  tab = id;
  $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === id));
  $$('.panel-tab').forEach((p) => p.classList.toggle('active', p.id === `tab-${id}`));
  renderHome();
  const p = $(`#tab-${id}`); if (p) p.scrollTop = 0;
}
function renderHome() {
  renderCurrencies();
  if (tab === 'play') renderPlay();
  else if (tab === 'wisps') renderWisps();
  else if (tab === 'sanctum') renderSanctum();
  else if (tab === 'quests') renderQuests();
  updateNavDots();
}
function renderCurrencies(bump) {
  const m = $('#cur-moon'), e = $('#cur-essence');
  m.querySelector('b').textContent = fmt(save.moon);
  e.querySelector('b').textContent = fmt(save.essence);
  if (bump) { [m, e].forEach((x) => { x.classList.remove('bump'); void x.offsetWidth; x.classList.add('bump'); }); }
}
function updateNavDots() {
  const wispDot = unlockedWisps(save).some((id) => canLevelWisp(save, id));
  const sancDot = SANCTUM_IDS.some((id) => canBuySanctum(save, id));
  const questDot = save.daily.ids.some((id) => questDone(save, id) && !save.daily.claimed[id]);
  $('.nav-btn[data-tab="wisps"]').classList.toggle('notify', wispDot);
  $('.nav-btn[data-tab="sanctum"]').classList.toggle('notify', sancDot);
  $('.nav-btn[data-tab="quests"]').classList.toggle('notify', questDot);
}

function regionName(stage) {
  const ri = regionIndex(stage);
  if (ri < REGIONS.length) return t(`region.${REGIONS[ri].id}.name`);
  return t('region.eternal.name', { n: ri - REGIONS.length + 1 });
}
function stageLabel(stage) {
  const sub = ((stage - 1) % STAGES_PER_REGION) + 1;
  return t('stage.label', { n: stage, sub });
}

function renderPlay() {
  const p = $('#tab-play');
  const maxStage = save.cleared + 1;
  const st = save.stage;
  const reg = regionOf(st);
  const boss = BOSS_FOR_STAGE(st);
  const cleared = st <= save.cleared;
  const ri = regionIndex(st);
  const regionDesc = ri < REGIONS.length ? t(`region.${reg.id}.desc`) : t('region.eternal.desc');
  const endlessOpen = save.cleared >= ENDLESS_UNLOCK_STAGE;
  const rate = offlineRatePerMin(save);
  p.innerHTML = `
    <div class="card stage-card">
      <div class="stage-art" style="background: radial-gradient(80% 90% at 50% 100%, ${reg.accent}44, transparent 70%), linear-gradient(180deg, ${reg.sky[0]}, ${reg.sky[1]})">
        <div class="stage-region">${esc(regionName(st))}</div>
        <img class="stage-boss" src="${enemyIcon(boss, 192)}" alt="">
      </div>
      <div class="stage-info">
        <div class="stage-nav">
          <button class="btn-icon" id="st-prev" ${st <= 1 ? 'disabled' : ''} aria-label="${esc(t('common.prev'))}">${icon('left')}</button>
          <div class="stage-name">
            <h2>${esc(stageLabel(st))}</h2>
            <p>${cleared ? `<span class="badge green">${icon('check')} ${esc(t('stage.cleared'))}</span>` : `<span class="badge gold">${esc(t('stage.new'))}</span>`}
              <span class="badge">${icon('skull')} ${esc(t(`enemy.${boss}.name`))}</span></p>
          </div>
          <button class="btn-icon" id="st-next" ${st >= maxStage ? 'disabled' : ''} aria-label="${esc(t('common.next'))}">${icon('right')}</button>
        </div>
        <p class="muted small center" style="margin:10px 0 0">${esc(regionDesc)}</p>
        <button class="btn btn-gold btn-xl btn-block play-btn" id="btn-play">${icon('play')}<span>${esc(t('home.play'))}</span></button>
        <p class="muted small center" style="margin:8px 0 0">${esc(t('home.waves', { n: WAVES_PER_STAGE }))}</p>
      </div>
    </div>
    <div class="card endless-card" id="endless-card" style="${endlessOpen ? '' : 'opacity:.6'}">
      <div class="big-ic">${icon(endlessOpen ? 'infinity' : 'lock')}</div>
      <div class="grow">
        <div class="up-name">${esc(t('endless.title'))}</div>
        <div class="up-desc">${esc(endlessOpen ? t('endless.desc', { best: save.endlessBest }) : t('endless.locked', { n: ENDLESS_UNLOCK_STAGE }))}</div>
      </div>
      ${endlessOpen ? `<button class="btn btn-violet" id="btn-endless" style="min-width:84px">${icon('play')}</button>` : ''}
    </div>
    <div class="card row chest-card">
      <svg class="ic-lg"><use href="#i-chest"/></svg>
      <div class="grow">
        <div class="up-name">${esc(t('chest.title'))}</div>
        <div class="up-desc">${esc(t('chest.desc'))}</div>
      </div>
      <button class="btn btn-green" id="btn-chest" style="min-width:104px;padding:0 10px"></button>
    </div>
    <div class="card row idle-card">
      <svg class="ic-lg"><use href="#i-lantern"/></svg>
      <div class="grow">
        <div class="up-name">${esc(t('idle.title'))}</div>
        <div class="up-desc">${esc(t('idle.desc', { rate: fmt(rate * 60), cap: offlineCapHours(save) }))}</div>
      </div>
    </div>`;
  $('#st-prev', p).addEventListener('click', () => { if (save.stage > 1) { save.stage--; audio.sfx('tap'); renderPlay(); } });
  $('#st-next', p).addEventListener('click', () => { if (save.stage < maxStage) { save.stage++; audio.sfx('tap'); renderPlay(); } });
  $('#btn-play', p).addEventListener('click', () => { audio.sfx('tap'); startBattle(save.stage, false); });
  if (endlessOpen) $('#btn-endless', p).addEventListener('click', () => { audio.sfx('tap'); startBattle(Math.max(1, save.cleared - 2), true); });
  $('#btn-chest', p).addEventListener('click', onChest);
  updateChestButton();
}

function chestReadyIn() {
  const cd = sdk.adsSupported() ? LUCKY_CHEST_COOLDOWN : FREE_CHEST_COOLDOWN;
  return Math.max(0, (save.luckyChestAt || 0) + cd - Date.now());
}
function updateChestButton() {
  const b = $('#btn-chest'); if (!b) return;
  const left = chestReadyIn();
  if (left > 0) { b.disabled = true; b.classList.add('disabled'); b.innerHTML = `<span>${esc(fmtDuration(left / 1000))}</span>`; }
  else {
    b.disabled = false; b.classList.remove('disabled');
    b.innerHTML = sdk.adsSupported() ? `${icon('ad', 'ic ad-ic')}<span>${esc(t('chest.open'))}</span>` : `<span>${esc(t('chest.openFree'))}</span>`;
  }
}
async function onChest() {
  if (chestReadyIn() > 0) return;
  audio.sfx('tap');
  if (sdk.adsSupported()) {
    const res = await sdk.showRewarded();
    if (!res.ok) { toast(t('ads.unavailable'), 'bad'); return; }
  }
  const r = luckyChestReward(save);
  save.luckyChestAt = Date.now();
  grant(r);
  persist();
  showRewardModal(t('chest.title'), r);
  renderHome();
}

function wispStatsLine(id) {
  const lv = save.wispLevels[id];
  const def = WISPS[id];
  const mods = computeMods(save);
  const dps = def.dmg * LEVEL_DMG(lv) * mods.dmgMult * def.rate * mods.rateMult;
  return t('wisp.stats', { dmg: fmt(def.dmg * LEVEL_DMG(lv) * mods.dmgMult), rate: (def.rate * mods.rateMult).toFixed(1), dps: fmt(dps) });
}

function renderWisps() {
  const p = $('#tab-wisps');
  const deck = battleDeck(save);
  let html = `<div class="section-title">${esc(t('wisps.deck', { n: DECK_SIZE }))}</div>
    <div class="deck">${Array.from({ length: DECK_SIZE }, (_, i) => `<div class="deck-slot">${deck[i] ? `<img src="${wispIcon(deck[i], 1, 96)}" alt="">` : ''}</div>`).join('')}</div>
    <p class="muted small" style="margin:8px 4px 0">${esc(t('wisps.deckHint'))}</p>
    <div class="section-title">${esc(t('wisps.collection'))}</div><div class="wisp-list">`;
  for (const id of WISP_IDS) {
    const un = isWispUnlocked(save, id);
    const lv = save.wispLevels[id];
    const inDeck = deck.includes(id);
    const c = wispLevelCost(lv);
    const maxed = lv >= WISP_MAX_LEVEL;
    html += `<div class="wisp-card ${inDeck ? 'in-deck' : ''} ${un ? '' : 'locked'}" data-id="${id}">
      <div class="w-icon"><img src="${wispIcon(id, un ? Math.min(7, 1 + Math.floor(lv / 8)) : 1, 144)}" alt=""></div>
      <div class="grow">
        <div class="w-name">${esc(t(`wisp.${id}.name`))} ${un ? `<span class="badge gold">${esc(t('common.lv', { n: lv }))}</span>` : ''}</div>
        <div class="w-desc">${esc(t(`wisp.${id}.desc`))}</div>
        ${un ? `<div class="w-stats">${esc(wispStatsLine(id))}</div>` : `<div class="w-stats">${icon('lock')} ${esc(t('wisps.unlockAt', { n: WISPS[id].unlock }))}</div>`}
      </div>
      ${un ? `<div class="w-actions">
        <button class="btn ${canLevelWisp(save, id) ? 'btn-green' : 'btn-ghost'}" data-act="level" ${maxed ? 'disabled' : ''}>
          ${maxed ? esc(t('common.max')) : `<span class="cost ${save.essence >= c.essence ? '' : 'no'}">${icon('essence')}${fmt(c.essence)}</span><span class="cost ${save.moon >= c.moon ? '' : 'no'}">${icon('moon')}${fmt(c.moon)}</span>`}
        </button>
        <button class="btn btn-ghost" data-act="deck">${esc(inDeck ? t('wisps.remove') : t('wisps.add'))}</button>
      </div>` : ''}
    </div>`;
  }
  html += '</div>';
  html += `<div class="section-title">${esc(t('wisps.skills'))}</div><div class="wisp-list">`;
  for (const [id, ic] of [['flare', 'flare'], ['stillness', 'still']]) {
    const lockedAt = SKILLS[id].unlock;
    const un = save.cleared >= lockedAt;
    html += `<div class="wisp-card ${un ? '' : 'locked'}"><div class="w-icon">${icon(ic, 'ic')}</div>
      <div class="grow"><div class="w-name">${esc(t(`skill.${id}.name`))}</div><div class="w-desc">${esc(t(`skill.${id}.desc`))}</div>
      ${un ? '' : `<div class="w-stats">${icon('lock')} ${esc(t('battle.unlockAfter', { n: lockedAt }))}</div>`}</div></div>`;
  }
  html += '</div>';
  p.innerHTML = html;
  p.querySelectorAll('.wisp-card[data-id]').forEach((card) => {
    const id = card.dataset.id;
    card.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (b.dataset.act === 'level') {
        if (levelWisp(save, id)) { audio.sfx('upgrade'); vibrate(save.settings.vibrate); persistSoon(); renderHome(); }
        else { audio.sfx('error'); toast(t('common.notEnough'), 'bad'); }
      } else toggleDeck(id);
    }));
  });
}
function toggleDeck(id) {
  const deck = battleDeck(save);
  if (deck.includes(id)) {
    if (deck.length <= 3) { toast(t('wisps.minDeck'), 'bad'); audio.sfx('error'); return; }
    save.deck = deck.filter((x) => x !== id);
  } else {
    if (deck.length >= DECK_SIZE) { toast(t('wisps.deckFull'), 'bad'); audio.sfx('error'); return; }
    save.deck = [...deck, id];
  }
  // Mark the deck as explicitly chosen so auto-fill does not re-add removed wisps.
  save.deckLocked = true;
  audio.sfx('tap'); persistSoon(); renderHome();
}

const SANCTUM_ICON = {
  might: ['sword', '#ff6b6b'], haste: ['haste', '#ffe14d'], fortune: ['bag', '#ffcf5a'], bulwark: ['shield', '#5ed0ff'],
  headstart: ['sun', '#ff9d2e'], thrift: ['tag', '#58e09a'], precision: ['target', '#ff7dd9'], moonlight: ['sparkle', '#fff3d6'], dreaming: ['cloud', '#b18cff'],
};
function sanctumValue(id, lv) {
  const d = SANCTUM[id];
  switch (id) {
    case 'might': return '×' + fmtMult(Math.pow(1 + d.per, lv));
    case 'haste': case 'fortune': case 'moonlight': return '+' + Math.round(d.per * lv * 100) + '%';
    case 'thrift': return '-' + Math.round(d.per * lv * 100) + '%';
    case 'precision': return Math.round((0.05 + d.per * lv) * 100) + '%';
    case 'bulwark': return String(20 + d.per * lv);
    case 'headstart': return String(40 + d.per * lv);
    case 'dreaming': return t('time.h', { h: 4 + d.per * lv });
    default: return String(lv);
  }
}
function fmtMult(v) { return v >= 1000 ? fmt(v) : v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2); }

function renderSanctum() {
  const p = $('#tab-sanctum');
  let html = `<p class="muted small" style="margin:6px 4px 10px">${esc(t('sanctum.intro'))}</p><div class="up-list">`;
  for (const id of SANCTUM_IDS) {
    const lv = save.sanctum[id];
    const max = lv >= SANCTUM[id].max;
    const cost = sanctumCost(id, lv);
    const [ic, col] = SANCTUM_ICON[id];
    html += `<div class="up-card">
      <div class="up-ic" style="background:${col}26;color:${col}">${icon(ic)}</div>
      <div class="grow">
        <div class="up-name">${esc(t(`sanctum.${id}.name`))}</div>
        <div class="up-desc">${esc(t(`sanctum.${id}.desc`))}</div>
        <div class="up-lv">${esc(t('common.lv', { n: lv }))} · ${esc(sanctumValue(id, lv))}${max ? '' : ` → ${esc(sanctumValue(id, lv + 1))}`}</div>
      </div>
      <button class="btn ${canBuySanctum(save, id) ? 'btn-gold' : 'btn-ghost'}" data-id="${id}" ${max ? 'disabled' : ''}>
        ${max ? esc(t('common.max')) : `<span>${esc(t('common.upgrade'))}</span><span class="cost ${save.moon >= cost ? '' : 'no'}">${icon('moon')}${fmt(cost)}</span>`}
      </button>
    </div>`;
  }
  html += '</div>';
  p.innerHTML = html;
  p.querySelectorAll('.up-card .btn').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.id;
    if (buySanctum(save, id)) { audio.sfx('upgrade'); vibrate(save.settings.vibrate); persistSoon(); const st = p.scrollTop; renderHome(); p.scrollTop = st; }
    else { audio.sfx('error'); toast(t('common.notEnough'), 'bad'); }
  }));
}

function renderQuests() {
  const p = $('#tab-quests');
  ensureDaily(save);
  let html = `<div class="section-title">${esc(t('quests.daily'))}</div>`;
  for (const id of save.daily.ids) {
    const q = questDef(id);
    const prog = Math.min(q.target, save.daily.progress[id] || 0);
    const done = prog >= q.target;
    const claimed = !!save.daily.claimed[id];
    const r = questReward(save, id);
    html += `<div class="quest">
      <div class="grow">
        <div class="quest-title">${esc(t(`quest.${id}`, { n: q.target }))}</div>
        <div class="progress"><div style="width:${(prog / q.target) * 100}%"></div></div>
        <div class="progress-label">${fmt(prog)} / ${fmt(q.target)}</div>
      </div>
      <button class="btn ${done && !claimed ? 'btn-gold' : 'btn-ghost'}" data-q="${id}" ${claimed || !done ? 'disabled' : ''}>
        ${claimed ? icon('check') : `<span>${esc(t('common.claim'))}</span><span class="cost">${r.moon ? icon('moon') + fmt(r.moon) : icon('essence') + fmt(r.essence)}</span>`}
      </button>
    </div>`;
  }
  html += `<p class="muted small center">${esc(t('quests.reset'))}</p>`;
  // Bestiary
  html += `<div class="section-title">${esc(t('bestiary.title'))}</div><div class="wisp-list">`;
  for (const id of Object.keys(ENEMIES)) {
    html += `<div class="wisp-card"><div class="w-icon"><img src="${enemyIcon(id, 144)}" alt=""></div>
      <div class="grow"><div class="w-name">${esc(t(`enemy.${id}.name`))} ${ENEMIES[id].boss ? `<span class="badge">${icon('skull')} ${esc(t('bestiary.boss'))}</span>` : ''}</div>
      <div class="w-desc">${esc(t(`enemy.${id}.desc`))}</div></div></div>`;
  }
  html += '</div>';
  // Stats
  html += `<div class="section-title">${esc(t('stats.title'))}</div><div class="stats-grid">
    <div class="stat"><b>${save.cleared}</b><span>${esc(t('stats.cleared'))}</span></div>
    <div class="stat"><b>${save.endlessBest}</b><span>${esc(t('stats.endless'))}</span></div>
    <div class="stat"><b>${fmt(save.stats.kills)}</b><span>${esc(t('stats.kills'))}</span></div>
    <div class="stat"><b>${fmt(save.stats.runs)}</b><span>${esc(t('stats.runs'))}</span></div>
  </div>`;
  p.innerHTML = html;
  p.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.q;
    if (!questDone(save, id) || save.daily.claimed[id]) return;
    save.daily.claimed[id] = true;
    const r = questReward(save, id);
    grant(r); audio.sfx('reward'); persist();
    toast(t('quests.claimed'), 'good');
    renderHome(); renderCurrencies(true);
  }));
}

function grant(r) {
  save.moon += r.moon || 0;
  save.essence += r.essence || 0;
}

function rewardHtml(r, cls = 'pop') {
  return `<div class="reward-row">
    ${r.moon ? `<div class="reward ${cls}">${icon('moon')}<span>${fmt(r.moon)}</span></div>` : ''}
    ${r.essence ? `<div class="reward ${cls}" style="animation-delay:.12s">${icon('essence')}<span>${fmt(r.essence)}</span></div>` : ''}
  </div>`;
}
function showRewardModal(title, r) {
  audio.sfx('reward');
  const m = openModal(`<h2 class="win">${esc(title)}</h2>${rewardHtml(r)}<div class="btn-col"><button class="btn btn-gold btn-block" data-close>${esc(t('common.great'))}</button></div>`, { center: true, dismissable: true });
  m.onClose = () => renderCurrencies(true);
}

function maybeShowOffline() {
  if (!pendingOffline || anyModalOpen()) return;
  const off = pendingOffline; pendingOffline = null;
  save.lastSeen = Date.now();
  const ads = sdk.adsSupported();
  const m = openModal(`
    <h2>${esc(t('offline.title'))}</h2>
    <p>${esc(t('offline.desc', { time: fmtDuration(off.seconds) }))}</p>
    ${off.capped ? `<p class="small">${esc(t('offline.capped', { h: offlineCapHours(save) }))}</p>` : ''}
    ${rewardHtml(off)}
    <div class="btn-col">
      ${ads ? `<button class="btn btn-green btn-block" id="off-x2">${icon('ad', 'ic ad-ic')}<span>${esc(t('offline.double'))}</span></button>` : ''}
      <button class="btn ${ads ? 'btn-ghost' : 'btn-gold'} btn-block" id="off-claim">${esc(t('common.claim'))}</button>
    </div>`, { center: true });
  const claim = (mult) => { grant({ moon: off.moon * mult, essence: off.essence * mult }); persist(); audio.sfx('reward'); m.close(); renderHome(); renderCurrencies(true); };
  $('#off-claim', m.el).addEventListener('click', () => claim(1));
  if (ads) $('#off-x2', m.el).addEventListener('click', async () => {
    const res = await sdk.showRewarded();
    if (res.ok) claim(2); else toast(t('ads.unavailable'), 'bad');
  });
}

function openItemGuide() {
  audio.sfx('tap');
  const item = (id, ic) => `<div class="up-card" style="margin-bottom:10px"><div class="up-ic" style="background:#ffffff14">${icon(ic)}</div>
    <div class="grow"><div class="up-name">${esc(t(`item.${id}.name`))}</div><div class="up-desc">${esc(t(`item.${id}.desc`))}</div></div></div>`;
  openModal(`<h2>${esc(t('item.guide'))}</h2>${item('moon', 'moon')}${item('essence', 'essence')}${item('ember', 'ember')}
    <div class="btn-col"><button class="btn btn-gold btn-block" data-close>${esc(t('common.close'))}</button></div>`, { center: true, dismissable: true });
}

// ------------------------------------------------------------------ settings
function openSettings() {
  const s = save.settings;
  const row = (id, ic, key) => `<div class="setting">${icon(ic)}<div class="grow">${esc(t(key))}</div><button class="switch ${s[id] ? 'on' : ''}" data-set="${id}" aria-label="${esc(t(key))}"></button></div>`;
  const m = openModal(`
    <h2>${esc(t('settings.title'))}</h2>
    <div class="setting">${icon('globe')}<div class="grow">${esc(t('settings.language'))}</div>
      <div class="lang-row">${LANGS.map((l) => `<button class="lang-btn ${l.id === getLanguage() ? 'on' : ''}" data-lang="${l.id}">${esc(l.name)}</button>`).join('')}</div></div>
    ${row('sfx', 'sound', 'settings.sfx')}
    ${row('music', 'music', 'settings.music')}
    ${row('vibrate', 'vibrate', 'settings.vibrate')}
    ${row('saver', 'battery', 'settings.saver')}
    ${row('dmgNumbers', 'number', 'settings.dmgNumbers')}
    <p class="small" style="text-align:left">${esc(t('settings.saverHint'))}</p>
    <div class="btn-col">
      <button class="btn btn-gold btn-block" data-close>${esc(t('common.close'))}</button>
      <button class="btn btn-ghost btn-block" id="btn-reset" style="min-height:44px;font-size:14px">${esc(t('settings.reset'))}</button>
    </div>
    <div class="version">Lantern Keep v${VERSION}${sdk.isCrazyGames() ? ' · CrazyGames' : ''}</div>`, { center: true, dismissable: true, closeButton: true });
  m.el.addEventListener('click', async (e) => {
    const sw = e.target.closest('[data-set]');
    if (sw) {
      const k = sw.dataset.set; s[k] = !s[k]; sw.classList.toggle('on', s[k]);
      audio.setSfx(s.sfx); audio.setMusic(s.music);
      if (k === 'saver') onResize();
      if (renderer) renderer.dmgNumbers = s.dmgNumbers;
      if (k === 'vibrate') vibrate(s.vibrate, 30);
      audio.sfx('tap'); persistSoon();
      return;
    }
    const lb = e.target.closest('[data-lang]');
    if (lb) { await changeLanguage(lb.dataset.lang); m.close(); openSettings(); return; }
    if (e.target.closest('#btn-reset')) confirmReset();
  });
}
function confirmReset() {
  const m = openModal(`<h2 class="lose">${esc(t('reset.title'))}</h2><p>${esc(t('reset.desc'))}</p>
    <div class="btn-col"><button class="btn btn-red btn-block" id="rs-yes">${esc(t('reset.confirm'))}</button><button class="btn btn-ghost btn-block" data-close>${esc(t('common.cancel'))}</button></div>`, { center: true });
  $('#rs-yes', m.el).addEventListener('click', () => {
    const lang = save.settings.lang;
    sdk.storageRemove(SAVE_KEY);
    save = newSave(); save.settings.lang = lang; persist();
    closeAllModals(); toast(t('reset.done'));
    goHome();
  });
}

// ------------------------------------------------------------------ battle
function startBattle(stage, endless) {
  closeAllModals();
  const mods = computeMods(save);
  battle = new Battle({ stage, endless, deck: battleDeck(save), mods });
  if (save.tutorial < 99) { battle.waveGap = 6; battle.forceEls = ['ember', 'ember', 'gale', 'frost', 'gale']; }
  applyAutoToggles();
  showScreen('battle'); screen = 'battle';
  resultShown = false;
  renderer.clearFx();
  renderer.dmgNumbers = save.settings.dmgNumbers;
  buildEmpowerRow();
  onResize();
  hudCache = {};
  $('#hud-stage').textContent = endless ? t('endless.title') : `${stageLabel(stage)} · ${regionName(stage)}`;
  tutorialState = save.tutorial < 99 ? { step: 0, t: 0 } : null;
  updateTutorial(true);
  sdk.gameplayStart();
  paused = false;
  startLoop();
}
function applyAutoToggles() {
  if (!battle) return;
  const u = battle.mods.unlocked;
  battle.auto.summon = u.autoSummon && save.toggles.autoSummon;
  battle.auto.merge = u.autoMerge && save.toggles.autoMerge;
  battle.auto.cast = u.autoCast && save.toggles.autoCast;
}

function buildEmpowerRow() {
  if (!battle) return;
  $('#empower-row').innerHTML = battle.deck.map((el) => `<button class="emp-btn" data-el="${el}" aria-label="${esc(t('battle.empower', { name: t(`wisp.${el}.name`) }))}">
    <img src="${wispIcon(el, 1, 80)}" alt=""><span class="emp-lv"></span><span class="cost">${icon('ember')}<b></b></span></button>`).join('');
}

function onSummon() {
  if (!battle) return;
  const slot = battle.summon();
  if (slot < 0) {
    audio.sfx('error');
    toast(battle.emptySlots().length === 0 ? t('battle.boardFull') : t('battle.needEmbers'), 'bad');
  }
}
function onSkill(id) {
  if (!battle) return;
  if (id === 'stillness' && !battle.mods.unlocked.stillness) { toast(t('battle.unlockAfter', { n: UNLOCKS.stillness }), 'bad'); return; }
  if (!battle.useSkill(id)) audio.sfx('error'); else vibrate(save.settings.vibrate, 25);
}
function onToggle(key) {
  if (!battle) return;
  const map = { autoSummon: 'autoSummon', autoMerge: 'autoMerge', autoCast: 'autoCast' };
  const f = map[key];
  if (!battle.mods.unlocked[f]) { audio.sfx('error'); toast(t('battle.unlockAfter', { n: UNLOCKS[f] }), 'bad'); return; }
  save.toggles[key] = !save.toggles[key];
  applyAutoToggles(); audio.sfx('tap'); persistSoon(); hudCache = {};
}

// --- field input (drag to merge) ---
function bindFieldInput() {
  const cv = $('#field');
  let down = null;
  cv.addEventListener('pointerdown', (e) => {
    if (!battle || battle.over || paused) return;
    const p = renderer.toLogical(e.clientX, e.clientY);
    const s = renderer.slotAt(p);
    if (s >= 0 && battle.slots[s]) {
      down = { slot: s, x0: p.x, y0: p.y, moved: false, id: e.pointerId };
      renderer.drag = { slot: s, x: p.x, y: p.y };
      renderer.highlight = s;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    e.preventDefault();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!down || e.pointerId !== down.id) return;
    const p = renderer.toLogical(e.clientX, e.clientY);
    if (Math.hypot(p.x - down.x0, p.y - down.y0) > 8) down.moved = true;
    renderer.drag.x = p.x; renderer.drag.y = p.y;
    // Use the point above the finger so the wisp isn't hidden by it.
    renderer.highlight = renderer.slotAt({ x: p.x, y: p.y - 18 });
    if (renderer.highlight < 0) renderer.highlight = renderer.slotAt(p);
    e.preventDefault();
  });
  const end = (e) => {
    if (!down || e.pointerId !== down.id) return;
    const from = down.slot;
    const target = renderer.highlight;
    if (battle && down.moved && target >= 0 && target !== from && battle.slots[from]) {
      const act = battle.drop(from, target);
      if (act === 'merge') { vibrate(save.settings.vibrate, 18); }
      else audio.sfx('tap');
    } else if (battle && !down.moved && battle.slots[from]) {
      const w = battle.slots[from];
      const dps = battle.wispDamage(w) * battle.wispRate(w);
      toast(t('battle.wispInfo', { name: t(`wisp.${w.el}.name`), tier: w.tier, dps: fmt(dps) }));
    }
    down = null; renderer.drag = null; renderer.highlight = -1;
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
}

// --- loop ---
function startLoop() { stopLoop(); lastFrame = performance.now(); acc = 0; rafId = requestAnimationFrame(frame); }
function stopLoop() { if (rafId) cancelAnimationFrame(rafId); rafId = 0; }
function pauseLoop(v) {
  if (screen !== 'battle') return;
  paused = v;
  if (v) { stopLoop(); sdk.gameplayStop(); }
  else if (!rafId && battle && !resultShown) { sdk.gameplayStart(); startLoop(); }
}

const STEP = 1 / 30;
function frame(now) {
  rafId = requestAnimationFrame(frame);
  let dt = (now - lastFrame) / 1000;
  lastFrame = now;
  if (dt > 0.25) dt = 0.25;
  if (!battle) return;
  if (save.settings.saver && (frameSkip = (frameSkip + 1) % 2) === 1) { acc += dt * save.toggles.speed; return; }
  if (!paused) {
    acc += dt * save.toggles.speed;
    let n = 0;
    while (acc >= STEP && n < 12) { battle.step(STEP); acc -= STEP; n++; }
    if (n >= 12) acc = 0;
  }
  const evs = battle.events;
  handleEvents(evs);
  renderer.consume(evs);
  evs.length = 0;
  renderer.draw(battle, save.settings.saver ? dt * 2 : dt);
  updateHud();
  if (tutorialState) updateTutorial(false, dt);
  if (battle.over && !resultShown) onBattleOver();
}

function handleEvents(evs) {
  for (const ev of evs) {
    switch (ev.t) {
      case 'shoot': audio.sfx('shoot'); break;
      case 'hit': audio.sfx('hit'); break;
      case 'boom': audio.sfx('boom'); break;
      case 'bolt': audio.sfx('bolt'); break;
      case 'kill':
        audio.sfx(ev.boss ? 'boom' : 'kill');
        save.stats.kills++; addQuestProgress(save, 'kills', 1);
        if (ev.boss) addQuestProgress(save, 'boss', 1);
        break;
      case 'merge': audio.sfx('merge', ev.tier); addQuestProgress(save, 'merges', 1); if (tutorialState && tutorialState.step <= 1) { tutorialState.step = 2; tutorialState.t = 0; updateTutorial(true); } break;
      case 'summon': audio.sfx('summon'); addQuestProgress(save, 'summons', 1); break;
      case 'wave':
        audio.sfx('wave');
        if (ev.wave > 1) addQuestProgress(save, 'waves', 1);
        showBanner(battle.endless ? t('battle.wave', { n: ev.wave }) : t('battle.waveOf', { n: ev.wave, total: WAVES_PER_STAGE }), '');
        break;
      case 'boss': audio.sfx('boss'); showBanner(t('battle.bossIncoming'), 'boss', t(`enemy.${ev.type}.name`)); break;
      case 'flare': audio.sfx('flare'); addQuestProgress(save, 'flares', 1); break;
      case 'stillness': audio.sfx('still'); break;
      case 'leak': audio.sfx('leak'); vibrate(save.settings.vibrate, ev.dmg > 1 ? 60 : 15); { const hb = $('.hp-box'); hb.classList.remove('hurt'); void hb.offsetWidth; hb.classList.add('hurt'); } break;
      case 'empower': break;
      default: break;
    }
  }
}

function showBanner(text, cls, sub) {
  const b = $('#banner');
  b.className = 'banner';
  b.innerHTML = esc(text) + (sub ? `<small>${esc(sub)}</small>` : '');
  void b.offsetWidth;
  b.className = `banner show ${cls}`;
}

function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; const el = document.getElementById(id); if (el) el.textContent = v; } }
function updateHud() {
  const b = battle;
  setText('hud-wave', b.endless ? t('battle.wave', { n: Math.max(1, b.wave) }) : t('battle.waveOf', { n: Math.max(1, b.wave), total: WAVES_PER_STAGE }));
  setText('hud-hp', `${Math.ceil(b.hp)}/${b.maxHp}`);
  const hpw = (b.hp / b.maxHp * 100).toFixed(1) + '%';
  if (hudCache.hpw !== hpw) { hudCache.hpw = hpw; $('#hud-hp-fill').style.width = hpw; }
  setText('hud-embers', fmt(b.embers));
  setText('summon-cost', fmt(b.summonCost()));
  const can = b.canSummon();
  if (hudCache.can !== can) { hudCache.can = can; $('#btn-summon').classList.toggle('off', !can); }
  for (const id of ['flare', 'stillness']) {
    const btn = document.getElementById(`btn-${id}`);
    const locked = id === 'stillness' && !b.mods.unlocked.stillness;
    const cd = b.skillCd[id];
    const key = `${locked}|${Math.ceil(cd)}`;
    if (hudCache['sk' + id] === key) continue;
    hudCache['sk' + id] = key;
    btn.classList.toggle('locked', locked);
    btn.classList.toggle('ready', !locked && cd <= 0);
    const cdEl = btn.querySelector('.cd');
    const total = SKILLS[id].cd;
    cdEl.style.height = locked ? '0%' : `${Math.min(100, (cd / total) * 100)}%`;
    let num = btn.querySelector('.cd-num');
    if (!num) { num = document.createElement('span'); num.className = 'cd-num'; btn.appendChild(num); }
    num.textContent = !locked && cd > 0 ? String(Math.ceil(cd)) : '';
  }
  for (const btn of $('#empower-row').children) {
    const el = btn.dataset.el;
    const lv = b.empower[el];
    const key = `${lv}|${b.canEmpower(el)}|${b.embers >= b.empowerCost(el)}`;
    if (hudCache['e' + el] === key) continue;
    hudCache['e' + el] = key;
    btn.querySelector('.emp-lv').textContent = lv > 0 ? `+${lv}` : '';
    const max = lv >= EMPOWER_MAX;
    btn.classList.toggle('max', max);
    btn.classList.toggle('ok', b.canEmpower(el));
    btn.querySelector('.cost').innerHTML = max ? esc(t('common.max')) : `${icon('ember')}<b>${fmt(b.empowerCost(el))}</b>`;
  }
  const togKey = `${b.auto.summon}${b.auto.merge}${b.auto.cast}${save.toggles.speed}${b.mods.unlocked.autoSummon}${b.mods.unlocked.autoMerge}${b.mods.unlocked.autoCast}`;
  if (hudCache.tog !== togKey) {
    hudCache.tog = togKey;
    const set = (id, on, unlocked) => { const el = document.getElementById(id); el.classList.toggle('on', on); el.classList.toggle('locked', !unlocked); };
    set('tog-summon', b.auto.summon, b.mods.unlocked.autoSummon);
    set('tog-merge', b.auto.merge, b.mods.unlocked.autoMerge);
    set('tog-cast', b.auto.cast, b.mods.unlocked.autoCast);
    set('tog-speed', save.toggles.speed > 1, true);
    $('#speed-label').textContent = `x${save.toggles.speed}`;
  }
}

// --- tutorial ---
function findMergePair() {
  for (let i = 0; i < SLOT_COUNT; i++) for (let j = i + 1; j < SLOT_COUNT; j++) if (battle.canMerge(i, j)) return [i, j];
  return null;
}
function updateTutorial(force, dt = 0) {
  const box = $('#tutorial');
  if (!tutorialState || !battle) { box.classList.add('hidden'); return; }
  const ts = tutorialState;
  ts.t += dt;
  const text = box.querySelector('.tut-text');
  const hand = box.querySelector('.tut-hand');
  let arrow = box.querySelector('.tut-arrow');
  if (!arrow) { arrow = document.createElement('div'); arrow.className = 'tut-arrow'; arrow.textContent = '▼'; box.appendChild(arrow); }
  box.classList.remove('hidden');
  if (ts.step === 0) {
    const pair = battle.stats.summons >= 2 ? findMergePair() : null;
    if (pair) { ts.step = 1; ts.pair = pair; ts.t = 0; force = true; }
    else {
      const key = battle.stats.summons >= 2 ? 'tutorial.summonMore' : 'tutorial.summon';
      if (force || text.dataset.k !== key) { text.dataset.k = key; text.textContent = t(key); }
      hand.style.display = 'none'; arrow.style.display = '';
      return;
    }
  }
  if (ts.step === 1) {
    arrow.style.display = 'none';
    if (force || text.dataset.k !== 'tutorial.merge') { text.dataset.k = 'tutorial.merge'; text.textContent = t('tutorial.merge'); }
    if (!ts.pair || !battle.canMerge(ts.pair[0], ts.pair[1])) { ts.pair = findMergePair(); if (!ts.pair) { ts.step = 0; return; } }
    // Animate hand from A to B
    const a = slotCenter(ts.pair[0]), bb = slotCenter(ts.pair[1]);
    const k = (ts.t % 1.6) / 1.2;
    const e = Math.min(1, k);
    const x = a.x + (bb.x - a.x) * e, y = a.y + (bb.y - a.y) * e;
    hand.style.display = '';
    hand.style.left = (renderer.ox + x * renderer.scale) + 'px';
    hand.style.top = (renderer.oy + y * renderer.scale) + 'px';
    hand.style.opacity = k > 1 ? 0 : 1;
    return;
  }
  if (ts.step === 2) {
    arrow.style.display = 'none'; hand.style.display = 'none';
    if (force || text.dataset.k !== 'tutorial.done') { text.dataset.k = 'tutorial.done'; text.textContent = t('tutorial.done'); }
    if (ts.t > 4) { tutorialState = null; save.tutorial = 99; persistSoon(); box.classList.add('hidden'); }
  }
}

// --- end of battle ---
function onBattleOver() {
  resultShown = true;
  sdk.gameplayStop();
  if (!battle.won && !battle.revived && sdk.adsSupported()) offerRevive();
  else showResults();
}
function offerRevive() {
  audio.sfx('lose');
  const m = openModal(`
    <h2 class="lose">${esc(t('revive.title'))}</h2>
    <p>${esc(t('revive.desc'))}</p>
    <div class="btn-col">
      <button class="btn btn-green btn-block btn-xl" id="rv-ad">${icon('ad', 'ic ad-ic')}<span>${esc(t('revive.watch'))}</span></button>
      <button class="btn btn-ghost btn-block" id="rv-no">${esc(t('revive.giveUp'))}</button>
    </div>`, { center: true });
  $('#rv-ad', m.el).addEventListener('click', async () => {
    const res = await sdk.showRewarded();
    if (res.ok) {
      m.close(); battle.revive(); resultShown = false; paused = false;
      sdk.gameplayStart(); if (!rafId) startLoop(); toast(t('revive.done'), 'good');
    } else toast(t('ads.unavailable'), 'bad');
  });
  $('#rv-no', m.el).addEventListener('click', () => { m.close(); showResults(); });
}

function showResults() {
  stopLoop();
  const b = battle;
  const r = b.rewards();
  const firstClear = b.won && !b.endless && b.stage > save.cleared;
  const before = { ...save };
  save.stats.runs++;
  if (firstClear) { save.cleared = b.stage; save.stage = Math.min(b.stage + 1, save.cleared + 1); }
  let newRecord = false;
  if (b.endless && b.stats.wavesCleared > save.endlessBest) { save.endlessBest = b.stats.wavesCleared; newRecord = true; }
  grant(r);
  if (tutorialState) { tutorialState = null; save.tutorial = 99; }
  persist();
  $('#tutorial').classList.add('hidden');
  if (b.won) { audio.sfx('win'); if (firstClear) sdk.happytime(); }
  else if (b.revived || !sdk.adsSupported()) audio.sfx('lose');

  // Unlock notes
  const notes = [];
  if (firstClear) {
    for (const [f, n] of Object.entries(UNLOCKS)) if (n === b.stage) notes.push(t(`unlock.${f}`));
    for (const id of WISP_IDS) if (WISPS[id].unlock === b.stage + 1) notes.push(t('unlock.wisp', { name: t(`wisp.${id}.name`) }));
    if (b.stage === ENDLESS_UNLOCK_STAGE) notes.push(t('unlock.endless'));
    if ((b.stage) % STAGES_PER_REGION === 0) notes.push(t('unlock.region', { name: regionName(b.stage + 1) }));
  }
  void before;
  const ads = sdk.adsSupported() && (r.moon > 0 || r.essence > 0);
  const title = b.won ? t('result.victory') : (b.endless ? t('result.endlessOver') : t('result.defeat'));
  const m = openModal(`
    <h2 class="${b.won ? 'win' : 'lose'}">${esc(title)}</h2>
    ${newRecord ? `<p><span class="badge gold">${esc(t('result.newRecord'))}</span></p>` : ''}
    <div class="stat-line"><span>${esc(t('result.waves'))}</span><b>${b.stats.wavesCleared}${b.endless ? '' : ' / ' + WAVES_PER_STAGE}</b></div>
    <div class="stat-line"><span>${esc(t('result.kills'))}</span><b>${fmt(b.stats.kills)}</b></div>
    <div class="stat-line"><span>${esc(t('result.merges'))}</span><b>${fmt(b.stats.merges)}</b></div>
    ${rewardHtml(r)}
    ${notes.map((n) => `<div class="unlock-note">${esc(n)}</div>`).join('')}
    ${!b.won && !b.endless ? `<p class="small">${esc(t('result.tip' + ((save.stats.runs % 4) + 1)))}</p>` : ''}
    <div class="btn-col">
      ${ads ? `<button class="btn btn-green btn-block" id="rs-x2">${icon('ad', 'ic ad-ic')}<span>${esc(t('result.double'))}</span></button>` : ''}
      ${b.won && !b.endless ? `<button class="btn btn-gold btn-block" id="rs-next">${icon('play')}<span>${esc(t('result.next'))}</span></button>` : `<button class="btn btn-gold btn-block" id="rs-retry">${esc(t('result.retry'))}</button>`}
      <button class="btn btn-ghost btn-block" id="rs-home">${esc(t('result.home'))}</button>
    </div>`, { center: true });
  let doubled = false;
  const x2 = $('#rs-x2', m.el);
  if (x2) x2.addEventListener('click', async () => {
    if (doubled) return;
    const res = await sdk.showRewarded();
    if (res.ok) {
      doubled = true; grant(r); persist(); audio.sfx('reward');
      x2.disabled = true; x2.classList.add('disabled'); x2.innerHTML = `${icon('check')}<span>${esc(t('result.doubled'))}</span>`;
      m.el.querySelectorAll('.reward span').forEach((s, i) => { s.textContent = fmt([r.moon, r.essence].filter(Boolean)[i] * 2); });
    } else toast(t('ads.unavailable'), 'bad');
  });
  const leave = async (next) => {
    m.close();
    // Natural break: midgame ad (rate-limited; never during the first runs).
    if (save.stats.runs >= 3) await sdk.showMidgame();
    next();
  };
  const nb = $('#rs-next', m.el);
  if (nb) nb.addEventListener('click', () => leave(() => startBattle(save.cleared + 1 > b.stage ? b.stage + 1 : b.stage, false)));
  const rb = $('#rs-retry', m.el);
  if (rb) rb.addEventListener('click', () => leave(() => startBattle(b.stage, b.endless)));
  $('#rs-home', m.el).addEventListener('click', () => leave(() => { tab = 'play'; setTab('play'); goHome(); if (firstClear && save.cleared <= 2) hintUpgrade(); }));
}

function hintUpgrade() {
  setTimeout(() => { if (screen === 'home' && !anyModalOpen()) toast(t('hint.upgrade'), 'good'); }, 600);
}

function openPause() {
  if (!battle || battle.over) return;
  pauseLoop(true);
  const m = openModal(`
    <h2>${esc(t('pause.title'))}</h2>
    <div class="btn-col">
      <button class="btn btn-gold btn-block btn-xl" data-close>${icon('play')}<span>${esc(t('pause.resume'))}</span></button>
      <button class="btn btn-ghost btn-block" id="ps-settings">${icon('gear')}<span>${esc(t('settings.title'))}</span></button>
      <button class="btn btn-ghost btn-block" id="ps-quit">${esc(t('pause.quit'))}</button>
    </div>
    <p class="small">${esc(t('pause.quitHint'))}</p>`, { center: true, dismissable: true });
  m.onClose = () => { if (screen === 'battle' && !resultShown && !anyModalOpen()) pauseLoop(false); };
  $('#ps-settings', m.el).addEventListener('click', () => { m.onClose = null; m.close(); const s = openSettings(); void s; watchSettingsClose(); });
  $('#ps-quit', m.el).addEventListener('click', () => { m.onClose = null; m.close(); battle.over = true; battle.won = false; battle.revived = true; resultShown = true; showResults(); });
}
function watchSettingsClose() {
  const iv = setInterval(() => { if (!anyModalOpen()) { clearInterval(iv); if (screen === 'battle' && !resultShown) pauseLoop(false); } }, 200);
}

// ------------------------------------------------------------------ layout
function onResize() {
  if (!renderer) return;
  const wrap = $('#field-wrap');
  const r = wrap.getBoundingClientRect();
  if (r.width < 10 || r.height < 10) return;
  const key = `${Math.floor(r.width)}x${Math.floor(r.height)}:${save.settings.saver}:${window.devicePixelRatio}`;
  if (renderer.sizeKey === key) return;
  renderer.sizeKey = key;
  renderer.resize(Math.floor(r.width), Math.floor(r.height), save.settings.saver);
  if (battle && screen === 'battle') renderer.draw(battle, 0);
}

boot().catch((e) => {
  console.error(e);
  const f = $('#screen-loading');
  if (f) f.insertAdjacentHTML('beforeend', '<p style="color:#ff9aa8;text-align:center;padding:0 20px">Failed to start. Please reload.<br>起動に失敗しました。再読み込みしてください。</p>');
});

// Debug hooks for automated tests: only on localhost, never on CrazyGames.
if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') window.__debug = {
  state: () => battle && { wave: battle.wave, hp: battle.hp, embers: battle.embers, slots: battle.slots.map((w) => w && `${w.el}${w.tier}`), merges: battle.stats.merges, kills: battle.stats.kills, screen },
  pair: () => {
    if (!battle) return null;
    const pr = findMergePair(); if (!pr) return null;
    const r = $('#field').getBoundingClientRect();
    return pr.map((i) => { const c = slotCenter(i); return { x: r.left + renderer.ox + c.x * renderer.scale, y: r.top + renderer.oy + c.y * renderer.scale }; });
  },
  save: () => save,
  sim: (secs) => { if (!battle) return; battle.auto = { summon: true, merge: true, cast: true }; for (let i = 0; i < secs * 30 && !battle.over; i++) { battle.step(1 / 30); if (battle.events.length > 500) battle.events.length = 0; } },
  setSave: (patch) => { Object.assign(save, patch); persist(); },
};
