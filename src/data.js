// Static game definitions. All player-facing text lives in locales/*.json;
// here we only reference keys (e.g. `wisp.ember.name`).

export const FIELD_W = 360;
export const FIELD_H = 440;

// Board: 4 columns x 5 rows of rune slots in the middle of the field.
export const COLS = 4;
export const ROWS = 5;
export const CELL = 64;
export const BOARD_X = (FIELD_W - COLS * CELL) / 2; // 52
export const BOARD_Y = 56;

// Enemy path: up the left lane, across the top, down the right lane.
export const PATH = [
  { x: 24, y: 430 },
  { x: 24, y: 24 },
  { x: 336, y: 24 },
  { x: 336, y: 410 },
];
export const LANTERN_POS = { x: 336, y: 412 };
export const PORTAL_POS = { x: 24, y: 418 };

export const MAX_TIER = 7;
export const WAVES_PER_STAGE = 15;

// Wisp (tower) archetypes. Numbers are tier-1 values at wisp level 1.
export const WISPS = {
  ember: { color: '#ff7a3d', glow: '#ffb067', dmg: 18, rate: 1.0, splash: 46, splashPct: 0.6, proj: 'orb', unlock: 1 },
  frost: { color: '#5ed0ff', glow: '#b8f0ff', dmg: 10, rate: 1.1, slow: 0.3, slowDur: 1.6, proj: 'shard', unlock: 1 },
  gale: { color: '#7dffb2', glow: '#d2ffe4', dmg: 6, rate: 3.2, proj: 'dart', unlock: 1 },
  volt: { color: '#ffe14d', glow: '#fff4a8', dmg: 14, rate: 0.9, chain: 2, chainFalloff: 0.75, proj: 'bolt', unlock: 2 },
  venom: { color: '#c46bff', glow: '#e8c4ff', dmg: 5, rate: 1.0, poisonDps: 14, poisonDur: 3, proj: 'glob', unlock: 4 },
  radiant: { color: '#fff3d6', glow: '#ffffff', dmg: 34, rate: 0.55, crit: 0.25, bossMult: 2, proj: 'beam', unlock: 7 },
};
export const WISP_IDS = Object.keys(WISPS);
export const DECK_SIZE = 5;

// Damage multiplier per tier (merging 2 -> 1 must clearly be worth it).
export const TIER_DMG = (t) => Math.pow(2.25, t - 1);
export const TIER_RATE = (t) => 1 + 0.08 * (t - 1);
// Permanent wisp level multiplier.
export const LEVEL_DMG = (lv) => Math.pow(1.12, lv - 1);
// In-run empower (per element, up to 5 levels).
export const EMPOWER_MAX = 5;
export const EMPOWER_BONUS = 0.2;
export const EMPOWER_COST = (lv) => 40 * Math.pow(2, lv); // 40,80,160,320,640

export const ENEMIES = {
  shade: { hp: 1, speed: 38, size: 11, reward: 1, eye: '#ff4d6d', body: '#2a1840' },
  runner: { hp: 0.6, speed: 66, size: 9, reward: 1, eye: '#ffd24d', body: '#1e2a48' },
  brute: { hp: 3.2, speed: 25, size: 15, reward: 3, eye: '#ff6b2d', body: '#3a1a22' },
  swarm: { hp: 0.32, speed: 48, size: 7, reward: 0.5, eye: '#9dff4d', body: '#1a2e22' },
  wraith: { hp: 1.6, speed: 42, size: 12, reward: 2, eye: '#7de8ff', body: '#2b3550', armor: 0.35, noSlow: true },
  splitter: { hp: 2.0, speed: 34, size: 13, reward: 2, eye: '#ff7dd9', body: '#3a1838', split: 2 },
  // Bosses
  golem: { hp: 26, speed: 18, size: 26, reward: 40, eye: '#ffae3d', body: '#3b2a2a', boss: true, ability: 'stoneskin' },
  hag: { hp: 20, speed: 22, size: 23, reward: 40, eye: '#c46bff', body: '#2a1a3a', boss: true, ability: 'summon' },
  wyrm: { hp: 22, speed: 24, size: 24, reward: 40, eye: '#5ed0ff', body: '#14243a', boss: true, ability: 'dash' },
};
export const BOSS_IDS = ['golem', 'hag', 'wyrm'];

