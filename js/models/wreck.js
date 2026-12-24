/* Das abgestürzte Schiff (Prompt 18): Wrack der „Libelle“ in vier Reparatur-Stufen, abgerissene Teile für die Spuren
   (Flügelspitze, Flosse, Gondel), Frachtkapsel, Flugschreiber und Trümmer.
   Gebaut aus den benannten Teilen des echten Schiffsmodells (js/models/ship.js), damit das Wrack am Ende genau das
   Schiff ist, mit dem man losfliegt: Bleche werden fein unterteilt, an ausgefransten Kanten abgerissen (tear), verbeult
   (dent) und mit Russ, Schlamm und Schlieren überzogen (burn). Durch das Loch im Rumpf sieht man Spanten, Kabel und
   den leeren Reaktorkern.
   Stufen: 0 Wrack, 1 Rumpf geflickt, 2 Elektrik läuft (Lichter an), 3 Antrieb ersetzt (steht auf dem Fahrwerk).
   Koordinaten wie beim Schiff: Nase nach -Z, Rumpfmitte im Ursprung. */
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../core/rng.js';
import { buildShipModel } from './ship.js';
import { lathe, extrude, softCylinder, tube, ring, roundedBox, capsule } from '../render/shapes.js';
import { MAT, surface } from '../render/materials.js';

const HULL = 0xdfe3e8, ACCENT = 0xff7a2f;
const HOLE = new THREE.Vector3(0.75, 0.42, 1.0);           // Mitte des Lochs im Rumpf

/* ---------- Zufalls-Rauschen fürs Zerreissen (fest, damit abgerissene Teile zum Wrack passen) ---------- */
const hash = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (t) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w);
}
const rag = (x, y, z) => (noise(x * 2.1, y * 2.1, z * 2.1) - 0.5) * 0.9 + (noise(x * 6.5, y * 6.5, z * 6.5) - 0.5) * 0.45;

