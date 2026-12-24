/* Formen-Bibliothek: Grundformen mit abgerundeten Kanten für alle Modelle (Schiffe, Gebäude, Geräte).
   Keine harte Kante ohne Fase – das macht Modelle hochwertig statt kantig. Alle Formen geben eine
   BufferGeometry zurück; Masse in Metern, Mittelpunkt im Ursprung (wenn nicht anders gesagt). */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../core/rng.js';

const V2 = (x, y) => new THREE.Vector2(x, y);

/* Kopie einer Form (ohne den Umweg über deren Konstruktor, den .clone() nimmt) */
const copyOf = (g) => new THREE.BufferGeometry().copy(g);
/* Gleiche Grundform mehrmals gebraucht: einmal rechnen, dann kopieren (Maschinen haben viele gleiche Teile) */
const known = new Map();
function once(key, make) {
  let g = known.get(key);
  if (!g) { if (known.size > 800) known.clear(); known.set(key, g = make()); }
  return copyOf(g);
}

/* Abgerundete Box (Kantenradius r) */
export function roundedBox(w, h, d, r = 0.06, seg = 3) {
  return once(`box ${w} ${h} ${d} ${r} ${seg}`, () => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)));
}

/* Kapsel entlang Y (Gesamtlänge len inkl. Kappen) */
export function capsule(r, len, seg = 20) {
  return new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 8, seg);
}

/* Drehkörper aus einem Profil [[radius, y], …] von unten nach oben. Für Rümpfe, Düsen, Säulen, Lampen. */
export function lathe(profile, seg = 32) {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => V2(Math.max(r, 0), y)), seg);
  return smooth(g);
}

/* Profil-Hilfe: Viertelkreis von (r0,y0) nach außen/oben – für weiche Kanten an Drehkörpern */
function arc(out, cx, cy, rad, a0, a1, n = 5) {
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]); }
}

/* Zylinder mit gerundeter Ober- und Unterkante (Fase b) */
export function softCylinder(r, h, b = Math.min(r, h) * 0.15, seg = 32) {
  return once(`zyl ${r} ${h} ${b} ${seg}`, () => {
    const p = [[0, -h / 2]];
    arc(p, r - b, -h / 2 + b, b, -Math.PI / 2, 0);
    arc(p, r - b, h / 2 - b, b, 0, Math.PI / 2);
    p.push([0, h / 2]);
    return lathe(p, seg);
  });
}

/* Kuppel (Halbkugel-artig) mit Höhe hgt auf Radius r, unten offen mit kleiner Lippe */
export function dome(r, hgt = r, seg = 32, lip = 0.04) {
  const p = [[r + lip, 0], [r + lip, lip * 0.6], [r, lip]];
  for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI / 2; p.push([Math.cos(a) * r, lip + Math.sin(a) * hgt]); }
  return lathe(p, seg);
}

/* Flache Umrissform (2D-Punkte in x/y) mit Tiefe und weicher Fase extrudieren – für Flügel, Flossen, Rahmen */
export function extrude(points, depth, bevel = 0.04, holes = []) {
  const shape = new THREE.Shape(points.map(([x, y]) => V2(x, y)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([x, y]) => V2(x, y))));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, depth - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.9,
    bevelSegments: 4, curveSegments: 16,
  });
  g.translate(0, 0, -(depth - 2 * bevel) / 2);
  return smooth(g);
}

/* Rechteck mit runden Ecken als Punktliste (für extrude) */
export function roundRect(w, h, r, n = 6) {
  const p = [], c = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, Math.PI / 2], [-w / 2 + r, -h / 2 + r, Math.PI], [w / 2 - r, -h / 2 + r, Math.PI * 1.5]];
  for (const [cx, cy, a0] of c) for (let i = 0; i <= n; i++) { const a = a0 + i / n * Math.PI / 2; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return p;
}

/* Bogen (Torbogen, Fensterbogen): Spannweite, Höhe der Öffnung, Wandstärke, Tiefe */
export function arch(span, rise, thick, depth, bevel = 0.03) {
  const o = [], i = [], n = 18, R = span / 2;
  o.push([-R - thick, 0]);
  for (let k = 0; k <= n; k++) { const a = Math.PI - k / n * Math.PI; o.push([Math.cos(a) * (R + thick), rise - R + Math.sin(a) * (R + thick)]); }
  o.push([R + thick, 0], [R, 0]);
  for (let k = 0; k <= n; k++) { const a = k / n * Math.PI; i.push([Math.cos(a) * R, rise - R + Math.sin(a) * R]); }
  i.push([-R, 0]);
  return extrude([...o, ...i], depth, bevel);
}

/* Röhre entlang Punkten (Leitungen, Griffe, Geländer), Enden mit Kappen */
export function tube(points, radius, radial = 12, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))), closed);
  const t = new THREE.TubeGeometry(curve, Math.max(8, points.length * 8), radius, radial, closed);
  if (closed) return t;
  const caps = [0, 1].map((u) => {
    const s = new THREE.SphereGeometry(radius, radial, 6);
    s.translate(...curve.getPoint(u).toArray());
    return s.toNonIndexed();
  });
  return mergeGeometries([t.toNonIndexed(), ...caps].map((g) => { g.deleteAttribute('uv'); return g; }));
}

