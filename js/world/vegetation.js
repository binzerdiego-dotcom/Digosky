/* Bäume (Laub- und Nadelbäume) und Felsbrocken – prozedural gebaut, als Instanzen gezeichnet.
   Pro Art ein InstancedMesh für die ganze Umgebung (wenige Zeichenaufrufe). Nahe Bäume volles Modell,
   ferne Bäume vereinfacht. Lage und Grösse kommen aus dem Seed der Welt. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, mixSeed } from '../core/rng.js';
import { anchor } from '../core/origin.js';
import { mossify } from '../render/moss.js';
import { matteFoliage } from '../render/foliage.js';
import { ruinSite, RUIN_RADIUS } from './ruins.js';
import { inOutpost } from './outpost.js';
import { makeBarkTexture, makeLeafTexture, makeNeedleTexture, makeGroundTextures } from '../render/textures.js';
import { SIZE } from './terrain.js';

const NEAR = 380;          // bis hier volle Bäume
const FAR = 1500;          // bis hier vereinfachte Bäume
const MAX_NEAR = 2500, MAX_FAR = 9000, MAX_ROCKS = 6000;

/* ---------- Bausteine ---------- */
/* Verjüngtes, leicht gebogenes Rohr entlang Punkten (Stamm, Ast) */
function tube(points, r0, r1, radial = 8, vScale = 1) {
  const curve = new THREE.CatmullRomCurve3(points);
  const segs = Math.max(2, points.length * 3);
  const g = new THREE.TubeGeometry(curve, segs, 1, radial, false);
  const p = g.attributes.position, uv = g.attributes.uv, frames = curve.computeFrenetFrames(segs, false);
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, r = r0 + (r1 - r0) * t;
    curve.getPointAt(t, c);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
      uv.setXY(k, j / radial * Math.max(1, Math.round(r0 * 8)), t * curve.getLength() * vScale / 1.5);
    }
  }
  g.computeVertexNormals();
  return g;
}

/* Viereckige Karte mit Normalen von einem Mittelpunkt weg (weiches Kronenlicht) */
function card(center, size, rotY, tilt, crownC, droop = 0, aspect = 1) {
  const g = new THREE.PlaneGeometry(size, size * aspect, 2, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, -Math.abs(x) * droop); }   // leicht hängend
  g.rotateX(tilt); g.rotateY(rotY); g.translate(center.x, center.y, center.z);
  const n = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(crownC).normalize(); v.y = v.y * 0.7 + 0.35; v.normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

/* Geschlossenes Kronen-Volumen für die Fern-Stufe (Blatt-Karten verschwinden in der Ferne durch Mipmaps) */
function crownBlob(center, rx, ry, rz, r) {
  const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, v = new THREE.Vector3();
  const o1 = r() * 10, o2 = r() * 10;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const bump = 1 + Math.sin(v.x * 3.1 + o1) * Math.sin(v.z * 2.7 + o2) * 0.12 + Math.sin(v.y * 4.3 + o1) * 0.06;
    p.setXYZ(i, center.x + v.x * rx * bump, center.y + v.y * ry * bump, center.z + v.z * rz * bump);
  }
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

