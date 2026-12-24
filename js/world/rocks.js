/* Gesteinsarten und Felsformationen (Prompt 07c).
   13 Gesteinsarten mit eigener Form und eigenem Material: Granit, Moosstein, Basalt, Sandstein, Marmor, Obsidian,
   Kristallquarz, Lavagestein, Eisfels, Erzadern (Eisen, Kupfer, Gold, Titan), Leuchtgestein, Schichtgestein und
   Säulenbasalt. Dazu grosse Formationen: Felsbögen, Findlinge, Säulenfelder und schwebende Felsen.
   - Jede Art ist ein Bauplan (build) aus verformten Kugeln, Prismen, Platten oder Röhren. Farbe und Leuchten
     liegen je Ecke in der Geometrie (Attribute color und glow), Texturen kommen aus dem gemeinsamen Gesteins-Shader
     (dreiseitige Projektion der Felstextur, Normalen, Moos auf Oberseiten, Leuchten).
   - Welche Arten auf einem Planeten vorkommen, sagt ROCK_SETS (je Planetentyp); wo genau, sagen Biom und Boden.
   - Verteilt wird wie bei den Bäumen auf dem festen Kugel-Raster (js/world/sphere.js), alles aus dem Seed.
   - Jeder Fels hat eine feste Nummer (Zelle × 1000 + Platz). Abgebaute Felsen stehen in removed und werden
     nicht mehr gezeichnet (gespeichert je Planet in main.js).
   Abbauen selbst: js/player/mining.js. Ausbeute: js/world/resources.js. */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, mixSeed } from '../core/rng.js';
import { anchor, release } from '../core/origin.js';
import { ATMO } from '../render/atmosphere.js';
import { createSectored } from '../render/sectors.js';
import { ruinSite, RUIN_RADIUS, cellN } from './ruins.js';
import { cellsAround, cellDir, tangentBasis } from './sphere.js';
import { inOutpost } from './outpost.js';
import { inDeposit } from './deposits.js';
import { inCrash } from './crashsite.js';
import { rockLook } from './terrain.js';
import { hexToLinear } from './planettypes.js';
import { ivyColors, ivyMaterial, vinesOnRock } from './exoflora.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const lumOf = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
const toLum = (c, L) => mul(c, L / (lumOf(c) || 1e-4));

const SMALL_FAR = 900, SMALL_NEAR = 120;       // kleine Felsen: Sichtweite, bis hier fein und mit Schatten
const FINE = 12;                               // Unterteilung der nahen Stufe (three.js: 12 → ~1700 Ecken, fern 4 → ~250)
const BIG_FAR = 1500, BIG_NEAR = 320;          // Formationen (Bögen, Säulen, Findlinge, Schwebefelsen)
const STEP = 32;                               // alle STEP Meter neu verteilen
const MAX_SMALL = 1400, MAX_BIG = 260;         // je Art und Sektor

/* ---------- Bausteine ---------- */
/* Farbe und Leuchten je Ecke anhängen. col(x, y, z, nx, ny, nz) → [r, g, b], glow(...) → 0..1 */
export function finish(g, col, glow) {
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (!g.attributes.normal) g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), gl = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i);
    const v = typeof col === 'function' ? col(x, y, z, nx, ny, nz) : col;
    c[i * 3] = v[0]; c[i * 3 + 1] = v[1]; c[i * 3 + 2] = v[2];
    gl[i] = glow ? glow(x, y, z, nx, ny, nz) : 0;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('glow', new THREE.BufferAttribute(gl, 1));
  if (!g.index) { const idx = new Uint32Array(p.count); for (let i = 0; i < p.count; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); }
  return g;
}
const merge = (list) => { const g = mergeGeometries(list.filter(Boolean)); list.forEach((x) => x?.dispose()); return g; };

/* Verformte Kugel: der Grundbaustein für runde Felsen.
   a1/f1: grosse Beulen, a2/f2: feine Beulen, flat: ab hier flache Unterseite, steps: kantige Blöcke (0..1),
   grooves: waagrechte Rillen (Sandstein), smooth: weiche Normalen (sonst Facetten wie bei Obsidian) */
export function lumpy(r, nz, o) {
  let g = new THREE.IcosahedronGeometry(1, o.detail);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  if (o.smooth !== false) g = mergeVertices(g);
  const p = g.attributes.position, v = V(), off = r.range(0, 100);
  const a1 = o.a1 ?? 0.22, f1 = o.f1 ?? 1.2, a2 = o.a2 ?? 0.07, f2 = o.f2 ?? 3.5;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let n = nz.n3(v.x * f1 + off, v.y * f1, v.z * f1) * a1 + nz.n3(v.x * f2 + off, v.y * f2, v.z * f2) * a2;
    if (o.steps) n = n * (1 - o.steps) + Math.round(n * 5) / 5 * o.steps;
    if (o.grooves) n += Math.sin(v.y * 17 + nz.n3(v.x * 2 + off, v.y * 0.6, v.z * 2) * 2.5) * o.grooves;
    const flat = Math.max(0, -v.y - (o.flat ?? 0.25)) * 0.8;
    v.multiplyScalar(1 + n); v.y += flat;
    if (o.under) { if (v.y < 0) { const d = -v.y; v.y *= 1 + d * o.under; v.x *= 1 - d * 0.35; v.z *= 1 - d * 0.35; } else v.y *= 0.55; }
    v.x *= o.sx ?? 1; v.y *= o.sy ?? 1; v.z *= o.sz ?? 1;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/* Sechseckiges Prisma mit Spitze (Kristall), entlang +Y, Fuss bei 0 */
function prism(len, rad, tip = 0.3) {
  const body = new THREE.CylinderGeometry(rad, rad * 1.05, len * (1 - tip), 6, 1, true).translate(0, len * (1 - tip) / 2, 0);
  const cone = new THREE.ConeGeometry(rad, len * tip, 6, 1, true).translate(0, len * (1 - tip) + len * tip / 2, 0);
  const g = mergeGeometries([body.toNonIndexed(), cone.toNonIndexed()]);
  body.dispose(); cone.dispose();
  g.deleteAttribute('uv'); g.computeVertexNormals();      // Facetten: Kristalle haben glatte, scharfe Flächen
  return g;
}
/* Geometrie in Richtung dir drehen und an at setzen */
function orient(g, at, dir) {
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize()));
  return g.translate(at.x, at.y, at.z);
}

/* ---------- Farben je Planet ---------- */
/* PAL: Fels des Planeten (base), Akzent, Sand, ob es die Erde ist */
function palette(profile) {
  const look = rockLook();
  const c = profile.plants?.colors || null;
  const accent = c ? hexToLinear(c.accent) : [0.25, 0.85, 0.8];
  const ground = c ? c.ground.map(hexToLinear) : null;
  return {
    base: look.color, earth: profile.earth, type: profile.type, accent,
    sand: profile.colors?.sand || [0.46, 0.3, 0.15], ground,
    tex: look.tex, texAvg: look.avg,
  };
}
const vary = (c, k, x, y, z) => { const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return mul(c, 1 - k + 2 * k * (n - Math.floor(n))); };

/* ---------- Die Gesteinsarten ----------
   build(r, lod, nz, P) → { stone, gloss?, metal? } (Geometrien mit color + glow). lod 0 = nah, 1 = fern.
   mat: Material des Steins; size: Grössen-Faktor; sink: wie tief in den Boden (Anteil der Grösse);
   big: Formation (weiter sichtbar); mine: abbaubar; hard: Sekunden zum Abbauen bei Grösse 1; yield: Ausbeute;
   ivy: darf Ranken tragen; clump: Arten mit Gruppen-Rauschen (m) */
