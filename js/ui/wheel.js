/* Gesprächsrad (Prompt 20b): ein Ring mit bis zu acht Feldern. Darüber eine Karte mit Name, Volk, Beruf und Stimmung der
   Person, in der Mitte steht, was das gewählte Feld tut. Das Spiel läuft weiter, die Person bleibt sichtbar.
   Wählen: Maus bewegen und klicken, Stick und (A), Pfeiltasten/A/D und [E] oder direkt die Ziffern.
   Ein Feld: { id, icon, label, note, off (Grund: nicht wählbar), tone ('gut' | 'warn') } */
import { hit, look, digitHit, padAxes, device, label } from '../core/input.js';

const $ = (id) => document.getElementById(id);
const box = $('wheel'), ring = $('wh-ring'), NS = 'http://www.w3.org/2000/svg';
const R1 = 172, R0 = 84, GAP = 3.2, SIZE = 380;
let items = [], sel = -1, aim = { x: 0, y: 0 }, segs = [], shownMood = '', shownDevice = '';
const icon = (id) => `<svg class="ic"><use href="#i-${id}"/></svg>`;
export const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* Ringstück von a0 bis a1 (Winkel ab oben im Uhrzeigersinn), Lücken überall gleich breit */
function segment(a0, a1) {
  const p = (r, a) => `${(Math.sin(a) * r).toFixed(1)} ${(-Math.cos(a) * r).toFixed(1)}`, g1 = GAP / R1, g0 = GAP / R0, big = a1 - a0 > Math.PI ? 1 : 0;
  return `M${p(R1, a0 + g1)}A${R1} ${R1} 0 ${big} 1 ${p(R1, a1 - g1)}L${p(R0, a1 - g0)}A${R0} ${R0} 0 ${big} 0 ${p(R0, a0 + g0)}Z`;
}
function build() {
  ring.replaceChildren();
  const labels = $('wh-labels');
  labels.replaceChildren();
  const n = items.length, step = Math.PI * 2 / n;
  segs = items.map((it, i) => {
    const mid = i * step, path = document.createElementNS(NS, 'path');
    path.setAttribute('d', segment(mid - step / 2, mid + step / 2));
    ring.append(path);
    const el = document.createElement('div'), r = (R0 + R1) / 2;
    el.className = 'wh-item';
    el.style.transform = `translate(-50%, -50%) translate(${(Math.sin(mid) * r).toFixed(1)}px, ${(-Math.cos(mid) * r).toFixed(1)}px)`;
    el.innerHTML = `${icon(it.icon)}<b>${esc(it.label)}</b><i>${i + 1}</i>`;
    labels.append(el);
    for (const e of [path, el]) { e.classList.toggle('off', !!it.off); if (it.tone) e.dataset.tone = it.tone; }
    return { path, el };
  });
}
function select(i, force = false) {
  if (i === sel && !force) return;
  sel = i;
  segs.forEach((s, k) => { for (const e of [s.path, s.el]) e.classList.toggle('on', k === i); });
  const it = items[i];
  $('wh-mid').innerHTML = it ? `<b>${esc(it.label)}</b><span>${esc(it.off || it.note || '')}</span>` : '<span class="wh-ask">Was möchtest du tun?</span>';
  $('wh-mid').classList.toggle('off', !!it?.off);
}

export const wheelOpen = () => !box.hidden;
export function openWheel() {
  box.hidden = false; shownMood = '';
  $('wh-said').textContent = ''; $('wh-card').hidden = true;
  aim.x = aim.y = 0;
}
export function closeWheel() { box.hidden = true; items = []; sel = -1; }
/* Kopfzeile: { name, sub, mood (aus mind.js: name, icon, color), level 0..1 (wie aufgewühlt), patience 0..1 | null } */
export function setHead(h) {
  const key = h.name + h.mood.name;
  if (key !== shownMood) {
    shownMood = key;
    $('wh-name').textContent = h.name; $('wh-sub').textContent = h.sub;
    $('wh-face').innerHTML = icon(h.mood.icon); $('wh-mood').textContent = h.mood.name;
    box.style.setProperty('--mood', h.mood.color);
    $('wh-face').classList.remove('bump'); void $('wh-face').offsetWidth; $('wh-face').classList.add('bump');
  }
  $('wh-heat').style.width = (h.level * 100).toFixed(1) + '%';
  $('wh-time').hidden = h.patience == null;
  if (h.patience != null) $('wh-time').firstElementChild.style.width = (h.patience * 100).toFixed(1) + '%';
}
/* Felder setzen; keep: das gewählte Feld bleibt gewählt (gleiche Seite, nur neue Texte) */
export function setItems(list, keep = false) {
  const was = keep ? items[sel]?.id : null;
  items = list;
  build();
  if (!keep) aim.x = aim.y = 0;
  select(was ? items.findIndex((it) => it.id === was) : -1, true);
}
/* Was der Spieler sagt (kleine Zeile unter dem Rad) und eine Karte mit Einzelheiten (HTML, z. B. ein Auftrag) */
export function setSaid(t) { const el = $('wh-said'); el.textContent = t ? `Du: „${t}“` : ''; el.classList.remove('new'); void el.offsetWidth; if (t) el.classList.add('new'); }
export function setCard(html) { $('wh-card').hidden = !html; $('wh-card').innerHTML = html || ''; }

/* Jedes Bild: Eingabe lesen. Rückgabe: gewähltes Feld (id), 'back' oder null */
export function wheelFrame(dt) {
  const m = look(dt), ax = padAxes(), n = items.length;
  const [sx, sy] = Math.hypot(ax[0], ax[1]) > 0.45 ? ax : [ax[2], ax[3]];
  if (Math.hypot(sx, sy) > 0.45) { aim.x = sx * 90; aim.y = sy * 90; }
  else if (device.last === 'kb' && (m.dx || m.dy)) {
    // Mausweg sammeln: ab einem kleinen Kreis zählt die Richtung, weiter hinaus geht es nicht
    aim.x += m.dx; aim.y += m.dy;
    const L = Math.hypot(aim.x, aim.y);
    if (L > 90) { aim.x *= 90 / L; aim.y *= 90 / L; }
  } else aim.idle = true;
  if (n && Math.hypot(aim.x, aim.y) > 26 && (m.dx || m.dy || Math.hypot(sx, sy) > 0.45)) {
    const a = Math.atan2(aim.x, -aim.y), step = Math.PI * 2 / n;
    select(((Math.round(a / step) % n) + n) % n);
  }
  if (hit('talkNext')) { select((sel + 1) % n); aim.x = aim.y = 0; }
  if (hit('talkPrev')) { select((Math.max(sel, 0) - 1 + n) % n); aim.x = aim.y = 0; }
  const key = [label('talkPick'), label('talkBack'), device.last].join();
  if (key !== shownDevice) {
    shownDevice = key;
    $('wh-keys').innerHTML = `<kbd>${esc(label('talkPick'))}</kbd> Wählen <kbd>${esc(label('talkBack'))}</kbd> Zurück`;
    box.classList.toggle('pad', device.last === 'pad');
  }
  if (hit('talkBack')) return 'back';
  const d = digitHit();
  if (d && d <= n) select(d - 1);
  if ((d && d <= n) || (hit('talkPick') && sel >= 0)) {
    const it = items[sel], s = segs[sel];
    const cls = it.off ? 'no' : 'go';
    for (const e of [s.path, s.el]) { e.classList.remove('no', 'go'); void e.getBoundingClientRect(); e.classList.add(cls); }
    return it.off ? null : it.id;
  }
  return null;
}
$('wheel').style.setProperty('--size', SIZE + 'px');