function broadleaf(seed, lod) {
  const r = rng(seed), H = r.range(7, 11), bark = [], leaf = [];
  const lean = new THREE.Vector3(r.range(-0.4, 0.4), 0, r.range(-0.4, 0.4));
  const pts = [new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(lean.x * 0.3, H * 0.3, lean.z * 0.3), new THREE.Vector3(lean.x * 0.6, H * 0.55, lean.z * 0.6), new THREE.Vector3(lean.x, H * 0.8, lean.z)];
  bark.push(tube(pts, r.range(0.28, 0.38), 0.08, lod ? 5 : 9));
  const crownC = new THREE.Vector3(lean.x, H * 0.72, lean.z), CR = r.range(3, 4.2);
  const nb = lod ? 0 : r.int(5, 7);
  const tips = [];
  for (let i = 0; i < nb; i++) {
    const a = i / nb * 6.283 + r() * 0.6, y0 = H * r.range(0.4, 0.6);
    const s = pts[1].clone().lerp(pts[2], (y0 - H * 0.3) / (H * 0.25));
    const e = new THREE.Vector3(s.x + Math.cos(a) * CR * 0.85, y0 + r.range(1.4, 2.8), s.z + Math.sin(a) * CR * 0.85);
    const m = s.clone().lerp(e, 0.5); m.y += 0.4;
    bark.push(tube([s, m, e], 0.13, 0.03, 5));
    tips.push(e);
  }
  if (lod) {
    for (let i = 0; i < 3; i++) {
      const c = crownC.clone().add(new THREE.Vector3(r.range(-1, 1) * CR * 0.35, r.range(-0.3, 0.5) * CR * 0.5, r.range(-1, 1) * CR * 0.35));
      leaf.push(crownBlob(c, CR * r.range(0.7, 0.85), CR * r.range(0.6, 0.75), CR * r.range(0.7, 0.85), r));
    }
    return { bark: mergeGeometries(bark.map((g) => { g.deleteAttribute('uv'); return g; })), leaf: mergeGeometries(leaf), h: H };
  }
  const nCards = 64;
  for (let i = 0; i < nCards; i++) {
    const u = r() * 2 - 1, a = r() * 6.283, rr = Math.cbrt(r()) * 0.85;
    const dir = new THREE.Vector3(Math.sqrt(1 - u * u) * Math.cos(a), u * 0.75, Math.sqrt(1 - u * u) * Math.sin(a));
    const c = crownC.clone().addScaledVector(dir, CR * rr);
    if (!lod && tips.length && r() < 0.4) c.lerp(tips[i % tips.length], 0.5);
    leaf.push(card(c, 2.9 * r.range(0.85, 1.25), r() * 6.283, r.range(-1.2, 1.2), crownC, 0.15));
  }
  // dichter Kronenkern: füllt die Lücken zwischen den Blatt-Karten (Krone wirkt voll statt durchsichtig)
  const core = crownBlob(crownC, CR * 0.62, CR * 0.52, CR * 0.62, r);
  return { bark: mergeGeometries(bark), leaf: mergeGeometries(leaf), core, h: H };
}

function conifer(seed, lod) {
  const r = rng(seed), H = r.range(11, 17), bark = [], leaf = [];
  bark.push(tube([new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(0, H * 0.5, 0), new THREE.Vector3(0, H, 0)], r.range(0.25, 0.33), 0.04, lod ? 5 : 8));
  const axisC = new THREE.Vector3(0, H * 0.55, 0);
  if (lod) {
    for (let w = 0; w < 4; w++) {
      const t = w / 4, y = H * (0.3 + t * 0.6), rad = (1 - t) * 3.0 + 0.6;
      const g = new THREE.ConeGeometry(rad, H * 0.36, 9, 1);
      g.translate(0, y, 0); g.deleteAttribute('uv');
      leaf.push(g);
    }
    return { bark: mergeGeometries(bark.map((g) => { g.deleteAttribute('uv'); return g; })), leaf: mergeGeometries(leaf), h: H };
  }
  const whorls = 15;
  for (let w = 0; w < whorls; w++) {
    const t = w / whorls, y = H * (0.18 + t * 0.8), len = (1 - t) * r.range(2.6, 3.4) + 0.5;
    const n = lod ? 4 : Math.max(4, Math.round(8 - t * 4));
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + w * 0.7 + r() * 0.3;
      const c = new THREE.Vector3(Math.cos(a) * len * 0.5, y - len * 0.15, Math.sin(a) * len * 0.5);
      const top = new THREE.Vector3(0, y + 1.5, 0);
      leaf.push(card(c, len * 1.15, -a, -Math.PI / 2 + 0.35, top, 0.25, 0.55));
      // gekreuzte zweite Karte (steht hochkant entlang des Astes) → wirkt von der Seite nicht flach
      leaf.push(card(c.clone().setY(c.y - len * 0.08), len * 1.05, -a, 0.3 + r() * 0.3, top, 0.1, 0.42));
    }
  }
  leaf.push(card(new THREE.Vector3(0, H * 0.98, 0), 1.4, r() * 6, 0, axisC, 0, 1.4));
  // dichter Kern als Kegel: zwischen den Astlagen sieht man so Nadeln statt Himmel
  const core = new THREE.ConeGeometry(1.75, H * 0.8, 10, 1, true).translate(0, H * 0.2 + H * 0.4, 0);
  core.deleteAttribute('uv');
  return { bark: mergeGeometries(bark), leaf: mergeGeometries(leaf), core, h: H };
}

