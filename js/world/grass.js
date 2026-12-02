/* Dichtes Gras rund um die Kamera: Büschel aus einzelnen Halmen, als Instanzen gezeichnet,
   mit Wind im Vertex-Shader und weichem Ausblenden am Rand. Lage pro 8-m-Zelle aus dem Seed
   (kein Aufploppen an anderer Stelle beim Zurückkommen). */
import * as THREE from 'three';
import { rng, mixSeed } from '../core/rng.js';
import { anchor } from '../core/origin.js';

const CELL = 8, MAX = 60000, BUILD_PER_FRAME = 6;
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

export function createGrass(scene, terrain) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0, envMapIntensity: 0.6 });
  const fade = { value: 30 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time; sh.uniforms.uFade = fade;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uFade;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 ip = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float dist = distance(ip, cameraPosition);
          float f = smoothstep(uFade, uFade * 0.72, dist);
          transformed.y *= f;
          float h = position.y * position.y * f;
          vec3 wp = ip + position;
          float wind = sin(uTime * 1.6 + wp.x * 0.32 + wp.z * 0.21) * 0.6 + sin(uTime * 3.7 + wp.x * 1.3 - wp.z * 0.9) * 0.25 + 0.35;
          transformed.x += wind * h * 0.55; transformed.z += wind * h * 0.25; }`);
  };
  const geo = clumpGeometry();
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, new THREE.Color());
  scene.add(mesh);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const cells = new Map();     // "cx,cz" → Float32Array [x,y,z,s,rot,r,g,b]*
  const W = [0, 0, 0];
  let density = 6, radius = 30;

  function buildCell(cx, cz) {
    const x0 = cx * CELL, z0 = cz * CELL, n = 5, st = CELL / (n - 1), H = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) H[j * n + i] = terrain.heightAt(x0 + i * st, z0 + j * st);
    const rise = Math.max(Math.abs(H[n - 1] - H[0]), Math.abs(H[n * (n - 1)] - H[0])) / CELL, sl = 1 - 1 / Math.hypot(1, rise);
    const r = rng(mixSeed(terrain.seed, cx, cz, 9)), out = [];
    const count = Math.round(density * CELL * CELL);
    for (let k = 0; k < count; k++) {
      const u = r(), v = r(), x = x0 + u * CELL, z = z0 + v * CELL, s = r(), rot = r() * 6.283, cv = r();
      terrain.weightsAt(x, z, sl, H[0], W);
      if (W[0] < 0.45 + r() * 0.3) continue;
      const gi = Math.min(n - 1.001, u * (n - 1)), gj = Math.min(n - 1.001, v * (n - 1)), i = gi | 0, j = gj | 0, a = gi - i, b = gj - j;
      const y = (H[j * n + i] * (1 - a) + H[j * n + i + 1] * a) * (1 - b) + (H[(j + 1) * n + i] * (1 - a) + H[(j + 1) * n + i + 1] * a) * b;
      const patch = terrain.nz2.n2(x / 18, z / 18);
      const sc = (0.7 + s * 0.7) * (0.8 + patch * 0.35) * W[0];
      // Farbe: sattes Grün, stellenweise gelblich-trocken
      const dry = Math.max(0, patch * 0.6 + cv * 0.4 - 0.35);
      out.push(x - x0, y - 0.02, z - z0, sc, rot, 0.11 + dry * 0.2 + cv * 0.03, 0.21 + dry * 0.08 + cv * 0.05, 0.035 + dry * 0.025);
    }
    // Matrizen relativ zur Zellecke vorberechnen → später nur noch kopieren
    const k = out.length / 8, mats = new Float32Array(k * 16), cols = new Float32Array(k * 3);
    for (let i = 0; i < k; i++) {
      const o = i * 8;
      q.setFromAxisAngle(up, out[o + 4]); sv.set(out[o + 3], out[o + 3] * (0.85 + (out[o + 4] % 0.3)), out[o + 3]);
      pv.set(out[o], out[o + 1], out[o + 2]);
      m4.compose(pv, q, sv).toArray(mats, i * 16);
      cols[i * 3] = out[o + 5]; cols[i * 3 + 1] = out[o + 6]; cols[i * 3 + 2] = out[o + 7];
    }
    return { mats, cols, x0, z0 };
  }

  let ax = 0, az = 0, lastFx = 1e9, lastFz = 1e9, dirty = true;

  function setQuality(f) {
    density = 3 + 7 * f; radius = 14 + 26 * f; fade.value = radius;
    cells.clear(); dirty = true;
  }

  function update(focus) {
    const fx = Math.floor(focus.x / CELL), fz = Math.floor(focus.z / CELL), R = Math.ceil(radius / CELL);
    let built = 0;
    for (let d = 0; d <= R && built < BUILD_PER_FRAME; d++) for (let dz = -d; dz <= d && built < BUILD_PER_FRAME; dz++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
      const key = (fx + dx) + ',' + (fz + dz);
      if (!cells.has(key)) { cells.set(key, buildCell(fx + dx, fz + dz)); built++; dirty = true; if (built >= BUILD_PER_FRAME) break; }
    }
    if (!dirty && fx === lastFx && fz === lastFz) return;
    dirty = false; lastFx = fx; lastFz = fz;
    ax = fx * CELL; az = fz * CELL;
    anchor(mesh, ax, 0, az);
    const M = mesh.instanceMatrix.array, C = mesh.instanceColor.array;
    let n = 0;
    const r2 = (radius + CELL) ** 2;
    for (const [key, c] of cells) {
      const ddx = c.x0 + CELL / 2 - focus.x, ddz = c.z0 + CELL / 2 - focus.z;
      if (ddx * ddx + ddz * ddz > r2) {
        if (Math.abs(c.x0 / CELL - fx) > R + 4 || Math.abs(c.z0 / CELL - fz) > R + 4) cells.delete(key);
        continue;
      }
      const k = Math.min(c.cols.length / 3, MAX - n);
      if (k <= 0) break;
      M.set(c.mats.subarray(0, k * 16), n * 16);
      C.set(c.cols.subarray(0, k * 3), n * 3);
      const ox = c.x0 - ax, oz = c.z0 - az;
      for (let i = n; i < n + k; i++) { M[i * 16 + 12] += ox; M[i * 16 + 14] += oz; }
      n += k;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  }

  return { update, setQuality, count: () => mesh.count, dispose() { scene.remove(mesh); mesh.dispose(); geo.dispose(); } };
}
