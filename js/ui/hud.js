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

/* Rumpf in der Schiffsanzeige (09b), h = 0..1 */
let lastHull = -1;
export function setHull(h) {
  const p = Math.round(h * 100);
  if (p === lastHull) return;
  lastHull = p;
  $('hud-hull-txt').textContent = p + ' %';
  $('hud-hull-fill').style.width = p + '%';
  $('hud-hull').dataset.l = p < 30 ? 'low' : p < 65 ? 'mid' : 'ok';
}

/* Landeanzeige (09b). f = landInfo() des Schiffs oder null (ausblenden) */
const GROUND = { fest: 'Fest', deck: 'Landefeld', wasser: 'Wasser', lava: 'Lava' };
let landOn = false;
const landTxt = {};
function setTxt(id, t) { if (landTxt[id] !== t) { landTxt[id] = t; $(id).textContent = t; } }
function setL(id, l) { const el = $(id); if (el.dataset.l !== l) el.dataset.l = l; }
export function showLanding(f) {
  const on = !!f;
  if (on !== landOn) {
    landOn = on;
    const el = $('hud-land');
    el.style.opacity = '';           // die Startsperre in index.html (falls der Stil noch nicht da ist) aufheben
    el.classList.toggle('on', on);
  }
  if (!f) return;
  setTxt('land-alt', f.alt < 100 ? num(f.alt, 1) : num(Math.round(f.alt)));
  const sink = Math.max(0, f.sink);
  setTxt('land-sink', num(Math.abs(f.sink) < 0.05 ? 0 : f.sink, 1));
  setL('land-sink-c', sink < 2.5 ? 'ok' : sink < 4 ? 'mid' : 'hi');
  $('land-sink-fill').style.width = Math.min(100, sink / 8 * 100).toFixed(0) + '%';
  const tilt = Math.max(Math.abs(f.pitch), Math.abs(f.roll));
  setTxt('land-tilt', Math.round(tilt) + '°');
  $('hz-roll').setAttribute('transform', `rotate(${(-f.roll).toFixed(1)})`);
  $('hz-pitch').setAttribute('transform', `translate(0 ${Math.max(-26, Math.min(26, f.pitch * 0.9)).toFixed(1)})`);
  const gEl = 'land-gear';
  if (f.gearT > 0.02 && f.gearT < 0.98) { setTxt(gEl, f.gear ? 'Fährt aus …' : 'Fährt ein …'); setL(gEl, 'info'); }
  else if (f.gear) { setTxt(gEl, 'Draussen'); setL(gEl, 'ok'); }
  else { setTxt(gEl, 'Eingefahren'); setL(gEl, f.alt < 80 ? 'bad' : 'warn'); }
  const gk = f.ground;
  const steep = gk === 'fest' && f.slope > 32, slanted = gk === 'fest' && f.slope > 18;
  setTxt('land-ground', steep ? `Zu steil · ${Math.round(f.slope)}°` : gk === 'fest' ? `Fest · ${Math.round(f.slope)}°` : GROUND[gk] || gk);
  setL('land-ground', gk === 'lava' || steep ? 'bad' : gk === 'wasser' || slanted ? 'warn' : gk === 'deck' ? 'info' : 'ok');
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

/* Leben und Ausdauer (Prompt 11). v = Werte aus vitals.js oder null (ausblenden, z. B. im Schiff).
   Die Anzeige erscheint, sobald etwas nicht voll ist oder sich ändert, und verschwindet 3 s nachdem alles
   wieder voll ist. Treffer lassen den Bildrand kurz rot aufleuchten. */
let vitShow = false, vitIdle = 0, lastHp = -1, lastSt = -1, vitEmpty = false, hurt = 0, lastLvl = '', downOn = false;
export function setVitals(v, dt = 0, max = 200) {
  const box = $('hud-vitals');
  if (!v) {
    if (vitShow) { vitShow = false; box.classList.remove('on'); }
    if (hurt) { hurt = 0; $('hurt-glow').style.opacity = 0; }
    if (downOn) { downOn = false; $('hud-down').classList.remove('on'); }
    return;
  }
  const hp = Math.ceil(v.health), st = Math.round(v.stamina * 100);
  if (lastHp >= 0 && hp < lastHp - 0.5) hurt = Math.min(1, hurt + 0.35 + (lastHp - hp) / max * 2.5);
  const full = hp >= max && st >= 100;
  vitIdle = full ? vitIdle + dt : 0;
  const show = !full || vitIdle < 3;
  if (show !== vitShow) { vitShow = show; box.classList.toggle('on', show); }
  if (hp !== lastHp) {
    const w = (hp / max * 100).toFixed(1) + '%';
    $('hp-fill').style.width = w;
    // Nachlauf: bei Schaden bleibt er kurz stehen und läuft dann nach, bei Erholung geht er gleich mit
    if (hp > lastHp) $('hp-lag').style.transition = 'none';
    $('hp-lag').style.width = w;
    if (hp > lastHp) { void $('hp-lag').offsetWidth; $('hp-lag').style.transition = ''; }
    $('hp-txt').textContent = hp;
    lastHp = hp;
    const lvl = hp / max < 0.25 ? 'low' : hp / max < 0.55 ? 'mid' : 'ok';
    if (lvl !== lastLvl) { lastLvl = lvl; $('vit-hp').dataset.l = lvl; }
  }
  if (st !== lastSt) { $('st-fill').style.width = st + '%'; $('st-txt').textContent = st; lastSt = st; }
  if (v.exhausted !== vitEmpty) { vitEmpty = v.exhausted; $('vit-st').classList.toggle('empty', vitEmpty); }
  // roter Rand: Treffer klingen ab, bei wenig Leben bleibt ein leichter Rand
  hurt = Math.max(0, hurt - dt * 1.6);
  const base = hp / max < 0.25 ? 0.28 + 0.1 * Math.sin(performance.now() / 280) : 0;
  $('hurt-glow').style.opacity = Math.min(1, Math.max(hurt, base)).toFixed(3);
  if (v.down !== downOn) {
    downOn = v.down;
    $('hud-down').classList.toggle('on', downOn);
    if (downOn) $('down-cause').textContent = v.lastCause ? 'Ursache: ' + v.lastCause : '';
  }
}

/* Hyperraum-Anzeige (Prompt 10). f = { name, status, k 0..1, key } oder null (ausblenden) */
let hyOn = false;
const hyTxt = {};
function hySet(id, t, html = false) { if (hyTxt[id] !== t) { hyTxt[id] = t; if (html) $(id).innerHTML = t; else $(id).textContent = t; } }
export function showHyper(f) {
  const on = !!f;
  if (on !== hyOn) { hyOn = on; $('hud-hyper').classList.toggle('on', on); }
  if (!f) return;
  hySet('hy-name', f.name);
  hySet('hy-status', f.status);
  $('hy-fill').style.width = (Math.max(0, Math.min(1, f.k)) * 100).toFixed(1) + '%';
  hySet('hy-key', f.key.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/\[([^\]]+)\]/g, '<kbd>$1</kbd>'), true);
}
