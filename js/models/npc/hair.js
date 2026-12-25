/* Frisuren und Bärte (Prompt 19a). Erst eine dünne Haarkappe über der Kopfhaut bis zum Haaransatz (nichts scheint
   durch), darauf Strähnen: jede wächst aus der Kopfhaut in Kämm-Richtung, fällt mit der Schwerkraft, weicht Kopf und
   Schultern aus und läuft spitz zu. Eine Frisur ist nur eine Beschreibung (STYLES): Kämm-Richtung, Länge, Fülle. */
import { castOut, normalOf, ell, cap, su, clamp, ss, mix, curve, shade, noise, M } from './sculpt.js';

const D = Math.PI / 180, norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const tangent = (d, n) => norm(add(d, n, -dot(d, n)));

/* Haaransatz: Höhe (Kopf-Rahmen) je Winkel (0 = vorn, 90 = Ohr, 180 = hinten) */
const LINE = [[0, 0.1475], [26, 0.146], [42, 0.133], [54, 0.112], [64, 0.082], [72, 0.052], [79, 0.05], [86, 0.09], [100, 0.093], [112, 0.06], [128, 0.018], [150, -0.008], [180, -0.014]];
const LINE_F = [[0, 0.15], [24, 0.147], [42, 0.13], [56, 0.106], [68, 0.078], [76, 0.062], [82, 0.078], [90, 0.092], [100, 0.093], [112, 0.06], [128, 0.02], [150, -0.002], [180, -0.008]];

/* Weg über die Kopfhaut: point(az, v) mit v = 0 am Wirbel … 1 am Haaransatz */
function scalp(S, fem, high = 0) {
  const line = curve((fem ? LINE_F : LINE).map(([a, y]) => [a, y + high * ss(40, 80, a)])), C = [0, 0.072, -0.01], N = 48, th = [];
  const dir = (az, t) => [Math.sin(t) * Math.sin(az), Math.cos(t), Math.sin(t) * Math.cos(az)];
  const hit = (d) => { const e = [Math.abs(d[0]), d[1], d[2]], r = castOut(S.f, C, e, S.bottom); return [d[0] * r, C[1] + d[1] * r, C[2] + d[2] * r]; };
  const edge = (i) => { const az = i / N * Math.PI, y = line(i / N * 180); let a = 0.2, b = 2.7; for (let k = 0; k < 11; k++) { const m = (a + b) / 2; if (hit(dir(az, m))[1] > y) a = m; else b = m; } return (a + b) / 2; };
  const lim = (az) => { const q = Math.abs(az) / Math.PI * N, i = Math.min(N - 1, Math.floor(q)); return mix(th[i] ??= edge(i), th[i + 1] ??= edge(i + 1), q - i); };
  return { hit, dir, lim, line, C, point: (az, v) => hit(dir(az, v * lim(az))) };
}
const nrm = (S, p) => { const n = normalOf(S.f, Math.abs(p[0]), p[1], p[2]); return p[0] < 0 ? [-n[0], n[1], n[2]] : n; };

/* Schultern und Rücken im Kopf-Rahmen (lange Haare legen sich darauf) */
const body = (x, y, z) => su(cap(x, y, z, 0, -0.19, -0.015, 0.17, -0.205, -0.015, 0.062), ell(x, y, z, 0, -0.33, -0.005, 0.17, 0.2, 0.115), 0.05);

/* Haarkappe. thick(p, v) = Dicke, bump = Unruhe der Oberfläche. pole = Richtung, auf die alle Strähnen zulaufen
   (Wirbel oben, Haargummi hinten, Nacken bei zurückgekämmtem Haar); der Rand ist immer der Haaransatz. */