const KINDS = {
  granit: {
    name: 'Granit', mat: 'stone', size: 1, sink: 0.3, mine: 1, hard: 1.6, ivy: 1, yield: [['stein', 3, 1]],
    build: (r, lod, nz, P) => {
      const g = lumpy(r, nz, { detail: lod ? 4 : FINE, sx: r.range(0.9, 1.5), sy: r.range(0.5, 0.85), sz: r.range(0.8, 1.3) });
      return { stone: finish(g, (x, y, z) => vary(P.base, 0.1, x, y, z)) };
    },
  },
  moosstein: {
    name: 'Moosstein', mat: 'mossy', size: 0.9, sink: 0.3, mine: 1, hard: 1.4, ivy: 1, yield: [['stein', 2, 1], ['moos', 2, 1]],
    build: (r, lod, nz, P) => {
      const g = lumpy(r, nz, { detail: lod ? 4 : FINE, a1: 0.15, a2: 0.04, sx: r.range(1, 1.35), sy: r.range(0.62, 0.8), sz: r.range(0.9, 1.2) });
      return { stone: finish(g, (x, y, z) => vary(mul(P.base, 0.85), 0.12, x, y, z)) };
    },
  },
  basalt: {
    name: 'Basalt', mat: 'stone', size: 1, sink: 0.3, mine: 1, hard: 2, ivy: 1, yield: [['stein', 3, 1], ['eisen', 1, 0.25]],
    build: (r, lod, nz, P) => {
      const dark = P.earth ? [0.042, 0.042, 0.047] : mix(mul(P.base, 0.45), [0.04, 0.04, 0.045], 0.5);
      const g = lumpy(r, nz, { detail: lod ? 4 : FINE, a1: 0.26, a2: 0.05, steps: 0.75, sx: r.range(1, 1.4), sy: r.range(0.6, 0.95), sz: r.range(0.8, 1.2) });
      return { stone: finish(g, (x, y, z, nx, ny) => vary(mix(dark, mul(dark, 1.6), Math.max(0, ny) * 0.4), 0.08, x, y, z)) };
    },
  },
  sandstein: {
    name: 'Sandstein', mat: 'sand', size: 1.1, sink: 0.25, mine: 1, hard: 1.1, clump: 260, yield: [['sand', 3, 1], ['stein', 1, 1]],
    build: (r, lod, nz, P) => {
      const t0 = [0.42, 0.19, 0.075], t1 = [0.6, 0.38, 0.19], t2 = [0.3, 0.11, 0.05], off = r.range(0, 9);
      const g = lumpy(r, nz, { detail: lod ? 4 : FINE, a1: 0.2, a2: 0.04, grooves: lod ? 0 : 0.028, sx: r.range(1.1, 1.5), sy: r.range(0.55, 0.8), sz: r.range(0.9, 1.3) });
      return {
        stone: finish(g, (x, y, z) => {
          const b = Math.sin(y * 13 + off + nz.n3(x * 1.5, y * 0.4, z * 1.5) * 1.6) * 0.5 + 0.5, c = b > 0.75 ? mix(t0, t2, (b - 0.75) * 4) : mix(t1, t0, b / 0.75);
          return vary(P.earth ? c : mix(c, P.sand, 0.35), 0.06, x, y, z);
        }),
      };
    },
  },
  marmor: {
    name: 'Marmor', mat: 'polished', size: 0.95, sink: 0.3, mine: 1, hard: 1.8, clump: 220, yield: [['marmor', 3, 1]],
    build: (r, lod, nz, P) => {
      const white = P.type === 'kristall' || P.type === 'exotisch' ? mix([0.72, 0.7, 0.68], P.accent, 0.12) : [0.74, 0.72, 0.68];
      const vein = [0.22, 0.22, 0.25], off = r.range(0, 50);
      const g = lumpy(r, nz, { detail: lod ? 4 : FINE, a1: 0.16, f1: 1, a2: 0.03, sx: r.range(1, 1.3), sy: r.range(0.7, 0.95), sz: r.range(0.85, 1.15) });
      return {
        stone: finish(g, (x, y, z) => {
          const v1 = 1 - sstep(0, 0.07, Math.abs(nz.n3(x * 1.2 + off, y * 1.2, z * 1.2))), v2 = 1 - sstep(0, 0.05, Math.abs(nz.n3(x * 3.1, y * 3.1 + off, z * 3.1)));
          return mix(white, vein, Math.max(v1 * 0.85, v2 * 0.4));
        }),
      };
    },
  },
  obsidian: {
    name: 'Obsidian', mat: 'glass', size: 0.8, sink: 0.25, mine: 1, hard: 2.4, clump: 200, yield: [['obsidian', 2, 1]],
    build: (r, lod, nz) => {
      const g = lumpy(r, nz, { detail: lod ? 2 : 4, smooth: false, a1: 0.32, f1: 1.4, a2: 0.1, f2: 2.6, sx: r.range(0.8, 1.2), sy: r.range(0.7, 1.1), sz: r.range(0.7, 1.1) });
      return { stone: finish(g, (x, y, z) => vary([0.011, 0.009, 0.015], 0.3, x, y, z)) };
    },
  },
  quarz: {
    name: 'Kristallquarz', mat: 'stone', size: 0.8, sink: 0.25, mine: 1, hard: 1.9, clump: 160, yield: [['quarz', 3, 1], ['edelstein', 1, 0.15]],
    build: (r, lod, nz, P) => {
      const base = lumpy(r, nz, { detail: lod ? 3 : 8, a1: 0.2, sx: r.range(0.9, 1.2), sy: 0.45, sz: r.range(0.8, 1.1) });
      // Kristallfarbe: auf der Erde klar oder rosa, sonst aus der Akzentfarbe des Planeten
      const tint = P.earth ? (r() < 0.35 ? [0.5, 0.3, 0.36] : [0.5, 0.54, 0.58]) : mix(toLum(P.accent, 0.38), [0.6, 0.62, 0.68], 0.2);
      const cr = [], n = lod ? 4 : r.int(6, 10);
      for (let i = 0; i < n; i++) {
        const a = r() * 6.283, t = i === 0 ? 0 : r.range(0.25, 0.7);
        const dir = V(Math.cos(a) * t, 1, Math.sin(a) * t);
        const len = (i === 0 ? 1.5 : r.range(0.6, 1.2)) * (lod ? 1.1 : 1), rad = len * r.range(0.11, 0.16);
        cr.push(orient(prism(len, rad, 0.28), V(Math.cos(a) * t * 0.5, 0.12, Math.sin(a) * t * 0.5), dir));
      }
      const gl = merge(cr);
      return {
        stone: finish(base, (x, y, z) => vary(mul(P.base, 0.8), 0.1, x, y, z)),
        gloss: finish(gl, (x, y) => mix(mul(tint, 0.8), tint, sstep(0, 1.4, y)), (x, y) => 0.08 + 0.14 * sstep(0.3, 1.5, y)),
      };
    },
  },
  lava: {
    name: 'Lavagestein', mat: 'ember', size: 1, sink: 0.3, mine: 1, hard: 1.7, yield: [['stein', 2, 1], ['schwefel', 1, 0.7]],
    build: (r, lod, nz) => {
      const off = r.range(0, 40);
      const crack = (x, y, z) => 1 - sstep(0.02, 0.07, Math.abs(nz.n3(x * 1.7 + off, y * 1.7, z * 1.7)));
      const g = lumpy(r, nz, { detail: lod ? 4 : FINE, a1: 0.24, a2: 0.12, f2: 5, sx: r.range(0.9, 1.4), sy: r.range(0.55, 0.85), sz: r.range(0.8, 1.2) });
      return {
        stone: finish(g, (x, y, z) => { const k = crack(x, y, z); return k > 0.1 ? mix([0.03, 0.02, 0.018], [0.9, 0.3, 0.05], k) : vary([0.028, 0.025, 0.025], 0.25, x * 3, y * 3, z * 3); },
          (x, y, z) => crack(x, y, z) * (0.6 + 0.4 * sstep(0.3, -0.4, y))),
      };
    },
  },
  eis: {
    name: 'Eisfels', mat: 'ice', size: 1.05, sink: 0.3, mine: 1, hard: 1.2, yield: [['eis', 3, 1]],
    build: (r, lod, nz) => {
      const off = r.range(0, 30);
      const g = lumpy(r, nz, { detail: lod ? 4 : FINE, a1: 0.18, a2: 0.035, sx: r.range(1, 1.4), sy: r.range(0.6, 0.9), sz: r.range(0.9, 1.3) });
      return {
        stone: finish(g, (x, y, z, nx, ny) => {
          const deep = 1 - sstep(0, 0.09, Math.abs(nz.n3(x * 1.5 + off, y * 1.5, z * 1.5)));
          const c = mix([0.48, 0.64, 0.78], [0.16, 0.34, 0.58], deep * 0.8);
          return mix(c, [0.82, 0.88, 0.94], sstep(0.55, 0.9, ny) * 0.8);       // Reif oben
        }, (x, y, z) => 0.05 * (1 - sstep(0, 0.09, Math.abs(nz.n3(x * 1.5 + off, y * 1.5, z * 1.5))))),
      };
    },
  },
  leucht: {
    name: 'Leuchtgestein', mat: 'glow', size: 0.95, sink: 0.3, mine: 1, hard: 1.8, clump: 180, yield: [['lumen', 2, 1], ['stein', 1, 1]],
    build: (r, lod, nz, P) => {
      const off = r.range(0, 60), gc = mul(P.accent, 0.9 / (Math.max(...P.accent) || 1));
      const vein = (x, y, z) => Math.max(1 - sstep(0.02, 0.06, Math.abs(nz.n3(x * 1.4 + off, y * 1.4, z * 1.4))), sstep(0.55, 0.7, nz.n3(x * 4.5, y * 4.5 + off, z * 4.5)));
      const dark = mix(mul(P.base, 0.4), [0.03, 0.03, 0.045], 0.5);
      const g = lumpy(r, nz, { detail: lod ? 4 : FINE, a1: 0.22, a2: 0.06, sx: r.range(0.9, 1.3), sy: r.range(0.6, 0.9), sz: r.range(0.8, 1.2) });
      return { stone: finish(g, (x, y, z) => mix(vary(dark, 0.1, x, y, z), mul(gc, 0.5), vein(x, y, z)), (x, y, z) => vein(x, y, z)) };
    },
  },
  schicht: {
    name: 'Schichtgestein', mat: 'sand', size: 1, sink: 0.3, mine: 1, hard: 1.7, yield: [['stein', 3, 1], ['sand', 1, 0.5]],
    build: (r, lod, nz, P) => {
      const bands = P.earth ? [[0.3, 0.25, 0.18], [0.1, 0.085, 0.07], [0.37, 0.3, 0.2], [0.17, 0.135, 0.1], [0.27, 0.2, 0.13]]
        : [mul(P.base, 1.2), mul(P.base, 0.7), P.ground ? toLum(P.ground[1], lumOf(P.base)) : mul(P.base, 1.4), mul(P.base, 0.95), mul(P.base, 1.3)];
      // ein Block mit waagrechten Lagen: jede Lage springt etwas vor oder zurück (Stufen), dazu leicht schräg gestellt
      const L = r.range(3.2, 4.6), off = r.range(0, 20);
      const g = lumpy(r, nz, { detail: lod ? 4 : FINE, a1: 0.16, a2: 0.04, sx: r.range(1.2, 1.5), sy: r.range(0.7, 0.9), sz: r.range(0.9, 1.15) });
      const p = g.attributes.position, v = V();
      const layer = (y) => Math.floor(y * L + off);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const k = layer(v.y), t = v.y * L + off - k, ledge = 1 + 0.09 * Math.sin(k * 2.7) + 0.05 * sstep(0.75, 1, t) - 0.04 * sstep(0, 0.12, 0.12 - t);
        v.x *= ledge; v.z *= ledge;
        p.setXYZ(i, v.x, v.y, v.z);
      }
      g.rotateZ(r.range(-0.22, 0.22)); g.rotateX(r.range(-0.12, 0.12));
      g.computeVertexNormals();
      return { stone: finish(g, (x, y, z) => { const k = Math.floor(y * L + off + nz.n3(x * 0.8, y * 0.3, z * 0.8) * 0.25); return vary(bands[((k % 5) + 5) % 5], 0.06, x, y, z); }) };
    },
  },
  saeulen: {
    name: 'Säulenbasalt', mat: 'stone', size: 1, sink: 0.06, mine: 1, hard: 2.6, big: 1, yield: [['stein', 5, 1], ['eisen', 1, 0.3]],
    build: (r, lod) => {
      // Säulen im Sechseck-Raster, aussen niedriger, oben leicht schräg abgebrochen
      const cells = [[0, 0]];
      for (let ring = 1; ring <= 3 && cells.length < 19; ring++) {
        let q = -ring, s = ring;
        const dirs = [[1, -1], [1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1]];
        for (const [dq, ds] of dirs) for (let k = 0; k < ring; k++) { cells.push([q, s]); q += dq; s += ds; }
      }
      const n = r.int(7, 16), D = 0.62, parts = [];
      for (let i = 0; i < n; i++) {
        const [q, s] = cells[i], x = D * (q + s / 2), z = D * s * 0.866, d = Math.hypot(x, z);
        const h = Math.max(0.5, (2.8 + r() * 1.6) * (1 - d / 3.2) + (r() < 0.2 ? -1.2 : 0));
        const g = new THREE.CylinderGeometry(0.29, 0.32, h, 6, lod ? 1 : 2).rotateY(Math.PI / 6);
        const p = g.attributes.position, tx = r.range(-0.12, 0.12), tz = r.range(-0.12, 0.12);
        for (let k = 0; k < p.count; k++) if (p.getY(k) > h / 2 - 1e-3) p.setY(k, p.getY(k) + p.getX(k) * tx + p.getZ(k) * tz);
        g.translate(x, h / 2 - 0.3, z);
        const c = vary([0.05, 0.05, 0.055], 0.15, x, h, z);
        parts.push(finish(g.toNonIndexed(), (px, py, pz, nx, ny) => mix(c, [0.11, 0.105, 0.095], ny > 0.5 ? 0.6 : sstep(h - 1.5, h, py) * 0.25)));
        g.dispose();
      }
      return { stone: merge(parts) };
    },
  },
  findling: {
    name: 'Findling', mat: 'stone', size: 1, sink: 0.35, mine: 0, big: 1, ivy: 1,
    build: (r, lod, nz, P) => {
      const g = lumpy(r, nz, { detail: lod ? 4 : FINE, a1: 0.13, f1: 0.9, a2: 0.035, sx: r.range(1.1, 1.4), sy: r.range(0.65, 0.85), sz: r.range(0.9, 1.2) });
      return { stone: finish(g, (x, y, z) => vary(mul(P.base, 1.15), 0.06, x, y, z)) };
    },
  },
  bogen: {
    name: 'Felsbogen', mat: 'sand', size: 1, sink: 0.05, mine: 0, big: 1,
    build: (r, lod, nz, P) => {
      const L = r.range(5, 7.5), H = r.range(6, 8.5), pts = [];
      for (let i = 0; i <= 12; i++) {
        const a = i / 12 * Math.PI;
        pts.push(V(-Math.cos(a) * L, Math.pow(Math.sin(a), 0.8) * H - (i === 0 || i === 12 ? 2 : 0), Math.sin(a * 2) * 0.4));
      }
      const curve = new THREE.CatmullRomCurve3(pts), segs = lod ? 24 : 72, rad = lod ? 8 : 18;
      const g0 = new THREE.TubeGeometry(curve, segs, 1, rad, false);
      const p = g0.attributes.position, c = V(), v = V(), off = r.range(0, 50), depth = r.range(1.9, 2.6);
      // Ring für Ring (die Röhre ist Ring nach Ring gebaut): dicke Füsse, schlanker Scheitel, dazu Beulen
      for (let i = 0; i < p.count; i++) {
        const t = Math.floor(i / (rad + 1)) / segs;
        curve.getPointAt(t, c);
        v.fromBufferAttribute(p, i);
        // Füsse breit ausgestellt, Scheitel schlanker; quer zum Bogen deutlich tiefer (Felsplatte statt Röhre)
        const e = Math.abs(t - 0.5) * 2;
        const thick = 1.1 + 0.7 * e * e + 1.6 * Math.pow(e, 8);
        const n = nz.n3(v.x * 0.3 + off, v.y * 0.3, v.z * 0.3) * 0.38 + nz.n3(v.x * 1.1, v.y * 1.1 + off, v.z * 1.1) * 0.1
          + Math.abs(nz.n3(v.x * 2.6, v.y * 0.6, v.z * 2.6 + off)) * 0.06;
        v.sub(c);
        v.x *= thick * (1 + n); v.y *= thick * 0.9 * (1 + n);
        v.z *= thick * depth * (1 + n * 0.8);
        v.add(c);
        p.setXYZ(i, v.x, v.y, v.z);
      }
      g0.deleteAttribute('uv'); g0.deleteAttribute('normal');
      const g = mergeVertices(g0);
      g0.dispose();
      g.computeVertexNormals();
      const warm = P.earth || P.type === 'wueste' || P.type === 'ozean';
      const t0 = warm ? [0.42, 0.2, 0.08] : mul(P.base, 1.1), t1 = warm ? [0.58, 0.36, 0.18] : mul(P.base, 1.4), t2 = warm ? [0.3, 0.12, 0.05] : mul(P.base, 0.75);
      return {
        stone: finish(g, (x, y, z) => {
          const b = Math.sin(y * 2.2 + off + nz.n3(x * 0.3, y * 0.1, z * 0.3) * 2) * 0.5 + 0.5;
          return vary(b > 0.7 ? mix(t0, t2, (b - 0.7) / 0.3) : mix(t1, t0, b / 0.7), 0.05, x, y, z);
        }),
      };
    },
  },
  schwebe: {
    name: 'Schwebefels', mat: 'mossy', size: 1, sink: 0, mine: 0, big: 1,
    build: (r, lod, nz, P) => {
      const g = lumpy(r, nz, { detail: lod ? 4 : FINE, a1: 0.2, a2: 0.06, flat: 9, under: 2.2, sx: r.range(1, 1.3), sy: r.range(0.8, 1.1), sz: r.range(0.9, 1.2) });
      return { stone: finish(g, (x, y, z) => vary(mix(P.base, mul(P.base, 0.55), sstep(0, -1.5, y)), 0.08, x, y, z)) };
    },
  },
};
/* Erzadern: Grundfels mit farbiger Ader (Oxid) und glänzenden Metall-Nuggets darin */
const ORES = {
  erz_eisen: { name: 'Erzader (Eisen)', res: 'eisen', stain: [0.22, 0.07, 0.03], metal: [0.55, 0.53, 0.52], hard: 2 },
  erz_kupfer: { name: 'Erzader (Kupfer)', res: 'kupfer', stain: [0.04, 0.2, 0.15], metal: [0.95, 0.55, 0.38], hard: 1.8 },
  erz_gold: { name: 'Erzader (Gold)', res: 'gold', stain: [0.25, 0.18, 0.08], metal: [1, 0.74, 0.3], hard: 2.2 },
  erz_titan: { name: 'Erzader (Titan)', res: 'titan', stain: [0.08, 0.1, 0.14], metal: [0.62, 0.66, 0.72], hard: 2.8 },
};
for (const [key, o] of Object.entries(ORES)) {
  KINDS[key] = {
    name: o.name, mat: 'stone', size: 0.9, sink: 0.3, mine: 1, hard: o.hard, clump: 140, ore: 1, yield: [[o.res, 3, 1], ['stein', 1, 1]],
    build: (r, lod, nz, P) => {
      const off = r.range(0, 70);
      const vein = (x, y, z) => 1 - sstep(0.04, 0.14, Math.abs(nz.n3(x * 1.3 + off, y * 1.3, z * 1.3)));
      const g = lumpy(r, nz, { detail: lod ? 4 : FINE, sx: r.range(0.9, 1.3), sy: r.range(0.6, 0.85), sz: r.range(0.8, 1.2) });
      const stone = finish(g, (x, y, z) => mix(vary(mul(P.base, 0.75), 0.1, x, y, z), o.stain, vein(x, y, z) * 0.85));
      // Nuggets auf Ecken in der Ader
      const p = stone.attributes.position, nn = stone.attributes.normal, nug = [], want = lod ? 9 : 34;
      const cand = [];
      for (let i = 0; i < p.count; i++) if (vein(p.getX(i), p.getY(i), p.getZ(i)) > 0.55 && p.getY(i) > -0.2) cand.push(i);
      for (let k = 0; k < want && cand.length; k++) {
        const i = cand[Math.floor(r() * cand.length)], s = (lod ? 0.09 : 0.03) + r() * (lod ? 0.04 : 0.04);
        // Gemeinsame Ecken (weich schattiert), dann jede Ecke etwas verschoben: unregelmässige Brocken statt Perlen
        let b = new THREE.IcosahedronGeometry(s, lod ? 0 : 1);
        b.deleteAttribute('uv'); b.deleteAttribute('normal');
        b = mergeVertices(b);
        const bp = b.attributes.position;
        for (let j = 0; j < bp.count; j++) {
          const k = 0.7 + r() * 0.55;
          bp.setXYZ(j, bp.getX(j) * k, bp.getY(j) * k, bp.getZ(j) * k);
        }
        b.scale(r.range(0.8, 1.4), 1, 1);
        b.scale(1, r.range(0.5, 0.9), 1);
        const at = V(p.getX(i), p.getY(i), p.getZ(i)).addScaledVector(V(nn.getX(i), nn.getY(i), nn.getZ(i)), s * 0.25);
        nug.push(orient(b, at, V(nn.getX(i), nn.getY(i), nn.getZ(i))));
      }
      let metal = null;
      if (nug.length) { const mg = merge(nug); mg.computeVertexNormals(); metal = finish(mg, (x, y, z) => vary(o.metal, 0.12, x, y, z)); }
      return { stone, metal };
    },
  };
}
export const ROCK_KINDS = KINDS;

