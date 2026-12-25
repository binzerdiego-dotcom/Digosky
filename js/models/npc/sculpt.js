/* Köpfe formen (Prompt 19a): Ein Kopf ist eine Abstandsfunktion (weich verschmolzene Kugeln, Ellipsoide, Kapseln).
   headMesh() legt ein Netz darüber, das im Gesicht feiner ist als am Hinterkopf; Normalen kommen direkt aus der
   Abstandsfunktion, darum wirkt die Form auch mit wenigen Ecken weich. Augen, Lider, Lippen und Ohren sind eigene
   saubere Flächen, die sich der Form anschmiegen (klare Kanten, bewegliche Lider).
   Masse in Metern im Kopf-Rahmen: Ursprung = Kopfgelenk, Kinn bei y ≈ −0,045, Augen bei y ≈ 0,07, Scheitel ≈ 0,185. */
import { clamp, ss, mix, curve, blend, rgb, shade, noise, M, PAT } from './rig.js';

/* ---------- Bausteine ---------- */
export const sph = (x, y, z, a, b, c, r) => { x -= a; y -= b; z -= c; return Math.sqrt(x * x + y * y + z * z) - r; };
export const ell = (x, y, z, a, b, c, p, q, r) => {
  x = (x - a) / p; y = (y - b) / q; z = (z - c) / r;
  const k = Math.sqrt(x * x + y * y + z * z); if (k < 1e-4) return -Math.min(p, q, r);
  x /= p; y /= q; z /= r; return k * (k - 1) / Math.sqrt(x * x + y * y + z * z);
};
export const cap = (x, y, z, ax, ay, az, bx, by, bz, r, r2 = r) => {
  const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
  let h = (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz); h = h < 0 ? 0 : h > 1 ? 1 : h;
  const qx = px - dx * h, qy = py - dy * h, qz = pz - dz * h; return Math.sqrt(qx * qx + qy * qy + qz * qz) - r - (r2 - r) * h;
};
export const su = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };   // weich verschmelzen
export const sc = (a, b, k) => { const h = Math.max(k - Math.abs(a + b), 0) / k; return Math.max(a, -b) + h * h * k * 0.25; };   // b weich aus a ausschneiden

/* Normale aus der Abstandsfunktion */
export function normalOf(f, x, y, z, e = 0.0012) {
  const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e);
  const nx = a - b - c + d, ny = -a - b + c + d, nz = -a + b - c + d, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
  return [nx / l, ny / l, nz / l];
}
/* Strahl von C nach aussen bis zur Oberfläche (höchstens bis zur Ebene y = bottom) */
export function castOut(f, C, d, bottom = -1, r0 = 0.03) {
  let r = r0;
  for (let i = 0; i < 40; i++) {
    const x = C[0] + d[0] * r, y = C[1] + d[1] * r, z = C[2] + d[2] * r;
    if (y < bottom) return (bottom - C[1]) / d[1];
    const s = f(x, y, z); if (s > -0.0012) break;
    r += Math.min(0.02, -s * 0.9);
  }
  // letztes Stück genau (Newton entlang des Strahls), auch wenn er die Oberfläche nur streift
  for (let i = 0; i < 4; i++) {
    const g = (q) => f(C[0] + d[0] * q, C[1] + d[1] * q, C[2] + d[2] * q), s = g(r), k = (g(r + 0.0006) - s) / 0.0006;
    r += clamp(-s / Math.max(k, 0.12), -0.006, 0.006);
  }
  return d[1] < 0 ? Math.min(r, (bottom - C[1]) / d[1]) : r;
}
/* Vorderste Oberfläche bei (x, y), von vorn gesehen */
export function front(f, x, y, z0 = 0.2) {
  let z = z0; for (let i = 0; i < 50; i++) { const s = f(x, y, z); if (s < 0.0001) break; z -= s * 0.9; if (z < -0.1) break; }
  return z;
}

/* Netz über die Kopfform. S = { f, C (Mitte), bottom }, at = Lage des Kopfgelenks, k = Massstab.
   Pol des Netzes liegt vorn auf der Nase: Ringe laufen ums Gesicht, dort sind sie dicht. */