// Five regions; stages beyond 25 continue as "Eternal Night" cycling palettes.
export const REGIONS = [
  { id: 'woods', sky: ['#0b1030', '#1b2450'], ground: '#16203d', path: '#2c3866', accent: '#7dffb2' },
  { id: 'marsh', sky: ['#081a1e', '#12343a'], ground: '#10282b', path: '#22484a', accent: '#c46bff' },
  { id: 'pass', sky: ['#0c1a33', '#2a4466'], ground: '#1a2c48', path: '#3a5680', accent: '#5ed0ff' },
  { id: 'ruins', sky: ['#1e0c10', '#3a1a1e'], ground: '#2a1418', path: '#4a2a2a', accent: '#ff7a3d' },
  { id: 'peak', sky: ['#120a28', '#2e1e54'], ground: '#1e1438', path: '#3e2e6e', accent: '#ffe14d' },
];
export const STAGES_PER_REGION = 5;
export const regionOf = (stage) => REGIONS[Math.floor((stage - 1) / STAGES_PER_REGION) % REGIONS.length];
export const regionIndex = (stage) => Math.floor((stage - 1) / STAGES_PER_REGION);
export const ENDLESS_UNLOCK_STAGE = 5; // clear stage 5 to unlock
export const BOSS_FOR_STAGE = (stage) => BOSS_IDS[(stage - 1) % BOSS_IDS.length];

// Feature unlocks by "highest stage cleared".
export const UNLOCKS = {
  autoSummon: 1,
  autoMerge: 2,
  stillness: 3,
  autoCast: 6,
};

// Permanent upgrades bought with Moonstones.
export const SANCTUM = {
  might: { max: 500, base: 20, growth: 1.16, per: 0.08 },      // x1.08 damage per level (multiplicative)
  haste: { max: 40, base: 40, growth: 1.45, per: 0.03 },       // +3% attack speed
  fortune: { max: 150, base: 30, growth: 1.38, per: 0.08 },     // +8% embers
  bulwark: { max: 20, base: 35, growth: 1.5, per: 2 },         // +2 lantern HP
  headstart: { max: 20, base: 25, growth: 1.4, per: 15 },      // +15 starting embers
  thrift: { max: 15, base: 50, growth: 1.55, per: 0.03 },      // -3% summon cost
  precision: { max: 30, base: 45, growth: 1.45, per: 0.01 },   // +1% crit chance
  moonlight: { max: 200, base: 60, growth: 1.4, per: 0.10 },    // +10% moonstones
  dreaming: { max: 20, base: 80, growth: 1.5, per: 1 },        // +1h offline cap & +10% offline rate
};
export const SANCTUM_IDS = Object.keys(SANCTUM);
export const sanctumCost = (id, lv) => Math.ceil(SANCTUM[id].base * Math.pow(SANCTUM[id].growth, lv));

// Wisp permanent level costs (Essence + Moonstones).
export const WISP_MAX_LEVEL = 100;
export const wispLevelCost = (lv) => ({
  essence: Math.ceil(3 * Math.pow(1.18, lv - 1)),
  moon: Math.ceil(25 * Math.pow(1.25, lv - 1)),
});

// Active skills.
export const SKILLS = {
  flare: { cd: 40, unlock: 0 },
  stillness: { cd: 60, dur: 3.5, unlock: UNLOCKS.stillness },
};

// Rewards
export const stageRewardMult = (stage) => Math.pow(1.45, stage - 1);
export const BASE_OFFLINE_HOURS = 4;
export const OFFLINE_MIN_SECONDS = 120;

export const DAILY_QUESTS = [
  { id: 'kills', target: 300, reward: { moon: 1.0 } },
  { id: 'merges', target: 40, reward: { essence: 1.0 } },
  { id: 'waves', target: 25, reward: { moon: 1.0 } },
  { id: 'boss', target: 3, reward: { essence: 1.0 } },
  { id: 'summons', target: 60, reward: { moon: 0.8 } },
  { id: 'flares', target: 8, reward: { essence: 0.8 } },
];
