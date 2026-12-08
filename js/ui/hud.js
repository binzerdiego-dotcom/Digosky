/* HUD: Ortsname, Kontext-Hinweis, Schiffsanzeige, kurze Meldungen und die F3-Anzeige. */
const $ = (id) => document.getElementById(id);
const hud = $('hud'), hint = $('hud-hint'), toastEl = $('toast'), dbg = $('debug');
let toastT = 0, lastHint = '';

export function showHud(v) { hud.hidden = !v; if (!v) setHint(''); }
export function setPlace(t) { $('hud-name').textContent = t; }

/* Uhrzeit neben dem Ortsnamen, mit Sonne oder Mond davor (nur neu schreiben, wenn sich die Minute ändert) */
let lastTime = '';
export function setTime(clock, hour) {
  if (clock === lastTime) return;
  lastTime = clock;
  const isDay = hour > 6.3 && hour < 19.7;
  $('hud-time').innerHTML = `<svg viewBox="0 0 24 24" class="ico">${isDay
    ? '<circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>'
    : '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>'}</svg>${clock}`;
}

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

/* Abbauen (07c): Name des Ziels und Fortschritt (st = { name, p } oder null) */
let mineName = '';
export function setMining(st) {
  const el = $('hud-mine');
  if (!st) { if (!el.hidden) el.hidden = true; mineName = ''; return; }
  if (el.hidden) el.hidden = false;
  if (st.name !== mineName) { mineName = st.name; $('mine-name').textContent = 'Abbauen · ' + st.name; }
  $('mine-fill').style.width = (st.p * 100).toFixed(1) + '%';
}
