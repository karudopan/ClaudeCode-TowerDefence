// Home screens (tabs) and menu modals.
import {
  WISPS, WISP_IDS, SANCTUM, SANCTUM_IDS, sanctumCost, wispLevelCost, WISP_MAX_LEVEL, LEVEL_DMG,
  WAVES_PER_STAGE, REGIONS, STAGES_PER_REGION, regionOf, regionIndex, ENDLESS_UNLOCK_STAGE, BOSS_FOR_STAGE,
  DECK_SIZE, ENEMIES, SKILLS, DAWN_TALENTS, DAWN_IDS, talentCost, DAWN_UNLOCK, sunstonesFor,
  ACHIEVEMENTS, SKINS, SKIN_IDS, LOGIN_REWARDS, EVENTS,
} from './data.js';
import {
  computeMods, battleDeck, isWispUnlocked, unlockedWisps, canBuySanctum, buySanctum, canLevelWisp, levelWisp,
  offlineRatePerMin, offlineCapHours, ensureDaily, questDef, questReward, questDone, LUCKY_CHEST_COOLDOWN,
  luckyChestReward, talentValue, maxSpeed, newSave, migrate,
} from './meta.js';
import {
  dawnUnlocked, canDawn, dawnGain, performDawn, memoryStart, canBuyTalent, buyTalent,
  achievementProgress, achievementDone, claimableAchievements, claimAchievement, skinSource,
  eventEnds, eventGoalDone, claimEvent, EVENT_GOAL, EVENT_MOON_BONUS, pendingLogin, loginReward, claimLogin,
} from './progression.js';
import * as sdk from './sdk.js';
import * as audio from './audio.js';
import { t, setLanguage, getLanguage, fmt, fmtDuration, LANGS } from './i18n.js';
import { wispIcon, enemyIcon, lanternIcon } from './render.js';
import { $, $$, icon, esc, openModal, anyModalOpen, closeAllModals, toast, vibrate } from './ui.js';
import { G, VERSION, SAVE_KEY, persist, persistSoon, grant, progressScore } from './state.js';

const FREE_CHEST_COOLDOWN = 60 * 60 * 1000; // when ads are unavailable
const S = () => G.save;

// ------------------------------------------------------------------ tabs
export function setTab(id) {
  if (id === 'dawn' && !dawnUnlocked(S()) && G.tab === 'dawn') return;
  G.tab = id;
  $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === id));
  $$('.panel-tab').forEach((p) => p.classList.toggle('active', p.id === `tab-${id}`));
  renderHome();
  const p = $(`#tab-${id}`); if (p) p.scrollTop = 0;
}
export function renderHome() {
  renderCurrencies();
  const tab = G.tab;
  if (tab === 'play') renderPlay();
  else if (tab === 'wisps') renderWisps();
  else if (tab === 'sanctum') renderSanctum();
  else if (tab === 'dawn') renderDawn();
  else if (tab === 'journal') renderJournal();
  updateNavDots();
}
function rerenderKeepScroll() {
  const p = $(`#tab-${G.tab}`); const st = p ? p.scrollTop : 0;
  renderHome();
  if (p) p.scrollTop = st;
}
export function renderCurrencies(bump) {
  const s = S();
  const m = $('#cur-moon'), e = $('#cur-essence'), u = $('#cur-sun');
  m.querySelector('b').textContent = fmt(s.moon);
  e.querySelector('b').textContent = fmt(s.essence);
  u.querySelector('b').textContent = fmt(s.sun);
  u.classList.toggle('hidden', !(dawnUnlocked(s) || s.sun > 0));
  if (bump) { [m, e, u].forEach((x) => { x.classList.remove('bump'); void x.offsetWidth; x.classList.add('bump'); }); }
}
export function updateNavDots() {
  const s = S();
  const wispDot = unlockedWisps(s).some((id) => canLevelWisp(s, id));
  const sancDot = SANCTUM_IDS.some((id) => canBuySanctum(s, id));
  const dawnDot = dawnUnlocked(s) && (canDawn(s) && !s.tips.dawnSeen || DAWN_IDS.some((id) => canBuyTalent(s, id)));
  const journalDot = s.daily.ids.some((id) => questDone(s, id) && !s.daily.claimed[id]) || claimableAchievements(s).length > 0;
  const tog = (tab, on) => $(`.nav-btn[data-tab="${tab}"]`).classList.toggle('notify', on);
  tog('wisps', wispDot); tog('sanctum', sancDot); tog('dawn', dawnDot); tog('journal', journalDot);
  $('.nav-btn[data-tab="dawn"]').classList.toggle('locked', !dawnUnlocked(s));
}

export function regionName(stage) {
  const ri = regionIndex(stage);
  if (ri < REGIONS.length) return t(`region.${REGIONS[ri].id}.name`);
  return t('region.eternal.name', { n: ri - REGIONS.length + 1 });
}
export function stageLabel(stage) { return t('stage.label', { n: stage }); }