export function headMesh(mold, S, at, k, o) {
  const half = Math.round(30 * mold.fine), nu = half * 2, a1 = Math.round(16 * mold.fine), a2 = Math.round(27 * mold.fine), a3 = Math.round(17 * mold.fine), nv = a1 + a2 + a3;
  const f = S.f, C = S.C, th = (j) => (j < a1 ? j / a1 * 0.3 : j < a1 + a2 ? 0.3 + (j - a1) / a2 * 0.95 : 1.25 + (j - a1 - a2) / a3 * (Math.PI - 1.25));
  const L = [], ring = (j) => {                                 // ein Ring um die Nase, erst wenn er gebraucht wird
    const t = th(j), st = Math.sin(t), ct = Math.cos(t), row = [];
    for (let i = 0; i <= half; i++) {
      const a = -Math.PI / 2 + i / half * Math.PI, d = [Math.cos(a) * st, Math.sin(a) * st, ct], r = castOut(f, C, d, S.bottom);
      row.push([C[0] + d[0] * r, C[1] + d[1] * r, C[2] + d[2] * r]);
    }
    return row;
  };
  const local = (p) => [(p[0] - at[0]) / k, (p[1] - at[1]) / k, (p[2] - at[2]) / k];
  mold.grid(nu, nv, (u, v, i, j) => {
    const l = (L[j] ??= ring(j)), q = i <= half ? l[i] : l[nu - i], s = i <= half ? 1 : -1;
    return [q[0] * s * k + at[0], q[1] * k + at[1], q[2] * k + at[2]];
  }, {
    w: (p) => o.w(p, local(p)), m: typeof o.m === 'function' ? (p) => o.m(local(p)) : o.m, uv: o.uv && ((u, v, p) => o.uv(u, v, local(p))),
    nrm: (p) => { const q = local(p), n = normalOf(f, Math.abs(q[0]), q[1], q[2]); return [q[0] < 0 ? -n[0] : Math.abs(q[0]) < 1e-5 ? 0 : n[0], n[1], n[2]]; },
    col: (p, u, v, n) => { const q = local(p); return o.col(q, n, ao(f, q, n)); },
  });
}
/* leichte Verdeckung in Mulden (Augenhöhlen, unter Nase und Kinn) */
export function ao(f, p, n) {
  const a = Math.abs(p[0]), nx = p[0] < 0 ? -n[0] : n[0], q = (e) => clamp(f(a + nx * e, p[1] + n[1] * e, p[2] + n[2] * e) / e);
  return 0.45 + 0.55 * (q(0.006) * 0.5 + q(0.018) * 0.5);
}

/* ---------- Auge mit Lidern (linke Seite; die rechte entsteht durch Spiegeln) ----------
   E: Mitte und Radius, yaw: Auswärts-Drehung, wide: halbe Breite der Öffnung (rad), up/low: Höhe (rad), tilt: Schräge */
