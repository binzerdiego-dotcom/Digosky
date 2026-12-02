/* Testgelände: unendliche Hügellandschaft aus Kacheln rund um die Kamera, realistisch texturiert.
   Alles kommt aus dem Seed der Welt (gleicher Seed → gleiche Hügel).
   Detailstufen: nahe Kacheln fein, ferne grob; „Schürzen“ an den Rändern verdecken Ritzen zwischen den Stufen.
   Wird in Prompt 05a/05b durch die Kugel-Planeten ersetzt. */
import * as THREE from 'three';
import { makeNoise } from '../core/noise.js';
import { mixSeed } from '../core/rng.js';
import { anchor, release } from '../core/origin.js';
import { makeGroundTextures } from '../render/textures.js';

export const SIZE = 256;   // Kantenlänge einer Kachel in Metern
const RING = 6;            // Kacheln in jede Richtung (13×13 ≈ 1,6 km Sichtweite)
const BUDGET = 3;          // höchstens so viele neue Kacheln pro Bild …
const BUDGET_MS = 4;       // … und nur, solange das Bild noch Zeit hat (mindestens eine)
const LOD = (d) => (d <= 1 ? 64 : d <= 3 ? 32 : 16);
const SKIRT = 10;

let groundTex = null;

function groundMaterial() {
  groundTex ??= makeGroundTextures();
  const T = groundTex;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      tGrass: { value: T.grass.map }, tDirt: { value: T.dirt.map }, tRock: { value: T.rock.map },
      nGrass: { value: T.grass.normal }, nDirt: { value: T.dirt.normal }, nRock: { value: T.rock.normal },
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aW; varying vec3 vW; varying vec3 vTP; varying vec3 vTN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = aW; vTP = position; vTN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D tGrass, tDirt, tRock, nGrass, nDirt, nRock;
        varying vec3 vW; varying vec3 vTP; varying vec3 vTN;
        vec3 TW; vec3 detN;
        // zwei Massstäbe mischen, damit man keine Wiederholung sieht
        vec4 two(sampler2D t, vec2 p, float s) { return mix(texture2D(t, p / s), texture2D(t, mat2(0.8, -0.6, 0.6, 0.8) * p / (s * 5.3)), 0.38); }
        vec4 tri(sampler2D t, vec3 p, vec3 w, float s) { return two(t, p.zy, s) * w.x + two(t, p.xz, s) * w.y + two(t, p.xy, s) * w.z; }`)
      .replace('#include <map_fragment>', `
        vec3 wgt = vW / max(vW.x + vW.y + vW.z, 1e-3);
        vec3 bn = abs(normalize(vTN)); bn = pow(bn, vec3(4.0)); bn /= bn.x + bn.y + bn.z;
        vec3 cG = two(tGrass, vTP.xz, 3.0).rgb, cD = two(tDirt, vTP.xz, 3.5).rgb, cR = tri(tRock, vTP, bn, 6.0).rgb;
        // Übergänge nach Textur-Helligkeit statt weich verwaschen
        float hR = dot(cR, vec3(0.33)), hD = dot(cD, vec3(0.33));
        vec3 w2 = wgt; w2.z = clamp(wgt.z * 1.6 + (hR - 0.35) * 0.8 * wgt.z, 0.0, 1.0); w2.y = clamp(wgt.y + (hD - 0.3) * 0.6 * wgt.y, 0.0, 1.0);
        w2 = max(w2, 0.0); w2 /= max(w2.x + w2.y + w2.z, 1e-3); TW = w2;
        diffuseColor.rgb *= cG * w2.x + cD * w2.y + cR * w2.z;
        vec3 nG = two(nGrass, vTP.xz, 3.0).xyz * 2.0 - 1.0, nD = two(nDirt, vTP.xz, 3.5).xyz * 2.0 - 1.0, nRk = tri(nRock, vTP, bn, 6.0).xyz * 2.0 - 1.0;
        detN = nG * w2.x * 0.6 + nD * w2.y + nRk * w2.z * 1.3;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * (0.98 * TW.x + 0.93 * TW.y + 0.78 * TW.z);')
      .replace('#include <normal_fragment_maps>', `
        { vec3 n0 = normalize(vTN); vec3 t0 = normalize(vec3(1.0, 0.0, 0.0) - n0 * n0.x); vec3 b0 = cross(t0, n0);
          vec3 nw = normalize(n0 + (t0 * detN.x - b0 * detN.y) * 0.9);
          normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz); }`);
  };
  return mat;
}

