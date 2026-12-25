/* Die Völker des Paralleluniversums (Prompt 19a), alle eigene Erfindungen:
   Menschen – wie wir, in allen Hautfarben.
   Nerai    – aus warmen Ozeanwelten: feuchte Haut, grosse dunkle Augen, Kiemenfächer, Rückenkamm, leuchtende Flecken.
   Korrun   – von schweren Felswelten: klein, breit, Haut wie Stein, Knochenplatten auf Stirn und Scheitel, helle Augen.
   Aviren   – gross und schlank, langer Hals, Federkleid, weicher Schnabel, Federhaube.
   Fennu    – klein und pelzig, riesige Ohren, Gesichtsmaske, schwarze Nase.
   Lumari   – glatte, perlmuttfarbene Haut, Mandelaugen, Kopfranken mit leuchtenden Spitzen.
   Jedes Volk: size (Körpergrösse), body (Körperbau), rig (Gelenke), shape (Kopfform), head (Kopf bauen), hand, skins. */
import { sph, ell, cap, su, sc, headMesh, eye, mouth, castOut, normalOf, front, clamp, ss, mix, blend, shade, noise, rgb, M, PAT } from './sculpt.js';
import { humanShape, humanHead } from './human.js';

const TAU = Math.PI * 2, norm = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const putter = (at, k) => (p) => [p[0] * k + at[0], p[1] * k + at[1], p[2] * k + at[2]];
const cast = (S, d) => { const r = castOut(S.f, S.C, [Math.abs(d[0]), d[1], d[2]], S.bottom); return add(S.C, d, r); };
const nrm = (S, p) => { const n = normalOf(S.f, Math.abs(p[0]), p[1], p[2]); return p[0] < 0 ? [-n[0], n[1], n[2]] : n; };
const jawBlend = (W, y0 = 0.004) => (p, q) => { const j = ss(y0, y0 - 0.008, q[1]) * ss(0.02, 0.055, q[2]) * ss(-0.062, -0.045, q[1]), l = W.headskin(p); return j > 0.01 ? [...l.map(([b, w]) => [b, w * (1 - j)]), ['jaw', j]] : l; };
const neck = (d, x, y, z, r, k = 0.024) => su(d, cap(x, y, z, 0, 0.03, -0.022, 0, -0.16, -0.03, r, r + 0.003), k);

/* Platte auf der Kopfhaut: Mitte in Richtung d, halbe Achsen r1 (quer) und r2, Höhe h */
function plate(mold, S, put, d, r1, r2, h, o) {
  d = norm(d); const t1 = norm(cross([0, 1, 0.001], d)), t2 = cross(d, t1), R = 0.1, n6 = o.sides ?? 6, tw = r1 * 300;
  mold.grid(o.n ?? 18, 5, (u, v) => { const a = u * TAU, q = [0, 0.35, 0.7, 0.88, 0.97, 1.02][Math.round(v * 5)], e = [1, 0.98, 0.9, 0.7, 0.25, -0.35][Math.round(v * 5)], k = (1 + (o.edge ?? 0.1) * noise(Math.cos(a) * 2 + r1 * 90, Math.sin(a) * 2, r2 * 70)) * (1 - 0.11 * (0.5 - 0.5 * Math.cos(a * n6 + tw))); const p = cast(S, norm(add(add(d, t1, Math.cos(a) * r1 * q * k / R), t2, Math.sin(a) * r2 * q * k / R))); return put(add(p, nrm(S, p), h * e)); },
    { w: 'head', m: o.m || M.hide, col: (p, u, v) => shade(o.col, 0.55 + 0.5 * ss(1, 0.6, v)) });
}
/* Ranke: runder Schlauch durch Punkte (weich), Radius r(v) */
export function tendril(mold, pts, r, o) {
  const n = pts.length - 1, K = o.k ?? 3, path = [], N = n * K;
  for (let i = 0; i <= N; i++) { const q = i / K, a = Math.min(n - 1, Math.floor(q)), t = q - a, p = [pts[Math.max(0, a - 1)], pts[a], pts[a + 1], pts[Math.min(n, a + 2)]]; path.push([0, 1, 2].map((k) => 0.5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * t + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * t * t + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * t ** 3))); }
  const D = path.map((p, j) => norm(add(path[Math.min(N, j + 1)], path[Math.max(0, j - 1)], -1))), Sd = []; let sp = norm(cross(D[0], Math.abs(D[0][1]) > 0.8 ? [0, 0, 1] : [0, 1, 0]));
  for (const d of D) { const t = sp[0] * d[0] + sp[1] * d[1] + sp[2] * d[2]; sp = norm(add(sp, d, -t)); Sd.push(sp); }              // Querrichtung mitführen, damit nichts verdreht
  mold.grid(o.seg ?? 8, N, (u, v, i, j) => { const d = D[j], s = Sd[j], f = cross(s, d), an = u * TAU, R = r(v), p = path[j]; return [0, 1, 2].map((k) => p[k] + (s[k] * Math.cos(an) + f[k] * Math.sin(an)) * R); }, { w: o.w, m: o.m, col: o.col, uv: o.uv });
}
/* flaches Blatt (Kiemenfächer, Flosse, Feder): von p entlang d, breit in Richtung s */
function blade(mold, p, d, s, L, wd, o) {
  d = norm(d); s = norm(s); const n = norm(cross(d, s)), K = 7;
  mold.grid(8, K, (u, v) => { const a = u * TAU, w = wd * (o.prof ? o.prof(v) : Math.sin(Math.min(1, v * 1.15 + 0.12) * Math.PI) ** 0.7), t = (o.thk ?? 0.0022) * (1 - 0.8 * v), c = [0, 1, 2].map((k) => p[k] + d[k] * L * v + n[k] * (o.bend ?? 0) * v * v * L + (k === 1 ? -(o.droop ?? 0) * v * v * L : 0)); return [0, 1, 2].map((k) => c[k] + s[k] * Math.cos(a) * w + n[k] * Math.sin(a) * t); }, { w: o.w || 'head', m: o.m, col: o.col, uv: (u, v) => [Math.cos(u * TAU) * 0.5 + (o.uvx ?? 0), v * (o.uvy ?? 1) + 0.02] });
}

