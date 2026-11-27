// Meta progression: save shape, derived modifiers, offline rewards, quests.
import {
  SANCTUM, SANCTUM_IDS, sanctumCost, WISPS, WISP_IDS, wispLevelCost, WISP_MAX_LEVEL,
  UNLOCKS, BASE_OFFLINE_HOURS, OFFLINE_MIN_SECONDS, stageRewardMult, DAILY_QUESTS, DECK_SIZE,
  DAWN_TALENTS, DAWN_IDS, SKIN_IDS,
} from './data.js';

export const SAVE_VERSION = 2;

export function newSave() {
  const wispLevels = {};
  for (const id of WISP_IDS) wispLevels[id] = 1;
  const sanctum = {};
  for (const id of SANCTUM_IDS) sanctum[id] = 0;
  const talents = {};
  for (const id of DAWN_IDS) talents[id] = 0;
  return {
    v: SAVE_VERSION,
    moon: 0,
    essence: 0,
    sun: 0,               // Sunstones (prestige currency, never reset)
    sunTotal: 0,
    stage: 1,             // currently selected stage
    cleared: 0,           // highest stage cleared in the current Dawn cycle
    bestCleared: 0,       // highest stage ever cleared (unlocks never get lost)
    endlessBest: 0,
    dawns: 0,
    wispLevels,
    sanctum,
    talents,
    deck: ['ember', 'frost', 'gale'],
    deckLocked: false,
    lastSeen: Date.now(),
    tutorial: 0,          // 0 = not started, 99 = done
    tips: {},
    settings: { lang: null, sfx: true, music: true, vibrate: true, saver: false, dmgNumbers: true },
    toggles: { autoSummon: true, autoMerge: true, autoCast: true, speed: 1 },
    daily: { day: '', progress: {}, claimed: {}, ids: [] },
    login: { last: '', streak: 0, days: 0 },
    achievements: {},     // id -> 1 claimed
    skins: ['classic'],
    skin: 'classic',
    event: { key: '', kills: 0, claimed: false },
    luckyChestAt: 0,
    stats: { runs: 0, kills: 0, merges: 0, summons: 0, flares: 0, bosses: 0, maxTier: 1, bossKinds: [], playSeconds: 0, chests: 0 },
  };
}

/** Merge a loaded save onto defaults so new fields always exist. */
export function migrate(s) {
  const d = newSave();
  if (!s || typeof s !== 'object') return d;
  const out = { ...d, ...s };
  for (const k of ['wispLevels', 'sanctum', 'talents', 'settings', 'toggles', 'daily', 'stats', 'login', 'event', 'tips', 'achievements']) {
    out[k] = { ...d[k], ...((s[k] && typeof s[k] === 'object') ? s[k] : {}) };
  }
  for (const k of ['moon', 'essence', 'sun', 'sunTotal', 'stage', 'cleared', 'bestCleared', 'endlessBest', 'dawns']) {
    if (!Number.isFinite(out[k]) || out[k] < 0) out[k] = d[k];
  }
  if (!Array.isArray(out.stats.bossKinds)) out.stats.bossKinds = [];
  out.bestCleared = Math.max(out.bestCleared, out.cleared);
  out.stage = Math.max(1, Math.min(out.stage, out.cleared + 1));
  out.skins = (Array.isArray(out.skins) ? out.skins : d.skins).filter((id) => SKIN_IDS.includes(id));
  if (!out.skins.includes('classic')) out.skins.unshift('classic');
  if (!out.skins.includes(out.skin)) out.skin = 'classic';
  out.deck = (Array.isArray(out.deck) ? out.deck : d.deck).filter((id) => WISP_IDS.includes(id) && isWispUnlocked(out, id));
  if (out.deck.length === 0) out.deck = d.deck.slice();
  if (out.toggles.speed > maxSpeed(out)) out.toggles.speed = 1;
  out.v = SAVE_VERSION;
  return out;
}

// Unlocks use the best-ever progress so a Dawn never takes features away.
export function isWispUnlocked(save, id) { return Math.max(save.cleared, save.bestCleared || 0) + 1 >= WISPS[id].unlock; }
export function unlockedWisps(save) { return WISP_IDS.filter((id) => isWispUnlocked(save, id)); }
export function isFeatureUnlocked(save, f) { return Math.max(save.cleared, save.bestCleared || 0) >= UNLOCKS[f]; }
export function maxSpeed(save) { return save.talents && save.talents.swift > 0 ? 3 : 2; }

