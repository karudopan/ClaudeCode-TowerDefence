// Localization. Strings live in locales/<lang>.json. To add a language:
// 1) add locales/xx.json with the same keys as en.json, 2) add it to LANGS.
export const LANGS = [
  { id: 'en', name: 'English' },
  { id: 'ja', name: '日本語' },
  { id: 'es', name: 'Español' },
  { id: 'pt', name: 'Português (BR)' },
  { id: 'fr', name: 'Français' },
  { id: 'de', name: 'Deutsch' },
  { id: 'ru', name: 'Русский' },
  { id: 'tr', name: 'Türkçe' },
  { id: 'ko', name: '한국어' },
  { id: 'zh', name: '简体中文' },
];
const LOCALE_TAG = { en: 'en-US', ja: 'ja-JP', es: 'es-ES', pt: 'pt-BR', fr: 'fr-FR', de: 'de-DE', ru: 'ru-RU', tr: 'tr-TR', ko: 'ko-KR', zh: 'zh-CN' };
const FALLBACK = 'en';
const cache = {};
let lang = FALLBACK;
let dict = {};
let fallbackDict = {};
const changeListeners = [];

export function detectLanguage() {
  const prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || FALLBACK];
  for (const p of prefs) {
    const code = String(p).toLowerCase().split('-')[0];
    if (LANGS.some((l) => l.id === code)) return code;
  }
  return FALLBACK;
}

async function load(id) {
  if (cache[id]) return cache[id];
  // Single-file builds (e.g. a shareable preview) embed locales in window.__LOCALES.
  if (window.__LOCALES && window.__LOCALES[id]) { cache[id] = window.__LOCALES[id]; return cache[id]; }
  const res = await fetch(`locales/${id}.json`, { cache: 'force-cache' });
  if (!res.ok) throw new Error(`locale ${id} ${res.status}`);
  cache[id] = await res.json();
  return cache[id];
}

export async function setLanguage(id) {
  if (!LANGS.some((l) => l.id === id)) id = FALLBACK;
  try {
    if (!Object.keys(fallbackDict).length) fallbackDict = await load(FALLBACK);
    dict = await load(id);
    lang = id;
  } catch (e) {
    console.warn('[i18n]', e);
    dict = fallbackDict; lang = FALLBACK;
  }
  document.documentElement.lang = lang;
  document.title = t('game.title');
  for (const f of changeListeners) f(lang);
  return lang;
}
export function getLanguage() { return lang; }
export function onLanguageChange(f) { changeListeners.push(f); }

/** t('key', {n: 3}) -> replaces {n}. Missing keys fall back to English, then the key. */
export function t(key, params) {
  let s = dict[key] ?? fallbackDict[key];
  if (s == null) { if (location.hostname === 'localhost') console.warn('[i18n] missing', key); return key; }
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => (params[k] != null ? params[k] : m));
  return s;
}
export function has(key) { return key in dict || key in fallbackDict; }

/** Apply translations to every [data-i18n] element under root. */
export function applyDom(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
}

const SUFFIX = ['', 'K', 'M', 'B', 'T'];
/** Compact number format shared by both languages (game-standard suffixes). */
export function fmt(n) {
  if (!Number.isFinite(n)) return '0';
  n = Math.floor(n);
  if (n < 10000) return n.toLocaleString(LOCALE_TAG[lang] || 'en-US');
  let i = 0;
  let v = n;
  while (v >= 1000 && i < 50) { v /= 1000; i++; }
  let suf;
  if (i < SUFFIX.length) suf = SUFFIX[i];
  else { const k = i - SUFFIX.length; suf = String.fromCharCode(97 + Math.floor(k / 26)) + String.fromCharCode(97 + (k % 26)); }
  return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + suf;
}

export function fmtDuration(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h >= 48) return t('time.dh', { d: Math.floor(h / 24), h: h % 24 });
  if (h > 0) return t('time.hm', { h, m });
  if (m > 0) return t('time.ms', { m, s });
  return t('time.s', { s });
}
