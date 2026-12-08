/* Planeten-Maler für die Sternenkarte: zeichnet aus einem Steckbrief eine runde Planetenkugel auf ein
   2D-Canvas. Zuerst entsteht eine Oberflächen-Karte (Länge × Breite) aus Rauschen mit dem Seed des Planeten
   und den Farben aus dem Steckbrief (Meere nach Wasseranteil, Polkappen, Lavaadern, Wolkenschlieren …),
   dann wird sie weich gefiltert auf eine beleuchtete Kugel mit Atmosphären-Rand und Glanz auf dem Wasser
   projiziert. Kein three.js nötig.
   Flüssig: Oberflächen werden in kleinen Häppchen über mehrere Bilder berechnet (pumpPlanets), bis dahin
   gibt es eine einfache Kugel bzw. die kleine Auflösung. Die drehende Kugel nutzt eine vorberechnete Tabelle
   (Licht, Rand, Glanz je Bildpunkt), pro Bild wird nur noch die Oberfläche nachgeschlagen. */
import { makeNoise } from '../core/noise.js';
import { hashSeed } from '../core/rng.js';

const ready = [new WeakMap(), new WeakMap()];      // fertige Oberflächen: [klein, gross]
const jobs = [];                                    // Oberflächen in Arbeit
const thumbCache = new WeakMap();

const rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const LUSH = ['gemaessigt', 'dschungel', 'ozean', 'pilz', 'exotisch', 'kristall'];
const L = (() => { const v = [-0.55, 0.42, 0.72], n = Math.hypot(...v); return v.map((x) => x / n); })();
const HV = (() => { const v = [L[0], L[1], L[2] + 1], n = Math.hypot(...v); return v.map((x) => x / n); })();   // Glanz-Richtung

/* ---------- Oberfläche als Arbeitsauftrag in zwei Phasen ----------
   1) Höhe und Feuchte je Texel  2) Meeresspiegel bestimmen, dann einfärben (inkl. Wolken) */
function makeJob(p, hi) {
  const TW = hi ? 320 : 112, TH = TW / 2, N = TW * TH;
  const nz = makeNoise(hashSeed(p.name + p.type + p.radiusKm));
  const fbm3 = (x, y, z, o) => { let a = 1, f = 1, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * nz.n3(x * f, y * f, z * f); n += a; a *= 0.5; f *= 2.03; } return s / n; };
  const C = p.colors;
  return {
    p, hi, TW, TH, N, nz, fbm3, row: 0, phase: 1,
    G: C.ground.map(rgb), R: C.rock.map(rgb), F: C.flora.map(rgb), A: rgb(C.accent), W: C.water ? rgb(C.water) : null,
    H: new Float32Array(N), M: new Float32Array(N), col: new Float32Array(N * 3), clouds: new Float32Array(N), wet: new Uint8Array(N),
    oct: hi ? 6 : 4, cloudOct: hi ? 4 : 3,
  };
}
const dirOf = (j, i, TW, TH, out) => {
  const lat = (0.5 - (j + 0.5) / TH) * Math.PI, lon = (i + 0.5) / TW * Math.PI * 2, cl = Math.cos(lat);
  out[0] = cl * Math.cos(lon); out[1] = Math.sin(lat); out[2] = cl * Math.sin(lon);
};
const D = [0, 0, 0], c = [0, 0, 0];
const mixTo = (b, t) => { c[0] += (b[0] - c[0]) * t; c[1] += (b[1] - c[1]) * t; c[2] += (b[2] - c[2]) * t; };

function stepJob(J, until) {
  const { TW, TH, nz, fbm3, p } = J;
  while (performance.now() < until) {
    if (J.phase === 1) {
      const j = J.row;
      for (let i = 0; i < TW; i++) {
        dirOf(j, i, TW, TH, D);
        const [x, y, z] = D, k = j * TW + i;
        const w = nz.n3(x * 1.3 + 9, y * 1.3, z * 1.3) * 0.35;     // verwirbelte Küsten
        J.H[k] = fbm3(x * 1.5 + w + 3, y * 1.5 + w, z * 1.5 - w, J.oct);
        J.M[k] = fbm3(x * 2.6 - 7, y * 2.6, z * 2.6, 3);
      }
      if (++J.row >= TH) {
        const sorted = Float32Array.from(J.H).sort();
        J.sea = p.waterCover > 0 ? sorted[Math.floor(p.waterCover * (J.N - 1))] : -9;
        J.peak = sorted[Math.floor(J.N * 0.93)];
        J.phase = 2; J.row = 0;
      }
    } else {
      colorRow(J, J.row);
      if (++J.row >= TH) return true;
    }
  }
  return false;
}

