/* Prozedurale, kachelbare Texturen (ohne Bilddateien): Gras, Erde, Fels, Rinde, Blätter.
   Alle Texturen wiederholen sich nahtlos (periodisches Rauschen) und werden einmal beim Start erzeugt. */
import * as THREE from 'three';
import { rng } from '../core/rng.js';

/* Periodisches Wert-Rauschen: wiederholt sich nach `per` Gitterzellen → nahtlose Kacheln */
function periodicNoise(seed) {
  const r = rng(seed), T = new Float32Array(1024 * 1024);
  for (let i = 0; i < T.length; i++) T[i] = r();
  const at = (x, y, per) => T[((((y % per) + per) % per) * 1024 + (((x % per) + per) % per))];
  const sm = (t) => t * t * (3 - 2 * t);
  function n(x, y, per) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
    const a = at(xi, yi, per), b = at(xi + 1, yi, per), c = at(xi, yi + 1, per), d = at(xi + 1, yi + 1, per);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  /* fbm über u,v in 0..1, base = Gitterzellen der ersten Oktave */
  return (u, v, base, oct = 5, gain = 0.5) => {
    let s = 0, a = 1, norm = 0, f = base;
    for (let o = 0; o < oct; o++) { s += a * n(u * f, v * f, f); norm += a; a *= gain; f *= 2; }
    return s / norm;
  };
}

const SIZE = 512;
function canvasTex(draw, { srgb = true, size = SIZE, repeat = true } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  draw(img.data, size);
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/* Höhen → Normalen-Textur (für feine Unebenheiten) */
function normalFromHeight(H, size, strength) {
  return canvasTex((d) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const l = H[y * size + ((x - 1 + size) % size)], r = H[y * size + ((x + 1) % size)];
      const u = H[((y - 1 + size) % size) * size + x], dn = H[((y + 1) % size) * size + x];
      let nx = (l - r) * strength, ny = (u - dn) * strength, nz = 1;
      const L = Math.hypot(nx, ny, nz); nx /= L; ny /= L; nz /= L;
      const k = (y * size + x) * 4;
      d[k] = (nx * 0.5 + 0.5) * 255; d[k + 1] = (ny * 0.5 + 0.5) * 255; d[k + 2] = (nz * 0.5 + 0.5) * 255; d[k + 3] = 255;
    }
  }, { srgb: false, size });
}

