// Shared mutable game state + persistence helpers used by every UI module.
import * as sdk from './sdk.js';
import { newSave, migrate } from './meta.js';

export const VERSION = '1.1.0';
export const SAVE_KEY = 'lanternkeep_save_v1';

export const G = {
  save: newSave(),
  screen: 'loading',
  tab: 'play',
  journalSeg: 'quests',
  battle: null,
  renderer: null,
  event: null,            // active seasonal event definition or null
  pendingOffline: null,
  knownAchievements: new Set(), // completed achievement ids already announced
  user: null,             // CrazyGames user (if signed in)
  hooks: {},              // cross-module callbacks (startBattle, goHome...)
};

let saveTimer = 0;
export function loadSave() {
  let raw = null;
  try { raw = sdk.storageGet(SAVE_KEY); } catch (e) { raw = null; }
  if (raw) {
    try { G.save = migrate(JSON.parse(raw)); } catch (e) { console.warn('save corrupt, starting fresh', e); G.save = newSave(); }
  } else G.save = newSave();
  return G.save;
}
export function persist() {
  try { sdk.storageSet(SAVE_KEY, JSON.stringify(G.save)); } catch (e) { console.warn('save failed', e); }
}
export function persistSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(persist, 400); }
export function grant(r) {
  const s = G.save;
  s.moon += r.moon || 0;
  s.essence += r.essence || 0;
  if (r.sun) { s.sun += r.sun; s.sunTotal += r.sun; }
}
/** A rough "how far is this save" score, used to pick between local and cloud saves. */
export function progressScore(s) { return (s.sunTotal || 0) * 1e6 + (s.bestCleared || 0) * 1e3 + (s.cleared || 0); }