/* ---------- Bleche bearbeiten ---------- */
/* Dreiecke halbieren, bis keine Kante länger als max ist (Lage und Normale werden interpoliert) */
function tessellate(geo, max) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, out = [], nor = [];
  const m2 = max * max, stack = [];
  const v = (i) => [P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)];
  const mid = (a, b) => a.map((q, i) => (q + b[i]) / 2);
  const len = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  for (let i = 0; i < P.count; i += 3) {
    stack.push([v(i), v(i + 1), v(i + 2)]);
    while (stack.length) {
      const [a, b, c] = stack.pop(), ab = len(a, b), bc = len(b, c), ca = len(c, a), top = Math.max(ab, bc, ca);
      if (top <= m2) { for (const q of [a, b, c]) { out.push(q[0], q[1], q[2]); const l = Math.hypot(q[3], q[4], q[5]) || 1; nor.push(q[3] / l, q[4] / l, q[5] / l); } continue; }
      if (top === ab) { const m = mid(a, b); stack.push([a, m, c], [m, b, c]); } else if (top === bc) { const m = mid(b, c); stack.push([a, b, m], [a, m, c]); } else { const m = mid(c, a); stack.push([a, b, m], [m, b, c]); }
    }
  }
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  r.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return r;
}
/* Nur Dreiecke behalten, deren Mitte keep(x, y, z) erfüllt */
function tear(geo, keep) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal, p = [], n = [];
  for (let i = 0; i < P.count; i += 3) {
    const x = (P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3, y = (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3, z = (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3;
    if (!keep(x, y, z)) continue;
    for (let k = i; k < i + 3; k++) { p.push(P.getX(k), P.getY(k), P.getZ(k)); n.push(N.getX(k), N.getY(k), N.getZ(k)); }
  }
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  r.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  return r;
}
/* Beulen: list = [[x, y, z, Radius, Tiefe]] nach innen, dazu leichtes Knittern */
function dent(geo, list, crumple = 0.012) {
  let g = geo.clone(); g.deleteAttribute('normal'); if (g.attributes.uv) g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4); g.computeVertexNormals();
  const P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    let d = (noise(x * 3.3 + 7, y * 3.3, z * 3.3) - 0.5) * 2 * crumple;
    for (const [a, b, c, r, t] of list) { const q = ((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2) / (r * r); if (q < 4) d += t * Math.exp(-q * 1.6) * (0.8 + noise(x * 5, y * 5, z * 5) * 0.4); }
    P.setXYZ(i, x - N.getX(i) * d, y - N.getY(i) * d, z - N.getZ(i) * d);
  }
  g.computeVertexNormals();
  return g;
}

/* ---------- Material: Russ, Schlieren, Schlamm ---------- */
const burnt = new Map();
/* mat = Material aus dem Baukasten, k = Russ 0..1, mud = Schlamm 0..1 */
export function burn(mat, k, mud = 0.8) {
  const key = `${mat.uuid} ${k} ${mud}`;
  if (burnt.has(key)) return burnt.get(key);
  const m = new mat.constructor().copy(mat);
  if ('clearcoat' in m) m.clearcoat = mat.clearcoat * (1 - k);
  surface(m, { wear: 0.8, edgeColor: 0xa9adb2, edgeMetal: 0.9, variation: 0.08, grime: 0.1 });
  const prev = m.onBeforeCompile, U = { uBurn: { value: k }, uMud: { value: mud }, uHole: { value: HOLE.clone() } };
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader
      .replace('uniform float uSdScale', 'uniform float uBurn, uMud; uniform vec3 uHole;\n  uniform float uSdScale')
      .replace('metalnessFactor = mix(metalnessFactor, uSdEdgeMetal, edge);', `metalnessFactor = mix(metalnessFactor, uSdEdgeMetal, edge);
          float b1 = sdNoise(vSdP * 0.75 + 3.1), b2 = sdNoise(vSdP * 2.4 + 1.7), b3 = sdNoise(vSdP * 9.0);
          float bn = b1 * 0.5 + b2 * 0.32 + b3 * 0.18;
          vec3 bd = (vSdP - uHole) * vec3(1.0, 1.0, 0.8);
          float soot = smoothstep(0.78 - uBurn * 0.38, 1.0 - uBurn * 0.3, bn + exp(-dot(bd, bd) * 0.55) * 0.55 + smoothstep(1.2, 3.8, vSdP.z) * 0.2) * min(1.0, uBurn * 1.6);
          float streak = smoothstep(0.5, 0.85, sdNoise(vec3(vSdP.xy * 7.0, vSdP.z * 0.45))) * uBurn * 0.45;
          diffuseColor.rgb *= 1.0 - streak;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.014, 0.012, 0.011), soot * 0.93);
          float mud = smoothstep(-0.05, -0.75, vSdP.y + (bn - 0.5) * 1.1) * uMud;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.07, 0.042) * (0.7 + 0.6 * b3), mud * 0.88);
          roughnessFactor = mix(roughnessFactor, 0.96, max(soot * 0.9, mud));
          metalnessFactor *= 1.0 - max(soot * 0.8, mud);`);
  };
  burnt.set(key, m);
  return m;
}

/* ---------- Teile des Schiffs ---------- */
/* Alle Formen des Schiffs nach Namen, in Schiffs-Koordinaten: { name: [{ geo, mat }] } */
function shipParts() {
  const m = buildShipModel(), out = {};
  m.g.updateMatrixWorld(true);
  m.g.traverse((o) => {
    if (!o.isMesh || !o.name) return;
    const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
    (out[o.name] ||= []).push({ geo, mat: o.material, x: o.position.x, z: o.position.z });
  });
  m.g.traverse((o) => o.geometry?.dispose());
  return out;
}

/* Rumpf: gleiches Profil wie das Schiff, aber fein unterteilt (für Risse und Beulen) */
const PROFILE = [[0.02, -4.1], [0.42, -4.02], [0.68, -3.75], [0.92, -3.05], [1.08, -1.6], [1.13, 0], [1.06, 1.4], [0.88, 2.6], [0.6, 3.5], [0.3, 4.08], [0.02, 4.32]];
const curve = new THREE.CatmullRomCurve3(PROFILE.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal');
function hullGeo() {
  const pts = curve.getPoints(110).map((p) => [Math.max(0, p.x), p.y]);
  return lathe(pts, 88).rotateX(-Math.PI / 2).scale(1, 0.8, 1);
}
/* Radius des Rumpfs an der Längsposition z */
function hullR(z) {
  for (let i = 1; i < PROFILE.length; i++) if (-z <= PROFILE[i][1]) { const [r0, y0] = PROFILE[i - 1], [r1, y1] = PROFILE[i]; return r0 + (r1 - r0) * (-z - y0) / (y1 - y0); }
  return 0.1;
}
/* Punkt auf dem Rumpf: Winkel a (0 = rechts, π/2 = oben), off = Abstand zur Haut */
const onHull = (z, a, off = 0) => { const r = hullR(z) + off; return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.8, z); };

