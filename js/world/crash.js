/* Szene der Absturzstelle (Prompt 18): stellt Wrack, Furche, Spuren, Kristallfeld und Kristallhöhle auf (Lage aus
   crashsite.js, Modelle aus js/models/wreck.js und js/models/grotto.js).
   - Die drei Spuren: 0 Flügelspitze, 1 Flosse mit Frachtkapsel, 2 Triebwerksgondel mit Flugschreiber.
   - Furche: aufgeworfene Erde links und rechts der Schleifspur, vor dem Bug ein Erdhaufen. Verbrannter Boden als
     dunkle, weich auslaufende Flächen, die dem Gelände folgen.
   - Cyberkristalle (Feld und Höhle) lassen sich mit dem Laser abbauen (js/player/mining.js fragt findNear) und
     wachsen nach GROW Sekunden Spielzeit nach.
   - Rauchsäule über dem Wrack, Funken aus dem Loch, blinkende Lichter.
   Feste Körper (gedrehte Kästen) für Figur und Kamera, Freiflächen fürs Gras. Alles nahe dem Startpunkt, dort ist
   „oben“ = +Y. */
import * as THREE from 'three';
import { rng, mixSeed } from '../core/rng.js';
import { anchor, release } from '../core/origin.js';
import { bake } from '../render/shapes.js';
import { makeGroundTextures } from '../render/textures.js';
import { crashSite } from './crashsite.js';
import { rockMaterial } from './rocks.js';
import { buildWreck, buildWingPiece, buildFinPiece, buildNacellePiece, buildPod, buildRecorder, shard, burn } from '../models/wreck.js';
import { buildGrotto, cyberGeo, cyberMaterial } from '../models/grotto.js';
import { MAT } from '../render/materials.js';

const SHOW = 1600;                       // weiter weg wird nichts gezeichnet (m)
const GROW = 1800;                       // so lange (s Spielzeit) braucht ein Kristall zum Nachwachsen
const VARIANTS = 4;
const POSE = [[-0.12, 0.2, 0.52], [-0.12, 0.2, 0.52], [-0.12, 0.2, 0.52], [0, 0, 1.25]];     // Nicken, Rollen, Höhe je Stufe
const UP = { x: 0, y: 1, z: 0 };

const frameOf = (x, z, rot) => {
  const c = Math.cos(rot), s = Math.sin(rot);
  return { x, z, rot, c, s, toW: (lx, lz) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c }) };
};