function colorRow(J, j) {
  const { TW, TH, nz, fbm3, p, G, R, F, A, W, sea, peak } = J, type = p.type, cold = p.tempC < 5;
  for (let i = 0; i < TW; i++) {
    dirOf(j, i, TW, TH, D);
    const [x, y, z] = D, k = j * TW + i, h = J.H[k], m = J.M[k];
    if (type === 'gas') {
      const turb = nz.n3(x * 3, y * 9, z * 3) * 0.8 + m * 1.6;
      const band = Math.sin(y * 13 + turb) * 0.5 + 0.5, band2 = Math.sin(y * 37 + turb * 1.7) * 0.5 + 0.5;
      // helle und dunkle Bänder mit kräftigem Kontrast, dazwischen feine Streifen und Akzent-Wirbel
      c[0] = G[0][0] * 0.6 + 100; c[1] = G[0][1] * 0.6 + 96; c[2] = G[0][2] * 0.6 + 86;
      mixTo([G[2][0] * 0.7, G[2][1] * 0.65, G[2][2] * 0.6], smooth(0.25, 0.75, band));
      mixTo(R[1], band2 * 0.3); mixTo(A, smooth(0.75, 1, band2) * smooth(0.3, 0.7, band) * 0.55);
      const sx = x - 0.55, sy = (y + 0.25) * 2.2, sz = z - 0.55, sd = Math.sqrt(sx * sx + sy * sy + sz * sz);   // grosser Sturm
      if (sd < 0.26) mixTo([A[0] * 0.75 + 64, A[1] * 0.75 + 59, A[2] * 0.75 + 55], (1 - smooth(0.12, 0.26, sd)) * 0.85);
    } else if (W && h < sea) {
      const deep = smooth(0, 0.25, sea - h);
      c[0] = W[0] * 0.72 + 66; c[1] = W[1] * 0.72 + 70; c[2] = W[2] * 0.72 + 71;
      mixTo([W[0] * 0.5, W[1] * 0.5 + 6, W[2] * 0.5 + 17], deep);
      J.wet[k] = 1;
    } else {
      const e = clamp01((h - sea) / Math.max(0.05, peak - sea));
      c[0] = G[0][0]; c[1] = G[0][1]; c[2] = G[0][2];
      mixTo(G[1], smooth(0, 0.7, e + m * 0.35));
      mixTo(G[2], smooth(0.05, 0.5, m) * 0.7);
      if (F.length && LUSH.includes(type)) {
        mixTo(F[0], smooth(0.1, 0.6, 0.55 - e * 0.9 + m * 0.7) * 0.6);
        mixTo([G[2][0] * 0.7, G[2][1] * 0.75, G[2][2] * 0.7], smooth(0.15, 0.45, m) * 0.55);              // dichte, dunkle Wälder
        const dry = smooth(-0.08, -0.38, m) * (1 - smooth(0.55, 0.85, Math.abs(y)));                         // trockene Gebiete
        mixTo([R[0][0] * 0.55 + 95, R[0][1] * 0.5 + 80, R[0][2] * 0.4 + 52], dry * 0.7);
      }
      if (W) mixTo([G[0][0] * 0.6 + 92, G[0][1] * 0.6 + 86, G[0][2] * 0.6 + 68], smooth(0.04, 0, h - sea) * 0.6);   // heller Strand
      mixTo(R[0], smooth(0.75, 1.1, e) * 0.85);
      if (type === 'vulkan') { const vein = 1 - Math.abs(m * 2.2); if (vein > 0.86) mixTo([255, 120, 30], (vein - 0.86) / 0.14); }
      if (type === 'kristall') mixTo(A, smooth(0.38, 0.6, m) * 0.75);
      if (type === 'tot' || type === 'asteroid' || type === 'komet') { const cr = nz.n3(x * 9, y * 9, z * 9); mixTo([c[0] * 0.65, c[1] * 0.65, c[2] * 0.65], smooth(0.45, 0.6, cr)); mixTo([255, 255, 255], smooth(0.62, 0.7, cr) * 0.15); }
    }
    if (type !== 'gas') {     // Polkappen: bei kalten Welten grösser, bei Eiswelten fast alles
      const capLat = type === 'eis' ? 0.3 : cold ? 0.8 : 0.93;
      mixTo([236, 244, 252], smooth(capLat, capLat + 0.05, Math.abs(y) + m * 0.1));
    }
    J.col[k * 3] = c[0]; J.col[k * 3 + 1] = c[1]; J.col[k * 3 + 2] = c[2];
    if (type !== 'gas' && p.clouds > 0.02) {   // Wolken: in die Länge gezogene Schlieren
      const sw = nz.n3(x * 2 + 5, y * 2, z * 2) * 0.6;
      const cn = fbm3(x * 2.4 + sw + 11, y * 3.8, z * 2.4 - sw, J.cloudOct);
      const lo = 0.5 - p.clouds * 0.7;
      J.clouds[k] = smooth(lo, lo + 0.32, cn) * 0.85;
    }
  }
}

