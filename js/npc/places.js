/* Wo sind welche Leute, und was tun sie dort? (Prompt 19a, Leben 19b) Plätze im Rahmen des Modells (x, z in m, yaw: 0 = Blick
   nach +Z). place(x, z, yaw, innen) des Ortes rechnet sie in die Welt um. Wer an einem Platz steht, entscheidet der Seed.
   do: stehen (sonst), reden, sitzen, trinken, tanzen, telefonieren, lesen, winken, gehen …  (js/npc/life.js)
   mates: Leute mit demselben Wort reden miteinander; seat/prop: Höhe von Sitz und Fussstütze über dem Boden (m);
   path: Weg [[x, z, innen], …], hin und zurück (paths: mehrere zur Wahl); hold: 'glass', 'phone', 'bag' oder null (Gerät in der Hand); may: Chance, dass jemand da ist */
import { mixSeed, rng } from '../core/rng.js';

const W = Math.PI / 2,
  STOOL = { do: 'sitzen', seat: 0.758, prop: 0.17, in: true, mates: 'bar', job: 'zivil', x: 6.05, yaw: W },
  BENCH = { do: 'sitzen', seat: 0.525, in: true, job: 'zivil', z: -17.86, yaw: 0 };
/* Raumstation und Andock-Plattform: Halle mit Bar und Tanzfläche, Deck mit Landefeld (models/station.js) */
const STATION = [
  { x: -2.5, z: -7.0, yaw: 0.1, job: 'tuersteher' },
  { x: 2.6, z: -7.0, yaw: -0.12, job: 'wache' },
  // Bar: der Barkeeper unterhält sich mit den Gästen auf den Hockern
  { x: 7.85, z: -14.6, yaw: -W, job: 'barkeeper', in: true, mates: 'bar' },
  { ...STOOL, z: -16.7, hold: 'glass' },
  { ...STOOL, z: -12.85, hold: 'glass', may: 0.85 },
  { ...STOOL, z: -14.65, hold: 'phone', may: 0.5 },
  // Tanzfläche
  { x: -6.35, z: -15.2, yaw: 0.9, job: 'tanz', do: 'tanzen', in: true, fem: 1 },
  { x: -4.6, z: -13.6, yaw: 0.4, job: 'tanz', do: 'tanzen', in: true },
  { x: -6.2, z: -13.3, yaw: 1.4, job: 'zivil', do: 'tanzen', in: true, may: 0.7, hold: null },
  // Händlerin oder Händler mit Kundschaft
  { x: 6.6, z: -10.3, yaw: -W - 0.1, job: 'haendler', in: true, mates: 'markt' },
  { x: 5.25, z: -10.45, yaw: W, job: 'zivil', in: true, mates: 'markt', hold: 'bag', may: 0.85 },
  // Bänke und Anzeigetafel
  { ...BENCH, x: -3.35, mates: 'bank', hold: null, yaw: -0.12 },
  { ...BENCH, x: -4.45, mates: 'bank', hold: null, yaw: 0.12, may: 0.85 },
  { ...BENCH, x: 3.3, hold: 'phone', may: 0.75 },
  { x: -0.4, z: -18.6, yaw: Math.PI + 0.1, job: 'zivil', in: true, may: 0.7 },
  // Deck
  { x: 12.6, z: -5.2, yaw: 0.98, job: 'pilot', mates: 'crew' },
  { x: 13.75, z: -4.45, yaw: -2.16, job: 'kabine', mates: 'crew' },
  { x: 10.4, z: -7.05, yaw: 0.5, job: 'zivil', do: 'telefonieren', hold: 'phone', may: 0.85 },
  { x: -17.6, z: 2.1, yaw: -W + 0.2, job: 'arbeiter' },
  { x: 16.5, z: 2.6, yaw: -W, job: 'polizei', may: 0.6 },
  // Unterwegs: Streife vor der Halle, Arbeit zwischen Kisten und Halle, Reisende
  {
    do: 'gehen',
    job: 'polizei',
    path: [
      [-13.4, -3.6],
      [-8, -5.1],
      [0, -5.6],
      [8, -5.4],
    ],
  },
  {
    do: 'gehen',
    job: 'arbeiter',
    path: [
      [-15.2, 5.6],
      [-14.6, -1.5],
      [-12, -5.6],
      [-4, -6.1],
      [-0.7, -7.0],
      [-0.6, -9.2, 1],
      [-1.8, -11.4, 1],
    ],
    may: 0.85,
  },
  {
    do: 'gehen',
    job: 'zivil',
    path: [
      [1.6, -12.8, 1],
      [0.7, -9.2, 1],
      [0.7, -7.0],
      [4.2, -6.2],
      [9.4, -5.9],
      [15.4, -7.6],
    ],
    may: 0.85,
  },
];
/* Aussenposten: Terminal, Kisten, Weg zum Landefeld (world/outpost.js) */
const OUTPOST = [
  { x: -1.55, z: 8.0, yaw: -2.25, job: 'arbeiter' },
  { x: 5.4, z: 4.3, yaw: -W - 0.4, job: 'arbeiter' },
  { x: 1.5, z: 8.6, yaw: 1.05, job: 'pilot', mates: 'crew' },
  { x: 2.7, z: 9.3, yaw: -2.09, job: 'polizei', mates: 'crew' },
  {
    do: 'gehen',
    job: 'arbeiter',
    // je nachdem, wo das Landefeld liegt: vorn herum, links, rechts oder nur kurz vor der Tür
    paths: [
      [[-3.6, 9.4], [-1, 10.6], [3, 11.2], [6.4, 9.0], [6.3, 6.4]],
      [[-3.8, 8.8], [-6.9, 6.4], [-7.4, 0], [-6.6, -7.4]],
      [[6.3, 6.4], [7.6, 1], [7.8, -7.8]],
      [[-3.6, 9.4], [-1.4, 10.4], [0.4, 9.6]],
    ],
  },
];

/* free(x, z): Ist der Platz frei? Wer zwischen mehreren Wegen wählen kann (paths), nimmt den ersten freien oder bleibt weg */
function fill(list, place, seed, free = () => true) {
  const r = rng(mixSeed(seed, 1901)),
    out = [];
  list.forEach((s, i) => {
    const { x, z, yaw, in: inside, may = 1, paths, path = paths?.find((p) => steps(p).every(([a, b]) => free(a, b))), ...rest } = s,
      spot = { ...rest, seed: mixSeed(seed, 1900, i) };
    if (r() >= may || (paths && !path)) return;
    if (path) {
      spot.path = steps(path).map(([a, b, h]) => place(a, b, 0, !!h));
      Object.assign(spot, spot.path[0], { yaw: 0 });
    } else Object.assign(spot, place(x, z, yaw, !!inside));
    out.push(spot);
  });
  return out;
}
/* Weg in Schritte von höchstens 1,2 m teilen (damit er dem Boden folgt) */
export function steps(path) {
  const out = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.2);
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, k === n ? b[2] : a[2] && b[2]]);
  }
  return out;
}
export const stationSpots = (place, seed) => fill(STATION, place, seed);
export const outpostSpots = (place, seed, free) => fill(OUTPOST, place, seed, free);