/** Deck used in battle: chosen deck, auto-filled up to DECK_SIZE from unlocked wisps. */
export function battleDeck(save) {
  const un = unlockedWisps(save);
  const deck = save.deck.filter((id) => un.includes(id));
  if (save.deckLocked && deck.length >= 3) return deck.slice(0, DECK_SIZE);
  for (const id of un) { if (deck.length >= DECK_SIZE) break; if (!deck.includes(id)) deck.push(id); }
  return deck.slice(0, DECK_SIZE);
}

const T = (save, id) => (save.talents && save.talents[id]) || 0;
export function talentValue(id, lv) { return DAWN_TALENTS[id].per * lv; }

/** Multiplier applied to all Moonstone rewards (battle, idle, quests, chest). */
export function moonBonus(save) { return (1 + SANCTUM.moonlight.per * save.sanctum.moonlight) * (1 + talentValue('bounty', T(save, 'bounty'))); }
export function essenceBonus(save) { return 1 + talentValue('bloom', T(save, 'bloom')); }
/** Scale for flat rewards (quests, chest, login) that follow current progress. */
export function rewardScale(save) { return stageRewardMult(Math.max(1, save.cleared + 1)) * (1 + talentValue('bounty', T(save, 'bounty'))); }

/** @param {object} [opt] {eventBonus:number} */
export function computeMods(save, opt = {}) {
  const s = save.sanctum;
  return {
    dmgMult: Math.pow(1 + SANCTUM.might.per, s.might) * Math.pow(1 + DAWN_TALENTS.radiance.per, T(save, 'radiance')),
    rateMult: 1 + SANCTUM.haste.per * s.haste,
    emberMult: 1 + SANCTUM.fortune.per * s.fortune,
    bonusHp: SANCTUM.bulwark.per * s.bulwark,
    startEmbers: SANCTUM.headstart.per * s.headstart,
    summonDiscount: SANCTUM.thrift.per * s.thrift,
    critChance: 0.05 + SANCTUM.precision.per * s.precision,
    moonMult: moonBonus(save) * (1 + (opt.eventBonus || 0)),
    essMult: essenceBonus(save),
    heart: T(save, 'heart'),
    twin: talentValue('twin', T(save, 'twin')),
    cdr: talentValue('echo', T(save, 'echo')),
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
  return base * moonBonus(save) * (1 + 0.1 * save.sanctum.dreaming) * (1 + talentValue('golden', T(save, 'golden')));
}
export function offlineCapHours(save) { return BASE_OFFLINE_HOURS + SANCTUM.dreaming.per * save.sanctum.dreaming + T(save, 'golden'); }

/** Returns null when nothing to claim. Guards against clock rollback. */
export function computeOffline(save, now = Date.now()) {
  const last = save.lastSeen || now;
  const secs = (now - last) / 1000;
  if (!Number.isFinite(secs) || secs < OFFLINE_MIN_SECONDS) return null;
  const capS = offlineCapHours(save) * 3600;
  const capped = Math.min(secs, capS);
  const moon = Math.floor(offlineRatePerMin(save) * capped / 60);
  const essence = Math.floor((capped / 3600) * 2 * Math.pow(1.2, save.cleared) * essenceBonus(save));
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
  return {
    moon: Math.round((q.reward.moon || 0) * 60 * rewardScale(save)),
    essence: Math.round((q.reward.essence || 0) * 12 * (1 + save.cleared * 0.2) * essenceBonus(save)),
  };
}
export function addQuestProgress(save, id, n) {
  if (!save.daily.ids.includes(id)) return;
  save.daily.progress[id] = (save.daily.progress[id] || 0) + n;
}
export function questDone(save, id) { return (save.daily.progress[id] || 0) >= questDef(id).target; }

// --- lucky chest (rewarded ad or free cooldown) ---
export const LUCKY_CHEST_COOLDOWN = 15 * 60 * 1000;
export function luckyChestReward(save) {
  return { moon: Math.round(50 * rewardScale(save)), essence: Math.round((6 + save.cleared * 1.5) * essenceBonus(save)) };
}
