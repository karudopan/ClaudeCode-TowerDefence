// Lantern Keep: Idle Defense - boot, battle controller, HUD and input.
import {
  WISPS, WISP_IDS, WAVES_PER_STAGE, STAGES_PER_REGION, regionIndex, ENDLESS_UNLOCK_STAGE, UNLOCKS, EMPOWER_MAX, SKILLS,
  MAX_TIER, ENEMIES, DAWN_UNLOCK,
} from './data.js';
import { Battle, SLOT_COUNT, slotCenter } from './battle.js';
import { computeMods, battleDeck, unlockedWisps, computeOffline, ensureDaily, addQuestProgress, maxSpeed } from './meta.js';
import { activeEvent, syncEvent, addEventKills, EVENT_MOON_BONUS, newlyCompleted, achievementDone } from './progression.js';
import * as sdk from './sdk.js';
import * as audio from './audio.js';
import { t, setLanguage, getLanguage, detectLanguage, applyDom, onLanguageChange, fmt, LANGS } from './i18n.js';
import { Renderer, wispIcon } from './render.js';
import { $, $$, icon, esc, openModal, anyModalOpen, closeAllModals, toast, showScreen, vibrate } from './ui.js';
import { G, loadSave, persist, persistSoon, grant } from './state.js';
import {
  setTab, renderHome, renderCurrencies, updateChestButton, regionName, stageLabel, rewardHtml, homeQueue,
  openItemGuide, openLanguagePicker, openSettings, onUserSignedIn,
} from './home.js';
import { ACHIEVEMENTS } from './data.js';

const S = () => G.save;
const isDev = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
let rafId = 0;
let lastFrame = 0;
let acc = 0;
let frameSkip = 0;
let paused = false;
let hudCache = {};
let resultShown = false;
let tutorialState = null;
let tipState = null;
let achTimer = 0;

// ------------------------------------------------------------------ boot
async function boot() {
  sdk.loadingStart();
  setLoad(20);
  await sdk.initSdk();
  setLoad(45);
  loadSave();
  const s = S();
  ensureDaily(s);
  const forced = isDev ? new URLSearchParams(location.search).get('event') : null;
  G.event = activeEvent(new Date(), forced);
  syncEvent(s, G.event);
  for (const a of ACHIEVEMENTS) if (achievementDone(s, a)) G.knownAchievements.add(a.id);
  const lang = s.settings.lang || detectLanguage();
  await setLanguage(lang);
  setLoad(80);
  audio.setSfx(s.settings.sfx);
  audio.setMusic(s.settings.music);
  audio.setExternalMute(sdk.platformMuted());
  sdk.on('mute', (m) => audio.setExternalMute(m));
  sdk.on('pause', () => { audio.setExternalMute(true); pauseLoop(true); });
  sdk.on('resume', () => { audio.setExternalMute(sdk.platformMuted()); pauseLoop(false); });

  G.renderer = new Renderer($('#field'));
  G.renderer.setSkin(s.skin);
  G.renderer.setSeason(G.event ? G.event.fx : null);
  G.hooks.startBattle = startBattle;
  G.hooks.goHome = goHome;
  G.hooks.onResize = onResize;
  bindStatic();
  G.pendingOffline = computeOffline(s);
  s.lastSeen = Date.now();
  persist();
  // CrazyGames account (optional)
  if (sdk.isCrazyGames()) {
    sdk.getUser().then((u) => { G.user = u; });
    sdk.onAuthChange((u) => { if (u && (!G.user || G.user.username !== u.username)) onUserSignedIn(u); else G.user = u; });
  }
  setLoad(100);
  sdk.loadingStop();
  applyDom();
  updateTitleLang();
  if (G.event) document.body.dataset.event = G.event.id;
  showScreen('title'); G.screen = 'title';
  setInterval(tick1s, 1000);
}
function setLoad(p) { const f = $('#load-fill'); if (f) f.style.width = p + '%'; }

