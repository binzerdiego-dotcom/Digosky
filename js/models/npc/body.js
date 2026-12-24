/* Körper der NPCs (Prompt 19a): Querschnitte von Rumpf, Armen und Beinen als Kurven über die Höhe (Mann, Frau und alles
   dazwischen; dazu Muskeln und Bauch). Kleidung liegt später als Hülle mit Abstand auf denselben Formen (clothes.js).
   Winkel a überall gleich: 0 = vorn (+z), π/2 = links (+x), π = hinten. Hände haben Finger mit Gelenken. */
import { curve, mix, ss, clamp, blend, shade, noise, M } from './rig.js';

/* Rumpf: Höhe → [halbe Breite, Tiefe vorn, Tiefe hinten] */
const TORSO_M = [[0.8, 0.028, 0.03, 0.036], [0.84, 0.1, 0.066, 0.078], [0.88, 0.14, 0.083, 0.1], [0.94, 0.166, 0.099, 0.121], [1.0, 0.16, 0.101, 0.106], [1.08, 0.148, 0.102, 0.088], [1.14, 0.147, 0.104, 0.085], [1.22, 0.158, 0.112, 0.098],
  [1.3, 0.168, 0.12, 0.112], [1.36, 0.17, 0.115, 0.115], [1.41, 0.169, 0.1, 0.114], [1.44, 0.156, 0.08, 0.105], [1.465, 0.122, 0.058, 0.096], [1.485, 0.083, 0.043, 0.088], [1.505, 0.059, 0.032, 0.081], [1.525, 0.0535, 0.0285, 0.078], [1.6, 0.053, 0.028, 0.077]];
const TORSO_F = [[0.8, 0.028, 0.03, 0.036], [0.84, 0.1, 0.062, 0.08], [0.88, 0.142, 0.08, 0.104], [0.94, 0.172, 0.093, 0.124], [1.0, 0.162, 0.092, 0.104], [1.08, 0.127, 0.086, 0.078], [1.14, 0.121, 0.085, 0.075], [1.22, 0.134, 0.095, 0.087],
  [1.3, 0.146, 0.103, 0.096], [1.36, 0.147, 0.1, 0.1], [1.41, 0.146, 0.084, 0.1], [1.44, 0.133, 0.066, 0.092], [1.465, 0.102, 0.046, 0.084], [1.485, 0.069, 0.033, 0.077], [1.505, 0.049, 0.0235, 0.0715], [1.525, 0.0445, 0.02, 0.069], [1.6, 0.044, 0.0195, 0.0685]];
/* Arm: Höhe → [Radius quer (x), Radius vorn/hinten (z)] */
const ARM = [[0.86, 0.018, 0.03], [0.905, 0.0205, 0.0275], [0.95, 0.027, 0.03], [1.03, 0.036, 0.037], [1.1, 0.0405, 0.0425], [1.158, 0.0385, 0.042], [1.22, 0.042, 0.046], [1.3, 0.046, 0.052], [1.36, 0.0495, 0.056], [1.4, 0.05, 0.057], [1.43, 0.0455, 0.053], [1.452, 0.036, 0.044], [1.466, 0.023, 0.031], [1.474, 0.0, 0.0]];
/* Bein: Höhe → [x-Radius, vorn, hinten] */
const LEG = [[0.05, 0.034, 0.04, 0.045], [0.1, 0.034, 0.036, 0.044], [0.18, 0.038, 0.037, 0.046], [0.28, 0.048, 0.043, 0.062], [0.38, 0.055, 0.047, 0.072], [0.46, 0.053, 0.05, 0.058], [0.505, 0.054, 0.056, 0.052], [0.6, 0.064, 0.064, 0.06], [0.7, 0.074, 0.074, 0.07], [0.8, 0.083, 0.085, 0.086], [0.88, 0.0855, 0.093, 0.106], [0.93, 0.082, 0.097, 0.116], [0.98, 0.07, 0.085, 0.09]];

