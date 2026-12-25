/* Gleiter des Baukastens (Prompt 21): Wagen für Städte und Aussenposten, Lastengleiter zum Beladen. Sie schweben auf
   Feldern unter dem Boden und fliegen nur tief. Eigene Entwürfe. */
import { body, SKIN, glow, deg } from './kit.js';

const RED = 0xff2a1c, HOVER = 0x59d8ff;

/* Gleiter (5,2 m): niedriger Wagen mit durchgehender Glaskuppel */
export function glider(H) {
  const B = body([[-2.72, 0.42, 0.06, 0.08, -0.08, 2.6], [-2.35, 0.84, 0.2, 0.18, -0.04, 2.9], [-1.1, 1.04, 0.34, 0.26, 0, 3.2], [1.1, 1.08, 0.4, 0.27, 0.02, 3.2], [2.2, 0.98, 0.36, 0.22, 0.08, 3], [2.66, 0.76, 0.24, 0.14, 0.14, 2.7]]);
  H.hull(B, SKIN.gloss, 40, 48, (z, a) => (Math.sin(a) < -0.2 ? { hull: 0, c: SKIN.dark.c, r: 0.5 } : null)); H.cap(B, 2.65, SKIN.dark);
  const C = body([[-1.75, 0.08, 0.03, 0.1, 0.24, 2.2], [-1.2, 0.58, 0.3, 0.2, 0.25, 2.4], [-0.1, 0.8, 0.58, 0.2, 0.28, 2.7], [0.9, 0.76, 0.56, 0.2, 0.32, 2.7], [1.8, 0.5, 0.3, 0.2, 0.36, 2.4], [2.35, 0.1, 0.04, 0.1, 0.4, 2.2]]);
  H.hull(C, SKIN.glass, 28, 30);
  if (!H.low) { H.patch(C, -1.6, 2.2, Math.PI / 2 - 0.17, Math.PI / 2 + 0.17, SKIN.gloss, 0.012, 20, 4); H.patch(C, 0.36, 0.46, 0.04, Math.PI - 0.04, SKIN.dark, 0.014, 2, 24); }
  H.both((s) => {
    const A = (d) => (s > 0 ? deg(d) : Math.PI - deg(d)), P = (z0, z1, a, b, k, o, nz = 8, na = 4) => H.patch(B, z0, z1, Math.min(A(a), A(b)), Math.max(A(a), A(b)), k, o, nz, na);
    P(-2.62, -2.3, 14, 46, glow('lamp', 0xfff4e0, 5), 0.012); P(-1.9, 2.1, -6, 2, SKIN.trim, 0.012, 20, 2); P(2.36, 2.6, 12, 60, glow('nav', RED, 3), 0.012);
    H.box(0.5, 0.12, 1.1, SKIN.tech, s * 0.55, -0.27, -1.35); H.box(0.5, 0.12, 1.1, SKIN.tech, s * 0.55, -0.27, 1.45);
    H.box(0.36, 0.05, 0.94, glow('hover', HOVER, 4), s * 0.55, -0.34, -1.35, 0.02); H.box(0.36, 0.05, 0.94, glow('hover', HOVER, 4), s * 0.55, -0.34, 1.45, 0.02);
    H.wing([{ x: 0.85, y: 0.3, z: 1.5, c: 1, h: 0.05 }, { x: 1.12, y: 0.62, z: 1.98, c: 0.62, h: 0.03 }], s, SKIN.trim, null, 6, 14);
    H.lights.push({ x: s * 0.75, y: 0.05, z: -2.6, color: 0xfff4e0, kind: 6, size: 0.14 }, { x: s * 0.75, y: 0.2, z: 2.6, color: RED, kind: 3, size: 0.1 });
  });
  H.nozzle(0, 0.16, 2.5, 0.2, 0.22, 0x9fdcff);
}

/* Lastengleiter (7,5 m): Kabine vorn, offene Ladefläche mit zwei Kisten, vier Schwebegondeln */
export function hauler(H) {
  const B = body([[-3.8, 0.7, 0.2, 0.2, 0, 2.8], [-3.4, 1.12, 0.55, 0.34, 0.05, 3.2], [-2.2, 1.28, 0.92, 0.42, 0.08, 3.4], [-1.3, 1.24, 0.95, 0.42, 0.08, 3.6], [-1.05, 1.1, 0.8, 0.4, 0.06, 3.6]]);
  H.hull(B, SKIN.hull, 24, 44, (z, a) => (Math.sin(a) < -0.15 ? { hull: 0, trim: 1 } : null)); H.cap(B, -1.06, SKIN.dark);
  H.patch(B, -3.45, -2.35, deg(24), deg(156), SKIN.dark, 0.012, 8, 26); H.patch(B, -3.38, -2.42, deg(28), deg(152), SKIN.glass, 0.03, 8, 24);
  H.box(2.3, 0.3, 5, SKIN.tech, 0, -0.18, 1.3, 0.08); H.both((s) => H.box(0.14, 0.3, 4.9, SKIN.hazard, s * 1.14, 0.02, 1.3, 0.04));
  H.box(1.95, 1.3, 2, SKIN.box, 0, 0.68, 0.15, 0.06); H.box(1.95, 1.1, 2, SKIN.box, 0, 0.58, 2.4, 0.06);
  H.both((s) => {
    for (const z of [-2.1, 2.7]) { H.pill(0.32, 1.7, SKIN.steel, s * 1.5, -0.16, z, 'z', 18); H.box(0.34, 0.06, 1.1, glow('hover', HOVER, 4), s * 1.5, -0.47, z, 0.02); }
    H.engine(s * 0.72, 0.02, 3.1, 0.24, 1, { color: 0x9fdcff, skin: SKIN.steel, open: false });
    H.lights.push({ x: s * 0.8, y: 0.05, z: -3.7, color: 0xfff4e0, kind: 6, size: 0.16 }); H.box(0.34, 0.12, 0.06, glow('lamp', 0xfff4e0, 5), s * 0.66, 0.02, -3.74, 0.02);
    H.light(s * 1.18, 0.1, 3.78, RED, 'nav', 0.06, 4);
  });
  H.light(0, 1.14, -1.7, 0xffa020, 'strobe', 0.09, 7);
}
