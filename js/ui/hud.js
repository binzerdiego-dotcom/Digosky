/* HUD: Ortsname, Kontext-Hinweis, Schiffsanzeige, kurze Meldungen und die F3-Anzeige. */
const $ = (id) => document.getElementById(id);
const hud = $('hud'), hint = $('hud-hint'), toastEl = $('toast'), dbg = $('debug');
let toastT = 0, lastHint = '';

export function showHud(v) { hud.hidden = !v; if (!v) setHint(''); }
export function setPlace(t) { $('hud-place').textContent = t; }

/* Hinweis wie „[E] Einsteigen“ – Tasten in eckigen Klammern werden als Tastensymbol gezeigt */
export function setHint(t) {
  if (t === lastHint) return;
  lastHint = t;
  hint.hidden = !t;
  hint.innerHTML = t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/\[([^\]]+)\]/g, '<kbd>$1</kbd>');
}
export function setClickPrompt(v) { $('hud-click').hidden = !v; }

export function showShip(v, kmh = 0, alt = 0) {
  $('hud-ship').hidden = !v;
  if (v) { $('hud-speed').textContent = Math.round(kmh); $('hud-alt').textContent = Math.round(alt); }
}

export function toast(t, s = 2.2) { toastEl.textContent = t; toastEl.classList.add('on'); toastT = s; }
export function hudTick(dt) { if (toastT > 0 && (toastT -= dt) <= 0) toastEl.classList.remove('on'); }

export const debugOn = () => !dbg.hidden;
export function toggleDebug() { dbg.hidden = !dbg.hidden; }
export function setDebug(t) { if (!dbg.hidden) dbg.textContent = t; }