/* ---------- Nerai ---------- */
const nerai = {
  name: 'Nerai', size: [1.68, 1.8], skinM: M.wet, body: { arms: 0.92, legs: 0.96, neck: 1.02 }, rig: { neckLen: 0.1 }, hand: { n: 4, web: true, size: 1.08 },
  skins: [[0x2f8f8c, 0xa8dcc4, 0x5ff2d8], [0x2f6f9e, 0xa9cfe0, 0x62d4ff], [0x4c9a5e, 0xd2e0a0, 0xc8ff6a], [0x7a5a9c, 0xdcc0dc, 0xff9ae0], [0xc06a4a, 0xf0d0a4, 0xffd45a]],
  hat: { y: 0.116, w: 0.086, d: 0.1, z: -0.014, top: 0.188 },
  shape(F) {
    const wd = 1 + 0.05 * (F.wide || 0), E = { c: [0.0435 + 0.001 * (F.eyeGap || 0), 0.0765, 0.0585], r: 0.0225 + 0.001 * (F.eye || 0), yaw: 0.42, up: 0.5, low: 0.44, wide: 0.95, tilt: 0.12, size: 0.8, dark: 1, fold: 0.34, lash: null };
    const f = (x, y, z) => {
      let d = ell(x, y, z, 0, 0.0975, -0.014, 0.082 * wd, 0.0865, 0.094);
      d = su(d, ell(x, y, z, 0, 0.04, 0.026, 0.066 * wd, 0.062, 0.06), 0.04);
      d = su(d, ell(x, y, z, 0, 0.012, 0.05, 0.047 * wd, 0.03, 0.0455), 0.035);                      // breites Maul
      d = su(d, sph(x, y, z, 0.012, -0.018, 0.058, 0.017), 0.03);
      d = su(d, cap(x, y, z, 0.014, 0.1, 0.071, 0.052, 0.107, 0.05, 0.0085), 0.02);                  // Brauenwulst
      d = su(d, ell(x, y, z, 0, 0.044, 0.086, 0.0125, 0.017, 0.012), 0.022);                          // flache Nase
      d = sc(d, cap(x, y, z, 0.0055, 0.0385, 0.1005, 0.0085, 0.0465, 0.0975, 0.0014), 0.003);         // Nasenschlitze
      d = sc(d, sph(x, y, z, E.c[0] + 0.004, E.c[1], 0.09, 0.0225), 0.014);
      d = su(d, sph(x, y, z, E.c[0], E.c[1], E.c[2], E.r - 0.0006), 0.006);
      return neck(d, x, y, z, 0.046 + 0.005 * (1 - (F.fem || 0)));
    };
    return { f, C: [0, 0.045, 0], bottom: -0.105, E, F, jaw: [0, 0.03, 0.002], eye: E.c, mouthY: 0.004, top: 0.185 };
  },
  head(mold, S, W, at, k, look) {
    const put = putter(at, k), [c1, c2, gl] = look.skin, spot = (p) => { const q = noise(p[0] * 95 + 3, p[1] * 95, p[2] * 95 + look.seed), t = noise(p[0] * 40, p[1] * 40 + look.seed, p[2] * 40); return ss(0.5, 0.62, q) * ss(0.02, 0.3, t + 0.2) * ss(0.02, 0.1, Math.abs(p[0]) * 0.6 + p[1] * 0.6); };
    const skin = (p) => { const l = ss(0.045, -0.01, p[1]) * ss(-0.03, 0.05, p[2]), b = 0.5 + 0.5 * noise(p[0] * 34, p[1] * 30 + 7, p[2] * 34); return blend(blend(c1, shade(c1, 0.5), 0.55 * b * (1 - l)), c2, l * 0.9); };
    headMesh(mold, S, at, k, { w: jawBlend(W), m: (p) => { const s = spot(p); return [0.34, 0, s * 0.9, PAT.wet]; }, col: (p, n, occ) => { const s = spot(p), c = blend(skin(p), gl, s); return c.map((x) => x * mix(1, occ, 0.8)); } });
    mold.both(() => {
      eye(mold, { ...S.E, skin: blend(c1, c2, 0.3), iris: blend(gl, 0x101820, 0.35), lidMat: M.wet, glow: 0.12 }, { put });
      if (!look.helm) for (let i = 0; i < 3; i++) {                                                      // Kiemenfächer hinter dem Kiefer (unter einem Helm angelegt)
        const p = [0.064, 0.064 - i * 0.021, -0.02 - i * 0.004], d = [1, 0.62 - i * 0.55, -0.55], L = (0.075 - i * 0.008) * (look.frill ?? 1);
        blade(mold, put(p), d, [0.2, 0.7, 0.6], L * k, 0.0125 * k, { m: [0.4, 0, 0.12, PAT.wet], col: (q, u, v) => blend(c1, gl, 0.25 + 0.65 * v), droop: 0.18, thk: 0.0032 });
        for (let j = 0; j < 6; j++) { const t = 0.22 + j * 0.13, b = put(add(p, norm(d), L * t)); b[1] -= 0.18 * t * t * L * k; for (const s of [-1, 1]) blade(mold, b, [0.5, s * 0.9 + 0.1, -0.35], [0.4, 0, 0.9], 0.02 * k * (1 - 0.45 * t), 0.0028 * k, { m: [0.4, 0, 0.35, PAT.wet], col: (q, u, v) => blend(c1, gl, 0.45 + 0.55 * v), thk: 0.0014 }); }
      }
    });
    if (!look.hat) { const n = 26; mold.grid(n, 4, (u, v) => { const a = mix(-0.55, 2.35, u), p = cast(S, [0, Math.cos(a), -Math.sin(a)]), h = (0.036 * Math.sin(Math.min(1, u * 1.08 + 0.02) * Math.PI) ** 0.75 * (0.82 + 0.18 * Math.cos(u * 40)) + 0.001) * (look.crest ?? 1), nn = nrm(S, p), s = v < 0.5 ? 1 : -1, q = 1 - Math.abs(v * 2 - 1); return put([s * 0.0022 * (1 - q) , p[1] + nn[1] * (h * q - 0.003), p[2] + nn[2] * (h * q - 0.003)]); }, { wrap: false, flip: false, w: 'head', m: [0.4, 0, 0.18, PAT.wet], col: (p, u, v) => blend(shade(c1, 0.7), gl, (1 - Math.abs(v * 2 - 1)) * 0.8) }); }
    mouth(mold, S, { y: 0.004, w: 0.036, up: 0.0042, low: 0.0055, full: 0.0022, smile: 0.0075, bow: 0, col: shade(blend(c1, 0x7a3a4a, 0.4), 0.8), gloss: 0.3 }, put, blend(c1, c2, 0.8));
    return skin;
  },
};

