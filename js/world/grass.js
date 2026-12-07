/* Dichtes Gras und Wildblumen rund um die Kamera: Büschel aus einzelnen Halmen und kleine Blumengruppen,
   als Instanzen gezeichnet, mit Wind im Vertex-Shader und weichem Ausblenden am Rand. Lage pro 8-m-Zelle
   des Kugel-Rasters (js/world/sphere.js) aus dem Seed – überall auf dem Planeten, senkrecht zur
   Planetenmitte, und beim Zurückkommen wieder genauso. Blumen wachsen in Flecken,
   je Fleck meist eine Art (weisse Margeriten, gelber Hahnenfuss, violette und blaue Glockenblumen). */
import * as THREE from 'three';
import { inOutpost } from './outpost.js';
import { rng, mixSeed } from '../core/rng.js';
import { anchor } from '../core/origin.js';
import { cellsPerFace, cellsAround, cellDir, cellOf, tangentBasis } from './sphere.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { matteFoliage } from '../render/foliage.js';
import { createSectored } from '../render/sectors.js';

const CELL = 8, MAX = 60000, MAX_FLOWERS = 16000, BUILD_PER_FRAME = 3;
const time = { value: 0 };
export function grassTime(t) { time.value = t; }

/* Ein Grasbüschel: 9 gebogene, spitz zulaufende Halme */
function clumpGeometry() {
  const r = rng(77), pos = [], col = [], idx = [];
  for (let b = 0; b < 9; b++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 0.22, bx = Math.cos(a) * d, bz = Math.sin(a) * d;
    const H = r.range(0.24, 0.52), w = r.range(0.022, 0.04), rot = r() * 6.283, bend = r.range(0.08, 0.3);
    const cx = Math.cos(rot), sz = Math.sin(rot), fx = Math.cos(rot + 1.57), fz = Math.sin(rot + 1.57);
    const base = pos.length / 3, S = 4;
    for (let s = 0; s <= S; s++) {
      const t = s / S, y = t * H, ww = w * (1 - t * 0.92), off = bend * t * t;
      for (const side of [-1, 1]) {
        pos.push(bx + cx * ww * side + fx * off, y, bz + sz * ww * side + fz * off);
        const c = 0.35 + t * 0.65;            // dunkler Grund, helle Spitze
        col.push(c, c, c);
      }
    }
    for (let s = 0; s < S; s++) { const a0 = base + s * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const n = new Float32Array(pos.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setIndex(idx);
  return g;
}

/* Eine Blumengruppe: 3 Stängel mit kleiner Blüte. aHead = 1 an der Blüte (nur dort wirkt die Blütenfarbe) */
function flowerGeometry() {
  const r = rng(91), parts = [];
  for (let k = 0; k < 3; k++) {
    const a = k / 3 * 6.283 + r() * 0.8, d = 0.05 + r() * 0.1, x = Math.cos(a) * d, z = Math.sin(a) * d, H = r.range(0.26, 0.46);
    const stem = new THREE.CylinderGeometry(0.006, 0.009, H, 3, 1, true).translate(x, H / 2, z);
    const head = new THREE.IcosahedronGeometry(0.026, 1).scale(1, 0.7, 1).translate(x, H, z);
    const petals = new THREE.CircleGeometry(0.034, 7).rotateX(-Math.PI / 2 + 0.35).translate(x, H - 0.006, z);
    for (const [g, isHead] of [[stem, 0], [head, 1], [petals, 1]]) {
      const ng = g.index ? g.toNonIndexed() : g;
      const n = ng.attributes.position.count;
      ng.deleteAttribute('uv');
      ng.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 3).fill(0).map((_, i) => (isHead ? 1 : [0.07, 0.16, 0.03][i % 3])), 3));
      ng.setAttribute('aHead', new THREE.Float32BufferAttribute(new Array(n).fill(isHead), 1));
      parts.push(ng);
    }
  }
  return mergeGeometries(parts);
}
const FLOWER_COLORS = [[0.92, 0.9, 0.82], [0.95, 0.76, 0.08], [0.48, 0.3, 0.78], [0.3, 0.42, 0.88], [0.9, 0.45, 0.6]];