export function eye(mold, E, o) {
  const { c, r, yaw = 0.12, wide = 1.02, up = 0.34, low = 0.25, tilt = 0.05, skin, lash = 0x1a120e, iris, size = 0.42, dark = 0, glow = 0, slit = 0, fold = 0.42 } = E;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const on = (az, el, q) => {
    const x = Math.sin(az) * Math.cos(el), y = Math.sin(el), z = Math.cos(az) * Math.cos(el), R = r + q;
    return o.put([c[0] + (x * cy + z * sy) * R, c[1] + y * R, c[2] + (z * cy - x * sy) * R]);
  };
  /* Bogen von Augenwinkel zu Augenwinkel, höchster Punkt bei `peak` (−1 = innen, 1 = aussen) */
  const arch = (t, h, pw, peak) => { const q = t < peak ? (t - peak) / (peak + 1) : (t - peak) / (1 - peak); return h * Math.pow(Math.max(0, 1 - q * q), pw); };
  const top = (t) => tilt * t + arch(t, up, 0.72, -0.1), bot = (t) => tilt * t - arch(t, low, 0.8, 0.15);
  // Augapfel: Kappe, etwas grösser als die Öffnung, Hornhaut leicht vorgewölbt
  const n = Math.round(20 * mold.fine), ex = wide + 0.12, top0 = up + 0.27, bot0 = low + 0.2;
  mold.grid(n, 7, (u, v) => { const a = u * Math.PI * 2, az = Math.cos(a) * v * ex, el = Math.sin(a) * v * (a < Math.PI ? top0 : bot0), d = Math.hypot(az + yaw * 0.8, el); return on(az, el, 0.0009 * r / 0.0145 * (1 - ss(size * 0.7, size * 1.35, d)) - 0.0002); },
    { w: 'eyeL', col: iris, m: [size, dark, glow, PAT.eye + slit], uv: (u, v) => { const a = u * Math.PI * 2, az = Math.cos(a) * v * ex, el = Math.sin(a) * v * (a < Math.PI ? top0 : bot0); return [Math.sin(az + yaw * 0.8), Math.sin(el)]; } });
  // Lider: Streifen auf der Augenkugel vom Lidrand bis in die Augenhöhle
  const T = r / 0.0145, nu = Math.round(18 * mold.fine);
  const lid = (edge, s, bone, ext, thick) => mold.grid(nu, 6, (u, v, i, j) => {
    const t = -1.22 + 2.44 * u, tt = clamp(t, -1, 1), az = t * wide, prof = [[0, 0.00025], [0.03, thick * 0.9], [0.11, thick], [0.4, thick * 0.85], [0.75, 0.0001], [1, -0.0034]][Math.min(j, 5)] || [1.15, -0.006];
    const q = j === 6 ? [1.15, -0.006] : prof, taper = 1 - 0.75 * ss(1, 1.22, Math.abs(t));
    return on(az * (1 + 0.1 * q[0] * (Math.abs(t) > 0.9 ? 1 : 0)), edge(tt) + (Math.abs(t) > 1 ? tilt * (t - tt) : 0) + s * q[0] * ext * taper, q[1] * T * (q[1] > 0 ? taper : 1));
  }, { wrap: false, flip: s < 0, w: bone, m: E.lidMat || M.skin, col: (p, u, v) => (v < 0.05 ? blend(skin, 0x5a2a22, 0.45) : v < 0.2 ? blend(skin, 0x6a3a2e, s > 0 ? 0.28 : 0.12) : blend(skin, 0x7a4636, 0.1)) });
  lid(top, 1, 'lidL', fold, 0.0017); lid(bot, -1, 'head', fold * 0.8, 0.0013);
  // Wimpern: dunkler, schmaler Streifen am Oberlid, aussen länger
  if (lash != null) mold.grid(nu, 2, (u, v) => { const t = -0.96 + 1.96 * u, w = 0.25 + 0.75 * ss(-1, 0.8, t); return on(t * wide, top(clamp(t, -1, 1)) + 0.035 + v * (E.lashUp ?? 0.03) - 0.05 * v * (1 - v), (0.0016 + v * (E.lashLen ?? 0.0022) * w) * T); },
    { wrap: false, flip: true, w: 'lidL', m: M.matte, col: lash });
  return { on, top, bot };
}

/* ---------- Mund: Ober- und Unterlippe als eigene Flächen ----------
   m: { y, w (halbe Breite), up, low (Höhe der Lippen), full (Wölbung), smile, col } */
export function mouth(mold, S, m, put, skin) {
  const f = S.f, nu = Math.round(20 * mold.fine), line = (s) => m.y + m.smile * s * s + (m.bow ?? 0.0012) * (Math.exp(-((s * 5) ** 2)) * -1 + 0.4 * Math.exp(-(((Math.abs(s) - 0.35) * 5) ** 2)));
  const lip = (dir, hgt, bone) => mold.grid(nu, 7, (u, v) => {
    const s = u * 2 - 1, x = s * m.w, e = Math.pow(Math.max(0, 1 - s * s), 0.5);
    const edge = dir > 0 ? hgt * e * (1 - 0.22 * Math.exp(-((s * 6) ** 2)) + 0.1 * Math.exp(-(((Math.abs(s) - 0.24) * 6) ** 2))) : hgt * e * (1 + 0.08 * Math.exp(-((s * 3) ** 2)));
    const y = line(s) + dir * (v * (edge + 0.0016) - 0.0004), z = front(f, Math.abs(x), y);
    const bulge = Math.sin(Math.pow(clamp(v * 1.02), 0.75) * Math.PI) * m.full * (0.25 + 0.75 * e) - (v < 0.01 ? 0.0032 * e : 0) - 0.0014 * ss(0.8, 1, v) + 0.0004;
    return put([x, y, z + bulge]);
  }, { wrap: false, flip: dir < 0, w: bone, m: (p, u, v) => [m.gloss ?? 0.36, 0, 0, PAT.skin], col: (p, u, v) => (v < 0.02 ? blend(m.col, 0x2a0c0c, 0.75) : blend(m.col, skin, 0.75 * ss(0.72, 1, v) + 0.35 * ss(0.75, 1, Math.abs(u * 2 - 1)))) });
  lip(1, m.up, 'head'); lip(-1, m.low, 'jaw');
}