function shell(mold, S, sk, put, w, col, o = {}) {
  const nu = Math.round((o.nu ?? 44) * mold.fine), nv = Math.round((o.nv ?? 15) * mold.fine), t = o.thick ?? (() => 0.006), ax = norm(o.pole || [0, 1, 0]);
  const e1 = [1, 0, 0], e2 = norm([ax[1] * 0 - ax[2] * 0, ax[2], -ax[1]]), inside = (p) => p[1] > sk.line(Math.atan2(Math.abs(p[0]), p[2]) / D);
  const dir = (u, th) => { const a = u * 2 * Math.PI, c = Math.cos(a) * Math.sin(th), s = Math.sin(a) * Math.sin(th), k = Math.cos(th); return [e1[0] * c + e2[0] * s + ax[0] * k, e1[1] * c + e2[1] * s + ax[1] * k, e1[2] * c + e2[2] * s + ax[2] * k]; };
  const lim = []; mold.prepare((function* () { for (let i = 0; i <= nu; i++) { if (i % 5 === 4) yield; let a0 = 0, a1 = 0.15; while (a1 < 3.05 && inside(sk.hit(dir(i / nu, a1)))) { a0 = a1; a1 += 0.15; } for (let k = 0; k < 8; k++) { const m = (a0 + a1) / 2; if (inside(sk.hit(dir(i / nu, m)))) a0 = m; else a1 = m; } lim.push(a0); } })());
  mold.grid(nu, nv, (u, v, i) => {
    const p = sk.hit(dir(u, Math.max(0.001, v * 1.03 * lim[i]))), n = nrm(S, p), g = o.groove ? o.groove * (noise(u * 34, v * 1.3, 2) + 0.5 * noise(u * 80, v * 2, 7)) * ss(0, 0.25, v) : 0;
    const e = (t(p, v) + g) * ss(1.0, o.soft ?? 0.86, v) - 0.0022 * ss(0.955, 1, v) + (o.bump ? o.bump * noise(p[0] * o.freq + 5, p[1] * o.freq, p[2] * o.freq) * ss(1, 0.8, v) : 0);
    return put(add(p, n, e));
  }, { w, m: o.m || M.hair, col: (p, u, v) => shade(col, (o.dark ?? 0.72) * (0.9 + 0.1 * v)), uv: (u, v) => [u * (o.uvw ?? 0.5), v * 1.4] });
}
/* Haar-Vorhang (Bob, lange Haare): viele Wege vom Scheitel über den Kopf bis zu den Spitzen, zu EINER geschlossenen Fläche
   verbunden (aussen und innen). Wege schmiegen sich an Kopf, Hals und Schultern. Darüber lose Strähnen, die über die
   Kante hinausreichen: Sie lösen Fläche und Spitzen auf. */