/* ---------- Welche Gesteine wo ----------
   Gewicht je Art für kleine Felsen; field = Säulenfelder je Zelle, arch = Felsbögen je Zelle, erratic = Findlinge. */
const ROCK_SETS = {
  gemaessigt: { w: { granit: 1, moosstein: 0.8, basalt: 0.35, schicht: 0.4, sandstein: 0.3, marmor: 0.22, quarz: 0.1, eis: 0.4, erz_eisen: 0.14, erz_kupfer: 0.09, erz_gold: 0.035, erz_titan: 0.02 }, field: 0.05, arch: 0.02, erratic: 0.45 },
  ozean: { w: { basalt: 1, moosstein: 0.5, granit: 0.6, sandstein: 0.45, schicht: 0.3, erz_kupfer: 0.1, erz_eisen: 0.06 }, field: 0.1, arch: 0.05, erratic: 0.12 },
  dschungel: { w: { moosstein: 1.3, granit: 0.6, schicht: 0.6, basalt: 0.3, marmor: 0.15, erz_gold: 0.05, erz_eisen: 0.06 }, field: 0.02, arch: 0.025, erratic: 0.25 },
  wueste: { w: { sandstein: 1.5, schicht: 0.8, granit: 0.4, obsidian: 0.06, quarz: 0.06, erz_kupfer: 0.13, erz_gold: 0.06, erz_eisen: 0.08 }, field: 0, arch: 0.1, erratic: 0.05 },
  eis: { w: { eis: 1.5, granit: 0.5, basalt: 0.4, schicht: 0.3, quarz: 0.15, erz_titan: 0.08, erz_eisen: 0.06 }, field: 0.02, arch: 0, erratic: 0.25 },
  vulkan: { w: { lava: 1.3, basalt: 1, obsidian: 0.55, erz_eisen: 0.12, erz_titan: 0.08, erz_gold: 0.04 }, field: 0.14, arch: 0, erratic: 0 },
  giftig: { w: { schicht: 1, sandstein: 0.5, leucht: 0.3, granit: 0.4, erz_kupfer: 0.15, erz_eisen: 0.08 }, field: 0, arch: 0.02, erratic: 0.05 },
  kristall: { w: { quarz: 1.3, marmor: 0.8, leucht: 0.5, obsidian: 0.3, granit: 0.4, erz_titan: 0.1 }, field: 0.03, arch: 0.04, erratic: 0.1 },
  pilz: { w: { moosstein: 1, leucht: 0.5, schicht: 0.6, granit: 0.5, erz_kupfer: 0.08 }, field: 0, arch: 0.02, erratic: 0.18 },
  tot: { w: { basalt: 1, granit: 0.8, schicht: 0.5, obsidian: 0.15, erz_eisen: 0.12, erz_titan: 0.1, erz_gold: 0.04 }, field: 0.02, arch: 0, erratic: 0.3 },
  exotisch: { w: { leucht: 0.8, marmor: 0.7, quarz: 0.4, granit: 0.6, schicht: 0.4, erz_gold: 0.06, erz_titan: 0.06 }, field: 0.02, arch: 0.06, erratic: 0.15 },
  // Kleine Körper (Prompt 08): Kometen aus Eis und dunklem Gestein, Asteroiden voller Brocken und Erz
  komet: { w: { eis: 1.4, basalt: 0.9, obsidian: 0.3, schicht: 0.4 }, field: 0, arch: 0.015, erratic: 0.45 },
  asteroid: { w: { basalt: 1, granit: 0.7, schicht: 0.45, obsidian: 0.2, erz_eisen: 0.1, erz_kupfer: 0.06, erz_titan: 0.08, erz_gold: 0.03 }, field: 0.03, arch: 0.015, erratic: 0.6 },
};
/* Vorliebe einer Art für Biom (B: Küste, Wiese, Wald, Hochland, Steppe, Tundra, Sumpf) und Boden (W: Bewuchs, Erde, Fels, Sand, Schnee) */
function affinity(key, B, W, iceWorld) {
  switch (key) {
    case 'eis': return iceWorld ? 1 : W[4] * 2.5 + B[5] * 0.8;
    case 'sandstein': return 0.15 + B[4] * 1.5 + B[0] * 0.8 + W[3] * 1.2;
    case 'marmor': return 0.15 + B[3] * 1.5 + W[2] * 0.8;
    case 'moosstein': return 0.1 + B[2] * 1.6 + B[6] * 1.2 + B[1] * 0.3;
    case 'basalt': return 0.4 + W[2] + B[0] * 0.6;
    case 'schicht': return 0.25 + W[2] * 1.2 + B[3] + B[4] * 0.5;
    case 'quarz': return 0.2 + B[3] + W[2];
    case 'granit': return 0.6 + W[2] * 0.6 + B[1] * 0.3 - W[4] * 0.3;
    default: return key.startsWith('erz') ? 0.2 + W[2] * 1.5 + B[3] : 1;
  }
}

