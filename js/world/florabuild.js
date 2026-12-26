/* Platzierung der Bodenpflanzen (Prompt 07a) für eine 8-m-Zelle des Kugel-Rasters (js/world/sphere.js):
   Gras, Schilf, Blumen (Körbchen und Ähren), Farne, Bodendecker und Moospolster – je nach Biom am Ort.
   Läuft ohne three.js, damit es im Web Worker (js/world/floraworker.js) rechnen kann; im Hauptprogramm nur
   als Notlösung für die allerersten Zellen.
   Ergebnis je Art: fertige 4×4-Matrizen (relativ zur Zellmitte O, senkrecht zur Planetenmitte) und Farben.
   Alles kommt aus dem Seed: dieselbe Zelle sieht beim Zurückkommen genauso aus. */
import { rng, mixSeed } from '../core/rng.js';
import { cellDir, tangentBasis } from './sphere.js';
import { biomeTint, meadowTint } from './planetshape.js';

export const FLORA_KINDS = ['grass', 'reed', 'daisy', 'spike', 'fern', 'cover', 'moss'];
export const [K_GRASS, K_REED, K_DAISY, K_SPIKE, K_FERN, K_COVER, K_MOSS] = [0, 1, 2, 3, 4, 5, 6];

/* Werte je Biom (Küste, Wiese, Wald, Hochland, Steppe, Tundra, Sumpf) */
const GRASS_AMOUNT = [0.62, 1, 0.32, 0.85, 0.82, 0.6, 0.95];
const GRASS_HEIGHT = [1.3, 1.0, 0.85, 0.55, 1.3, 0.45, 1.35];
const FLOWER_AMOUNT = [0.5, 1, 0.22, 1.5, 0.45, 0.4, 0.55];
/* Grundfarbe der Halme (linear). Der Boden darunter hat als Bewuchs etwa [0.062, 0.1, 0.022]: Die Halme sind nur
   wenig heller und etwas gelblicher – früher waren sie doppelt so hell und wirkten grell. */
const GRASS_COLOR = [0.084, 0.136, 0.027];

/* Blumen der Erde: Farbe und Form (0 Körbchen, 1 Ähre) */
const C = {
  white: [0.92, 0.9, 0.82], yellow: [0.95, 0.74, 0.08], violet: [0.46, 0.3, 0.8], blue: [0.28, 0.42, 0.9],
  pink: [0.92, 0.46, 0.62], heather: [0.6, 0.28, 0.6], orange: [0.96, 0.46, 0.08], red: [0.86, 0.1, 0.05], cream: [0.95, 0.88, 0.6],
};
const EARTH_FLOWERS = [
  [[C.pink, 0], [C.white, 0], [C.cream, 0]],                                          // Küste (Grasnelken)
  [[C.white, 0], [C.yellow, 0], [C.violet, 1], [C.blue, 0], [C.pink, 0], [C.red, 0]],    // Wiese
  [[C.white, 0], [C.blue, 1]],                                                        // Wald (Buschwindröschen, Hasenglöckchen)
  [[C.heather, 1], [C.heather, 1], [C.blue, 0], [C.white, 0]],                        // Hochland (Heide, Enzian)
  [[C.yellow, 0], [C.orange, 0], [C.violet, 1]],                                      // Steppe
  [[C.white, 0], [C.cream, 0]],                                                       // Tundra
  [[C.yellow, 1], [C.white, 0], [C.pink, 1]],                                         // Sumpf (Iris, Blutweiderich)
];

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* opt: { cell (m), density (Halme je m²), flora, grassTint, bloom, outpost: {x,y,z,r, pad: {x,y,z,r}} | null,
        holes: [{ x, y, z, c, s, hw, hd }] Freiflächen unter Gebäuden } */