/* ---------- Korrun ---------- */
const korrun = {
  name: 'Korrun', size: [1.45, 1.6], skinM: M.hide, body: { arms: 1.42, legs: 1.3, sw: 0.212, fat: 0.55, muscle: 1, neck: 1.42 }, rig: { neckLen: 0.075, headScale: 1.16 }, hand: { n: 3, size: 1.28, thick: 1.25 },
  skins: [[0x8a7f72, 0x5c5048, 0xffb03a], [0x9a5f42, 0x5a3324, 0xffd05a], [0x63706a, 0x36423e, 0x7affc0], [0xa8966a, 0x6a5a3a, 0x6ad4ff], [0x585a66, 0x30323c, 0xff7a3a]],
  hat: { y: 0.118, w: 0.096, d: 0.108, z: -0.012, top: 0.19 },
  shape(F) {
    const wd = 1 + 0.05 * (F.wide || 0), E = { c: [0.0345, 0.0635, 0.0735], r: 0.0125 + 0.0008 * (F.eye || 0), yaw: 0.14, up: 0.3, low: 0.3, wide: 0.92, tilt: 0.0, size: 0.56, dark: 1, glow: 0.9, fold: 0.55, lash: null };
    const f = (x, y, z) => {
      let d = ell(x, y, z, 0, 0.0935, -0.016, 0.09 * wd, 0.083, 0.098);
      d = su(d, ell(x, y, z, 0, 0.04, 0.026, 0.074 * wd, 0.062, 0.064), 0.035);
      d = su(d, cap(x, y, z, 0.056 * wd, 0.0, 0.016, 0.02, -0.031, 0.066, 0.0265), 0.03);             // schwerer Unterkiefer
      d = su(d, ell(x, y, z, 0, 0.004, 0.064, 0.042, 0.032, 0.036), 0.026);
      d = su(d, cap(x, y, z, 0.006, 0.0835, 0.092, 0.058 * wd, 0.083, 0.06, 0.0155), 0.014);           // Stirnwulst
      d = su(d, sph(x, y, z, 0.057 * wd, 0.036, 0.046, 0.0225), 0.02);
      d = sc(d, ell(x, y, z, 0.036, 0.0635, 0.107, 0.0185, 0.0115, 0.02), 0.01);
      d = su(d, ell(x, y, z, 0, 0.034, 0.099, 0.021, 0.0165, 0.0175), 0.013);                         // breite Nase
      d = su(d, sph(x, y, z, 0.0155, 0.0275, 0.1, 0.0092), 0.008);
      d = sc(d, ell(x, y, z, 0.0105, 0.0215, 0.111, 0.0048, 0.0042, 0.007), 0.003);
      d = su(d, sph(x, y, z, E.c[0], E.c[1], E.c[2], E.r - 0.0004), 0.005);
      d += 0.0012 * noise(x * 70, y * 70, z * 70);
      return neck(d, x, y, z, 0.066, 0.04);
    };
    return { f, C: [0, 0.042, 0], bottom: -0.1, E, F, jaw: [0, 0.03, 0.002], eye: E.c, mouthY: -0.002, top: 0.18 };
  },
  head(mold, S, W, at, k, look) {
    const put = putter(at, k), [c1, c2, gl] = look.skin, m = M.hide, skin = (p) => { const b = 0.5 + 0.5 * noise(p[0] * 26, p[1] * 26 + 3, p[2] * 26); return blend(c1, c2, 0.75 * b * b + 0.25 * ss(0.05, 0.12, p[1])); };
    headMesh(mold, S, at, k, { w: jawBlend(W, 0), m, col: (p, n, occ) => skin(p).map((x) => x * mix(1, occ, 1)) });
    mold.both(() => {
      eye(mold, { ...S.E, skin: shade(c2, 0.9), iris: gl, lidMat: m }, { put });
      const P = [[[0.5, 0.72, 0.62], 0.03, 0.02], [[0.62, 0.95, 0.12], 0.033, 0.025], [[0.72, 0.85, -0.5], 0.032, 0.026], [[0.95, 0.42, -0.35], 0.026, 0.024], [[0.84, 0.02, 0.45], 0.016, 0.012], [[0.8, -0.2, 0.42], 0.018, 0.011]]; for (const [d, a, b] of P.slice(look.hat ? 3 : 0)) plate(mold, S, put, d, a, b, 0.0075, { col: c2 });
      for (let i = 0; i < 3; i++) { const p = cast(S, norm([0.42 + i * 0.16, -0.6 - i * 0.02, 0.82 - i * 0.22])); tendril(mold, [add(p, [0, 0.004, -0.006]), add(p, [0.002, -0.008, 0.003]), add(p, [0.004, -0.022 + i * 0.004, 0.004])].map(put), (v) => 0.0072 * k * (1 - v * 0.75), { w: 'jaw', m, col: shade(c2, 0.85), seg: 7 }); }
      tendril(mold, [[0.021, -0.012, 0.094], [0.0235, 0.0, 0.1025], [0.0245, 0.0135, 0.1035]].map(put), (v) => 0.0046 * k * (1 - 0.88 * v), { w: 'jaw', m: M.gloss, col: 0xe2d6b4, seg: 7 });    // Hauer
      const e = [0.088, 0.058, -0.006]; mold.grid(10, 4, (u, v) => { const a = u * TAU, r = [0.017, 0.0175, 0.0135, 0.006, 0][Math.round(v * 4)], o = [-0.006, 0.0045, 0.005, 0.001, -0.002][Math.round(v * 4)]; return put([e[0] + o, e[1] + Math.sin(a) * r * 1.15, e[2] + Math.cos(a) * r * 0.8]); }, { w: 'head', m, col: (p, u, v) => shade(c1, 1 - 0.55 * v) });
    });
    if (!look.hat) { for (const [d, a, b, h] of [[[0, 0.72, 0.8], 0.024, 0.024, 0.0085], [[0, 1, 0.22], 0.027, 0.029, 0.01], [[0, 0.9, -0.45], 0.026, 0.028, 0.0095], [[0, 0.45, -1], 0.025, 0.028, 0.008]]) plate(mold, S, put, d, a, b, h, { col: shade(c2, 1.12) }); }
    mouth(mold, S, { y: S.mouthY, w: 0.034, up: 0.0045, low: 0.0065, full: 0.0028, smile: 0.002, bow: 0, col: shade(c2, 0.62), gloss: 0.6 }, put, c1);
    return skin;
  },
};

