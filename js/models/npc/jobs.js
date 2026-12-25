/* Berufe und Kleidung der NPCs (Prompt 19a). Jeder Beruf hat eine Farbe, eine Silhouette und ein Gerät, an denen man ihn
   schon von weitem erkennt (docs/STIL.md, Abschnitt 10). wear(g, T, c) zieht die Figur an:
   g = Zubehör (gear.js), T = Schneiderei (clothes.js), c = { r: Zufall 0..1, pick(Liste), fem, sp: Volk, skin(): nackte Arme, neck(): Hals }. */
import { ss, mix, shade, blend, noise, M } from './rig.js';
import { wrapA } from './clothes.js';

const V = (d, w = 0.45) => (a) => d * Math.exp(-((wrapA(a) / w) ** 2));
const suitGap = (y0, w = 0.5, low = 0.1) => (y) => w * ss(y0, 1.47, y) + low * ss(y0 - 0.06, 0.86, y);

export const JOBS = {
  polizei: { name: 'Space Police', hats: ['peaked', 'peaked', 'helmetP'], wear(g, T, c) {
    const col = 0x1b2b4d, dk = 0x10182a, lt = 0x58c8ff;
    c.neck(); T.top({ y0: 0.98, off: 0.012, col, closed: true, tight: true, loose: 0.8 }).collar({ col: shade(col, 1.25) }).tie({ col: 0x0c1220, len: 0.14, wid: 0.024, off: 0.012 }).sleeves({ to: 0.895, off: 0.012, col, cuff: dk, loose: 0.8 });
    T.top({ y0: 1.07, y1: 1.466, neck: V(0.075, 0.55), off: 0.026, col: dk, tight: true, loose: 0.25, nv: 24 });                                           // Schutzweste
    T.band((a, y) => T.b.torso(a, y), 1.232, 1.246, 0.0315, lt, T.W.torso, M.glow(1.7), 40).decal('police', { a: Math.PI, y: 1.36, w: 0.27, h: 0.07, off: 0.0315, col: dk, glow: 0.3 }).decal('police', { a: -0.5, y: 1.345, w: 0.105, h: 0.026, off: 0.0315, col: dk, glow: 0.3 }).decal('star', { a: 0.5, y: 1.345, w: 0.056, h: 0.056, off: 0.0325, col: dk, metal: 0.6, rough: 0.35 });
    T.pocket({ a: 0.5, y: 1.165, w: 0.075, h: 0.075, off: 0.028, d: 0.016, col: 0x161f33, flap: 0x1d2942 }).pocket({ a: -0.5, y: 1.165, w: 0.075, h: 0.075, off: 0.028, d: 0.016, col: 0x161f33, flap: 0x1d2942 });
    T.m.both(() => { T.band((a, y) => T.b.arm(a, y, 0), 1.25, 1.262, 0.0165, lt, T.W.armL, M.glow(1.5), 16); T.decal('star', { on: 'arm', a: Math.PI / 2, y: 1.345, w: 0.05, h: 0.05, off: 0.018, col, metal: 0.4 }); });
    T.pants({ col, stripe: 0x3f7fc0, tuck: true, to: 0.2, loose: 0.8 }).belt({ col: 0x0d0f13, off: 0.024, h: 0.046 }).shoes({ col: 0x0e0f12, shaft: 0.27, straps: 0x1c1f26 });
    g.pouch(0.85, { col: 0x14171d }); g.pouch(-0.8, { col: 0x14171d, w: 0.028 }); g.baton(1.5); g.radio();
    if (c.r < 0.4) g.glasses({ col: 0x0c1a26 });
  } },
  pilot: { name: 'Flugpersonal', hats: ['headset', 'headset', 'peakedP'], wear(g, T, c) {
    const col = c.pick([0x6a3f22, 0x4c2f1e, 0x7a5230]), gap = (y) => 0.1 + 0.34 * ss(1.18, 1.47, y);
    c.neck(); T.top({ y0: 0.99, off: 0.009, col: 0xe6e2d6, closed: true, tight: true });
    T.top({ y0: 0.985, y1: 1.486, off: 0.024, gap, col, m: M.leather, lining: 0xd8b98a, loose: 1.1, tight: true, flare: (y) => 0.012 * Math.exp(-(((y - 1.1) / 0.06) ** 2)) - 0.006 * ss(1.03, 0.99, y) }).sleeves({ to: 0.905, off: 0.017, col, m: M.leather, loose: 1.1, cuff: shade(col, 0.55), cuffM: M.wool, cuffH: 0.04 });
    T.band((a, y) => T.b.torso(a, y), 0.975, 1.02, 0.026, shade(col, 0.55), T.W.torso, M.wool, 40, { uv: (u, v) => [u * 0.9, v * 0.05] }); T.collar({ type: 'kapuze', col: 0xe2cfa8, m: M.fur });
    g.scarf({ col: 0xe8692a, m: M.satin, end: 0.17, r: 0.0165 }); T.decal('wings', { a: 0.62, y: 1.335, w: 0.1, h: 0.05, off: 0.029, col, metal: 0.5, rough: 0.35 }); T.m.both(() => T.decal('crew', { on: 'arm', a: Math.PI / 2, y: 1.33, w: 0.058, h: 0.058, off: 0.0245, col }));
    T.pants({ col: 0x3e4450, m: M.cloth, tuck: true, to: 0.24, loose: 1 }).shoes({ col: 0x2c1c12, shaft: 0.3, straps: 0x4a3020, sole: 0x14110e });
  } },
  kabine: { name: 'Flugpersonal', hats: ['pillbox'], wear(g, T, c) {
    const col = c.main([0x1f6f86, 0x28567c, 0x7a2f4c]), tr = 0xe8b25a;
    c.neck(); T.top({ y0: 0.93, off: 0.014, col, neck: V(0.05, 0.4), loose: 0.45, flare: (y) => 0.012 * ss(1.0, 0.93, y) }).collar({ type: 'blouson', col: shade(col, 1.15), gap: 0.4, h: 0.026, off: 0.013 }).sleeves({ to: 0.93, off: 0.011, col, cuff: tr, cuffH: 0.012, loose: 0.6, cuffM: M.satin }).buttons({ y0: 1.06, y1: 1.36, n: 4, off: 0.018, col: 0xe8c070, m: M.gold });
    T.placket({ y0: 0.95, y1: 1.42, off: 0.0145, wid: 0.004, col: tr, m: M.satin }); T.belt({ y: 1.055, h: 0.026, off: 0.021, col: tr, m: M.satin }); T.decal('wings', { a: 0.6, y: 1.35, w: 0.085, h: 0.042, off: 0.019, col, metal: 0.6, rough: 0.3 });
    g.scarf({ col: tr, m: M.satin, end: 0.07, r: 0.0105 });
    if (c.fem > 0.5) { T.skirt({ y0: 0.56, y1: 1.0, off: 0.013, col, flare: 0.012, fold: 0.002, folds: 2 }); T.pants({ col: 0x231f28, off: 0.0025, loose: 0.05, to: 0.09 }); } else T.pants({ col: shade(col, 0.7), crease: true, stripe: tr });
    T.shoes({ col: 0x18151a, m: M.gloss }); if (c.r < 0.6) g.tablet('L');
  } },
  barkeeper: { name: 'Barkeeper', hats: [], wear(g, T, c) {
    const v = c.pick([0x6e1f2e, 0x24483f, 0x2c2f4c]), gap = suitGap(1.2, 0.42, 0.06);
    c.neck(); c.skin(); T.top({ y0: 0.95, off: 0.01, col: 0xece8de, closed: true, tight: true, loose: 1 }).collar({ col: 0xf4f1e8 }).sleeves({ to: 1.13, off: 0.013, col: 0xece8de, loose: 1.3, roll: true, cuff: 0xf4f1e8 });
    T.top({ y0: 0.965, y1: 1.478, off: 0.0175, gap, col: v, m: M.satin, lining: shade(v, 0.5), loose: 0.4, tight: true, neck: () => 0 }).buttons({ y0: 1.0, y1: 1.19, n: 4, off: 0.02, col: 0xe0b860, m: M.gold }).bow({ col: 0x14100f });
    T.pants({ col: 0x1d1c20, crease: true }).skirt({ y0: 0.52, y1: 1.05, off: 0.02, a0: -1.35, a1: 1.35, col: 0x24201f, flare: 0.012, fold: 0.004, folds: 4 }).belt({ y: 1.045, h: 0.022, off: 0.034, col: 0x24201f, m: M.cloth }).decal('bar', { a: 0.0, y: 0.9, w: 0.09, h: 0.09, off: 0.052, col: 0x24201f });
    T.shoes({ col: 0x120f0e, m: M.gloss }); g.towel(); g.glass('R', { col: c.pick([0xff8a3a, 0x4ad0ff, 0xc86aff, 0x8aff6a]) });
  } },
  haendler: { name: 'Händler', hats: ['turban', 'turban', 'brimHat'], wear(g, T, c) {
    const [a, b, t] = c.main([[0x2c5e54, 0xb0742c, 0xe6c06a], [0x7a2f3c, 0x2e4a6a, 0xe8c880], [0x5a3f7a, 0xc07a34, 0xf0d48a], [0xa8602a, 0x274a4c, 0xf0dca0]]), gap = (y) => 0.2 + 0.2 * ss(1.15, 1.47, y);
    c.neck(); T.top({ y0: 1.0, off: 0.01, col: 0xe4d4b0, tight: true, neck: V(0.06, 0.3), loose: 1 }).skirt({ y0: 0.42, y1: 1.05, off: 0.012, col: 0xe4d4b0, flare: 0.05, folds: 8, fold: 0.012 });
    T.top({ y0: 1.02, y1: 1.487, off: 0.023, gap, col: a, trim: t, edge: 0.032, lining: b, loose: 1, tight: true }).skirt({ y0: 0.34, y1: 1.05, off: 0.024, a0: 0.2, a1: Math.PI * 2 - 0.2, flare: 0.085, folds: 7, fold: 0.016, col: a, trim: t, edge: 0.032, hem: 0.05, lining: b });
    T.sleeves({ to: 0.93, off: 0.018, col: a, loose: 1.2, flare: 0.034, cuff: t, cuffH: 0.022 }); T.band((q, y) => T.b.torso(q, y), 1.02, 1.115, 0.034, b, T.W.torso, M.satin, 40); g.rod([0.06, 1.02, 0.155], [0.075, 0.76, 0.2], 0.018, { w: T.W.skirt, m: M.satin, col: b, prof: [[0, 0.6], [0.05, 1], [0.6, 1.5], [1, 2.1], [1, 0]] });
    T.band((q, y) => T.b.torso(q, y), 1.06, 1.075, 0.0385, t, T.W.torso, M.gold, 40); g.pouch(0.75, { y: 0.985, off: 0.05, col: 0x5a3820 }); g.pouch(-0.95, { y: 0.98, off: 0.05, col: 0x74502c, w: 0.042 }); g.necklace({ y: 1.33, gem: c.pick([0x2ad0a0, 0xd0304a, 0x4a7aff]), off: 0.02 });
    T.pants({ col: 0x4a3a2c, tuck: true, to: 0.2, loose: 1.2 }).shoes({ col: 0x5a3820, shaft: 0.22, cuff: t }); if (c.r < 0.65) g.backpack({ col: c.pick([0x6a5236, 0x4c5a44]), roll: b }); if (!T.small) g.earrings(0xe6b84e);
  } },
  arbeiter: { name: 'Arbeiter', hats: ['hard'], wear(g, T, c) {
    const col = c.pick([0x2f4a6a, 0x4a4f55, 0x5a4a38]), hv = c.pick([0xff7a1e, 0xe6ee3a]), rf = 0xd4dade, rm = [0.3, 0.1, 0.22, 0];
    c.neck(); T.top({ y0: 0.99, off: 0.011, col, tight: true, loose: 1.2, neck: V(0.03, 0.4) }).collar({ col: shade(col, 0.85) }).sleeves({ to: 0.92, off: 0.014, col, loose: 1.3, cuff: shade(col, 0.8) });
    T.top({ y0: 0.955, y1: 1.482, off: 0.026, gap: (y) => 0.05 + 0.3 * ss(1.28, 1.47, y), col: hv, lining: shade(hv, 0.5), loose: 0.4, tight: true, nv: 44, nu: 72 }).band((q, y) => T.b.torso(q, y), 1.105, 1.145, 0.031, rf, T.W.torso, rm, 44).band((q, y) => T.b.torso(q, y), 1.205, 1.245, 0.031, rf, T.W.torso, rm, 44); T.m.both(() => { for (const back of [false, true]) T.stripe({ x0: 0.076, x1: 0.108, y0: 1.14, y1: 1.452, off: 0.03, back, col: rf, m: rm }); }); T.decal('work', { a: Math.PI, y: 1.345, w: 0.11, h: 0.11, off: 0.032, col: hv }).decal('badge', { a: -0.52, y: 1.29, w: 0.046, h: 0.056, off: 0.032, col: 0xf2f4f2 });
    T.pants({ col, m: M.denim, loose: 1.3, knee: 0x23262a, tuck: true, to: 0.13 }).belt({ col: 0x5a3a20, off: 0.041, h: 0.045 }).shoes({ col: 0x8a5a30, shaft: 0.17, sole: 0x2a2018, laces: 0x2a2018, trim: 0x3a3f46 }); T.gauntlet({ col: 0xd8a03a, to: 0.965, off: 0.027 }); g.tools(); if (c.r3 < 0.55) g.wrench('R'); else g.clipboard('L');
    if (c.r > 0.55) g.glasses({ col: 0xffb84a, frame: 0x3a3f46, m: [0.1, 0.1, 0, 0] });
  } },
  tuersteher: { name: 'Türsteher', pose: 'clasp', hats: ['earpiece'], muscle: 1, wear(g, T, c) {
    const col = c.pick([0x16171b, 0x1c1a20]), gap = suitGap(1.12, 0.46, 0.14), sh = c.pick([0x0c0c0e, 0x5a1420, 0xe8e8e6]);
    c.neck(); T.top({ y0: 0.95, off: 0.007, col: sh, closed: true, tight: true }).collar({ col: shade(sh, 1.15) }).tie({ col: sh === 0xe8e8e6 ? 0x101014 : shade(sh, 0.6), off: 0.012 });
    T.top({ y0: 0.845, y1: 1.485, off: 0.02, gap, lining: 0x5a1420, col, loose: 0.7, flare: (y) => 0.008 * ss(1.0, 0.85, y) }).lapels({ gap, y0: 1.12, off: 0.02, col: shade(col, 0.7) }).sleeves({ to: 0.905, off: 0.016, col, loose: 0.7 }).buttons({ y0: 1.1, y1: 1.1, n: 1, off: 0.025, col: 0x3a3a40 });
    T.m.both(() => T.band((a, y) => T.b.arm(a, y, 0), 0.893, 0.908, 0.012, shade(sh, 1.1), T.W.armL, M.cloth, 16)); T.pocket({ a: 0.62, y: 1.335, w: 0.075, h: 0.012, off: 0.022, d: 0.005, col: 0xb0303c, m: M.satin });
    T.pants({ col, crease: true }).shoes({ col: 0x0c0b0c, m: M.gloss }); g.glasses();
  } },
  tanz: { name: 'Tänzer', hats: ['diadem', 'diadem', null], show: true, wear(g, T, c) {
    const [a, b] = c.main([[0xe03a7a, 0xffc04a], [0x2ab0c8, 0xf05aa8], [0x7a3ad8, 0x4ae0d0], [0xe8a02a, 0xe0403a], [0x2a8a5a, 0xf0d050]]), sq = M.sequin, mix2 = (p) => blend(a, b, ss(0.35, 0.65, 0.5 + 0.5 * noise(p[0] * 9, p[1] * 7, p[2] * 9)));
    c.neck();
    if (c.fem > 0.5) {
      T.top({ y0: 1.0, off: 0.007, col: mix2, m: sq, tight: true, loose: 0, neck: V(0.045, 0.6) }).collar({ type: 'rippe', col: b, m: M.gold, off: 0.007, neck: V(0.045, 0.6) }).sleeves({ to: 0.925, off: 0.006, col: mix2, m: sq, loose: 0, flare: 0.026, cuff: b, cuffH: 0.012 });
      T.skirt({ y0: 0.6, y1: 1.05, off: 0.01, flare: 0.13, folds: 12, fold: 0.02, col: (p, u, v) => blend(b, a, ss(0.05, 0.6, v)), m: M.satin, lining: shade(b, 0.7) }).skirt({ y0: 0.78, y1: 1.055, off: 0.018, flare: 0.075, folds: 9, fold: 0.012, col: a, m: sq }).belt({ col: b, m: M.gold, h: 0.03, off: 0.024 }).pants({ col: 0x2a1c34, off: 0.0025, loose: 0, to: 0.12, tuck: true }).shoes({ col: b, m: M.gloss, shaft: 0.24 });
    } else {
      const gap = (y) => 0.22 + 0.26 * ss(1.1, 1.47, y);
      T.top({ y0: 0.97, off: 0.007, col: 0x14121a, tight: true, loose: 0.6 }).collar({ type: 'steh', col: b, m: M.satin }).top({ y0: 0.99, y1: 1.487, off: 0.018, gap, col: mix2, m: sq, lining: b, loose: 0.3, tight: true }).lapels({ gap, y0: 1.05, off: 0.018, col: 0x14121a, wid: 0.3 }).sleeves({ to: 0.91, off: 0.013, col: mix2, m: sq, loose: 0.4, cuff: b, cuffM: M.satin });
      T.belt({ col: b, m: M.gold, h: 0.05, off: 0.024 }).pants({ col: 0x17141c, m: M.satin, stripe: b, flare: 0.045, to: 0.04, loose: 0.6 }).shoes({ col: 0xf0ece4, m: M.gloss });
    }
    g.necklace({ y: 1.41, gem: b, off: 0.012 }); if (!T.small) g.earrings(0xf0c860);
  } },
  wache: { name: 'Wache', hats: ['helmet'], wear(g, T, c) {
    const [a, u, k] = c.main([[0x8a8478, 0x3a2c24, 0x7a1f1c], [0xa88a50, 0x2c2a30, 0x1f3a5a], [0x5a626c, 0x24262c, 0x8a5a1c]]);
    c.neck(); T.top({ y0: 0.98, off: 0.011, col: u, closed: true, tight: true, loose: 1 }).collar({ type: 'steh', gap: 0.05, col: u, h: 0.032 }).sleeves({ to: 0.92, off: 0.012, col: u, loose: 1 }).cape({ col: k, lining: shade(k, 0.45), y0: 0.3 });
    T.pants({ col: u, tuck: true, to: 0.2, loose: 1, slim: true }); g.armor({ col: a }); T.belt({ col: 0x2a1a10, off: 0.032, h: 0.05 });
    for (const q of [-0.62, 0, 0.62]) T.skirt({ y0: 0.76, y1: 1.03, off: 0.034, a0: q - 0.27, a1: q + 0.27, col: q ? a : k, m: q ? M.armor : M.cloth, flare: 0.03, fold: 0, lining: 0x1a1412 });
    T.gauntlet({ col: 0x2a1a10, to: 0.95, off: 0.022 }); T.shoes({ col: 0x241812, shaft: 0.2 }); g.staff('R', { glow: c.pick([0x7fe0ff, 0xffc04a]) });
  } },
  zivil: { name: 'Bewohner', hats: [null, null, null, 'beanie', 'headset2', 'brimHat'], wear(g, T, c) {
    const pal = [0xb0483a, 0x3a6a8a, 0x5a7a4a, 0xd09a3a, 0x7a5a8a, 0x3f4650, 0xc8b89a, 0x2f7a74, 0xa8506a], a = c.pick(pal), b = c.pick(pal), jean = c.pick([0x2f4668, 0x3c3f48, 0x5a5246, 0x23262e]), k = c.fem > 0.5 ? Math.floor(c.r * 5.99) : Math.floor(c.r * 4.99);
    c.neck();
    if (k === 0) {                                                     // Kapuzenpulli
      T.top({ y0: 0.93, off: 0.02, col: a, loose: 1.5, neck: () => 0.004 }).collar({ type: 'kapuze', col: shade(a, 0.92) }).sleeves({ to: 0.91, off: 0.018, col: a, loose: 1.5, cuff: shade(a, 0.8), cuffM: M.wool }).pocket({ a: 0, y: 1.06, w: 0.2, h: 0.11, off: 0.024, d: 0.007, col: shade(a, 0.96) });
      T.m.both(() => T.m.lock([1.468, 1.45, 1.43, 1.41, 1.39, 1.37, 1.35, 1.33].map((y, i) => { const x = 0.022 + 0.006 * Math.sin(i * 0.6), q = T.b.torso(Math.asin(x / 0.16), Math.min(y, 1.45), 0.032); return [x, y, q[2]]; }), Array(8).fill([0, 0, 1]), () => 0.0028, () => 0.0028, { m: M.cloth, col: 0xf0ece0, w: T.W.torso, seg: 5 }));
      T.pants({ col: jean, m: M.denim, loose: 1.3 }).shoes({ col: b, m: M.cloth, sole: 0xf0eee8, trim: 0xf0eee8, laces: 0xffffff });
    } else if (k === 1) {                                              // T-Shirt, offene Weste
      const gap = (y) => 0.32 + 0.12 * ss(1.2, 1.47, y);
      c.skin(); T.top({ y0: 0.93, off: 0.012, col: 0xe8e2d4, loose: 1.2, flare: (y) => 0.002 * ss(1, 0.93, y) }).collar({ type: 'rippe', col: 0xd8d0c0, off: 0.012 }).sleeves({ to: 1.2, off: 0.012, col: 0xe8e2d4, loose: 1.2, flare: 0.008 }).top({ y0: 0.95, y1: 1.484, off: 0.024, gap, col: a, lining: shade(a, 0.55), loose: 0.9, m: M.leather });
      T.pants({ col: jean, m: M.denim, loose: 1.2, tuck: true, to: 0.11 }).shoes({ col: 0x6a4426, shaft: 0.15, laces: 0x2a1a10 });
    } else if (k === 2) {                                              // Mantel, Rollkragen
      const gap = (y) => 0.17 + 0.3 * ss(1.2, 1.47, y);
      T.top({ y0: 0.97, off: 0.01, col: b, m: M.wool, closed: true, tight: true }).collar({ type: 'rolli', col: b, m: M.wool }).top({ y0: 1.0, y1: 1.487, off: 0.023, gap, col: a, lining: shade(a, 0.45), loose: 0.9, tight: true }).lapels({ gap, y0: 1.16, off: 0.023, col: shade(a, 0.9), m: M.cloth }).skirt({ y0: 0.56, y1: 1.04, off: 0.024, a0: 0.17, a1: Math.PI * 2 - 0.17, col: a, lining: shade(a, 0.45), flare: 0.045, folds: 5, fold: 0.007 }).sleeves({ to: 0.905, off: 0.018, col: a, cuff: shade(a, 0.85) });
      T.pants({ col: jean, loose: 0.9, tuck: true, to: 0.12 }).shoes({ col: 0x3a2618, shaft: 0.16 }); if (c.r2 < 0.5) g.scarf({ col: c.pick(pal), m: M.wool, end: 0.24 });
    } else if (k === 3) {                                              // Strickpulli, Umhängetasche
      T.top({ y0: 0.94, off: 0.017, col: a, m: M.wool, loose: 1.1 }).band((q, y) => T.b.torso(q, y), 1.2, 1.265, 0.0215, b, T.W.torso, M.wool, 40, { uv: (u, v) => [u * 0.95, v * 0.065] }).band((q, y) => T.b.torso(q, y), 1.275, 1.285, 0.0215, 0xe8dcc4, T.W.torso, M.wool, 40).collar({ type: 'rippe', col: shade(a, 0.85), m: M.wool, off: 0.017 }).sleeves({ to: 0.905, off: 0.015, col: a, m: M.wool, loose: 1.2, cuff: shade(a, 0.85) });
      T.pants({ col: jean, m: M.denim }).shoes({ col: 0xe0dcd4, sole: 0xf0eee8, laces: b }).strap({ a0: -1.0, side: 1, off: 0.026, y0: 1.02, a1: Math.PI + 1.0 }); g.pouch(-1.35, { y: 0.96, w: 0.085, h: 0.07, d: 0.028, col: 0x6a4426, off: 0.052 });
    } else if (k === 4) {                                              // Fliegerblouson
      const gap = (y) => 0.04 + 0.3 * ss(1.28, 1.47, y);
      T.top({ y0: 0.97, off: 0.01, col: 0x2a2c32, tight: true }).collar({ type: 'rippe', col: 0x2a2c32, off: 0.01 }).top({ y0: 0.985, y1: 1.487, off: 0.024, gap, col: a, m: M.satin, lining: b, loose: 1.3, tight: true }).collar({ type: 'blouson', col: shade(a, 0.6), m: M.wool, gap: 0.36, h: 0.036, off: 0.022 }).sleeves({ to: 0.905, off: 0.019, col: a, m: M.satin, loose: 1.4, cuff: shade(a, 0.6), cuffM: M.wool }).band((q, y) => T.b.torso(q, y), 0.975, 1.015, 0.027, shade(a, 0.6), T.W.torso, M.wool, 40);
      T.m.both(() => T.band((q, y) => T.b.arm(q, y, 0), 1.29, 1.302, 0.0235, b, T.W.armL, M.glow(0.35), 16)); T.pants({ col: jean, loose: 1.1 }).shoes({ col: 0xe8e4dc, sole: b, trim: b, laces: 0x202226 });
    } else {                                                           // Kleid mit Gürtel
      c.skin(); T.top({ y0: 1.0, off: 0.009, col: a, tight: true, loose: 0.6, neck: V(0.05, 0.5) }).collar({ type: 'rippe', col: shade(a, 0.8), off: 0.009, neck: V(0.05, 0.5) }).sleeves({ to: 1.17, off: 0.012, col: a, flare: 0.02, loose: 0.8 }).skirt({ y0: 0.4, y1: 1.05, off: 0.012, col: a, trim: b, hem: 0.07, flare: 0.1, folds: 10, fold: 0.014 }).belt({ col: 0x5a3820, h: 0.03, off: 0.021 });
      T.pants({ col: 0x2a2630, off: 0.003, loose: 0.1, to: 0.12, tuck: true }).shoes({ col: 0x5a3820, shaft: 0.24 }); g.necklace({ y: 1.38, off: 0.011, r: 0.003 }); if (!T.small) g.earrings(0xe6b84e);
    }
    const hold = c.dna.hold !== undefined ? c.dna.hold : c.r2 > 0.62 ? 'phone' : c.r2 > 0.4 ? 'bag' : null;
    if (hold === 'phone') g.phone('R'); else if (hold === 'glass') g.glass('R', { col: c.pick([0xff8a3a, 0x4ad0ff, 0xc86aff, 0x8aff6a]) }); else if (hold === 'bag') g.bag('R', c.pick([0x7a4a2a, 0x2e4a4c, 0x8a3a3a])); if (c.r3 < 0.18) g.glasses({ round: true, lens: false, frame: c.pick([0x2a1c14, 0x8a2a2a, 0xc8a050]) });
  } },
};