function bindStatic() {
  const unlock = () => audio.unlockAudio();
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchend', unlock, { passive: true });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

  $('#btn-start').addEventListener('click', () => {
    audio.unlockAudio(); audio.sfx('tap');
    if (S().tutorial < 99 && S().cleared === 0 && S().bestCleared === 0) startBattle(1, false);
    else goHome();
  });
  $('#btn-title-lang').addEventListener('click', () => { audio.sfx('tap'); openLanguagePicker(); });
  $('#btn-settings').addEventListener('click', () => { audio.sfx('tap'); openSettings(); });
  for (const id of ['#cur-moon', '#cur-essence', '#cur-sun']) $(id).addEventListener('click', openItemGuide);
  $$('.nav-btn').forEach((b) => b.addEventListener('click', () => { audio.sfx('tap'); setTab(b.dataset.tab); }));

  // Battle HUD
  $('#btn-pause').addEventListener('click', () => { audio.sfx('tap'); openPause(); });
  $('#btn-summon').addEventListener('click', onSummon);
  $('#btn-flare').addEventListener('click', () => onSkill('flare'));
  $('#btn-stillness').addEventListener('click', () => onSkill('stillness'));
  $$('.tog[data-tog]').forEach((b) => b.addEventListener('click', () => onToggle(b.dataset.tog)));
  $('#tog-speed').addEventListener('click', () => {
    const s = S();
    s.toggles.speed = s.toggles.speed >= maxSpeed(s) ? 1 : s.toggles.speed + 1;
    audio.sfx('tap'); persistSoon(); hudCache = {};
  });
  $('#empower-row').addEventListener('click', (e) => {
    const b = e.target.closest('.emp-btn'); if (!G.battle || !b) return;
    if (G.battle.doEmpower(b.dataset.el)) { audio.sfx('upgrade'); vibrate(S().settings.vibrate, 10); } else audio.sfx('error');
    hudCache = {};
  });
  bindFieldInput();

  window.addEventListener('resize', () => onResize());
  if (window.ResizeObserver) new ResizeObserver(() => onResize()).observe($('#field-wrap'));
  window.addEventListener('orientationchange', () => setTimeout(onResize, 200));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => onResize());
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', () => { S().lastSeen = Date.now(); persist(); });
  onLanguageChange(() => {
    applyDom(); updateTitleLang();
    if (G.screen === 'home') renderHome();
    if (G.screen === 'battle') { buildEmpowerRow(); hudCache = {}; updateTutorial(true); setStageLabel(); }
  });
}

function updateTitleLang() { const el = $('#title-lang-name'); if (el) el.textContent = (LANGS.find((l) => l.id === getLanguage()) || LANGS[0]).name; }

function onVisibility() {
  const s = S();
  if (document.hidden) {
    s.lastSeen = Date.now();
    persist();
    audio.setHiddenMute(true);
    if (G.screen === 'battle') pauseLoop(true);
  } else {
    audio.setHiddenMute(false);
    const off = computeOffline(s);
    if (off) G.pendingOffline = mergeOffline(G.pendingOffline, off);
    s.lastSeen = Date.now();
    if (G.screen === 'battle' && !anyModalOpen()) pauseLoop(false);
    if (G.screen === 'home') homeQueue();
  }
}
function mergeOffline(a, b) { if (!a) return b; return { seconds: a.seconds + b.seconds, moon: a.moon + b.moon, essence: a.essence + b.essence, capped: a.capped || b.capped }; }

function tick1s() {
  if (document.hidden) return;
  const s = S();
  s.lastSeen = Date.now();
  if (G.screen === 'battle' && !paused) s.stats.playSeconds = (s.stats.playSeconds || 0) + 1;
  if (G.screen === 'home' && G.tab === 'play') updateChestButton();
  if (Date.now() % 15000 < 1000) persist();
  if (ensureDaily(s) && G.screen === 'home') renderHome();
}

// ------------------------------------------------------------------ home
function goHome() {
  stopLoop();
  G.battle = null;
  sdk.gameplayStop();
  audio.setMusicTheme(audio.CAMP_THEME);
  showScreen('home'); G.screen = 'home'; document.body.classList.remove('in-battle');
  renderHome();
  homeQueue();
}