/* ---------- Aviren ---------- */
const aviren = {
  name: 'Aviren', size: [1.86, 2.0], skinM: M.fur, handM: M.hide, handCol: 0x4a423c, body: { arms: 0.86, legs: 0.86, neck: 1.0 }, rig: { neckLen: 0.132, headScale: 1.14 }, hand: { n: 3, size: 1.12, claw: 0x2a2622, thick: 0.9 },
  skins: [[0x3a6fa8, 0xe8dcc0, 0xffb03a], [0xb0542f, 0xf0d8a8, 0xffd23a], [0x4a7a4a, 0xe4e0b0, 0xff8a3a], [0x5a4a7a, 0xd8c8dc, 0xffc04a], [0xc8c4b8, 0x4a4440, 0xff6a3a]],
  hat: { y: 0.118, w: 0.076, d: 0.09, z: -0.012, top: 0.178 },
  shape(F) {
    const E = { c: [0.0335, 0.0835, 0.0525], r: 0.0195 + 0.001 * (F.eye || 0), yaw: 0.36, up: 0.44, low: 0.4, wide: 0.92, tilt: 0.06, size: 0.66, dark: 0.9, fold: 0.34, lash: 0x14100c, lashUp: 0.05 };
    const f = (x, y, z) => {
      let d = ell(x, y, z, 0, 0.103, -0.012, 0.071, 0.0735, 0.086);
      d = su(d, ell(x, y, z, 0, 0.05, 0.02, 0.054, 0.054, 0.05), 0.04);
      d = su(d, ell(x, y, z, 0, 0.052, 0.062, 0.027, 0.026, 0.028), 0.024);                           // Schnabelansatz
      d = su(d, cap(x, y, z, 0.012, 0.113, 0.062, 0.049, 0.11, 0.04, 0.0095), 0.016);
      d = sc(d, sph(x, y, z, E.c[0] + 0.003, E.c[1], 0.084, 0.0185), 0.012);
      d = su(d, sph(x, y, z, E.c[0], E.c[1], E.c[2], E.r - 0.0004), 0.005);
      return neck(d, x, y, z, 0.041 + 0.004 * (1 - (F.fem || 0)), 0.03);
    };
    return { f, C: [0, 0.055, 0], bottom: -0.15, E, F, jaw: [0, 0.045, 0.02], eye: E.c, mouthY: 0.036, top: 0.176 };
  },
  head(mold, S, W, at, k, look) {
    const put = putter(at, k), [c1, c2, bk] = look.skin, m = M.feather, skin = (p) => { const face = ss(0.02, 0.06, p[2]) * ss(0.125, 0.085, p[1]), thr = ss(0.03, -0.03, p[1]) * ss(-0.01, 0.03, p[2]), band = Math.exp(-(((p[1] - 0.105 - 0.25 * Math.max(0, p[2] - 0.05)) / 0.012) ** 2)) * ss(0.0, 0.04, p[2]); return blend(blend(c1, c2, Math.max(face, thr) * 0.9), shade(c1, 0.35), band * 0.8); };
    headMesh(mold, S, at, k, { w: W.headskin, m: M.fur, col: (p, n, occ) => skin(p).map((x) => x * mix(1, occ, 0.9)) });
    mold.both(() => eye(mold, { ...S.E, skin: shade(blend(c2, 0x3a3434, 0.55), 0.9), iris: bk, lidMat: M.hide }, { put }));
    // Schnabel: oben und unten, weich gerundet, oben über unten greifend
    const beak = (up, w) => mold.grid(20, 12, (u, v) => { const a = u * TAU, t = v, z = mix(0.05, up ? 0.137 : 0.123, t), r = (1 - t) ** 0.55, x = (up ? 0.0255 : 0.0225) * r * (1 - 0.25 * t), c = Math.sin(a), yc = up ? 0.052 - 0.012 * t * t : 0.041 - 0.004 * t, h = c > 0 ? (up ? 0.023 : 0.004) : (up ? 0.0045 : 0.0145), y = yc + c * h * r - (up ? 0.01 * t ** 3 : 0) - (up ? 0.0035 * Math.abs(Math.cos(a)) * t : 0); return put([Math.cos(a) * x, y, z]); }, { w, m: [0.38, 0, 0, PAT.plain], col: (p, u, v) => blend(shade(bk, 0.8), 0x2a2018, 0.75 * ss(0.55, 1, v) + (up && Math.sin(u * TAU) < -0.2 ? 0.4 : 0)) });
    beak(true, 'head'); beak(false, 'jaw');
    mold.both(() => mold.grid(6, 3, (u, v) => { const a = u * TAU, r = [0.0026, 0.0022, 0.0012, 0][Math.round(v * 3)]; return put([0.0125 + [0.004, 0.0032, 0.0018, 0.001][Math.round(v * 3)], 0.0615 + Math.sin(a) * r * 0.8, 0.082 + Math.cos(a) * r * 2]); }, { w: 'head', m: M.matte, col: 0x1a120c, flip: null }));
    const n = look.hat ? 0 : 9; for (let i = 0; i < n; i++) { const t = i / (n - 1), a = mix(-0.25, 1.5, t), s = (i % 2 ? 1 : -1) * 0.006, p = cast(S, norm([s * 3, Math.cos(a), -Math.sin(a) + 0.05])), nn = nrm(S, p), L = (0.075 + 0.075 * Math.sin((t * 0.75 + 0.2) * Math.PI)) * (look.crest ?? 1); blade(mold, put(add(p, nn, -0.006)), [s * 9, nn[1] * 0.75 + 0.25, nn[2] - 0.75], [0.35, 0.5, 0.1].map((x, q) => (q === 0 ? 0.2 : q === 1 ? 0.8 : 0.6)), L * k, 0.0125 * k, { m, col: (q, u, v) => (v > 0.72 ? rgb(bk) : blend(c1, shade(c1, 0.55), 0.5 + 0.5 * Math.sin(v * 14))), droop: 0.22, thk: 0.0028, uvy: 7 }); }
    mold.both(() => { for (let i = 0; i < 4; i++) { const p = cast(S, norm([0.95, 0.05 - i * 0.12, -0.15 - i * 0.12])), nn = nrm(S, p); blade(mold, put(add(p, nn, -0.003)), [nn[0] * 0.45, -0.55, -0.75], [0.2, 0.7, -0.6], 0.05 * k, 0.0105 * k, { m, col: (q, u, v) => blend(c1, c2, 0.3 + 0.4 * v), thk: 0.002, uvy: 4 }); } });
    return skin;
  },
};

