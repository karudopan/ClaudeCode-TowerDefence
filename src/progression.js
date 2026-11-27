// Long-term systems: Dawn (prestige), talents, achievements, skins,
// seasonal events and the daily login gift. Pure functions on the save object.
import {
  DAWN_UNLOCK, sunstonesFor, DAWN_TALENTS, DAWN_IDS, talentCost, SANCTUM_IDS, ACHIEVEMENTS,
  EVENTS, EVENT_GOAL, EVENT_MOON_BONUS, LOGIN_REWARDS, SKINS,
} from './data.js';
import { todayKey, rewardScale, essenceBonus, maxSpeed } from './meta.js';

// ---------------------------------------------------------------- Dawn
export function dawnUnlocked(save) { return Math.max(save.cleared, save.bestCleared) >= DAWN_UNLOCK; }
export function canDawn(save) { return save.cleared >= DAWN_UNLOCK; }
export function dawnGain(save) { return sunstonesFor(save.cleared); }
/** Stages already cleared right after a Dawn (talent "Memory"). */
export function memoryStart(save) {
  const lv = save.talents.memory || 0;
  return Math.max(0, Math.min(lv * DAWN_TALENTS.memory.per, save.bestCleared - 5));
}
/**
 * Perform a Dawn: trade this cycle's stage progress, Moonstones and Sanctum
 * levels for Sunstones. Wisp levels, Essence, records and cosmetics are kept.
 */
export function performDawn(save) {
  if (!canDawn(save)) return 0;
  const gain = dawnGain(save);
  save.sun += gain;
  save.sunTotal += gain;
  save.dawns++;
  save.moon = 0;
  for (const id of SANCTUM_IDS) save.sanctum[id] = 0;
  save.cleared = memoryStart(save);
  save.stage = save.cleared + 1;
  return gain;
}
export function canBuyTalent(save, id) {
  const lv = save.talents[id] || 0;
  return lv < DAWN_TALENTS[id].max && save.sun >= talentCost(id, lv);
}
export function buyTalent(save, id) {
  if (!canBuyTalent(save, id)) return false;
  save.sun -= talentCost(id, save.talents[id] || 0);
  save.talents[id] = (save.talents[id] || 0) + 1;
  if (id === 'swift' && save.toggles.speed > maxSpeed(save)) save.toggles.speed = 1;
  return true;
}
export { DAWN_IDS };

// ---------------------------------------------------------------- Achievements
export function achievementProgress(save, a) {
  switch (a.stat) {
    case 'bestCleared': return Math.max(save.bestCleared, save.cleared);
    case 'endlessBest': return save.endlessBest;
    case 'dawns': return save.dawns;
    case 'loginDays': return save.login.days;
    case 'bossKinds': return save.stats.bossKinds.length;
    default: return save.stats[a.stat] || 0;
  }
}
export function achievementDone(save, a) { return achievementProgress(save, a) >= a.target; }
export function achievementClaimable(save, a) { return achievementDone(save, a) && !save.achievements[a.id]; }
export function claimableAchievements(save) { return ACHIEVEMENTS.filter((a) => achievementClaimable(save, a)); }
/** Claims and applies rewards. Returns the reward object or null. */
export function claimAchievement(save, id) {
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  if (!a || !achievementClaimable(save, a)) return null;
  save.achievements[id] = 1;
  const r = a.reward;
  if (r.essence) save.essence += r.essence;
  if (r.sun) { save.sun += r.sun; save.sunTotal += r.sun; }
  if (r.skin) unlockSkin(save, r.skin);
  return r;
}
/** Achievements newly completed since `known` (a Set of ids). Used for popups. */
export function newlyCompleted(save, known) {
  const out = [];
  for (const a of ACHIEVEMENTS) if (!known.has(a.id) && achievementDone(save, a)) { known.add(a.id); out.push(a); }
  return out;
}

