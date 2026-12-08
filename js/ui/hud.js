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

/* Schiffsanzeige (09a): Flugzone, Tempo, Höhe und Hitze beim Eintritt.
   f = { kmh, alt (m), zone ('boden'|'luft'|'tief'|'orbit'|'all'), heat 0..1 } */
const ZONES = { boden: 'Bodennähe', luft: 'Atmosphäre', tief: 'Tiefflug', orbit: 'Orbit', all: 'Weltraum', heiss: 'Eintritt' };
const num = (x, d = 0) => x.toLocaleString('de-CH', { minimumFractionDigits: d, maximumFractionDigits: d });
let shipShown = false, lastZone = '', heatOn = false;
export function showShip(v, f = null) {
  if (v !== shipShown) { shipShown = v; $('hud-ship').hidden = !v; if (!v) { $('heat-glow').style.opacity = 0; } }
  if (!v || !f) return;
  const z = f.heat > 0.2 ? 'heiss' : f.zone;
  if (z !== lastZone) { lastZone = z; const el = $('hud-zone'); el.textContent = ZONES[z] || ''; el.dataset.z = z; }
  $('hud-speed').textContent = num(Math.round(f.kmh));
  const a = Math.max(0, f.alt);
  if (a < 10000) { $('hud-alt').textContent = num(Math.round(a)); $('hud-alt-u').textContent = 'm Höhe'; }
  else { $('hud-alt').textContent = num(a / 1000, a < 100000 ? 1 : 0); $('hud-alt-u').textContent = 'km Höhe'; }
  const h = f.heat > 0.03;
  if (h !== heatOn) { heatOn = h; $('hud-heat').classList.toggle('on', h); }
  if (h) $('hud-heat-fill').style.width = (f.heat * 100).toFixed(0) + '%';
  $('heat-glow').style.opacity = (f.heat * 0.9).toFixed(3);
}

/* Entfernung lesbar: m, km, Mio. km */
export function fmtDist(m) {
  if (m < 1000) return num(Math.round(m)) + ' m';
  if (m < 100000) return num(m / 1000, 1) + ' km';
  if (m < 1e9) return num(Math.round(m / 1000)) + ' km';
  return num(m / 1e9, 1) + ' Mio. km';
}

/* Wegpunkt-Markierung: Bildschirm-Position (px), ob am Rand (Pfeil mit Winkel), Name und Entfernung */
let wpShown = false, wpName = '';
export function setWaypoint(w) {
  const el = $('hud-wp');
  if (!w) { if (wpShown) { el.hidden = true; wpShown = false; } return; }
  if (!wpShown) { el.hidden = false; wpShown = true; }
  if (w.name !== wpName) { wpName = w.name; $('wp-name').textContent = w.name; }
  $('wp-dist').textContent = fmtDist(w.dist);
  el.classList.toggle('off', !!w.off);
  if (w.off) el.style.setProperty('--wp-rot', w.angle.toFixed(1) + 'deg');
  el.style.transform = `translate(${w.x.toFixed(1)}px, ${(w.y - 12).toFixed(1)}px)`;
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