const E = 0.82, pw = (x) => Math.sign(x) * Math.pow(Math.abs(x), E);
export function makeBody(o = {}) {
  const { fem = 0, muscle = 0, fat = 0, sw = mix(0.17, 0.153, o.fem || 0), legs = 1, arms = 1, neck = 1 } = o;
  const T = [1, 2, 3].map((k) => curve(TORSO_M.map((r, i) => [r[0], mix(r[k], TORSO_F[i][k], fem)]))), A = [1, 2].map((k) => curve(ARM.map((r) => [r[0], r[k]]))), L = [1, 2, 3].map((k) => curve(LEG.map((r) => [r[0], r[k]])));
  const wide = sw - mix(0.17, 0.153, fem), armK = arms * mix(1, 0.84, fem) * (1 + 0.14 * muscle + 0.1 * fat), legK = legs * mix(1, 0.97, fem) * (1 + 0.07 * muscle + 0.1 * fat);
  const dims = (y) => {
    const up = ss(1.12, 1.3, y) * ss(1.5, 1.4, y), bel = Math.exp(-(((y - 1.07) / 0.13) ** 2)), nk = mix(1, neck, ss(1.47, 1.5, y));
    return [(T[0](y) + up * (wide * 0.85 + 0.008 * muscle) + bel * 0.045 * fat + 0.012 * fat * ss(0.8, 0.9, y) * ss(1.4, 1.2, y)) * nk, (T[1](y) + up * (0.012 * muscle + wide * 0.25) + bel * 0.075 * fat) * nk, (T[2](y) + up * 0.008 * muscle + bel * 0.02 * fat) * nk];
  };
  const ring = (a, y) => {
    const [w, f, b] = dims(y), s = Math.sin(a), c = Math.cos(a), bust = fem * 0.016 * Math.exp(-(((y - 1.285) / 0.055) ** 2)) * Math.exp(-(((Math.abs(((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) - 0.48) / 0.46) ** 2));
    return [w * pw(s), y, (c > 0 ? f : b) * pw(c) + bust];
  };
  const out = (fn, a, y, off) => {
    const p = fn(a, y); if (!off) return p;
    const e = 0.02, h = 0.004, q = fn(a - e, y), r = fn(a + e, y), u = fn(a, y - h), v = fn(a, y + h);
    const tx = r[0] - q[0], tz = r[2] - q[2], l = Math.hypot(tx, tz) || 1; let nx = -tz / l, nz = tx / l; if (nx * Math.sin(a) + nz * Math.cos(a) < 0) { nx = -nx; nz = -nz; }
    const ny = clamp(-(nx * (v[0] - u[0]) + nz * (v[2] - u[2])) / (2 * h), -2.2, 2.2), k = off / Math.hypot(nx, ny, nz);
    return [p[0] + nx * k, p[1] + ny * k, p[2] + nz * k];
  };
  const armC = (y) => [sw - 0.052 * ss(1.38, 1.475, y) + 0.004 * ss(1.1, 0.95, y), -0.005 - 0.004 * ss(1.3, 1.4, y)];
  const legC = (y) => [0.092 - 0.006 * ss(0.8, 0.2, y) + (legK - 1) * 0.04, 0.002 - 0.01 * ss(0.5, 0.2, y)];
  return {
    fem, muscle, fat, sw, armK, legK, dims, neckW: dims(1.53)[0] + 0.0085, neckZ: -0.0245,
    torso: (a, y, off = 0) => out(ring, a, y, off),
    arm: (a, y, off = 0) => { const [x, z] = armC(y), dl = 1 + 0.12 * muscle * ss(1.3, 1.4, y); const rx = A[0](y) * armK * dl + off, rz = A[1](y) * armK * dl + off; return [x + rx * Math.sin(a), y, z + rz * Math.cos(a)]; },
    leg: (a, y, off = 0) => { const [x, z] = legC(y), c = Math.cos(a); return [x + (L[0](y) * legK + off) * Math.sin(a), y, z + ((c > 0 ? L[1] : L[2])(y) * legK + off) * c]; },
    armC, legC,
  };
}

/* Hand (links): Handfläche, Finger und Daumen. o: col, m, w (Gewichte Arm), n Finger, size, glove (dicker), claw (Krallen), web (Schwimmhäute) */
export function hand(mold, B, W, o) {
  const { col, m = M.skin, n = 4, size = 1, glove = 0, claw = 0, web = 0, thick = 1 } = o, k = size * mix(1, 0.88, B.fem), x0 = B.sw + 0.004, z0 = -0.004;
  const Y = (y) => 0.905 - (0.905 - y) * k, S = curve([[0.8, 0.0], [0.806, 0.011], [0.83, 0.0145], [0.86, 0.0165], [0.885, 0.0175], [0.92, 0.02], [0.94, 0.023]]), D = curve([[0.8, 0.03], [0.806, 0.041], [0.83, 0.0435], [0.86, 0.041], [0.885, 0.034], [0.92, 0.0275], [0.94, 0.028]]);
  const c0 = (p, v) => (typeof col === 'function' ? col(p, v) : col), knuckle = (p) => blend(c0(p, 0), shade(c0(p, 0), 0.7), 0.35);
  mold.grid(14, 9, (u, v) => { const a = u * Math.PI * 2, y = 0.94 - v * 0.14; return [x0 + Math.sin(a) * (S(y) * thick + glove) * k - 0.004 * ss(0.89, 0.83, y) * (Math.sin(a) < 0 ? 0.4 : 1), Y(y), z0 + Math.cos(a) * (D(y) * (n < 4 ? 0.94 : 1) + glove) * k]; }, { w: W.armL, m, col: c0 });
  const fr = (0.0083 * (n === 4 ? 1 : 1.32) + glove) * k * thick, span = 0.0315 * k;
  const finger = (P, r, w, L) => mold.grid(7, 7, (u, v, i, j) => {
    const q = v * (P.length - 1) * 0.999, a0 = Math.floor(q), t = q - a0, a = P[a0], b = P[a0 + 1], c = [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], an = u * Math.PI * 2;
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), tz = [-(d[2] * d[0]), -(d[2] * d[1]), l * l - d[2] * d[2]], l2 = Math.hypot(...tz), f = tz.map((x) => x / l2), s = [(d[1] * f[2] - d[2] * f[1]) / l, (d[2] * f[0] - d[0] * f[2]) / l, (d[0] * f[1] - d[1] * f[0]) / l];
    const rr = r * [1, 1.0, 0.93, 1.0, 0.9, 0.88, 0.7, 0.0][j], z = Math.cos(an) * rr, x = Math.sin(an) * rr; return [c[0] + f[0] * z + s[0] * x, c[1] + f[1] * z + s[1] * x, c[2] + f[2] * z + s[2] * x];
  }, { w, m, col: (p, u, v) => (Math.abs(v - 0.45) < 0.1 || v < 0.1 ? knuckle(p) : c0(p, v)) });
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0.5, z = z0 + mix(span, -span, t), len = (n === 4 ? [0.074, 0.083, 0.077, 0.06][i] : [0.08, 0.088, 0.076][i % 3]) * k, y1 = Y(0.815 + 0.004 * Math.sin(t * Math.PI)), fan = (0.5 - t) * 0.012;
    finger([[x0 - 0.002, y1, z], [x0 - 0.005, y1 - len * 0.42, z + fan * 0.5], [x0 - 0.011, y1 - len * 0.76, z + fan * 0.8], [x0 - 0.018, y1 - len, z + fan]], fr * (i === n - 1 && n === 4 ? 0.88 : 1), (p) => { const a = ss(y1 + 0.004, y1 - 0.012, p[1]), b = ss(y1 - len * 0.36, y1 - len * 0.5, p[1]); return [['haL', 1 - a], ['fiL', a * (1 - b)], ['tiL', a * b]]; }, len);
    if (claw) mold.grid(6, 3, (u, v) => { const a = u * 6.2832, r = fr * 0.75 * (1 - v * 0.98); return [x0 - 0.017 - v * 0.008 + Math.sin(a) * r, y1 - len * 0.97 - v * 0.016, z + fan + Math.cos(a) * r]; }, { w: 'tiL', m: M.gloss, col: claw });
    if (web && i < n - 1) mold.grid(4, 4, (u, v) => { const zz = mix(z, z0 + mix(span, -span, (i + 1) / (n - 1)), u); return [x0 - 0.004 - v * 0.003 + 0.001, y1 - v * len * (0.62 - 0.35 * Math.sin(u * Math.PI)), zz]; }, { wrap: false, w: 'fiL', m, col: web });
  }
  finger([[x0 - 0.004, Y(0.884), z0 + 0.026 * k], [x0 - 0.009, Y(0.856), z0 + 0.05 * k], [x0 - 0.015, Y(0.826), z0 + 0.06 * k], [x0 - 0.021, Y(0.802), z0 + 0.062 * k]], fr * 1.16, 'haL');
}

/* nackter Arm (Haut oder Fell) von y0 bis y1 (y0 unten), Bein ebenso */
export function bareArm(mold, B, W, o) { mold.grid(14, Math.round((o.y1 - 0.93) * 60), (u, v) => B.arm(u * Math.PI * 2, mix(o.y1, 0.93, v), o.off ?? 0), { w: W.armL, m: o.m || M.skin, col: o.col, uv: o.uv }); }
export function neckSkin(mold, B, W, o) {
  mold.grid(28, 9, (u, v) => { const a = u * Math.PI * 2, y = mix(o.y0 ?? 1.34, 1.53, v); return B.torso(a, y, mix(0.0035, -0.005, ss(1.495, 1.53, y))); }, { w: W.torso, m: o.m || M.skin, uv: o.uv, col: typeof o.col === 'function' ? o.col : blend(o.col, shade(o.col, 0.8), 0.25) });
}
export { noise };