// ------------------------------------------------------------------ battle
function startBattle(stage, endless) {
  const s = S();
  closeAllModals();
  const mods = computeMods(s, { eventBonus: G.event ? EVENT_MOON_BONUS : 0 });
  const b = new Battle({ stage, endless, deck: battleDeck(s), mods });
  G.battle = b;
  if (s.tutorial < 99) { b.waveGap = 6; b.forceEls = ['ember', 'ember', 'gale', 'frost', 'gale']; }
  applyAutoToggles();
  showScreen('battle'); G.screen = 'battle'; document.body.classList.add('in-battle');
  resultShown = false;
  tipState = null;
  const r = G.renderer;
  r.clearFx();
  r.dmgNumbers = s.settings.dmgNumbers;
  r.setSkin(s.skin);
  buildEmpowerRow();
  onResize();
  hudCache = {};
  setStageLabel();
  audio.setMusicTheme(endless ? 4 : regionIndex(stage) % 5);
  tutorialState = s.tutorial < 99 ? { step: 0, t: 0 } : null;
  updateTutorial(true);
  sdk.gameplayStart();
  paused = false;
  startLoop();
}
function setStageLabel() {
  const b = G.battle; if (!b) return;
  $('#hud-stage').textContent = b.endless ? t('endless.title') : `${stageLabel(b.stage)} · ${regionName(b.stage)}`;
}
function applyAutoToggles() {
  const b = G.battle; if (!b) return;
  const u = b.mods.unlocked, tg = S().toggles;
  b.auto.summon = u.autoSummon && tg.autoSummon;
  b.auto.merge = u.autoMerge && tg.autoMerge;
  b.auto.cast = u.autoCast && tg.autoCast;
}
function buildEmpowerRow() {
  const b = G.battle; if (!b) return;
  $('#empower-row').innerHTML = b.deck.map((el) => `<button class="emp-btn" data-el="${el}" aria-label="${esc(t('battle.empower', { name: t(`wisp.${el}.name`) }))}">
    <img src="${wispIcon(el, 1, 80)}" alt=""><span class="emp-lv"></span><span class="cost">${icon('ember')}<b></b></span></button>`).join('');
}
function onSummon() {
  const b = G.battle; if (!b) return;
  if (b.summon() < 0) {
    audio.sfx('error');
    toast(b.emptySlots().length === 0 ? t('battle.boardFull') : t('battle.needEmbers'), 'bad');
  }
}
function onSkill(id) {
  const b = G.battle; if (!b) return;
  if (id === 'stillness' && !b.mods.unlocked.stillness) { toast(t('battle.unlockAfter', { n: UNLOCKS.stillness }), 'bad'); return; }
  if (!b.useSkill(id)) audio.sfx('error'); else vibrate(S().settings.vibrate, 25);
}
function onToggle(key) {
  const b = G.battle; if (!b) return;
  if (!b.mods.unlocked[key]) { audio.sfx('error'); toast(t('battle.unlockAfter', { n: UNLOCKS[key] }), 'bad'); return; }
  S().toggles[key] = !S().toggles[key];
  applyAutoToggles(); audio.sfx('tap'); persistSoon(); hudCache = {};
}

