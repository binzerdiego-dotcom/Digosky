/* Raster auf der Planetenkugel (ohne three.js): Damit Bäume, Gras und Ruinen überall auf dem Planeten
   an festen Stellen stehen, wird die Oberfläche in Zellen geteilt – je Würfelseite N × N Zellen in
   „gleichwinkliger“ Würfel-Projektion (Zellen fast gleich gross, auch an den Kanten).
   Dazu der Tangentenrahmen an einem Ort: e1 (etwa Osten), up (von der Planetenmitte weg), e2 = e1 × up.
   Am Startpunkt (Richtung +Y) ist das genau X, Y, Z – dort sieht alles aus wie vorher. */
import { FACES, PLANET_AXIS } from './planetshape.js';

const Q = Math.PI / 4;

/* Zellen je Würfelseite für eine gewünschte Zellgrösse (m) */
export function cellsPerFace(radius, size) { return Math.max(1, Math.round(radius * Math.PI / 2 / size)); }

/* Richtung → Zelle {face, i, j} (und u, v in -1..1) */
export function cellOf(dx, dy, dz, N, out = {}) {
  const ax = Math.abs(dx), ay = Math.abs(dy), az = Math.abs(dz);
  let face, nd;
  if (ax >= ay && ax >= az) { face = dx > 0 ? 0 : 1; nd = ax; }
  else if (ay >= az) { face = dy > 0 ? 2 : 3; nd = ay; }
  else { face = dz > 0 ? 4 : 5; nd = az; }
  const F = FACES[face];
  const a = (dx * F.u[0] + dy * F.u[1] + dz * F.u[2]) / nd, b = (dx * F.v[0] + dy * F.v[1] + dz * F.v[2]) / nd;
  const u = Math.atan(a) / Q, v = Math.atan(b) / Q;
  out.face = face; out.u = u; out.v = v;
  out.i = Math.min(N - 1, Math.max(0, Math.floor((u + 1) / 2 * N)));
  out.j = Math.min(N - 1, Math.max(0, Math.floor((v + 1) / 2 * N)));
  return out;
}

/* Punkt (u, v in -1..1) auf einer Würfelseite → Richtung (Länge 1) */
export function faceDir(face, u, v, out) {
  const F = FACES[face], a = Math.tan(u * Q), b = Math.tan(v * Q);
  const x = F.n[0] + a * F.u[0] + b * F.v[0], y = F.n[1] + a * F.u[1] + b * F.v[1], z = F.n[2] + a * F.u[2] + b * F.v[2];
  const l = Math.hypot(x, y, z);
  out[0] = x / l; out[1] = y / l; out[2] = z / l;
  return out;
}

/* Stelle in einer Zelle (fu, fv in 0..1) → Richtung */
export function cellDir(face, i, j, N, fu, fv, out) {
  return faceDir(face, (i + fu) / N * 2 - 1, (j + fv) / N * 2 - 1, out);
}

/* Tangentenrahmen an einer Richtung: e1 und e2 liegen in der Bodenebene (Arrays mit 3 Zahlen).
   e1 zeigt quer zur Planetenachse; nur direkt an den Polen wird eine Ersatzachse benutzt. */
export function tangentBasis(dx, dy, dz, e1, e2) {
  let ax = PLANET_AXIS[0], ay = PLANET_AXIS[1], az = PLANET_AXIS[2];
  if (Math.abs(dx * ax + dy * ay + dz * az) > 0.9995) { ax = 1; ay = 0; az = 0; }
  // e1 = up × Achse
  let x = dy * az - dz * ay, y = dz * ax - dx * az, z = dx * ay - dy * ax;
  const l = Math.hypot(x, y, z);
  x /= l; y /= l; z /= l;
  e1[0] = x; e1[1] = y; e1[2] = z;
  // e2 = e1 × up
  e2[0] = y * dz - z * dy; e2[1] = z * dx - x * dz; e2[2] = x * dy - y * dx;
}

/* Alle Zellen im Umkreis radius (m) um eine Richtung. Abgetastet wird ein Gitter in der Tangentenebene
   (Schritt = halbe Zellgrösse) – funktioniert genauso über Würfelkanten hinweg. */
const _e1 = [0, 0, 0], _e2 = [0, 0, 0], _c = {};
export function cellsAround(dx, dy, dz, R, N, radius) {
  tangentBasis(dx, dy, dz, _e1, _e2);
  const cell = R * Math.PI / 2 / N, step = cell * 0.5, n = Math.ceil((radius + cell) / step);
  const seen = new Map();
  for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) {
    const gx = a * step, gz = b * step;
    if (gx * gx + gz * gz > (radius + cell) ** 2) continue;
    const x = dx * R + _e1[0] * gx + _e2[0] * gz, y = dy * R + _e1[1] * gx + _e2[1] * gz, z = dz * R + _e1[2] * gx + _e2[2] * gz;
    const l = Math.hypot(x, y, z);
    cellOf(x / l, y / l, z / l, N, _c);
    const key = _c.face * 1e12 + _c.i * 1e6 + _c.j;      // eindeutig, solange N < 1e6
    if (!seen.has(key)) seen.set(key, { face: _c.face, i: _c.i, j: _c.j, key, d: Math.hypot(gx, gz) });
  }
  return [...seen.values()].sort((p, q) => p.d - q.d);
}
