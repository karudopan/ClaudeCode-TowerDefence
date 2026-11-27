// Battle simulation. Pure logic: no DOM, no canvas. Rendering and audio
// consume `events` emitted each step. This lets tools/balance-sim.mjs run the
// exact same rules headlessly.
import {
  WISPS, ENEMIES, PATH, COLS, ROWS, CELL, BOARD_X, BOARD_Y, MAX_TIER,
  WAVES_PER_STAGE, TIER_DMG, TIER_RATE, LEVEL_DMG, EMPOWER_MAX, EMPOWER_BONUS,
  EMPOWER_COST, SKILLS, BOSS_FOR_STAGE, BOSS_IDS, stageRewardMult, AWAKEN_BONUS, NOVA_EVERY, NOVA_RADIUS, NOVA_PCT,
} from './data.js';

// Path helpers -------------------------------------------------------------
const SEGS = [];
let PATH_LEN = 0;
for (let i = 0; i < PATH.length - 1; i++) {
  const a = PATH[i], b = PATH[i + 1];
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  SEGS.push({ a, b, len, start: PATH_LEN });
  PATH_LEN += len;
}
export { PATH_LEN };
export function pathPos(d, out) {
  if (d <= 0) { out.x = PATH[0].x; out.y = PATH[0].y; return out; }
  for (const s of SEGS) {
    if (d <= s.start + s.len) {
      const t = (d - s.start) / s.len;
      out.x = s.a.x + (s.b.x - s.a.x) * t;
      out.y = s.a.y + (s.b.y - s.a.y) * t;
      return out;
    }
  }
  const last = PATH[PATH.length - 1];
  out.x = last.x; out.y = last.y; return out;
}

export function slotCenter(i) {
  const c = i % COLS, r = (i / COLS) | 0;
  return { x: BOARD_X + c * CELL + CELL / 2, y: BOARD_Y + r * CELL + CELL / 2 };
}
export const SLOT_COUNT = COLS * ROWS;

// Deterministic RNG (mulberry32) so balance sims are reproducible.
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Wave scaling -------------------------------------------------------------
export function enemyHp(wave, stage, endless) {
  // Endless continues to scale from a base stage that tracks the player's best.
  const s = stage;
  const w = wave;
  const waveGrowth = endless ? Math.pow(1.105, w - 1) * (1 + Math.max(0, w - 40) * 0.02) : Math.pow(1.12, w - 1);
  return 16 * waveGrowth * Math.pow(STAGE_HP_GROWTH, s - 1);
}
export const STAGE_HP_GROWTH = 1.7;
export function emberPerKill(wave) { return 2 + Math.floor(wave / 3); }

function buildWave(wave, stage, endless, rng) {
  const list = [];
  const isBossWave = wave % 5 === 0;
  const majorBoss = endless ? wave % 15 === 0 : wave === WAVES_PER_STAGE;
  const count = Math.min(9 + wave * 1.4, 34) | 0;
  const pool = ['shade'];
  if (wave >= 3) pool.push('runner');
  if (wave >= 4 || stage >= 2) pool.push('brute');
  if (wave >= 6) pool.push('swarm');
  if (stage >= 2 && wave >= 7) pool.push('wraith');
  if (stage >= 3 && wave >= 8) pool.push('splitter');
  if (stage >= 4 && wave >= 6) pool.push('mender');
  for (let i = 0; i < count; i++) {
    const type = pool[(rng() * pool.length) | 0];
    if (type === 'swarm') { list.push('swarm', 'swarm', 'swarm'); i += 1; } else list.push(type);
  }
  if (isBossWave) {
    const boss = endless ? BOSS_IDS[((wave / 5) | 0) % BOSS_IDS.length] : BOSS_FOR_STAGE(stage);
    // Boss arrives near the end of the wave.
    list.splice(Math.floor(list.length * 0.6), 0, { boss, major: majorBoss });
  }
  return list;
}

