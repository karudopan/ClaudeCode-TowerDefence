// Canvas renderer for the battlefield. Everything is procedural; expensive
// shapes are pre-rendered into sprite caches so each frame is mostly drawImage.
import { FIELD_W, FIELD_H, WISPS, ENEMIES, PATH, COLS, ROWS, CELL, BOARD_X, BOARD_Y, LANTERN_POS, PORTAL_POS, MAX_TIER, regionOf, SKINS, NOVA_RADIUS } from './data.js';
import { slotCenter, SLOT_COUNT } from './battle.js';
import { fmt } from './i18n.js';

const TAU = Math.PI * 2;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.scale = 1; this.ox = 0; this.oy = 0; this.dpr = 1; this.pxScale = 1;
    this.sprites = new Map();
    this.bg = null; this.bgKey = '';
    this.particles = [];
    this.texts = [];
    this.lines = [];
    this.rings = [];
    this.shake = 0;
    this.flash = 0; this.flashColor = '#fff';
    this.time = 0;
    this.saver = false;
    this.dmgNumbers = true;
    this.drag = null; // {slot, x, y}
    this.highlight = null; // slot under drag
    this.skinId = 'classic';
    this.season = null; // 'snow' | 'petals' | 'leaves' | 'fireflies'
    this.ambient = [];
  }

  setSkin(id) { this.skinId = SKINS[id] ? id : 'classic'; }
  setSeason(fx) {
    if (this.season === fx) return;
    this.season = fx;
    this.ambient = [];
    if (!fx) return;
    const n = fx === 'fireflies' ? 18 : 34;
    for (let i = 0; i < n; i++) this.ambient.push(this.newAmbient(true));
  }
  newAmbient(anywhere) {
    const fx = this.season;
    return {
      x: Math.random() * FIELD_W, y: anywhere ? Math.random() * FIELD_H : -10,
      vx: fx === 'leaves' ? 10 + Math.random() * 16 : (Math.random() - 0.5) * 10,
      vy: fx === 'fireflies' ? (Math.random() - 0.5) * 8 : fx === 'snow' ? 14 + Math.random() * 16 : 18 + Math.random() * 14,
      r: fx === 'snow' ? 1 + Math.random() * 1.8 : 2.5 + Math.random() * 2.5,
      rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 3, ph: Math.random() * 6.28,
    };
  }
  drawAmbient(dt) {
    if (!this.season || this.saver) return;
    const ctx = this.ctx;
    const fx = this.season;
    for (let i = 0; i < this.ambient.length; i++) {
      const a = this.ambient[i];
      a.ph += dt; a.rot += a.vr * dt;
      a.x += (a.vx + Math.sin(a.ph * 1.3) * 8) * dt; a.y += a.vy * dt;
      if (a.y > FIELD_H + 10 || a.x > FIELD_W + 10 || a.x < -10 || (fx === 'fireflies' && (a.y < -10))) { this.ambient[i] = this.newAmbient(fx === 'fireflies'); continue; }
      if (fx === 'snow') { ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, TAU); ctx.fill(); }
      else if (fx === 'fireflies') { this.blit(this.glow('#e6ff8a', 10), a.x, a.y, 1, 0.35 + 0.35 * Math.sin(a.ph * 3)); }
      else {
        ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(a.rot);
        ctx.fillStyle = fx === 'petals' ? 'rgba(255,190,215,0.85)' : (i % 2 ? 'rgba(255,140,50,0.8)' : 'rgba(220,90,40,0.8)');
        ctx.beginPath(); ctx.ellipse(0, 0, a.r, a.r * 0.55, 0, 0, TAU); ctx.fill(); ctx.restore();
      }
    }
  }

  resize(cssW, cssH, saver) {
    this.saver = saver;
    const dpr = Math.min(window.devicePixelRatio || 1, saver ? 1.5 : 2);
    this.dpr = dpr;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
    this.cssW = cssW; this.cssH = cssH;
    this.scale = Math.min(cssW / FIELD_W, cssH / FIELD_H);
    this.ox = (cssW - FIELD_W * this.scale) / 2;
    this.oy = (cssH - FIELD_H * this.scale) / 2;
    this.pxScale = this.scale * dpr;
    this.sprites.clear();
    this.bgKey = '';
  }

  toLogical(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    return { x: (clientX - r.left - this.ox) / this.scale, y: (clientY - r.top - this.oy) / this.scale };
  }
  slotAt(p) {
    const c = Math.floor((p.x - BOARD_X) / CELL), r = Math.floor((p.y - BOARD_Y) / CELL);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return -1;
    return r * COLS + c;
  }

  // ---------- sprite cache ----------
  sprite(key, w, h, draw) {
    let s = this.sprites.get(key);
    if (s) return s;
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * this.pxScale); c.height = Math.ceil(h * this.pxScale);
    const g = c.getContext('2d');
    g.scale(this.pxScale, this.pxScale);
    draw(g, w, h);
    s = { c, w, h };
    this.sprites.set(key, s);
    return s;
  }
  blit(s, x, y, scale = 1, alpha = 1) {
    const ctx = this.ctx;
    if (alpha !== 1) ctx.globalAlpha = alpha;
    ctx.drawImage(s.c, x - (s.w * scale) / 2, y - (s.h * scale) / 2, s.w * scale, s.h * scale);
    if (alpha !== 1) ctx.globalAlpha = 1;
  }
  glow(color, r) {
    return this.sprite(`glow:${color}:${r}`, r * 2, r * 2, (g) => {
      const grd = g.createRadialGradient(r, r, 0, r, r, r);
      grd.addColorStop(0, hexA(color, 0.75));
      grd.addColorStop(0.35, hexA(color, 0.28));
      grd.addColorStop(1, hexA(color, 0));
      g.fillStyle = grd; g.fillRect(0, 0, r * 2, r * 2);
    });
  }

  wispSprite(el, tier) {
    const R = 17 + tier * 1.3;
    const size = 64;
    return this.sprite(`w:${el}:${tier}`, size, size, (g) => drawWisp(g, size / 2, size / 2, R, el, tier));
  }
  enemySprite(type) {
    const def = ENEMIES[type];
    const size = def.size * 3.4;
    return this.sprite(`e:${type}`, size, size, (g) => drawEnemy(g, size / 2, size / 2, def, type));
  }

  // ---------- background ----------
  buildBg(stage) {
    const key = `${regionOf(stage).id}:${this.cssW}x${this.cssH}`;
    if (this.bgKey === key) return;
    this.bgKey = key;
    const reg = regionOf(stage);
    const c = document.createElement('canvas');
    c.width = this.canvas.width; c.height = this.canvas.height;
    const g = c.getContext('2d');
    // Full-canvas sky (covers letterbox areas too)
    const sky = g.createLinearGradient(0, 0, 0, c.height);
    sky.addColorStop(0, reg.sky[0]); sky.addColorStop(1, reg.sky[1]);
    g.fillStyle = sky; g.fillRect(0, 0, c.width, c.height);
    g.setTransform(this.pxScale, 0, 0, this.pxScale, this.ox * this.dpr, this.oy * this.dpr);
    const rnd = mulberry(stage * 97 + 13);
    // stars
    for (let i = 0; i < 70; i++) {
      g.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.5})`;
      const x = rnd() * FIELD_W, y = rnd() * FIELD_H, r = rnd() * 1.2 + 0.3;
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    // ground panel behind board
    roundRect(g, BOARD_X - 12, BOARD_Y - 12, COLS * CELL + 24, ROWS * CELL + 24, 18);
    g.fillStyle = hexA(reg.ground, 0.85); g.fill();
    g.strokeStyle = hexA(reg.accent, 0.25); g.lineWidth = 2; g.stroke();
    // decorative silhouettes along the bottom gap
    g.fillStyle = hexA('#000000', 0.25);
    for (let i = 0; i < 9; i++) {
      const x = 60 + i * 30 + rnd() * 10, h = 10 + rnd() * 18;
      g.beginPath(); g.moveTo(x - 9, FIELD_H); g.lineTo(x, FIELD_H - h - 14); g.lineTo(x + 9, FIELD_H); g.fill();
    }
    // path
    g.lineCap = 'round'; g.lineJoin = 'round';
    const strokePath = (w, col) => {
      g.beginPath(); g.moveTo(PATH[0].x, PATH[0].y);
      for (let i = 1; i < PATH.length; i++) g.lineTo(PATH[i].x, PATH[i].y);
      g.strokeStyle = col; g.lineWidth = w; g.stroke();
    };
    strokePath(38, hexA('#000000', 0.35));
    strokePath(32, reg.path);
    strokePath(22, hexA(lighten(reg.path, 0.12), 1));
    // cobbles
    g.fillStyle = hexA('#ffffff', 0.06);
    for (let i = 0; i < 160; i++) {
      const seg = (rnd() * 3) | 0; const a = PATH[seg], b = PATH[seg + 1]; const t = rnd();
      const x = a.x + (b.x - a.x) * t + (rnd() - 0.5) * 22, y = a.y + (b.y - a.y) * t + (rnd() - 0.5) * 22;
      g.beginPath(); g.ellipse(x, y, 2 + rnd() * 3, 1.5 + rnd() * 2, rnd() * 3, 0, TAU); g.fill();
    }
    // direction chevrons
    g.strokeStyle = hexA(reg.accent, 0.18); g.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      for (let k = 1; k <= 3; k++) {
        const a = PATH[i], b = PATH[i + 1]; const t = k / 4;
        const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        g.save(); g.translate(x, y); g.rotate(ang);
        g.beginPath(); g.moveTo(-4, -6); g.lineTo(3, 0); g.lineTo(-4, 6); g.stroke(); g.restore();
      }
    }
    // rune slots
    for (let i = 0; i < SLOT_COUNT; i++) {
      const p = slotCenter(i);
      g.fillStyle = hexA('#000000', 0.25);
      g.beginPath(); g.arc(p.x, p.y + 2, 26, 0, TAU); g.fill();
      g.fillStyle = hexA(lighten(reg.ground, 0.06), 1);
      g.beginPath(); g.arc(p.x, p.y, 26, 0, TAU); g.fill();
      g.strokeStyle = hexA(reg.accent, 0.22); g.lineWidth = 1.5;
      g.beginPath(); g.arc(p.x, p.y, 22, 0, TAU); g.stroke();
      g.setLineDash([3, 5]); g.beginPath(); g.arc(p.x, p.y, 17, 0, TAU); g.stroke(); g.setLineDash([]);
    }
    this.bg = c;
  }

  // ---------- effects from battle events ----------
  consume(events) {
    for (const ev of events) {
      switch (ev.t) {
        case 'hit': this.burst(ev.x, ev.y, WISPS[ev.el].color, this.saver ? 2 : 4, 60, 0.3); break;
        case 'boom': this.rings.push({ x: ev.x, y: ev.y, r: 6, max: ev.r, life: 0.3, t: 0, color: WISPS.ember.color }); break;
        case 'bolt': this.lines.push({ ...ev, life: 0.15, t: 0, color: WISPS.volt.color, jag: true }); break;
        case 'beam': this.lines.push({ ...ev, life: 0.2, t: 0, color: WISPS.radiant.glow, w: 2 + ev.tier * 0.6 }); break;
        case 'kill':
          this.burst(ev.x, ev.y, ENEMIES[ev.type].eye, ev.boss ? 30 : (this.saver ? 4 : 8), ev.boss ? 160 : 90, 0.5);
          if (ev.boss) { this.shake = 0.5; this.flash = 0.25; this.flashColor = '#fff3d6'; }
          this.text(ev.x, ev.y - 6, '+' + fmt(ev.gain), '#ffd27a', 11, 0.7);
          break;
        case 'dmg':
          if (this.dmgNumbers) this.text(ev.x + (Math.random() - 0.5) * 10, ev.y, fmt(ev.amt), ev.crit ? '#ffe14d' : '#ffffff', ev.crit ? 15 : 11, 0.6);
          break;
        case 'merge': {
          const p = slotCenter(ev.slot);
          this.burst(p.x, p.y, WISPS[ev.el].color, 16, 120, 0.5);
          this.rings.push({ x: p.x, y: p.y, r: 10, max: 40, life: 0.35, t: 0, color: WISPS[ev.el].glow });
          break;
        }
        case 'summon': {
          const p = slotCenter(ev.slot);
          this.rings.push({ x: p.x, y: p.y, r: 4, max: 30, life: 0.3, t: 0, color: WISPS[ev.el].color });
          break;
        }
        case 'leak': this.shake = Math.max(this.shake, ev.dmg > 1 ? 0.5 : 0.15); this.flash = 0.18; this.flashColor = '#ff3d5a'; this.burst(LANTERN_POS.x, LANTERN_POS.y - 20, '#ff6b6b', 10, 100, 0.4); break;
        case 'flare': this.flash = 0.45; this.flashColor = '#ffcf7a'; this.shake = 0.3; break;
        case 'stillness': this.flash = 0.3; this.flashColor = '#9fe8ff'; break;
        case 'revive': this.flash = 0.6; this.flashColor = '#ffe9a8'; break;
        case 'boss': this.shake = 0.35; break;
        case 'shield': this.rings.push({ x: ev.x, y: ev.y, r: 20, max: 34, life: 0.5, t: 0, color: '#ffae3d' }); break;
        case 'summonFx': this.burst(ev.x, ev.y, '#c46bff', 10, 80, 0.5); break;
        case 'nova': this.rings.push({ x: ev.x, y: ev.y, r: 10, max: NOVA_RADIUS, life: 0.45, t: 0, color: WISPS[ev.el].glow }); this.burst(ev.x, ev.y, WISPS[ev.el].color, this.saver ? 6 : 14, 160, 0.45); break;
        case 'stun': this.text(ev.x, ev.y - 14, '✦', '#ffe2b0', 13, 0.5); break;
        case 'execute': this.lines.push({ x1: ev.x - 12, y1: ev.y - 12, x2: ev.x + 12, y2: ev.y + 12, life: 0.25, t: 0, color: '#ff4f8b', w: 4 }); this.burst(ev.x, ev.y, '#ff4f8b', 10, 120, 0.4); break;
        case 'heal': this.rings.push({ x: ev.x, y: ev.y, r: 8, max: ev.r, life: 0.5, t: 0, color: '#7dffb2' }); break;
        case 'shroud': { const p = slotCenter(ev.slot); this.lines.push({ x1: ev.x, y1: ev.y, x2: p.x, y2: p.y, life: 0.4, t: 0, color: '#ffe14d', w: 2 }); this.burst(p.x, p.y, '#2a1a3a', 12, 60, 0.6); break; }
        case 'awaken': { const p = slotCenter(ev.slot); this.flash = 0.35; this.flashColor = WISPS[ev.el].glow; this.shake = 0.3; this.burst(p.x, p.y, '#ffffff', 30, 200, 0.7); this.rings.push({ x: p.x, y: p.y, r: 10, max: 80, life: 0.6, t: 0, color: '#ff9df5' }); break; }
        default: break;
      }
    }
  }
  burst(x, y, color, n, speed, life) {
    const max = this.saver ? 90 : 220;
    for (let i = 0; i < n && this.particles.length < max; i++) {
      const a = Math.random() * TAU, s = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, t: 0, color, r: 1.2 + Math.random() * 2 });
    }
  }
  text(x, y, s, color, size, life) {
    if (this.texts.length > 30) this.texts.shift();
    this.texts.push({ x, y, s, color, size, life, t: 0 });
  }

  // ---------- frame ----------
  draw(b, dt) {
    const ctx = this.ctx;
    if (dt > 0) this.time += dt;
    this.buildBg(b.stage);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.bg, 0, 0);
    let sx = 0, sy = 0;
    if (this.shake > 0) { this.shake -= dt; const m = this.shake * 8; sx = (Math.random() - 0.5) * m; sy = (Math.random() - 0.5) * m; }
    ctx.setTransform(this.pxScale, 0, 0, this.pxScale, (this.ox + sx * this.scale) * this.dpr, (this.oy + sy * this.scale) * this.dpr);
    const T = this.time;

    // portal
    ctx.save(); ctx.translate(PORTAL_POS.x, PORTAL_POS.y);
    this.blit(this.glow('#a05cff', 36), 0, 0, 1, 0.8 + Math.sin(T * 3) * 0.2);
    ctx.rotate(T * 1.5);
    ctx.strokeStyle = 'rgba(200,150,255,0.8)'; ctx.lineWidth = 2;
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(0, 0, 9 + k * 4, k * 2, k * 2 + 3.6); ctx.stroke(); }
    ctx.restore();

    // lantern
    const hpPct = b.hp / b.maxHp;
    const flick = 0.85 + Math.sin(T * 9) * 0.05 + Math.sin(T * 23) * 0.04;
    const skin = SKINS[this.skinId] || SKINS.classic;
    const glowCol = skin.prism ? PRISM[Math.abs(Math.floor(T * 2)) % PRISM.length] : skin.glow;
    this.blit(this.glow(glowCol, 60), LANTERN_POS.x, LANTERN_POS.y - 16, 0.6 + hpPct * 0.5, flick * (0.4 + hpPct * 0.6));
    this.blit(this.sprite('lantern:' + this.skinId, 40, 56, (g, w, h) => drawLantern(g, w, h, skin)), LANTERN_POS.x, LANTERN_POS.y - 12);
    this.drawAmbient(dt);

    // merge highlights while dragging
    if (this.drag) {
      const A = b.slots[this.drag.slot];
      if (A) {
        for (let i = 0; i < SLOT_COUNT; i++) {
          if (i !== this.drag.slot && b.canMerge(this.drag.slot, i)) {
            const p = slotCenter(i);
            ctx.strokeStyle = hexA(WISPS[A.el].glow, 0.55 + Math.sin(T * 10) * 0.3); ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(p.x, p.y, 28, 0, TAU); ctx.stroke();
          }
        }
      }
      if (this.highlight >= 0 && this.highlight !== this.drag.slot) {
        const p = slotCenter(this.highlight);
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.arc(p.x, p.y, 27, 0, TAU); ctx.fill();
      }
    }

    // wisps
    for (let i = 0; i < SLOT_COUNT; i++) {
      const w = b.slots[i];
      if (!w || (this.drag && this.drag.slot === i)) continue;
      const p = slotCenter(i);
      const bob = Math.sin(T * 2.4 + i) * 1.5;
      const pop = 1 + w.pop * 0.35;
      if (w.tier >= MAX_TIER) {
        // Awakened: rotating prismatic halo.
        ctx.lineWidth = 2.5;
        for (let k = 0; k < 3; k++) {
          ctx.strokeStyle = PRISM[Math.abs(k + Math.floor(T * 3)) % PRISM.length];
          const a0 = T * 2.2 + k * 2.09;
          ctx.beginPath(); ctx.arc(p.x, p.y + bob, 30, a0, a0 + 1.3); ctx.stroke();
        }
      }
      this.blit(this.wispSprite(w.el, w.tier), p.x, p.y + bob, pop);
      if (w.shroud > 0) {
        ctx.fillStyle = 'rgba(10,6,20,0.62)'; ctx.beginPath(); ctx.arc(p.x, p.y + bob, 25, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,225,77,0.5)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]);
        ctx.beginPath(); ctx.arc(p.x, p.y + bob, 26, T * 2, T * 2 + 5); ctx.stroke(); ctx.setLineDash([]);
      }
    }

    // enemies
    for (const e of b.enemies) {
      if (e.dead) continue;
      const def = ENEMIES[e.type];
      const s = this.enemySprite(e.type);
      const wob = Math.sin(e.wob) * 1.5;
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.ellipse(e.x, e.y + def.size * 0.9, def.size * 0.8, def.size * 0.3, 0, 0, TAU); ctx.fill();
      this.blit(s, e.x, e.y + wob, 1, e.type === 'wraith' ? 0.75 : 1);
      if (e.hitFlash > 0) this.blit(this.glow('#ffffff', def.size * 1.4), e.x, e.y + wob, 1, 0.6);
      if (e.slowT > 0) this.blit(this.glow('#5ed0ff', def.size * 1.5), e.x, e.y + wob, 1, 0.5);
      if (e.poisonT > 0) this.blit(this.glow('#c46bff', def.size * 1.3), e.x, e.y + wob, 1, 0.4);
      if (e.shieldT > 0) { ctx.strokeStyle = 'rgba(255,174,61,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, def.size + 4, 0, TAU); ctx.stroke(); }
      if (e.stunT > 0) {
        ctx.fillStyle = '#ffe2b0';
        for (let k = 0; k < 3; k++) { const a = T * 6 + k * 2.09; ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * def.size * 0.8, e.y - def.size - 4 + Math.sin(a) * 2, 1.8, 0, TAU); ctx.fill(); }
      }
      if (e.hp < e.maxHp) {
        const bw = e.boss ? 44 : def.size * 2;
        const y = e.y - def.size - (e.boss ? 10 : 6);
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(e.x - bw / 2 - 1, y - 1, bw + 2, e.boss ? 6 : 4);
        ctx.fillStyle = e.boss ? '#ff5470' : '#ff8a8a'; ctx.fillRect(e.x - bw / 2, y, bw * Math.max(0, e.hp / e.maxHp), e.boss ? 4 : 2);
      }
    }

    // projectiles
    for (const p of b.projectiles) {
      if (p.dead) continue;
      const def = WISPS[p.el];
      this.blit(this.glow(def.color, 9 + p.tier), p.x, p.y);
      ctx.fillStyle = def.glow; ctx.beginPath(); ctx.arc(p.x, p.y, 2.2 + p.tier * 0.3, 0, TAU); ctx.fill();
    }

    // lines (bolts/beams)
    ctx.lineCap = 'round';
    for (let i = this.lines.length - 1; i >= 0; i--) {
      const l = this.lines[i]; l.t += dt;
      if (l.t >= l.life) { this.lines.splice(i, 1); continue; }
      const a = 1 - l.t / l.life;
      ctx.strokeStyle = hexA(l.color, a); ctx.lineWidth = (l.w || 2.5) * a + 0.5;
      ctx.beginPath(); ctx.moveTo(l.x1, l.y1);
      if (l.jag) {
        const n = 5;
        for (let k = 1; k < n; k++) {
          const t = k / n;
          ctx.lineTo(l.x1 + (l.x2 - l.x1) * t + (Math.random() - 0.5) * 12, l.y1 + (l.y2 - l.y1) * t + (Math.random() - 0.5) * 12);
        }
      }
      ctx.lineTo(l.x2, l.y2); ctx.stroke();
    }
    // rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += dt;
      if (r.t >= r.life) { this.rings.splice(i, 1); continue; }
      const k = r.t / r.life;
      ctx.strokeStyle = hexA(r.color, 1 - k); ctx.lineWidth = 3 * (1 - k) + 0.5;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r + (r.max - r.r) * k, 0, TAU); ctx.stroke();
    }
    // particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]; p.t += dt;
      if (p.t >= p.life) { this.particles[i] = this.particles[this.particles.length - 1]; this.particles.pop(); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92;
      ctx.globalAlpha = 1 - p.t / p.life;
      ctx.fillStyle = p.color; ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r);
    }
    ctx.globalAlpha = 1;

    // dragged wisp on top
    if (this.drag && b.slots[this.drag.slot]) {
      const w = b.slots[this.drag.slot];
      this.blit(this.wispSprite(w.el, w.tier), this.drag.x, this.drag.y - 18, 1.15, 0.95);
    }

    // floating texts
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const tx = this.texts[i]; tx.t += dt;
      if (tx.t >= tx.life) { this.texts.splice(i, 1); continue; }
      const k = tx.t / tx.life;
      ctx.globalAlpha = 1 - k * k;
      ctx.font = `800 ${tx.size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.strokeText(tx.s, tx.x, tx.y - k * 18);
      ctx.fillStyle = tx.color; ctx.fillText(tx.s, tx.x, tx.y - k * 18);
    }
    ctx.globalAlpha = 1;

    // freeze tint
    if (b.freezeT > 0) { ctx.fillStyle = `rgba(150,220,255,${Math.min(0.18, b.freezeT * 0.1)})`; ctx.fillRect(0, 0, FIELD_W, FIELD_H); }
    // full screen flash
    if (this.flash > 0) {
      this.flash -= dt;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = Math.max(0, Math.min(0.5, this.flash));
      ctx.fillStyle = this.flashColor; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalAlpha = 1;
    }
  }

  clearFx() { this.particles.length = 0; this.texts.length = 0; this.lines.length = 0; this.rings.length = 0; this.flash = 0; this.shake = 0; }
}

