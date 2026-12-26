/* Baut eine Gelände-Kachel der Würfel-Kugel als nackte Zahlen-Arrays (ohne three.js), damit es im
   Web Worker laufen kann. Eine Kachel ist ein Quadrat (u0, v0, Seitenlänge s) auf einer Würfelseite mit
   segs × segs Feldern.
   Mit dabei:
   - Normalen aus einem Rand-Ring von Höhen (keine Licht-Kanten zwischen Kacheln)
   - Bodenanteile (Gras/Erde/Fels, dazu Sand/Schnee/Höhe für die Küstenlinie/Wassertiefe) und Farbschwankung je Ecke
   - Biom je Ecke (07a): Farbe des Bewuchses und Nässe des Bodens
   - Über dem Meer liegt die Ecke auf der Wasseroberfläche (Höhe 0), die Tiefe geht als Farbe mit
   - Morph-Ziel je Ecke: wo die Ecke in der gröberen Elternkachel läge. Der Shader blendet in der Ferne
     dorthin über, so passt die Kachel genau an gröbere Nachbarn und nichts ploppt beim Wechsel der Stufe.
   - Schürzen am Rand (nach innen gezogen) als zweite Sicherung gegen Ritzen. */
import { cubeToSphere, biomeTint, meadowTint } from './planetshape.js';