/* Bodenmaterialien: { grass, dirt, rock } je { map, normal } */
export function makeGroundTextures() {
  const N = periodicNoise(4711), M = periodicNoise(911);
  const S = SIZE, out = {};

  // Gras: viele feine Halme von oben, sattes, natürliches Grün mit trockenen Spitzen
  {
    const H = new Float32Array(S * S);
    const map = canvasTex((d) => {
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        const big = N(u, v, 4, 4), mid = N(u, v, 24, 3), fine = M(u, v, 128, 2), streak = M(u * 1, v * 0.25 + u * 0.1, 160, 2);
        const h = fine * 0.6 + streak * 0.4;
        H[y * S + x] = h;
        const dry = clamp01((big - 0.55) * 2.5) * 0.5 + clamp01((fine - 0.78) * 4) * 0.4;
        let r = mix(48, 92, h), g = mix(72, 122, h), b = mix(26, 44, h);
        r = mix(r, 148, dry); g = mix(g, 138, dry); b = mix(b, 70, dry);
        const dark = 0.78 + mid * 0.32;
        const k = (y * S + x) * 4; d[k] = r * dark; d[k + 1] = g * dark; d[k + 2] = b * dark; d[k + 3] = 255;
      }
    });
    out.grass = { map, normal: normalFromHeight(H, S, 3) };
  }
  // Erde: Krümel, kleine Steinchen, feuchte dunkle Stellen
  {
    const H = new Float32Array(S * S);
    const map = canvasTex((d) => {
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        const big = N(u + 0.3, v, 6, 4), fine = M(u, v, 96, 3), peb = M(u + 0.5, v + 0.2, 48, 2);
        const stone = clamp01((peb - 0.68) * 7);
        H[y * S + x] = fine * 0.5 + stone * 0.8;
        let r = mix(82, 128, fine), g = mix(62, 98, fine), b = mix(42, 66, fine);
        const wet = clamp01((0.45 - big) * 2) * 0.35;
        r *= 1 - wet; g *= 1 - wet; b *= 1 - wet * 0.8;
        r = mix(r, 138, stone); g = mix(g, 130, stone); b = mix(b, 118, stone);
        const k = (y * S + x) * 4; d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = 255;
      }
    });
    out.dirt = { map, normal: normalFromHeight(H, S, 4) };
  }
  // Fels: Schichten, Risse, Flechten
  {
    const H = new Float32Array(S * S);
    const map = canvasTex((d) => {
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        const base = N(u, v, 8, 5, 0.55), layer = Math.sin((v + N(u, v, 4, 3) * 0.35) * 6.2832 * 6) * 0.5 + 0.5;
        const crack = clamp01(1 - Math.abs(M(u, v, 12, 3) - 0.5) * 22);
        const lich = clamp01((M(u + 0.7, v + 0.1, 20, 3) - 0.62) * 5);
        const h = base * 0.7 + layer * 0.2 - crack * 0.35;
        H[y * S + x] = h;
        let c = mix(92, 150, base) * (0.88 + layer * 0.14) * (1 - crack * 0.45);
        let r = c * 1.02, g = c * 0.98, b = c * 0.92;
        r = mix(r, 128, lich * 0.6); g = mix(g, 138, lich * 0.6); b = mix(b, 92, lich * 0.6);
        const k = (y * S + x) * 4; d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = 255;
      }
    });
    out.rock = { map, normal: normalFromHeight(H, S, 5) };
  }
  return out;
}

/* Rinde (Längsrillen), kachelbar */
export function makeBarkTexture() {
  const N = periodicNoise(303), S = 256, H = new Float32Array(S * S);
  const map = canvasTex((d) => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      const ridge = Math.abs(Math.sin((u + N(u, v, 6, 3) * 0.25) * 6.2832 * 7));
      const n = N(u, v, 16, 3);
      const h = ridge * 0.7 + n * 0.3;
      H[y * S + x] = h;
      const c = mix(46, 104, h);
      const k = (y * S + x) * 4; d[k] = c * 1.05; d[k + 1] = c * 0.9; d[k + 2] = c * 0.74; d[k + 3] = 255;
    }
  }, { size: S });
  return { map, normal: normalFromHeight(H, S, 6) };
}

/* Leinwand mit Transparenz → Textur. Durchsichtige Pixel bekommen die Blattfarbe statt Weiss/Schwarz,
   sonst entstehen in der Ferne (Mipmaps) helle Säume um Blätter und Nadeln. */