function boulder(seed, nz) {
  const r = rng(seed), g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, v = new THREE.Vector3();
  const o = r.range(0, 100), sx = r.range(0.9, 1.5), sy = r.range(0.5, 0.85), sz = r.range(0.8, 1.3);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = nz.n3(v.x * 1.2 + o, v.y * 1.2, v.z * 1.2) * 0.22 + nz.n3(v.x * 3.5 + o, v.y * 3.5, v.z * 3.5) * 0.07;
    const flat = Math.max(0, -v.y - 0.25) * 0.8;     // flache Unterseite
    v.multiplyScalar(1 + n); v.y += flat; v.x *= sx; v.y *= sy; v.z *= sz;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  // UVs: Projektion von der Seite, passt zur kachelnden Felstextur
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); uv.setXY(i, (v.x + v.z) * 0.35, v.y * 0.35); }
  return g;
}

/* Wind für Blätter: Spitzen und Kronenrand wiegen sich, Phase je Baum verschieden */
function windify(mat, strength) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = windTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float ph = instanceMatrix[3][0] * 0.13 + instanceMatrix[3][2] * 0.11;
          float k = max(0.0, position.y - 2.0) * ${strength.toFixed(3)};
          transformed.x += sin(uTime * 1.3 + ph + position.y * 0.3) * k + sin(uTime * 4.1 + position.x * 2.0) * k * 0.25;
          transformed.z += cos(uTime * 1.1 + ph * 1.3) * k * 0.7; }`);
    // In kleinen Mipmap-Stufen wird das Alpha verwaschen → Laub würde in der Ferne ausdünnen („Leiter-Bäume“).
    // Ausgleich: Alpha je Mip-Stufe anheben (Texturgrösse 256 px).
    matteFoliage(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
        { vec2 tx = dFdx(vMapUv * 256.0), ty = dFdy(vMapUv * 256.0);
          float mip = max(0.0, 0.5 * log2(max(dot(tx, tx), dot(ty, ty))));
          diffuseColor.a *= 1.0 + mip * 0.3; }
      #endif`);
  };
}
const windTime = { value: 0 };

export function vegetationTime(t) { windTime.value = t; }