// Battle ---------------------------------------------------------------------
export class Battle {
  /**
   * @param {object} o
   * @param {number} o.stage
   * @param {boolean} o.endless
   * @param {string[]} o.deck element ids available for summoning
   * @param {object} o.mods computed modifiers from meta progression
   * @param {number} [o.seed]
   */
  constructor(o) {
    this.stage = o.stage;
    this.endless = !!o.endless;
    this.deck = o.deck.slice();
    this.mods = o.mods;
    this.rng = makeRng(o.seed ?? (Math.random() * 1e9) | 0);
    this.slots = new Array(SLOT_COUNT).fill(null);
    this.enemies = [];
    this.projectiles = [];
    this.events = [];
    this.embers = 40 + this.mods.startEmbers;
    this.summons = 0;
    this.maxHp = 20 + this.mods.bonusHp;
    this.hp = this.maxHp;
    this.wave = 0;
    this.time = 0;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.waveGap = 1.5; // first wave starts quickly
    this.waveActive = false;
    this.empower = {};
    for (const id of this.deck) this.empower[id] = 0;
    this.skillCd = { flare: 6, stillness: 10 };
    this.freezeT = 0;
    this.over = false;
    this.won = false;
    this.revived = false;
    this.auto = { summon: false, merge: false, cast: false };
    this.autoTimer = 0;
    this.stats = { kills: 0, merges: 0, summons: 0, bosses: 0, wavesCleared: 0, flares: 0, leaked: 0, maxTier: 1, bossKinds: [] };
    this.nextId = 1;
    this._p = { x: 0, y: 0 };
    // Dawn talent "Heart": free 2-star wisps at the start.
    for (let k = 0; k < (this.mods.heart || 0); k++) {
      const empty = this.emptySlots();
      if (!empty.length) break;
      const slot = empty[(this.rng() * empty.length) | 0];
      this.slots[slot] = this.makeWisp(this.deck[(this.rng() * this.deck.length) | 0], 2);
      this.stats.maxTier = Math.max(this.stats.maxTier, 2);
    }
  }

  makeWisp(el, tier) { return { el, tier, cd: this.rng() * 0.5, id: this.nextId++, pop: 1, shots: 0, shroud: 0 }; }

  // ---- economy ----
  summonCost() {
    return Math.round((10 + this.summons * 6) * (1 - this.mods.summonDiscount));
  }
  emptySlots() {
    const out = [];
    for (let i = 0; i < SLOT_COUNT; i++) if (!this.slots[i]) out.push(i);
    return out;
  }
  canSummon() { return !this.over && this.embers >= this.summonCost() && this.emptySlots().length > 0; }
  summon() {
    if (!this.canSummon()) return -1;
    const empty = this.emptySlots();
    this.embers -= this.summonCost();
    this.summons++;
    this.stats.summons++;
    const slot = empty[(this.rng() * empty.length) | 0];
    let el = this.deck[(this.rng() * this.deck.length) | 0];
    if (this.forceEls && this.forceEls.length) el = this.forceEls.shift();
    const tier = this.rng() < (this.mods.twin || 0) ? 2 : 1;
    this.slots[slot] = this.makeWisp(el, tier);
    if (tier > this.stats.maxTier) this.stats.maxTier = tier;
    this.events.push({ t: 'summon', slot, el, tier });
    return slot;
  }
  canMerge(a, b) {
    const A = this.slots[a], B = this.slots[b];
    return a !== b && A && B && A.el === B.el && A.tier === B.tier && A.tier < MAX_TIER;
  }
  /** Drag `from` onto `to`. Merges, moves or swaps. Returns action string. */
  drop(from, to) {
    if (this.over || from === to) return 'none';
    const A = this.slots[from], B = this.slots[to];
    if (!A) return 'none';
    if (this.canMerge(from, to)) {
      B.tier++; B.pop = 1; B.cd = Math.min(B.cd, 0.2);
      this.slots[from] = null;
      this.stats.merges++;
      if (B.tier > this.stats.maxTier) this.stats.maxTier = B.tier;
      this.events.push({ t: 'merge', slot: to, el: B.el, tier: B.tier });
      if (B.tier === MAX_TIER) this.events.push({ t: 'awaken', slot: to, el: B.el });
      return 'merge';
    }
    this.slots[to] = A; this.slots[from] = B;
    this.events.push({ t: 'move', slot: to });
    return B ? 'swap' : 'move';
  }
  empowerCost(el) { return EMPOWER_COST(this.empower[el] || 0); }
  canEmpower(el) { return !this.over && (this.empower[el] ?? EMPOWER_MAX) < EMPOWER_MAX && this.embers >= this.empowerCost(el); }
  doEmpower(el) {
    if (!this.canEmpower(el)) return false;
    this.embers -= this.empowerCost(el);
    this.empower[el]++;
    this.events.push({ t: 'empower', el });
    return true;
  }

