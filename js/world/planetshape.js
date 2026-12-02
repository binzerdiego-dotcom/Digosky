/* Form eines Planeten: Höhe und Bodenanteile (Gras / Erde / Fels) an jedem Punkt der Kugel.
   Eingabe ist eine Richtung vom Planetenmittelpunkt (Einheitsvektor); gerechnet wird mit 3D-Rauschen an
   der Stelle Richtung × Radius (in Metern), dadurch gibt es keine Nähte und keine verzerrten Pole.
   Läuft ohne three.js: im Hauptprogramm (Physik, Pflanzen) und im Web Worker (Gelände-Kacheln) gleich.
   Prompt 05a: einfache Höhenfunktion für die „Erde“ (Hügel, Täler, Bergrücken). Kontinente und Ozeane
   kommen in 05b. */
import { makeNoise } from '../core/noise.js';
import { mixSeed } from '../core/rng.js';

export const MAX_RELIEF = 420;    // grösste Höhe über/unter dem Radius (für Hüllkugeln der Kacheln)

export function createShape(seed, radius) {
  const nz = makeNoise(seed), nz2 = makeNoise(mixSeed(seed, 7)), nz3 = makeNoise(mixSeed(seed, 13));
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const fbm = (n, x, y, z, oct) => { let a = 1, f = 1, s = 0, norm = 0; for (let o = 0; o < oct; o++) { s += a * n.n3(x * f, y * f, z * f); norm += a; a *= 0.5; f *= 2; } return s / norm; };

  /* Höhe in Metern über dem Radius. dx,dy,dz: Richtung (Länge 1). detail: Oktaven für die feinen Stufen
     (weit entfernte Kacheln brauchen die 30-m-Wellen nicht). */
  function height(dx, dy, dz, detail = 1) {
    const x = dx * radius, y = dy * radius, z = dz * radius;
    const big = fbm(nz, x / 1800, y / 1800, z / 1800, 4) * 60;
    const hills = fbm(nz, x / 360 + 11.3, y / 360, z / 360 - 4.1, 5) * 18;
    // Bergrücken (gefaltetes Rauschen → Grate), nur in manchen Gegenden
    const rr = 1 - Math.abs(fbm(nz3, x / 2600, y / 2600, z / 2600, 4));
    const ridge = rr * rr * rr * 220 * sstep(0.1, 0.45, nz3.n3(x / 6000 + 3, y / 6000, z / 6000));
    const fine = detail ? fbm(nz2, x / 30, y / 30, z / 30, 3) * 0.9 : 0;
    const valley = Math.abs(fbm(nz2, x / 900, y / 900, z / 900, 3));
    return big + hills * (0.4 + valley) + ridge + fine - (1 - Math.min(1, valley * 3)) * 7;
  }

  /* Anteile Gras / Erde / Fels (out[0..2]); slope 0 = flach, 1 = senkrecht.
     spacing: Eckenabstand der Kachel (m). Flecken, die kleiner sind als dieser Abstand, würden aus der
     Höhe nur als Sprenkel flimmern – sie gehen in grobem Gitter in ihren Mittelwert über. */
  function weights(dx, dy, dz, slope, h, out = [0, 0, 0], spacing = 0) {
    const x = dx * radius, y = dy * radius, z = dz * radius;
    const f = 1 - sstep(25, 220, spacing), fp = 1 - sstep(120, 900, spacing);
    const rock = sstep(0.42, 0.72, slope + nz2.n3(x / 40, y / 40, z / 40) * 0.12 * f) + sstep(150, 230, h + nz.n3(x / 80, y / 80, z / 80) * 30 * f) * 0.8;
    const patch = f ? sstep(0.35, 0.75, fbm(nz3, x / 70, y / 70, z / 70, 3) + 0.1 * nz2.n3(x / 9, y / 9, z / 9)) * f + 0.22 * (1 - f) : 0.22;
    const path = fp ? sstep(0.93, 0.985, 1 - Math.abs(nz.n3(x / 520, y / 520, z / 520))) * fp : 0;    // Trampelpfade
    const dirt = Math.max(patch * 0.85, path) * (1 - rock);
    out[2] = Math.min(1, rock); out[1] = dirt; out[0] = Math.max(0, 1 - out[1] - out[2]);
    return out;
  }

  /* Grossflächige Farbschwankung (Wiesen mal satter, mal trockener) */
  function tint(dx, dy, dz, out, spacing = 0) {
    const x = dx * radius, y = dy * radius, z = dz * radius;
    const v = nz2.n3(x / 260, y / 260, z / 260) * (1 - sstep(150, 900, spacing)), v2 = spacing < 200 ? nz.n3(x / 55, y / 55, z / 55) * (1 - sstep(25, 200, spacing)) : 0;
    out[0] = 1 + v * 0.1 + v2 * 0.04; out[1] = 1 + v * 0.06 + v2 * 0.05; out[2] = 1 - v * 0.05;
    return out;
  }

  return { seed, radius, height, weights, tint, nz, nz2, nz3 };
}

/* ---------- Würfel-Kugel ----------
   6 Würfelseiten, jede mit Achsen U und V (V = U × N, damit die Dreiecke nach aussen zeigen). */
export const FACES = [
  { n: [1, 0, 0], u: [0, 1, 0] }, { n: [-1, 0, 0], u: [0, 1, 0] },
  { n: [0, 1, 0], u: [1, 0, 0] }, { n: [0, -1, 0], u: [1, 0, 0] },
  { n: [0, 0, 1], u: [1, 0, 0] }, { n: [0, 0, -1], u: [1, 0, 0] },
].map((f) => ({ ...f, v: [f.u[1] * f.n[2] - f.u[2] * f.n[1], f.u[2] * f.n[0] - f.u[0] * f.n[2], f.u[0] * f.n[1] - f.u[1] * f.n[0]] }));

/* Würfelpunkt (Seite, u, v in -1..1) → Richtung auf der Kugel (gleichmässig verteilt, „spherified cube“) */
export function cubeToSphere(face, u, v, out) {
  const F = FACES[face];
  const x = F.n[0] + u * F.u[0] + v * F.v[0], y = F.n[1] + u * F.u[1] + v * F.v[1], z = F.n[2] + u * F.u[2] + v * F.v[2];
  const x2 = x * x, y2 = y * y, z2 = z * z;
  out[0] = x * Math.sqrt(1 - y2 / 2 - z2 / 2 + y2 * z2 / 3);
  out[1] = y * Math.sqrt(1 - z2 / 2 - x2 / 2 + z2 * x2 / 3);
  out[2] = z * Math.sqrt(1 - x2 / 2 - y2 / 2 + x2 * y2 / 3);
  return out;
}
