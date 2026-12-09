/* Startplanet einer neuen Welt (Prompt 12): Beim ersten Betreten einer Welt wird aus ihrem Seed ein schöner,
   bewohnbarer Körper gewählt – gemässigt, Dschungel, Ozean oder Pilzwald, mit Luft und angenehmer Temperatur.
   Kandidaten kommen aus dem Heimatsystem und den nächsten Nachbarsystemen; Welten im Heimatsystem sind etwas
   wahrscheinlicher. Gleicher Seed → immer derselbe Startplanet. Dort steht dann der Aussenposten.
   Läuft ohne three.js. */
import { rng, mixSeed } from '../core/rng.js';
import { systemBodies } from './galaxy.js';

/* Typen, auf denen man gern anfängt (Gewicht = wie oft) */
const NICE = { gemaessigt: 3, dschungel: 2, ozean: 1.6, pilz: 1.4 };
const NEIGHBOURS = 6;        // so viele der nächsten Nachbarsysteme kommen in Frage

/* Alle möglichen Startplaneten: [{ system, name, weight }] */
export function startCandidates(galaxy) {
  const h = galaxy.home;
  const near = galaxy.systems
    .filter((s) => !s.home)
    .map((s) => ({ s, d: Math.hypot(s.x - h.x, s.y - h.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, NEIGHBOURS)
    .map((e) => e.s);
  const out = [];
  for (const sys of [h, ...near]) {
    for (const b of systemBodies(galaxy.getSystem(sys.id))) {
      const w = NICE[b.type];
      if (!w || !b.landable || b.tempC < -15 || b.tempC > 42 || b.radiusKm < 600) continue;
      out.push({ system: sys.id, name: b.name, weight: w * (sys.home ? 1.5 : 1) });
    }
  }
  return out;
}

/* Startplanet aus dem Seed der Welt: { system, name } */
export function pickStartPlanet(galaxy) {
  const list = startCandidates(galaxy);
  if (!list.length) return { system: 0, name: 'Erde' };
  const r = rng(mixSeed(galaxy.seed, 1212));
  let x = r() * list.reduce((a, c) => a + c.weight, 0);
  const c = list.find((e) => (x -= e.weight) < 0) || list[0];
  return { system: c.system, name: c.name };
}