function want(p, hi) {
  const done = ready[hi ? 1 : 0].get(p);
  if (done) return done;
  if (!jobs.some((j) => j.p === p && j.hi === hi)) jobs.push(makeJob(p, hi));
  return null;
}

/* Pro Bild aufrufen: rechnet höchstens budgetMs an offenen Oberflächen (grosse zuerst) */
export function pumpPlanets(budgetMs = 6) {
  const until = performance.now() + budgetMs;
  jobs.sort((a, b) => b.hi - a.hi);
  while (jobs.length && performance.now() < until) {
    const J = jobs[0];
    if (stepJob(J, until)) {
      jobs.shift();
      ready[J.hi ? 1 : 0].set(J.p, { TW: J.TW, TH: J.TH, col: J.col, clouds: J.clouds, wet: J.wet });
    }
  }
}
/* Aufträge verwerfen, die nicht mehr gebraucht werden (z. B. anderes System geöffnet) */
export function dropPlanetJobs(keep = () => false) { for (let i = jobs.length - 1; i >= 0; i--) if (!keep(jobs[i].p)) jobs.splice(i, 1); }

/* ---------- Kugel-Tabelle je Grösse: Richtung, Licht, Rand, Glanz, Kante ---------- */
const luts = new Map();
function lut(size, pad) {
  const key = size + ':' + pad;
  if (luts.has(key)) return luts.get(key);
  const full = size + pad * 2, R = size / 2, cc = full / 2, n = full * full;
  const T = { full, lon: new Float32Array(n), v: new Float32Array(n), lit: new Float32Array(n), rim: new Float32Array(n), spec: new Float32Array(n), a: new Float32Array(n), halo: new Float32Array(n), inside: new Uint8Array(n) };
  for (let py = 0; py < full; py++) for (let px = 0; px < full; px++) {
    const x = (px + 0.5 - cc) / R, y = (cc - py - 0.5) / R, rr = x * x + y * y, k = py * full + px;
    if (rr > 1) {
      const g = clamp01(1 - (Math.sqrt(rr) - 1) / 0.1);
      T.halo[k] = g * g * g * 0.6 * clamp01(0.3 + (x * L[0] + y * L[1]) * 0.9);
      continue;
    }
    const z = Math.sqrt(1 - rr), dl = x * L[0] + y * L[1] + z * L[2];
    T.inside[k] = 1;
    T.lon[k] = (Math.atan2(z, x) / (Math.PI * 2) + 1) % 1;     // Länge (0..1) ohne Drehung
    T.v[k] = 0.5 - Math.asin(y) / Math.PI;
    T.lit[k] = 0.06 + clamp01(dl * 0.95 + 0.1) * 1.02;
    T.rim[k] = Math.pow(1 - z, 2.2) * clamp01(dl + 0.5) * 0.9;
    T.spec[k] = Math.pow(Math.max(0, x * HV[0] + y * HV[1] + z * HV[2]), 60) * 170;
    T.a[k] = clamp01((1 - Math.sqrt(rr)) * R * 1.5);
  }
  luts.set(key, T);
  if (luts.size > 24) luts.delete(luts.keys().next().value);
  return T;
}

/* Kugel zeichnen: size in Pixeln, rot = Drehung (Bogenmass). Gibt ein Canvas zurück (wiederverwendbar).
   Ist die Oberfläche noch nicht fertig, wird eine einfache Kugel in den Planetenfarben gezeichnet. */