/* ---------- Fennu ---------- */
const fennu = {
  name: 'Fennu', size: [1.22, 1.38], skinM: M.fur, handSkin: 2, tail: true, body: { arms: 1.12, legs: 1.1, fat: 0.35, neck: 1.4, sw: 0.168 }, rig: { neckLen: 0.082, headScale: 1.42 }, hand: { n: 3, size: 1.2, thick: 1.2, claw: 0x2a2420 },
  skins: [[0xc2783c, 0xf2e2c8, 0x3a2418], [0x8a8078, 0xf0ece4, 0x2c2a2c], [0xe0c08a, 0xfff6e4, 0x6a4426], [0x5a3a28, 0xd8b890, 0x22140e], [0xd8d4d0, 0xffffff, 0x4a5a72]],
  hat: { y: 0.128, w: 0.07, d: 0.082, z: -0.004, top: 0.168, small: true },
  shape(F) {
    const E = { c: [0.0355, 0.0705, 0.0555], r: 0.0205 + 0.001 * (F.eye || 0), yaw: 0.24, up: 0.45, low: 0.4, wide: 0.95, tilt: 0.12, size: 0.74, dark: 0.55, fold: 0.34, lash: 0x120c0a, lashUp: 0.07, lashLen: 0.002 };
    const f = (x, y, z) => {
      let d = ell(x, y, z, 0, 0.0865, -0.008, 0.0835, 0.079, 0.083);
      d = su(d, sph(x, y, z, 0.043, 0.03, 0.018, 0.0385), 0.035);                                      // Pausbacken
      d = su(d, ell(x, y, z, 0, 0.034, 0.066, 0.0285, 0.0235, 0.0345), 0.026);                          // Schnauze
      d = su(d, sph(x, y, z, 0.0125, 0.0275, 0.0895, 0.0125), 0.01);
      d = su(d, ell(x, y, z, 0, 0.01, 0.062, 0.022, 0.0165, 0.026), 0.016);
      d = sc(d, cap(x, y, z, 0, 0.036, 0.112, 0, 0.02, 0.107, 0.0014), 0.005);
      d = sc(d, sph(x, y, z, E.c[0] + 0.002, E.c[1], 0.09, 0.0185), 0.014);
      d = su(d, sph(x, y, z, E.c[0], E.c[1], E.c[2], E.r - 0.0005), 0.006);
      return neck(d, x, y, z, 0.05, 0.045);
    };
    return { f, C: [0, 0.05, 0], bottom: -0.075, E, F, jaw: [0, 0.03, 0.01], eye: E.c, mouthY: 0.0145, top: 0.166 };
  },
  head(mold, S, W, at, k, look) {
    const put = putter(at, k), [c1, c2, c3] = look.skin, m = M.fur, mk = look.mark ?? 0;
    const skin = (p) => {
      const x = Math.abs(p[0]), light = Math.max(ss(0.045, 0.02, p[1]) * ss(0.0, 0.03, p[2]), ss(0.062, 0.075, p[2]) * ss(0.055, 0.04, p[1]), Math.exp(-(((x - 0.024) / 0.012) ** 2) - (((p[1] - 0.108) / 0.012) ** 2)) * ss(0.03, 0.05, p[2]));
      const mask = Math.exp(-(((x - 0.04) / 0.021) ** 2) - (((p[1] - 0.069 - (x - 0.04) * 0.5) / 0.017) ** 2)) * ss(0.02, 0.04, p[2]) * (mk % 2 ? 1 : 0.85), stripe = mk > 0 ? Math.exp(-((x / 0.0085) ** 2)) * ss(0.075, 0.1, p[1]) : 0;
      return blend(blend(c1, c2, light), c3, clamp(ss(0.25, 0.65, mask) * 0.92 + stripe * 0.85));
    };
    headMesh(mold, S, at, k, { w: jawBlend(W, 0.012), m, col: (p, n, occ) => skin(p).map((x) => x * mix(1, occ, 0.85)) });
    mold.both(() => {
      eye(mold, { ...S.E, skin: shade(c3, 0.9), iris: look.iris ?? 0xb06a1c, lidMat: m }, { put });
      const eL = (look.ear ?? 1) * 0.115, base = [0.047, 0.128, -0.012], d = norm([0.62, 0.86, -0.08]), s = norm([0.72, -0.5, 0.36]), n = cross(s, d);   // grosse Ohren: Schale mit hellem Inneren
      mold.grid(18, 14, (u, v) => { const a = u * TAU, c = Math.cos(a), sn = Math.sin(a), w = 0.041 * Math.sin(Math.min(1, v * 0.86 + 0.16) * Math.PI) ** 0.62 * (v > 0.97 ? 0.3 : 1), cup = 0.016 * (1 - c * c) * Math.sin(Math.min(1, v + 0.2) * Math.PI) ** 0.5, t = sn > 0 ? 0.0055 - cup * 1.25 : -0.0055 - cup * 0.55; const q = add(add(add(base, d, eL * v), s, c * w), n, (sn > 0 ? 1 : -1) * Math.abs(sn) * 0.0055 - cup * (sn > 0 ? 1.1 : 0.7) + 0.012 * v * v); void t; return put(q); },
        { w: 'head', m, flip: null, col: (p, u, v) => { const inner = Math.sin(u * TAU) > 0.15; return inner ? blend(c2, 0xc07a70, 0.45 * ss(0.95, 0.4, v)) : v > 0.74 ? rgb(c3) : rgb(c1); } });
      for (let i = 0; i < 26; i++) {                                                                      // Backenfell und Ohrbüschel
        const t = i / 25, a = mix(0.95, 2.0, (i * 0.618) % 1), y = mix(0.052, -0.012, t), p = cast(S, norm([Math.sin(a), (y - S.C[1]) / 0.08, Math.cos(a)])), nn = nrm(S, p), path = [], up = []; let q = add(p, nn, -0.004), dd = norm(add(nn, [0.25, -0.75 - 0.35 * t, -0.35])); for (let j = 0; j <= 4; j++) { path.push(put(q)); up.push(nn); q = add(q, dd, 0.0095); dd = norm([dd[0] * 0.95, dd[1] - 0.16, dd[2]]); }
        mold.lock(path, up, (v) => 0.0098 * k * (0.5 + 0.5 * ss(0, 0.3, v)) * (1 - v ** 2) + 0.0002, (v) => 0.003 * k * (1 - v), { w: 'head', col: (z, u, v) => shade(blend(skin(p), c2, 0.5 * v), 0.92), m, seg: 5 });
      }
      for (let i = 0; i < 3; i++) tendril(mold, [[0.02, 0.026 - i * 0.0045, 0.092], [0.04, 0.028 - i * 0.008, 0.09], [0.062, 0.022 - i * 0.012, 0.078]].map(put), (v) => 0.0006 * k * (1 - 0.8 * v), { w: 'head', m: M.gloss, col: 0xf4ece0, seg: 3, k: 2 });
    });
    if (!look.hat) for (let i = 0; i < 12; i++) { const t = i / 11, p = cast(S, norm([(((i * 7) % 5) - 2) * 0.09, 1, 0.55 - t * 0.9])), nn = nrm(S, p), path = [], up = []; let q = add(p, nn, -0.003), dd = norm(add(nn, [0, -0.25, -1.1])); for (let j = 0; j <= 4; j++) { path.push(put(q)); up.push([0, 0.6, 0.8]); q = add(q, dd, 0.0105); dd = norm([dd[0], dd[1] - 0.12, dd[2] - 0.1]); } mold.lock(path, up, (v) => 0.0085 * k * (1 - v * v) + 0.0002, (v) => 0.004 * k * (1 - v), { w: 'head', col: (z, u, v) => blend(c1, c3, mk > 0 ? 0.8 : 0.3 * v), m, seg: 5 }); }
    mold.grid(14, 8, (u, v) => { const a = u * TAU, t = v * Math.PI, w = 0.0118 * (1 + 0.2 * Math.cos(t)); return put([Math.cos(a) * Math.sin(t) * w, 0.0455 + Math.cos(t) * 0.0082, 0.0985 + Math.sin(a) * Math.sin(t) * 0.0085]); }, { w: 'head', m: [0.22, 0, 0, PAT.wet], col: 0x17120f });
    mouth(mold, S, { y: S.mouthY, w: 0.0195, up: 0.0022, low: 0.0032, full: 0.0012, smile: 0.0065, bow: -0.002, col: 0x3a1e1a, gloss: 0.4 }, put, c2);
    return skin;
  },
};

