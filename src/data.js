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
  terra: { color: '#d8a25e', glow: '#ffe2b0', dmg: 24, rate: 0.75, stun: 0.12, stunDur: 0.7, proj: 'rock', unlock: 10 },
  eclipse: { color: '#ff4f8b', glow: '#ffc2d8', dmg: 15, rate: 1.25, execute: 0.12, proj: 'blade', unlock: 13 },
};
export const WISP_IDS = Object.keys(WISPS);
export const DECK_SIZE = 5;

// Damage multiplier per tier (merging 2 -> 1 must clearly be worth it).
export const TIER_DMG = (t) => Math.pow(2.25, t - 1);
export const TIER_RATE = (t) => 1 + 0.08 * (t - 1);
// Awakening: a 7-star wisp becomes Awakened (+50% damage, periodic nova).
export const AWAKEN_BONUS = 1.5;
export const NOVA_EVERY = 6;
export const NOVA_RADIUS = 100;
export const NOVA_PCT = 0.8;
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
  mender: { hp: 1.4, speed: 33, size: 12, reward: 2, eye: '#7dffb2', body: '#1e3a2e', heal: 0.06, healR: 70, healCd: 2.4 },
  // Bosses
  golem: { hp: 26, speed: 18, size: 26, reward: 40, eye: '#ffae3d', body: '#3b2a2a', boss: true, ability: 'stoneskin' },
  hag: { hp: 20, speed: 22, size: 23, reward: 40, eye: '#c46bff', body: '#2a1a3a', boss: true, ability: 'summon' },
  wyrm: { hp: 22, speed: 24, size: 24, reward: 40, eye: '#5ed0ff', body: '#14243a', boss: true, ability: 'dash' },
  moth: { hp: 21, speed: 21, size: 25, reward: 40, eye: '#ffe14d', body: '#2e2238', boss: true, ability: 'shroud' },
};
export const BOSS_IDS = ['golem', 'hag', 'wyrm', 'moth'];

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
  dawn: 15,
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

// ---------------------------------------------------------------- Dawn (prestige)
export const DAWN_UNLOCK = 15;
/** Sunstones earned when performing Dawn with `cleared` stages cleared this cycle. */
export const sunstonesFor = (cleared) => (cleared < DAWN_UNLOCK ? 0 : Math.floor(2 * Math.pow(cleared - 12, 1.45)));
export const DAWN_TALENTS = {
  radiance: { max: 60, base: 3, growth: 1.32, per: 0.25, icon: 'sun', color: '#ffcf5a' },      // x1.25 damage / lv
  bounty: { max: 60, base: 3, growth: 1.38, per: 0.3, icon: 'moon', color: '#ffe7a3' },       // +30% moonstones
  bloom: { max: 40, base: 3, growth: 1.4, per: 0.25, icon: 'essence', color: '#b18cff' },     // +25% essence
  memory: { max: 10, base: 5, growth: 1.8, per: 3, icon: 'scroll', color: '#7dffb2' },        // start Dawn with 3 stages cleared / lv
  heart: { max: 3, base: 8, growth: 2.4, per: 1, icon: 'orb', color: '#ff7a3d' },             // free 2-star wisp at battle start
  twin: { max: 10, base: 4, growth: 1.45, per: 0.04, icon: 'merge', color: '#5ed0ff' },       // 4% chance summon is 2-star
  echo: { max: 5, base: 5, growth: 1.6, per: 0.08, icon: 'flare', color: '#ffcf7a' },         // -8% skill cooldown
  golden: { max: 10, base: 4, growth: 1.5, per: 0.4, icon: 'cloud', color: '#ffd36b' },       // +40% idle rate, +1h cap
  swift: { max: 1, base: 6, growth: 1, per: 1, icon: 'ff', color: '#ff9d2e' },                // unlock x3 speed
};
export const DAWN_IDS = Object.keys(DAWN_TALENTS);
export const talentCost = (id, lv) => Math.ceil(DAWN_TALENTS[id].base * Math.pow(DAWN_TALENTS[id].growth, lv));

// ---------------------------------------------------------------- Lantern skins (cosmetic)
// glass: [center, mid, edge], glow: halo, frame: metal
export const SKINS = {
  classic: { glass: ['#fffbe0', '#ffd36b', '#ff9a3d'], glow: '#ffc560', frame: '#2a1e14' },
  jade: { glass: ['#f0fff6', '#7dffb2', '#1fae6a'], glow: '#7dffb2', frame: '#13261c' },
  rose: { glass: ['#fff0f6', '#ff8ab8', '#d43f7a'], glow: '#ff7aa8', frame: '#2a1420' },
  azure: { glass: ['#eefbff', '#7fd8ff', '#2a8fd6'], glow: '#7fd8ff', frame: '#141e2a' },
  amethyst: { glass: ['#f7f0ff', '#c79bff', '#7d4be0'], glow: '#c79bff', frame: '#1e142a' },
  solar: { glass: ['#ffffff', '#fff3c4', '#ffc93d'], glow: '#fff1b0', frame: '#5a4210' },
  prism: { glass: ['#ffffff', '#ff9df5', '#7d8bff'], glow: '#ff9df5', frame: '#1a1430', prism: true },
  dawn: { glass: ['#fffaf0', '#ffb36b', '#ff6b6b'], glow: '#ffa36b', frame: '#3a1e14' },
  moonlit: { glass: ['#ffffff', '#e8ecff', '#a0aee0'], glow: '#dfe6ff', frame: '#1c2236' },
  pumpkin: { glass: ['#fff4d6', '#ffa63d', '#d4560f'], glow: '#ff9d2e', frame: '#2e1a0a', pumpkin: true },
  frost: { glass: ['#ffffff', '#c8f2ff', '#6cc8f0'], glow: '#bdf0ff', frame: '#1a2a3a' },
  sakura: { glass: ['#fff7fa', '#ffc4dc', '#f08ab4'], glow: '#ffc4dc', frame: '#3a1e2a' },
  firefly: { glass: ['#fbfff0', '#e6ff8a', '#9ed63d'], glow: '#e6ff8a', frame: '#1a2a14' },
};
export const SKIN_IDS = Object.keys(SKINS);

