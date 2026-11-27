// Meta progression: save shape, derived modifiers, offline rewards, quests.
import {
  SANCTUM, SANCTUM_IDS, sanctumCost, WISPS, WISP_IDS, wispLevelCost, WISP_MAX_LEVEL,
  UNLOCKS, BASE_OFFLINE_HOURS, OFFLINE_MIN_SECONDS, stageRewardMult, DAILY_QUESTS, DECK_SIZE,
} from './data.js';

export const SAVE_VERSION = 1;

export function newSave() {
  const wispLevels = {};
  for (const id of WISP_IDS) wispLevels[id] = 1;
  const sanctum = {};
  for (const id of SANCTUM_IDS) sanctum[id] = 0;
  return {
    v: SAVE_VERSION,
    moon: 0,
    essence: 0,
    stage: 1,            // currently selected stage
    cleared: 0,          // highest stage cleared
    endlessBest: 0,
    wispLevels,
    sanctum,
    deck: ['ember', 'frost', 'gale'],
    deckLocked: false,
    lastSeen: Date.now(),
    lastOfflineClaim: Date.now(),
    tutorial: 0,          // 0 = not started, 99 = done
    settings: { lang: null, sfx: true, music: true, vibrate: true, saver: false, dmgNumbers: true },
    toggles: { autoSummon: true, autoMerge: true, autoCast: true, speed: 1 },
    daily: { day: '', progress: {}, claimed: {}, ids: [] },
    luckyChestAt: 0,
    stats: { runs: 0, kills: 0, playSeconds: 0 },
  };
}

/** Merge a loaded save onto defaults so new fields always exist. */
export function migrate(s) {
  const d = newSave();
  if (!s || typeof s !== 'object') return d;
  const out = { ...d, ...s };
  out.wispLevels = { ...d.wispLevels, ...(s.wispLevels || {}) };
  out.sanctum = { ...d.sanctum, ...(s.sanctum || {}) };
  out.settings = { ...d.settings, ...(s.settings || {}) };
  out.toggles = { ...d.toggles, ...(s.toggles || {}) };
  out.daily = { ...d.daily, ...(s.daily || {}) };
  out.stats = { ...d.stats, ...(s.stats || {}) };
  for (const k of ['moon', 'essence', 'stage', 'cleared', 'endlessBest']) {
    if (!Number.isFinite(out[k]) || out[k] < 0) out[k] = d[k];
  }
  out.stage = Math.max(1, Math.min(out.stage, out.cleared + 1));
  out.deck = (Array.isArray(out.deck) ? out.deck : d.deck).filter((id) => isWispUnlocked(out, id));
  if (out.deck.length === 0) out.deck = d.deck.slice();
  out.v = SAVE_VERSION;
  return out;
}

export function isWispUnlocked(save, id) { return save.cleared + 1 >= WISPS[id].unlock; }
export function unlockedWisps(save) { return WISP_IDS.filter((id) => isWispUnlocked(save, id)); }
export function isFeatureUnlocked(save, f) { return save.cleared >= UNLOCKS[f]; }

/** Deck used in battle: chosen deck, auto-filled up to DECK_SIZE from unlocked wisps. */
export function battleDeck(save) {
  const un = unlockedWisps(save);
  const deck = save.deck.filter((id) => un.includes(id));
  if (save.deckLocked && deck.length >= 3) return deck.slice(0, DECK_SIZE);
  for (const id of un) { if (deck.length >= DECK_SIZE) break; if (!deck.includes(id)) deck.push(id); }
  return deck.slice(0, DECK_SIZE);
}

export function computeMods(save) {
  const s = save.sanctum;
  return {
    dmgMult: Math.pow(1 + SANCTUM.might.per, s.might),
    rateMult: 1 + SANCTUM.haste.per * s.haste,
    emberMult: 1 + SANCTUM.fortune.per * s.fortune,
    bonusHp: SANCTUM.bulwark.per * s.bulwark,
    startEmbers: SANCTUM.headstart.per * s.headstart,
    summonDiscount: SANCTUM.thrift.per * s.thrift,
    critChance: 0.05 + SANCTUM.precision.per * s.precision,
    moonMult: 1 + SANCTUM.moonlight.per * s.moonlight,
    wispLevels: { ...save.wispLevels },
    unlocked: {
      stillness: isFeatureUnlocked(save, 'stillness'),
      autoSummon: isFeatureUnlocked(save, 'autoSummon'),
      autoMerge: isFeatureUnlocked(save, 'autoMerge'),
      autoCast: isFeatureUnlocked(save, 'autoCast'),
    },
  };
}