// --- field input (drag to merge) ---
function bindFieldInput() {
  const cv = $('#field');
  let down = null;
  cv.addEventListener('pointerdown', (e) => {
    const b = G.battle, r = G.renderer;
    if (!b || b.over || paused) return;
    const p = r.toLogical(e.clientX, e.clientY);
    const slot = r.slotAt(p);
    if (slot >= 0 && b.slots[slot]) {
      down = { slot, x0: p.x, y0: p.y, moved: false, id: e.pointerId };
      r.drag = { slot, x: p.x, y: p.y };
      r.highlight = slot;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    e.preventDefault();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!down || e.pointerId !== down.id) return;
    const r = G.renderer;
    const p = r.toLogical(e.clientX, e.clientY);
    if (Math.hypot(p.x - down.x0, p.y - down.y0) > 8) down.moved = true;
    r.drag.x = p.x; r.drag.y = p.y;
    r.highlight = r.slotAt({ x: p.x, y: p.y - 18 }); // point above the finger
    if (r.highlight < 0) r.highlight = r.slotAt(p);
    e.preventDefault();
  });
  const end = (e) => {
    if (!down || e.pointerId !== down.id) return;
    const b = G.battle, r = G.renderer;
    const from = down.slot;
    const target = r.highlight;
    if (b && down.moved && target >= 0 && target !== from && b.slots[from]) {
      if (b.drop(from, target) === 'merge') vibrate(S().settings.vibrate, 18); else audio.sfx('tap');
    } else if (b && !down.moved && b.slots[from]) {
      const w = b.slots[from];
      const dps = b.wispDamage(w) * b.wispRate(w);
      toast(t(w.tier >= MAX_TIER ? 'battle.wispInfoAwake' : 'battle.wispInfo', { name: t(`wisp.${w.el}.name`), tier: w.tier, dps: fmt(dps) }));
    }
    down = null; r.drag = null; r.highlight = -1;
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
}

// --- loop ---
function startLoop() { stopLoop(); lastFrame = performance.now(); acc = 0; rafId = requestAnimationFrame(frame); }
function stopLoop() { if (rafId) cancelAnimationFrame(rafId); rafId = 0; }
function pauseLoop(v) {
  if (G.screen !== 'battle') return;
  paused = v;
  if (v) { stopLoop(); sdk.gameplayStop(); }
  else if (!rafId && G.battle && !resultShown) { sdk.gameplayStart(); startLoop(); }
}

const STEP = 1 / 30;
function frame(now) {
  rafId = requestAnimationFrame(frame);
  let dt = (now - lastFrame) / 1000;
  lastFrame = now;
  if (!(dt > 0)) dt = 0; // first frame timestamps can precede performance.now()
  if (dt > 0.25) dt = 0.25;
  const b = G.battle, s = S();
  if (!b) return;
  if (s.settings.saver && (frameSkip = (frameSkip + 1) % 2) === 1) { acc += dt * s.toggles.speed; return; }
  if (!paused) {
    acc += dt * s.toggles.speed;
    let n = 0;
    while (acc >= STEP && n < 16) { b.step(STEP); acc -= STEP; n++; }
    if (n >= 16) acc = 0;
  }
  const evs = b.events;
  handleEvents(evs);
  G.renderer.consume(evs);
  evs.length = 0;
  G.renderer.draw(b, s.settings.saver ? dt * 2 : dt);
  updateHud();
  if (tutorialState) updateTutorial(false, dt);
  else updateTips(dt);
  achTimer += dt;
  if (achTimer > 1) { achTimer = 0; announceAchievements(); }
  if (b.over && !resultShown) onBattleOver();
}

function handleEvents(evs) {
  const s = S(), b = G.battle;
  for (const ev of evs) {
    switch (ev.t) {
      case 'shoot': audio.sfx('shoot'); break;
      case 'hit': audio.sfx('hit'); break;
      case 'boom': audio.sfx('boom'); break;
      case 'bolt': audio.sfx('bolt'); break;
      case 'kill':
        audio.sfx(ev.boss ? 'boom' : 'kill');
        s.stats.kills++; addQuestProgress(s, 'kills', 1); addEventKills(s, G.event, 1);
        if (ev.boss) {
          s.stats.bosses = (s.stats.bosses || 0) + 1; addQuestProgress(s, 'boss', 1);
          if (!s.stats.bossKinds.includes(ev.type)) s.stats.bossKinds.push(ev.type);
        }
        break;
      case 'merge':
        audio.sfx('merge', ev.tier);
        s.stats.merges = (s.stats.merges || 0) + 1; addQuestProgress(s, 'merges', 1);
        if (ev.tier > (s.stats.maxTier || 1)) s.stats.maxTier = ev.tier;
        if (tutorialState && tutorialState.step <= 1) { tutorialState.step = 2; tutorialState.t = 0; updateTutorial(true); }
        break;
      case 'awaken':
        audio.sfx('awaken'); vibrate(s.settings.vibrate, 80);
        showBanner(t('battle.awakened'), 'awaken', t(`wisp.${ev.el}.name`));
        showTip('awaken');
        break;
      case 'summon':
        audio.sfx('summon'); s.stats.summons = (s.stats.summons || 0) + 1; addQuestProgress(s, 'summons', 1);
        if (ev.tier > (s.stats.maxTier || 1)) s.stats.maxTier = ev.tier;
        break;
      case 'wave':
        audio.sfx('wave');
        if (ev.wave > 1) addQuestProgress(s, 'waves', 1);
        showBanner(b.endless ? t('battle.wave', { n: ev.wave }) : t('battle.waveOf', { n: ev.wave, total: WAVES_PER_STAGE }), '');
        break;
      case 'boss':
        audio.sfx('boss'); showBanner(t('battle.bossIncoming'), 'boss', t(`enemy.${ev.type}.name`));
        if (ev.type === 'moth') showTip('moth');
        else if (b.skillCd.flare <= 0) showTip('flare');
        break;
      case 'flare': audio.sfx('flare'); s.stats.flares = (s.stats.flares || 0) + 1; addQuestProgress(s, 'flares', 1); break;
      case 'stillness': audio.sfx('still'); break;
      case 'nova': audio.sfx('nova'); break;
      case 'stun': audio.sfx('stun'); break;
      case 'execute': audio.sfx('execute'); break;
      case 'heal': audio.sfx('heal'); showTip('mender'); break;
      case 'shroud': audio.sfx('shroud'); break;
      case 'leak': audio.sfx('leak'); vibrate(s.settings.vibrate, ev.dmg > 1 ? 60 : 15); { const hb = $('.hp-box'); hb.classList.remove('hurt'); void hb.offsetWidth; hb.classList.add('hurt'); } break;
      default: break;
    }
  }
}

function showBanner(text, cls, sub) {
  const el = $('#banner');
  el.className = 'banner';
  el.innerHTML = esc(text) + (sub ? `<small>${esc(sub)}</small>` : '');
  void el.offsetWidth;
  el.className = `banner show ${cls}`;
}

function announceAchievements() {
  const fresh = newlyCompleted(S(), G.knownAchievements);
  if (!fresh.length) return;
  audio.sfx('achieve');
  toast(fresh.length === 1 ? t('ach.unlocked', { name: t(`ach.${fresh[0].id}`) }) : t('ach.unlockedMany', { n: fresh.length }), 'good ach');
}

function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; const el = document.getElementById(id); if (el) el.textContent = v; } }
function updateHud() {
  const b = G.battle, s = S();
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
    const total = SKILLS[id].cd * (1 - (b.mods.cdr || 0));
    btn.querySelector('.cd').style.height = locked ? '0%' : `${Math.min(100, (cd / total) * 100)}%`;
    let num = btn.querySelector('.cd-num');
    if (!num) { num = document.createElement('span'); num.className = 'cd-num'; btn.appendChild(num); }
    num.textContent = !locked && cd > 0 ? String(Math.ceil(cd)) : '';
  }
  for (const btn of $('#empower-row').children) {
    const el = btn.dataset.el;
    const lv = b.empower[el];
    const key = `${lv}|${b.canEmpower(el)}`;
    if (hudCache['e' + el] === key) continue;
    hudCache['e' + el] = key;
    btn.querySelector('.emp-lv').textContent = lv > 0 ? `+${lv}` : '';
    const max = lv >= EMPOWER_MAX;
    btn.classList.toggle('max', max);
    btn.classList.toggle('ok', b.canEmpower(el));
    btn.querySelector('.cost').innerHTML = max ? esc(t('common.max')) : `${icon('ember')}<b>${fmt(b.empowerCost(el))}</b>`;
  }
  const u = b.mods.unlocked;
  const togKey = `${b.auto.summon}${b.auto.merge}${b.auto.cast}${s.toggles.speed}${u.autoSummon}${u.autoMerge}${u.autoCast}`;
  if (hudCache.tog !== togKey) {
    hudCache.tog = togKey;
    const set = (id, on, unlocked) => { const el = document.getElementById(id); el.classList.toggle('on', on); el.classList.toggle('locked', !unlocked); };
    set('tog-summon', b.auto.summon, u.autoSummon);
    set('tog-merge', b.auto.merge, u.autoMerge);
    set('tog-cast', b.auto.cast, u.autoCast);
    set('tog-speed', s.toggles.speed > 1, true);
    $('#speed-label').textContent = `x${s.toggles.speed}`;
  }
  // Boss HP bar
  let boss = null;
  for (const e of b.enemies) if (!e.dead && e.boss && (!boss || e.maxHp > boss.maxHp)) boss = e;
  const bar = $('#boss-bar');
  if (boss) {
    if (hudCache.bossId !== boss.id) {
      hudCache.bossId = boss.id;
      bar.classList.remove('hidden');
      bar.querySelector('.boss-name').textContent = t(`enemy.${boss.type}.name`);
    }
    const w = Math.max(0, boss.hp / boss.maxHp * 100).toFixed(1) + '%';
    if (hudCache.bossW !== w) { hudCache.bossW = w; bar.querySelector('.boss-fill').style.width = w; }
    bar.classList.toggle('shield', boss.shieldT > 0);
  } else if (hudCache.bossId) { hudCache.bossId = null; bar.classList.add('hidden'); }
}

