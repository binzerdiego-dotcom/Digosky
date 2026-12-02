/* Menüs mit dem Gamepad bedienen: Steuerkreuz/linker Stick wählt, A/✕ bestätigt, B/○ geht zurück.
   Regler (Schieber) werden mit links/rechts verstellt. Arbeitet immer im obersten sichtbaren Fenster. */
import { padPressed, padAxes, capturing, device } from '../core/input.js';

let repeatT = 0, lastDir = 0;

function topScreen() {
  const s = [...document.querySelectorAll('.screen:not([hidden])')];
  return s[s.length - 1] || null;
}
function focusables(root) {
  return [...root.querySelectorAll('.btn, input')].filter((e) => e.offsetParent !== null && !e.disabled);
}

export function padNav(dt) {
  const scr = topScreen();
  if (!scr || capturing()) { lastDir = 0; return; }
  const ax = padAxes();
  let dir = padPressed(12) ? -1 : padPressed(13) ? 1 : 0;
  let side = padPressed(14) ? -1 : padPressed(15) ? 1 : 0;
  // Stick: erst einmal, dann wiederholt solange gehalten
  const sy = Math.abs(ax[1]) > 0.6 ? Math.sign(ax[1]) : 0, sx = Math.abs(ax[0]) > 0.6 ? Math.sign(ax[0]) : 0;
  if (sy || sx) {
    repeatT -= dt;
    if ((sy || sx) !== lastDir || repeatT <= 0) { dir = dir || sy; side = side || (sy ? 0 : sx); repeatT = (sy || sx) === lastDir ? 0.12 : 0.35; }
    lastDir = sy || sx;
  } else lastDir = 0;

  const items = focusables(scr);
  if (!items.length) return;
  let cur = items.indexOf(document.activeElement);
  if (dir || side || padPressed(0) || padPressed(1)) device.last = 'pad';
  if (dir) {
    cur = cur < 0 ? 0 : (cur + dir + items.length) % items.length;
    items[cur].focus();
    items[cur].scrollIntoView({ block: 'nearest' });
  }
  const el = document.activeElement;
  if (side && el && el.type === 'range') {
    const st = +el.step || 0.1;
    el.value = Math.min(+el.max, Math.max(+el.min, +el.value + side * st * 2));
    el.dispatchEvent(new Event('input'));
  } else if (side && cur >= 0) {
    // In Zeilen mit mehreren Knöpfen nebeneinander (Belegung) links/rechts springen
    const n = items[(cur + side + items.length) % items.length];
    if (n && n.parentElement === el?.parentElement) n.focus();
  }
  if (padPressed(0) && el && items.includes(el)) {
    if (el.type === 'checkbox') { el.checked = !el.checked; el.dispatchEvent(new Event('change')); }
    else if (el.type !== 'range' && el.tagName !== 'INPUT') el.click();
  }
  if (padPressed(1)) {
    const back = [...scr.querySelectorAll('[data-back], .back')].find((b) => b.offsetParent !== null);
    back?.click();
  }
}