const holed = (x, y, z) => ((x - HOLE.x) / 0.78) ** 2 + ((y - HOLE.y) / 0.62) ** 2 + ((z - HOLE.z) / 1.25) ** 2 + rag(x, y, z) * 1.1;
const inHole = (x, y, z) => x > 0 && holed(x, y, z) < 1;
const TORN = -2.45;                                          // hier ist der linke Flügel abgerissen
const wingKept = (x, y, z) => x > TORN + rag(0, 0, z * 1.4) * 0.9 + (z - 1) * 0.16;

/* Aufgeschraubtes Flickblech auf dem Rumpf: folgt der Rundung, mit Nieten am Rand */
function patch(add, z0, z1, a0, a1, mat, off = 0.018) {
  const nz = 10, na = 10, pos = [], idx = [], g = new THREE.BufferGeometry();
  for (let i = 0; i <= nz; i++) for (let j = 0; j <= na; j++) {
    const edge = i === 0 || j === 0 || i === nz || j === na;
    const p = onHull(z0 + (z1 - z0) * i / nz, a0 + (a1 - a0) * j / na, edge ? -0.01 : off); pos.push(p.x, p.y, p.z);
  }
  for (let i = 0; i < nz; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + na + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  add(g, mat);
  const rv = MAT.dark(0x4a5058);
  for (let i = 0; i <= 5; i++) for (const s of [0.09, 0.91]) {
    for (const [z, a] of [[z0 + (z1 - z0) * (0.08 + i / 5 * 0.84), a0 + (a1 - a0) * s], [z0 + (z1 - z0) * s, a0 + (a1 - a0) * (0.08 + i / 5 * 0.84)]]) {
      const p = onHull(z, a, off); add(new THREE.SphereGeometry(0.014, 6, 5).translate(p.x, p.y, p.z), rv);
    }
  }
}

/* Das Wrack in der Stufe stage (0..3): { group, lamp } – lamp = blinkendes Notlicht an der Kanzel (nicht gebacken) */
export function buildWreck(stage) {
  const g = new THREE.Group(), parts = shipParts(), soot = [0.85, 0.6, 0.5, 0.34][stage], mud = [0.9, 0.8, 0.7, 0.35][stage];
  const add = (geo, mat, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; g.add(m); return m; };
  const dirty = (mat) => (mat.emissiveIntensity > 0 && mat.emissive?.getHex() ? (stage >= 2 ? mat : MAT.dark(0x1a1d20)) : mat.transparent ? mat : burn(mat, soot, mud));
  const hull = burn(MAT.paint(HULL), soot, mud), raw = MAT.metal(0x9aa0a8), inside = MAT.dark(0x14171b);
  const back = burn(MAT.dark(0x23282e), 0.7, 0); back.side = THREE.DoubleSide;

  // Rumpf mit Beulen, vorn eingedrückter Nase und Loch
  let body = dent(hullGeo(), [[0, -0.45, -4.0, 0.75, 0.42], [-0.9, 0.2, -1.6, 0.7, 0.16], [0.95, -0.1, -2.6, 0.5, 0.13], [-0.8, 0.5, 2.4, 0.6, 0.18], [0.1, 0.85, 2.9, 0.5, 0.12]]);
  if (stage === 0) {
    const torn = tear(body, (x, y, z) => !inHole(x, y, z));
    add(torn.clone().scale(0.985, 0.985, 0.995), back);
    body = torn;
    innards(add);
    // aufgebogene Blechzacken am Rand des Lochs
    const r = rng(1822);
    for (let i = 0; i < 13; i++) {
      const t = i / 13 * Math.PI * 2, z = HOLE.z + Math.cos(t) * 1.22, a = 0.66 + Math.sin(t) * 0.62, p = onHull(z, a, 0.02);
      const s = shard(r, 0.12 + r() * 0.16), n = new THREE.Vector3(Math.cos(a), Math.sin(a) * 1.2, 0).normalize();
      s.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n.add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.5)).normalize()));
      add(s.translate(p.x, p.y, p.z), hull);
    }
  } else {
    const plate = burn(MAT.metal(0xa4abb3), stage === 3 ? 0.05 : 0.15, 0.2), primer = burn(MAT.paint(0x8a4a34, { rough: 0.7 }), 0.1, 0.2);
    patch(add, -0.25, 0.62, 0.05, 0.75, plate); patch(add, 0.56, 1.45, -0.02, 0.62, primer, 0.026); patch(add, 1.38, 2.2, 0.1, 0.72, plate, 0.02);
    patch(add, 0.3, 1.1, 0.6, 1.18, plate, 0.034); patch(add, 1.04, 1.86, 0.56, 1.2, plate, 0.03); patch(add, -2.95, -2.3, -0.4, 0.2, primer);
  }
  add(body, hull);
  for (const n of ['band', 'antenne']) for (const p of parts[n]) add(p.geo, dirty(p.mat));

  // Kanzel: Glas gesprungen (Stufe 0 mit Loch), sonst ganz
  parts.kanzel.forEach((p) => {
    if (!p.mat.transparent) { add(p.geo, dirty(p.mat)); return; }
    if (stage === 0) add(tear(tessellate(p.geo, 0.12), (x, y, z) => ((x + 0.35) / 0.4) ** 2 + ((z + 2.3) / 0.55) ** 2 + rag(x * 1.5, y, z * 1.5) * 1.5 > 1), MAT.glass(0x5c6a70, 0.62), false);
    else add(p.geo, MAT.glass(stage >= 2 ? 0x8fd0ff : 0x6d8894, 0.5), false);
  });

  // Flügel: links abgerissen, ab Stufe 1 aus blankem Metall ergänzt
  for (const p of parts['fluegel-rechts']) add(p.geo, dirty(p.mat));
  const wing = tessellate(parts['fluegel-links'][0].geo, 0.16), inner = tear(wing, wingKept);
  add(inner, burn(MAT.paint(HULL), soot, mud));
  if (stage === 0) { add(inner.clone().translate(0, 0.004, 0).scale(1, 0.96, 1), back); ribs(add); }
  else { add(tear(wing, (x, y, z) => !wingKept(x, y, z)), raw); add(parts['fluegel-links'][1].geo, raw); }
  for (const p of parts['licht-rechts']) add(p.geo, dirty(p.mat), false);
  if (stage >= 1) for (const p of parts['licht-links']) add(p.geo, dirty(p.mat), false);

  // Flossen: links nur ein Stumpf
  for (const p of parts['flosse-rechts']) add(p.geo, dirty(p.mat));
  if (stage === 0) add(tear(tessellate(parts['flosse-links'][0].geo, 0.12), (x, y, z) => y < 0.72 + rag(x, y, z) * 0.35), hull);
  else { add(parts['flosse-links'][0].geo, raw); add(parts['flosse-links'][1].geo, dirty(parts['flosse-links'][1].mat), false); }

  // Gondeln: die linke fehlt bis Stufe 3, nur der Träger steht noch
  const lit = stage >= 3;
  const glowOff = (p) => (p.mat.emissive?.getHex() ? (lit ? MAT.glow(0x8a4818, 0.7) : MAT.dark(0x1a1512)) : dirty(p.mat));
  for (const p of parts['gondel-rechts']) add(p.geo, glowOff(p));
  for (const p of parts['gondel-links']) {
    const strut = Math.abs(p.x + 0.95) < 0.01;
    if (lit) add(p.geo, strut ? hull : p.mat.emissive?.getHex() ? MAT.glow(0x8a4818, 0.7) : p.mat.color?.getHex() === ACCENT ? MAT.paint(ACCENT, { rough: 0.35 }) : raw);
    else if (strut) add(tear(tessellate(p.geo, 0.12), (x, y, z) => x > -1.12 + rag(x, y * 2, z) * 0.4), hull);
  }
  if (!lit) for (const [y, z, k] of [[-0.12, 1.3, 1], [-0.05, 1.75, -1], [-0.2, 2.2, 1]]) {
    add(tube([[-1.02, y, z], [-1.25, y - 0.05, z + 0.05 * k], [-1.38, y - 0.3, z + 0.12 * k], [-1.36, y - 0.55, z + 0.2 * k]], 0.022, 6), k > 0 ? MAT.rubber() : MAT.paint(0xc23a2a));
  }
  if (lit) for (const p of parts.fahrwerk) add(p.geo, burn(p.mat, 0.2, 0.5));
  if (stage < 1) add(roundedBox(0.5, 0.05, 0.3, 0.02).translate(0, 0.62, -0.2), inside);

  // Notlicht an der Kanzel
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), MAT.glow(stage >= 2 ? 0x6be3a0 : 0xffa030, 5));
  lamp.position.set(0, 0.98, -0.15);
  add(softCylinder(0.09, 0.08, 0.02, 18).translate(0, 0.92, -0.15), inside);
  return { group: g, lamp };
}