// --- tutorial ---
function findMergePair() {
  const b = G.battle;
  for (let i = 0; i < SLOT_COUNT; i++) for (let j = i + 1; j < SLOT_COUNT; j++) if (b.canMerge(i, j)) return [i, j];
  return null;
}
function tutorialParts() {
  const box = $('#tutorial');
  let arrow = box.querySelector('.tut-arrow');
  if (!arrow) { arrow = document.createElement('div'); arrow.className = 'tut-arrow'; arrow.textContent = '▼'; box.appendChild(arrow); }
  return { box, text: box.querySelector('.tut-text'), hand: box.querySelector('.tut-hand'), arrow };
}
function updateTutorial(force, dt = 0) {
  const { box, text, hand, arrow } = tutorialParts();
  const b = G.battle, r = G.renderer;
  if (!tutorialState || !b) { if (!tipState) box.classList.add('hidden'); return; }
  const ts = tutorialState;
  ts.t += dt;
  box.classList.remove('hidden');
  if (ts.step === 0) {
    const pair = b.stats.summons >= 2 ? findMergePair() : null;
    if (pair) { ts.step = 1; ts.pair = pair; ts.t = 0; force = true; }
    else {
      const key = b.stats.summons >= 2 ? 'tutorial.summonMore' : 'tutorial.summon';
      if (force || text.dataset.k !== key) { text.dataset.k = key; text.textContent = t(key); }
      hand.style.display = 'none'; arrow.style.display = '';
      return;
    }
  }
  if (ts.step === 1) {
    arrow.style.display = 'none';
    if (force || text.dataset.k !== 'tutorial.merge') { text.dataset.k = 'tutorial.merge'; text.textContent = t('tutorial.merge'); }
    if (!ts.pair || !b.canMerge(ts.pair[0], ts.pair[1])) { ts.pair = findMergePair(); if (!ts.pair) { ts.step = 0; return; } }
    const a = slotCenter(ts.pair[0]), c = slotCenter(ts.pair[1]);
    const k = (ts.t % 1.6) / 1.2;
    const e = Math.min(1, k);
    hand.style.display = '';
    hand.style.left = (r.ox + (a.x + (c.x - a.x) * e) * r.scale) + 'px';
    hand.style.top = (r.oy + (a.y + (c.y - a.y) * e) * r.scale) + 'px';
    hand.style.opacity = k > 1 ? 0 : 1;
    return;
  }
  if (ts.step === 2) {
    arrow.style.display = 'none'; hand.style.display = 'none';
    if (force || text.dataset.k !== 'tutorial.done') { text.dataset.k = 'tutorial.done'; text.textContent = t('tutorial.done'); }
    if (ts.t > 4) { tutorialState = null; S().tutorial = 99; persistSoon(); box.classList.add('hidden'); }
  }
}