export function buildFloraCell(shape, face, i, j, N, opt) {
  const R = shape.radius, P = shape.profile, CELL = opt.cell, earth = P.earth;
  const flora = opt.flora, gt = opt.grassTint, density = opt.density;
  // 5 × 5 Bodenpunkte über die Zelle: Lage, Gras-Anteil, Boden-Anteil (Gras + Erde), Biome
  const n = 5, NN = n * n, G = new Float64Array(NN * 3), H = new Float64Array(NN);
  const WG = new Float32Array(NN), WS = new Float32Array(NN), BI = new Float32Array(NN * 7);
  const D = [0, 0, 0], W = [0, 0, 0, 0, 0];
  for (let k = 0; k < NN; k++) {
    cellDir(face, i, j, N, (k % n) / (n - 1), ((k / n) | 0) / (n - 1), D);
    H[k] = shape.height(D[0], D[1], D[2]);
    const rr = R + Math.max(0, H[k]);
    G[k * 3] = D[0] * rr; G[k * 3 + 1] = D[1] * rr - R; G[k * 3 + 2] = D[2] * rr;
  }
  cellDir(face, i, j, N, 0.5, 0.5, D);
  const up = [D[0], D[1], D[2]], e1 = [0, 0, 0], e2 = [0, 0, 0];
  tangentBasis(up[0], up[1], up[2], e1, e2);
  const O = [G[36], G[37], G[38]];
  const g = (k) => Math.max(0, H[k]);
  const rise = Math.max(Math.abs(g(n - 1) - g(0)), Math.abs(g(n * (n - 1)) - g(0))) / CELL, sl = 1 - 1 / Math.hypot(1, rise);
  for (let k = 0; k < NN; k++) {
    cellDir(face, i, j, N, (k % n) / (n - 1), ((k / n) | 0) / (n - 1), D);
    shape.weights(D[0], D[1], D[2], sl, H[k], W);
    const dry = H[k] >= 0.4;                     // nichts im Wasser
    WG[k] = dry ? W[0] : 0;
    WS[k] = dry ? W[0] + W[1] : 0;
    for (let b = 0; b < 7; b++) BI[k * 7 + b] = shape.bio[b];
  }
  // bilinear: Lage (relativ zur Zellmitte) in L, Biome in B; Rückgabe Gras-Anteil, Boden-Anteil in soil[0]
  const L = [0, 0, 0], B = [0, 0, 0, 0, 0, 0, 0], soil = [0];
  const at = (u, v) => {
    const gi = Math.min(n - 1.001, u * (n - 1)), gj = Math.min(n - 1.001, v * (n - 1)), ii = gi | 0, jj = gj | 0, a = gi - ii, b = gj - jj;
    const k00 = jj * n + ii, k10 = k00 + 1, k01 = k00 + n, k11 = k01 + 1;
    const w00 = (1 - a) * (1 - b), w10 = a * (1 - b), w01 = (1 - a) * b, w11 = a * b;
    for (let q = 0; q < 3; q++) L[q] = G[k00 * 3 + q] * w00 + G[k10 * 3 + q] * w10 + G[k01 * 3 + q] * w01 + G[k11 * 3 + q] * w11 - O[q];
    for (let q = 0; q < 7; q++) B[q] = BI[k00 * 7 + q] * w00 + BI[k10 * 7 + q] * w10 + BI[k01 * 7 + q] * w01 + BI[k11 * 7 + q] * w11;
    soil[0] = WS[k00] * w00 + WS[k10] * w10 + WS[k01] * w01 + WS[k11] * w11;
    return WG[k00] * w00 + WG[k10] * w10 + WG[k01] * w01 + WG[k11] * w11;
  };
  const dot7 = (t) => t[0] * B[0] + t[1] * B[1] + t[2] * B[2] + t[3] * B[3] + t[4] * B[4] + t[5] * B[5] + t[6] * B[6];
  const op = opt.outpost;
  // Freiflächen unter Gebäuden der Basis (Prompt 16): gedrehte Rechtecke, nur die in der Nähe dieser Zelle
  const holes = (opt.holes || []).filter((h) => Math.hypot(h.x - O[0], h.y - O[1], h.z - O[2]) < h.hw + h.hd + opt.cell * 1.5);
  const inHole = () => {
    for (const h of holes) {
      const dx = O[0] + L[0] - h.x, dz = O[2] + L[2] - h.z;
      if (Math.abs(O[1] + L[1] - h.y) < 6 && Math.abs(dx * h.c - dz * h.s) < h.hw && Math.abs(dx * h.s + dz * h.c) < h.hd) return true;
    }
    return false;
  };
  const blocked = () => (op && (Math.hypot(O[0] + L[0] - op.x, O[1] + L[1] - op.y, O[2] + L[2] - op.z) < op.r
    || (op.pad && Math.hypot(O[0] + L[0] - op.pad.x, O[1] + L[1] - op.pad.y, O[2] + L[2] - op.pad.z) < op.pad.r))) || (holes.length > 0 && inHole());
  // Rauschen an der Welt-Stelle der Pflanze
  const nzAt = (nz, s, ox = 0) => nz.n3((O[0] + L[0]) / s + ox, (O[1] + L[1]) / s, (O[2] + L[2]) / s);

  const out = FLORA_KINDS.map(() => ({ m: [], c: [] }));
  /* Instanz eintragen: Lage L (etwas eingesunken), Drehung um „oben“, Grösse je Achse, Farbe */
  function put(kind, rot, sx, sy, sz, r, gg, b, sink = 0.02) {
    const o = out[kind], c = Math.cos(rot), s = Math.sin(rot);
    const X0 = e1[0] * c + e2[0] * s, X1 = e1[1] * c + e2[1] * s, X2 = e1[2] * c + e2[2] * s;
    // Z = X × oben (rechtshändig wie bei three.js)
    const Z0 = X1 * up[2] - X2 * up[1], Z1 = X2 * up[0] - X0 * up[2], Z2 = X0 * up[1] - X1 * up[0];
    o.m.push(X0 * sx, X1 * sx, X2 * sx, 0, up[0] * sy, up[1] * sy, up[2] * sy, 0, Z0 * sz, Z1 * sz, Z2 * sz, 0,
      L[0] - up[0] * sink, L[1] - up[1] * sink, L[2] - up[2] * sink, 1);
    o.c.push(r, gg, b);
  }
  const T = [0, 0, 0, 0], MT = [0, 0, 0];
  /* Wiesen-Ton an der Stelle der Pflanze (-1 saftig … +1 trocken): dieselbe Funktion wie beim Boden (tilebuild.js),
     gefragt mit der Richtung von der Planetenmitte aus */
  const meadowHere = () => {
    const x = O[0] + L[0], y = O[1] + L[1] + R, z = O[2] + L[2], l = Math.hypot(x, y, z);
    return shape.meadow(x / l, y / l, z / l, 0);
  };

  /* Gras: Menge und Höhe nach Biom. Die Farbe ist die des Bewuchses am Boden (gleiche Biom-Farbe, gleicher
     Wiesen-Ton), nur etwas heller und gelblicher, weil die Halme im Licht stehen; jedes Büschel weicht davon
     etwas ab. Trockene Flecken sind niedriger, saftige höher. */
  const r = rng(mixSeed(shape.seed, face, i, j, 9));
  const count = Math.round(density * CELL * CELL * flora.grass);
  for (let k = 0; k < count; k++) {
    const u = r(), v = r(), s = r(), rot = r() * 6.283, cv = r(), thin = r(), th = r(), lum = r();
    const wg = at(u, v);
    if (wg < 0.45 + th * 0.3 || thin > dot7(GRASS_AMOUNT) || blocked()) continue;
    const patch = nzAt(shape.nz2, 18), tone = meadowHere();
    const hf = dot7(GRASS_HEIGHT) * (0.85 + 0.3 * nzAt(shape.nz, 6, 9) * 0.5) * (1 - 0.22 * tone);
    const sc = (0.7 + s * 0.7) * (0.8 + patch * 0.35) * wg;
    biomeTint(B, earth, T);
    meadowTint(tone, earth, MT);
    const b = 0.86 + lum * 0.28;
    put(K_GRASS, rot, sc, sc * hf * (0.85 + (rot % 0.3)), sc,
      GRASS_COLOR[0] * (0.9 + cv * 0.24) * b * T[0] * MT[0] * gt[0], GRASS_COLOR[1] * (0.96 + cv * 0.1) * b * T[1] * MT[1] * gt[1],
      GRASS_COLOR[2] * (0.92 + cv * 0.16) * b * T[2] * MT[2] * gt[2]);
  }

  /* Schilf (Sumpf) und hohes Dünengras (Küste), in dichten Horsten */
  const rr = rng(mixSeed(shape.seed, face, i, j, 31));
  const reedN = Math.round(density * 0.09 * CELL * CELL * flora.grass);
  for (let k = 0; k < reedN; k++) {
    const u = rr(), v = rr(), s = rr(), rot = rr() * 6.283, roll = rr();
    at(u, v);
    const p = (B[6] * 0.95 + B[0] * 0.4) * sstep(-0.1, 0.35, nzAt(shape.nz2, 11, 3));
    if (roll > p || soil[0] < 0.4 || blocked()) continue;
    const sc = 0.75 + s * 0.55, coast = B[0] / Math.max(1e-3, B[0] + B[6]);
    put(K_REED, rot, sc, sc * (1.1 - coast * 0.35), sc,
      (0.1 + coast * 0.08) * gt[0], (0.17 + coast * 0.04) * gt[1], (0.05 + coast * 0.06) * gt[2]);
  }

  /* Blumen: in Flecken, je Fleck meist eine Art (Farbe und Form nach Biom bzw. aus dem Steckbrief) */
  const fr = rng(mixSeed(shape.seed, face, i, j, 21));
  const fN = Math.round(density * 0.28 * CELL * CELL * flora.flowers);
  for (let k = 0; k < fN; k++) {
    const u = fr(), v = fr(), roll = fr(), pickB = fr(), sc = fr(), rot = fr() * 6.283, br = fr();
    const wg = at(u, v);
    const patch = nzAt(shape.nz, 22, 40);
    if (patch < 0.28 + roll * 0.25 - dot7(FLOWER_AMOUNT) * 0.12 || roll > dot7(FLOWER_AMOUNT) * 0.75) continue;
    if (wg < 0.55 || blocked()) continue;
    // Biom dieser Blume (zufällig nach Anteil) und die Art im Fleck
    let bi = 0, acc = B[0];
    while (bi < 6 && pickB > acc) acc += B[++bi];
    const sel = nzAt(shape.nz2, 40, -7) * 0.5 + 0.5;
    let col, form;
    if (opt.bloom) { const pal = opt.bloom; col = pal[Math.floor(sel * 4.999 + (roll < 0.12 ? 2 : 0)) % pal.length]; form = sel > 0.55 ? 1 : 0; }
    else { const list = EARTH_FLOWERS[bi]; [col, form] = list[Math.floor(sel * list.length * 0.999 + (roll < 0.1 ? 1 : 0)) % list.length]; }
    const b = 0.85 + br * 0.25, s2 = 0.85 + sc * 0.45;
    put(form ? K_SPIKE : K_DAISY, rot, s2, s2 * (bi === 3 ? 0.6 : 1), s2, col[0] * b, col[1] * b, col[2] * b);
  }

  /* Farne (Wald, Sumpf), Bodendecker (kleine Blattrosetten) und Moospolster */
  const gr = rng(mixSeed(shape.seed, face, i, j, 41));
  const gN = Math.round(density * 0.1 * CELL * CELL);
  for (let k = 0; k < gN; k++) {
    const u = gr(), v = gr(), roll = gr(), s = gr(), rot = gr() * 6.283, which = gr(), cv = gr();
    at(u, v);
    if (soil[0] < 0.45 || blocked()) continue;
    const pFern = (B[2] * 0.9 + B[6] * 0.35 + B[3] * 0.05) * flora.grass * sstep(-0.25, 0.3, nzAt(shape.nz3, 9));
    const pCover = (B[1] * 0.22 + B[2] * 0.4 + B[6] * 0.3 + B[5] * 0.25 + B[0] * 0.08) * flora.grass * sstep(-0.3, 0.2, nzAt(shape.nz, 5, 17));
    const pMoss = (B[2] * 0.3 + B[5] * 0.55 + B[6] * 0.35 + B[3] * 0.25) * flora.moss * sstep(-0.2, 0.3, nzAt(shape.nz2, 4, 29));
    const sum = pFern + pCover + pMoss;
    if (roll > Math.min(1, sum)) continue;
    const t = which * sum;
    if (t < pFern) {
      const sc = 0.7 + s * 0.75;
      put(K_FERN, rot, sc, sc * (0.85 + cv * 0.3), sc, (0.075 + cv * 0.04) * gt[0], (0.19 + cv * 0.05) * gt[1], 0.04 * gt[2], 0.04);
    } else if (t < pFern + pCover) {
      const sc = 0.6 + s * 0.8;
      put(K_COVER, rot, sc, sc, sc, (0.06 + cv * 0.03) * gt[0], (0.16 + cv * 0.04) * gt[1], (0.035 + cv * 0.01) * gt[2], 0.01);
    } else {
      // Moos in Wald und Sumpf sattgrün, in Tundra und Hochland grau-gelbliche Flechten
      const lich = (B[5] + B[3]) / Math.max(1e-3, B[2] + B[6] + B[5] + B[3]), sc = 0.4 + s * 0.7;
      put(K_MOSS, rot, sc, sc * (0.45 + cv * 0.3), sc,
        (0.09 + lich * 0.14) * gt[0], (0.17 + lich * 0.06) * gt[1], (0.03 + lich * 0.08) * gt[2], 0.06 * sc);
    }
  }

  return { O, kinds: out.map((o) => ({ mats: new Float32Array(o.m), cols: new Float32Array(o.c) })) };
}