const bodyN = (q) => { const e = 0.003, f = (x, y, z) => body(Math.abs(x), y, z); return norm([f(q[0] + e, q[1], q[2]) - f(q[0] - e, q[1], q[2]), f(q[0], q[1] + e, q[2]) - f(q[0], q[1] - e, q[2]), f(q[0], q[1], q[2] + e) - f(q[0], q[1], q[2] - e)]); };
const curtain = (mold, ...a) => mold.prepare(curtainSteps(mold, ...a)), strands = (mold, ...a) => mold.prepare(strandSteps(mold, ...a));
function* curtainSteps(mold, S, put, w, col, rand, o) {
  const N = Math.round(44 * mold.fine), K = o.len > 0.33 ? 18 : 13, open = (o.open ?? 58) * D, paths = [], V = o.vol ?? 0.014;
  for (let i = 0; i <= N; i++) {
    const s = i / N * 2 - 1, k = 1 - Math.abs(s), az = mix(open, Math.PI, k) * (s < 0 ? 1 : -1), sg = s < 0 ? 1 : -1;           // s: von der linken Wange hinten herum zur rechten
    const top = [sg * 0.0015 + (o.part ?? 0) * ss(0.7, 0.3, k), 0, mix(0.074, -0.035, ss(0, 0.6, k))]; let y = 0.24; for (let j = 0; j < 30; j++) { const q = S.f(Math.abs(top[0]), y, top[2]); if (q < 0.0005) break; y -= q * 0.9; } top[1] = y;
    const L = o.len * (1 + 0.05 * noise(i * 0.7, 3, o.seed)) * (1 - (o.layer ?? 0.1) * (1 - ss(0, 0.3, k))), h = L / (K - 1), out = [Math.sin(az), 0, Math.cos(az)], P = []; let p = add(top, nrm(S, top), V * 0.55), d = norm([out[0], 0.1, out[2] * 0.6]);
    for (let j = 0; j < K; j++) {
      const t = j / (K - 1); P.push(p); let q = add(p, d, h); const f = S.f(Math.abs(q[0]), q[1], q[2]), flat = o.hat ? mix(0.3, 1, ss(0.12, 0.06, q[1])) : 1, want = V * flat * (0.7 + 0.4 * ss(0, 0.3, t) - 0.2 * ss(0.6, 1, t));
      if (f < want) q = add(q, nrm(S, q), want - f); else q = add(q, nrm(S, q), -(f - want) * 0.75 * ss(-0.05, 0.03, q[1]));      // liegt am Kopf an
      for (let r = 0; r < 2; r++) { const b = body(Math.abs(q[0]), q[1], q[2]); if (b < 0.016) q = add(q, bodyN(q), 0.016 - b); }
      d = norm(add(d, norm(add(q, p, -1)), 1.4)); const fall = 0.3 + 0.4 * ss(0.15, 0.5, t), low = ss(0.03, -0.05, q[1]); d = norm([d[0] * (1 - fall * 0.6) - q[0] * 2.2 * low, d[1] - fall, d[2] * (1 - fall * 0.6) - 0.05 * low]);
      if (o.wave) { const a = j * 1.5 + noise(i * 0.35, 1, 4) * 2.2, e = o.wave * ss(0.2, 0.55, t); q = add(add(q, [out[2], 0, -out[0]], Math.sin(a) * e), out, Math.cos(a) * e * 0.6); }
      p = q;
    }
    paths.push(P); if (i % 3 === 2) yield;
  }
  const cl = (i) => clamp(i, 0, N), dirN = (c, j) => {
    const p = paths[c][j], a = paths[cl(c - 1)][j], b = paths[cl(c + 1)][j], q = paths[c][Math.min(K - 1, j + 1)], r = paths[c][Math.max(0, j - 1)], x = add(b, a, -1), y = add(q, r, -1);
    const n = norm([x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]); return n[0] * p[0] + n[1] * 0.02 + n[2] * (p[2] + 0.02) < 0 ? [-n[0], -n[1], -n[2]] : n;
  };
  const NN = paths.map((P, c) => P.map((_, j) => dirN(c, j))), nu = 2 * N + 2;
  mold.grid(nu, K - 1, (u, v, i0, j) => {
    const i = i0 % nu, outer = i <= N, c = outer ? i : nu - 1 - i, n = NN[c][j], g = 0.0022 * noise(c * 0.8, j * 0.25, o.seed) * ss(0, 0.25, v), e = outer ? g : -(0.011 - 0.007 * ss(0.7, 1, v)) + g * 0.6;
    return put(add(paths[c][j], n, e));
  }, { w, m: M.hair, col: (p, u, v) => shade(col, (u * nu <= N + 0.5 ? 0.92 : 0.5) * (0.72 + 0.28 * ss(0, 0.5, v))), uv: (u, v) => [u * 0.9, v * (o.len * 6)] });
  const n1 = Math.round((o.locks ?? 60) * mold.fine);
  for (let i = 0; i < n1; i++) {
    const edge = i < 10, x = edge ? (i % 2 ? N - rand() * 2.2 : rand() * 2.2) : ((i * 0.618) % 1) * N, j0 = o.hat ? 4 + Math.floor(rand() * 3) : Math.floor(rand() * (edge ? 3 : 6)), c = Math.min(N - 1, Math.floor(x)), t = x - c, path = [], up = [], r = 0.0024 + 0.0035 * rand(), sw = (rand() - 0.5) * 0.02, m = K - 1 - j0;
    for (let j = j0; j < K; j++) { const a = paths[c][j], b = paths[c + 1][j], n = NN[c][j], q = (j - j0) / m, p = add([mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], n, r * ss(0, 0.2, q)); p[0] += n[2] * sw * q * q; p[2] -= n[0] * sw * q * q; path.push(put(p)); up.push(n); }
    const e = path[path.length - 1], f = path[path.length - 2], ex = 0.6 + rand() * 0.9; path.push([e[0] + (e[0] - f[0]) * ex, e[1] + (e[1] - f[1]) * ex, e[2] + (e[2] - f[2]) * ex]); up.push(up[up.length - 1]);
    const wd = (0.0062 + 0.0075 * rand()) * (o.len > 0.3 ? 1.15 : 1), tint = shade(col, 0.86 + 0.26 * rand());
    mold.lock(path, up, (q) => wd * (0.25 + 0.75 * ss(0, 0.3, q)) * (1 - 0.94 * q ** 3.2), (q) => 0.0028 * (0.3 + 0.7 * ss(0, 0.3, q)) * (1 - 0.9 * q * q), { w, seg: 4, col: (z, a, q) => shade(tint, 0.78 + 0.26 * ss(0, 0.5, q)), seed: rand() });
  }
}

