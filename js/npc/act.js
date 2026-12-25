/* Handlungen der Leute, gemeinsame Helfer (Prompt 20b): Eine Handlung (n.act) unterbricht den Alltag einer Person, z. B.
   erschrecken, schimpfen oder telefonieren. Was dabei geschieht, steht in life.js (Schreck, Flucht, Sturz) und in react.js
   (alles, was mit dem Spieler zu tun hat). Danach findet der Tagesablauf (routine.js) selbst wieder zurück. */
export const TOUGH = new Set(['polizei', 'wache', 'tuersteher']); // diese Berufe greifen ein, statt wegzulaufen
export const SEATED = new Set(['sitzen', 'schlafen']);

/* Handlung k beginnen. from = worum es geht (Welt-Punkt), then = Name der nächsten Handlung, more = eigene Werte */
export function act(n, k, from, then = null, more = null) {
  if (n.act) drop(n);
  n.act = { k, from: from ? { x: from.x, y: from.y, z: from.z } : null, then, t: 0, dt: 0, ...more };
  return n.act;
}
/* Handlung beendet: zurück in den Alltag */
export function done(n) {
  drop(n);
  n.act = null;
  n.tag = '';
  if (n.s.do === 'sitzen') n.up = 0;
  n.lost = true; // steht vielleicht nicht mehr an seinem Platz
}
/* aufräumen, was eine Handlung in die Hand gegeben oder verändert hat */
function drop(n) {
  const a = n.act;
  if (a && 'had' in a) n.item = a.had;
  n.hunt = false;
}
/* Gerät für die Dauer der Handlung in die Hand nehmen (danach ist wieder das alte da) */
export function lend(n, item) {
  const a = n.act;
  if (!('had' in a)) a.had = n.item;
  n.item = item;
}
/* Wer sitzt, muss zuerst aufstehen: true, sobald n auf den Füssen ist. Ohne Platz davor (Schau-Gruppe) bleibt er sitzen. */
const RISE = 0.85;
const ease = (t) => {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
};
export const canStand = (n) => n.s.do !== 'sitzen' || !!n.place?.from;
export function upright(n, dt) {
  if (n.s.do !== 'sitzen') return n.s.do !== 'schlafen';
  const p = n.place;
  if (!p?.from) return false;
  n.up = Math.min(1, (n.up || 0) + dt / RISE);
  n.mo.ctx.up = ease(n.up);
  n.mo.play('sit');
  n.mo.layer();
  const k = ease((n.up - 0.2) / 0.8);
  for (const a of ['x', 'y', 'z']) n.pos[a] = p.pos[a] + (p.from[a] - p.pos[a]) * k;
  if (n.up < 1) return false;
  n.s = { ...n.s, do: 'stehen', seat: 0, prop: 0, work: null };
  n.up = 0;
  return true;
}
/* Was hält sie gerade? undefined in n.item = was zur Person gehört */
export const itemOf = (n) => (n.item === undefined ? n.model.item : n.item);
/* Haltung der Arme zu einem Gegenstand (Lagen aus moves.js) */
export const HELD = { box: 'haul', phone: null, bag: 'carry', glass: 'serve', staff: 'staff', tablet: 'tablet', clipboard: 'tablet', wrench: null };