// ---------- procedural art ----------
function drawWisp(g, cx, cy, R, el, tier) {
  const def = WISPS[el];
  // aura
  const aura = g.createRadialGradient(cx, cy, R * 0.5, cx, cy, R * 1.5);
  aura.addColorStop(0, hexA(def.color, 0.5)); aura.addColorStop(1, hexA(def.color, 0));
  g.fillStyle = aura; g.beginPath(); g.arc(cx, cy, R * 1.5, 0, TAU); g.fill();
  // tier ring
  if (tier >= 4) {
    g.strokeStyle = tier >= 7 ? '#ffffff' : tier >= 6 ? '#ff9df5' : tier >= 5 ? '#ffe14d' : '#ffd9a0';
    g.lineWidth = 2.5;
    g.beginPath(); g.arc(cx, cy, R + 3, 0, TAU); g.stroke();
  }
  // body
  const body = g.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
  body.addColorStop(0, '#ffffff'); body.addColorStop(0.25, def.glow); body.addColorStop(0.75, def.color); body.addColorStop(1, darken(def.color, 0.45));
  g.fillStyle = body; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
  g.strokeStyle = darken(def.color, 0.6); g.lineWidth = 1.5; g.stroke();
  // glyph (upper half)
  g.save(); g.translate(cx, cy - R * 0.32); g.scale(R / 22, R / 22);
  g.fillStyle = hexA(darken(def.color, 0.65), 0.9); g.strokeStyle = hexA(darken(def.color, 0.65), 0.9); g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round';
  glyph(g, el);
  g.restore();
  // cute face
  const ey = cy + R * 0.22, ex = R * 0.3;
  g.fillStyle = '#1a1030';
  g.beginPath(); g.ellipse(cx - ex, ey, R * 0.1, R * 0.14, 0, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(cx + ex, ey, R * 0.1, R * 0.14, 0, 0, TAU); g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(cx - ex + R * 0.03, ey - R * 0.05, R * 0.035, 0, TAU); g.fill();
  g.beginPath(); g.arc(cx + ex + R * 0.03, ey - R * 0.05, R * 0.035, 0, TAU); g.fill();
  g.fillStyle = hexA('#ff7aa8', 0.45);
  g.beginPath(); g.ellipse(cx - ex - R * 0.12, ey + R * 0.17, R * 0.1, R * 0.06, 0, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(cx + ex + R * 0.12, ey + R * 0.17, R * 0.1, R * 0.06, 0, 0, TAU); g.fill();
  // highlight
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.beginPath(); g.ellipse(cx - R * 0.42, cy - R * 0.5, R * 0.2, R * 0.12, -0.6, 0, TAU); g.fill();
  if (tier >= MAX_TIER) {
    // crown for Awakened wisps
    g.fillStyle = '#ffe680'; g.strokeStyle = '#7a4b00'; g.lineWidth = 1;
    const ty = cy - R - 2;
    g.beginPath(); g.moveTo(cx - 8, ty + 4); g.lineTo(cx - 9, ty - 4); g.lineTo(cx - 4, ty); g.lineTo(cx, ty - 6); g.lineTo(cx + 4, ty); g.lineTo(cx + 9, ty - 4); g.lineTo(cx + 8, ty + 4); g.closePath(); g.fill(); g.stroke();
  }
  // tier pips (stars) along bottom arc
  const n = tier;
  for (let k = 0; k < n; k++) {
    const a = Math.PI / 2 + (k - (n - 1) / 2) * 0.32;
    const px = cx + Math.cos(a) * (R + 1), py = cy + Math.sin(a) * (R + 1);
    star(g, px, py, 4.2, '#ffe680', '#7a4b00');
  }
}
function glyph(g, el) {
  g.beginPath();
  switch (el) {
    case 'ember': g.moveTo(0, -8); g.bezierCurveTo(6, -2, 6, 4, 0, 6); g.bezierCurveTo(-6, 4, -6, -2, -1, -3); g.bezierCurveTo(-1, 0, 2, 0, 0, -8); g.fill(); break;
    case 'frost': for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; g.moveTo(Math.cos(a) * 7, Math.sin(a) * 7); g.lineTo(-Math.cos(a) * 7, -Math.sin(a) * 7); } g.stroke(); break;
    case 'gale': g.arc(0, 0, 6, Math.PI, Math.PI * 2.4); g.moveTo(-8, 3); g.quadraticCurveTo(0, 7, 7, 3); g.stroke(); break;
    case 'volt': g.moveTo(2, -8); g.lineTo(-4, 1); g.lineTo(1, 1); g.lineTo(-2, 8); g.lineTo(5, -2); g.lineTo(0, -2); g.closePath(); g.fill(); break;
    case 'venom': g.moveTo(0, -8); g.quadraticCurveTo(7, 1, 0, 6); g.quadraticCurveTo(-7, 1, 0, -8); g.fill(); break;
    case 'radiant': for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r = k % 2 ? 3.5 : 8; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); break;
    case 'terra': g.moveTo(-8, 6); g.lineTo(-3, -4); g.lineTo(0, 0); g.lineTo(3, -7); g.lineTo(8, 6); g.closePath(); g.fill(); break;
    case 'eclipse': g.arc(0, 0, 7, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(3.5, -2.5, 6, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'source-over'; break;
    default: break;
  }
}
function star(g, x, y, r, fill, stroke) {
  g.beginPath();
  for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = stroke; g.lineWidth = 1; g.stroke();
}

function drawEnemy(g, cx, cy, def, type) {
  const s = def.size;
  // ghostly aura
  const aura = g.createRadialGradient(cx, cy, s * 0.4, cx, cy, s * 1.6);
  aura.addColorStop(0, hexA(def.eye, 0.25)); aura.addColorStop(1, hexA(def.eye, 0));
  g.fillStyle = aura; g.beginPath(); g.arc(cx, cy, s * 1.6, 0, TAU); g.fill();
  const body = g.createRadialGradient(cx - s * 0.3, cy - s * 0.4, s * 0.1, cx, cy, s * 1.1);
  body.addColorStop(0, lighten(def.body, 0.25)); body.addColorStop(1, def.body);
  g.fillStyle = body;
  g.strokeStyle = hexA(def.eye, 0.5); g.lineWidth = 1.2;
  g.beginPath();
  if (type === 'golem') {
    g.moveTo(cx - s, cy + s * 0.8); g.lineTo(cx - s * 0.9, cy - s * 0.5); g.lineTo(cx - s * 0.4, cy - s); g.lineTo(cx + s * 0.5, cy - s * 0.95);
    g.lineTo(cx + s, cy - s * 0.3); g.lineTo(cx + s * 0.95, cy + s * 0.8); g.closePath();
  } else if (type === 'brute' || type === 'hag' || type === 'wyrm' || type === 'splitter') {
    g.arc(cx, cy, s, Math.PI, 0);
    g.lineTo(cx + s, cy + s * 0.6);
    for (let k = 0; k < 4; k++) g.quadraticCurveTo(cx + s - (k + 0.5) * s / 2, cy + s * 1.15, cx + s - (k + 1) * s / 2, cy + s * 0.6);
    g.closePath();
  } else {
    // ghost blob with wavy tail
    g.arc(cx, cy - s * 0.1, s, Math.PI, 0);
    g.lineTo(cx + s, cy + s * 0.7);
    for (let k = 0; k < 3; k++) g.quadraticCurveTo(cx + s - (k + 0.5) * (2 * s / 3), cy + s * 1.25, cx + s - (k + 1) * (2 * s / 3), cy + s * 0.7);
    g.closePath();
  }
  g.fill(); g.stroke();
  // type features
  if (type === 'brute' || type === 'golem') {
    g.fillStyle = lighten(def.body, 0.4);
    g.beginPath(); g.moveTo(cx - s * 0.7, cy - s * 0.6); g.lineTo(cx - s * 1.0, cy - s * 1.3); g.lineTo(cx - s * 0.35, cy - s * 0.85); g.fill();
    g.beginPath(); g.moveTo(cx + s * 0.7, cy - s * 0.6); g.lineTo(cx + s * 1.0, cy - s * 1.3); g.lineTo(cx + s * 0.35, cy - s * 0.85); g.fill();
  }
  if (type === 'golem') { g.strokeStyle = hexA(def.eye, 0.6); g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx - s * 0.2, cy + s * 0.2); g.lineTo(cx + s * 0.1, cy + s * 0.5); g.lineTo(cx - s * 0.05, cy + s * 0.8); g.stroke(); }
  if (type === 'hag') {
    g.fillStyle = darken(def.body, 0.3);
    g.beginPath(); g.moveTo(cx - s * 1.2, cy - s * 0.6); g.lineTo(cx + s * 1.2, cy - s * 0.6); g.lineTo(cx + s * 0.2, cy - s * 1.9); g.closePath(); g.fill();
  }
  if (type === 'wyrm') {
    g.fillStyle = hexA(def.eye, 0.7);
    for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(cx + k * s * 0.5 - 4, cy - s * 0.85); g.lineTo(cx + k * s * 0.5, cy - s * 1.45); g.lineTo(cx + k * s * 0.5 + 4, cy - s * 0.85); g.fill(); }
  }
  if (type === 'wraith') {
    g.fillStyle = darken(def.body, 0.4);
    g.beginPath(); g.arc(cx, cy - s * 0.15, s * 0.75, Math.PI, 0); g.lineTo(cx + s * 0.75, cy + s * 0.1); g.lineTo(cx - s * 0.75, cy + s * 0.1); g.fill();
  }
  if (type === 'splitter') { g.strokeStyle = hexA(def.eye, 0.8); g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx, cy - s); g.lineTo(cx - 2, cy - s * 0.3); g.lineTo(cx + 2, cy + s * 0.2); g.lineTo(cx, cy + s * 0.8); g.stroke(); }
  if (type === 'mender') {
    g.fillStyle = '#7dffb2';
    g.fillRect(cx - s * 0.12, cy - s * 1.25, s * 0.24, s * 0.7); g.fillRect(cx - s * 0.35, cy - s * 1.02, s * 0.7, s * 0.24);
  }
  if (type === 'moth') {
    g.fillStyle = hexA('#5a3a6e', 0.9); g.strokeStyle = hexA(def.eye, 0.6); g.lineWidth = 1.2;
    for (const d of [-1, 1]) {
      g.beginPath(); g.moveTo(cx + d * s * 0.6, cy - s * 0.2);
      g.quadraticCurveTo(cx + d * s * 1.7, cy - s * 1.4, cx + d * s * 1.55, cy + s * 0.2);
      g.quadraticCurveTo(cx + d * s * 1.3, cy + s * 0.9, cx + d * s * 0.6, cy + s * 0.4); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = hexA(def.eye, 0.55); g.beginPath(); g.arc(cx + d * s * 1.15, cy - s * 0.35, s * 0.18, 0, TAU); g.fill(); g.fillStyle = hexA('#5a3a6e', 0.9);
    }
    g.strokeStyle = hexA(def.eye, 0.8); g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(cx - s * 0.2, cy - s * 0.9); g.quadraticCurveTo(cx - s * 0.5, cy - s * 1.5, cx - s * 0.7, cy - s * 1.45); g.stroke();
    g.beginPath(); g.moveTo(cx + s * 0.2, cy - s * 0.9); g.quadraticCurveTo(cx + s * 0.5, cy - s * 1.5, cx + s * 0.7, cy - s * 1.45); g.stroke();
  }
  if (type === 'runner') { g.strokeStyle = hexA(def.eye, 0.5); g.lineWidth = 1.5; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(cx - s * 1.6, cy - s * 0.4 + k * s * 0.4); g.lineTo(cx - s * 1.1, cy - s * 0.4 + k * s * 0.4); g.stroke(); } }
  if (def.boss) { star(g, cx, cy - s * 1.15 - (type === 'hag' ? s * 0.6 : 0), s * 0.28, '#ffd24d', '#7a4b00'); }
  // eyes
  const ey = cy - s * 0.15, ex = s * 0.36, er = Math.max(1.6, s * 0.17);
  const eg = g.createRadialGradient(cx, ey, 0, cx, ey, s);
  g.fillStyle = def.eye;
  g.shadowColor = def.eye; g.shadowBlur = s * 0.6;
  g.beginPath(); g.ellipse(cx - ex, ey, er, er * 0.75, 0.25, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(cx + ex, ey, er, er * 0.75, -0.25, 0, TAU); g.fill();
  g.shadowBlur = 0;
  void eg;
}