/* Strähnen setzen: roots = [[az, v], …]; flow(p, n, az, v) → Richtung; Rest siehe STYLES */
function* strandSteps(mold, S, sk, put, w, col, rand, o) {
  let i = 0;
  for (const [az, v] of o.roots) {
    if (++i % 6 === 0) yield;
    const p0 = sk.point(az, v), n0 = nrm(S, p0), L = (typeof o.len === 'function' ? o.len(az, v, p0) : o.len) * (0.85 + 0.3 * rand()); if (L <= 0.002) continue;
    const steps = o.steps ?? 5, h = L / steps, off = o.off ?? 0.006, tint = shade(col, 0.9 + 0.22 * rand());
    let p = add(p0, n0, (o.root ?? 0.003)), d = norm(add(tangent(o.flow(p0, n0, az, v, rand), n0), n0, o.lift ?? 0.2));
    const path = [put(p)], up = [n0]; let phase = rand() * 6.28;
    for (let j = 1; j <= steps; j++) {
      const k = j / steps; let q = add(p, d, h); const x = Math.abs(q[0]);
      let s = S.f(x, q[1], q[2]), want = off * (0.85 + 0.3 * rand()) * (0.62 + 0.38 * ss(0, 0.4, k)) * (1 - 0.3 * k * (o.settle ?? 1)); if (q[1] < S.C[1] - 0.05) want = Math.max(want, 0.012);
      if (s < want) q = add(q, nrm(S, q), want - s);
      if (o.long) { const b = body(Math.abs(q[0]), q[1], q[2]); if (b < 0.012) { const e = 0.002, f = (a, b1, c) => body(Math.abs(a), b1, c), g = norm([f(q[0] + e, q[1], q[2]) - f(q[0] - e, q[1], q[2]), f(q[0], q[1] + e, q[2]) - f(q[0], q[1] - e, q[2]), f(q[0], q[1], q[2] + e) - f(q[0], q[1], q[2] - e)]); q = add(q, g, 0.012 - b); } }
      d = norm(add(d, norm(add(q, p, -1)), 0.9)); d = norm([d[0], d[1] - (o.grav ?? 0.2), d[2]]);
      if (o.guide) d = norm(add(d, o.guide(q, az, v, k), o.guideK ?? 0.6));
      if (o.wave) { phase += 1.5; d = norm(add(d, [Math.sin(phase) * o.wave, 0, Math.cos(phase * 0.9) * o.wave * 0.6], 1)); }
      p = q; path.push(put(p)); const nn = S.f(Math.abs(p[0]), p[1], p[2]) < 0.05 ? nrm(S, p) : norm([p[0], 0.1, p[2] - S.C[2]]); up.push(norm(add(nn, d, -dot(nn, d))));
    }
    const wd = (typeof o.wid === 'function' ? o.wid(az, v) : o.wid ?? 0.008) * (0.8 + 0.4 * rand()), tk = o.thk ?? 0.0025, tip = o.tip ?? 0.12;
    mold.lock(path, up, (t) => wd * (0.3 + 0.78 * ss(0, 0.32, t)) * Math.max(tip * (1 - t), 1 - Math.pow(t, o.sharp ?? 2.2)) + 0.0002, (t) => tk * (0.35 + 0.65 * ss(0, 0.3, t)) * (1 - 0.8 * t * t) + 0.0002,
      { w, seg: o.seg ?? 5, col: (q, a, t) => shade(tint, 0.78 + 0.32 * ss(0, 0.6, t)), seed: rand() });
  }
}
/* gleichmässig verteilte Wurzeln: n Stück, v zwischen v0 und v1, az von a0 bis a1 (Grad, beide Seiten) */
function spread(n, rand, o = {}) {
  const { v0 = 0.05, v1 = 0.98, a0 = 0, a1 = 180 } = o, out = [];
  for (let i = 0; i < n * 3 && out.length < n; i++) {
    const v = Math.sqrt(v0 * v0 + (v1 * v1 - v0 * v0) * ((i + 0.5) / n % 1)), az = ((i * 137.508) % 360) - 180 + (rand() - 0.5) * 9;
    if (Math.abs(az) >= a0 && Math.abs(az) <= a1) out.push([az * D, clamp(v + (rand() - 0.5) * 0.05, v0, v1)]);
  }
  return out.sort((a, b) => b[1] - a[1]);                         // unten zuerst: obere Strähnen liegen darüber
}
/* Röhre mit Flecht-Muster (Zöpfe) */
function braid(mold, path, r, col, w, turns = 9, uvS = 0) {
  mold.grid(8, (path.length - 1) * 5, (u, v) => {
    const q = v * (path.length - 1), i = Math.min(path.length - 2, Math.floor(q)), t = q - i, a = path[Math.max(0, i - 1)], b = path[i], c = path[i + 1], e = path[Math.min(path.length - 1, i + 2)];
    const cr = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t * t * t), p = [cr(0), cr(1), cr(2)];
    const dv = norm(add(c, b, -1)), s = norm([dv[1] * 0 - dv[2] * 1, dv[2] * 0.2 - 0, dv[0] * 1 - dv[1] * 0.2].map((x, k) => (k === 0 ? dv[1] - 0.2 * dv[2] : k === 1 ? -dv[0] : 0.2 * dv[0]) || 1e-5)), f = [dv[1] * s[2] - dv[2] * s[1], dv[2] * s[0] - dv[0] * s[2], dv[0] * s[1] - dv[1] * s[0]];
    const an = u * Math.PI * 2, rr = (typeof r === 'function' ? r(v) : r) * (0.8 + 0.28 * Math.abs(Math.sin(v * turns * Math.PI + (Math.cos(an) > 0 ? 0 : Math.PI / 2)))) * (v > 0.985 ? 0.35 : 1);
    return [p[0] + (s[0] * Math.cos(an) + f[0] * Math.sin(an)) * rr, p[1] + (s[1] * Math.cos(an) + f[1] * Math.sin(an)) * rr, p[2] + (s[2] * Math.cos(an) + f[2] * Math.sin(an)) * rr];
  }, { w, m: M.hair, col, uv: (u, v) => [uvS + u * 0.03 + Math.abs((v * turns) % 1 - 0.5) * 0.02, v * 3] });
}