  // ---- skills ----
  skillReady(id) {
    if (id === 'stillness' && !this.mods.unlocked.stillness) return false;
    return this.skillCd[id] <= 0 && !this.over;
  }
  useSkill(id) {
    if (!this.skillReady(id)) return false;
    this.skillCd[id] = SKILLS[id].cd * (1 - (this.mods.cdr || 0));
    if (id === 'flare') {
      this.stats.flares++;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const pct = e.boss ? 0.04 : 0.22;
        this.damage(e, e.maxHp * pct + this.wispPowerEstimate() * 1.5, 'flare', false);
      }
      this.events.push({ t: 'flare' });
    } else if (id === 'stillness') {
      this.freezeT = SKILLS.stillness.dur;
      this.events.push({ t: 'stillness' });
    }
    return true;
  }
  wispPowerEstimate() {
    let sum = 0;
    for (const w of this.slots) if (w) sum += this.wispDamage(w);
    return sum;
  }

  // ---- combat ----
  wispDamage(w) {
    const def = WISPS[w.el];
    const lv = this.mods.wispLevels[w.el] || 1;
    const awake = w.tier >= MAX_TIER ? AWAKEN_BONUS : 1;
    return def.dmg * TIER_DMG(w.tier) * LEVEL_DMG(lv) * (1 + EMPOWER_BONUS * (this.empower[w.el] || 0)) * this.mods.dmgMult * awake;
  }
  wispRate(w) {
    return WISPS[w.el].rate * TIER_RATE(w.tier) * this.mods.rateMult;
  }

  spawnEnemy(spec, atDist = 0) {
    let type = spec, major = false;
    if (typeof spec === 'object') { type = spec.boss; major = spec.major; }
    const def = ENEMIES[type];
    let hp = enemyHp(this.wave, this.stage, this.endless) * def.hp;
    if (def.boss && major) hp *= 2.2;
    const e = {
      id: this.nextId++, type, hp, maxHp: hp, d: atDist, speed: def.speed * (0.95 + this.rng() * 0.1),
      boss: !!def.boss, major, slowT: 0, slowPct: 0, poisonT: 0, poisonDps: 0, abilityT: 3, shieldT: 0, stunT: 0,
      healT: def.healCd ? def.healCd * (0.5 + this.rng() * 0.5) : 0,
      x: 0, y: 0, dead: false, hitFlash: 0, wob: this.rng() * 6.28,
    };
    pathPos(e.d, e);
    this.enemies.push(e);
    this.spawned = (this.spawned || 0) + 1;
    if (def.boss) this.events.push({ t: 'boss', type, major });
    return e;
  }

  startWave() {
    this.wave++;
    this.spawnQueue = buildWave(this.wave, this.stage, this.endless, this.rng);
    this.spawnTimer = 0;
    this.waveActive = true;
    this.events.push({ t: 'wave', wave: this.wave });
  }

  isFinalWave() { return !this.endless && this.wave >= WAVES_PER_STAGE; }

  damage(e, amt, src, crit) {
    if (e.dead) return;
    const def = ENEMIES[e.type];
    if (def.armor && src !== 'flare') amt *= 1 - def.armor;
    if (e.shieldT > 0) amt *= 0.25;
    e.hp -= amt;
    e.hitFlash = 0.08;
    if (crit || amt > e.maxHp * 0.25) this.events.push({ t: 'dmg', x: e.x, y: e.y - 10, amt, crit });
    if (e.hp <= 0) this.kill(e);
  }

  kill(e) {
    e.dead = true;
    const def = ENEMIES[e.type];
    const gain = Math.max(1, Math.round(emberPerKill(this.wave) * def.reward * this.mods.emberMult));
    this.embers += gain;
    this.stats.kills++;
    if (e.boss) { this.stats.bosses++; if (!this.stats.bossKinds.includes(e.type)) this.stats.bossKinds.push(e.type); }
    this.events.push({ t: 'kill', x: e.x, y: e.y, type: e.type, gain, boss: e.boss });
    if (def.split) {
      for (let k = 0; k < def.split; k++) {
        const c = this.spawnEnemy('shade', Math.max(0, e.d - 8 - k * 10));
        c.hp = c.maxHp = e.maxHp * 0.3;
      }
    }
  }

  frontEnemy(excludeSet) {
    let best = null;
    for (const e of this.enemies) {
      if (e.dead || (excludeSet && excludeSet.has(e))) continue;
      if (!best || e.d > best.d) best = e;
    }
    return best;
  }

  fire(slotIdx, w) {
    const target = this.frontEnemy();
    if (!target) return false;
    const def = WISPS[w.el];
    const c = slotCenter(slotIdx);
    if (w.tier >= MAX_TIER && ++w.shots % NOVA_EVERY === 0) this.nova(target, this.wispDamage(w) * NOVA_PCT, w.el);
    let dmg = this.wispDamage(w);
    let critChance = this.mods.critChance + (def.crit || 0);
    let crit = false;
    if (this.rng() < critChance) { crit = true; dmg *= def.crit ? 3 : 2; }
    if (w.el === 'volt') {
      // Instant chain lightning.
      const hit = new Set();
      let cur = target, d = dmg, from = c;
      const chains = def.chain + Math.floor(w.tier / 2);
      for (let k = 0; k <= chains && cur; k++) {
        hit.add(cur);
        this.events.push({ t: 'bolt', x1: from.x, y1: from.y, x2: cur.x, y2: cur.y });
        from = { x: cur.x, y: cur.y };
        this.damage(cur, d, 'volt', crit);
        d *= def.chainFalloff;
        cur = this.nearestTo(from, hit, 90);
      }
      this.events.push({ t: 'shoot', el: 'volt', slot: slotIdx });
      return true;
    }
    if (w.el === 'radiant') {
      if (target.boss) dmg *= def.bossMult;
      this.events.push({ t: 'beam', x1: c.x, y1: c.y, x2: target.x, y2: target.y, tier: w.tier });
      this.damage(target, dmg, 'radiant', crit);
      this.events.push({ t: 'shoot', el: 'radiant', slot: slotIdx });
      return true;
    }
    this.projectiles.push({
      el: w.el, tier: w.tier, x: c.x, y: c.y, target, dmg, crit,
      speed: w.el === 'gale' ? 620 : 480, dead: false,
    });
    this.events.push({ t: 'shoot', el: w.el, slot: slotIdx });
    return true;
  }

  nova(center, dmg, el) {
    const cx = center.x, cy = center.y;
    for (const o of this.enemies) {
      if (o.dead) continue;
      if ((o.x - cx) ** 2 + (o.y - cy) ** 2 < NOVA_RADIUS * NOVA_RADIUS) this.damage(o, dmg, 'nova', false);
    }
    this.events.push({ t: 'nova', x: cx, y: cy, el });
  }

  nearestTo(p, exclude, maxDist) {
    let best = null, bd = maxDist * maxDist;
    for (const e of this.enemies) {
      if (e.dead || exclude.has(e)) continue;
      const dd = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
      if (dd < bd) { bd = dd; best = e; }
    }
    return best;
  }

  impact(p) {
    const def = WISPS[p.el];
    const e = p.target;
    if (p.el === 'ember') {
      for (const o of this.enemies) {
        if (o.dead || o === e) continue;
        if ((o.x - e.x) ** 2 + (o.y - e.y) ** 2 < def.splash * def.splash) this.damage(o, p.dmg * def.splashPct, 'ember', false);
      }
      this.events.push({ t: 'boom', x: e.x, y: e.y, r: def.splash });
    } else if (p.el === 'frost') {
      if (!ENEMIES[e.type].noSlow) {
        const pct = Math.min(0.6, def.slow + 0.04 * (p.tier - 1));
        e.slowPct = Math.max(e.slowPct, e.boss ? pct * 0.5 : pct);
        e.slowT = def.slowDur;
      }
    } else if (p.el === 'terra') {
      const chance = def.stun + 0.02 * (p.tier - 1);
      if (this.rng() < chance) {
        e.stunT = Math.max(e.stunT, def.stunDur * (e.boss ? 0.3 : 1));
        this.events.push({ t: 'stun', x: e.x, y: e.y });
      }
      this.events.push({ t: 'hit', x: e.x, y: e.y, el: p.el });
      this.damage(e, p.dmg, p.el, p.crit);
      return;
    } else if (p.el === 'eclipse') {
      // Deals more damage the more HP the target is missing; executes weakened non-bosses.
      const missing = 1 - Math.max(0, e.hp / e.maxHp);
      this.events.push({ t: 'hit', x: e.x, y: e.y, el: p.el });
      this.damage(e, p.dmg * (1 + missing), p.el, p.crit);
      const thr = def.execute + 0.01 * (p.tier - 1);
      if (!e.dead && !e.boss && e.hp / e.maxHp < thr) { this.events.push({ t: 'execute', x: e.x, y: e.y }); this.kill(e); }
      return;
    } else if (p.el === 'venom') {
      const dps = def.poisonDps * TIER_DMG(p.tier) * (p.dmg / (def.dmg * TIER_DMG(p.tier)));
      e.poisonDps = Math.max(e.poisonDps, dps);
      e.poisonT = def.poisonDur;
    }
    this.events.push({ t: 'hit', x: e.x, y: e.y, el: p.el });
    this.damage(e, p.dmg, p.el, p.crit);
  }

  revive() {
    if (this.revived) return false;
    this.revived = true;
    this.over = false;
    this.hp = Math.ceil(this.maxHp * 0.6);
    for (const e of this.enemies) if (!e.boss) e.dead = true; else e.d = Math.max(0, e.d - 300);
    this.events.push({ t: 'revive' });
    return true;
  }

  // ---- automation (idle) ----
  autoStep() {
    if (this.auto.merge) {
      // Merge lowest tier pair first (keeps board open).
      let best = null;
      for (let i = 0; i < SLOT_COUNT; i++) {
        const A = this.slots[i]; if (!A || A.tier >= MAX_TIER) continue;
        for (let j = i + 1; j < SLOT_COUNT; j++) {
          if (this.canMerge(i, j) && (!best || A.tier < this.slots[best[0]].tier)) best = [i, j];
        }
      }
      // Only merge when the board is getting full, so player sees growth.
      if (best && this.emptySlots().length <= 2) this.drop(best[0], best[1]);
    }
    if (this.auto.summon && this.canSummon()) this.summon();
    if (this.auto.summon && this.emptySlots().length === 0) {
      // Spend surplus on empower for the most common element.
      const count = {};
      for (const w of this.slots) if (w) count[w.el] = (count[w.el] || 0) + w.tier;
      const els = Object.keys(count).sort((a, b) => count[b] - count[a]);
      for (const el of els) if (this.canEmpower(el)) { this.doEmpower(el); break; }
    }
    if (this.auto.cast) {
      if (this.enemies.length >= 6 || this.enemies.some((e) => e.boss)) this.useSkill('flare');
      if (this.mods.unlocked.stillness && this.enemies.some((e) => !e.dead && e.d > 900)) this.useSkill('stillness');
    }
  }

  // ---- main step ----
  step(dt) {
    if (this.over) return;
    this.time += dt;
    for (const k in this.skillCd) this.skillCd[k] = Math.max(0, this.skillCd[k] - dt);

    this.autoTimer -= dt;
    if (this.autoTimer <= 0) { this.autoTimer = 0.35; this.autoStep(); }

    // Waves
    if (!this.waveActive) {
      this.waveGap -= dt;
      if (this.waveGap <= 0) this.startWave();
    } else if (this.spawnQueue.length) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnEnemy(this.spawnQueue.shift());
        this.spawnTimer = Math.max(0.32, 0.85 - this.wave * 0.012);
      }
    } else {
      // All spawned: wave is "cleared" once the field is empty, or after a grace period
      // (keeps pressure up so weak boards get overwhelmed rather than stalling).
      const alive = this.enemies.some((e) => !e.dead);
      const bossAlive = this.enemies.some((e) => !e.dead && e.boss);
      this.waveGrace = (this.waveGrace ?? 7) - dt;
      if (!alive || (this.waveGrace <= 0 && !bossAlive && !this.isFinalWave())) {
        this.waveActive = false;
        this.waveGrace = 7;
        this.stats.wavesCleared = this.wave;
        if (!alive) this.events.push({ t: 'waveClear', wave: this.wave });
        if (this.isFinalWave() && !alive) { this.win(); return; }
        this.waveGap = 2.2;
      }
    }

    // Enemies
    const frozen = this.freezeT > 0;
    if (frozen) this.freezeT -= dt;
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.wob += dt * 6;
      if (e.poisonT > 0) {
        e.poisonT -= dt;
        this.damage(e, e.poisonDps * dt, 'venom', false);
        if (e.dead) continue;
      }
      if (e.boss) this.bossAbility(e, dt);
      const edef = ENEMIES[e.type];
      if (edef.heal) {
        e.healT -= dt;
        if (e.healT <= 0) {
          e.healT = edef.healCd;
          let healed = false;
          for (const o of this.enemies) {
            if (o.dead || o === e || o.hp >= o.maxHp) continue;
            if ((o.x - e.x) ** 2 + (o.y - e.y) ** 2 < edef.healR * edef.healR) { o.hp = Math.min(o.maxHp, o.hp + o.maxHp * (o.boss ? edef.heal * 0.15 : edef.heal)); healed = true; }
          }
          if (healed) this.events.push({ t: 'heal', x: e.x, y: e.y, r: edef.healR });
        }
      }
      let sp = e.speed;
      if (e.stunT > 0) { e.stunT -= dt; sp = 0; }
      if (e.slowT > 0) { e.slowT -= dt; sp *= 1 - e.slowPct; } else e.slowPct = 0;
      if (e.dashT > 0) { e.dashT -= dt; sp *= 3; }
      if (frozen) sp = 0;
      e.d += sp * dt;
      pathPos(e.d, e);
      if (e.d >= PATH_LEN) {
        e.dead = true;
        const dmg = e.boss ? (e.major ? 20 : 10) : 1;
        this.hp -= dmg;
        this.stats.leaked++;
        this.events.push({ t: 'leak', dmg });
        if (this.hp <= 0) { this.hp = 0; this.lose(); return; }
      }
    }
    if (this.enemies.length > 80 || (this.time % 2 < dt)) this.enemies = this.enemies.filter((e) => !e.dead);

    // Wisps
    for (let i = 0; i < SLOT_COUNT; i++) {
      const w = this.slots[i];
      if (!w) continue;
      if (w.pop > 0) w.pop = Math.max(0, w.pop - dt * 3);
      if (w.shroud > 0) { w.shroud -= dt; continue; }
      w.cd -= dt;
      if (w.cd <= 0) {
        if (this.fire(i, w)) w.cd += 1 / this.wispRate(w);
        else w.cd = 0;
      }
    }

    // Projectiles
    for (const p of this.projectiles) {
      if (p.dead) continue;
      const t = p.target;
      if (t.dead) {
        const nt = this.frontEnemy();
        if (!nt) { p.dead = true; continue; }
        p.target = nt;
      }
      const dx = p.target.x - p.x, dy = p.target.y - p.y;
      const dist = Math.hypot(dx, dy);
      const mv = p.speed * dt;
      if (dist <= mv + 4) { p.dead = true; this.impact(p); } else { p.x += (dx / dist) * mv; p.y += (dy / dist) * mv; }
    }
    if (this.projectiles.length > 40) this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  bossAbility(e, dt) {
    const ab = ENEMIES[e.type].ability;
    e.abilityT -= dt;
    if (e.shieldT > 0) e.shieldT -= dt;
    if (e.abilityT > 0) return;
    if (ab === 'stoneskin') { e.shieldT = 2; e.abilityT = 6; this.events.push({ t: 'shield', x: e.x, y: e.y }); }
    else if (ab === 'summon') {
      e.abilityT = 4.5;
      for (let k = 0; k < 2; k++) this.spawnEnemy('shade', Math.max(0, e.d - 12 - k * 14));
      this.events.push({ t: 'summonFx', x: e.x, y: e.y });
    } else if (ab === 'dash') { e.dashT = 0.8; e.abilityT = 5; this.events.push({ t: 'dash', x: e.x, y: e.y }); }
    else if (ab === 'shroud') {
      // Darkens two random wisps so they stop attacking for a moment.
      e.abilityT = 7;
      const occupied = [];
      for (let i = 0; i < SLOT_COUNT; i++) if (this.slots[i] && this.slots[i].shroud <= 0) occupied.push(i);
      for (let k = 0; k < 2 && occupied.length; k++) {
        const idx = occupied.splice((this.rng() * occupied.length) | 0, 1)[0];
        this.slots[idx].shroud = 3;
        this.events.push({ t: 'shroud', slot: idx, x: e.x, y: e.y });
      }
    }
  }

  win() { this.over = true; this.won = true; this.events.push({ t: 'win' }); }
  lose() { this.over = true; this.won = false; this.events.push({ t: 'lose' }); }

  /** Rewards for the run so far. */
  rewards() {
    const waves = this.stats.wavesCleared;
    const mult = stageRewardMult(this.stage) * this.mods.moonMult;
    let moon = 0;
    for (let w = 1; w <= waves; w++) moon += 1.5 + w * 0.4;
    if (this.endless) moon *= 1.25;
    moon *= mult;
    if (this.won) moon *= 1.5;
    // Rewards follow how many enemies were actually defeated, so idling with
    // an empty board while waves time out is not a farming strategy.
    const killRatio = this.spawned ? Math.min(1, this.stats.kills / this.spawned) : 0;
    moon *= 0.25 + 0.75 * killRatio;
    const essence = Math.round((this.stats.bosses * 3 + (this.won ? 4 : 0)) * Math.pow(1.2, this.stage - 1) * (this.mods.essMult || 1));
    return { moon: Math.round(moon), essence };
  }
}
