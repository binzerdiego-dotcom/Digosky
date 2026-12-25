/* Kleine Schiffe des Baukastens (Prompt 21): Jäger, Shuttle und Streife der Space Police. Eigene Entwürfe.
   Jede Funktion baut ihr Schiff in einen leeren Hull (kit.js); bei H.low nur die grossen Formen. */
import { body, SKIN, GLOW, glow, deg } from './kit.js';

const RED = 0xff2a1c, GREEN = 0x2cff6a, WHITE = 0xffffff;

/* Jäger: schlanker Rumpf, zwei Gondeln, gepfeilte Flügel mit hängenden Spitzen, schräge Leitwerke */
export function fighter(H) {
  const B = body([[-5.4, 0.03, 0.03, 0.03, -0.16, 2], [-4.9, 0.17, 0.13, 0.13, -0.14, 2.1], [-3.4, 0.42, 0.33, 0.35, -0.06, 2.3], [-1.3, 0.62, 0.5, 0.5, 0, 2.5], [1.2, 0.8, 0.6, 0.55, 0.05, 2.7], [3.4, 0.62, 0.48, 0.44, 0.1, 2.6], [4.5, 0.42, 0.3, 0.28, 0.12, 2.4]]);
  // Nase und ein Streifen auf dem Rücken in der zweiten Farbe
  H.hull(B, SKIN.hull, 52, 40, (z, a) => (z < -4.35 || (Math.abs(a - Math.PI / 2) < 0.34 && z > 0.4) ? { hull: 0, trim: 1 } : null)); H.cap(B, 4.49, SKIN.tech);
  const C = body([[-3.15, 0.02, 0.02, 0.05, 0.24, 2], [-2.7, 0.22, 0.2, 0.15, 0.24, 2], [-1.5, 0.38, 0.5, 0.2, 0.3, 2.1], [-0.2, 0.38, 0.54, 0.2, 0.36, 2.1], [1.2, 0.24, 0.3, 0.15, 0.48, 2], [2, 0.03, 0.03, 0.05, 0.56, 2]]);
  H.hull(C, SKIN.glass, 26, 24);
  if (!H.low) { for (const z of [-2.05, -0.55]) H.patch(C, z, z + 0.09, 0.05, Math.PI - 0.05, SKIN.dark, 0.012, 2, 20); H.patch(C, -2.9, 1.7, Math.PI / 2 - 0.05, Math.PI / 2 + 0.05, SKIN.dark, 0.014, 20, 2); }
  H.both((s) => {
    H.engine(s * 1.12, 0.02, -0.4, 0.5, 4.9, { color: 0xff9a4a, skin: SKIN.hull });
    // Verkleidung zwischen Rumpf und Gondel
    H.wing([{ x: 0.35, y: 0.1, z: -0.1, c: 4.1, h: 0.34 }, { x: 1.2, y: 0.05, z: 0.15, c: 3.7, h: 0.3 }], s, SKIN.hull);
    H.wing([{ x: 1.4, y: 0, z: 0.3, c: 3.5, h: 0.17 }, { x: 2.8, y: -0.1, z: 1.5, c: 2.35, h: 0.1 }, { x: 4.2, y: -0.28, z: 2.75, c: 1.25, h: 0.055 }, { x: 4.75, y: -0.62, z: 3.35, c: 0.75, h: 0.035 }], s, SKIN.hull, (u) => (u > 0.68 ? { hull: 0, trim: 1 } : null), 26);
    H.wing([{ x: 1.25, y: 0.36, z: 2.6, c: 1.75, h: 0.08 }, { x: 1.65, y: 1.25, z: 3.4, c: 1.15, h: 0.055 }, { x: 1.95, y: 1.95, z: 4.05, c: 0.65, h: 0.03 }], s, SKIN.hull, (u) => (u > 0.72 ? { hull: 0, trim: 1 } : null));
    H.wing([{ x: 0.36, y: 0.02, z: -3.05, c: 0.95, h: 0.05 }, { x: 1.45, y: 0.1, z: -2.35, c: 0.38, h: 0.02 }], s, SKIN.trim, null, 8, 16);
    if (!H.low) {
      H.turn([[0.055, 0], [0.075, 0.06], [0.075, 0.5], [0.12, 0.6], [0.13, 1.7], [0.06, 2.1]], SKIN.steel, s * 2.15, -0.22, -0.75, 14);     // Werfer unter dem Flügel
      H.turn([[0.03, 0.12], [0.05, 0]], SKIN.dark, s * 2.15, -0.22, -0.75, 10);
      H.patch(B, 1.6, 2.7, s > 0 ? deg(35) : deg(118), s > 0 ? deg(62) : deg(145), SKIN.tech, 0.015, 8, 6);
    }
    H.light(s * 4.78, -0.66, 3.7, s > 0 ? GREEN : RED, 'nav', 0.07); H.light(s * 1.97, 1.98, 4.4, WHITE, 'strobe', 0.05, 6);
    H.leg(s * 1.15, -0.25, 2, -1.55, 0.07, 0.24);
  });
  H.leg(0, -0.3, -2.2, -1.55, 0.06, 0.2); H.light(0, -0.52, 0.6, RED, 'strobe', 0.06, 5);
}