/* ---------- Verteilung ---------- */
export function createVegetation(scene, terrain) {
  const seed = terrain.seed;
  const T = makeBarkTexture(), G = makeGroundTextures();
  const barkMat = new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normal, roughness: 0.95, normalScale: new THREE.Vector2(1.2, 1.2) });
  const mkLeafMat = (tex, s) => { const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.38, side: THREE.DoubleSide, roughness: 1, metalness: 0, envMapIntensity: 0.7 }); windify(m, s); return m; };
  const leafMats = [mkLeafMat(makeLeafTexture(11, { hue: [70, 104, 36] }), 0.035), mkLeafMat(makeLeafTexture(12, { hue: [92, 112, 40] }), 0.035), mkLeafMat(makeNeedleTexture(13), 0.02)];
  // Fern-Laub: geschlossene Kronen, Farbe passend zum Blatt-Mittelwert
  const farLeafMats = [0x30481c, 0x3b4f1e, 0x22381c].map((c) => { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, metalness: 0 }); m.onBeforeCompile = (sh) => matteFoliage(sh); return m; });
  const farBarkMat = new THREE.MeshStandardMaterial({ color: 0x4a3c30, roughness: 0.95 });
  const rockMat = new THREE.MeshStandardMaterial({ map: G.rock.map, normalMap: G.rock.normal, roughness: 0.85, normalScale: new THREE.Vector2(1.3, 1.3) });
  mossify(rockMat);

  const group = new THREE.Group();
  scene.add(group);
  /* Arten: je Art ein InstancedMesh für Rinde und eines für Laub, nah und fern */
  const kinds = [];
  const addKind = (build, leafMat, s, farLeafMat) => {
    const near = build(s, 0), far = build(s, 1);
    const mk = (geo, mat, max, shadow) => { const m = new THREE.InstancedMesh(geo, mat, max); m.count = 0; m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(m); return m; };
    kinds.push({
      near: [mk(near.bark, barkMat, MAX_NEAR, true), mk(near.leaf, leafMat, MAX_NEAR, true), mk(near.core, farLeafMat, MAX_NEAR, false)],
      far: [mk(far.bark, farBarkMat, MAX_FAR, false), mk(far.leaf, farLeafMat, MAX_FAR, false)],
      conifer: build === conifer,
    });
    kinds[kinds.length - 1].near[1].userData.noAO = true;   // Blatt-Karten nicht in die Umgebungsverdeckung
  };
  addKind(broadleaf, leafMats[0], mixSeed(seed, 101), farLeafMats[0]);
  addKind(broadleaf, leafMats[1], mixSeed(seed, 102), farLeafMats[1]);
  addKind(broadleaf, leafMats[0], mixSeed(seed, 103), farLeafMats[0]);
  addKind(conifer, leafMats[2], mixSeed(seed, 104), farLeafMats[2]);
  addKind(conifer, leafMats[2], mixSeed(seed, 105), farLeafMats[2]);
  const rockKinds = [0, 1, 2].map((i) => { const m = new THREE.InstancedMesh(boulder(mixSeed(seed, 200 + i), terrain.nz), rockMat, MAX_ROCKS); m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; group.add(m); return m; });

  /* Pro Kachel: Liste von Bäumen/Felsen (einmal berechnet, dann zwischengespeichert) */
  const cache = new Map();
  const W = [0, 0, 0];
  function chunkItems(cx, cz) {
    const key = cx + ',' + cz;
    let it = cache.get(key);
    if (it) return it;
    const r = rng(mixSeed(seed, cx, cz, 3)), trees = [], rocks = [];
    const ruin = ruinSite(terrain, cx, cz);           // in Ruinen wachsen keine Bäume
    const inRuin = (x, z) => (ruin && Math.hypot(x - ruin.x, z - ruin.z) < RUIN_RADIUS) || inOutpost(terrain, x, z, 3);
    const x0 = cx * SIZE, z0 = cz * SIZE;
    for (let i = 0; i < 420; i++) {
      const x = x0 + r() * SIZE, z = z0 + r() * SIZE, roll = r(), sc = r(), rot = r() * 6.283, pick = r();
      const forest = terrain.nz3.fbm2(x / 700 + 5, z / 700, 4);
      const dens = forest > 0.12 ? 0.55 : forest > 0 ? 0.12 : 0.012;
      if (roll > dens) continue;
      const h = terrain.heightAt(x, z), sl = terrain.slopeAt(x, z);
      terrain.weightsAt(x, z, sl, h, W);
      if (W[2] > 0.3 || W[1] > 0.6 || sl > 0.45 || h > 210 || inRuin(x, z)) continue;
      const con = terrain.nz2.n2(x / 900, z / 900) + (h - 60) / 200 > 0.1;   // höher und in manchen Gegenden Nadelwald
      const kind = con ? 3 + (pick < 0.5 ? 0 : 1) : Math.floor(pick * 3);
      trees.push(x, h - 0.15, z, 0.75 + sc * 0.6, rot, kind);
    }
    for (let i = 0; i < 60; i++) {
      const x = x0 + r() * SIZE, z = z0 + r() * SIZE, roll = r(), sc = r(), rot = r() * 6.283, kind = r.int(0, 2);
      const h = terrain.heightAt(x, z), sl = terrain.slopeAt(x, z);
      terrain.weightsAt(x, z, sl, h, W);
      if (roll > 0.1 + W[2] * 0.9 + W[1] * 0.2 || inRuin(x, z)) continue;
      const s = (0.35 + Math.pow(sc, 2.2) * 2.6) * (1 + W[2]);
      rocks.push(x, h - s * 0.3, z, s, rot, kind);
    }
    it = { trees, rocks };
    cache.set(key, it);
    return it;
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const ax = { x: 0, z: 0 };
  let ready = false;

  /* Instanzen neu verteilen (wenn die Kamera die Kachel wechselt) */
  function rebuild(focus) {
    const fx = Math.floor(focus.x / SIZE), fz = Math.floor(focus.z / SIZE), R = Math.ceil(FAR / SIZE);
    ax.x = fx * SIZE; ax.z = fz * SIZE;
    anchor(group, ax.x, 0, ax.z);
    for (const k of kinds) for (const m of [...k.near, ...k.far]) m.count = 0;
    for (const m of rockKinds) m.count = 0;
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const it = chunkItems(fx + dx, fz + dz);
      const t = it.trees;
      for (let i = 0; i < t.length; i += 6) {
        const d = Math.hypot(t[i] - focus.x, t[i + 2] - focus.z);
        if (d > FAR) continue;
        const k = kinds[t[i + 5]], set = d < NEAR ? k.near : k.far, cap = d < NEAR ? MAX_NEAR : MAX_FAR;
        if (set[0].count >= cap) continue;
        q.setFromAxisAngle(up, t[i + 4]); sv.setScalar(t[i + 3]);
        pv.set(t[i] - ax.x, t[i + 1], t[i + 2] - ax.z);
        m4.compose(pv, q, sv);
        const n = set[0].count;
        for (const m of set) { m.count++; m.setMatrixAt(n, m4); }
        const v = ((t[i] * 13.1 + t[i + 2] * 7.7) % 1 + 1) % 1;
        col.setRGB(0.85 + v * 0.3, 0.88 + v * 0.22, 0.8 + v * 0.15);
        set[1].setColorAt(n, col);
      }
      const ro = it.rocks;
      for (let i = 0; i < ro.length; i += 6) {
        const d = Math.hypot(ro[i] - focus.x, ro[i + 2] - focus.z);
        if (d > FAR * 0.6) continue;
        const m = rockKinds[ro[i + 5]];
        if (m.count >= MAX_ROCKS) continue;
        q.setFromAxisAngle(up, ro[i + 4]); sv.setScalar(ro[i + 3]);
        pv.set(ro[i] - ax.x, ro[i + 1], ro[i + 2] - ax.z);
        m.setMatrixAt(m.count++, m4.compose(pv, q, sv));
      }
    }
    for (const k of kinds) for (const m of [...k.near, ...k.far]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    for (const m of rockKinds) m.instanceMatrix.needsUpdate = true;
    // Speicher: ferne Kacheln aus dem Zwischenspeicher werfen
    for (const key of cache.keys()) { const [cx, cz] = key.split(',').map(Number); if (Math.abs(cx - fx) > R + 3 || Math.abs(cz - fz) > R + 3) cache.delete(key); }
    ready = true;
  }

  return {
    update(focus, moved) { if (moved || !ready) rebuild(focus); },
    dispose() { scene.remove(group); group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); },
  };
}
