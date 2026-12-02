/* Testgelände für Prompt 01: unendliche, hügelige Wiese aus Kacheln rund um die Kamera.
   Alles kommt aus dem Seed der Welt (gleicher Seed → gleiche Hügel, Felsen, Bäume).
   Wird in Prompt 05a/05b durch die Kugel-Planeten ersetzt. */
import * as THREE from 'three';
import { makeNoise } from '../core/noise.js';
import { rng, mixSeed } from '../core/rng.js';
import { anchor, release } from '../core/origin.js';

const SIZE = 256;     // Kantenlänge einer Kachel in Metern
const SEGS = 64;      // Unterteilung (4 m Raster)
const RING = 4;       // Kacheln in jede Richtung um die Kamera (9×9)
const BUDGET = 2;     // neue Kacheln pro Bild

export function createTerrain(scene, seed) {
  const nz = makeNoise(seed);
  const nz2 = makeNoise(mixSeed(seed, 7));

  /* Höhe in Metern an einer Welt-Position */
  function heightAt(x, z) {
    const big = nz.fbm2(x / 1400, z / 1400, 4) * 46;
    const hills = nz.fbm2(x / 330 + 11.3, z / 330 - 4.1, 4) * 16;
    const fine = nz2.n2(x / 38, z / 38) * 1.1;
    const valley = Math.abs(nz2.fbm2(x / 900, z / 900, 3));        // weiche Täler
    return big + hills * (0.45 + valley) + fine - (1 - Math.min(1, valley * 3)) * 6;
  }

  const tmpC = new THREE.Color(), cA = new THREE.Color(), cB = new THREE.Color();
  const GRASS1 = new THREE.Color(0x5fae3c), GRASS2 = new THREE.Color(0x8cc94a), MEADOW = new THREE.Color(0xb7d65a);
  const EARTH = new THREE.Color(0xa77b4f), MOSS = new THREE.Color(0x4c8a3c);
  function colorAt(x, z, h, slope, out) {
    const v = nz2.n2(x / 60, z / 60) * 0.5 + 0.5, m = nz.n2(x / 21 + 3, z / 21) * 0.5 + 0.5;
    cA.copy(GRASS1).lerp(GRASS2, v);
    cA.lerp(MEADOW, Math.max(0, m - 0.62) * 1.6);
    cB.copy(MOSS).lerp(EARTH, Math.min(1, Math.max(0, (slope - 0.55) * 2.2)));
    out.copy(cA).lerp(cB, Math.min(1, Math.max(0, (slope - 0.32) * 2.5)));
    if (h > 40) out.lerp(MEADOW, Math.min(0.35, (h - 40) / 60));
    return out;
  }

  /* Gemeinsame Materialien und Formen für Felsen und Bäume (rund und weich) */
  const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const rockGeo = new THREE.IcosahedronGeometry(1, 3);
  { const p = rockGeo.attributes.position, r = rng(91), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + (nz.n3(v.x * 1.3, v.y * 1.3, v.z * 1.3) * 0.18); v.multiplyScalar(k); v.y *= 0.72; p.setXYZ(i, v.x, v.y, v.z); }
    rockGeo.computeVertexNormals(); r(); }
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x9a9384, roughness: 0.9 });
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 3.2, 10).translate(0, 1.6, 0);
  const crownGeo = new THREE.IcosahedronGeometry(2.1, 2).translate(0, 4.4, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5233, roughness: 0.9 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x5cae3e, roughness: 0.85 });

  const chunks = new Map();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  function buildChunk(cx, cz) {
    const x0 = cx * SIZE, z0 = cz * SIZE, n = SEGS + 1, st = SIZE / SEGS;
    const pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), col = new Float32Array(n * n * 3);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const lx = i * st, lz = j * st, wx = x0 + lx, wz = z0 + lz, h = heightAt(wx, wz), k = (j * n + i) * 3;
      pos[k] = lx; pos[k + 1] = h; pos[k + 2] = lz;
      // Normale aus der Höhenfunktion → keine sichtbaren Nähte zwischen Kacheln
      const hx = heightAt(wx + 1, wz) - heightAt(wx - 1, wz), hz = heightAt(wx, wz + 1) - heightAt(wx, wz - 1);
      const L = Math.hypot(hx, 2, hz); nor[k] = -hx / L; nor[k + 1] = 2 / L; nor[k + 2] = -hz / L;
      colorAt(wx, wz, h, 1 - nor[k + 1] * 1.0 + Math.hypot(hx, hz) * 0.25, tmpC);
      col[k] = tmpC.r; col[k + 1] = tmpC.g; col[k + 2] = tmpC.b;
    }
    const idx = new Uint32Array(SEGS * SEGS * 6);
    let t = 0;
    for (let j = 0; j < SEGS; j++) for (let i = 0; i < SEGS; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx[t++] = a; idx[t++] = c; idx[t++] = b; idx[t++] = b; idx[t++] = c; idx[t++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(g, groundMat);
    mesh.receiveShadow = true;
    group.add(mesh);

    // Felsen und Bäume – Anzahl und Lage aus dem Seed der Kachel
    const r = rng(mixSeed(seed, cx, cz, 1));
    const nr = r.int(6, 14), nt = r.int(10, 26);
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, nr), trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, nt), crowns = new THREE.InstancedMesh(crownGeo, crownMat, nt);
    for (let i = 0; i < nr; i++) {
      const lx = r() * SIZE, lz = r() * SIZE, s = r.range(0.6, 2.8);
      q.setFromAxisAngle(up, r() * 6.28); sv.set(s * r.range(0.9, 1.5), s, s * r.range(0.9, 1.4));
      pv.set(lx, heightAt(x0 + lx, z0 + lz) - s * 0.25, lz); rocks.setMatrixAt(i, m4.compose(pv, q, sv));
    }
    let used = 0;
    for (let i = 0; i < nt; i++) {
      const lx = r() * SIZE, lz = r() * SIZE, wx = x0 + lx, wz = z0 + lz;
      if (nz2.n2(wx / 210, wz / 210) < -0.1) continue;     // Bäume in lockeren Gruppen
      const s = r.range(0.75, 1.4);
      q.setFromAxisAngle(up, r() * 6.28); sv.set(s, s * r.range(0.9, 1.2), s);
      pv.set(lx, heightAt(wx, wz) - 0.2, lz);
      m4.compose(pv, q, sv); trunks.setMatrixAt(used, m4); crowns.setMatrixAt(used, m4); used++;
    }
    trunks.count = crowns.count = used;
    for (const im of [rocks, trunks, crowns]) { im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im); }
    scene.add(group);
    anchor(group, x0, 0, z0);
    return { group, geo: g, cx, cz };
  }

  function dropChunk(c) {
    scene.remove(c.group);
    release(c.group);
    c.geo.dispose();
    for (const o of c.group.children) if (o.isInstancedMesh) o.dispose();
  }

  /* Pro Bild: fehlende Kacheln um den Fokus erzeugen (nahe zuerst), ferne entfernen */
  function update(focus, budget = BUDGET) {
    const fx = Math.floor(focus.x / SIZE), fz = Math.floor(focus.z / SIZE);
    const want = [];
    for (let dz = -RING; dz <= RING; dz++) for (let dx = -RING; dx <= RING; dx++) want.push([fx + dx, fz + dz, dx * dx + dz * dz]);
    want.sort((a, b) => a[2] - b[2]);
    let made = 0;
    for (const [cx, cz] of want) {
      const key = cx + ',' + cz;
      if (chunks.has(key)) continue;
      if (made >= budget) break;
      chunks.set(key, buildChunk(cx, cz)); made++;
    }
    for (const [key, c] of chunks) if (Math.abs(c.cx - fx) > RING + 1 || Math.abs(c.cz - fz) > RING + 1) { dropChunk(c); chunks.delete(key); }
    return made;
  }

  /* Alles um einen Punkt sofort erzeugen (beim Laden einer Welt) */
  function prime(focus) { update(focus, 999); }

  function clear() { for (const c of chunks.values()) dropChunk(c); chunks.clear(); }

  return { heightAt, update, prime, clear, chunkCount: () => chunks.size, viewDistance: SIZE * RING };
}