// ---------------------------------------------------------------- Achievements
// stat: key in progress snapshot (see progression.js), reward: essence/sun/skin
export const ACHIEVEMENTS = [
  { id: 'firstLight', stat: 'bestCleared', target: 1, reward: { essence: 5 } },
  { id: 'woods', stat: 'bestCleared', target: 5, reward: { essence: 15 } },
  { id: 'marsh', stat: 'bestCleared', target: 10, reward: { essence: 30, skin: 'jade' } },
  { id: 'pass', stat: 'bestCleared', target: 15, reward: { essence: 50 } },
  { id: 'ruins', stat: 'bestCleared', target: 20, reward: { essence: 80, skin: 'rose' } },
  { id: 'peak', stat: 'bestCleared', target: 25, reward: { essence: 120, skin: 'azure' } },
  { id: 'eternal', stat: 'bestCleared', target: 35, reward: { sun: 15, skin: 'prism' } },
  { id: 'eternal2', stat: 'bestCleared', target: 50, reward: { sun: 40 } },
  { id: 'kills1', stat: 'kills', target: 1000, reward: { essence: 10 } },
  { id: 'kills2', stat: 'kills', target: 25000, reward: { essence: 50 } },
  { id: 'kills3', stat: 'kills', target: 250000, reward: { essence: 150, skin: 'amethyst' } },
  { id: 'kills4', stat: 'kills', target: 2000000, reward: { sun: 25 } },
  { id: 'merges1', stat: 'merges', target: 100, reward: { essence: 10 } },
  { id: 'merges2', stat: 'merges', target: 2000, reward: { essence: 60 } },
  { id: 'merges3', stat: 'merges', target: 20000, reward: { sun: 10 } },
  { id: 'tier5', stat: 'maxTier', target: 5, reward: { essence: 15 } },
  { id: 'tier6', stat: 'maxTier', target: 6, reward: { essence: 40 } },
  { id: 'tier7', stat: 'maxTier', target: 7, reward: { essence: 80, skin: 'solar' } },
  { id: 'endless1', stat: 'endlessBest', target: 15, reward: { essence: 20 } },
  { id: 'endless2', stat: 'endlessBest', target: 40, reward: { essence: 80 } },
  { id: 'endless3', stat: 'endlessBest', target: 80, reward: { sun: 15 } },
  { id: 'bosses', stat: 'bossKinds', target: 4, reward: { essence: 30 } },
  { id: 'flares', stat: 'flares', target: 200, reward: { essence: 25 } },
  { id: 'dawn1', stat: 'dawns', target: 1, reward: { essence: 50 } },
  { id: 'dawn5', stat: 'dawns', target: 5, reward: { sun: 20, skin: 'dawn' } },
  { id: 'loyal1', stat: 'loginDays', target: 7, reward: { essence: 40 } },
  { id: 'loyal2', stat: 'loginDays', target: 30, reward: { essence: 150, skin: 'moonlit' } },
];

// ---------------------------------------------------------------- Seasonal events (local date, month/day inclusive)
export const EVENTS = [
  { id: 'harvest', from: [10, 1], to: [11, 30], skin: 'pumpkin', fx: 'leaves', accent: '#ff9d2e' },
  { id: 'winter', from: [12, 1], to: [1, 15], skin: 'frost', fx: 'snow', accent: '#bdf0ff' },
  { id: 'sakura', from: [3, 15], to: [4, 30], skin: 'sakura', fx: 'petals', accent: '#ffc4dc' },
  { id: 'firefly', from: [7, 1], to: [8, 31], skin: 'firefly', fx: 'fireflies', accent: '#e6ff8a' },
];
export const EVENT_GOAL = 5000; // enemies to defeat during the event for its skin
export const EVENT_MOON_BONUS = 0.25;

// ---------------------------------------------------------------- Daily login gift (7-day cycle)
export const LOGIN_REWARDS = [
  { moon: 0.6 }, { essence: 0.6 }, { moon: 1.0 }, { essence: 1.0 }, { moon: 1.5 }, { essence: 1.5 }, { moon: 2.5, essence: 2, sun: 1 },
];

export const DAILY_QUESTS = [
  { id: 'kills', target: 300, reward: { moon: 1.0 } },
  { id: 'merges', target: 40, reward: { essence: 1.0 } },
  { id: 'waves', target: 25, reward: { moon: 1.0 } },
  { id: 'boss', target: 3, reward: { essence: 1.0 } },
  { id: 'summons', target: 60, reward: { moon: 0.8 } },
  { id: 'flares', target: 8, reward: { essence: 0.8 } },
];