/* ---------- Frisuren ---------- */
const DOWN = [0, -1, 0], side = (az) => Math.sign(Math.sin(az)) || 1;
export const STYLES = {
  glatze: () => {},
  stoppeln(c) { c.shell({ thick: () => 0.0022, soft: 0.93, m: M.fur, dark: 0.95 }); },
  kurz(c) {
    c.shell({ thick: (p, v) => 0.0045 + 0.006 * ss(0.1, 0.16, p[1]), pole: [0, 0.8, -0.6], groove: 0.0016, dark: 0.86, nu: 52, uvw: 0.6 });
    c.strands({ roots: c.spread(120, { v0: 0.05, v1: 0.97, a1: 60 }), flow: (p, n, az) => [0.3 * side(az), 0.1, 0.9], len: 0.03, lift: 0.24, wid: 0.0056, thk: 0.002, off: 0.0105, grav: 0.14, steps: 4, seg: 4 });
  },
  scheitel(c) {
    const pa = 32 * D * c.s;                                      // Scheitel links oder rechts
    c.shell({ thick: (p, v) => 0.006 + 0.005 * (1 - v), dark: 0.86, groove: 0.0014, nu: 52, uvw: 0.6 });
    c.strands({ roots: c.spread(70, { v0: 0.55, v1: 0.92, a0: 60 }), flow: () => [0, -1, -0.35], len: 0.024, lift: 0.08, wid: 0.006, off: 0.005, steps: 3, seg: 4 });
    c.strands({ roots: c.spread(130, { v0: 0.02, v1: 0.93, a1: 125 }), flow: (p, n, az) => { const s = Math.sin(az - pa) > 0 ? 1 : -1; return [s * 1, 0.25, Math.abs(az) < 60 * D ? 0.15 : -0.6]; }, len: (az, v) => (0.062 + 0.02 * (1 - v)) * (1 - 0.72 * ss(50 * D, 90 * D, Math.abs(az)) * ss(0.15, 0.7, v)), lift: 0.36, wid: 0.0085, thk: 0.0026, off: 0.0135, grav: 0.42, steps: 5 });
  },
  tolle(c) {                                                      // zurückgekämmt, vorn hoch
    c.shell({ thick: (p) => 0.006 + 0.021 * ss(0.115, 0.17, p[1]) * ss(-0.07, 0.045, p[2]) + 0.004 * ss(0.09, 0.13, p[1]), pole: [0, -0.35, -1], groove: 0.0032, dark: 0.92, nu: 56, nv: 22, soft: 0.93, uvw: 0.7 });
  },
  iro(c) {
    c.shell({ thick: () => 0.0018, soft: 0.93, m: M.fur, dark: 0.9 });
    const r = []; for (let i = 0; i < 74; i++) { const t = i / 73, a = t < 0.45 ? 0 : Math.PI; r.push([a + (c.rand() - 0.5) * 0.16 / Math.max(0.12, Math.abs(t - 0.45) * 1.8), t < 0.45 ? (0.45 - t) / 0.45 * 0.93 : (t - 0.45) / 0.55 * 0.8]); }
    c.strands({ roots: r, flow: () => [0, 1, -0.6], len: (a, v) => 0.075 - 0.02 * v, lift: 2.4, wid: 0.009, thk: 0.004, off: 0.004, grav: -0.02, steps: 4 });
  },
  locken(c) {
    c.shell({ thick: (p, v) => 0.012 + 0.008 * (1 - v), bump: 0.006, freq: 95, dark: 0.7 });
    c.strands({ roots: c.spread(190), flow: (p, n, az, v, r) => [r() - 0.5, r() - 0.7, r() - 0.5], len: (a, v) => 0.05, lift: 1.1, wid: 0.0062, thk: 0.004, off: 0.012, grav: 0.35, wave: 1.0, steps: 6, sharp: 5 });
  },
  afro(c) { c.shell({ thick: (p, v) => 0.05 + 0.014 * (1 - v), soft: 0.72, bump: 0.0075, freq: 70, m: M.fur, dark: 1.0, nu: 64, nv: 26 }); },
  bob(c) { c.curtain({ len: 0.24, vol: 0.014, open: 52, seed: 3, part: 0.018 * c.s }); },
  pony(c) {                                                       // Bob mit geradem Pony
    c.curtain({ len: 0.235, vol: 0.014, open: 60, seed: 8, locks: 46 });
    if (!c.hat) c.strands({ roots: c.spread(80, { v0: 0.25, v1: 0.92, a1: 58 }), flow: (p) => [p[0] * 5, -0.1, 1], len: (az, v) => 0.05 + 0.05 * (0.92 - v), lift: 0.3, wid: 0.0085, thk: 0.0024, off: 0.012, grav: 0.35, steps: 6, sharp: 6, seg: 4 });
  },
  lang(c, wave = 0) { c.curtain({ len: 0.48 * c.long, vol: 0.013, open: 54, seed: 5, wave, part: 0.012 * c.s, layer: 0.18, locks: 74 }); },
  wellen(c) { STYLES.lang(c, 0.0075); },
  zopf(c) {
    const T = [0, 0.118, -0.118];
    c.shell({ thick: (p) => 0.008 + 0.006 * ss(0.14, 0.18, p[1]), pole: [0, 0.046, -0.108], groove: 0.0024, dark: 0.92, nu: 60, nv: 18, soft: 0.93, uvw: 0.75 });
    c.band(T, [0, 0.2, -1], 0.017, 0.008);
    c.tail([0, 0.122, -0.128], [0, 0.35, -1], 0.26 * c.long, 30, 0.026);
  },
  dutt(c) {
    c.shell({ thick: (p) => 0.008, pole: [0, 0.086, -0.082], groove: 0.0024, dark: 0.92, nu: 60, nv: 18, soft: 0.93, uvw: 0.75 });
    c.bun([0, 0.183, -0.108], 0.034);
  },
  flechten(c) {
    c.shell({ thick: () => 0.0022, soft: 0.93, m: M.fur, dark: 0.55 });
    for (let i = -4; i <= 4; i++) {                              // Zopfreihen von der Stirn zum Nacken, dann frei hängend
      const pts = [], x = i / 4.6, fr = c.sk.lim(x * 1.15);
      for (let j = 0; j <= 6; j++) { const t = j / 6, a = Math.abs(i) < 0.5 ? (t < 0.5 ? 0.001 : Math.PI - 0.001) : side(x) * mix(Math.abs(x) * 1.15, Math.PI - Math.abs(x) * 0.8, ss(0.1, 0.9, t)), tt = Math.abs(i) < 0.5 ? (t < 0.5 ? (0.5 - t) * 2 * 0.96 * fr : (t - 0.5) * 2 * 0.86 * c.sk.lim(a)) : mix(0.96 * fr, 0.86 * c.sk.lim(a), t) * (1 - 0.42 * Math.sin(t * Math.PI) * (1 - Math.abs(x) * 0.7)); const p = c.sk.hit(c.sk.dir(a, tt)); pts.push(add(p, nrm(c.S, p), 0.0045)); }
      const e = pts[6]; for (let j = 1; j <= 5; j++) pts.push([e[0] * (1 + j * 0.05), e[1] - 0.036 * j * c.long, e[2] - 0.012 - 0.004 * j]);
      c.braid(pts.map(c.put), (v) => 0.0068 - 0.002 * v, 26);
    }
  },
};

