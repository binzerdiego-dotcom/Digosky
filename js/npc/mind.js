/* Wahrnehmung und Stimmung der Leute (Prompt 20b).
   Sehen: ein Sichtkegel vor den Augen (dreht mit dem Kopf), Wände verdecken; ganz nah spürt man jemanden auch im Rücken.
   Hören: jedes Ereignis ist verschieden laut (LOUD), Wände schlucken die Hälfte.
   Stimmung: drei Werte je Person – Ärger und Angst (0..100, klingen von selbst ab) und Zuneigung (−100..100, bleibt).
   Daraus wird eine von sechs Stimmungen (MOODS). Wie schnell jemand sich ärgert (temper) und wie mutig er ist (nerve),
   kommt aus dem Seed der Person, dem Beruf und dem Volk. Wer sich ärgert, weiss es noch, wenn man später zurückkommt. */
import { rel, toward, wrap } from './walk.js';
import { TOUGH } from './act.js';

export const MOODS = {
  freundlich: { name: 'freundlich', icon: 'froh', color: '#7be0a4' },
  neutral: { name: 'neutral', icon: 'ruhig', color: '#b9d4e6' },
  genervt: { name: 'genervt', icon: 'genervt', color: '#ffc766' },
  sauer: { name: 'sauer', icon: 'sauer', color: '#ff7a5c' },
  aengstlich: { name: 'ängstlich', icon: 'angst', color: '#a9b8ff' },
  panisch: { name: 'panisch', icon: 'panik', color: '#d59bff' },
};
/* Was man bemerken kann: loud = so weit hört man es (m), see = so weit fällt es auf */
export const DEEDS = {
  rempeln: { loud: 3, see: 6 },
  beleidigung: { loud: 6, see: 8 },
  diebstahl: { loud: 1.2, see: 13 },
  waffe: { loud: 0, see: 11 },
  schlag: { loud: 10, see: 17 },
};
const CONE = 1.18, // halber Sichtkegel (rund 68°, beide zusammen 135°)
  TOUCH = 1.1, // so nah bemerkt man jemanden auch von hinten (m)
  COOL_ANGER = 0.75,
  COOL_FEAR = 3.2; // Abklingen je Sekunde
