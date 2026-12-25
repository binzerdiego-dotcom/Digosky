/* Alle Schiffstypen des Verkehrs (Prompt 21) mit Massen, Lackierungen und Bauplänen.
   shipGeometry(typ, 'hoch' | 'fern') liefert das fertige Netz samt Lichtern und Düsen (einmal gebaut, dann geteilt). */
import { Hull } from './kit.js';
import { fighter, shuttle, police } from './small.js';
import { freighter, yacht, miner } from './big.js';
import { glider, hauler } from './glider.js';

/* len = Länge, r = Hüllkugel (m), foot = Höhe der Füsse unter der Schiffsmitte, panel = Grösse der Bleche,
   cap = [halbe Länge, Radius] der Kapsel für Zusammenstösse, boxes = feste Kästen für Leute am Boden [x, z, halbe Breite, halbe Länge, y0, y1],
   paints = [Rumpf, Zweitfarbe], fire = Farbe der Triebwerke, plume = Länge des Abgasstrahls bei vollem Schub (m) */
export const SHIPS = {
  jaeger: {
    name: 'Jäger', build: fighter, len: 10, r: 7, foot: 1.55, panel: 0.9, fire: 0xff9a4a, plume: 7,
    cap: [3.4, 1.9], boxes: [[0, -0.6, 0.75, 4.6, -0.6, 0.8], [0, 2, 1.7, 2.5, -0.6, 0.7], [0, 2.8, 4.4, 1.1, -0.45, 0.1]],
    paints: [[0x7d858b, 0x9c2f1c], [0x3b4a5c, 0xe0a030], [0x5d6b52, 0xd8d2c0], [0xb9b2a2, 0x2a5a8a], [0x2d3138, 0xb02a30]],
  },
  shuttle: {
    name: 'Shuttle', build: shuttle, len: 13.5, r: 8.5, foot: 2.2, panel: 1.2, win: 0.62, fire: 0xffa050, plume: 7,
    cap: [4.6, 2.3], boxes: [[0, -0.2, 1.66, 6.3, -1.1, 1.6], [0, 0.9, 4.8, 2, 0.5, 1.8]],
    paints: [[0xd6d4cd, 0x24607f], [0xd8dcdf, 0xd0622a], [0x4f6f7c, 0xe8d8a8], [0xc8a86a, 0x5a2f2a], [0xe8e6e0, 0x3f8a58]],
  },
  polizei: {
    name: 'Space Police', build: police, len: 11, r: 6.6, foot: 1.6, panel: 1, fire: 0x8ab8ff, plume: 8,
    cap: [3.6, 2.1], boxes: [[0, -0.4, 1.5, 5.1, -0.6, 1.2], [0, 2.6, 2.6, 2.1, -0.6, 0.6]],
    paints: [[0xdfe3e6, 0x122a5c]],
  },
  frachter: {
    name: 'Frachter', build: freighter, len: 45, r: 25, foot: 4.2, panel: 2.4, win: 1.1, fire: 0x8fbcff, plume: 20,
    cap: [17, 5.6],
    paints: [[0x9a5a34, 0xe0d8c4], [0x4c5a66, 0xd8a030], [0xb8b4aa, 0xa83a28], [0x3f5a4a, 0xd8d0b8]],
  },
  jacht: {
    name: 'Luxusjacht', build: yacht, len: 28.5, r: 15.5, foot: 3, panel: 3, win: 0.9, fire: 0xbfe0ff, plume: 11,
    cap: [9.5, 4],
    paints: [[0xf4f2ee, 0x12233c], [0x1a2230, 0x8a6a3a], [0xe9dccb, 0x4a1f26], [0x6f1f2c, 0x1a1416]],
  },
  bergbau: {
    name: 'Bergbauschiff', build: miner, len: 18, r: 11, foot: 2.6, panel: 1.5, fire: 0xffa050, plume: 9,
    cap: [5, 3.4], boxes: [[0, 0.6, 3.5, 6.8, -1.5, 2.4], [0, -7, 3.2, 2.3, -1.9, 1.6]],
    paints: [[0xd9971f, 0x3a3f46], [0xc4622a, 0x4a4a48], [0x7f8a8e, 0xd89a20], [0x9a8f7a, 0xb0482a]],
  },
  gleiter: {
    name: 'Gleiter', build: glider, len: 5.3, r: 3, foot: 0.36, panel: 0.8, fire: 0x9fdcff, plume: 1.6, low: true,
    cap: [1.7, 1.2],
    paints: [[0x8f1f19, 0x1a1c20], [0x1d4f86, 0xd8dce0], [0xe6e4de, 0xe07a22], [0x24282e, 0x3fb8c8], [0xe0a21c, 0x22262a], [0x3d7a5a, 0xe4dcc8]],
  },
  lastgleiter: {
    name: 'Lastengleiter', build: hauler, len: 7.6, r: 4.3, foot: 0.5, panel: 0.9, fire: 0x9fdcff, plume: 1.8, low: true,
    cap: [2.4, 1.7],
    paints: [[0xe0881c, 0x34393f], [0xd8d6cf, 0x2f6a8c], [0xb7382a, 0x3a3d42]],
  },
};
export const SHIP_IDS = Object.keys(SHIPS);

const built = new Map();
export function shipGeometry(type, level = 'hoch') {
  const key = type + level;
  let g = built.get(key);
  if (!g) {
    const H = new Hull(level === 'hoch' ? 1 : 0.34);
    SHIPS[type].build(H);
    built.set(key, g = { geo: H.build(), lights: H.lights, engines: H.engines, triangles: H.idx.length / 3 });
  }
  return g;
}