/* Bärte: eine Haarfläche über Kiefer und Kinn (Rand verläuft in die Haut, um den Mund frei), unten Strähnen, dazu Schnurrbart */
const top = (x) => 0.017 + 0.043 * ss(0.04, 0.0655, x) - 0.024 * ss(0.012, 0.032, x) * ss(0.05, 0.034, x);
export const BEARDS = {
  voll: { top, thick: 0.0085, tips: 0.02, n: 64, must: 1 }, kurz: { top, thick: 0.004, tips: 0, n: 0, must: 0.7 },
  lang: { top, thick: 0.013, tips: 0.085, n: 90, must: 1.15 }, kinn: { top: (x) => mix(0.0165, -0.05, ss(0.019, 0.03, x)), thick: 0.0085, tips: 0.024, n: 22, must: 0.8, wide: 0.036 }, schnauz: { must: 1.2 },
};
function beard(mold, S, put, col, kind, rand) {
  const B = BEARDS[kind]; if (!B) return; const my = S.mouthY, f = S.f;
  const at = (a, y) => { const d = [Math.sin(a), 0, Math.cos(a)], r = castOut(f, [0, y, 0], [Math.abs(d[0]), 0, d[2]], -1); return [d[0] * r, y, d[2] * r]; };
  if (B.top) {
    const A = B.wide ? 0.62 : 1.62, nu = Math.round(60 * mold.fine), nv = Math.round(22 * mold.fine);
    mold.grid(nu, nv, (u, v) => {
      const a = (u * 2 - 1) * A, x0 = Math.abs(at(a, -0.005)[0]), y1 = B.top(x0) - S.ly, y = mix(y1 + 0.002, -0.05 - S.ly * 0.5 + 0.024 * ss(0.5, 1.4, Math.abs(a)), v), p = at(a, y), n = nrm(S, p), x = Math.abs(p[0]);
      const lip = 1 - ss(0.75, 1.5, Math.hypot(x / 0.0285, (y - my + 0.0015) / 0.0115)), edge = ss(0, 0.2, v) * ss(1, 0.92, Math.abs(u * 2 - 1)), low = ss(0.04, 0.1, v) * 0;
      const e = B.thick * edge * (0.35 + 0.65 * ss(0.012, -0.03, y)) * (1 - lip) + low + 0.0012 * noise(u * 60, v * 3, 3) * edge * (1 - lip) - 0.0022 * (1 - edge * (1 - lip));
      return put(add(p, n, e));
    }, { wrap: false, flip: true, w: 'jaw', m: M.hair, col: (p, u, v) => shade(col, 0.78 + 0.16 * v), uv: (u, v) => [u * A * 0.16, v * 0.8] });
    for (let i = 0; i < B.n * mold.fine; i++) {
      const a = (rand() * 2 - 1) * (B.wide ? 0.4 : 1.15), y = mix(-0.052, -0.02, rand()) - S.ly * 0.5 + 0.02 * ss(0.5, 1.2, Math.abs(a)), p0 = at(a, y), n = nrm(S, p0), L = B.tips * (0.6 + 0.6 * rand()) * (1 - 0.35 * Math.abs(a)), path = [], up = [];
      let q = add(p0, n, B.thick * 0.55), d = norm(add(tangent([-p0[0] * 6, -1, 0.1], n), n, 0.35));
      for (let j = 0; j <= 4; j++) { path.push(put(q)); up.push(n); q = add(q, d, L / 4); const s = f(Math.abs(q[0]), q[1], q[2]); if (s < 0.004) q = add(q, nrm(S, q), 0.004 - s); d = norm([d[0] * 0.8 - q[0] * 1.5, d[1] - 0.35, d[2] * 0.85]); }
      mold.lock(path, up, (t) => 0.0068 * (0.4 + 0.6 * ss(0, 0.3, t)) * (1 - t ** 2.6) + 0.0002, (t) => 0.0022 * (0.4 + 0.6 * ss(0, 0.3, t)) * (1 - t * t) + 0.0002, { w: 'jaw', seg: 4, col: shade(col, 0.82 + 0.22 * rand()), seed: rand() });
    }
  }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {                                                   // Schnurrbart
    const path = [], up = [], K = 6, y0 = my + 0.0105 + i * 0.0014, L = (0.03 + 0.002 * i) * (B.top ? 0.95 : 1.05);
    for (let j = 0; j <= K; j++) { const t = j / K, x = 0.0018 + L * t, y = y0 + 0.0015 * Math.sin(t * 2.4) - 0.0155 * t * t - 0.0018 * i * t, z = front2(f, x, y), n = normalOf(f, x, y, z), nn = [n[0] * s, n[1], n[2]]; path.push(put(add([x * s, y, z], nn, 0.0021 * B.must * (1 - 0.4 * t)))); up.push(nn); }
    mold.lock(path, up, (t) => 0.0036 * B.must * (0.65 + 0.35 * ss(0, 0.3, t)) * (1 - 0.92 * t ** 2.4), (t) => 0.0022 * B.must * (1 - 0.8 * t * t), { w: 'head', seg: 6, col: shade(col, 0.86 + 0.06 * i), seed: i * 0.11 });
  }
}
function front2(f, x, y) { let z = 0.2; for (let i = 0; i < 50; i++) { const s = f(x, y, z); if (s < 0.0001) break; z -= s * 0.9; } return z; }

