// Fully synthesized audio (zero download size). WebAudio is unlocked on the
// first user gesture (required by iOS Safari).
let ctx = null;
let master, sfxBus, musicBus;
let sfxOn = true, musicOn = true;
let externalMute = false; // platform mute or ad playing
let hiddenMute = false;
const lastPlay = {};
let musicTimer = null;
let nextNoteTime = 0;
let step = 0;

export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.55; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = 0.22; musicBus.connect(master);
  applyGain();
  startMusic();
}

function applyGain() {
  if (!ctx) return;
  const muted = externalMute || hiddenMute;
  master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05);
  musicBus.gain.setTargetAtTime(musicOn ? 0.22 : 0, ctx.currentTime, 0.2);
  if (muted && ctx.state === 'running') {
    setTimeout(() => { if ((externalMute || hiddenMute) && ctx.state === 'running') ctx.suspend().catch(() => {}); }, 120);
  } else if (!muted && ctx.state === 'suspended') ctx.resume().catch(() => {});
}
export function setSfx(v) { sfxOn = v; }
export function setMusic(v) { musicOn = v; applyGain(); }
export function setExternalMute(v) { externalMute = v; applyGain(); }
export function setHiddenMute(v) { hiddenMute = v; applyGain(); }

function tone(freq, dur, { type = 'sine', vol = 0.3, attack = 0.005, slide = 0, delay = 0, bus } = {}) {
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(bus || sfxBus);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur, { vol = 0.2, freq = 1200, q = 1, delay = 0, type = 'bandpass' } = {}) {
  const t0 = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(sfxBus);
  src.start(t0);
}

const SFX = {
  tap: () => tone(660, 0.06, { type: 'triangle', vol: 0.15 }),
  summon: () => { tone(440, 0.18, { type: 'triangle', vol: 0.18, slide: 2 }); tone(880, 0.25, { vol: 0.1, delay: 0.06 }); },
  merge: (tier = 2) => {
    const base = 392 * Math.pow(1.122, tier);
    [0, 4, 7, 12].forEach((s, i) => tone(base * Math.pow(2, s / 12), 0.22, { type: 'triangle', vol: 0.16, delay: i * 0.05 }));
  },
  shoot: () => tone(1200 + Math.random() * 300, 0.04, { type: 'square', vol: 0.025 }),
  hit: () => noise(0.05, { vol: 0.06, freq: 2400, q: 2 }),
  boom: () => { noise(0.25, { vol: 0.14, freq: 400, q: 0.8, type: 'lowpass' }); },
  bolt: () => noise(0.12, { vol: 0.08, freq: 3500, q: 4 }),
  kill: () => tone(520 + Math.random() * 120, 0.08, { type: 'sine', vol: 0.1, slide: 1.6 }),
  coin: () => { tone(1320, 0.08, { type: 'square', vol: 0.05 }); tone(1760, 0.12, { type: 'square', vol: 0.05, delay: 0.05 }); },
  wave: () => { tone(523, 0.4, { type: 'sine', vol: 0.14 }); tone(784, 0.5, { type: 'sine', vol: 0.1, delay: 0.1 }); },
  boss: () => { tone(110, 0.9, { type: 'sawtooth', vol: 0.12, slide: 0.7 }); tone(82, 1.1, { type: 'sine', vol: 0.2 }); },
  flare: () => { noise(0.6, { vol: 0.18, freq: 900, q: 0.6 }); tone(300, 0.6, { type: 'triangle', vol: 0.15, slide: 3 }); },
  still: () => { tone(1800, 0.8, { type: 'sine', vol: 0.08, slide: 0.5 }); tone(1200, 0.8, { type: 'sine', vol: 0.06, delay: 0.1, slide: 0.5 }); },
  leak: () => { tone(140, 0.25, { type: 'square', vol: 0.12, slide: 0.5 }); },
  win: () => [0, 4, 7, 12, 16].forEach((s, i) => tone(523 * Math.pow(2, s / 12), 0.5, { type: 'triangle', vol: 0.16, delay: i * 0.11 })),
  lose: () => [0, -3, -7, -12].forEach((s, i) => tone(392 * Math.pow(2, s / 12), 0.5, { type: 'triangle', vol: 0.14, delay: i * 0.16 })),
  upgrade: () => { tone(660, 0.1, { type: 'triangle', vol: 0.14 }); tone(990, 0.18, { type: 'triangle', vol: 0.14, delay: 0.07 }); },
  error: () => tone(180, 0.15, { type: 'square', vol: 0.08 }),
  reward: () => [0, 7, 12, 19, 24].forEach((s, i) => tone(659 * Math.pow(2, s / 12), 0.3, { type: 'sine', vol: 0.12, delay: i * 0.07 })),
  awaken: () => { [0, 4, 7, 11, 14, 19].forEach((s, i) => tone(392 * Math.pow(2, s / 12), 0.7, { type: 'triangle', vol: 0.14, delay: i * 0.06 })); noise(0.8, { vol: 0.1, freq: 5000, q: 0.5 }); },
  nova: () => { tone(220, 0.35, { type: 'sine', vol: 0.16, slide: 3 }); noise(0.3, { vol: 0.08, freq: 1800, q: 0.7 }); },
  stun: () => tone(180, 0.12, { type: 'square', vol: 0.06, slide: 0.6 }),
  execute: () => { noise(0.12, { vol: 0.12, freq: 4200, q: 3 }); tone(880, 0.1, { type: 'sawtooth', vol: 0.05, slide: 0.4 }); },
  heal: () => tone(990, 0.25, { type: 'sine', vol: 0.05, slide: 1.3 }),
  shroud: () => tone(160, 0.6, { type: 'sawtooth', vol: 0.06, slide: 0.5 }),
  dawn: () => { [0, 5, 7, 12, 17, 19, 24].forEach((s, i) => tone(330 * Math.pow(2, s / 12), 1.2, { type: 'sine', vol: 0.12, attack: 0.05, delay: i * 0.12 })); },
  achieve: () => { [0, 4, 7, 12].forEach((s, i) => tone(784 * Math.pow(2, s / 12), 0.25, { type: 'square', vol: 0.05, delay: i * 0.06 })); },
};
const THROTTLE = { shoot: 0.07, hit: 0.05, kill: 0.04, coin: 0.08, bolt: 0.08, boom: 0.08, nova: 0.15, stun: 0.1, execute: 0.08, heal: 0.3 };