const PRISM = ['#ff9df5', '#9da8ff', '#7de8ff', '#9dffb8', '#ffe680', '#ffb08a'];
function drawLantern(g, w, h, skin = SKINS.classic) {
  const cx = w / 2;
  const frame = skin.frame;
  // post
  g.fillStyle = '#3a2a1e'; g.fillRect(cx - 2.5, h * 0.55, 5, h * 0.45);
  g.fillStyle = '#5a4030'; g.fillRect(cx - 9, h - 5, 18, 5);
  // cap
  g.fillStyle = frame;
  g.beginPath(); g.moveTo(cx - 12, 14); g.lineTo(cx + 12, 14); g.lineTo(cx + 9, 8); g.lineTo(cx - 9, 8); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(cx - 6, 8); g.lineTo(cx, 2); g.lineTo(cx + 6, 8); g.fill();
  const glass = g.createRadialGradient(cx, 24, 1, cx, 24, 13);
  glass.addColorStop(0, skin.glass[0]); glass.addColorStop(0.4, skin.glass[1]); glass.addColorStop(1, skin.glass[2]);
  g.fillStyle = glass;
  if (skin.pumpkin) {
    g.beginPath(); g.ellipse(cx, 24, 13, 11, 0, 0, TAU); g.fill();
    g.strokeStyle = frame; g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(cx, 24, 5, 11, 0, 0, TAU); g.stroke();
    g.fillStyle = '#3a1a06';
    g.beginPath(); g.moveTo(cx - 7, 21); g.lineTo(cx - 3, 21); g.lineTo(cx - 5, 17); g.fill();
    g.beginPath(); g.moveTo(cx + 7, 21); g.lineTo(cx + 3, 21); g.lineTo(cx + 5, 17); g.fill();
    g.beginPath(); g.moveTo(cx - 7, 27); g.quadraticCurveTo(cx, 32, cx + 7, 27); g.lineTo(cx + 4, 28.5); g.lineTo(cx, 27.5); g.lineTo(cx - 4, 28.5); g.closePath(); g.fill();
  } else {
    g.fillRect(cx - 10, 14, 20, 20);
    g.strokeStyle = frame; g.lineWidth = 2;
    g.strokeRect(cx - 10, 14, 20, 20);
    g.beginPath(); g.moveTo(cx, 14); g.lineTo(cx, 34); g.stroke();
    if (skin.prism) { g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(cx - 10, 24); g.lineTo(cx + 10, 24); g.stroke(); }
  }
  g.fillStyle = frame; g.fillRect(cx - 12, 33, 24, 4);
}

