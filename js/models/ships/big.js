/* Grosse Schiffe des Baukastens (Prompt 21): Frachter, Luxusjacht und Bergbauschiff. Eigene Entwürfe. */
import * as THREE from 'three';
import { body, SKIN, glow, deg } from './kit.js';

const RED = 0xff2a1c, GREEN = 0x2cff6a, WHITE = 0xffffff;

/* Frachter (rund 44 m): Bugkapsel mit Brücke, Rückgrat mit Containern in Rahmen, Maschinenhaus mit vier Triebwerken */
export function freighter(H) {
  const B = body([[-21.6, 0.4, 0.3, 0.3, -0.3, 2.4], [-20.8, 2, 1.3, 1.2, -0.2, 2.8], [-18.4, 3.2, 2.4, 2.1, 0, 3.2], [-15, 3.5, 2.8, 2.5, 0.1, 3.5], [-13.8, 3.3, 2.7, 2.4, 0.1, 3.6]]);
  H.hull(B, SKIN.hull, 40, 64, (z, a) => { const s = Math.sin(a); return s < -0.35 ? { hull: 0, c: SKIN.dark.c } : z > -17.4 && z < -16.2 ? { hull: 0, trim: 1 } : null; }); H.cap(B, -13.81, SKIN.tech);
  // Brücke auf dem Rücken der Kapsel, rundum Fenster
  const K = body([[-19.6, 0.3, 0.1, 0.4, 2.2, 2.6], [-18.8, 1.7, 0.85, 0.8, 2.25, 3], [-17.2, 2.1, 1.35, 0.9, 2.4, 3.2], [-15.4, 2, 1.3, 0.9, 2.5, 3.2], [-14.2, 1.2, 0.7, 0.8, 2.5, 3]]);
  H.hull(K, SKIN.hull, 30, 44);
  H.patch(K, -19.15, -17.6, deg(8), deg(172), SKIN.dark, 0.02, 8, 40);
  for (let i = 0; i < 7; i++) H.patch(K, -19.05, -17.75, deg(11 + i * 23), deg(31 + i * 23), { ...SKIN.glass, glow: 6, k: 0.0 }, 0.05, 8, 6);
  H.both((s) => {
    const A = (d) => (s > 0 ? deg(d) : Math.PI - deg(d)), P = (O, z0, z1, a, b, k, o, nz = 14, na = 6) => H.patch(O, z0, z1, Math.min(A(a), A(b)), Math.max(A(a), A(b)), k, o, nz, na);
    P(K, -17.3, -14.9, 14, 30, { ...SKIN.window, k: 1.2 }, 0.03);
    for (const [a, b] of [[-10, -3.5], [6, 12.5]]) P(B, -19.4, -14.6, a, b, { ...SKIN.window, k: 1.2 }, 0.03, 20, 3);
    if (!H.low) { P(B, -16, -14.5, -34, -14, SKIN.tech, 0.04); H.box(0.5, 1.7, 1, SKIN.steel, s * 3.35, -0.1, -15.1); }
    H.light(s * 1.2, -0.7, -21.0, 0xfff0d0, 'lamp', 0.24, 6); H.light(s * 3.62, 0.3, -15.2, s > 0 ? GREEN : RED, 'nav', 0.14, 6);
  });
  // Rückgrat und Rahmen
  H.box(1.5, 1.7, 28.5, SKIN.tech, 0, 0, 0, 0.2);
  for (const z of [-13.8, -6.9, 0, 6.9, 13.8]) {
    H.box(8.3, 0.34, 0.4, SKIN.steel, 0, 3.72, z); H.box(8.3, 0.34, 0.4, SKIN.steel, 0, -3.72, z);
    H.both((s) => { H.box(0.34, 7.6, 0.4, SKIN.steel, s * 4.12, 0, z); if (!H.low) H.tube([[s * 0.6, 0.6, z], [s * 4, 3.6, z]], 0.1, SKIN.steel, 6).tube([[s * 0.6, -0.6, z], [s * 4, -3.6, z]], 0.1, SKIN.steel, 6); });
    if (!H.low) H.both((s) => H.box(0.36, 0.7, 0.44, SKIN.hazard, s * 4.13, 0, z));
  }
  // Container (4 je Feld, zwei Plätze sind leer und zeigen das Rückgrat)
  for (let f = 0; f < 4; f++) for (const s of [-1, 1]) for (const v of [-1, 1]) {
    if ((f === 3 && s > 0 && v > 0) || (f === 1 && s < 0 && v < 0)) continue;
    const z = -10.35 + f * 6.9;
    H.box(3.72, 3.3, 6.35, SKIN.box, s * 2.0, v * 1.8, z, 0.07);
    if (!H.low) for (const e of [-1, 1]) H.box(3.8, 0.12, 0.16, SKIN.dark, s * 2.0, v * 1.8 + 1.62 * v, z + e * 2.2);
  }
  // Maschinenhaus
  const M = body([[13.6, 3.4, 2.8, 2.7, 0, 3.6], [14.6, 4.1, 3.3, 3.1, 0, 3.8], [18.6, 3.9, 3.1, 2.9, 0, 3.7], [21.2, 2.9, 2.4, 2.3, 0, 3.4]]);
  H.hull(M, SKIN.hull, 24, 56, (z) => (z > 15.4 && z < 16.4 ? { hull: 0, trim: 1 } : null)); H.cap(M, 13.61, SKIN.tech, -1); H.cap(M, 21.19, SKIN.tech);
  H.both((s) => {
    for (const v of [-1, 1]) H.engine(s * 4.3, v * 2.15, 14.2, 1.45, 8.2, { color: 0x9fc6ff, skin: SKIN.steel, ring: SKIN.hazard });
    // Kühlrippen seitlich
    for (const v of H.low ? [0] : [-0.5, 0.5]) H.wing([{ x: 3.6, y: v, z: 14.9, c: 4.2, h: 0.14 }, { x: 8.2, y: v * 1.5, z: 16, c: 3.4, h: 0.08 }], s, SKIN.tech, null, 8, 14);
    H.light(s * 8.25, 0, 17.6, s > 0 ? GREEN : RED, 'nav', 0.16, 6);
    if (!H.low) H.pill(0.62, 4.6, SKIN.metal, s * 1.5, 3.5, 17.2);
  });
  H.nozzle(0, 0, 21, 1.35, 0.9, 0x9fc6ff);
  if (!H.low) { H.tube([[0, 3.7, -15.6], [0, 6.2, -15.4]], 0.05, SKIN.metal, 6); H.turn([[0.03, 0.5], [0.5, 0.2], [0.95, -0.1], [0.99, -0.06], [0.52, 0.28], [0.03, 0.58]], SKIN.metal, 0.9, 4.4, -15.2, 20); H.tube([[0.9, 3.5, -14.9], [0.9, 4.4, -14.9]], 0.07, SKIN.steel, 6); }
  H.light(0, 6.25, -15.4, RED, 'strobe', 0.12, 7); H.light(0, -3.95, 0, RED, 'strobe', 0.12, 7); H.light(0, 3.95, 6.9, WHITE, 'strobe', 0.1, 7);
}