/* state = { stage 0..3, pod: Frachtkapsel leer?, gone: Schiff weg?, taken: { nummer: spielzeit } } */
export function createCrash(scene, terrain, rocks, state = {}) {
  const site = crashSite(terrain);
  if (!site) return null;
  const h = (x, z) => terrain.heightAt(x, z), R = rng(mixSeed(terrain.seed, 1819, 5));
  const objects = [], owned = [], solids = [], blink = [];
  let stage = -1, wreck = null, wreckSolids = [], pod = null, time = 0, shown = true, smokeT = 0, sparkT = 1;
  const W = frameOf(site.wreck.x, site.wreck.z, site.wreck.rot), wy = h(W.x, W.z);

  /* Objekt an eine Welt-Stelle setzen */
  function put(obj, x, y, z, rot = 0) {
    obj.rotation.y = rot; scene.add(obj); anchor(obj, x, y, z); objects.push(obj);
    return obj;
  }
  const drop = (o) => { if (!o) return; scene.remove(o); release(o); o.traverse((m) => m.geometry?.dispose()); const i = objects.indexOf(o); if (i >= 0) objects.splice(i, 1); };
  const own = (x) => { owned.push(x); return x; };
  const box = (F, lx, lz, hw, hd, bottom, top, rot = 0) => { const w = F.toW(lx, lz), a = F.rot + rot; return { x: w.x, z: w.z, c: Math.cos(a), s: Math.sin(a), hw, hd, bottom, top }; };
  const wrap = (...objs) => { const g = new THREE.Group(); g.add(...objs); return g; };

  /* ---------- Boden: Furche, Erdhaufen, Brandflecken ---------- */
  const dirt = makeGroundTextures().dirt;
  const soil = own(new THREE.MeshStandardMaterial({ map: dirt.map, normalMap: dirt.normal, vertexColors: true, roughness: 1, metalness: 0 }));
  // Ränder der Erde lösen sich in Krümel auf (Ecken-Deckkraft gegen Rauschen), statt mit harter Kante im Gras zu enden
  soil.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      float slH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float slN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(slH(i), slH(i + vec2(1, 0)), f.x), mix(slH(i + vec2(0, 1)), slH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <alphatest_fragment>', `{ vec2 q = vMapUv * 2.6; if (diffuseColor.a < 0.08 + 0.86 * (slN(q * 2.1) * 0.5 + slN(q * 9.0) * 0.32 + slN(q * 31.0) * 0.18)) discard; diffuseColor.a = 1.0; }`);
  };
  const ash = own(new THREE.MeshStandardMaterial({ color: 0x0b0908, vertexColors: true, transparent: true, depthWrite: false, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  const nz = terrain.nz2;
  /* Fläche aus einem Raster von Welt-Punkten: at(i, j) → { x, y, z, col } */
  function sheet(ni, nj, at, mat, cx, cz) {
    const cy = h(cx, cz), pos = [], col = [], uv = [], idx = [];
    for (let i = 0; i <= ni; i++) for (let j = 0; j <= nj; j++) { const q = at(i, j); pos.push(q.x - cx, q.y - cy, q.z - cz); col.push(...q.col); uv.push(q.x / 2.6, q.z / 2.6); }
    for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) { const a = i * (nj + 1) + j, b = a + nj + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
    return put(m, cx, cy, cz);
  }
  /* Erdklumpen: feines, unregelmässiges Rauschen (-0.6 .. 0.6) */
  const clods = (x, z) => nz.n3(x * 1.3, 1.7, z * 1.3) * 0.28 + nz.n3(x * 3.7, 4.7, z * 3.7) * 0.26 + nz.n3(x * 7.9, 6.1, z * 7.9) * 0.14;
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const earthCol = (k, burnt, a = 1) => { const n = 0.95 + k * 0.6, q = 1 - burnt * 0.8; return [0.86 * n * q, 0.8 * n * q, 0.74 * n * q, a]; };
  {
    const { from, to } = site.furrow, ni = 104, nj = 24, m = site.point((from + to) / 2, 0);
    sheet(ni, nj, (i, j) => {
      const t = i / ni, along = from + (to - from) * t, s = (j / nj * 2 - 1), grow = sm(0, 0.4, t), wob = nz.n3(along * 0.12, 3.1, 0) * 0.6;
      const side = s * (2.0 + 1.9 * grow) + wob, p = site.point(along, side), a = Math.abs(s);
      const lump = clods(p.x, p.z), wide = nz.n3(along * 0.35, s > 0 ? 8.1 : 2.3, 0) * 0.5 + 0.5;
      const berm = Math.exp(-(((a - 0.6) / 0.2) ** 2)) * (0.16 + 0.26 * wide) * grow * (1 + lump * 0.7), floor = 0.05 + lump * 0.04;
      const y = floor + berm - sm(0.82, 1, a) * 0.14;
      return { x: p.x, y: h(p.x, p.z) + y, z: p.z, col: earthCol(berm + lump * 0.35, sm(0.45, 1, t) * sm(0.6, 0.1, a) * 0.8, sm(1, 0.62, a) * sm(0, 0.12, t) * 1.2) };
    }, soil, m.x, m.z);
    // Erdhaufen vor dem Bug: flacher Ringwulst, hinter dem das Schiff steckt
    sheet(44, 22, (i, j) => {
      const an = (i / 44 - 0.5) * 4.2, k = j / 22, r = 0.9 + k * 4.6, w = W.toW(Math.sin(an) * r, -2.7 - Math.cos(an) * r * 0.95);
      const lump = clods(w.x, w.z), side = 1 - sm(1.2, 2.1, Math.abs(an));
      const y = Math.exp(-(((k - 0.3) / 0.26) ** 2)) * 0.72 * (1 + lump * 0.55) * side + 0.05 - sm(0.8, 1, k) * 0.12;
      return { x: w.x, y: h(w.x, w.z) + y, z: w.z, col: earthCol(y * 0.4 + lump * 0.35, sm(0.35, 0, k) * 0.6, sm(1, 0.55, k) * sm(2.1, 1.5, Math.abs(an)) * 1.25) };
    }, soil, W.x, W.z);
  }
  function scorch(x, z, r, k) {
    const seed = R() * 50;
    sheet(11, 34, (i, j) => {
      const a = j / 34 * Math.PI * 2, e = 0.72 + 0.34 * nz.n3(Math.cos(a) * 1.3 + seed, Math.sin(a) * 1.3, seed), t = i / 11, q = r * t * e, px = x + Math.sin(a) * q, pz = z + Math.cos(a) * q;
      const n = 0.75 + 0.5 * nz.n3(px * 0.7, seed, pz * 0.7);
      return { x: px, y: h(px, pz) + 0.05, z: pz, col: [1, 1, 1, Math.min(1, k * n * (1 - sm(0.25, 1, t)))] };
    }, ash, x, z);
  }
  scorch(W.x, W.z, 10.5, 1.0);
  { const p = site.point(site.furrow.to - 14, 0.6); scorch(p.x, p.z, 6, 0.65); }
  site.traces.forEach((t, i) => scorch(t.x, t.z, [3.0, 4.2, 5.2][i], [0.75, 0.6, 0.95][i]));

  /* ---------- Trümmer ---------- */
  {
    const m = [burn(MAT.paint(0xdfe3e8), 0.75, 0.2), burn(MAT.metal(0x7a828a), 0.5, 0.2), burn(MAT.paint(0xff7a2f, { rough: 0.35 }), 0.6, 0.2)], g = new THREE.Group();
    const lay = (x, z, s) => {
      const q = new THREE.Mesh(shard(R, s), m[R() < 0.6 ? 0 : R() < 0.7 ? 1 : 2]);
      q.position.set(x - W.x, h(x, z) - wy + 0.03 + s * 0.12, z - W.z); q.rotation.set(-Math.PI / 2 + (R() - 0.5) * 0.9, (R() - 0.5) * 0.9, R() * 6.28); q.castShadow = true; g.add(q);
    };
    for (let i = 0; i < 26; i++) { const a = site.furrow.from + 8 + (site.furrow.to - site.furrow.from) * Math.sqrt(R()), p = site.point(a, (R() - 0.5) * 11); lay(p.x, p.z, 0.14 + R() * 0.3); }
    for (let i = 0; i < 14; i++) { const a = R() * 6.28, r = 3.6 + R() * 6; lay(W.x + Math.sin(a) * r, W.z + Math.cos(a) * r, 0.12 + R() * 0.34); }
    site.traces.forEach((t, i) => { for (let k = 0; k < 5 + i * 2; k++) { const a = R() * 6.28, r = 1.6 + R() * 4; lay(t.x + Math.sin(a) * r, t.z + Math.cos(a) * r, 0.1 + R() * 0.24); } });
    put(bake(g), W.x, wy, W.z);
  }

  /* ---------- Spuren ---------- */
  const spots = [];                                  // Welt-Punkte zum Untersuchen
  const T = site.traces.map((t) => ({ ...frameOf(t.x, t.z, t.rot), y: h(t.x, t.z) }));
  const post = (F, lx, lz, y = 0) => { const w = F.toW(lx, lz); return { x: w.x, y: h(w.x, w.z) + y, z: w.z }; };
  /* Erdkranz um ein Teil, das im Boden steckt */
  function crater(x, z, r) {
    const s = R() * 40;
    sheet(8, 26, (i, j) => {
      const a = j / 26 * Math.PI * 2, k = i / 8, q = r * (0.15 + k * 0.85), px = x + Math.sin(a) * q, pz = z + Math.cos(a) * q, n = nz.n3(px * 1.6 + s, s, pz * 1.6);
      return { x: px, y: h(px, pz) + Math.exp(-(((k - 0.38) / 0.26) ** 2)) * r * (0.13 + n * 0.07) - sm(0.8, 1, k) * 0.06 + 0.03, z: pz, col: earthCol(0.2 + n * 0.4, 0.35 * (1 - k), sm(1, 0.55, k) * 1.2) };
    }, soil, x, z);
  }
  { // 0: Flügelspitze steckt schräg im Boden
    const w = buildWingPiece(); w.rotation.set(0.2, 0, 0.42); w.position.y = -0.55;
    put(bake(wrap(w)), T[0].x, T[0].y, T[0].z, T[0].rot);
    crater(T[0].x, T[0].z, 1.9);
    solids.push(box(T[0], -0.45, 0.2, 0.55, 0.9, T[0].y - 1, T[0].y + 1.7));
    spots.push(post(T[0], 0, 0, 1.2));
  }
  { // 1: Flosse und Frachtkapsel
    const f = buildFinPiece(); f.position.set(-2.3, 0.18, -0.6); f.rotation.set(0.1, 0.5, 0.16);
    put(bake(wrap(f)), T[1].x, T[1].y, T[1].z, T[1].rot);
    crater(T[1].x, T[1].z, 1.7);
    solids.push(box(T[1], 0, 0, 0.78, 0.46, T[1].y - 1, T[1].y + 0.78));
    spots.push(post(T[1], 0, 0, 0.9));
  }
  { // 2: Gondel und Flugschreiber
    const n = buildNacellePiece(); n.position.set(-1.9, 0.3, -1.2); n.rotation.set(0.12, 0.7, 0.5);
    const rec = buildRecorder(); rec.group.rotation.set(0.1, 0.3, -0.12); rec.group.position.y = 0.02;
    put(bake(wrap(n, rec.group)), T[2].x, T[2].y, T[2].z, T[2].rot);
    const lamp = rec.lamp, hold = new THREE.Group(); hold.add(lamp); put(hold, T[2].x, T[2].y + 0.02, T[2].z, T[2].rot); blink.push({ o: lamp, every: 1.6, on: 0.22 });
    const w = T[2].toW(-1.9, -1.2); crater(w.x, w.z, 2.7);
    solids.push(box(T[2], 0, 0, 0.36, 0.28, T[2].y - 1, T[2].y + 0.6), box(T[2], -1.9, -1.2, 0.6, 1.75, T[2].y - 1, T[2].y + 0.85, 0.7));
    spots.push(post(T[2], 0, 0, 0.75));
  }
  function setPod(empty) {
    drop(pod); const p = buildPod(!empty); p.rotation.set(0.07, 0, -0.09); p.position.y = -0.06;
    pod = put(bake(wrap(p)), T[1].x, T[1].y, T[1].z, T[1].rot);
  }
  setPod(!!state.pod);

  /* ---------- Wrack ---------- */
  let lampObj = null;
  function setStage(st, gone = false) {
    if (gone) st = 4;
    if (st === stage) return;
    stage = st;
    drop(wreck); drop(lampObj); wreck = lampObj = null; wreckSolids = [];
    if (st > 3) return;
    const b = buildWreck(st), [rx, rz, y] = POSE[st], g = bake(wrap(b.group));
    const tilt = new THREE.Group(); tilt.rotation.set(rx, 0, rz); tilt.add(g);
    wreck = put(wrap(tilt), W.x, wy + y, W.z, W.rot);
    const lt = new THREE.Group(); lt.rotation.set(rx, 0, rz); lt.add(b.lamp);
    lampObj = put(wrap(lt), W.x, wy + y, W.z, W.rot);
    const b0 = wy - 1, up = st === 3 ? 0.75 : 0;
    wreckSolids = [
      box(W, 0, -0.4, 0.95, 3.6, b0, wy + 1.3 + up), box(W, 0.1, 3.3, 0.5, 1.0, b0, wy + 1.4 + up),
      box(W, 1.42, 2.0, 0.5, 1.75, b0, wy + 1.25 + up), box(W, 2.8, 1.1, 1.5, 0.95, st === 3 ? wy + 0.75 : b0, wy + 0.95 + (st === 3 ? 0.25 : 0.35)),
      box(W, -1.7, 1.2, 0.85, 0.95, b0, wy + 0.3 + up * 0.9),
    ];
    if (st >= 1) wreckSolids.push(box(W, -3.2, 1.3, 1.1, 0.85, st === 3 ? wy + 0.75 : b0, wy + 0.1 + up * 1.2));
    if (st >= 3) wreckSolids.push(box(W, -1.42, 2.0, 0.5, 1.75, b0, wy + 1.95));
  }

  /* ---------- Kristallhöhle ---------- */
  const C = { ...frameOf(site.cave.x, site.cave.z, site.cave.rot), y: h(site.cave.x, site.cave.z) };
  const look = rocks.look(), cave = buildGrotto(look, terrain.nz, mixSeed(terrain.seed, 1820), (lx, lz) => { const w = C.toW(lx, lz); return h(w.x, w.z) - C.y; });
  const glow = { glowCol: [0.22, 1, 0.92], glowK: { value: 0.42 }, glowRelief: 1 };
  const shellMat = own(rockMaterial(look.P, { moss: look.moss * 0.9, tex: 0.85, ...glow })), floorMat = own(rockMaterial(look.P, { moss: 0, tex: 0.9, ...glow }));
  shellMat.side = THREE.DoubleSide; shellMat.shadowSide = THREE.DoubleSide;
  {
    const a = new THREE.Mesh(cave.shell, shellMat), b = new THREE.Mesh(cave.floor, floorMat);
    a.castShadow = true; a.receiveShadow = b.receiveShadow = true;
    put(wrap(a, b), C.x, C.y, C.z, C.rot);
    for (const [x, z, hw, hd, lo, hi] of cave.walls) solids.push(box(C, x, z, hw, hd, C.y + lo, C.y + hi));
  }

  /* ---------- Felsen ringsum (aus dem Gestein des Planeten) ---------- */
  function boulders(list) {                          // [{ x, z, s, kind }]
    const by = new Map();
    for (const q of list) { if (!by.has(q.kind)) by.set(q.kind, []); by.get(q.kind).push(q); }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Pp = new THREE.Vector3(), E = new THREE.Euler();
    const cx = list[0].x, cz = list[0].z, cy = h(cx, cz), g = new THREE.Group();
    let k = 0;
    for (const [kind, qs] of by) rocks.preview(kind, 180 + k++).traverse((o) => {
      if (!o.isMesh) return;
      own(o.geometry);
      const im = own(new THREE.InstancedMesh(o.geometry, o.material, qs.length));
      qs.forEach((q, i) => { E.set(q.tx || 0, q.rot, q.tz || 0); Pp.set(q.x - cx, h(q.x, q.z) - cy - 0.28 * q.s, q.z - cz); im.setMatrixAt(i, M.compose(Pp, Q.setFromEuler(E), S.setScalar(q.s))); });
      im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); g.add(im);
    });
    put(g, cx, cy, cz);
  }
  {
    const list = [], add = (x, z, s, kind) => list.push({ x, z, s, kind, rot: R() * 6.28, tx: (R() - 0.5) * 0.4, tz: (R() - 0.5) * 0.4 });
    for (let i = 0; i < 13; i++) { const a = i / 13 * 6.28 + R() * 0.3, r = 9.3 + R() * 3; add(site.field.x + Math.sin(a) * r, site.field.z + Math.cos(a) * r, 0.7 + R() * 1.5, R() < 0.55 ? 'granit' : 'schicht'); }
    // Brocken am Eingang und am Fuss des Höhlen-Buckels
    for (const [lx, lz, s] of [[4.6, 8.9, 1.9], [-4.4, 9.3, 1.5], [6.1, 7.2, 1.3], [-6.4, 7.3, 1.9], [3.4, 10.7, 0.7], [-3.1, 11.0, 0.55], [8.9, 1.2, 1.6], [-9.3, 0.4, 1.4], [8.4, -5.5, 1.7], [-8.2, -6.2, 1.9], [1.5, -11.6, 1.6], [-3.4, -11.2, 1.2]]) {
      const w = C.toW(lx, lz); add(w.x, w.z, s * (0.9 + R() * 0.25), R() < 0.6 ? 'granit' : 'schicht');
      if (s > 1.2) solids.push(box(C, lx, lz, s * 0.72, s * 0.72, C.y - 1, h(w.x, w.z) + s * 0.6));
    }
    boulders(list);
  }

  /* ---------- Cyberkristalle ---------- */
  const mat = own(cyberMaterial()), geos = Array.from({ length: VARIANTS }, (_, i) => own(cyberGeo(mixSeed(terrain.seed, 1821, i))));
  const crystals = [];
  const addCrystal = (x, z, s, rot, y = null, dir = null) => crystals.push({ type: 'cyber', id: 7e15 + crystals.length, no: crystals.length, x, y: y ?? h(x, z), z, s, rot, dir, v: crystals.length % VARIANTS, rad: 0.55 * s, h: 1.25 * s, mine: !dir });
  addCrystal(site.field.x, site.field.z, 1.75, R() * 6.28);
  for (let i = 0; i < 12; i++) { const a = i * 2.4 + R() * 0.5, r = 2.3 + Math.sqrt(i / 12) * 6.2 + R() * 0.8; addCrystal(site.field.x + Math.sin(a) * r, site.field.z + Math.cos(a) * r, 0.7 + R() * 0.7, R() * 6.28); }
  for (const b of cave.beds) { const w = C.toW(b.x, b.z); addCrystal(w.x, w.z, b.s, b.rot); }
  for (const q of cave.high) { const w = C.toW(q.x, q.z); addCrystal(w.x, w.z, q.s, 0, C.y + q.y, [q.dir[0] * C.c + q.dir[2] * C.s, q.dir[1], -q.dir[0] * C.s + q.dir[2] * C.c]); }
  const taken = new Map(Object.entries(state.taken || {}).map(([k, t]) => [+k, t]));
  let hidden = -1, crystalMesh = null;
  const mx = new THREE.Matrix4(), mq = new THREE.Quaternion(), ms = new THREE.Vector3(), mp = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  function matrixOf(c, ox, oy, oz) {
    if (c.dir) mq.setFromUnitVectors(Y, mp.set(...c.dir).normalize()); else mq.setFromAxisAngle(Y, c.rot);
    return mx.compose(mp.set(c.x - ox, c.y - oy, c.z - oz), mq, ms.setScalar(c.s));
  }
  /* Lichtschein am Boden rund um die Kristalle im Feld: nur nachts sichtbar (statt vieler Punktlichter) */
  const shineMat = own(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  let shine = null;
  function drawShine(list) {
    if (shine) { shine.geometry.dispose(); scene.remove(shine); release(shine); objects.splice(objects.indexOf(shine), 1); shine = null; }
    if (!list.length) return;
    const pos = [], col = [], idx = [], ox = site.field.x, oz = site.field.z, oy = h(ox, oz), RAD = [0, 0.2, 0.45, 0.72, 1], N = 14;
    for (const c of list) {
      const b = pos.length / 3, r = 0.9 + 1.7 * c.s;
      for (const k of RAD) for (let i = 0; i < N; i++) {
        const a = i / N * 6.2832, x = c.x + Math.sin(a) * r * k, z = c.z + Math.cos(a) * r * k, q = (1 - k) * (1 - k);
        pos.push(x - ox, h(x, z) + 0.03 - oy, z - oz); col.push(0.05 * q, 0.62 * q, 0.55 * q);
      }
      for (let j = 0; j < RAD.length - 1; j++) for (let i = 0; i < N; i++) { const p = b + j * N + i, q = b + j * N + (i + 1) % N; idx.push(p, p + N, q, q, p + N, q + N); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    shine = put(new THREE.Mesh(g, shineMat), ox, oy, oz);
    shine.renderOrder = 2;
  }
  function drawCrystals() {
    drawShine(crystals.filter((c) => c.no < 13 && c.id !== hidden && !taken.has(c.no)));
    if (crystalMesh) { crystalMesh.children.forEach((m) => m.dispose()); scene.remove(crystalMesh); release(crystalMesh); objects.splice(objects.indexOf(crystalMesh), 1); }
    const g = new THREE.Group(), ox = site.field.x, oz = site.field.z, oy = h(ox, oz);
    for (let v = 0; v < VARIANTS; v++) {
      const list = crystals.filter((c) => c.v === v && c.id !== hidden && !taken.has(c.no));
      if (!list.length) continue;
      const m = new THREE.InstancedMesh(geos[v], mat, list.length);
      list.forEach((c, i) => m.setMatrixAt(i, matrixOf(c, ox, oy, oz)));
      m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); g.add(m);
    }
    crystalMesh = put(g, ox, oy, oz);
  }

  setStage(state.stage || 0, state.gone);
  drawCrystals();

  const talk = W.toW(-1.9, -1.7), talkP = { x: talk.x, y: h(talk.x, talk.z), z: talk.z };
  const caveIn = C.toW(0, 6), hole = W.toW(0.9, 1.0), tail = W.toW(0.4, 2.6);
  const all = () => [...solids, ...wreckSolids];
  let solidList = all();
  return {
    site, spots, traces: T,
    wreck: { x: W.x, y: wy, z: W.z, heading: W.rot },
    talk: talkP,                                                          // Stelle vor der Kanzel (Bordcomputer, Reparatur)
    field: { x: site.field.x, y: h(site.field.x, site.field.z), z: site.field.z },
    cave: { x: caveIn.x, y: h(caveIn.x, caveIn.z), z: caveIn.z, cx: C.x, cz: C.z },
    get stage() { return stage; },
    /* Feste Körper, wenn p nahe an einem der Plätze ist (sonst null) */
    solidsNear(p) { return Math.abs(p.y - wy) < 400 && site.spots.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < q.r + 14) ? solidList : null; },
    /* Wie weit steht p in der Höhle? 0 = draussen, 1 = drinnen */
    inside(p) {
      const dx = p.x - C.x, dz = p.z - C.z, lx = dx * C.c - dz * C.s, lz = dx * C.s + dz * C.c;
      return Math.abs(lx) < 6 && lz > -9 && p.y < C.y + 5.5 && p.y > C.y - 3 ? sm(8.6, 4.4, lz) : 0;
    },
    setStage(st, gone) { setStage(st, gone); solidList = all(); },
    setPod,
    /* Welt-Punkte für Staub und Funken beim Reparieren */
    workSpots: (st) => (st === 0 ? [[0.9, 1.3, 1.0], [-3, 0.6, 1.2], [0.5, 1.5, 2.6]] : st === 1 ? [[0, 1.4, -1.4], [0.8, 1.2, 0.6]] : [[-1.4, 0.8, 2.0], [1.4, 0.8, 2.6], [0, 0.4, 0]])
      .map(([x, y, z]) => { const w = W.toW(x, z); return { x: w.x, y: wy + y, z: w.z }; }),
    /* Freiflächen fürs Gras */
    holes() {
      const out = [], add = (F, lx, lz, hw, hd, rot = 0) => { const b = box(F, lx, lz, hw, hd, 0, 0, rot); out.push({ ...b, y: h(b.x, b.z) }); };
      add(W, 0, 0, 3.4, 5.2); add(W, 0, -5, 3.6, 2.6);
      for (let k = 0; k < 6; k++) { const a = site.furrow.from + (k + 0.5) * site.furrow.len / 6, p = site.point(a, 0); add(frameOf(p.x, p.z, site.a), 0, 0, 1.6 + Math.min(1, k / 2) * 1.7, site.furrow.len / 12 + 0.1); }
      T.forEach((t, i) => add(t, i === 2 ? -0.9 : 0, i === 2 ? -0.6 : 0, [1.4, 1.6, 2.6][i], [1.4, 1.4, 2.2][i]));
      add(C, 0, -1.5, 8.2, 8.6); add(C, 0, 9.0, 2.6, 2.4);
      for (const c of crystals) if (!c.dir && c.no < 13) add(frameOf(c.x, c.z, 0), 0, 0, 0.55 * c.s, 0.55 * c.s);
      return out;
    },

    /* ---------- Abbauen ---------- */
    findNear(p, radius) {
      const out = [];
      if (!shown || Math.hypot(p.x - W.x, p.z - W.z) > 220) return out;
      for (const c of crystals) if (c.mine && !taken.has(c.no) && Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) < radius + c.rad) out.push(c);
      return out;
    },
    centerOf(c, out) { out.x = c.x; out.y = c.y + 0.55 * c.s; out.z = c.z; return out; },
    hide(id) { if (hidden === id) return; hidden = id; drawCrystals(); },
    remove(id, now) { const c = crystals.find((q) => q.id === id); if (c) taken.set(c.no, Math.floor(now)); hidden = -1; drawCrystals(); },
    makeProxy(c) { const m = new THREE.Mesh(geos[c.v], mat); m.castShadow = true; matrixOf(c, 0, 0, 0).decompose(m.position, m.quaternion, m.scale); return m; },
    /* Abbaubare Kristalle im Feld ('field') oder in der Höhle ('cave') */
    leftIn: (where) => crystals.filter((c) => c.mine && !taken.has(c.no) && (c.no < 13) === (where === 'field')).length,
    /* Nachwachsen (now = Spielzeit) */
    regrow(now) { let ch = false; for (const [no, t] of taken) if (now - t > GROW || now < t) { taken.delete(no); ch = true; } if (ch) drawCrystals(); },

    /* ---------- Jedes Bild ---------- (night 0 … 1: Nachts öffnet sich das Auge, darum leuchten die Kristalle selbst schwächer) */
    update(dt, focus, fx, night = 0) {
      const d = Math.hypot(focus.x - W.x, focus.y - wy, focus.z - W.z), v = d < SHOW;
      if (v !== shown) { shown = v; for (const o of objects) o.visible = v; }
      if (!v) return;
      time += dt;
      for (const b of blink) b.o.visible = time % b.every < b.on;
      if (lampObj) lampObj.visible = stage >= 2 || time % 1.1 < 0.5;
      const pulse = 1 + 0.16 * Math.sin(time * 1.7) + 0.06 * Math.sin(time * 4.1);
      mat.userData.pulse.value = pulse * (1 - 0.62 * night);
      shineMat.opacity = 0.2 * night * pulse; if (shine) shine.visible = night > 0.03;
      if (stage < 2 && fx) {
        // Rauch: am Anfang eine hohe Säule, nach dem Flicken nur noch ein dünner Faden
        smokeT -= dt;
        if (smokeT <= 0) { smokeT = stage ? 0.5 : 0.16; fx.column({ x: tail.x, y: wy + 1.2, z: tail.z }, stage ? 0.35 : 1); }
        sparkT -= dt;
        if (sparkT <= 0 && d < 60) { sparkT = 0.8 + Math.random() * 3; fx.sparks({ x: hole.x, y: wy + 1.15, z: hole.z }, UP, 6 + Math.random() * 14); }
      }
    },
    /* Zustand aus einem Spielstand übernehmen (gleiche Welt erneut geöffnet) */
    sync(s) {
      this.setStage(s.stage || 0, s.gone); setPod(!!s.pod);
      taken.clear(); for (const [k, t] of Object.entries(s.taken || {})) taken.set(+k, t);
      drawCrystals();
    },
    serialize: () => Object.fromEntries(taken),
    dispose() {
      for (const o of [...objects]) { scene.remove(o); release(o); o.traverse((m) => { if (m.isInstancedMesh) m.dispose(); m.geometry?.dispose(); }); }
      owned.forEach((o) => o.dispose()); objects.length = 0; solids.length = 0;
    },
    debug: { crystals, C, W },
  };
}