// ---------- color utils ----------
function parseHex(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export function hexA(h, a) { const [r, g, b] = parseHex(h); return `rgba(${r},${g},${b},${a})`; }
function lighten(h, k) { const [r, g, b] = parseHex(h); return `#${[r, g, b].map((v) => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0')).join('')}`; }
function darken(h, k) { const [r, g, b] = parseHex(h); return `#${[r, g, b].map((v) => Math.round(v * (1 - k)).toString(16).padStart(2, '0')).join('')}`; }
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Small DOM icon of a wisp for menus (renders once per el/tier and caches a data URL). */
const iconCache = new Map();
export function wispIcon(el, tier = 1, px = 96) {
  const key = `${el}:${tier}:${px}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const c = document.createElement('canvas'); c.width = px; c.height = px;
  const g = c.getContext('2d'); g.scale(px / 64, px / 64);
  drawWisp(g, 32, 32, 17 + tier * 1.3, el, tier);
  const url = c.toDataURL();
  iconCache.set(key, url);
  return url;
}
export function enemyIcon(type, px = 96) {
  const key = `e:${type}:${px}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const def = ENEMIES[type];
  const size = def.size * 3.4;
  const c = document.createElement('canvas'); c.width = px; c.height = px;
  const g = c.getContext('2d'); g.scale(px / size, px / size);
  drawEnemy(g, size / 2, size / 2, def, type);
  const url = c.toDataURL();
  iconCache.set(key, url);
  return url;
}
export { MAX_TIER };

export function lanternIcon(skinId, px = 96) {
  const key = `l:${skinId}:${px}`;
  if (iconCache.has(key)) return iconCache.get(key);
  const skin = SKINS[skinId] || SKINS.classic;
  const c = document.createElement('canvas'); c.width = px; c.height = px;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(px / 2, px * 0.38, 2, px / 2, px * 0.38, px * 0.5);
  grd.addColorStop(0, hexA(skin.glow, 0.7)); grd.addColorStop(1, hexA(skin.glow, 0));
  g.fillStyle = grd; g.fillRect(0, 0, px, px);
  g.scale(px / 56, px / 56); g.translate(8, 0);
  drawLantern(g, 40, 56, skin);
  const url = c.toDataURL();
  iconCache.set(key, url);
  return url;
}