// --- one-time contextual tips (after the tutorial) ---
function showTip(key) {
  const s = S();
  if (tutorialState || s.tips[key] || tipState) return;
  s.tips[key] = 1; persistSoon();
  tipState = { key, t: 0 };
  const { box, text, hand, arrow } = tutorialParts();
  hand.style.display = 'none'; arrow.style.display = key === 'empower' ? '' : 'none';
  text.dataset.k = 'tip.' + key; text.textContent = t('tip.' + key);
  box.classList.remove('hidden');
}
function updateTips(dt) {
  const b = G.battle;
  if (tipState) {
    tipState.t += dt;
    if (tipState.t > 5) { tipState = null; $('#tutorial').classList.add('hidden'); }
    return;
  }
  if (b.emptySlots().length === 0 && b.deck.some((el) => b.canEmpower(el))) showTip('empower');
}

// --- end of battle ---
function onBattleOver() {
  resultShown = true;
  sdk.gameplayStop();
  if (!G.battle.won && !G.battle.revived && sdk.adsSupported()) offerRevive();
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
      m.close(); G.battle.revive(); resultShown = false; paused = false;
      sdk.gameplayStart(); if (!rafId) startLoop(); toast(t('revive.done'), 'good');
    } else toast(t('ads.unavailable'), 'bad');
  });
  $('#rv-no', m.el).addEventListener('click', () => { m.close(); showResults(); });
}