/* ---------- Gesteins-Shader ----------
   Ein Material-Baustein für alle Gesteine: Farbe je Ecke × Felstextur (dreiseitige Projektion, keine Verzerrung
   auf Oberseiten), Normalen aus der Textur, Moos auf flachen Oberseiten (nach „oben“ des Felsens), Leuchten je Ecke.
   Gerechnet wird im Raum des Felsens, darum bleibt alles beim Ursprungs-Sprung ruhig. */
export const ROCK_U = { glow: { value: 0.2 } };
export function rocksTick() { ROCK_U.glow.value = 0.18 + 1.5 * (1 - (ATMO.camDay ?? 1)); }

const NOISE_GLSL = `
  float rkHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float rkNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(rkHash(i), rkHash(i + vec3(1,0,0)), f.x), mix(rkHash(i + vec3(0,1,0)), rkHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(rkHash(i + vec3(0,0,1)), rkHash(i + vec3(1,0,1)), f.x), mix(rkHash(i + vec3(0,1,1)), rkHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  vec3 rkTri(vec3 n) { vec3 w = pow(abs(n), vec3(4.0)); return w / (w.x + w.y + w.z); }`;

export function rockMaterial(P, o) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: o.rough ?? 0.88, metalness: 0, envMapIntensity: o.env ?? 0.9, flatShading: false });
  const U = {
    uRockMap: { value: P.tex.map }, uRockNrm: { value: P.tex.normal },
    uGain: { value: new THREE.Vector3(1 / P.texAvg[0], 1 / P.texAvg[1], 1 / P.texAvg[2]) },
    uTex: { value: o.tex ?? 1 }, uNrmK: { value: o.nrm ?? 1 }, uMoss: { value: o.moss ?? 0 }, uMossLow: { value: o.mossLow ?? 0 },
    uGlowCol: { value: new THREE.Vector3(...(o.glowCol || [1, 1, 1])) }, uGlowK: o.glowK ?? { value: 0 },
    uGlowRelief: { value: o.glowRelief ?? 0 },          // 1 = Leuchten ist angestrahlter Stein (Höhle): Textur und Relief bleiben darin sichtbar
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float glow;
        varying vec3 vRkO; varying vec3 vRkN; varying float vRkGlow; varying vec3 vRkX; varying vec3 vRkY; varying vec3 vRkZ; varying float vRkS; varying float vRkPh;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { mat4 im = mat4(1.0);
          #ifdef USE_INSTANCING
            im = instanceMatrix;
          #endif
          mat3 mw = mat3(modelMatrix * im), mv = mat3(modelViewMatrix * im);
          vRkS = length(mw[0]);
          vRkPh = atan(mw[0][2], mw[0][0]);
          vRkO = position; vRkN = normal; vRkGlow = glow;
          vRkX = normalize(mv[0]); vRkY = normalize(mv[1]); vRkZ = normalize(mv[2]); }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uRockMap; uniform sampler2D uRockNrm; uniform vec3 uGain; uniform float uTex; uniform float uNrmK;
        uniform float uMoss; uniform float uMossLow; uniform vec3 uGlowCol; uniform float uGlowK; uniform float uGlowRelief;
        varying vec3 vRkO; varying vec3 vRkN; varying float vRkGlow; varying vec3 vRkX; varying vec3 vRkY; varying vec3 vRkZ; varying float vRkS; varying float vRkPh;
        float rkMoss = 0.0;
        ${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 w = rkTri(vRkN), p = vRkO * vRkS * 0.32 + vec3(vRkPh * 3.7, vRkPh * 1.3, 0.0);
          vec3 t = texture2D(uRockMap, p.zy).rgb * w.x + texture2D(uRockMap, p.xz).rgb * w.y + texture2D(uRockMap, p.xy).rgb * w.z;
          diffuseColor.rgb *= mix(vec3(1.0), t * uGain, uTex);
          vec3 q = vRkO * vRkS + vec3(vRkPh * 5.0);
          float n = rkNoise(q * 0.9) * 0.6 + rkNoise(q * 4.0) * 0.4;
          rkMoss = smoothstep(0.42, 0.8, normalize(vRkN).y * 0.85 + (n - 0.5) * 0.9 + uMossLow) * min(1.0, uMoss) * (1.0 - vRkGlow);
          vec3 moss = mix(vec3(0.045, 0.068, 0.02), vec3(0.1, 0.13, 0.035), rkNoise(q * 9.0)) * (0.8 + 0.4 * rkNoise(q * 2.3));
          diffuseColor.rgb = mix(diffuseColor.rgb, moss, rkMoss); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 1.0, max(rkMoss, vRkGlow * 0.5));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 w = rkTri(vRkN), p = vRkO * vRkS * 0.32 + vec3(vRkPh * 3.7, vRkPh * 1.3, 0.0);
          vec3 nx = texture2D(uRockNrm, p.zy).xyz * 2.0 - 1.0, ny = texture2D(uRockNrm, p.xz).xyz * 2.0 - 1.0, nz = texture2D(uRockNrm, p.xy).xyz * 2.0 - 1.0;
          vec3 d = vec3(0.0, nx.y, nx.x) * w.x + vec3(ny.x, 0.0, ny.y) * w.y + vec3(nz.x, nz.y, 0.0) * w.z;
          vec3 on = normalize(normalize(vRkN) + d * uNrmK * (1.0 - rkMoss * 0.6));
          normal = normalize(vRkX * on.x + vRkY * on.y + vRkZ * on.z); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float lumT = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)) / max(0.004, dot(vColor.rgb, vec3(0.3, 0.55, 0.15)));
          float relief = pow(clamp(lumT, 0.12, 2.5), 0.55) * (0.45 + 1.1 * rkNoise(vRkO * vRkS * 1.3) * rkNoise(vRkO * vRkS * 0.45 + 3.0) * 2.0) * clamp(1.0 + 1.0 * dot(normal - nonPerturbedNormal, normalize(vRkY + vRkX * 0.5 + vRkZ * 0.3)), 0.15, 2.4);
          totalEmissiveRadiance += uGlowCol * vRkGlow * uGlowK * mix(1.0, relief, uGlowRelief) * vColor.rgb / max(0.05, max(vColor.r, max(vColor.g, vColor.b))); }`);
  };
  m.customProgramCacheKey = () => 'rock-v1';
  return m;
}

/* Materialien eines Planeten (einmal je Planet). moss = Moos-Menge des Planeten */
function makeMaterials(P, moss, nightGlow) {
  const ember = { value: 2.4 };
  return {
    stone: rockMaterial(P, { moss, tex: 0.8 }),
    mossy: rockMaterial(P, { moss: moss ? 1 : 0, mossLow: 0.32 }),
    sand: rockMaterial(P, { moss: moss * 0.5, tex: 0.55, nrm: 0.8, rough: 0.95 }),
    polished: rockMaterial(P, { moss: moss * 0.6, tex: 0.3, nrm: 0.45, rough: 0.38, env: 1.1 }),
    glass: rockMaterial(P, { tex: 0.1, nrm: 0.15, rough: 0.08, env: 1.8 }),
    ice: rockMaterial(P, { tex: 0.25, nrm: 0.4, rough: 0.2, env: 1.5, glowCol: [0.4, 0.7, 1], glowK: { value: 0.4 } }),
    ember: rockMaterial(P, { tex: 0.8, rough: 0.92, glowCol: [1, 0.42, 0.1], glowK: ember }),
    glow: rockMaterial(P, { moss: moss * 0.4, tex: 0.7, glowK: nightGlow }),
    crystal: rockMaterial(P, { tex: 0.05, nrm: 0.1, rough: 0.06, env: 1.9, glowCol: [1, 1, 1], glowK: { value: 0.9 } }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.3, envMapIntensity: 1.4 }),
  };
}

/* ---------- Verteilung ---------- */
export function createRocks(scene, terrain) {
  const seed = terrain.seed, profile = terrain.profile, flora = profile.flora;
  const P = palette(profile);
  let set = ROCK_SETS[profile.type] || ROCK_SETS.gemaessigt;
  // Asteroiden: das Erz aus dem Steckbrief kommt viel häufiger vor (dafür baut man dort ab)
  const oreKey = profile.ore ? 'erz_' + profile.ore.toLowerCase() : null;
  if (oreKey && KINDS[oreKey]) set = { ...set, w: { ...set.w, [oreKey]: 0.55 } };
  const iceWorld = profile.type === 'eis' || profile.type === 'komet';
  const mats = makeMaterials(P, flora.moss, ROCK_U.glow);
  const group = new THREE.Group();
  scene.add(group);

  // Arten dieses Planeten: kleine Arten aus der Liste, dazu die Formationen, die hier vorkommen
  const smallKeys = Object.keys(set.w).filter((k) => KINDS[k] && !(k === 'moosstein' && !flora.moss));
  const bigKeys = [set.field ? 'saeulen' : null, set.arch ? 'bogen' : null, set.erratic ? 'findling' : null, flora.floaters ? 'schwebe' : null].filter(Boolean);
  const vines = flora.moss > 0 && (flora.grass > 0 || flora.trees > 0);
  const ivyMat = vines ? ivyMaterial() : null, ivyCol = ivyColors(profile);

  /* Varianten: je Art eine (mit Ranken eine zweite). Je Variante zwei Stufen: nah (fein, Schatten) und fern. */
  const variants = [], byKey = {};
  const geos = [];
  for (const key of [...smallKeys, ...bigKeys]) {
    const K = KINDS[key], s = mixSeed(seed, 500, key.length, key.charCodeAt(0), key.charCodeAt(key.length - 1));
    const near = K.build(rng(s), 0, terrain.nz, P), far = K.build(rng(s), 1, terrain.nz, P);
    const stoneMat = mats[K.mat];
    const partsOf = (b) => [
      b.stone && { geo: b.stone, mat: stoneMat },
      b.gloss && { geo: b.gloss, mat: mats.crystal },
      b.metal && { geo: b.metal, mat: mats.metal },
    ].filter(Boolean);
    const nearParts = partsOf(near), farParts = partsOf(far);
    for (const p of [...nearParts, ...farParts]) geos.push(p.geo);
    near.stone.computeBoundingBox();
    const bb = near.stone.boundingBox;
    const info = { rad: Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2, h: bb.max.y - bb.min.y, mid: (bb.max.y + bb.min.y) / 2 };
    const cap = K.big ? MAX_BIG : MAX_SMALL;
    const mk = (parts, nearSet) => ({
      key, kind: K, info, parts: nearParts,
      near: createSectored(group, parts, { sectors: 4, perSector: cap, castShadow: true }),
      far: createSectored(group, farParts, { sectors: 4, perSector: cap, castShadow: !!K.big && nearSet }),
    });
    byKey[key] = variants.length;
    variants.push(mk(nearParts, true));
    if (vines && K.ivy && near.stone.index) {
      const vg = vinesOnRock(near.stone, mixSeed(s, 7), ivyCol);
      if (vg) {
        geos.push(vg);
        const parts = [...nearParts, { geo: vg, mat: ivyMat, noAO: true }];
        byKey[key + '+'] = variants.length;
        const v = mk(parts, true);
        v.parts = parts;
        variants.push(v);
      }
    }
  }

  /* Pro Zelle die Liste der Felsen (einmal berechnet, dann zwischengespeichert).
     Je Eintrag 10 Zahlen: Welt-Position (x, y, z), oben (x, y, z), Grösse, Drehung, Variante, Nummer. */
  const S = 10;
  const R = terrain.radius, N = cellN(terrain), cache = new Map(), shape = terrain.shape;
  const W = [0, 0, 0, 0, 0], D = [0, 0, 0], Pt = {};
  const amt = profile.barren ? 1.4 : 1;
  // ohne Flüssigkeit (Monde, Kometen, Asteroiden) liegt der Boden auch unter 0
  const dry = profile.liquid === 'none';
  const onGround = (h, lift) => { const r = R + (dry ? h : Math.max(0, h)) + lift; Pt.x = D[0] * r; Pt.y = D[1] * r - R; Pt.z = D[2] * r; };
  const smallList = smallKeys.map((k) => ({ key: k, w: set.w[k], clump: KINDS[k].clump, salt: k.charCodeAt(0) * 7.31 + k.length * 3.7 }));
  const wsum = new Float64Array(smallList.length);
  let useNo = 0;

  function chunkItems(c) {
    let it = cache.get(c.key);
    if (it) { it.used = useNo; return it; }
    const out = [], base = c.key * 1000;
    const ruin = ruinSite(terrain, c.face, c.i, c.j);
    const blocked = (p, rad = 0) => (ruin && Math.hypot(p.x - ruin.p.x, p.y - ruin.p.y, p.z - ruin.p.z) < RUIN_RADIUS + rad) || inOutpost(terrain, p, 3 + rad) || inDeposit(terrain, p, 0.6 + rad);
    const push = (vi, s, rot, n) => { if (!inCrash(terrain, Pt, 0.5 + s)) out.push(Pt.x, Pt.y, Pt.z, D[0], D[1], D[2], s, rot, vi, base + n); };   // Absturzstelle frei (18)
    const water = profile.liquid !== 'none';
    // kleine Felsen
    const r = rng(mixSeed(seed, c.face, c.i, c.j, 9));
    for (let i = 0; i < 64; i++) {
      const fu = r(), fv = r(), roll = r(), sc = r(), rot = r() * 6.283, pick = r(), ivyR = r();
      cellDir(c.face, c.i, c.j, N, fu, fv, D);
      const h = terrain.heightDir(D[0], D[1], D[2]);
      if (water && h < 0.5) continue;
      const sl = terrain.slopeDir(D[0], D[1], D[2], h);
      terrain.weightsDir(D[0], D[1], D[2], sl, h, W);
      if (roll > (0.1 + W[2] * 0.9 + W[1] * 0.2 + W[4] * 0.3) * amt) continue;
      const B = shape.bio;
      let tot = 0;
      for (let k = 0; k < smallList.length; k++) {
        const e = smallList[k];
        let w = e.w * Math.max(0, affinity(e.key, B, W, iceWorld));
        if (e.clump && w > 0) w *= 0.1 + 1.8 * sstep(-0.15, 0.45, terrain.nz2.n3(D[0] * R / e.clump + e.salt, D[1] * R / e.clump, D[2] * R / e.clump));
        tot += w; wsum[k] = tot;
      }
      if (tot <= 0) continue;
      let k = 0;
      while (k < smallList.length - 1 && wsum[k] < pick * tot) k++;
      const key = smallList[k].key, K = KINDS[key];
      const s = (0.35 + Math.pow(sc, 2.2) * 2.6) * (1 + W[2]) * K.size;
      onGround(h, -s * K.sink);
      if (blocked(Pt)) continue;
      const ivy = byKey[key + '+'] !== undefined && ivyR < W[0] * 0.6 * Math.min(1, s * 0.8);
      push(ivy ? byKey[key + '+'] : byKey[key], s, rot, i);
    }
    // Formationen
    const fr = rng(mixSeed(seed, c.face, c.i, c.j, 31));
    const spot = (tries, test) => {
      for (let t = 0; t < tries; t++) {
        cellDir(c.face, c.i, c.j, N, 0.1 + fr() * 0.8, 0.1 + fr() * 0.8, D);
        const h = terrain.heightDir(D[0], D[1], D[2]);
        if (water && h < 1.5) continue;
        const sl = terrain.slopeDir(D[0], D[1], D[2], h);
        terrain.weightsDir(D[0], D[1], D[2], sl, h, W);
        if (test(h, sl)) return h;
      }
      return null;
    };
    // Felsbogen: flacher Boden, ein Bogen je Zelle
    if (byKey.bogen !== undefined && fr() < set.arch) {
      const h = spot(4, (h, sl) => sl < 0.18 && W[4] < 0.5);
      if (h !== null) { const s = fr.range(0.8, 1.35); onGround(h, -0.6 * s); if (!blocked(Pt, 12)) push(byKey.bogen, s, fr() * 6.283, 900); }
    }
    // Säulenfeld: viele Säulengruppen eng beieinander
    if (byKey.saeulen !== undefined && fr() < set.field) {
      const h0 = spot(4, (h, sl) => sl < 0.3 && W[4] < 0.6);
      if (h0 !== null) {
        const cd = [D[0], D[1], D[2]], e1 = [0, 0, 0], e2 = [0, 0, 0], n = fr.int(6, 14);
        tangentBasis(cd[0], cd[1], cd[2], e1, e2);
        for (let k = 0; k < n; k++) {
          const a = fr() * 6.283, d = Math.sqrt(fr()) * 24;
          const x = cd[0] * R + e1[0] * Math.cos(a) * d + e2[0] * Math.sin(a) * d, y = cd[1] * R + e1[1] * Math.cos(a) * d + e2[1] * Math.sin(a) * d, z = cd[2] * R + e1[2] * Math.cos(a) * d + e2[2] * Math.sin(a) * d;
          const l = Math.hypot(x, y, z); D[0] = x / l; D[1] = y / l; D[2] = z / l;
          const h = terrain.heightDir(D[0], D[1], D[2]);
          if (water && h < 0.8) continue;
          const s = fr.range(0.7, 1.5) * (1.15 - d / 40);
          onGround(h, -0.06 * s);
          if (!blocked(Pt, 3)) push(byKey.saeulen, s, fr() * 6.283, 910 + k);
        }
      }
    }
    // Findlinge: einzelne grosse Brocken auf Wiesen, in der Tundra und im Hochland
    if (byKey.findling !== undefined) {
      const n = fr() < set.erratic ? fr.int(1, 2) : 0;
      for (let k = 0; k < n; k++) {
        const h = spot(3, (h, sl) => sl < 0.35 && W[2] < 0.6);
        if (h === null) continue;
        const s = fr.range(2.2, 4.6);
        onGround(h, -s * 0.3);
        if (!blocked(Pt, s)) push(byKey['findling+'] !== undefined && fr() < 0.4 ? byKey['findling+'] : byKey.findling, s, fr() * 6.283, 940 + k);
      }
    }
    // Schwebende Felsen (Besonderheit „Schwebende Felsen“): grosse Brocken hoch über dem Boden
    if (byKey.schwebe !== undefined) {
      const n = fr() < 0.45 ? fr.int(1, 3) : 0;
      for (let k = 0; k < n; k++) {
        cellDir(c.face, c.i, c.j, N, fr(), fr(), D);
        const h = terrain.heightDir(D[0], D[1], D[2]), s = 5 + Math.pow(fr(), 1.8) * 22;
        onGround(Math.max(h, 0), 25 + s * 2 + fr() * 160);
        if (!blocked(Pt)) push(byKey.schwebe, s, fr() * 6.283, 960 + k);
      }
    }
    it = { a: new Float64Array(out), used: useNo };
    cache.set(c.key, it);
    return it;
  }

  /* Abgebaute Felsen (Nummern) und der gerade bearbeitete Fels (wird stattdessen einzeln gezeichnet) */
  let removed = new Set(), hidden = -1;

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qUp = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0), upv = new THREE.Vector3();
  const A = { x: 0, y: 0, z: 0 }, F = { x: 0, y: 0, z: 0 }, fe1 = [0, 0, 0], fe2 = [0, 0, 0], FD = [0, 0, 0];
  const at = { x: 1e12, y: 0, z: 0 };
  let ready = false, ahead = [];
  /* Matrix einer Instanz (relativ zu ox, oy, oz) */
  function matrixOf(t, i, ox, oy, oz, out, scale = 1) {
    upv.set(t[i + 3], t[i + 4], t[i + 5]);
    qUp.setFromUnitVectors(Y, upv);
    q.setFromAxisAngle(Y, t[i + 7]).premultiply(qUp);
    sv.setScalar(t[i + 6] * scale);
    pv.set(t[i] - ox, t[i + 1] - oy, t[i + 2] - oz);
    return out.compose(pv, q, sv);
  }
  function rebuild(focus) {
    useNo++;
    F.x = focus.x; F.y = focus.y; F.z = focus.z;
    terrain.dirOf(F, FD);
    tangentBasis(FD[0], FD[1], FD[2], fe1, fe2);
    A.x = Math.round(focus.x); A.y = Math.round(focus.y); A.z = Math.round(focus.z);
    anchor(group, A.x, A.y, A.z);
    for (const v of variants) { v.near.begin(0, 0); v.far.begin(0, 0); }
    for (const c of cellsAround(FD[0], FD[1], FD[2], R, N, BIG_FAR)) {
      const t = chunkItems(c).a;
      for (let i = 0; i < t.length; i += S) {
        const v = variants[t[i + 8]], big = v.kind.big;
        const dd = Math.hypot(t[i] - F.x, t[i + 1] - F.y, t[i + 2] - F.z);
        if (dd > (big ? BIG_FAR : SMALL_FAR) + t[i + 6] * 2) continue;
        const id = t[i + 9];
        if (id === hidden || (removed.size && removed.has(id))) continue;
        matrixOf(t, i, A.x, A.y, A.z, m4);
        const dx = t[i] - F.x, dy = t[i + 1] - F.y, dz = t[i + 2] - F.z;
        const tx = dx * fe1[0] + dy * fe1[1] + dz * fe1[2], tz = dx * fe2[0] + dy * fe2[1] + dz * fe2[2];
        (dd < (big ? BIG_NEAR : SMALL_NEAR) + t[i + 6] ? v.near : v.far).add(tx, tz, m4);
      }
    }
    for (const v of variants) { v.near.finish(); v.far.finish(); }
    at.x = focus.x; at.y = focus.y; at.z = focus.z;
    for (const [key, it] of cache) if (it.used < useNo - 6) cache.delete(key);
    ahead = cellsAround(FD[0], FD[1], FD[2], R, N, BIG_FAR + 380).filter((c) => !cache.has(c.key));
    ready = true;
  }

  /* Felsen im Umkreis (zum Abbauen): Liste { id, variant, x, y, z, up, s, rot, name, ... } */
  const DN = [0, 0, 0];
  function findNear(pos, radius) {
    terrain.dirOf(pos, DN);
    const list = [];
    for (const c of cellsAround(DN[0], DN[1], DN[2], R, N, radius + 30)) {
      const t = chunkItems(c).a;
      for (let i = 0; i < t.length; i += S) {
        const id = t[i + 9];
        if (removed.has(id)) continue;
        const v = variants[t[i + 8]], s = t[i + 6];
        const d = Math.hypot(t[i] - pos.x, t[i + 1] - pos.y, t[i + 2] - pos.z);
        if (d > radius + v.info.rad * s) continue;
        list.push({ id, t: t.slice(i, i + S), v, s, d, rad: v.info.rad * s, h: v.info.h * s, mid: v.info.mid * s, name: v.kind.name, mine: v.kind.mine, key: v.key });
      }
    }
    return list;
  }

  return {
    update(focus, force) {
      if (force || !ready || Math.hypot(focus.x - at.x, focus.y - at.y, focus.z - at.z) > STEP) rebuild(focus);
      else while (ahead.length) { const c = ahead.pop(); if (!cache.has(c.key)) { chunkItems(c); break; } }
    },
    /* Ein Fels wird gerade abgebaut: aus den Instanzen nehmen (id) oder zurücklegen (-1) */
    hide(id) { if (hidden === id) return; hidden = id; if (ready) rebuild(F); },
    remove(id) { removed.add(id); if (hidden === id) hidden = -1; if (ready) rebuild(F); },
    setRemoved(list) { removed = new Set(list || []); if (ready) rebuild(F); },
    removedList: () => [...removed],
    findNear,
    /* Einzelnes Modell eines Felsens (zum Wackeln beim Abbauen): Gruppe mit den Teilen der nahen Stufe */
    makeProxy(item) {
      const g = new THREE.Group();
      for (const p of item.v.parts) { const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = true; m.receiveShadow = true; g.add(m); }
      matrixOf(item.t, 0, 0, 0, 0, m4);
      m4.decompose(g.position, g.quaternion, g.scale);
      return g;
    },
    /* Mittelpunkt (Welt) eines Felsens aus findNear */
    centerOf(item, out) {
      const t = item.t, k = item.mid + item.h * 0.1;
      out.x = t[0] + t[3] * k; out.y = t[1] + t[4] * k; out.z = t[2] + t[5] * k;
      return out;
    },
    /* Test (F3-Galerie): Modell einer beliebigen Art mit den Farben dieses Planeten, auch wenn sie hier nicht vorkommt */
    preview(key, salt = 0) {
      const K = KINDS[key], b = K.build(rng(mixSeed(seed, 501, salt)), 0, terrain.nz, P), g = new THREE.Group();
      for (const [geo, mat] of [[b.stone, mats[K.mat]], [b.gloss, mats.crystal], [b.metal, mats.metal]]) {
        if (!geo) continue;
        const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; g.add(m);
      }
      return g;
    },
    /* Farben und Textur des Gesteins hier (für die Kristallhöhle, Prompt 18) */
    look: () => ({ P, moss: flora.moss }),
    setVisible(v) { group.visible = v; },
    count: () => variants.reduce((n, v) => n + v.near.total() + v.far.total(), 0),
    kinds: () => [...new Set(variants.map((v) => v.key))],
    dispose() {
      scene.remove(group); release(group); group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
      geos.forEach((g) => g.dispose()); Object.values(mats).forEach((m) => m.dispose()); ivyMat?.dispose();
    },
  };
}