export function createTerrain(scene, seed) {
  const nz = makeNoise(seed), nz2 = makeNoise(mixSeed(seed, 7)), nz3 = makeNoise(mixSeed(seed, 13));
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  /* Höhe in Metern an einer Welt-Position */
  function heightAt(x, z) {
    const big = nz.fbm2(x / 1800, z / 1800, 4) * 60;
    const hills = nz.fbm2(x / 360 + 11.3, z / 360 - 4.1, 5) * 18;
    // Bergrücken in der Ferne (gefaltetes Rauschen → Grate)
    const rr = 1 - Math.abs(nz3.fbm2(x / 2600, z / 2600, 4));
    const ridge = Math.pow(rr, 3) * 220 * sstep(0.1, 0.45, nz3.n2(x / 6000 + 3, z / 6000));
    const fine = nz2.fbm2(x / 30, z / 30, 3) * 0.9;
    const valley = Math.abs(nz2.fbm2(x / 900, z / 900, 3));
    return big + hills * (0.4 + valley) + ridge + fine - (1 - Math.min(1, valley * 3)) * 7;
  }

  /* Anteile Gras / Erde / Fels an einer Stelle (auch für Gras und Bäume) */
  function weightsAt(x, z, slope, h, out = [0, 0, 0]) {
    const rock = sstep(0.42, 0.72, slope + nz2.n2(x / 40, z / 40) * 0.12) + sstep(150, 230, h + nz.n2(x / 80, z / 80) * 30) * 0.8;
    const patch = sstep(0.35, 0.75, nz3.fbm2(x / 70, z / 70, 3) + 0.1 * nz2.n2(x / 9, z / 9));
    const path = sstep(0.93, 0.985, 1 - Math.abs(nz.n2(x / 520, z / 520)));    // Trampelpfade
    const dirt = Math.max(patch * 0.85, path) * (1 - rock);
    out[2] = Math.min(1, rock); out[1] = dirt; out[0] = Math.max(0, 1 - out[1] - out[2]);
    return out;
  }
  function slopeAt(x, z) {
    const hx = heightAt(x + 1, z) - heightAt(x - 1, z), hz = heightAt(x, z + 1) - heightAt(x, z - 1);
    return 1 - 2 / Math.hypot(hx, 2, hz);
  }

  const mat = groundMaterial();
  const chunks = new Map();
  const W = [0, 0, 0], tint = new THREE.Color();

  function buildChunk(cx, cz, segs) {
    const x0 = cx * SIZE, z0 = cz * SIZE, n = segs + 1, st = SIZE / segs;
    const vN = n * n + 4 * n;   // Gitter + Schürzen
    const pos = new Float32Array(vN * 3), nor = new Float32Array(vN * 3), col = new Float32Array(vN * 3), aw = new Float32Array(vN * 3);
    const H = new Float32Array((n + 2) * (n + 2));
    for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) H[(j + 1) * (n + 2) + i + 1] = heightAt(x0 + i * st, z0 + j * st);
    const h = (i, j) => H[(j + 1) * (n + 2) + i + 1];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 3, lx = i * st, lz = j * st, wx = x0 + lx, wz = z0 + lz, y = h(i, j);
      pos[k] = lx; pos[k + 1] = y; pos[k + 2] = lz;
      const hx = (h(i + 1, j) - h(i - 1, j)) / (2 * st), hz = (h(i, j + 1) - h(i, j - 1)) / (2 * st);
      const L = Math.hypot(hx, 1, hz); nor[k] = -hx / L; nor[k + 1] = 1 / L; nor[k + 2] = -hz / L;
      weightsAt(wx, wz, 1 - nor[k + 1], y, W);
      aw[k] = W[0]; aw[k + 1] = W[1]; aw[k + 2] = W[2];
      // grossflächige Farbschwankung (Wiesen mal satter, mal trockener)
      const v = nz2.n2(wx / 260, wz / 260), v2 = nz.n2(wx / 55, wz / 55);
      tint.setRGB(1 + v * 0.1 + v2 * 0.04, 1 + v * 0.06 + v2 * 0.05, 1 - v * 0.05);
      col[k] = tint.r; col[k + 1] = tint.g; col[k + 2] = tint.b;
    }
    // Schürzen: Rand nach unten ziehen, verdeckt Ritzen zu gröberen Nachbarn
    const edges = [];
    for (let i = 0; i < n; i++) edges.push(i, (n - 1) * n + i, i * n, i * n + n - 1);
    let sk = n * n;
    const skIdx = new Map();
    for (const e of edges) {
      if (skIdx.has(e)) continue;
      const a = e * 3, b = sk * 3;
      pos[b] = pos[a]; pos[b + 1] = pos[a + 1] - SKIRT; pos[b + 2] = pos[a + 2];
      for (let q = 0; q < 3; q++) { nor[b + q] = nor[a + q]; col[b + q] = col[a + q]; aw[b + q] = aw[a + q]; }
      skIdx.set(e, sk++);
    }
    const idx = [];
    for (let j = 0; j < segs; j++) for (let i = 0; i < segs; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const strip = (list, flip) => { for (let q = 0; q < list.length - 1; q++) { const a = list[q], b = list[q + 1], A = skIdx.get(a), B = skIdx.get(b); if (flip) idx.push(a, b, A, b, B, A); else idx.push(a, A, b, b, A, B); } };
    const row = (j) => Array.from({ length: n }, (_, i) => j * n + i), colm = (i) => Array.from({ length: n }, (_, j) => j * n + i);
    strip(row(0), false); strip(row(n - 1), true); strip(colm(0), true); strip(colm(n - 1), false);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, sk * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, sk * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(col.subarray(0, sk * 3), 3));
    g.setAttribute('aW', new THREE.BufferAttribute(aw.subarray(0, sk * 3), 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = segs >= 32;        // Hügel werfen Schatten auf nahes Gelände
    scene.add(mesh);
    anchor(mesh, x0, 0, z0);
    return { mesh, cx, cz, segs };
  }

  function dropChunk(c) { scene.remove(c.mesh); release(c.mesh); c.mesh.geometry.dispose(); }

  let lastKey = '';
  /* Pro Bild: fehlende Kacheln um den Fokus erzeugen (nahe zuerst), Detailstufe anpassen, ferne entfernen */
  function update(focus, budget = BUDGET) {
    const fx = Math.floor(focus.x / SIZE), fz = Math.floor(focus.z / SIZE);
    const want = [];
    for (let dz = -RING; dz <= RING; dz++) for (let dx = -RING; dx <= RING; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dz));
      if (dx * dx + dz * dz > (RING + 0.5) ** 2) continue;
      want.push([fx + dx, fz + dz, d, dx * dx + dz * dz]);
    }
    want.sort((a, b) => a[3] - b[3]);
    let made = 0;
    const t0 = performance.now();
    for (const [cx, cz, d] of want) {
      if (made >= budget || (made > 0 && budget < 100 && performance.now() - t0 > BUDGET_MS)) break;
      const key = cx + ',' + cz, segs = LOD(d), c = chunks.get(key);
      if (c && c.segs === segs) continue;
      if (c && Math.abs(c.segs - segs) < 1) continue;
      if (c) dropChunk(c);
      chunks.set(key, buildChunk(cx, cz, segs)); made++;
    }
    for (const [key, c] of chunks) if (Math.abs(c.cx - fx) > RING + 1 || Math.abs(c.cz - fz) > RING + 1) { dropChunk(c); chunks.delete(key); }
    const k = fx + ',' + fz;
    const moved = k !== lastKey; lastKey = k;
    return { made, moved };
  }

  function prime(focus) { update(focus, 9999); }
  function clear() { for (const c of chunks.values()) dropChunk(c); chunks.clear(); lastKey = ''; }

  return { seed, heightAt, weightsAt, slopeAt, update, prime, clear, chunkCount: () => chunks.size, nz, nz2, nz3 };
}
