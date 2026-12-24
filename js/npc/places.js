/* Wo stehen welche Leute? (Prompt 19a) Plätze im Rahmen des Modells (x, z in m, yaw: 0 = Blick nach +Z), dazu Beruf und
   Haltung. place(x, z, yaw, innen) des Ortes rechnet sie in die Welt um. Wer an einem Platz steht, entscheidet der Seed. */
import { mixSeed, rng } from '../core/rng.js';

const W = Math.PI / 2;
/* Raumstation und Andock-Plattform: Halle mit Bar und Tanzfläche, Deck mit Landefeld (models/station.js) */
const STATION = [
  { x: -2.5, z: -7.0, yaw: 0.1, job: 'tuersteher' },
  { x: 2.6, z: -7.0, yaw: -0.12, job: 'wache' },
  { x: 7.85, z: -14.6, yaw: -W, job: 'barkeeper', in: true },
  { x: 6.05, z: -15.5, yaw: W - 0.25, job: 'zivil', in: true },
  { x: 6.0, z: -13.7, yaw: W + 0.35, job: 'zivil', in: true },
  { x: -6.3, z: -14.9, yaw: 0.9, job: 'tanz', clip: 'dance', in: true, fem: 1 },
  { x: -4.7, z: -13.7, yaw: 0.4, job: 'tanz', clip: 'dance', in: true },
  { x: 6.6, z: -10.3, yaw: -W - 0.3, job: 'haendler', in: true },
  { x: -0.9, z: -18.6, yaw: Math.PI + 0.2, job: 'zivil', in: true, may: 0.8 },
  { x: 0.7, z: -18.5, yaw: Math.PI - 0.5, job: 'zivil', in: true, may: 0.6 },
  { x: 12.6, z: -5.2, yaw: 0.9, job: 'pilot' },
  { x: 13.7, z: -4.5, yaw: -2.2, job: 'kabine' },
  { x: -12.9, z: -3.4, yaw: 0.7, job: 'polizei' },
  { x: -17.6, z: 2.1, yaw: -W + 0.2, job: 'arbeiter' },
  { x: -14.4, z: 6.5, yaw: W, job: 'arbeiter', may: 0.75 },
  { x: 16.5, z: 2.6, yaw: -W, job: 'polizei', may: 0.6 },
];
/* Aussenposten: Terminal, Kisten, Weg zum Landefeld (world/outpost.js) */
const OUTPOST = [
  { x: -1.55, z: 8.0, yaw: -2.25, job: 'arbeiter' },
  { x: 5.4, z: 4.3, yaw: -W - 0.4, job: 'arbeiter' },
  { x: 1.5, z: 8.6, yaw: 0.5, job: 'pilot' },
  { x: 2.7, z: 9.3, yaw: -2.3, job: 'polizei' },
];

function fill(list, place, seed) {
  const r = rng(mixSeed(seed, 1901)), out = [];
  list.forEach((s, i) => {
    const there = r() < (s.may ?? 1); if (!there) return;
    out.push({ ...place(s.x, s.z, s.yaw, !!s.in), job: s.job, seed: mixSeed(seed, 1900, i), ...(s.clip ? { clip: s.clip } : {}), ...(s.fem != null ? { fem: s.fem } : {}) });
  });
  return out;
}
export const stationSpots = (place, seed) => fill(STATION, place, seed);
export const outpostSpots = (place, seed) => fill(OUTPOST, place, seed);
