/* Eingabe (einfache Fassung für Prompt 01 – das Aktionssystem mit Umbelegen und Gamepad kommt in Prompt 02).
   down(code)    → Taste gerade gedrückt
   pressed(code) → Taste in diesem Bild neu gedrückt (einmalig)
   mouse()       → Mausbewegung seit dem letzten Bild (nur bei gefangenem Mauszeiger)
   Am Ende jedes Bildes endFrame() aufrufen. */
const held = new Set(), fresh = new Set();
let mdx = 0, mdy = 0, wheel = 0, canvas = null;

const typing = (e) => /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '');

export function initInput(cv) {
  canvas = cv;
  addEventListener('keydown', (e) => {
    if (typing(e)) return;
    if (!e.repeat) { held.add(e.code); fresh.add(e.code); }
    if (['Space', 'Tab', 'F3', 'F4', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => { held.delete(e.code); });
  addEventListener('blur', () => held.clear());
  addEventListener('mousemove', (e) => { if (locked()) { mdx += e.movementX; mdy += e.movementY; } });
  addEventListener('mousedown', (e) => { if (locked()) { held.add('Mouse' + e.button); fresh.add('Mouse' + e.button); } });
  addEventListener('mouseup', (e) => held.delete('Mouse' + e.button));
  addEventListener('wheel', (e) => { if (locked()) wheel += Math.sign(e.deltaY); }, { passive: true });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
}

export const down = (c) => held.has(c);
export const pressed = (c) => fresh.has(c);
export const axis = (neg, pos) => (held.has(pos) ? 1 : 0) - (held.has(neg) ? 1 : 0);
export function mouse() { return { dx: mdx, dy: mdy, wheel }; }
export function endFrame() { fresh.clear(); mdx = 0; mdy = 0; wheel = 0; }

export const locked = () => document.pointerLockElement === canvas;
export function lockPointer() {
  if (!canvas || locked()) return;
  try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (_) { /* Browser lehnt ab */ }
}
export function unlockPointer() { if (locked()) document.exitPointerLock(); }