/* Shuttle: rundlicher Rumpf mit Panorama-Bug, Kabinenfenstern, hoch sitzenden Stummelflügeln mit grossen Gondeln, V-Leitwerk */
export function shuttle(H) {
  const B = body([[-6.6, 0.1, 0.08, 0.1, -0.42, 2.2], [-6.1, 0.82, 0.52, 0.5, -0.36, 2.4], [-4.8, 1.38, 1.12, 0.85, -0.12, 2.7], [-2.8, 1.62, 1.5, 1.08, 0.05, 3], [2.4, 1.66, 1.52, 1.08, 0.08, 3], [4.8, 1.36, 1.2, 0.72, 0.3, 2.8], [6.3, 0.86, 0.72, 0.4, 0.58, 2.6]]);
  // Bauch dunkler (Hitzeschutz), Streifen unter den Fenstern
  H.hull(B, SKIN.hull, 60, 64, (z, a) => { const d = a > Math.PI ? a - 2 * Math.PI : a, up = Math.min(d, Math.PI - d); return up < -0.62 ? { c: SKIN.dark.c, hull: 0, m: 0.3, r: 0.7 } : up > -0.16 && up < 0.04 && z > -5.2 ? { hull: 0, trim: 1 } : null; });
  H.cap(B, 6.29, SKIN.tech);
  // Bugfenster: fünf Scheiben mit dunklem Rahmen
  H.patch(B, -5.75, -3.95, (z) => deg(26) + (z + 5.75) * 0.03, (z) => deg(154) - (z + 5.75) * 0.03, SKIN.dark, 0.012, 14, 34);
  for (const [a, b] of [[30, 52], [54.5, 78], [80.5, 99.5], [102, 125.5], [128, 150]]) H.patch(B, -5.62, -4.08, deg(a), deg(b), SKIN.glass, 0.035, 10, 8);
  H.both((s) => {
    const A = (d) => (s > 0 ? deg(d) : Math.PI - deg(d)), P = (z0, z1, a, b, k, o, nz, na) => H.patch(B, z0, z1, Math.min(A(a), A(b)), Math.max(A(a), A(b)), k, o, nz, na);
    P(-1.9, 3.3, 11, 27, SKIN.dark, 0.012, 22, 6); P(-1.8, 3.2, 12.5, 25.5, { ...SKIN.window, k: 1.3 }, 0.03, 22, 4);
    if (!H.low) { P(-3.62, -2.3, -30, 40, SKIN.trim, 0.02, 8, 16); P(-3.5, -2.42, -27, 38, SKIN.hull, 0.035, 8, 16); P(-3.25, -2.67, 13, 27, SKIN.glass, 0.05, 6, 5); P(-2.62, -2.52, -4, 3, SKIN.metal, 0.07, 3, 3); }
    H.wing([{ x: 1.1, y: 1.05, z: -0.9, c: 3.9, h: 0.34 }, { x: 2.4, y: 1.18, z: -0.35, c: 3.1, h: 0.26 }, { x: 3.7, y: 1.12, z: 0.1, c: 2.6, h: 0.24 }], s, SKIN.hull);
    H.engine(s * 4.05, 1.0, -1.35, 0.78, 5, { color: 0xffa050 });
    H.wing([{ x: 4.6, y: 1.05, z: 0.6, c: 2, h: 0.09 }, { x: 5.55, y: 1.35, z: 1.5, c: 0.95, h: 0.04 }], s, SKIN.trim, null, 8);
    H.wing([{ x: 0.55, y: 1.1, z: 3.7, c: 2.2, h: 0.14 }, { x: 1.35, y: 2.2, z: 4.75, c: 1.5, h: 0.1 }, { x: 1.95, y: 3, z: 5.6, c: 0.95, h: 0.05 }], s, SKIN.hull, (u) => (u > 0.55 ? { hull: 0, trim: 1 } : null));
    H.light(s * 5.58, 1.36, 2.1, s > 0 ? GREEN : RED, 'nav', 0.09); H.light(s * 1.98, 3.04, 6.1, WHITE, 'strobe', 0.06, 6);
    H.light(s * 0.55, -0.72, -5.55, 0xfff2d8, 'lamp', 0.13, 5);
    H.leg(s * 1.15, -0.7, 2.6, -2.2, 0.11, 0.34);
  });
  H.nozzle(0, 0.62, 6.1, 0.52, 0.5, 0xffa050);
  if (!H.low) { H.turn([[0.02, 0], [0.36, 0.1], [0.42, 0.7], [0.02, 1.1]], SKIN.dark, 0, 1.62, -1.6, 18, 0.4); H.tube([[0, 1.55, 1], [0, 2.05, 1.25]], 0.025, SKIN.metal, 6); }
  H.leg(0, -0.7, -3.6, -2.2, 0.1, 0.3); H.light(0, -1.02, 0.4, RED, 'strobe', 0.08, 5);
}