/* Ring (Torus) liegend in XZ – für Zierringe, Düsenränder */
export function ring(r, tube = 0.05, seg = 40) {
  return new THREE.TorusGeometry(r, tube, 10, seg).rotateX(Math.PI / 2);
}

/* Organischer Felsbrocken: verbeulte Kugel, unten abgeflacht */
export function organicRock(seed, size = 1, bumpy = 0.25) {
  const r = rng(seed), g = new THREE.IcosahedronGeometry(size, 4), p = g.attributes.position, v = new THREE.Vector3();
  const o = [r() * 10, r() * 10, r() * 10];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).divideScalar(size);
    const n = Math.sin(v.x * 2.3 + o[0]) * Math.sin(v.y * 2.1 + o[1]) * Math.sin(v.z * 2.7 + o[2]) * bumpy
      + Math.sin(v.x * 6.1 + o[1]) * Math.sin(v.z * 5.3 + o[2]) * bumpy * 0.3;
    v.multiplyScalar(size * (1 + n));
    if (v.y < -size * 0.35) v.y = -size * 0.35 + (v.y + size * 0.35) * 0.2;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/* Normalen glätten: gleiche Punkte zusammenlegen (auch an Nähten), dann weiche Normalen berechnen.
   UVs gehen dabei verloren und werden als Würfelprojektion neu gesetzt (passt zu Materialien ohne Kacheln). */
export function smooth(g) {
  const hadUV = !!g.attributes.uv;
  g.deleteAttribute('normal');
  if (hadUV) g.deleteAttribute('uv');
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
  if (hadUV) boxUV(m);
  return m;
}

/* UVs als Würfelprojektion aus Lage und Normale (Texturen laufen unverzerrt über die Form) */
export function boxUV(g, scale = 1) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const [u, v] = ay > ax && ay > az ? [x, z] : ax > az ? [z, y] : [x, y];
    uv[i * 2] = u * scale; uv[i * 2 + 1] = v * scale;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/* Mehrere Teile einer Form zusammenfügen (gleiche Attribute vorausgesetzt) */
export function merge(parts) {
  const list = parts.map((g) => {
    let x = g.index ? g.toNonIndexed() : g;
    if (!x.attributes.normal) x.computeVertexNormals();
    if (!x.attributes.uv) boxUV(x);
    for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'uv'].includes(k)) x.deleteAttribute(k);
    return x;
  });
  return mergeGeometries(list);
}

/* Fertiges Modell backen: alle Teile mit gleichem Material (und gleicher Schatten-Einstellung) zu einem
   Mesh zusammenfügen. Aus hunderten Teilen werden so eine Handvoll Zeichenaufrufe. */
export function bake(group) { const g = bakeSteps(group); for (;;) { const s = g.next(); if (s.done) return s.value; } }
/* dasselbe in Häppchen: yield nach jedem Material (für grosse Formen, damit das Bild nicht stockt) */
export function* bakeSteps(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), m = new THREE.Matrix4(), buckets = new Map();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const key = o.material.uuid + (o.castShadow ? 's' : '');
    // Formen mit gemeinsamen Ecken behalten ihren Index (spart gut die Hälfte des Speichers)
    const src = o.geometry, whole = src.index && src.attributes.normal && src.attributes.uv, g = src.index && !whole ? src.toNonIndexed() : copyOf(src);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) boxUV(g);
    // Ecken-Farben bleiben nur, wo das Material sie braucht (Ackerboden)
    const paint = o.material.vertexColors;
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k) && !(paint && k === 'color')) g.deleteAttribute(k);
    if (paint && !g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    g.applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld));
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, shadow: o.castShadow, list: [] });
    buckets.get(key).list.push(g);
  });
  const out = new THREE.Group();
  for (const b of buckets.values()) {
    if (b.list.some((g) => g.index)) for (const g of b.list) if (!g.index) g.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i), 1));
    const mesh = new THREE.Mesh(mergeGeometries(b.list), b.mat);
    mesh.castShadow = b.shadow; mesh.receiveShadow = true;
    out.add(mesh);
    b.list.forEach((g) => g.dispose());
    yield;
  }
  group.traverse((o) => o.geometry?.dispose());     // Einzelteile werden nicht mehr gebraucht
  return out;
}

/* Kleines bewegtes Modell (Roboterarm-Glied, Drohne) zu EINER Form verschmelzen: die Farbe jedes Materials kommt
   als Ecken-Farbe hinein, gezeichnet wird mit MAT.vertex() – ein Zeichenaufruf je bewegtem Teil. */
export function fuse(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), m = new THREE.Matrix4(), list = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : copyOf(o.geometry);
    if (!g.attributes.normal) g.computeVertexNormals();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld));
    const n = g.attributes.position.count, col = new Float32Array(n * 3), c = o.material.color;
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    list.push(g);
  });
  group.traverse((o) => o.geometry?.dispose());
  return mergeGeometries(list);
}