const CALM = { korrun: -0.12, nerai: -0.1, lumari: -0.15, fennu: 0.12, aviren: 0.08 }; // Volk: gelassener oder reizbarer
const BOLD = { korrun: 0.18, fennu: -0.18, lumari: -0.08 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* Gedächtnis für die Dauer der Sitzung: Seed der Person → { anger, like, … }, damit niemand nach dem Weggehen alles vergisst */
const memory = new Map();

export function giveMind(n) {
  const s = n.s,
    sp = n.dna.species,
    tough = TOUGH.has(s.job);
  const old = memory.get(s.seed);
  n.mind = {
    temper: clamp(0.78 + 0.5 * n.h(71) + (CALM[sp] || 0) * 1.4 - (s.job === 'barkeeper' ? 0.15 : 0), 0.6, 1.4),
    nerve: clamp(tough ? 0.86 + 0.14 * n.h(72) : 0.08 + 0.84 * n.h(72) + (BOLD[sp] || 0) + (s.job === 'arbeiter' ? 0.12 : 0), 0, 1),
    anger: 0,
    fear: 0,
    like: Math.round(-8 + 34 * n.h(73) + (s.job === 'barkeeper' || s.job === 'haendler' ? 14 : 0)),
    tries: 0, // Beschwichtigen hintereinander versucht
    insults: 0, // beleidigt worden (seit dem letzten Versöhnen)
    bumps: 0, // angerempelt worden
    greeted: -99,
    told: 0, // wie viele Tipps und Gerüchte schon erzählt sind
    ...old,
  };
  memory.set(s.seed, n.mind);
}
/* neue Welt: alles vergessen */
export const forgetAll = () => memory.clear();

export function moodOf(n) {
  const m = n.mind;
  if (m.fear >= 65) return 'panisch';
  if (m.fear >= 28 && m.fear > m.anger * 0.75) return 'aengstlich';
  if (m.anger >= 60) return 'sauer';
  if (m.anger >= 24) return 'genervt';
  return m.like >= 24 ? 'freundlich' : 'neutral';
}
export function feel(n, { anger = 0, fear = 0, like = 0 }) {
  const m = n.mind;
  m.anger = clamp(m.anger + anger * (anger > 0 ? m.temper : 1), 0, 100);
  m.fear = clamp(m.fear + fear * (fear > 0 ? 1.35 - 0.9 * m.nerve : 1), 0, 100);
  m.like = clamp(m.like + like, -100, 100);
}
/* jedes Bild: Ärger und Angst klingen ab (nicht, solange jemand mitten im Streit ist) */
export function cool(n, dt) {
  const m = n.mind;
  if (!m || (m.anger === 0 && m.fear === 0)) return;
  if (n.act?.k === 'attack') return;
  m.anger = Math.max(0, m.anger - COOL_ANGER * dt);
  m.fear = Math.max(0, m.fear - COOL_FEAR * dt);
  if (m.anger < 8) m.tries = m.insults = m.bumps = 0;
}

/* ---------- Sinne ---------- */
const HEAD = 0.9; // Augenhöhe als Anteil der Körpergrösse
/* Freie Sicht von a nach b (Welt-Punkte) zwischen den festen Kästen eines Ortes hindurch? */
export function clearView(solids, a, b, decks = false) {
  for (const s of solids) {
    if (s.deck && !decks) continue;
    const c = s.c ?? 1,
      q = s.s ?? 0,
      ax = (a.x - s.x) * c - (a.z - s.z) * q,
      az = (a.x - s.x) * q + (a.z - s.z) * c,
      bx = (b.x - s.x) * c - (b.z - s.z) * q,
      bz = (b.x - s.x) * q + (b.z - s.z) * c;
    let t0 = 0,
      t1 = 1;
    for (const [p, d, lo, hi] of [
      [ax, bx - ax, -s.hw, s.hw],
      [a.y, b.y - a.y, s.bottom, s.top],
      [az, bz - az, -s.hd, s.hd],
    ]) {
      if (Math.abs(d) < 1e-6) {
        if (p < lo || p > hi) t0 = 2;
        continue;
      }
      const u = (lo - p) / d,
        w = (hi - p) / d;
      t0 = Math.max(t0, Math.min(u, w));
      t1 = Math.min(t1, Math.max(u, w));
    }
    if (t0 < t1) return false;
  }
  return true;
}
const E = { x: 0, y: 0, z: 0 },
  P = { x: 0, y: 0, z: 0 };
export function openView(n, G, p, h = 1.2) {
  if (!G.solids) return true;
  const u = G.B[1],
    e = n.dna.size * HEAD;
  E.x = n.pos.x + u[0] * e;
  E.y = n.pos.y + u[1] * e;
  E.z = n.pos.z + u[2] * e;
  P.x = p.x + u[0] * h;
  P.y = p.y + u[1] * h;
  P.z = p.z + u[2] * h;
  return clearView(G.solids, E, P);
}
/* Sieht oder hört n, was bei p geschieht? null = bekommt nichts mit, sonst { d, see, hear } */
export function senses(n, G, p, deed) {
  const D = DEEDS[deed],
    d = toward(n, G, p);
  if (d > Math.max(D.see, D.loud) || Math.abs(rel[1]) > 3.2) return null;
  const off = Math.abs(wrap(Math.atan2(rel[0], rel[2]) - n.yaw - (n.mo?.look.yaw || 0) * 0.8)),
    open = openView(n, G, p),
    see = open && (d < TOUCH || (d < D.see && off < CONE)),
    hear = d < D.loud * (open ? 1 : 0.5);
  return see || hear ? { d, see, hear } : null;
}