/* Streife der Space Police: flacher Keil, breite Kabine, Blaulicht-Balken, Karoband, Suchscheinwerfer */
export function police(H) {
  const B = body([[-5.8, 0.25, 0.05, 0.06, -0.24, 2.4], [-5.2, 0.78, 0.2, 0.2, -0.2, 2.7], [-3.4, 1.18, 0.48, 0.4, -0.08, 2.9], [-0.6, 1.42, 0.72, 0.55, 0.02, 3.1], [2.4, 1.5, 0.78, 0.55, 0.08, 3.2], [4.4, 1.22, 0.58, 0.42, 0.14, 3], [5, 1, 0.44, 0.32, 0.16, 2.8]]);
  H.hull(B, SKIN.hull, 54, 56, (z, a) => (a > Math.PI ? { hull: 0, trim: 1 } : z < -4.2 && Math.abs(a - Math.PI / 2) < 0.9 ? { hull: 0, trim: 1 } : null)); H.cap(B, 4.99, SKIN.tech);
  const C = body([[-3.6, 0.1, 0.03, 0.1, 0.28, 2.2], [-3, 0.62, 0.24, 0.2, 0.28, 2.4], [-1.5, 0.92, 0.68, 0.25, 0.36, 2.6], [0.4, 0.92, 0.72, 0.25, 0.42, 2.7], [2, 0.7, 0.42, 0.2, 0.52, 2.6], [3.1, 0.2, 0.08, 0.1, 0.62, 2.2]]);
  H.hull(C, SKIN.glass, 30, 28, (z) => (z > 0.55 ? { ...SKIN.hull, c: 0xffffff } : null));
  if (!H.low) { H.patch(C, -2.05, -1.95, 0.04, Math.PI - 0.04, SKIN.dark, 0.014, 2, 24); H.patch(C, -0.62, -0.5, 0.04, Math.PI - 0.04, SKIN.dark, 0.014, 2, 24); H.patch(C, -3.3, 0.6, Math.PI / 2 - 0.05, Math.PI / 2 + 0.05, SKIN.dark, 0.016, 16, 2); }
  // Lichtbalken quer über der Kabine
  H.both((s) => H.pill(0.1, 0.72, glow('police', 0x9098a4, 6), s * 0.42, 1.22, 0.92, 'x'));
  H.box(1.66, 0.09, 0.34, SKIN.dark, 0, 1.13, 0.92); H.both((s) => H.box(0.1, 0.16, 0.24, SKIN.dark, s * 0.6, 1.05, 0.95));
  H.lights.push({ x: 0.4, y: 1.22, z: 0.9, color: 0x2850ff, kind: GLOW.police, size: 0.3 }, { x: -0.4, y: 1.22, z: 0.9, color: 0xff2a20, kind: GLOW.police, size: 0.3 });
  H.both((s) => {
    const A = (d) => (s > 0 ? deg(d) : Math.PI - deg(d));
    H.patch(B, -4.4, 4.2, Math.min(A(4), A(17)), Math.max(A(4), A(17)), SKIN.check, 0.014, 40, 4);
    H.engine(s * 2.05, -0.02, 0.5, 0.56, 4.2, { color: 0x9ac4ff, skin: SKIN.hull, ring: { ...SKIN.trim } });
    H.wing([{ x: 1.2, y: 0.05, z: 0.6, c: 3.4, h: 0.24 }, { x: 2, y: 0, z: 0.9, c: 2.8, h: 0.2 }], s, SKIN.hull);
    H.wing([{ x: 2.35, y: -0.05, z: 1, c: 2.7, h: 0.12 }, { x: 3.3, y: -0.32, z: 2.2, c: 1.7, h: 0.08 }, { x: 4, y: -0.75, z: 3.2, c: 0.9, h: 0.04 }], s, SKIN.trim);
    H.wing([{ x: 2, y: 0.42, z: 2.7, c: 1.7, h: 0.08 }, { x: 2.3, y: 1.55, z: 3.9, c: 0.75, h: 0.035 }], s, SKIN.hull, (u) => (u > 0.6 ? { hull: 0, trim: 1 } : null));
    H.light(s * 4.03, -0.8, 3.6, s > 0 ? GREEN : RED, 'nav', 0.07); H.light(s * 0.85, -0.3, -4.95, 0xeaf4ff, 'lamp', 0.12, 7);
    H.leg(s * 1.5, -0.3, 2.3, -1.6, 0.08, 0.26);
  });
  H.leg(0, -0.3, -2.7, -1.6, 0.07, 0.22);
}