export function sfx(name, arg) {
  if (!ctx || !sfxOn || externalMute || hiddenMute || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const th = THROTTLE[name];
  if (th && lastPlay[name] && now - lastPlay[name] < th) return;
  lastPlay[name] = now;
  try { SFX[name] && SFX[name](arg); } catch (e) { /* ignore */ }
}

// --- Generative ambient music: slow pad chords + pentatonic plucks. ---
// One theme per region (plus camp); each has its own progression, scale and tempo.
const THEMES = [
  { chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]], scale: [69, 72, 74, 76, 79, 81, 84], beat: 0.5, density: 0.55 }, // woods: Am F G Em
  { chords: [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 48, 52]], scale: [62, 65, 67, 69, 72, 74, 77], beat: 0.56, density: 0.45 }, // marsh: Dm Bb C Am
  { chords: [[52, 55, 59], [48, 52, 55], [50, 54, 57], [47, 50, 54]], scale: [64, 66, 69, 71, 74, 76, 78], beat: 0.48, density: 0.6 }, // pass: Em C D Bm
  { chords: [[45, 48, 52], [44, 48, 51], [43, 46, 50], [41, 45, 48]], scale: [69, 70, 72, 74, 76, 77, 81], beat: 0.44, density: 0.65 }, // ruins: phrygian-ish
  { chords: [[53, 57, 60, 64], [55, 59, 62, 66], [52, 55, 59, 62], [57, 60, 64, 67]], scale: [65, 67, 69, 72, 74, 77, 79], beat: 0.52, density: 0.5 }, // peak: Fmaj7 G Em Am
  { chords: [[48, 52, 55, 59], [45, 48, 52, 55], [50, 53, 57, 60], [43, 47, 50, 53]], scale: [72, 74, 76, 79, 81, 84, 86], beat: 0.62, density: 0.35 }, // camp: Cmaj7 Am7 Dm7 G7
];
let theme = THEMES[5];
export function setMusicTheme(i) { theme = THEMES[((i % THEMES.length) + THEMES.length) % THEMES.length]; }
export const CAMP_THEME = 5;
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
function startMusic() {
  if (musicTimer) return;
  nextNoteTime = ctx.currentTime + 0.3;
  musicTimer = setInterval(scheduleMusic, 250);
}
function scheduleMusic() {
  if (!ctx || ctx.state !== 'running' || !musicOn) { if (ctx) nextNoteTime = ctx.currentTime + 0.3; return; }
  const beat = theme.beat;
  while (nextNoteTime < ctx.currentTime + 1.0) {
    const delay = nextNoteTime - ctx.currentTime;
    const chord = theme.chords[Math.floor(step / 16) % theme.chords.length];
    if (step % 16 === 0) for (const n of chord) tone(midi(n - 12), beat * 16, { type: 'sine', vol: 0.08, attack: 1.2, delay, bus: musicBus });
    if (step % 2 === 0 && Math.random() < theme.density) {
      const n = theme.scale[Math.floor(Math.random() * theme.scale.length)];
      tone(midi(n), 0.9, { type: 'triangle', vol: 0.06, attack: 0.01, delay, bus: musicBus });
    }
    if (step % 8 === 4) tone(midi(chord[0] - 24), 1.2, { type: 'sine', vol: 0.12, attack: 0.02, delay, bus: musicBus });
    nextNoteTime += beat;
    step++;
  }
}
