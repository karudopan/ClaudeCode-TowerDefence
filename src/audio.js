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
};
const THROTTLE = { shoot: 0.07, hit: 0.05, kill: 0.04, coin: 0.08, bolt: 0.08, boom: 0.08 };

export function sfx(name, arg) {
  if (!ctx || !sfxOn || externalMute || hiddenMute || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  const th = THROTTLE[name];
  if (th && lastPlay[name] && now - lastPlay[name] < th) return;
  lastPlay[name] = now;
  try { SFX[name] && SFX[name](arg); } catch (e) { /* ignore */ }
}

// --- Generative ambient music: slow pad chords + pentatonic plucks. ---
const CHORDS = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]]; // Am F G Em
const PENTA = [69, 72, 74, 76, 79, 81, 84];
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
function startMusic() {
  if (musicTimer) return;
  nextNoteTime = ctx.currentTime + 0.3;
  musicTimer = setInterval(scheduleMusic, 250);
}
function scheduleMusic() {
  if (!ctx || ctx.state !== 'running' || !musicOn) { if (ctx) nextNoteTime = ctx.currentTime + 0.3; return; }
  const beat = 0.5;
  while (nextNoteTime < ctx.currentTime + 1.0) {
    const delay = nextNoteTime - ctx.currentTime;
    const chord = CHORDS[Math.floor(step / 16) % CHORDS.length];
    if (step % 16 === 0) for (const n of chord) tone(midi(n - 12), beat * 16, { type: 'sine', vol: 0.09, attack: 1.2, delay, bus: musicBus });
    if (step % 2 === 0 && Math.random() < 0.55) {
      const n = PENTA[Math.floor(Math.random() * PENTA.length)];
      tone(midi(n), 0.9, { type: 'triangle', vol: 0.06, attack: 0.01, delay, bus: musicBus });
    }
    if (step % 8 === 4) tone(midi(chord[0] - 24), 1.2, { type: 'sine', vol: 0.12, attack: 0.02, delay, bus: musicBus });
    nextNoteTime += beat;
    step++;
  }
}