function showResults() {
  stopLoop();
  const s = S();
  const b = G.battle;
  const r = b.rewards();
  const firstClear = b.won && !b.endless && b.stage > s.cleared;
  const firstEver = firstClear && b.stage > s.bestCleared;
  s.stats.runs++;
  if (firstClear) { s.cleared = b.stage; s.stage = Math.min(b.stage + 1, s.cleared + 1); }
  if (s.cleared > s.bestCleared) s.bestCleared = s.cleared;
  let newRecord = false;
  if (b.endless && b.stats.wavesCleared > s.endlessBest) { s.endlessBest = b.stats.wavesCleared; newRecord = true; }
  grant(r);
  if (tutorialState) { tutorialState = null; s.tutorial = 99; }
  tipState = null;
  persist();
  $('#tutorial').classList.add('hidden');
  $('#boss-bar').classList.add('hidden');
  if (b.won) { audio.sfx('win'); if (firstClear) sdk.happytime(); }
  else if (b.revived || !sdk.adsSupported()) audio.sfx('lose');
  announceAchievements();

  // Unlock notes (only the first time ever, not after a Dawn)
  const notes = [];
  if (firstEver) {
    for (const [f, n] of Object.entries(UNLOCKS)) if (n === b.stage && f !== 'dawn') notes.push(t(`unlock.${f}`));
    for (const id of WISP_IDS) if (WISPS[id].unlock === b.stage + 1) notes.push(t('unlock.wisp', { name: t(`wisp.${id}.name`) }));
    if (b.stage === ENDLESS_UNLOCK_STAGE) notes.push(t('unlock.endless'));
    if (b.stage === DAWN_UNLOCK) notes.push(t('unlock.dawn'));
    if (b.stage % STAGES_PER_REGION === 0) notes.push(t('unlock.region', { name: regionName(b.stage + 1) }));
  }
  const ads = sdk.adsSupported() && (r.moon > 0 || r.essence > 0);
  const title = b.won ? t('result.victory') : (b.endless ? t('result.endlessOver') : t('result.defeat'));
  const tipIdx = (s.stats.runs % 6) + 1;
  const m = openModal(`
    <h2 class="${b.won ? 'win' : 'lose'}">${esc(title)}</h2>
    ${newRecord ? `<p><span class="badge gold">${esc(t('result.newRecord'))}</span></p>` : ''}
    <div class="stat-line"><span>${esc(t('result.waves'))}</span><b>${b.stats.wavesCleared}${b.endless ? '' : ' / ' + WAVES_PER_STAGE}</b></div>
    <div class="stat-line"><span>${esc(t('result.kills'))}</span><b>${fmt(b.stats.kills)}</b></div>
    <div class="stat-line"><span>${esc(t('result.merges'))}</span><b>${fmt(b.stats.merges)}</b></div>
    ${G.event ? `<p class="small"><span class="badge gold">${icon('sparkle')} ${esc(t('event.bonus', { n: Math.round(EVENT_MOON_BONUS * 100) }))}</span></p>` : ''}
    ${rewardHtml(r)}
    ${notes.map((n) => `<div class="unlock-note">${esc(n)}</div>`).join('')}
    ${!b.won && !b.endless ? `<p class="small">${esc(t('result.tip' + tipIdx))}</p>` : ''}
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
      m.el.querySelectorAll('.reward span').forEach((el, i) => { el.textContent = fmt([r.moon, r.essence].filter(Boolean)[i] * 2); });
    } else toast(t('ads.unavailable'), 'bad');
  });
  const leave = async (next) => {
    m.close();
    if (s.stats.runs >= 3) await sdk.showMidgame(); // natural break only
    next();
  };
  const nb = $('#rs-next', m.el);
  if (nb) nb.addEventListener('click', () => leave(() => startBattle(Math.min(b.stage + 1, s.cleared + 1), false)));
  const rb = $('#rs-retry', m.el);
  if (rb) rb.addEventListener('click', () => leave(() => startBattle(b.stage, b.endless)));
  $('#rs-home', m.el).addEventListener('click', () => leave(() => {
    goHome();
    setTab(firstEver && b.stage === DAWN_UNLOCK ? 'dawn' : 'play');
    if (firstEver && s.cleared <= 2) setTimeout(() => { if (G.screen === 'home' && !anyModalOpen()) toast(t('hint.upgrade'), 'good'); }, 600);
    if (unlockedWisps(s).length > 5 && !s.tips.deck) { s.tips.deck = 1; setTimeout(() => toast(t('tip.deck'), 'good'), 1200); }
  }));
}

function openPause() {
  const b = G.battle;
  if (!b || b.over) return;
  pauseLoop(true);
  const m = openModal(`
    <h2>${esc(t('pause.title'))}</h2>
    <div class="btn-col">
      <button class="btn btn-gold btn-block btn-xl" data-close>${icon('play')}<span>${esc(t('pause.resume'))}</span></button>
      <button class="btn btn-ghost btn-block" id="ps-settings">${icon('gear')}<span>${esc(t('settings.title'))}</span></button>
      <button class="btn btn-ghost btn-block" id="ps-quit">${esc(t('pause.quit'))}</button>
    </div>
    <p class="small">${esc(t('pause.quitHint'))}</p>`, { center: true, dismissable: true });
  m.onClose = () => { if (G.screen === 'battle' && !resultShown && !anyModalOpen()) pauseLoop(false); };
  $('#ps-settings', m.el).addEventListener('click', () => { m.onClose = null; m.close(); openSettings(); watchModalsClosed(); });
  $('#ps-quit', m.el).addEventListener('click', () => { m.onClose = null; m.close(); b.over = true; b.won = false; b.revived = true; resultShown = true; showResults(); });
}
function watchModalsClosed() {
  const iv = setInterval(() => { if (!anyModalOpen()) { clearInterval(iv); if (G.screen === 'battle' && !resultShown) pauseLoop(false); } }, 200);
}

// ------------------------------------------------------------------ layout
function onResize(force) {
  const r = G.renderer;
  if (!r) return;
  const rect = $('#field-wrap').getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;
  const key = `${Math.floor(rect.width)}x${Math.floor(rect.height)}:${S().settings.saver}:${window.devicePixelRatio}`;
  if (r.sizeKey === key && force !== true) return;
  r.sizeKey = key;
  r.resize(Math.floor(rect.width), Math.floor(rect.height), S().settings.saver);
  if (G.battle && G.screen === 'battle') r.draw(G.battle, 0);
}

boot().catch((e) => {
  console.error(e);
  const f = $('#screen-loading');
  if (f) f.insertAdjacentHTML('beforeend', '<p style="color:#ff9aa8;text-align:center;padding:0 20px">Failed to start. Please reload.<br>起動に失敗しました。再読み込みしてください。</p>');
});

// Debug hooks for automated tests: only on localhost, never on CrazyGames.
if (isDev) window.__debug = {
  state: () => G.battle && { wave: G.battle.wave, hp: G.battle.hp, embers: G.battle.embers, slots: G.battle.slots.map((w) => w && `${w.el}${w.tier}`), merges: G.battle.stats.merges, kills: G.battle.stats.kills, screen: G.screen },
  pair: () => {
    if (!G.battle) return null;
    const pr = findMergePair(); if (!pr) return null;
    const rect = $('#field').getBoundingClientRect(), r = G.renderer;
    return pr.map((i) => { const c = slotCenter(i); return { x: rect.left + r.ox + c.x * r.scale, y: rect.top + r.oy + c.y * r.scale }; });
  },
  save: () => G.save,
  sim: (secs) => { const b = G.battle; if (!b) return; b.auto = { summon: true, merge: true, cast: true }; for (let i = 0; i < secs * 30 && !b.over; i++) { b.step(1 / 30); if (b.events.length > 500) { handleEvents(b.events.filter((e) => e.t === 'kill' || e.t === 'merge')); b.events.length = 0; } } },
  setSave: (patch) => { Object.assign(G.save, patch); persist(); },
  forceTier: (slot, el, tier) => { const b = G.battle; if (b) { b.slots[slot] = b.makeWisp(el, tier); } },
  merge: (a, c) => G.battle && G.battle.drop(a, c),
  spawn: (type, d) => { const b = G.battle; if (b) { const e = b.spawnEnemy(type, d || 0); return !!e; } return false; },
};
void ENEMIES; void renderCurrencies;