/* Spanten, Kabel und der leere Reaktorkern hinter dem Loch */
function innards(add) {
  const rib = burn(MAT.metal(0x7a828a), 0.45, 0), dark = MAT.dark(0x101316), cable = [MAT.rubber(), MAT.paint(0xc23a2a), MAT.paint(0xd8a020), MAT.paint(0x2a5ab8)];
  for (let i = 0; i < 6; i++) {
    const z = 0.0 + i * 0.42, R = hullR(z) * 0.93;
    add(new THREE.TorusGeometry(R, 0.03, 6, 48).scale(1, 0.8, 1.3).translate(0, 0, z), rib);
  }
  for (const a of [-0.1, 0.3, 0.72, 1.15, 1.6]) add(tube([0, 0.9, 1.8, 2.4].map((z) => onHull(z, a, -0.1)), 0.018, 6), rib);
  add(capsule(0.42, 2.6).rotateX(Math.PI / 2).translate(-0.1, -0.1, 1.0), dark);                 // Tank
  // Reaktorkern: zwei Ringe mit leerer Fassung, dahinter schwaches Glimmen
  const c = (geo, m) => add(geo.rotateZ(-0.7).translate(0.42, 0.3, 1.0), m);
  c(softCylinder(0.3, 0.16, 0.04, 28).translate(0, 0.02, 0), MAT.metal(0x8b929a));
  c(ring(0.24, 0.04).translate(0, 0.12, 0), MAT.paint(ACCENT, { rough: 0.35 }));
  c(new THREE.CylinderGeometry(0.19, 0.12, 0.1, 24, 1, true).translate(0, 0.1, 0), dark);
  c(new THREE.CircleGeometry(0.12, 20).rotateX(-Math.PI / 2).translate(0, 0.115, 0), MAT.glow(0x1fd8cc, 0.8));
  const r = rng(1821);
  for (let i = 0; i < 11; i++) {
    const z = 0.1 + r() * 1.9, a = 0.1 + r() * 0.5, p = onHull(z, a + 0.7, -0.12), q = onHull(z + (r() - 0.5) * 0.5, a - 0.25, 0.05 + r() * 0.12);
    add(tube([[p.x, p.y, p.z], [(p.x + q.x) / 2 - 0.1, (p.y + q.y) / 2 - 0.12, (p.z + q.z) / 2], [q.x, q.y, q.z], [q.x + 0.05, q.y - 0.22 - r() * 0.2, q.z + (r() - 0.5) * 0.2]], 0.012 + r() * 0.012, 6), cable[i % 4]);
  }
}
/* Holme und Kabel an der Bruchkante des linken Flügels */
function ribs(add) {
  const rib = burn(MAT.metal(0x7a828a), 0.4, 0);
  for (const z of [0.55, 1.05, 1.6]) add(tube([[-1.4, -0.24, z], [-2.5, -0.17, z + 0.05], [-2.78 - (z % 0.3), -0.1, z + 0.12]], 0.035, 6), rib);
  add(tube([[-2.3, -0.18, 0.8], [-2.75, -0.2, 0.85], [-2.9, -0.45, 0.95], [-2.88, -0.7, 0.92]], 0.018, 6), MAT.paint(0xc23a2a));
  add(tube([[-2.3, -0.18, 1.3], [-2.7, -0.15, 1.25], [-2.82, -0.4, 1.3], [-2.95, -0.62, 1.38]], 0.018, 6), MAT.rubber());
}