/* Luxusjacht (rund 28 m): tropfenförmiger Rumpf, gläsernes Oberdeck, goldene Linie, Ringheck */
export function yacht(H) {
  const B = body([[-14.2, 0.08, 0.06, 0.06, -0.6, 2], [-13.4, 0.6, 0.34, 0.32, -0.56, 2], [-10.5, 1.35, 0.85, 0.72, -0.38, 2.1], [-5, 2.45, 1.55, 1.2, -0.05, 2.25], [1, 2.95, 1.85, 1.35, 0.2, 2.35], [6.5, 2.35, 1.5, 1, 0.55, 2.3], [11, 1.2, 0.85, 0.5, 1.05, 2.1], [13.6, 0.36, 0.3, 0.2, 1.4, 2]]);
  H.hull(B, SKIN.gloss, 84, 64, (z, a) => { const s = Math.sin(a); return s < -0.42 ? { hull: 0, trim: 1 } : null; });
  // Goldlinie von Bug bis Heck und Fensterband darüber
  H.both((s) => {
    const A = (d) => (s > 0 ? deg(d) : Math.PI - deg(d)), P = (O, z0, z1, a, b, k, o, nz, na) => H.patch(O, z0, z1, (z) => Math.min(A(a(z)), A(b(z))), (z) => Math.max(A(a(z)), A(b(z))), k, o, nz, na);
    P(B, -13.2, 12.6, () => -20, () => -16.5, SKIN.gold, 0.02, 60, 2);
    const T = (z) => 13 * Math.sin(Math.PI * Math.min(1, Math.max(0, (z + 9.5) / 17))) ** 0.7;
    P(B, -9.4, 7.4, () => 2, (z) => 2.6 + T(z), SKIN.glass, 0.016, 50, 6); P(B, -7.6, 5.6, () => 4, (z) => 3 + T(z) * 0.72, { ...SKIN.window, k: 1.4 }, 0.03, 44, 4);
    if (!H.low) P(B, -3.2, -2.05, () => -14, () => 17, SKIN.trim, 0.022, 6, 14);
  });
  // Oberdeck aus Glas mit hellem Dach
  const D = body([[-6.6, 0.06, 0.04, 0.2, 1.25, 2], [-5.4, 0.95, 0.52, 0.5, 1.3, 2.2], [-2.6, 1.65, 1.2, 0.6, 1.5, 2.4], [1, 1.75, 1.3, 0.6, 1.65, 2.5], [4.5, 1.3, 0.85, 0.5, 1.75, 2.4], [7.6, 0.3, 0.2, 0.3, 1.8, 2.1]]);
  H.hull(D, SKIN.glass, 46, 44, (z, a) => (Math.abs(a - Math.PI / 2) < 0.62 && z > -3.4 ? { ...SKIN.gloss, c: 0xffffff } : null));
  if (!H.low) { for (const z of [-3.5, -1.2, 1.1, 3.4]) H.patch(D, z, z + 0.12, deg(4), deg(176), SKIN.gold, 0.016, 2, 34); H.patch(D, -5.9, -3.4, Math.PI / 2 - 0.03, Math.PI / 2 + 0.03, SKIN.gold, 0.018, 10, 2); }
  H.both((s) => {
    // geschwungene Flügel mit schlanken Gondeln
    H.wing([{ x: 1.7, y: -0.3, z: -0.6, c: 7, h: 0.34 }, { x: 3.4, y: -0.55, z: 1.6, c: 4.6, h: 0.2 }, { x: 5.4, y: -0.5, z: 4.2, c: 2.8, h: 0.12 }, { x: 7, y: 0.1, z: 6.8, c: 1.5, h: 0.07 }, { x: 7.7, y: 1, z: 8.6, c: 0.8, h: 0.04 }], s, SKIN.gloss, (u) => (u > 0.72 ? { ...SKIN.gold } : null), 34);
    H.engine(s * 4.5, -0.72, 2.6, 0.62, 6.6, { color: 0xbfe0ff, skin: SKIN.gloss, ring: SKIN.gold });
    // Flossen tragen den Ring
    H.wing([{ x: 0.5, y: 1.35, z: 7.4, c: 3.4, h: 0.16 }, { x: 1.7, y: 2.5, z: 9.4, c: 2, h: 0.1 }, { x: 2.5, y: 3.15, z: 10.5, c: 1.2, h: 0.07 }], s, SKIN.gloss);
    H.light(s * 7.74, 1.06, 9, s > 0 ? GREEN : RED, 'nav', 0.09); H.light(s * 0.32, -0.62, -13.6, 0xfff4dc, 'lamp', 0.1, 6);
    H.leg(s * 2, -0.9, 3.6, -3, 0.12, 0.4);
  });
  // Ringheck: flacher goldener Reif mit weissem Lichtband
  const ring = (r, t, sk) => H.geo(new THREE.TorusGeometry(r, t, H.n(14, 5), H.n(72, 20)).scale(1, 0.62, 1.9), sk, 0, 2.55, 11.1, 0.16);
  ring(2.75, 0.17, SKIN.gloss); if (!H.low) { ring(2.62, 0.09, SKIN.gold); ring(2.86, 0.05, glow('lamp', 0xffe2b0, 2.2)); }
  H.nozzle(0, 1.38, 13.2, 0.36, 0.55, 0xbfe0ff);
  H.light(0, 4.28, 11.4, WHITE, 'strobe', 0.07, 6); H.light(0, -1.18, 1, RED, 'strobe', 0.08, 5); H.leg(0, -0.9, -7.6, -3, 0.1, 0.34);
}