// ---------------------------------------------------------------- Skins
export function unlockSkin(save, id) {
  if (!SKINS[id] || save.skins.includes(id)) return false;
  save.skins.push(id);
  return true;
}
export function skinSource(id) {
  if (id === 'classic') return { type: 'default' };
  const a = ACHIEVEMENTS.find((x) => x.reward.skin === id);
  if (a) return { type: 'achievement', id: a.id };
  const e = EVENTS.find((x) => x.skin === id);
  if (e) return { type: 'event', id: e.id };
  return { type: 'default' };
}

// ---------------------------------------------------------------- Seasonal events
function inRange(m, d, from, to) {
  const v = m * 100 + d, a = from[0] * 100 + from[1], b = to[0] * 100 + to[1];
  return a <= b ? v >= a && v <= b : v >= a || v <= b; // wraps the new year
}
/** Active event for a date (or forced id for testing). */
export function activeEvent(date = new Date(), forced = null) {
  if (forced) return EVENTS.find((e) => e.id === forced) || null;
  const m = date.getMonth() + 1, d = date.getDate();
  return EVENTS.find((e) => inRange(m, d, e.from, e.to)) || null;
}
/** Unique key per event occurrence (winter belongs to the year it started). */
export function eventKey(ev, date = new Date()) {
  let y = date.getFullYear();
  if (ev.from[0] > ev.to[0] && date.getMonth() + 1 <= ev.to[0]) y--;
  return `${ev.id}-${y}`;
}
export function eventEnds(ev, date = new Date()) {
  let y = date.getFullYear();
  if (ev.from[0] > ev.to[0] && date.getMonth() + 1 >= ev.from[0]) y++;
  let end = new Date(y, ev.to[0] - 1, ev.to[1], 23, 59, 59);
  if (end < date) end = new Date(y + 1, ev.to[0] - 1, ev.to[1], 23, 59, 59); // forced/test events
  return end;
}
export function syncEvent(save, ev, date = new Date()) {
  if (!ev) return;
  const key = eventKey(ev, date);
  if (save.event.key !== key) save.event = { key, kills: 0, claimed: false };
}
export function addEventKills(save, ev, n) { if (ev && save.event.key) save.event.kills += n; }
export function eventGoalDone(save) { return save.event.kills >= EVENT_GOAL; }
export function claimEvent(save, ev) {
  if (!ev || save.event.claimed || !eventGoalDone(save)) return false;
  save.event.claimed = true;
  unlockSkin(save, ev.skin);
  return true;
}
export { EVENT_GOAL, EVENT_MOON_BONUS };

// ---------------------------------------------------------------- Daily login gift
function dayDiff(aKey, bKey) {
  const p = (k) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((p(bKey) - p(aKey)) / 86400000);
}
/** Returns the day index (1-7) of today's gift if it hasn't been claimed yet, else 0. */
export function pendingLogin(save, now = new Date()) {
  const today = todayKey(now);
  if (save.login.last === today) return 0;
  const consecutive = save.login.last && dayDiff(save.login.last, today) === 1;
  return consecutive ? (save.login.streak % LOGIN_REWARDS.length) + 1 : 1;
}
export function loginReward(save, day) {
  const r = LOGIN_REWARDS[day - 1];
  const out = {
    moon: Math.round((r.moon || 0) * 60 * rewardScale(save)),
    essence: Math.round((r.essence || 0) * 15 * (1 + save.cleared * 0.2) * essenceBonus(save)),
    sun: 0,
  };
  if (r.sun && Math.max(save.bestCleared, save.cleared) >= DAWN_UNLOCK) out.sun = r.sun;
  return out;
}
export function claimLogin(save, mult = 1, now = new Date()) {
  const day = pendingLogin(save, now);
  if (!day) return null;
  const r = loginReward(save, day);
  save.moon += r.moon * mult; save.essence += r.essence * mult;
  if (r.sun) { save.sun += r.sun; save.sunTotal += r.sun; }
  save.login.last = todayKey(now);
  save.login.streak = day;
  save.login.days++;
  return { day, moon: r.moon * mult, essence: r.essence * mult, sun: r.sun };
}