function alphaTexture(canvas, rgb) {
  const S = canvas.width, src = canvas.getContext('2d').getImageData(0, 0, S, S).data;
  const d = new Uint8Array(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3];
    if (a > 8) { d[i] = src[i]; d[i + 1] = src[i + 1]; d[i + 2] = src[i + 2]; }
    else { d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; }
    d[i + 3] = a;
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/* Blätter-Büschel mit Transparenz (für Laubbäume), nicht kachelnd */
export function makeLeafTexture(seed, { hue = [62, 96, 34], spread = 1 } = {}) {
  const r = rng(seed), S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  for (let i = 0; i < 150; i++) {
    const a = r() * 6.2832, rad = Math.sqrt(r()) * S * 0.42 * spread;
    const x = S / 2 + Math.cos(a) * rad, y = S / 2 + Math.sin(a) * rad;
    const len = 14 + r() * 12, w = len * 0.48, rot = r() * 6.2832;
    const l = 0.72 + r() * 0.5 - (rad / (S * 0.42)) * 0.15;
    g.save(); g.translate(x, y); g.rotate(rot);
    g.fillStyle = `rgb(${hue[0] * l | 0},${hue[1] * l | 0},${hue[2] * l | 0})`;
    g.beginPath(); g.moveTo(-len / 2, 0); g.quadraticCurveTo(0, -w, len / 2, 0); g.quadraticCurveTo(0, w, -len / 2, 0); g.fill();
    g.strokeStyle = `rgba(30,45,15,.35)`; g.lineWidth = 1; g.beginPath(); g.moveTo(-len / 2, 0); g.lineTo(len / 2, 0); g.stroke();
    g.restore();
  }
  return alphaTexture(c, [hue[0] * 0.8 | 0, hue[1] * 0.8 | 0, hue[2] * 0.8 | 0]);
}

/* Nadelzweig (für Nadelbäume) mit Transparenz */
export function makeNeedleTexture(seed) {
  const r = rng(seed), S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.strokeStyle = '#3b2c1e'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(S * 0.05, S / 2); g.lineTo(S * 0.98, S / 2); g.stroke();
  for (let i = 0; i < 700; i++) {
    const t = r() * 0.92 + 0.04, x = S * t, side = r() < 0.5 ? -1 : 1;
    const len = (1 - t * 0.6) * S * 0.2 * (0.6 + r() * 0.5);
    const a = side * (0.5 + r() * 0.7) + 0.35;
    const l = 0.7 + r() * 0.5;
    g.strokeStyle = `rgb(${34 * l | 0},${62 * l | 0},${36 * l | 0})`;
    g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(x, S / 2); g.lineTo(x + Math.cos(a) * len * 0.4, S / 2 + Math.sin(a) * len); g.stroke();
  }
  return alphaTexture(c, [30, 52, 30]);
}

/* Kachelbares 3D-Rauschen (Gradienten-Rauschen) für Wolken und Wolkenschatten: size³ Werte, `cells` Gitterzellen
   je Wiederholung. Mittelwert 0,5, Streuung 0,15 (die Shader rechnen damit). Einmal beim Start, ca. 0,1 s. */
export function makeNoise3D(seed, size = 128, cells = 16) {
  const r = rng(seed), G = new Float32Array(cells * cells * cells * 3);
  for (let i = 0; i < G.length; i += 3) {
    // zufällige Richtung auf der Kugel
    const z = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    G[i] = s * Math.cos(a); G[i + 1] = s * Math.sin(a); G[i + 2] = z;
  }
  const V = new Float32Array(size * size * size), step = cells / size;
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  let sum = 0, sum2 = 0;
  for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const px = x * step, py = y * step, pz = z * step;
    const xi = Math.floor(px), yi = Math.floor(py), zi = Math.floor(pz);
    const fx = px - xi, fy = py - yi, fz = pz - zi;
    let v = 0;
    for (let c = 0; c < 8; c++) {
      const ox = c & 1, oy = (c >> 1) & 1, oz = c >> 2;
      const g = ((((zi + oz) % cells) * cells + ((yi + oy) % cells)) * cells + ((xi + ox) % cells)) * 3;
      const dx = fx - ox, dy = fy - oy, dz = fz - oz;
      const w = (ox ? fade(fx) : 1 - fade(fx)) * (oy ? fade(fy) : 1 - fade(fy)) * (oz ? fade(fz) : 1 - fade(fz));
      v += w * (G[g] * dx + G[g + 1] * dy + G[g + 2] * dz);
    }
    const k = (z * size + y) * size + x;
    V[k] = v; sum += v; sum2 += v * v;
  }
  const n = V.length, mean = sum / n, sd = Math.sqrt(sum2 / n - mean * mean);
  const data = new Uint8Array(n);
  for (let i = 0; i < n; i++) data[i] = Math.max(0, Math.min(255, Math.round((0.5 + (V[i] - mean) / sd * 0.15) * 255)));
  const tex = new THREE.Data3DTexture(data, size, size, size);
  tex.format = THREE.RedFormat;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.generateMipmaps = false;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return tex;
}