/* Bergbauschiff (rund 19 m): bulliger Rumpf, Kugelkanzel, zwei Greifarme, Bohrkopf, offener Erzbunker, viele Scheinwerfer */
export function miner(H) {
  const B = body([[-4.9, 1.6, 1.1, 1.1, 0, 3.4], [-4.2, 2.2, 1.6, 1.45, 0, 3.8], [3.8, 2.35, 1.7, 1.5, 0, 4], [6.4, 2.1, 1.5, 1.35, 0.1, 3.8], [7.4, 1.6, 1.1, 1, 0.15, 3.4]]);
  H.hull(B, SKIN.hull, 40, 56, (z, a) => (Math.sin(a) < -0.5 ? { hull: 0, c: SKIN.dark.c, r: 0.65 } : z > 4.6 && z < 5.5 ? { hull: 0, trim: 1 } : null)); H.cap(B, -4.89, SKIN.tech, -1); H.cap(B, 7.39, SKIN.tech);
  // Kanzel: Glaskugel in dickem Rahmen
  const K = body([[-7.6, 0.08, 0.08, 0.08, 0.62, 2], [-7.2, 0.72, 0.68, 0.62, 0.64, 2.1], [-6.3, 1.18, 1.16, 0.98, 0.7, 2.3], [-5.2, 1.36, 1.34, 1.05, 0.78, 2.5], [-3.4, 1.3, 1.3, 1, 0.85, 2.7]]);
  H.hull(K, SKIN.glass, 34, 40, (z) => (z > -5.3 ? { ...SKIN.hull, c: 0xffffff } : null));
  if (!H.low) { for (const a of [90, 45, 135, 0, 180, 225, 315]) H.patch(K, -7.5, -5.1, deg(a) - 0.05, deg(a) + 0.05, SKIN.dark, 0.03, 16, 2); H.patch(K, -5.45, -5.1, 0, Math.PI * 2, SKIN.dark, 0.035, 3, 44); H.patch(K, -6.7, -6.58, 0, Math.PI * 2, SKIN.dark, 0.03, 2, 44); }
  // Erzbunker auf dem Rücken: Wanne mit Warnkante, darin Brocken
  H.box(3.5, 0.9, 0.22, SKIN.trim, 0, 1.95, -2.4); H.box(3.5, 0.9, 0.22, SKIN.trim, 0, 1.95, 4.1); H.both((s) => { H.box(0.22, 0.9, 6.7, SKIN.trim, s * 1.72, 1.95, 0.85); H.box(0.34, 0.14, 6.9, SKIN.hazard, s * 1.72, 2.44, 0.85); });
  const n = H.low ? 9 : 34;
  for (let i = 0; i < n; i++) {
    const a = Math.sin(i * 12.9898) * 43758.5453, b = Math.sin(i * 78.233) * 12543.123, f1 = a - Math.floor(a), f2 = b - Math.floor(b), r = (H.low ? 0.75 : 0.36) + 0.3 * f2;
    const g = new THREE.IcosahedronGeometry(r, H.low ? 0 : 1), P = g.attributes.position;
    for (let k = 0; k < P.count; k++) { const x = P.getX(k), y = P.getY(k), z = P.getZ(k), d = 1 + 0.17 * Math.sin(x * 9 + i) * Math.cos(z * 8 + i * 2) + 0.1 * Math.sin(y * 15 + i); P.setXYZ(k, x * d, y * d * 0.85, z * d); }
    g.computeVertexNormals();
    H.geo(g, { ...SKIN.rubber, c: i % 5 === 0 ? 0x8a5a34 : i % 3 === 0 ? 0x5a4636 : 0x4a4038, r: 0.92, m: i % 5 === 0 ? 0.5 : 0 }, (f1 - 0.5) * 2.5, 2.05 + 0.32 * f2, -1.9 + (i + 0.5) / n * 5.6, f1 * 6, f2 * 6);
  }
  H.both((s) => {
    // Seitentanks und Triebwerke
    H.pill(0.72, 6.2, SKIN.hull, s * 2.85, -0.35, 0.4, 'z', 24); if (!H.low) for (const z of [-1.4, 0.4, 2.2]) H.turn([[0.74, 0], [0.78, 0.03], [0.78, 0.2], [0.74, 0.23]], SKIN.steel, s * 2.85, -0.35, z, 26);
    H.engine(s * 2.75, 1.05, 2.7, 0.86, 5, { color: 0xffa050, skin: SKIN.steel, ring: SKIN.hazard }); H.engine(s * 1.35, -0.75, 5.6, 0.62, 2.7, { color: 0xffa050, skin: SKIN.steel, ring: SKIN.hazard, open: false });
    // Greifarm: Schulter, Ober- und Unterarm mit Gelenken, drei Finger
    const S0 = [s * 2.15, -0.5, -4.1], E = [s * 3.1, -1.05, -6.3], W = [s * 2.2, -1.5, -8.6];
    H.ball(0.5, SKIN.steel, ...S0); H.tube([S0, E], 0.27, SKIN.trim, 12); H.ball(0.38, SKIN.steel, ...E); H.tube([E, W], 0.21, SKIN.trim, 12); H.ball(0.3, SKIN.steel, ...W);
    if (!H.low) { H.tube([[S0[0] + s * 0.1, S0[1] + 0.42, S0[2] - 0.2], [E[0], E[1] + 0.4, E[2] + 0.35]], 0.08, SKIN.metal, 8); H.tube([[E[0] - s * 0.1, E[1] - 0.36, E[2] - 0.2], [W[0], W[1] - 0.3, W[2] + 0.5]], 0.07, SKIN.metal, 8); }
    for (const a of [0.3, 2.4, 4.5]) { const c = Math.cos(a), d = Math.sin(a); H.tube([[W[0] + c * 0.18, W[1] + d * 0.18, W[2] - 0.1], [W[0] + c * 0.55, W[1] + d * 0.55, W[2] - 0.55], [W[0] + c * 0.32, W[1] + d * 0.32, W[2] - 1.15]], 0.085, SKIN.metal, 8); }
    H.light(s * 1.35, 1.75, -4.6, 0xfff2d8, 'lamp', 0.2, 6); H.light(s * 1.75, -0.9, -4.85, 0xfff2d8, 'lamp', 0.17, 6); H.light(s * 3.62, -0.2, 1.4, s > 0 ? GREEN : RED, 'nav', 0.1, 6);
    H.leg(s * 2.2, -1.2, 4.4, -2.6, 0.15, 0.46); H.leg(s * 2.0, -1.2, -3, -2.6, 0.15, 0.46);
  });
  // Bohrkopf unter dem Bug
  H.turn([[0.02, -2.7], [0.16, -2.45], [0.62, -1.2], [0.74, -0.9], [0.74, -0.2], [0.55, 0]], SKIN.metal, 0, -0.72, -5.1, 26);
  if (!H.low) for (let k = 0; k < 3; k++) { const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14, a = k * 2.094 + t * 5.2, r = 0.7 * (1 - t) + 0.1; pts.push([Math.cos(a) * r, -0.72 + Math.sin(a) * r, -5.95 - t * 1.6]); } H.tube(pts, 0.06, SKIN.dark, 6); }
  if (!H.low) { H.tube([[-0.9, 1.6, 5.6], [-0.9, 3.3, 5.8]], 0.05, SKIN.metal, 6); H.box(0.9, 0.1, 0.5, SKIN.steel, 0.9, 1.75, 5.9); }
  H.light(-0.9, 3.35, 5.8, RED, 'strobe', 0.1, 7); H.light(0, 2.35, -4.4, 0xffa020, 'strobe', 0.1, 7);
}