// --- purchases ---
export function canBuySanctum(save, id) {
  const lv = save.sanctum[id];
  return lv < SANCTUM[id].max && save.moon >= sanctumCost(id, lv);
}
export function buySanctum(save, id) {
  if (!canBuySanctum(save, id)) return false;
  save.moon -= sanctumCost(id, save.sanctum[id]);
  save.sanctum[id]++;
  return true;
}
export function canLevelWisp(save, id) {
  const lv = save.wispLevels[id];
  if (lv >= WISP_MAX_LEVEL || !isWispUnlocked(save, id)) return false;
  const c = wispLevelCost(lv);
  return save.essence >= c.essence && save.moon >= c.moon;
}
export function levelWisp(save, id) {
  if (!canLevelWisp(save, id)) return false;
  const c = wispLevelCost(save.wispLevels[id]);
  save.essence -= c.essence; save.moon -= c.moon;
  save.wispLevels[id]++;
  return true;
}

// --- offline / idle rewards ---
/** Moonstones per minute while away, based on progress. */
export function offlineRatePerMin(save) {
  const progress = Math.max(1, save.cleared + 1);
  const base = 4 * stageRewardMult(progress) * (1 + save.endlessBest * 0.01);
  return base * (1 + SANCTUM.moonlight.per * save.sanctum.moonlight) * (1 + 0.1 * save.sanctum.dreaming);
}
export function offlineCapHours(save) { return BASE_OFFLINE_HOURS + SANCTUM.dreaming.per * save.sanctum.dreaming; }

/** Returns null when nothing to claim. Guards against clock rollback. */
export function computeOffline(save, now = Date.now()) {
  const last = save.lastSeen || now;
  let secs = (now - last) / 1000;
  if (!Number.isFinite(secs) || secs < OFFLINE_MIN_SECONDS) return null;
  const capS = offlineCapHours(save) * 3600;
  const capped = Math.min(secs, capS);
  const moon = Math.floor(offlineRatePerMin(save) * capped / 60);
  const essence = Math.floor((capped / 3600) * 2 * Math.pow(1.2, save.cleared));
  if (moon <= 0 && essence <= 0) return null;
  return { seconds: capped, rawSeconds: secs, capped: secs > capS, moon, essence };
}

// --- daily quests ---
export function todayKey(now = new Date()) {
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}
function hashStr(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

export function ensureDaily(save) {
  const key = todayKey();
  if (save.daily.day === key && save.daily.ids.length) return false;
  const ids = DAILY_QUESTS.map((q) => q.id);
  let h = hashStr(key);
  const pick = [];
  while (pick.length < 3) { const id = ids[h % ids.length]; if (!pick.includes(id)) pick.push(id); h = Math.imul(h ^ (h >>> 13), 2654435761) >>> 0; }
  save.daily = { day: key, progress: {}, claimed: {}, ids: pick };
  return true;
}
export function questDef(id) { return DAILY_QUESTS.find((q) => q.id === id); }
export function questReward(save, id) {
  const q = questDef(id);
  const scale = stageRewardMult(Math.max(1, save.cleared + 1));
  return { moon: Math.round((q.reward.moon || 0) * 60 * scale), essence: Math.round((q.reward.essence || 0) * 12 * (1 + save.cleared * 0.2)) };
}
export function addQuestProgress(save, id, n) {
  if (!save.daily.ids.includes(id)) return;
  save.daily.progress[id] = (save.daily.progress[id] || 0) + n;
}
export function questDone(save, id) { return (save.daily.progress[id] || 0) >= questDef(id).target; }

// --- lucky chest (rewarded ad or free cooldown) ---
export const LUCKY_CHEST_COOLDOWN = 15 * 60 * 1000;
export function luckyChestReward(save) {
  const scale = stageRewardMult(Math.max(1, save.cleared + 1));
  return { moon: Math.round(50 * scale), essence: Math.round(6 + save.cleared * 1.5) };
}