/* ---------- Lumari ---------- */
const lumari = {
  name: 'Lumari', size: [1.7, 1.86], skinM: M.skin, body: { arms: 0.88, legs: 0.92, neck: 0.92 }, rig: { neckLen: 0.108 }, hand: { n: 4, size: 1.1, thick: 0.85 },
  skins: [[0x9a78c8, 0xe8b8d8, 0xb0f0ff], [0xc87aa0, 0xf4d0c8, 0xffe0a0], [0x6a86d0, 0xc8d0f4, 0xffa8f0], [0xd8b0c8, 0xf4e4ec, 0x9affd8], [0x5a5a9a, 0xb0a0d8, 0x7ae0ff]],
  hat: { y: 0.124, w: 0.076, d: 0.098, z: -0.014, top: 0.2 },
  shape(F) {
    const fm = F.fem ?? 0.5, E = { c: [0.0345, 0.068, 0.0665], r: 0.0185 + 0.0008 * (F.eye || 0), yaw: 0.26, up: 0.44, low: 0.34, wide: 1.06, tilt: 0.24, size: 0.72, dark: 1, glow: 0.55, fold: 0.34, lash: 0x1a1024, lashUp: 0.05 };
    const f = (x, y, z) => {
      let d = ell(x, y, z, 0, 0.108, -0.022, 0.0735, 0.088, 0.096);                                    // hoher, nach hinten gezogener Schädel
      d = su(d, ell(x, y, z, 0, 0.12, 0.012, 0.055, 0.055, 0.064), 0.035);
      d = su(d, ell(x, y, z, 0, 0.042, 0.024, 0.054, 0.062, 0.058), 0.035);
      d = su(d, cap(x, y, z, 0.036, 0.008, 0.02, 0.007, -0.029, 0.067, 0.0155), 0.03);
      d = su(d, ell(x, y, z, 0, 0.004, 0.056, 0.026, 0.032, 0.033), 0.022);
      d = su(d, sph(x, y, z, 0.043, 0.041, 0.045, 0.0185), 0.024);
      d = su(d, cap(x, y, z, 0, 0.075, 0.0835, 0, 0.036, 0.0945, 0.0052, 0.0066), 0.014);              // zarte Nase
      d = sc(d, sph(x, y, z, 0.0038, 0.0305, 0.1005, 0.0016), 0.002);
      d = sc(d, sph(x, y, z, E.c[0] + 0.003, E.c[1], 0.0975, 0.0195), 0.014);
      d = su(d, sph(x, y, z, E.c[0], E.c[1], E.c[2], E.r - 0.0004), 0.005);
      return neck(d, x, y, z, 0.04 + 0.006 * (1 - fm));
    };
    return { f, C: [0, 0.045, 0], bottom: -0.11, E, F, jaw: [0, 0.03, 0.002], eye: E.c, mouthY: 0.0005, top: 0.196 };
  },
  head(mold, S, W, at, k, look) {
    const put = putter(at, k), [c1, c2, gl] = look.skin, dots = (p) => { const q = noise(p[0] * 210, p[1] * 210 + look.seed, p[2] * 210), x = Math.abs(p[0]); return ss(0.56, 0.7, q) * (Math.exp(-(((x - 0.047) / 0.014) ** 2) - (((p[1] - 0.045) / 0.014) ** 2)) + ss(0.115, 0.135, p[1]) * 0.9) * ss(-0.02, 0.03, p[2]); };
    const skin = (p) => { const f = ss(-0.02, 0.07, p[2]) * ss(0.15, 0.06, p[1]); return blend(blend(c1, shade(c1, 0.6), 0.5 * ss(0.0, -0.08, p[2])), c2, 0.75 * f + 0.12 * noise(p[0] * 20, p[1] * 20, p[2] * 20)); };
    headMesh(mold, S, at, k, { w: jawBlend(W), m: (p) => [0.36, 0.06, dots(p) * 1.6, PAT.skin], col: (p, n, occ) => { const c = blend(skin(p), c1, 0.55 * (1 - clamp(n[2]))), d = dots(p); return blend(c, gl, d).map((x) => x * mix(1, occ, 0.75)); } });
    mold.both(() => { eye(mold, { ...S.E, skin: shade(blend(c1, c2, 0.4), 0.9), iris: gl }, { put }); for (let i = 0; i < 2; i++) { const p = cast(S, norm([0.98, 0.22 - i * 0.2, -0.05 - i * 0.05])); blade(mold, put(add(p, [-0.004, 0, 0])), [0.55, 0.45, -0.9], [0.1, 0.8, 0.4], (0.046 - i * 0.012) * k, 0.0085 * k, { m: [0.36, 0.06, 0.05, PAT.skin], col: (q, u, v) => blend(c2, c1, v), thk: 0.0026 }); } });
    const R = [[0.35, 0.95], [0.95, 0.98], [1.6, 0.95], [2.3, 0.9], [0.7, 0.62], [1.35, 0.6], [2.1, 0.6]], long = look.long ?? 1;      // Kopfranken
    mold.both(() => R.forEach(([a, h], i) => {
      if (look.hat && h < 0.7) return; const az = Math.PI - (2.75 - a) * 0.56, d = norm([Math.sin(az), look.hat ? 0.35 : mix(1.15, 0.5, h), Math.cos(az)]), p = cast(S, d), nn = nrm(S, p), L = (0.3 - 0.05 * (i % 3)) * long, pts = [add(p, nn, -0.006)]; let q = p, v = norm(add(nn, [0, -0.35, -1.25], 1)), off = 0.014 + 0.007 * (i % 2);
      for (let j = 1; j <= 7; j++) { q = add(q, v, L / 7); const s = S.f(Math.abs(q[0]), q[1], q[2]); if (s < off) q = add(q, nrm(S, q), off - s); else if (q[1] > 0.02) q = add(q, nrm(S, q), (off - s) * 0.4); if (q[1] < -0.09) { const bz = -0.085 - (Math.abs(q[0]) < 0.1 ? 0.02 : 0); if (q[2] > bz) q = [q[0], q[1], mix(q[2], bz, 0.6)]; } v = norm([v[0] * 0.72 + 0.05 * Math.sin(j * 1.3 + i), v[1] - 0.6, v[2] * 0.72 - 0.03]); pts.push(q); }
      tendril(mold, pts.map(put), (t) => (0.0112 - 0.0012 * (i % 2)) * k * (0.75 + 0.35 * Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5) - 0.58 * t) * Math.sqrt(Math.max(0.0, 1 - Math.max(0, (t - 0.93) / 0.07) ** 2)), { w: W.hair, m: (z, u, t) => [0.36, 0.06, 2.0 * ss(0.8, 0.97, t) + 0.25 * ss(0.6, 0.75, Math.sin(t * 40)) * ss(0.1, 0.3, t), PAT.skin], col: (z, u, t) => blend(blend(c1, c2, 0.35 + 0.35 * Math.sin(t * 22)), gl, ss(0.76, 0.93, t)), seg: 8, k: 3 });
    }));
    mouth(mold, S, { y: S.mouthY, w: 0.021, up: 0.0052, low: 0.0066, full: 0.003, smile: 0.004, col: shade(blend(c1, 0x8a2a5a, 0.35), 0.8), gloss: 0.28 }, put, c2);
    return skin;
  },
};

export const SPECIES = {
  mensch: { name: 'Mensch', size: [1.58, 1.95], body: {}, rig: { headScale: 1.09 }, hand: { n: 4 }, hat: { y: 0.117, w: 0.081, d: 0.1, z: -0.0125, top: 0.185 }, shape: humanShape, head: (mold, S, W, at, k, look) => { humanHead(mold, S, W, at, k, look); return () => rgb(look.skin); },
    skins: [0xf0c8ac, 0xe6b796, 0xdba684, 0xc88a62, 0xa86c46, 0x8a5a3c, 0x6a4028, 0x4e2f1e] },
  nerai, korrun, aviren, fennu, lumari,
};
export { front };