export function paintPlanet(p, size, rot = 0, target = null) {
  const big = size > 120;
  const t = (big && want(p, true)) || want(p, false);
  const pad = Math.ceil(size * (p.rings ? 0.5 : 0.12));
  const T = lut(size, pad), full = T.full;
  const cv = target || document.createElement('canvas');
  if (cv.width !== full) { cv.width = full; cv.height = full; cv._img = null; }
  const ctx = cv.getContext('2d');
  if (!cv._img) { cv._img = ctx.createImageData(full, full); cv._px = new Uint32Array(cv._img.data.buffer); }
  const d = cv._px;      // ein Bildpunkt = ein 32-Bit-Wert (ABGR), schneller als vier einzelne Bytes
  const pack = (r, g, b, a) => ((a << 24) | ((b > 255 ? 255 : b < 0 ? 0 : b) << 16) | ((g > 255 ? 255 : g < 0 ? 0 : g) << 8) | (r > 255 ? 255 : r < 0 ? 0 : r)) >>> 0;
  const sky = rgb(p.colors.sky[1]), cloud = rgb(p.colors.cloud), flat = rgb(p.colors.water && p.waterCover > 0.5 ? p.colors.water : p.colors.ground[1]);
  const atm = p.type === 'tot' || p.type === 'komet' || p.type === 'asteroid' ? 0.08 : p.type === 'gas' ? 0.7 : 1;
  const glow = p.type === 'vulkan';
  const shift = 1 - ((rot / (Math.PI * 2)) % 1 + 1) % 1;      // Drehung um die Achse = Verschiebung der Länge
  const TW = t?.TW, TH = t?.TH;
  for (let k = 0; k < full * full; k++) {
    if (!T.inside[k]) {
      const hl = T.halo[k] * atm;
      d[k] = hl > 0.004 ? pack(sky[0], sky[1], sky[2], hl * 255 | 0) : 0;
      continue;
    }
    let r, g, b, cl = 0, wet = 0;
    if (t) {
      // gedrehte Länge, dann weich gefiltert nachschlagen
      let u = T.lon[k] + shift; if (u >= 1) u -= 1;
      const fx = u * TW - 0.5, fy = Math.min(TH - 1.001, Math.max(0, T.v[k] * TH - 0.5));
      const x0 = Math.floor(fx), y0 = fy | 0, ax = fx - x0, ay = fy - y0;
      const xa = (x0 + TW) % TW, xb = (xa + 1) % TW, ya = y0 * TW, yb = Math.min(TH - 1, y0 + 1) * TW;
      const w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
      const k00 = ya + xa, k10 = ya + xb, k01 = yb + xa, k11 = yb + xb, C = t.col;
      r = C[k00 * 3] * w00 + C[k10 * 3] * w10 + C[k01 * 3] * w01 + C[k11 * 3] * w11;
      g = C[k00 * 3 + 1] * w00 + C[k10 * 3 + 1] * w10 + C[k01 * 3 + 1] * w01 + C[k11 * 3 + 1] * w11;
      b = C[k00 * 3 + 2] * w00 + C[k10 * 3 + 2] * w10 + C[k01 * 3 + 2] * w01 + C[k11 * 3 + 2] * w11;
      cl = t.clouds[k00] * w00 + t.clouds[k10] * w10 + t.clouds[k01] * w01 + t.clouds[k11] * w11;
      wet = t.wet[k00] * w00 + t.wet[k10] * w10 + t.wet[k01] * w01 + t.wet[k11] * w11;
    } else { r = flat[0]; g = flat[1]; b = flat[2]; }
    if (wet > 0) { const sp = T.spec[k] * wet * (1 - cl); r += sp; g += sp; b += sp * 0.95; }
    if (cl > 0) { r += (cloud[0] - r) * cl; g += (cloud[1] - g) * cl; b += (cloud[2] - b) * cl; }
    const lit = T.lit[k];
    if (glow && lit < 0.25 && r > 180 && b < 90) { r = r * lit + 120; g = g * lit + 45; b *= lit; }    // Lava glüht nachts
    else { r *= lit; g *= lit; b *= lit; }
    const rim = T.rim[k] * atm;
    d[k] = pack((r + (sky[0] - r) * rim) | 0, (g + (sky[1] - g) * rim) | 0, (b + (sky[2] - b) * rim) | 0, 255 * T.a[k] | 0);
  }
  ctx.putImageData(cv._img, 0, 0);
  if (p.rings) drawRings(ctx, full / 2, size / 2, p);
  cv._done = !!t && (!big || ready[1].has(p));
  return cv;
}

/* Ringe: hintere Hälfte hinter die Kugel (destination-over), vordere Hälfte darüber */
function drawRings(ctx, cc, R, p) {
  const [r, g, b] = rgb(p.colors.rock[0]);
  ctx.save();
  ctx.translate(cc, cc); ctx.rotate(-0.35); ctx.scale(1, 0.28);
  for (const front of [false, true]) {
    ctx.globalCompositeOperation = front ? 'source-over' : 'destination-over';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      if (front) ctx.arc(0, 0, R * (1.3 + i * 0.075), 0, Math.PI); else ctx.arc(0, 0, R * (1.3 + i * 0.075), Math.PI, Math.PI * 2);
      ctx.strokeStyle = `rgba(${r},${g},${b},${[0.3, 0.45, 0.38, 0.12, 0.34, 0.22][i]})`; ctx.lineWidth = R * 0.065; ctx.stroke();
    }
  }
  ctx.restore();
}

/* Kleines, festes Bild für die Systemansicht (zwischengespeichert je Grösse; neu, sobald die Oberfläche fertig ist) */
export function planetThumb(p, size) {
  size = Math.max(8, Math.round(size / 4) * 4);
  let m = thumbCache.get(p);
  if (!m) thumbCache.set(p, (m = new Map()));
  let cv = m.get(size);
  if (!cv || !cv._done) { cv = paintPlanet(p, size, 0.6, cv); m.set(size, cv); }
  return cv;
}