/* ---------- Abgerissene Teile und Trümmer ---------- */
/* Unregelmässiges, leicht verbogenes Blech (liegt in der XY-Ebene) */
export function shard(r, size) {
  const n = 5 + Math.floor(r() * 3), pts = [];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + r() * 0.5, d = size * (0.55 + r() * 0.65); pts.push([Math.cos(a) * d * 1.3, Math.sin(a) * d]); }
  const g = tessellate(extrude(pts, 0.03, 0.008), Math.max(0.06, size * 0.35)), P = g.attributes.position, k = (r() - 0.5) * 0.9 / size, k2 = (r() - 0.5) * 0.5 / size;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, P.getZ(i) + k * x * x + k2 * x * y); }
  g.computeVertexNormals();
  return g;
}
const bundle = () => { const g = new THREE.Group(); return { g, add: (geo, mat, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; g.add(m); return m; } }; };

/* Linke Flügelspitze: Bruchkante im Ursprung, Spitze nach +Y (steckt so im Boden, wenn man sie umdreht) */
export function buildWingPiece() {
  const { g, add } = bundle(), parts = shipParts(), wing = tessellate(parts['fluegel-links'][0].geo, 0.16);
  const outer = tear(wing, (x, y, z) => !wingKept(x, y, z)), up = (geo) => geo.translate(2.5, 0.1, -1.35).rotateZ(-Math.PI / 2);
  const back = burn(MAT.dark(0x23282e), 0.7, 0); back.side = THREE.DoubleSide;
  add(up(outer), burn(MAT.paint(HULL), 0.7, 0));
  add(up(outer.clone()).scale(0.96, 0.995, 0.99), back);
  add(up(parts['fluegel-links'][1].geo), burn(MAT.paint(ACCENT, { rough: 0.35 }), 0.45, 0));
  add(up(parts['licht-links'][0].geo), MAT.dark(0x2a1512));
  return g;
}
/* Linke Seitenflosse, liegend */
export function buildFinPiece() {
  const { g, add } = bundle(), parts = shipParts();
  const f = tear(tessellate(parts['flosse-links'][0].geo, 0.12), (x, y, z) => y > 0.72 + rag(x, y, z) * 0.35);
  add(f.translate(1.0, -1.4, -3.2).rotateZ(Math.PI / 2 - 0.35), burn(MAT.paint(HULL), 0.75, 0));
  return g;
}
/* Linke Triebwerksgondel, liegend, ausgebrannt */
export function buildNacellePiece() {
  const { g, add } = bundle(), parts = shipParts();
  for (const p of parts['gondel-links']) {
    if (Math.abs(p.x + 0.95) < 0.01) continue;                     // Träger blieb am Wrack
    const geo = p.geo.translate(1.42, 0.12, -2.0), glow = p.mat.emissive?.getHex();
    const isBody = p.mat.color?.getHex() === HULL;
    add(isBody ? dent(tessellate(geo, 0.14), [[0.35, 0.3, 0.2, 0.5, 0.18], [-0.3, 0.35, -0.9, 0.4, 0.14]], 0.02) : geo, glow ? MAT.dark(0x120f0d) : burn(p.mat, 0.95, 0.4));
  }
  // abgerissene Leitungen am Trägeransatz: hängen lose bis auf den Boden
  const r = rng(1823);
  for (let i = 0; i < 4; i++) { const z = -0.1 + i * 0.16, x = 0.72 + r() * 0.3; add(tube([[0.3, 0.12, z], [0.52, 0.2 - r() * 0.08, z + 0.03], [x, -0.12, z + (r() - 0.5) * 0.3], [x + 0.12, -0.42, z + (r() - 0.5) * 0.5]], 0.014 + r() * 0.008, 6), i % 2 ? MAT.rubber() : MAT.paint(0x8a4a22)); }
  return g;
}
/* Frachtkapsel: Kiste mit Stossecken, offener Deckel, leer oder mit Inhalt */
export function buildPod(full) {
  const { g, add } = bundle(), box = burn(MAT.paint(0x46606a), 0.35, 0.5), trim = burn(MAT.dark(0x2c333b), 0.3, 0.5), acc = burn(MAT.paint(ACCENT, { rough: 0.35 }), 0.3, 0.3);
  const W = 1.5, H = 0.72, D = 0.86;
  for (const [w, h, d, x, y, z] of [[W, 0.08, D, 0, 0.06, 0], [W, H, 0.07, 0, H / 2, -D / 2 + 0.03], [W, H, 0.07, 0, H / 2, D / 2 - 0.03], [0.07, H, D, -W / 2 + 0.03, H / 2, 0], [0.07, H, D, W / 2 - 0.03, H / 2, 0]]) add(roundedBox(w, h, d, 0.025).translate(x, y, z), box);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0.07, H - 0.05]) add(roundedBox(0.17, 0.17, 0.17, 0.04).translate(sx * (W / 2 - 0.05), y, sz * (D / 2 - 0.05)), trim);
  for (const x of [-0.32, 0.32]) add(roundedBox(0.07, H - 0.12, 0.03, 0.012).translate(x, H / 2, D / 2 + 0.005), trim);
  add(roundedBox(0.36, 0.13, 0.03, 0.02).translate(0, H * 0.62, D / 2 + 0.008), acc);
  add(roundedBox(W - 0.14, 0.05, D - 0.14, 0.02).translate(0, 0.14, 0), MAT.rubber());
  // Deckel nach hinten aufgeklappt
  const lid = roundedBox(W, 0.09, D, 0.03).translate(0, 0.02, D / 2).rotateX(-1.95).translate(0, H, -D / 2);
  add(lid, box); add(roundedBox(W - 0.3, 0.03, 0.06, 0.01).translate(0, 0.075, D / 2).rotateX(-1.95).translate(0, H, -D / 2), acc);
  if (full) {
    const r = rng(1824), m = [MAT.metal(0xa4abb3), MAT.paint(0x2f8f5f), MAT.dark(0x3a434d)];
    for (let i = 0; i < 12; i++) add((i % 3 === 1 ? roundedBox(0.2, 0.05, 0.16, 0.015) : i % 3 ? roundedBox(0.16, 0.12, 0.14, 0.02) : softCylinder(0.09, 0.07, 0.02, 14)).rotateY(r() * 3).rotateX((r() - 0.5) * 0.7).translate((r() - 0.5) * 1.05, 0.24 + r() * 0.16, (r() - 0.5) * 0.5), m[i % 3]);
  }
  return g;
}
/* Flugschreiber: orange, stossfest, mit Antenne; lamp blinkt (nicht gebacken) */
export function buildRecorder() {
  const { g, add } = bundle(), or = burn(MAT.paint(0xff6a1a, { rough: 0.45 }), 0.35, 0.4), dark = MAT.dark(0x23282e), white = burn(MAT.paint(0xeceff2), 0.3, 0.2);
  add(roundedBox(0.62, 0.34, 0.42, 0.07).translate(0, 0.19, 0), or);
  add(capsule(0.17, 0.66).rotateZ(Math.PI / 2).translate(0, 0.42, 0), or);
  for (const x of [-0.24, 0.24]) add(roundedBox(0.06, 0.44, 0.47, 0.02).translate(x, 0.23, 0), dark);
  add(roundedBox(0.3, 0.07, 0.015, 0.005).translate(0, 0.2, 0.213), white);
  add(tube([[-0.36, 0.5, 0], [-0.2, 0.66, 0], [0.2, 0.66, 0], [0.36, 0.5, 0]], 0.02, 8), dark);
  add(tube([[0.18, 0.55, -0.08], [0.2, 0.95, -0.12], [0.24, 1.25, -0.2]], 0.009, 6), dark);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), MAT.glow(0xff3a2a, 6)); lamp.position.set(-0.05, 0.62, 0.02);
  return { group: g, lamp };
}
