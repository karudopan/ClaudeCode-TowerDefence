// Small DOM helpers: modals, toasts, icons, html escaping.
import { t, applyDom } from './i18n.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
export const icon = (id, cls = 'ic') => `<svg class="${cls}"><use href="#i-${id}"/></svg>`;
export function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

const modalStack = [];
/**
 * Open a modal. `build(el)` fills it. Returns {close, el}.
 * opts.center: vertically centered; opts.dismissable: tap outside closes.
 */
export function openModal(html, opts = {}) {
  const back = document.createElement('div');
  back.className = 'modal-back' + (opts.center ? ' center' : '');
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${opts.closeButton ? `<button class="btn-icon modal-close" data-close aria-label="${esc(t('common.close'))}">${icon('close')}</button>` : ''}${html}</div>`;
  document.getElementById('modal-root').appendChild(back);
  applyDom(back);
  const m = { el: back.querySelector('.modal'), back, closed: false, onClose: opts.onClose };
  m.close = () => {
    if (m.closed) return; m.closed = true;
    back.remove();
    const i = modalStack.indexOf(m); if (i >= 0) modalStack.splice(i, 1);
    if (m.onClose) m.onClose();
  };
  back.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]') || (opts.dismissable && e.target === back)) m.close();
  });
  modalStack.push(m);
  return m;
}
export function anyModalOpen() { return modalStack.length > 0; }
export function closeAllModals() { while (modalStack.length) modalStack[modalStack.length - 1].close(); }

export function toast(msg, kind = '') {
  const root = document.getElementById('toast-root');
  while (root.children.length > 2) root.firstChild.remove();
  const d = document.createElement('div');
  d.className = 'toast ' + kind;
  if (document.body.classList.contains('in-battle')) d.classList.add('small');
  d.textContent = msg;
  root.appendChild(d);
  setTimeout(() => d.remove(), 2700);
}

export function showScreen(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('active', s.id === `screen-${id}`);
}

export function vibrate(enabled, ms = 12) {
  if (enabled && navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) { /* ignore */ } }
}
