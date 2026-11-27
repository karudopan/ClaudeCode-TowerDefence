// CrazyGames SDK v3 wrapper. The game must work identically when the SDK is
// missing (local dev), disabled (other domains) or when ads are unavailable
// (Basic Launch, adblock, no fill). Every call here is safe to make anytime.

const MIDGAME_MIN_INTERVAL = 3 * 60 * 1000; // our own cap on top of the SDK's
const SDK_INIT_TIMEOUT = 6000;

let sdk = null;
let env = 'none';
let gameplayOn = false;
let lastMidgame = Date.now(); // never show a midgame right after load
let adPlaying = false;
const listeners = { pause: [], resume: [], mute: [] };
const params = new URLSearchParams(location.search);
const mockAds = params.has('mockads');

function emit(type, v) { for (const f of listeners[type]) { try { f(v); } catch (e) { console.warn(e); } } }
export function on(type, f) { listeners[type].push(f); }

export async function initSdk() {
  try {
    const CG = window.CrazyGames && window.CrazyGames.SDK;
    if (!CG) return env;
    await Promise.race([
      CG.init(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('SDK init timeout')), SDK_INIT_TIMEOUT)),
    ]);
    env = CG.environment || 'crazygames';
    if (env === 'disabled') return env;
    sdk = CG;
    try {
      sdk.game.addSettingsChangeListener((s) => emit('mute', !!(s && s.muteAudio)));
    } catch (e) { /* older SDK */ }
  } catch (e) {
    console.warn('[sdk] init failed, running standalone', e);
    sdk = null;
  }
  return env;
}

export function environment() { return env; }
export function isCrazyGames() { return !!sdk; }
export function platformMuted() {
  try { return !!(sdk && sdk.game.settings && sdk.game.settings.muteAudio); } catch (e) { return false; }
}
export function isMobileDevice() {
  try {
    const t = sdk && sdk.user && sdk.user.systemInfo && sdk.user.systemInfo.device && sdk.user.systemInfo.device.type;
    if (t) return t === 'mobile' || t === 'tablet';
  } catch (e) { /* ignore */ }
  return matchMedia('(pointer: coarse)').matches;
}

function call(fn) { try { fn(); } catch (e) { console.warn('[sdk]', e); } }
export function loadingStart() { if (sdk) call(() => sdk.game.loadingStart()); }
export function loadingStop() { if (sdk) call(() => sdk.game.loadingStop()); }
export function gameplayStart() {
  if (gameplayOn) return; gameplayOn = true;
  if (sdk) call(() => sdk.game.gameplayStart());
}
export function gameplayStop() {
  if (!gameplayOn) return; gameplayOn = false;
  if (sdk) call(() => sdk.game.gameplayStop());
}
export function happytime() { if (sdk) call(() => sdk.game.happytime()); }

// If ads keep failing (Basic Launch has ads disabled, adblock, no fill), stop
// offering ad buttons for a while so players are never shown dead buttons.
let adFailures = 0;
let adsSuppressedUntil = 0;
function noteAdResult(ok, reason) {
  if (ok) { adFailures = 0; return; }
  if (reason === 'busy' || reason === 'cooldown') return;
  adFailures++;
  if (adFailures >= 2) adsSuppressedUntil = Date.now() + 10 * 60 * 1000;
}

/** Rewarded/midgame ads can be offered only where an ad system exists and works. */
export function adsSupported() {
  if (!sdk && !mockAds) return false;
  return Date.now() >= adsSuppressedUntil;
}

function requestAd(type) {
  return new Promise((resolve) => {
    if (adPlaying) { resolve({ ok: false, reason: 'busy' }); return; }
    if (!sdk && !mockAds) { resolve({ ok: false, reason: 'unavailable' }); return; }
    const wasGameplay = gameplayOn;
    let started = false;
    const finish = (res) => {
      adPlaying = false;
      if (started) emit('resume');
      if (wasGameplay) gameplayStart();
      resolve(res);
    };
    const cbs = {
      adStarted: () => { started = true; adPlaying = true; gameplayStop(); emit('pause'); },
      adFinished: () => finish({ ok: true }),
      adError: (err) => finish({ ok: false, reason: String(err || 'error') }),
    };
    if (!sdk) { mockAd(type, cbs); return; }
    try { sdk.ad.requestAd(type, cbs); } catch (e) { finish({ ok: false, reason: 'exception' }); }
  });
}

// Developer-only fake ad (enabled with ?mockads) to test flows without the SDK.
function mockAd(type, cbs) {
  cbs.adStarted();
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;background:#000d;color:#fff;display:flex;align-items:center;justify-content:center;z-index:9999;font:700 20px sans-serif';
  d.textContent = `MOCK ${type.toUpperCase()} AD`;
  document.body.appendChild(d);
  setTimeout(() => { d.remove(); cbs.adFinished(); }, 1200);
}

/** Midgame (interstitial) ad at natural breaks. Silently skipped when too soon. */
export async function showMidgame() {
  if (Date.now() - lastMidgame < MIDGAME_MIN_INTERVAL) return { ok: false, reason: 'cooldown' };
  if (!adsSupported()) return { ok: false, reason: 'unavailable' };
  const res = await requestAd('midgame');
  noteAdResult(res.ok, res.reason);
  if (res.ok) lastMidgame = Date.now();
  return res;
}

/** Rewarded ad. Resolves {ok:true} only when the reward must be granted. */
export async function showRewarded() {
  const res = await requestAd('rewarded');
  noteAdResult(res.ok, res.reason);
  if (res.ok) lastMidgame = Date.now(); // avoid back-to-back ads
  return res;
}

// --- storage: CrazyGames Data module (cloud-synced for logged-in users) with
// localStorage fallback. Values are strings.
export function storageGet(key) {
  try { if (sdk && sdk.data) { const v = sdk.data.getItem(key); if (v != null) return v; } } catch (e) { /* ignore */ }
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
export function storageSet(key, value) {
  try { if (sdk && sdk.data) sdk.data.setItem(key, value); } catch (e) { /* ignore */ }
  try { localStorage.setItem(key, value); } catch (e) { /* private mode */ }
}
export function storageRemove(key) {
  try { if (sdk && sdk.data) sdk.data.removeItem(key); } catch (e) { /* ignore */ }
  try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
}

// --- CrazyGames account (optional). All calls are guarded: older SDKs or
// other platforms simply report "no account system".
export function accountAvailable() {
  try { return !!(sdk && sdk.user && (sdk.user.isUserAccountAvailable !== false)); } catch (e) { return false; }
}
export async function getUser() {
  try { if (sdk && sdk.user && sdk.user.getUser) return (await sdk.user.getUser()) || null; } catch (e) { /* ignore */ }
  return null;
}
export async function showAuthPrompt() {
  try { if (sdk && sdk.user && sdk.user.showAuthPrompt) return (await sdk.user.showAuthPrompt()) || null; } catch (e) { /* user closed it */ }
  return null;
}
export function onAuthChange(cb) {
  try { if (sdk && sdk.user && sdk.user.addAuthListener) sdk.user.addAuthListener((u) => cb(u || null)); } catch (e) { /* ignore */ }
}