// ------------------------------------------------------------------ Play tab
function renderPlay() {
  const s = S();
  const p = $('#tab-play');
  const maxStage = s.cleared + 1;
  const st = s.stage;
  const reg = regionOf(st);
  const boss = BOSS_FOR_STAGE(st);
  const cleared = st <= s.cleared;
  const ri = regionIndex(st);
  const regionDesc = ri < REGIONS.length ? t(`region.${reg.id}.desc`) : t('region.eternal.desc');
  const endlessOpen = Math.max(s.cleared, s.bestCleared) >= ENDLESS_UNLOCK_STAGE;
  const rate = offlineRatePerMin(s);
  const ev = G.event;
  let evHtml = '';
  if (ev) {
    const prog = Math.min(EVENT_GOAL, s.event.kills);
    const left = (eventEnds(ev) - Date.now()) / 1000;
    const done = eventGoalDone(s);
    evHtml = `<div class="card event-card" style="--ev:${ev.accent}">
      <div class="row">
        <img class="ev-skin" src="${lanternIcon(ev.skin, 120)}" alt="">
        <div class="grow">
          <div class="ev-tag">${icon('sparkle')} ${esc(t('event.label'))} · ${esc(t('event.ends', { time: fmtDuration(left) }))}</div>
          <div class="up-name">${esc(t(`event.${ev.id}.name`))}</div>
          <div class="up-desc">${esc(t(`event.${ev.id}.desc`))}</div>
          <div class="badge gold" style="margin-top:6px">${esc(t('event.bonus', { n: Math.round(EVENT_MOON_BONUS * 100) }))}</div>
        </div>
      </div>
      <div class="progress"><div style="width:${(prog / EVENT_GOAL) * 100}%"></div></div>
      <div class="row" style="margin-top:6px">
        <div class="progress-label grow">${esc(t('event.goal', { n: fmt(EVENT_GOAL) }))} · ${fmt(prog)} / ${fmt(EVENT_GOAL)}</div>
        ${s.event.claimed ? `<span class="badge green">${icon('check')} ${esc(t('event.claimed'))}</span>` : `<button class="btn ${done ? 'btn-gold' : 'btn-ghost'}" id="btn-ev-claim" ${done ? '' : 'disabled'} style="min-height:44px;padding:0 12px;font-size:14px">${esc(t('event.claim'))}</button>`}
      </div>
    </div>`;
  }
  p.innerHTML = `
    <div class="card stage-card">
      <div class="stage-art" style="background: radial-gradient(80% 90% at 50% 100%, ${reg.accent}44, transparent 70%), linear-gradient(180deg, ${reg.sky[0]}, ${reg.sky[1]})">
        <div class="stage-region">${esc(regionName(st))}</div>
        ${s.dawns > 0 ? `<div class="stage-dawn">${icon('sunstone')} ${esc(t('dawn.count', { n: s.dawns }))}</div>` : ''}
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
    ${evHtml}
    <div class="card endless-card" style="${endlessOpen ? '' : 'opacity:.6'}">
      <div class="big-ic">${icon(endlessOpen ? 'infinity' : 'lock')}</div>
      <div class="grow">
        <div class="up-name">${esc(t('endless.title'))}</div>
        <div class="up-desc">${esc(endlessOpen ? t('endless.desc', { best: s.endlessBest }) : t('endless.locked', { n: ENDLESS_UNLOCK_STAGE }))}</div>
      </div>
      ${endlessOpen ? `<button class="btn btn-violet" id="btn-endless" style="min-width:84px" aria-label="${esc(t('endless.title'))}">${icon('play')}</button>` : ''}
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
        <div class="up-desc">${esc(t('idle.desc', { rate: fmt(rate * 60), cap: offlineCapHours(s) }))}</div>
      </div>
    </div>`;
  $('#st-prev', p).addEventListener('click', () => { if (s.stage > 1) { s.stage--; audio.sfx('tap'); renderPlay(); } });
  $('#st-next', p).addEventListener('click', () => { if (s.stage < maxStage) { s.stage++; audio.sfx('tap'); renderPlay(); } });
  $('#btn-play', p).addEventListener('click', () => { audio.sfx('tap'); G.hooks.startBattle(s.stage, false); });
  if (endlessOpen) $('#btn-endless', p).addEventListener('click', () => { audio.sfx('tap'); G.hooks.startBattle(Math.max(1, s.cleared - 2), true); });
  $('#btn-chest', p).addEventListener('click', onChest);
  const evb = $('#btn-ev-claim', p);
  if (evb) evb.addEventListener('click', () => {
    if (claimEvent(s, G.event)) {
      persist(); audio.sfx('reward');
      showRewardModal(t(`event.${G.event.id}.name`), {}, G.event.skin);
      renderHome();
    }
  });
  updateChestButton();
}

function chestReadyIn() {
  const cd = sdk.adsSupported() ? LUCKY_CHEST_COOLDOWN : FREE_CHEST_COOLDOWN;
  return Math.max(0, (S().luckyChestAt || 0) + cd - Date.now());
}
export function updateChestButton() {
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
    if (!res.ok) { toast(t('ads.unavailable'), 'bad'); updateChestButton(); return; }
  }
  const r = luckyChestReward(S());
  S().luckyChestAt = Date.now();
  S().stats.chests = (S().stats.chests || 0) + 1;
  grant(r);
  persist();
  showRewardModal(t('chest.title'), r);
  renderHome();
}