/* Frisur (und Bart) aufsetzen. o: { style, color, beard, beardColor, long, fem, hat (Haare unter der Kopfbedeckung weglassen) } */
export function growHair(mold, S, W, at, k, o, rand) {
  const put = (p) => [p[0] * k + at[0], p[1] * k + at[1], p[2] * k + at[2]], col = o.color, sk = scalp(S, o.fem > 0.5);
  const c = {
    S, sk, put, rand, hat: o.hat, s: rand() < 0.5 ? -1 : 1, long: o.long ?? 1,
    spread: (n, q) => spread(Math.round(n * mold.fine), rand, q),
    shell: (q) => shell(mold, S, sk, put, 'head', col, o.hat ? { ...q, thick: (p, v) => q.thick(p, v) * mix(0.35, 1, ss(0.115, 0.07, p[1])), bump: 0 } : q),
    curtain: (q) => { shell(mold, S, sk, put, 'head', col, { thick: () => 0.004, dark: 0.6, nu: 30, nv: 10 }); curtain(mold, S, put, W.hair, col, rand, { ...q, hat: o.hat }); },
    strands: (q) => strands(mold, S, sk, put, q.long ? W.hair : 'head', col, rand, o.hat ? { ...q, roots: q.roots.filter(([a, v]) => v > 0.72), lift: Math.min(q.lift ?? 0.2, 0.15) } : q),
    braid: (pts, r, turns) => braid(mold, pts, r, shade(col, 0.95), W.hair, turns, rand()),
    band: (p, d, r, w) => { const n = norm(d); mold.grid(14, 6, (u, v) => { const a = u * 6.2832, b = v * 6.2832, s = [1, 0, 0], f = [n[1] * s[2] - n[2] * s[1], n[2] * s[0] - n[0] * s[2], n[0] * s[1] - n[1] * s[0]], R = r + Math.cos(b) * 0.004; return put([p[0] + (s[0] * Math.cos(a) + f[0] * Math.sin(a)) * R + n[0] * Math.sin(b) * w * 0.7, p[1] + (s[1] * Math.cos(a) + f[1] * Math.sin(a)) * R + n[1] * Math.sin(b) * w * 0.7, p[2] + (s[2] * Math.cos(a) + f[2] * Math.sin(a)) * R + n[2] * Math.sin(b) * w * 0.7]); }, { w: 'head', col: o.tie ?? 0xc8502a, m: M.cloth }); },
    tail: (p0, d0, L, n, r) => { for (let i = 0; i < n; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / n), off = [Math.cos(a) * q * r * 0.55, Math.sin(a) * q * r * 0.55, 0]; let p = add(p0, off), d = norm(add(d0, [off[0] * 12, off[1] * 10, 0])); const path = [put(p)], up = [norm([off[0], off[1] + 0.001, -0.02])]; for (let j = 1; j <= 7; j++) { p = add(p, d, L / 7 * (0.85 + 0.3 * rand())); const s = S.f(Math.abs(p[0]), p[1], p[2]); if (s < 0.012) p = add(p, nrm(S, p), 0.012 - s); const b = body(Math.abs(p[0]), p[1], p[2]); if (b < 0.012) p = [p[0], p[1], p[2] - (0.012 - b)]; d = norm([d[0] * 0.75 - off[0] * 2.5, d[1] - 0.62, d[2] * 0.7]); path.push(put(p)); up.push(norm([off[0] * 20, 0.05, -1])); } mold.lock(path, up, (t) => 0.0125 * (0.6 + 0.6 * Math.sin(Math.min(1, t * 1.2 + 0.15) * Math.PI)) * (1 - t ** 3) + 0.0003, (t) => 0.005 * (1 - t * t) + 0.0003, { w: W.hair, col: (z, u, t) => shade(col, (0.8 + 0.3 * t) * (0.9 + 0.2 * ((i * 7) % 5) / 5)), seed: i * 0.031, seg: 6 }); } },
    bun: (p, r) => mold.grid(20, 14, (u, v) => { const a = u * 6.2832, t = v * Math.PI, s = r * (1 + 0.07 * Math.sin(a * 3 + t * 5)); return put([p[0] + Math.cos(a) * Math.sin(t) * s, p[1] + Math.cos(t) * s * 0.86, p[2] + Math.sin(a) * Math.sin(t) * s]); }, { w: 'head', col: (q, u, v) => shade(col, 0.85 + 0.2 * Math.sin(u * 19 + v * 16)), m: M.hair, uv: (u, v) => [v * 0.09 + 0.02 * Math.sin(u * 6.28 * 2), u * 3] }),
  };
  STYLES[o.style]?.(c);
  if (o.beard) beard(mold, S, put, o.beardColor ?? col, o.beard, rand);
}