/* Gemeinsamer Wind- und Ausblend-Shader für Gras und Blumen */
function windShader(mat, fade, flowers) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time; sh.uniforms.uFade = fade;
    matteFoliage(sh, 0.3);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uFade;' + (flowers ? '\nattribute float aHead;' : ''))
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 ip = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float dist = distance(ip, cameraPosition);
          float f = smoothstep(uFade, uFade * 0.72, dist);
          transformed.y *= f;
          float h = position.y * position.y * f;
          vec3 wp = ip + position;
          float wind = sin(uTime * 1.6 + wp.x * 0.32 + wp.z * 0.21) * 0.6 + sin(uTime * 3.7 + wp.x * 1.3 - wp.z * 0.9) * 0.25 + 0.35;
          transformed.x += wind * h * 0.55; transformed.z += wind * h * 0.25; }`);
    if (flowers) sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = mix(color.rgb, vColor.rgb, aHead);   // Stängel bleiben grün
        #endif`);
  };
}

export function createGrass(scene, terrain) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0, envMapIntensity: 0.6 });
  const fade = { value: 30 };
  windShader(mat, fade, false);
  const geo = clumpGeometry();
  const fmat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, envMapIntensity: 0.6 });
  windShader(fmat, fade, true);
  const fgeo = flowerGeometry();
  /* 6 Tortenstücke + Kern um den Fokus: Gras hinter der Kamera wird nicht gezeichnet */
  const group = new THREE.Group();
  scene.add(group);
  const blades = createSectored(group, [{ geo, mat, color: true }], { sectors: 6, perSector: Math.ceil(MAX / 4), core: 10, coreMax: 9000 });
  const blooms = createSectored(group, [{ geo: fgeo, mat: fmat, color: true }], { sectors: 6, perSector: Math.ceil(MAX_FLOWERS / 4), core: 10, coreMax: 2500 });

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qUp = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0), upv = new THREE.Vector3();
  const R = terrain.radius, N = cellsPerFace(R, CELL);
  const cells = new Map();     // Zellen-Schlüssel → vorberechnete Matrizen relativ zur Zellmitte
  const W = [0, 0, 0, 0, 0], D = [0, 0, 0], P = {};
  let density = 6, radius = 30;
  // Planetentyp (05c): Menge von Gras und Blumen, Farbe des Grases wie der Bewuchs am Boden
  const flora = terrain.profile.flora, tint = terrain.profile.grassTint;

  function buildCell(c) {
    // 5 × 5 Bodenpunkte über die Zelle (Welt-Positionen); Mitte = Bezugspunkt der Zelle
    const n = 5, G = new Float64Array(n * n * 3), H = new Float64Array(n * n), WG = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i;
      cellDir(c.face, c.i, c.j, N, i / (n - 1), j / (n - 1), D);
      H[k] = terrain.heightDir(D[0], D[1], D[2]);
      const rr = R + Math.max(0, H[k]);           // Boden (Wasser = 0), ohne zweite Höhenabfrage
      G[k * 3] = D[0] * rr; G[k * 3 + 1] = D[1] * rr - R; G[k * 3 + 2] = D[2] * rr;
    }
    cellDir(c.face, c.i, c.j, N, 0.5, 0.5, D);
    const up = [D[0], D[1], D[2]], O = { x: G[36], y: G[37], z: G[38] };
    const g = (k) => Math.max(0, H[k]);
    const rise = Math.max(Math.abs(g(n - 1) - g(0)), Math.abs(g(n * (n - 1)) - g(0))) / CELL, sl = 1 - 1 / Math.hypot(1, rise);
    // Gras-Anteil auf dem 2-m-Raster der Zelle, für jedes Büschel nur interpoliert (die Flecken sind viel
    // grösser als 2 m; einzeln abgefragt kostete das beim Laufen mehrere Millisekunden pro Bild)
    for (let k = 0; k < n * n; k++) {
      cellDir(c.face, c.i, c.j, N, (k % n) / (n - 1), ((k / n) | 0) / (n - 1), D);
      terrain.weightsDir(D[0], D[1], D[2], sl, H[k], W);
      WG[k] = H[k] < 0.4 ? 0 : W[0];               // kein Gras im Wasser
    }
    const at = (u, v, out) => {     // bilinear: Position (relativ zur Zellmitte) und Gras-Anteil
      const gi = Math.min(n - 1.001, u * (n - 1)), gj = Math.min(n - 1.001, v * (n - 1)), i = gi | 0, j = gj | 0, a = gi - i, b = gj - j;
      const k00 = j * n + i, k10 = k00 + 1, k01 = k00 + n, k11 = k01 + 1;
      const w00 = (1 - a) * (1 - b), w10 = a * (1 - b), w01 = (1 - a) * b, w11 = a * b;
      out.x = G[k00 * 3] * w00 + G[k10 * 3] * w10 + G[k01 * 3] * w01 + G[k11 * 3] * w11 - O.x;
      out.y = G[k00 * 3 + 1] * w00 + G[k10 * 3 + 1] * w10 + G[k01 * 3 + 1] * w01 + G[k11 * 3 + 1] * w11 - O.y;
      out.z = G[k00 * 3 + 2] * w00 + G[k10 * 3 + 2] * w10 + G[k01 * 3 + 2] * w01 + G[k11 * 3 + 2] * w11 - O.z;
      return WG[k00] * w00 + WG[k10] * w10 + WG[k01] * w01 + WG[k11] * w11;
    };
    upv.set(up[0], up[1], up[2]);
    qUp.setFromUnitVectors(Y, upv);
    const L = {}, wp = {};
    const world = (l) => { wp.x = O.x + l.x; wp.y = O.y + l.y; wp.z = O.z + l.z; return wp; };
    const r = rng(mixSeed(terrain.seed, c.face, c.i, c.j, 9)), out = [];
    const count = Math.round(density * CELL * CELL * flora.grass);
    for (let k = 0; k < count; k++) {
      const u = r(), v = r(), s = r(), rot = r() * 6.283, cv = r();
      const wg = at(u, v, L);
      if (wg < 0.45 + r() * 0.3 || inOutpost(terrain, world(L), -7)) continue;
      const patch = terrain.nz2.n3(wp.x / 18, wp.y / 18, wp.z / 18);
      const sc = (0.7 + s * 0.7) * (0.8 + patch * 0.35) * wg;
      // Farbe: sattes Grün, stellenweise gelblich-trocken
      const dry = Math.max(0, patch * 0.6 + cv * 0.4 - 0.35);
      out.push(L.x - up[0] * 0.02, L.y - up[1] * 0.02, L.z - up[2] * 0.02, sc, rot, (0.11 + dry * 0.2 + cv * 0.03) * tint[0], (0.21 + dry * 0.08 + cv * 0.05) * tint[1], (0.035 + dry * 0.025) * tint[2]);
    }
    // Blumen: in Flecken, je Fleck meist eine Art
    const fl = [];
    const fr = rng(mixSeed(terrain.seed, c.face, c.i, c.j, 21));
    const fCount = Math.round(density * 0.16 * CELL * CELL * flora.flowers);
    for (let k = 0; k < fCount; k++) {
      const u = fr(), v = fr();
      const wg = at(u, v, L);
      world(L);
      const patch = terrain.nz.n3(wp.x / 22 + 40, wp.y / 22, wp.z / 22);
      if (patch < 0.28 + fr() * 0.25) continue;
      if (wg < 0.6 || inOutpost(terrain, wp, -7)) continue;
      const kind = Math.floor((terrain.nz2.n3(wp.x / 40 - 7, wp.y / 40, wp.z / 40) * 0.5 + 0.5) * 4.999 + (fr() < 0.15 ? 2 : 0)) % 5;
      const col = FLOWER_COLORS[kind], br = 0.85 + fr() * 0.25;
      fl.push(L.x - up[0] * 0.02, L.y - up[1] * 0.02, L.z - up[2] * 0.02, 0.85 + fr() * 0.4, fr() * 6.283, col[0] * br, col[1] * br, col[2] * br);
    }
    const fk = fl.length / 8, fmats = new Float32Array(fk * 16), fcols = new Float32Array(fk * 3);
    for (let i = 0; i < fk; i++) {
      const o = i * 8;
      q.setFromAxisAngle(Y, fl[o + 4]).premultiply(qUp); sv.setScalar(fl[o + 3]); pv.set(fl[o], fl[o + 1], fl[o + 2]);
      m4.compose(pv, q, sv).toArray(fmats, i * 16);
      fcols[i * 3] = fl[o + 5]; fcols[i * 3 + 1] = fl[o + 6]; fcols[i * 3 + 2] = fl[o + 7];
    }
    // Matrizen relativ zur Zellmitte vorberechnen → später nur noch kopieren und verschieben
    const k = out.length / 8, mats = new Float32Array(k * 16), cols = new Float32Array(k * 3);
    for (let i = 0; i < k; i++) {
      const o = i * 8;
      q.setFromAxisAngle(Y, out[o + 4]).premultiply(qUp); sv.set(out[o + 3], out[o + 3] * (0.85 + (out[o + 4] % 0.3)), out[o + 3]);
      pv.set(out[o], out[o + 1], out[o + 2]);
      m4.compose(pv, q, sv).toArray(mats, i * 16);
      cols[i * 3] = out[o + 5]; cols[i * 3 + 1] = out[o + 6]; cols[i * 3 + 2] = out[o + 7];
    }
    return { mats, cols, fmats, fcols, O };
  }

  const A = { x: 0, y: 0, z: 0 }, FD = [0, 0, 0], e1 = [0, 0, 0], e2 = [0, 0, 0], fc = {};
  let lastCell = -1, dirty = true, want = [];

  function setQuality(f) {
    density = 3 + 7 * f; radius = 14 + 26 * f; fade.value = radius;
    cells.clear(); dirty = true; lastCell = -1;
  }

  function update(focus) {
    terrain.dirOf(focus, FD);
    cellOf(FD[0], FD[1], FD[2], N, fc);
    const key = fc.face * 1e12 + fc.i * 1e6 + fc.j;
    if (key !== lastCell) want = cellsAround(FD[0], FD[1], FD[2], R, N, radius);      // nach Entfernung sortiert
    // fehlende Zellen bauen, die nächsten zuerst
    let built = 0;
    for (const c of want) {
      if (built >= BUILD_PER_FRAME) break;
      if (!cells.has(c.key)) { cells.set(c.key, buildCell(c)); built++; dirty = true; }
    }
    if (!dirty && key === lastCell) return;
    dirty = false; lastCell = key;
    A.x = Math.round(focus.x); A.y = Math.round(focus.y); A.z = Math.round(focus.z);
    anchor(group, A.x, A.y, A.z);
    tangentBasis(FD[0], FD[1], FD[2], e1, e2);
    blades.begin(0, 0); blooms.begin(0, 0);
    const r2 = (radius + CELL) ** 2, far2 = (radius + CELL * 5) ** 2;
    for (const [k, c] of cells) {
      const dx = c.O.x - focus.x, dy = c.O.y - focus.y, dz = c.O.z - focus.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > r2) { if (d2 > far2) cells.delete(k); continue; }
      // im Ausblend-Rand lichter (dort schrumpfen die Büschel ohnehin, also fällt es nicht auf);
      // die Büschel liegen zufällig gemischt, darum ist der vordere Teil einer Zelle eine gleichmässige Auswahl
      const frac = Math.min(1, Math.max(0.5, 1 - (Math.sqrt(d2) / radius - 0.7) * 1.6));
      const tx = dx * e1[0] + dy * e1[1] + dz * e1[2], tz = dx * e2[0] + dy * e2[1] + dz * e2[2];
      const ox = c.O.x - A.x, oy = c.O.y - A.y, oz = c.O.z - A.z;
      copyCell(blades.pick(tx, tz), c.mats, c.cols, Math.round(c.cols.length / 3 * frac), ox, oy, oz);
      copyCell(blooms.pick(tx, tz), c.fmats, c.fcols, c.fcols.length / 3, ox, oy, oz);
    }
    blades.finish(); blooms.finish();
  }

  /* Vorberechnete Matrizen einer Zelle in einen Sektor kopieren und an die Zellecke verschieben */
  function copyCell(s, mats, cols, want, ox, oy, oz) {
    const k = Math.min(want, s.cap - s.count);
    if (k <= 0) return;
    const m = s.meshes[0], M = m.instanceMatrix.array, C = m.instanceColor.array, n = s.count;
    M.set(mats.subarray(0, k * 16), n * 16);
    C.set(cols.subarray(0, k * 3), n * 3);
    for (let i = n; i < n + k; i++) { M[i * 16 + 12] += ox; M[i * 16 + 13] += oy; M[i * 16 + 14] += oz; }
    s.count += k;
  }

  return {
    update, setQuality, setVisible(v) { group.visible = v; }, count: () => blades.total(), flowers: () => blooms.total(),
    dispose() { blades.dispose(); blooms.dispose(); scene.remove(group); geo.dispose(); fgeo.dispose(); },
  };
}