// ------------------------------------------------------------------ Wisps tab
function wispStatsLine(id) {
  const s = S();
  const lv = s.wispLevels[id];
  const def = WISPS[id];
  const mods = computeMods(s);
  const dmg = def.dmg * LEVEL_DMG(lv) * mods.dmgMult;
  return t('wisp.stats', { dmg: fmt(dmg), rate: (def.rate * mods.rateMult).toFixed(1), dps: fmt(dmg * def.rate * mods.rateMult) });
}
function renderWisps() {
  const s = S();
  const p = $('#tab-wisps');
  const deck = battleDeck(s);
  let html = `<div class="section-title">${esc(t('wisps.deck', { n: DECK_SIZE }))}</div>
    <div class="deck">${Array.from({ length: DECK_SIZE }, (_, i) => `<div class="deck-slot">${deck[i] ? `<img src="${wispIcon(deck[i], 1, 96)}" alt="${esc(t(`wisp.${deck[i]}.name`))}">` : ''}</div>`).join('')}</div>
    <p class="muted small" style="margin:8px 4px 0">${esc(t('wisps.deckHint'))}</p>
    <div class="section-title">${esc(t('wisps.collection'))}</div><div class="wisp-list">`;
  for (const id of WISP_IDS) {
    const un = isWispUnlocked(s, id);
    const lv = s.wispLevels[id];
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
        <button class="btn ${canLevelWisp(s, id) ? 'btn-green' : 'btn-ghost'}" data-act="level" ${maxed ? 'disabled' : ''} aria-label="${esc(t('common.upgrade'))}">
          ${maxed ? esc(t('common.max')) : `<span class="cost ${s.essence >= c.essence ? '' : 'no'}">${icon('essence')}${fmt(c.essence)}</span><span class="cost ${s.moon >= c.moon ? '' : 'no'}">${icon('moon')}${fmt(c.moon)}</span>`}
        </button>
        <button class="btn btn-ghost" data-act="deck">${esc(inDeck ? t('wisps.remove') : t('wisps.add'))}</button>
      </div>` : ''}
    </div>`;
  }
  html += `</div><div class="section-title">${esc(t('wisps.awakenTitle'))}</div>
    <div class="card row"><img src="${wispIcon('radiant', 7, 120)}" alt="" style="width:60px;height:60px;flex:none"><p class="small muted" style="margin:0">${esc(t('wisps.awakenDesc'))}</p></div>
    <div class="section-title">${esc(t('wisps.skills'))}</div><div class="wisp-list">`;
  for (const [id, ic] of [['flare', 'flare'], ['stillness', 'still']]) {
    const lockedAt = SKILLS[id].unlock;
    const un = Math.max(s.cleared, s.bestCleared) >= lockedAt;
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
        if (levelWisp(s, id)) { audio.sfx('upgrade'); vibrate(s.settings.vibrate); persistSoon(); rerenderKeepScroll(); }
        else { audio.sfx('error'); toast(t('common.notEnough'), 'bad'); }
      } else toggleDeck(id);
    }));
  });
}
function toggleDeck(id) {
  const s = S();
  const deck = battleDeck(s);
  if (deck.includes(id)) {
    if (deck.length <= 3) { toast(t('wisps.minDeck'), 'bad'); audio.sfx('error'); return; }
    s.deck = deck.filter((x) => x !== id);
  } else {
    if (deck.length >= DECK_SIZE) { toast(t('wisps.deckFull'), 'bad'); audio.sfx('error'); return; }
    s.deck = [...deck, id];
  }
  s.deckLocked = true;
  audio.sfx('tap'); persistSoon(); rerenderKeepScroll();
}