/* ---------- Ohr (links): gewölbte Muschel mit Rand, Gegenleiste und Läppchen ---------- */
export function humanEar(mold, o) {
  const { at, size = 1, col, put, w = 'head' } = o, nu = Math.round(24 * mold.fine), nv = 9;
  const R = curve([[0, 0.0175], [0.16, 0.0225], [0.3, 0.031], [0.42, 0.0305], [0.55, 0.022], [0.68, 0.0185], [0.78, 0.024], [0.88, 0.019], [1, 0.0175]]);   // Umriss (0 = vorn, dann über oben nach hinten)
  mold.grid(nu, nv, (u, v) => {
    const a = u * Math.PI * 2, r = R(u) * size, k = [1.0, 1.04, 1.02, 0.95, 0.86, 0.76, 0.64, 0.5, 0.3, 0][Math.round(v * nv)];
    const d = [-0.007, 0.0005, 0.0045, 0.0052, 0.0016, 0.0012, 0.0036, 0.0008, -0.0065, -0.0085][Math.round(v * nv)] * size;
    const rim = 0.35 + 0.65 * ss(0.05, 0.2, u) * (1 - 0.7 * ss(0.62, 0.74, u));                       // Leiste nur oben und hinten
    const x2 = -Math.cos(a) * r * k * 0.86, y2 = Math.sin(a) * r * k;                                 // Ohr-Ebene: x2 nach hinten positiv
    const out = d * (d > 0 ? rim : 1) + 0.008 * size + (x2 + 0.012) * 0.38;                            // steht hinten ab
    const X = at[0] + out, Y = at[1] + y2 + x2 * 0.16, Z = at[2] - x2 * 0.92 + 0.0;
    return put([X, Y, Z]);
  }, { w, m: M.skin, col: (p, u, v) => (v > 0.7 ? blend(col, 0x5a2018, 0.45) : v > 0.35 && v < 0.55 ? blend(col, 0x8a3a2c, 0.28) : blend(col, 0xc05040, 0.13)) });
}

/* ---------- Augenbraue: kurze Härchen-Büschel entlang eines Bogens ---------- */
export function brow(mold, S, o) {
  const n = Math.round((o.n ?? 26) * mold.fine), f = S.f;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), x = mix(o.x0, o.x1, t), y = o.y + o.arch * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.72) - o.drop * t * t, len = o.len * (0.8 + 0.5 * Math.sin(t * Math.PI));
    const dir = [mix(0.35, 0.96, ss(0, 0.45, t)), mix(0.94, -0.12, ss(0, 0.55, t))], path = [], up = [];
    for (let j = 0; j <= 3; j++) { const q = j / 3 * len, X = x + dir[0] * q, Y = y - o.th * 0.35 * (1 - t) + dir[1] * q, z = front(f, X, Y), nn = normalOf(f, X, Y, z); path.push(o.put([X, Y, z + 0.0006 + 0.0008 * j / 3])); up.push(nn); }
    mold.lock(path, up, (v) => o.th * (0.55 + 0.45 * Math.sin(Math.min(1, v + 0.25) * Math.PI)) * (1 - 0.55 * t) * (1 - 0.6 * v * v), () => 0.0007, { col: shade(o.col, 0.9 + 0.25 * ((i * 7) % 5) / 5), w: 'browL', seed: i * 0.013, seg: 5 });
  }
}
export { clamp, ss, mix, curve, blend, rgb, shade, noise, M, PAT };
