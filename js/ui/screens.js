/* Unterfenster (Einstellungen, Steuerung) über Hauptmenü oder Pause öffnen: Das Fenster dahinter wird
   ausgeblendet, beim Schliessen wieder gezeigt und der Fokus kehrt zum auslösenden Knopf zurück.
   Esc schliesst immer das oberste Unterfenster (und erreicht dann nicht mehr die Pause-Taste). */
const stack = [];        // { el, behind: [Bildschirme], focus: Element, onClose }

export function openScreen(el, { focus = null, onClose = null } = {}) {
  if (!el.hidden) return;
  const behind = [...document.querySelectorAll('.screen:not([hidden])')].filter((s) => s !== el);
  behind.forEach((s) => (s.hidden = true));
  stack.push({ el, behind, back: document.activeElement, onClose });
  el.hidden = false;
  (focus || el.querySelector('.btn.primary, .btn'))?.focus({ preventScroll: true });
}

export function closeScreen(el) {
  const i = stack.findIndex((s) => s.el === el);
  if (i < 0) return;
  const [s] = stack.splice(i, 1);
  el.hidden = true;
  s.behind.forEach((b) => { b.hidden = false; b.dispatchEvent(new Event('reshow')); });        // Fenster dahinter zeigt den neuen Stand
  s.onClose?.();
  s.back?.focus?.({ preventScroll: true });
}

/* Ist gerade ein Unterfenster offen? (dann wirkt die Pause-Taste nicht) */
export const subOpen = () => stack.length > 0;
export const topSub = () => stack[stack.length - 1]?.el || null;

/* Esc schliesst das oberste Unterfenster. block() kann das verhindern (z. B. beim Umbelegen). */
let blockEsc = () => false;
export function setEscBlock(fn) { blockEsc = fn; }
document.addEventListener('keydown', (e) => {
  if (e.code !== 'Escape' || !stack.length || blockEsc()) return;
  e.preventDefault(); e.stopPropagation();
  closeScreen(topSub());
});