// ------------------------------------------------------------------ Sanctum tab
const SANCTUM_ICON = {
  might: ['sword', '#ff6b6b'], haste: ['haste', '#ffe14d'], fortune: ['bag', '#ffcf5a'], bulwark: ['shield', '#5ed0ff'],
  headstart: ['sun', '#ff9d2e'], thrift: ['tag', '#58e09a'], precision: ['target', '#ff7dd9'], moonlight: ['sparkle', '#fff3d6'], dreaming: ['cloud', '#b18cff'],
};
function fmtMult(v) { return v >= 1000 ? fmt(v) : v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2); }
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
function renderSanctum() {
  const s = S();
  const p = $('#tab-sanctum');
  let html = `<p class="muted small" style="margin:6px 4px 10px">${esc(t('sanctum.intro'))}</p><div class="up-list">`;
  for (const id of SANCTUM_IDS) {
    const lv = s.sanctum[id];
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
      <button class="btn ${canBuySanctum(s, id) ? 'btn-gold' : 'btn-ghost'}" data-id="${id}" ${max ? 'disabled' : ''}>
        ${max ? esc(t('common.max')) : `<span>${esc(t('common.upgrade'))}</span><span class="cost ${s.moon >= cost ? '' : 'no'}">${icon('moon')}${fmt(cost)}</span>`}
      </button>
    </div>`;
  }
  html += '</div>';
  p.innerHTML = html;
  p.querySelectorAll('.up-card .btn').forEach((b) => b.addEventListener('click', () => {
    if (buySanctum(s, b.dataset.id)) { audio.sfx('upgrade'); vibrate(s.settings.vibrate); persistSoon(); rerenderKeepScroll(); }
    else { audio.sfx('error'); toast(t('common.notEnough'), 'bad'); }
  }));
}

// ------------------------------------------------------------------ Dawn tab (prestige)
function talentValueText(id, lv) {
  const v = talentValue(id, lv);
  switch (id) {
    case 'radiance': return '×' + fmtMult(Math.pow(1 + DAWN_TALENTS.radiance.per, lv));
    case 'bounty': case 'bloom': case 'golden': return '+' + Math.round(v * 100) + '%';
    case 'memory': return t('stage.label', { n: v + 1 });
    case 'heart': return '★2 ×' + v;
    case 'twin': return Math.round(v * 100) + '%';
    case 'echo': return '-' + Math.round(v * 100) + '%';
    case 'swift': return lv ? 'x3' : 'x2';
    default: return String(lv);
  }
}
function renderDawn() {
  const s = S();
  const p = $('#tab-dawn');
  if (!dawnUnlocked(s)) {
    const best = Math.max(s.cleared, s.bestCleared);
    p.innerHTML = `<div class="card dawn-hero locked">
      <div class="dawn-sun">${icon('sunstone', 'ic')}</div>
      <h2>${esc(t('dawn.title'))}</h2>
      <p class="muted">${esc(t('dawn.locked', { n: DAWN_UNLOCK }))}</p>
      <div class="progress"><div style="width:${Math.min(100, (best / DAWN_UNLOCK) * 100)}%"></div></div>
      <div class="progress-label">${best} / ${DAWN_UNLOCK}</div>
    </div>
    <p class="muted small center">${esc(t('dawn.intro'))}</p>`;
    return;
  }
  s.tips.dawnSeen = 1;
  const gain = dawnGain(s);
  const ready = canDawn(s);
  const nextGain = sunstonesFor(Math.max(s.cleared + 1, DAWN_UNLOCK));
  let html = `<div class="card dawn-hero">
      <div class="dawn-sun">${icon('sunstone', 'ic')}</div>
      <h2>${esc(t('dawn.title'))}</h2>
      <p class="muted small">${esc(t('dawn.intro'))}</p>
      <div class="reward-row"><div class="reward">${icon('sunstone')}<span>${fmt(s.sun)}</span></div></div>
      ${ready ? `<button class="btn btn-gold btn-block btn-xl" id="btn-dawn">${icon('sunstone')}<span>${esc(t('dawn.gain', { n: fmt(gain) }))}</span></button>`
        : `<p class="small">${esc(t('dawn.need', { n: DAWN_UNLOCK, c: s.cleared }))}</p>`}
      <p class="muted small" style="margin-top:8px">${esc(t('dawn.next', { n: Math.max(s.cleared + 1, DAWN_UNLOCK), s: fmt(nextGain) }))}</p>
      ${s.dawns ? `<p class="muted small">${esc(t('dawn.count', { n: s.dawns }))}</p>` : ''}
    </div>
    <div class="section-title">${esc(t('dawn.talents'))}</div><div class="up-list">`;
  for (const id of DAWN_IDS) {
    const d = DAWN_TALENTS[id];
    const lv = s.talents[id] || 0;
    const max = lv >= d.max;
    const cost = talentCost(id, lv);
    html += `<div class="up-card">
      <div class="up-ic" style="background:${d.color}26;color:${d.color}">${icon(d.icon)}</div>
      <div class="grow">
        <div class="up-name">${esc(t(`talent.${id}.name`))}</div>
        <div class="up-desc">${esc(t(`talent.${id}.desc`))}</div>
        <div class="up-lv">${esc(t('common.lv', { n: lv }))} · ${esc(talentValueText(id, lv))}${max ? '' : ` → ${esc(talentValueText(id, lv + 1))}`}</div>
      </div>
      <button class="btn ${canBuyTalent(s, id) ? 'btn-gold' : 'btn-ghost'}" data-id="${id}" ${max ? 'disabled' : ''}>
        ${max ? esc(t('common.max')) : `<span>${esc(t('common.upgrade'))}</span><span class="cost ${s.sun >= cost ? '' : 'no'}">${icon('sunstone')}${fmt(cost)}</span>`}
      </button>
    </div>`;
  }
  html += '</div>';
  p.innerHTML = html;
  const db = $('#btn-dawn', p);
  if (db) db.addEventListener('click', confirmDawn);
  p.querySelectorAll('.up-card .btn').forEach((b) => b.addEventListener('click', () => {
    if (buyTalent(s, b.dataset.id)) { audio.sfx('upgrade'); vibrate(s.settings.vibrate); persistSoon(); rerenderKeepScroll(); }
    else { audio.sfx('error'); toast(t('common.notEnough'), 'bad'); }
  }));
  persistSoon();
}
function confirmDawn() {
  const s = S();
  audio.sfx('tap');
  const startAt = memoryStart(s) + 1;
  const m = openModal(`
    <div class="dawn-sun small">${icon('sunstone', 'ic')}</div>
    <h2>${esc(t('dawn.confirmTitle'))}</h2>
    <div class="reward-row"><div class="reward pop">${icon('sunstone')}<span>+${fmt(dawnGain(s))}</span></div></div>
    <p class="small" style="color:#ffb0b8">${esc(t('dawn.resets'))}</p>
    <p class="small" style="color:#b6ffd6">${esc(t('dawn.keeps'))}</p>
    ${startAt > 1 ? `<p class="small">${esc(t('dawn.memory', { n: startAt }))}</p>` : ''}
    <div class="btn-col">
      <button class="btn btn-gold btn-block btn-xl" id="dw-yes">${esc(t('dawn.confirm'))}</button>
      <button class="btn btn-ghost btn-block" data-close>${esc(t('common.cancel'))}</button>
    </div>`, { center: true });
  $('#dw-yes', m.el).addEventListener('click', () => {
    const gain = performDawn(s);
    persist();
    m.close();
    audio.sfx('dawn');
    vibrate(s.settings.vibrate, 60);
    const fx = document.createElement('div'); fx.className = 'dawn-flash'; document.getElementById('app').appendChild(fx); setTimeout(() => fx.remove(), 1600);
    toast(t('dawn.done', { n: fmt(gain) }), 'good');
    renderHome(); renderCurrencies(true);
  });
}

// ------------------------------------------------------------------ Journal tab
function renderJournal() {
  const s = S();
  const p = $('#tab-journal');
  const seg = G.journalSeg;
  const claimA = claimableAchievements(s).length;
  const questDot = s.daily.ids.some((id) => questDone(s, id) && !s.daily.claimed[id]);
  let html = `<div class="segments" role="tablist">
    ${['quests', 'achievements', 'collection'].map((k) => `<button class="seg ${seg === k ? 'on' : ''}" data-seg="${k}" role="tab">${esc(t(`journal.${k}`))}${(k === 'quests' && questDot) || (k === 'achievements' && claimA) ? '<i class="dot"></i>' : ''}</button>`).join('')}
  </div>`;
  if (seg === 'quests') html += journalQuests();
  else if (seg === 'achievements') html += journalAchievements();
  else html += journalCollection();
  p.innerHTML = html;
  p.querySelectorAll('[data-seg]').forEach((b) => b.addEventListener('click', () => { G.journalSeg = b.dataset.seg; audio.sfx('tap'); renderJournal(); p.scrollTop = 0; }));
  p.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.q;
    if (!questDone(s, id) || s.daily.claimed[id]) return;
    s.daily.claimed[id] = true;
    grant(questReward(s, id)); audio.sfx('reward'); persist();
    toast(t('quests.claimed'), 'good');
    rerenderKeepScroll(); renderCurrencies(true);
  }));
  p.querySelectorAll('[data-ach]').forEach((b) => b.addEventListener('click', () => {
    const r = claimAchievement(s, b.dataset.ach);
    if (!r) return;
    persist(); audio.sfx('reward');
    if (r.skin) toast(t('skins.unlocked', { name: t(`skin.${r.skin}.name`) }), 'good'); else toast(t('quests.claimed'), 'good');
    rerenderKeepScroll(); renderCurrencies(true);
  }));
  p.querySelectorAll('[data-skin]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.skin;
    if (!s.skins.includes(id)) { audio.sfx('error'); return; }
    s.skin = id; persistSoon(); audio.sfx('upgrade');
    if (G.renderer) G.renderer.setSkin(id);
    rerenderKeepScroll();
  }));
}
function journalQuests() {
  const s = S();
  ensureDaily(s);
  let html = `<div class="section-title">${esc(t('quests.daily'))}</div>`;
  for (const id of s.daily.ids) {
    const q = questDef(id);
    const prog = Math.min(q.target, s.daily.progress[id] || 0);
    const done = prog >= q.target;
    const claimed = !!s.daily.claimed[id];
    const r = questReward(s, id);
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
  // Login calendar (read-only view)
  const streak = s.login.streak || 0;
  const claimedToday = s.login.last === todayKeyLocal();
  const pend = pendingLogin(s);
  html += `<div class="section-title">${esc(t('login.title'))}</div><div class="login-grid">`;
  for (let d = 1; d <= LOGIN_REWARDS.length; d++) {
    const r = loginReward(s, d);
    const got = claimedToday ? d <= streak : d < pend;
    html += `<div class="login-day ${got ? 'got' : ''} ${d === 7 ? 'big' : ''}"><span>${esc(t('login.day', { n: d }))}</span>
      ${r.sun ? icon('sunstone') : r.essence && !r.moon ? icon('essence') : icon('moon')}${got ? `<i>${icon('check')}</i>` : ''}</div>`;
  }
  html += `</div><p class="muted small center">${esc(t('login.desc'))}</p>`;
  return html;
}
function todayKeyLocal() { const n = new Date(); return `${n.getFullYear()}-${n.getMonth() + 1}-${n.getDate()}`; }

function rewardChips(r) {
  const out = [];
  if (r.essence) out.push(`<span class="cost">${icon('essence')}${fmt(r.essence)}</span>`);
  if (r.sun) out.push(`<span class="cost">${icon('sunstone')}${fmt(r.sun)}</span>`);
  if (r.skin) out.push(`<span class="cost">${icon('lantern')}${esc(t('skins.short'))}</span>`);
  return out.join(' ');
}
function journalAchievements() {
  const s = S();
  const done = ACHIEVEMENTS.filter((a) => s.achievements[a.id]).length;
  let html = `<p class="muted small center" style="margin:10px 0">${esc(t('ach.count', { n: done, total: ACHIEVEMENTS.length }))}</p><div class="wisp-list">`;
  // Claimable first, then in progress, then claimed.
  const order = ACHIEVEMENTS.slice().sort((a, b) => rank(a) - rank(b));
  function rank(a) { return s.achievements[a.id] ? 2 : achievementDone(s, a) ? 0 : 1; }
  for (const a of order) {
    const prog = Math.min(a.target, achievementProgress(s, a));
    const claimed = !!s.achievements[a.id];
    const complete = prog >= a.target;
    html += `<div class="ach ${claimed ? 'claimed' : ''} ${complete && !claimed ? 'ready' : ''}">
      <div class="ach-ic">${icon(claimed ? 'check' : 'trophy')}</div>
      <div class="grow">
        <div class="quest-title">${esc(t(`ach.${a.id}`))}</div>
        <div class="up-desc">${esc(t(`achstat.${a.stat}`, { n: fmt(a.target) }))}</div>
        ${claimed ? '' : `<div class="progress"><div style="width:${(prog / a.target) * 100}%"></div></div><div class="progress-label">${fmt(prog)} / ${fmt(a.target)}</div>`}
      </div>
      <div class="ach-side">
        <div class="ach-rw">${rewardChips(a.reward)}</div>
        ${claimed ? '' : `<button class="btn ${complete ? 'btn-gold' : 'btn-ghost'}" data-ach="${a.id}" ${complete ? '' : 'disabled'}>${esc(t('common.claim'))}</button>`}
      </div>
    </div>`;
  }
  return html + '</div>';
}
function journalCollection() {
  const s = S();
  let html = `<div class="section-title">${esc(t('skins.title'))}</div><div class="skin-grid">`;
  for (const id of SKIN_IDS) {
    const owned = s.skins.includes(id);
    const on = s.skin === id;
    const src = skinSource(id);
    let srcText = '';
    if (!owned) {
      if (src.type === 'achievement') srcText = t('skins.fromAch', { name: t(`ach.${src.id}`) });
      else if (src.type === 'event') srcText = t('skins.fromEvent', { name: t(`event.${src.id}.name`) });
    }
    html += `<button class="skin ${on ? 'on' : ''} ${owned ? '' : 'locked'}" data-skin="${id}" aria-label="${esc(t(`skin.${id}.name`))}">
      <img src="${lanternIcon(id, 120)}" alt="">
      <b>${esc(t(`skin.${id}.name`))}</b>
      <small>${owned ? esc(on ? t('skins.equipped') : t('skins.equip')) : `${icon('lock')} ${esc(srcText)}`}</small>
    </button>`;
  }
  html += `</div><div class="section-title">${esc(t('bestiary.title'))}</div><div class="wisp-list">`;
  for (const id of Object.keys(ENEMIES)) {
    html += `<div class="wisp-card"><div class="w-icon"><img src="${enemyIcon(id, 144)}" alt=""></div>
      <div class="grow"><div class="w-name">${esc(t(`enemy.${id}.name`))} ${ENEMIES[id].boss ? `<span class="badge">${icon('skull')} ${esc(t('bestiary.boss'))}</span>` : ''}</div>
      <div class="w-desc">${esc(t(`enemy.${id}.desc`))}</div></div></div>`;
  }
  html += `</div><div class="section-title">${esc(t('stats.title'))}</div><div class="stats-grid">
    <div class="stat"><b>${Math.max(s.cleared, s.bestCleared)}</b><span>${esc(t('stats.cleared'))}</span></div>
    <div class="stat"><b>${s.endlessBest}</b><span>${esc(t('stats.endless'))}</span></div>
    <div class="stat"><b>${fmt(s.stats.kills)}</b><span>${esc(t('stats.kills'))}</span></div>
    <div class="stat"><b>${fmt(s.stats.runs)}</b><span>${esc(t('stats.runs'))}</span></div>
    <div class="stat"><b>${s.dawns}</b><span>${esc(t('stats.dawns'))}</span></div>
    <div class="stat"><b>${fmt(s.sunTotal)}</b><span>${esc(t('stats.sun'))}</span></div>
    <div class="stat"><b>★${s.stats.maxTier || 1}</b><span>${esc(t('stats.tier'))}</span></div>
    <div class="stat"><b>${esc(fmtDuration(s.stats.playSeconds || 0))}</b><span>${esc(t('stats.time'))}</span></div>
  </div>`;
  return html;
}

// ------------------------------------------------------------------ modals
export function rewardHtml(r, cls = 'pop') {
  return `<div class="reward-row">
    ${r.moon ? `<div class="reward ${cls}">${icon('moon')}<span>${fmt(r.moon)}</span></div>` : ''}
    ${r.essence ? `<div class="reward ${cls}" style="animation-delay:.12s">${icon('essence')}<span>${fmt(r.essence)}</span></div>` : ''}
    ${r.sun ? `<div class="reward ${cls}" style="animation-delay:.24s">${icon('sunstone')}<span>${fmt(r.sun)}</span></div>` : ''}
  </div>`;
}
export function showRewardModal(title, r, skin) {
  audio.sfx('reward');
  const m = openModal(`<h2 class="win">${esc(title)}</h2>${rewardHtml(r)}
    ${skin ? `<div class="center"><img src="${lanternIcon(skin, 160)}" alt="" style="width:110px;height:110px"><p>${esc(t('skins.unlocked', { name: t(`skin.${skin}.name`) }))}</p></div>` : ''}
    <div class="btn-col"><button class="btn btn-gold btn-block" data-close>${esc(t('common.great'))}</button></div>`, { center: true, dismissable: true });
  m.onClose = () => { renderCurrencies(true); homeQueue(); };
}

/** Show queued home popups one at a time: offline rewards -> daily gift. */
export function homeQueue() {
  if (G.screen !== 'home' || anyModalOpen()) return;
  if (G.pendingOffline) { showOffline(); return; }
  if (pendingLogin(S())) { showLoginGift(); return; }
}
function showOffline() {
  const s = S();
  const off = G.pendingOffline; G.pendingOffline = null;
  s.lastSeen = Date.now();
  const ads = sdk.adsSupported();
  const m = openModal(`
    <h2>${esc(t('offline.title'))}</h2>
    <p>${esc(t('offline.desc', { time: fmtDuration(off.seconds) }))}</p>
    ${off.capped ? `<p class="small">${esc(t('offline.capped', { h: offlineCapHours(s) }))}</p>` : ''}
    ${rewardHtml(off)}
    <div class="btn-col">
      ${ads ? `<button class="btn btn-green btn-block" id="off-x2">${icon('ad', 'ic ad-ic')}<span>${esc(t('offline.double'))}</span></button>` : ''}
      <button class="btn ${ads ? 'btn-ghost' : 'btn-gold'} btn-block" id="off-claim">${esc(t('common.claim'))}</button>
    </div>`, { center: true });
  const claim = (mult) => { grant({ moon: off.moon * mult, essence: off.essence * mult }); persist(); audio.sfx('reward'); m.close(); renderHome(); renderCurrencies(true); homeQueue(); };
  $('#off-claim', m.el).addEventListener('click', () => claim(1));
  if (ads) $('#off-x2', m.el).addEventListener('click', async () => {
    const res = await sdk.showRewarded();
    if (res.ok) claim(2); else toast(t('ads.unavailable'), 'bad');
  });
}
function showLoginGift() {
  const s = S();
  const day = pendingLogin(s);
  if (!day) return;
  const ads = sdk.adsSupported();
  let grid = '<div class="login-grid">';
  for (let d = 1; d <= LOGIN_REWARDS.length; d++) {
    const r = loginReward(s, d);
    const amount = r.sun ? `${icon('sunstone')}${r.sun}` : r.moon ? `${icon('moon')}${fmt(r.moon)}` : `${icon('essence')}${fmt(r.essence)}`;
    grid += `<div class="login-day ${d < day ? 'got' : ''} ${d === day ? 'today' : ''} ${d === 7 ? 'big' : ''}"><span>${esc(t('login.day', { n: d }))}</span>${amount}${d < day ? `<i>${icon('check')}</i>` : ''}</div>`;
  }
  grid += '</div>';
  const today = loginReward(s, day);
  const m = openModal(`
    <svg class="modal-hero"><use href="#i-gift"/></svg>
    <h2>${esc(t('login.title'))}</h2>
    <p>${esc(t('login.desc'))}</p>
    ${grid}
    ${rewardHtml(today)}
    <div class="btn-col">
      ${ads ? `<button class="btn btn-green btn-block" id="lg-x2">${icon('ad', 'ic ad-ic')}<span>${esc(t('offline.double'))}</span></button>` : ''}
      <button class="btn ${ads ? 'btn-ghost' : 'btn-gold'} btn-block" id="lg-claim">${esc(t('common.claim'))}</button>
    </div>`, { center: true });
  const claim = (mult) => { claimLogin(s, mult); persist(); audio.sfx('reward'); m.close(); renderHome(); renderCurrencies(true); homeQueue(); };
  $('#lg-claim', m.el).addEventListener('click', () => claim(1));
  if (ads) $('#lg-x2', m.el).addEventListener('click', async () => {
    const res = await sdk.showRewarded();
    if (res.ok) claim(2); else toast(t('ads.unavailable'), 'bad');
  });
}

export function openItemGuide() {
  audio.sfx('tap');
  const item = (id, ic) => `<div class="up-card" style="margin-bottom:10px"><div class="up-ic" style="background:#ffffff14">${icon(ic)}</div>
    <div class="grow"><div class="up-name">${esc(t(`item.${id}.name`))}</div><div class="up-desc">${esc(t(`item.${id}.desc`))}</div></div></div>`;
  openModal(`<h2>${esc(t('item.guide'))}</h2>${item('moon', 'moon')}${item('essence', 'essence')}${item('sun', 'sunstone')}${item('ember', 'ember')}
    <div class="btn-col"><button class="btn btn-gold btn-block" data-close>${esc(t('common.close'))}</button></div>`, { center: true, dismissable: true });
}

export async function changeLanguage(id) {
  S().settings.lang = id;
  persistSoon();
  await setLanguage(id);
}
export function openLanguagePicker(onDone) {
  const m = openModal(`<h2>${icon('globe')} ${esc(t('settings.language'))}</h2>
    <div class="lang-grid">${LANGS.map((l) => `<button class="lang-btn ${l.id === getLanguage() ? 'on' : ''}" data-lang="${l.id}" lang="${l.id}">${esc(l.name)}</button>`).join('')}</div>
    <div class="btn-col"><button class="btn btn-gold btn-block" data-close>${esc(t('common.close'))}</button></div>`, { center: true, dismissable: true });
  m.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-lang]');
    if (!b) return;
    audio.sfx('tap');
    await changeLanguage(b.dataset.lang);
    m.close();
    if (onDone) onDone();
  });
  return m;
}

export function openSettings() {
  const s = S();
  const st = s.settings;
  const row = (id, ic, key) => `<div class="setting">${icon(ic)}<div class="grow">${esc(t(key))}</div><button class="switch ${st[id] ? 'on' : ''}" data-set="${id}" role="switch" aria-checked="${st[id] ? 'true' : 'false'}" aria-label="${esc(t(key))}"></button></div>`;
  const cur = LANGS.find((l) => l.id === getLanguage());
  let account = '';
  if (sdk.isCrazyGames() && sdk.accountAvailable()) {
    account = G.user
      ? `<div class="setting">${icon('cloudsave')}<div class="grow">${esc(t('account.signedIn', { name: G.user.username || '' }))}<div class="small muted">${esc(t('account.cloud'))}</div></div></div>`
      : `<div class="setting">${icon('cloudsave')}<div class="grow">${esc(t('account.signInDesc'))}</div><button class="btn btn-violet" id="btn-signin" style="min-height:44px;padding:0 14px;font-size:14px">${esc(t('account.signIn'))}</button></div>`;
  }
  const m = openModal(`
    <h2>${esc(t('settings.title'))}</h2>
    <div class="setting">${icon('globe')}<div class="grow">${esc(t('settings.language'))}</div>
      <button class="lang-btn on" id="btn-lang">${esc(cur ? cur.name : 'English')}</button></div>
    ${account}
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
      const k = sw.dataset.set; st[k] = !st[k]; sw.classList.toggle('on', st[k]); sw.setAttribute('aria-checked', st[k] ? 'true' : 'false');
      audio.setSfx(st.sfx); audio.setMusic(st.music);
      if (k === 'saver' && G.hooks.onResize) G.hooks.onResize(true);
      if (G.renderer) G.renderer.dmgNumbers = st.dmgNumbers;
      if (k === 'vibrate') vibrate(st.vibrate, 30);
      audio.sfx('tap'); persistSoon();
      return;
    }
    if (e.target.closest('#btn-lang')) { const onClose = m.onClose; m.onClose = null; m.close(); openLanguagePicker(() => { openSettings(); }); void onClose; return; }
    if (e.target.closest('#btn-signin')) { signIn(m); return; }
    if (e.target.closest('#btn-reset')) confirmReset();
  });
  return m;
}
async function signIn(modal) {
  const u = await sdk.showAuthPrompt();
  if (u) { modal.close(); await onUserSignedIn(u); openSettings(); }
}
/** After sign-in the Data module points at the account: keep whichever save is further. */
export async function onUserSignedIn(u) {
  G.user = u;
  let remote = null;
  try { const raw = sdk.storageGet(SAVE_KEY); if (raw) remote = migrate(JSON.parse(raw)); } catch (e) { remote = null; }
  if (remote && progressScore(remote) > progressScore(S())) {
    G.save = remote;
    toast(t('account.loaded'), 'good');
    if (G.screen === 'home') renderHome();
  } else {
    persist();
    toast(t('account.synced'), 'good');
  }
}
function confirmReset() {
  const m = openModal(`<h2 class="lose">${esc(t('reset.title'))}</h2><p>${esc(t('reset.desc'))}</p>
    <div class="btn-col"><button class="btn btn-red btn-block" id="rs-yes">${esc(t('reset.confirm'))}</button><button class="btn btn-ghost btn-block" data-close>${esc(t('common.cancel'))}</button></div>`, { center: true });
  $('#rs-yes', m.el).addEventListener('click', () => {
    const lang = S().settings.lang;
    sdk.storageRemove(SAVE_KEY);
    G.save = newSave(); G.save.settings.lang = lang; persist();
    G.knownAchievements = new Set();
    closeAllModals(); toast(t('reset.done'));
    if (G.renderer) G.renderer.setSkin('classic');
    G.hooks.goHome();
  });
}
export { maxSpeed, EVENTS };