export function buildTile(shape, { face, u0, v0, s, segs, range, skirt, detail }) {
  const R = shape.radius, n = segs + 1, g = n + 2;            // g: Gitter mit Rand-Ring
  const P = new Float64Array(g * g * 3), Dir = new Float64Array(g * g * 3), Hh = new Float64Array(g * g);   // Hh: echte Höhe (auch unter Wasser)
  const Lq = new Uint8Array(g * g);      // Lava ausserhalb des Meeres (Vulkankrater, Lavaflüsse)
  const d = [0, 0, 0];
  for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
    cubeToSphere(face, u0 + s * i / segs, v0 + s * j / segs, d);
    const h = shape.height(d[0], d[1], d[2], detail), k = (j + 1) * g + i + 1;
    Lq[k] = shape.info.liquid;
    const r = R + shape.surface(d[0], d[1], d[2], h);
    Dir[k * 3] = d[0]; Dir[k * 3 + 1] = d[1]; Dir[k * 3 + 2] = d[2]; Hh[k] = h;
    P[k * 3] = d[0] * r; P[k * 3 + 1] = d[1] * r; P[k * 3 + 2] = d[2] * r;
  }
  const K = (i, j) => (j + 1) * g + i + 1;
  // Normale an einer Gitterstelle (nach aussen: Kreuzprodukt V × U)
  const N = new Float64Array(g * g * 3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = K(i + 1, j) * 3, b = K(i - 1, j) * 3, c = K(i, j + 1) * 3, e = K(i, j - 1) * 3, k = K(i, j) * 3;
    const ux = P[a] - P[b], uy = P[a + 1] - P[b + 1], uz = P[a + 2] - P[b + 2];
    const vx = P[c] - P[e], vy = P[c + 1] - P[e + 1], vz = P[c + 2] - P[e + 2];
    let nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux;
    const l = Math.hypot(nx, ny, nz) || 1;
    N[k] = nx / l; N[k + 1] = ny / l; N[k + 2] = nz / l;
  }
  // Mittelpunkt der Kachel (Mitte des Gitters) – Bezugspunkt für die Ecken (Float32 bleibt genau)
  const ck = K(segs >> 1, segs >> 1) * 3, cx = P[ck], cy = P[ck + 1], cz = P[ck + 2];

  const vN = n * n + 4 * n;
  const pos = new Float32Array(vN * 3), nor = new Float32Array(vN * 3), col = new Float32Array(vN * 3), aw = new Float32Array(vN * 3), aw2 = new Float32Array(vN * 4);
  const bio = new Float32Array(vN * 4), BT = [0, 0, 0, 0], MT = [0, 0, 0];
  const mph = new Float32Array(vN * 3), mphN = new Float32Array(vN * 3), rng = new Float32Array(vN * 2);
  const W = [0, 0, 0, 0, 0], T = [0, 0, 0];
  const spacing = R * Math.PI / 4 * s / segs;     // ungefährer Eckenabstand (m)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const v = j * n + i, o = v * 3, k = K(i, j) * 3;
    pos[o] = P[k] - cx; pos[o + 1] = P[k + 1] - cy; pos[o + 2] = P[k + 2] - cz;
    nor[o] = N[k]; nor[o + 1] = N[k + 1]; nor[o + 2] = N[k + 2];
    const dx = Dir[k], dy = Dir[k + 1], dz = Dir[k + 2];
    const slope = 1 - (N[k] * dx + N[k + 1] * dy + N[k + 2] * dz);
    const hh = Hh[K(i, j)];
    shape.weights(dx, dy, dz, slope, hh, W, spacing);
    aw[o] = W[0]; aw[o + 1] = W[1]; aw[o + 2] = W[2];
    const o4 = v * 4;
    biomeTint(shape.bio, shape.profile.earth, BT);          // weights() hat die Biome dieser Ecke gerade gerechnet
    // Wiesen-Ton: trockene und saftige Flecken, dieselben wie beim Gras (florabuild.js)
    meadowTint(shape.meadow(dx, dy, dz, spacing), shape.profile.earth, MT);
    bio[o4] = BT[0] * MT[0]; bio[o4 + 1] = BT[1] * MT[1]; bio[o4 + 2] = BT[2] * MT[2]; bio[o4 + 3] = BT[3];
    // Küsten-Wert: unter 0 = Flüssigkeit; die Küste folgt der Null-Linie der Höhe (Eis zählt als Land).
    // Lava in Kratern und Rinnen liegt über dem Meeresspiegel und wird eigens markiert.
    const liq = Lq[K(i, j)];
    aw2[o4] = W[3]; aw2[o4 + 1] = W[4];
    aw2[o4 + 2] = liq ? -3 : hh < 0 && shape.water(dx, dy, dz, hh) < 0.5 ? 60 : Math.max(-2000, Math.min(2000, hh));
    aw2[o4 + 3] = liq ? 0.02 : Math.min(1, Math.max(0, -hh) / 600);     // Tiefe (für Farbe und Schaum)
    shape.tint(dx, dy, dz, T, spacing);
    col[o] = T[0]; col[o + 1] = T[1]; col[o + 2] = T[2];
    // Morph-Ziel: Lage in der Elternkachel (gerade Ecken liegen schon dort)
    let a = -1, b = -1;
    if (i & 1 && j & 1) { a = K(i + 1, j - 1); b = K(i - 1, j + 1); }      // auf der Diagonale der Elternkachel
    else if (i & 1) { a = K(i - 1, j); b = K(i + 1, j); }
    else if (j & 1) { a = K(i, j - 1); b = K(i, j + 1); }
    if (a >= 0) {
      for (let q = 0; q < 3; q++) {
        mph[o + q] = (P[a * 3 + q] + P[b * 3 + q]) / 2 - P[k + q];
        mphN[o + q] = (N[a * 3 + q] + N[b * 3 + q]) / 2 - N[k + q];
      }
    }
    rng[v * 2] = range[0]; rng[v * 2 + 1] = range[1];
  }
  // Schürzen: Randecken Richtung Planetenmitte gezogen
  const edges = [];
  for (let i = 0; i < n; i++) edges.push(i, (n - 1) * n + i, i * n, i * n + n - 1);
  let sk = n * n;
  const skIdx = new Map();
  for (const e of edges) {
    if (skIdx.has(e)) continue;
    const a = e * 3, b = sk * 3, i = e % n, j = (e / n) | 0, k = K(i, j) * 3;
    pos[b] = pos[a] - Dir[k] * skirt; pos[b + 1] = pos[a + 1] - Dir[k + 1] * skirt; pos[b + 2] = pos[a + 2] - Dir[k + 2] * skirt;
    for (let q = 0; q < 3; q++) { nor[b + q] = nor[a + q]; col[b + q] = col[a + q]; aw[b + q] = aw[a + q]; mph[b + q] = mph[a + q]; mphN[b + q] = mphN[a + q]; }
    for (let q = 0; q < 4; q++) { aw2[sk * 4 + q] = aw2[e * 4 + q]; bio[sk * 4 + q] = bio[e * 4 + q]; }
    rng[sk * 2] = range[0]; rng[sk * 2 + 1] = range[1];
    skIdx.set(e, sk++);
  }
  const idx = [];
  for (let j = 0; j < segs; j++) for (let i = 0; i < segs; i++) {
    const a = j * n + i, b = a + 1, c = a + n, e = c + 1;
    idx.push(a, c, b, b, c, e);
  }
  const strip = (list, flip) => { for (let q = 0; q < list.length - 1; q++) { const a = list[q], b = list[q + 1], A = skIdx.get(a), B = skIdx.get(b); if (flip) idx.push(a, b, A, b, B, A); else idx.push(a, A, b, b, A, B); } };
  const row = (j) => Array.from({ length: n }, (_, i) => j * n + i), colm = (i) => Array.from({ length: n }, (_, j) => j * n + i);
  strip(row(0), false); strip(row(n - 1), true); strip(colm(0), true); strip(colm(n - 1), false);
  return { center: [cx, cy, cz], pos, nor, col, aw, aw2, bio, mph, mphN, rng, index: new Uint16Array(idx) };
}
