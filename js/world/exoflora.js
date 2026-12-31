/* Exotische Pflanzen (Prompt 07b): ein Pflanzen-Generator aus Bausteinen und die Pflanzen-Familien je Planet.
   Bausteine: Stämme (gebogen, spiralig, knollig, gerippt, in Abschnitten), Kronen (Schirme, Kugeln, Fächer,
   Blasen, Tentakel, Laubbüschel), Blüten, Leuchtpunkte, Ranken, Pilze, Kristallgewächse und Riesenbäume.
   Jede Familie aus dem Steckbrief (js/world/planets.js, „flora“) wird zu einem Rezept; die Farben kommen aus der
   Palette des Planeten. Eine Pflanze besteht aus bis zu vier Teilen, die sich dieselben Instanzen teilen:
   - body:  matt, Farbe je Ecke (Stämme, Blätter, Kappen)
   - gloss: glänzend (Kristalle, Blasen), leuchtet nachts ganz leicht
   - glow:  leuchtet nachts (Pilzlamellen, Sporenkapseln, Leuchtpunkte)
   - cards: Blatt-Karten mit Transparenz (Laub der Riesenbäume)
   Dazu Ranken (Efeu) für Felsen und Ruinen: vineGeometry(), vinesOnRock().
   Gezeichnet und verteilt wird in js/world/vegetation.js. Alles kommt aus dem Seed (rng), nichts aus Math.random. */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, mixSeed } from '../core/rng.js';
import { hexToLinear } from './planettypes.js';
import { ATMO } from '../render/atmosphere.js';
import { matteFoliage, leafLight } from '../render/foliage.js';
import { makeLeafTexture, LEAF_TEX } from '../render/textures.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
/* Farbe auf eine Helligkeit bringen (Farbton bleibt), kein Kanal über 0,95 */
function lum(c, L) {
  const l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722 || 1e-4, o = mul(c, L / l), m = Math.max(o[0], o[1], o[2]);
  return m > 0.95 ? mul(o, 0.95 / m) : o;
}
const bright = (c, m) => mul(c, m / (Math.max(c[0], c[1], c[2]) || 1));

/* ---------- Farben je Ecke ---------- */
/* col: [r, g, b] oder Funktion (x, y, z) → [r, g, b] */
function paint(g, col) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = typeof col === 'function' ? col(p.getX(i), p.getY(i), p.getZ(i)) : col;
    c[i * 3] = v[0]; c[i * 3 + 1] = v[1]; c[i * 3 + 2] = v[2];
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
/* leichte Fleckung (wirkt wie einzelne Blätter, Rinde, Poren) */
const vary = (c, k = 0.25) => (x, y, z) => { const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return mul(c, 1 - k + 2 * k * (n - Math.floor(n))); };
/* Verlauf nach der Höhe */
const vgrad = (a, b, y0, y1) => (x, y) => mix(a, b, sstep(y0, y1, y));

/* Für das Zusammenfügen vorbereiten: nur Position, Normale, Farbe – immer mit Index */
function prep(g, col) {
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.index) { const n = g.attributes.position.count, idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); }
  if (col) paint(g, col);
  g.clearGroups();
  return g;
}
/* Nähte schliessen, weiche Normalen */
function smoothen(g) {
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g);
  g.computeVertexNormals();
  return g;
}

/* ---------- Bausteine ---------- */
/* Rohr entlang Punkten; rad: Zahl, [r0, r1] oder Funktion t → Radius */
function tube(pts, rad, radial = 8, segs = 0) {
  const curve = new THREE.CatmullRomCurve3(pts), n = segs || Math.max(4, pts.length * 3);
  const g = new THREE.TubeGeometry(curve, n, 1, radial, false);
  const p = g.attributes.position, c = V(), v = V();
  const rf = typeof rad === 'function' ? rad : Array.isArray(rad) ? (t) => rad[0] + (rad[1] - rad[0]) * t : () => rad;
  for (let i = 0; i <= n; i++) {
    const r = rf(i / n);
    curve.getPointAt(i / n, c);
    for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c); p.setXYZ(k, v.x, v.y, v.z); }
  }
  return smoothen(g);
}
/* Bucklige Kugel (Kronen, Blasen, Polster) */
function blob(c, rx, ry, rz, r, seg = 12, bump = 0.12) {
  let g = new THREE.SphereGeometry(1, seg, Math.max(5, Math.round(seg * 0.65)));
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
  const p = g.attributes.position, o1 = r() * 10, o2 = r() * 10;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const b = 1 + (Math.sin(x * 3.1 + o1) * Math.sin(z * 2.7 + o2) * 0.7 + Math.sin(y * 4.3 + o1 + x * 2) * 0.3) * bump;
    p.setXYZ(i, c.x + x * rx * b, c.y + y * ry * b, c.z + z * rz * b);
  }
  g.computeVertexNormals();
  return g;
}
const dot = (c, rad, seg = 6) => new THREE.SphereGeometry(rad, seg, Math.max(3, Math.round(seg * 0.66))).translate(c.x, c.y, c.z);
/* Drehkörper um Y aus [Radius, Höhe]-Paaren (von unten nach oben) */
function latheY(profile, seg = 16) {
  return smoothen(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0), y)), seg));
}
/* Rippen (Kakteen): Radius je nach Winkel einziehen */
function ribs(g, n, depth) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), k = 1 - depth * (0.5 - 0.5 * Math.cos(Math.atan2(z, x) * n));
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
}
/* Y-Achse der Geometrie nach dir drehen und nach at schieben */
function orient(g, at, dir) {
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()));
  return g.translate(at.x, at.y, at.z);
}
/* Blatt, Wedel oder Blütenblatt: gebogenes Band mit Mittelrippe, von base in Richtung dir (waagrecht),
   steigt mit lift und hängt mit droop. comb: abwechselnd schmal/breit → Fiederblättchen (Palme, Farn) */
function frond(base, dir, L, W, { lift = 0.3, droop = 0.6, segs = 8, fold = 0.25, comb = false, shape = null } = {}) {
  const d = V(dir.x, 0, dir.z).normalize(), side = V().crossVectors(d, UP).normalize();
  const pos = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    let w = W * (shape ? shape(t) : Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.95)));
    if (comb && i % 2) w *= 0.22;
    const c = base.clone().addScaledVector(d, L * t).addScaledVector(UP, L * (lift * t - droop * t * t));
    pos.push(c.x - side.x * w, c.y - fold * w, c.z - side.z * w, c.x, c.y, c.z, c.x + side.x * w, c.y - fold * w, c.z + side.z * w);
  }
  for (let i = 0; i < segs; i++) { const a = i * 3; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/* Kristall: Prisma mit Spitze entlang +Y, facettiert (harte Kanten wie echter Kristall) */
function crystal(len, rad, sides = 6) {
  const body = new THREE.CylinderGeometry(rad * 0.9, rad, len * 0.75, sides, 1, false).translate(0, len * 0.375, 0).toNonIndexed();
  const tip = new THREE.ConeGeometry(rad * 0.9, len * 0.25, sides, 1, true).translate(0, len * 0.875, 0).toNonIndexed();
  for (const g of [body, tip]) { g.deleteAttribute('uv'); g.deleteAttribute('normal'); }
  const g = mergeGeometries([body, tip]);
  g.computeVertexNormals();
  return g;
}
/* Blatt-Karte mit Normalen vom Kronen-Mittelpunkt weg (weiches Kronenlicht, wie bei den Laubbäumen) */
function card(center, size, rotY, tilt, crownC, droop = 0.15) {
  const g = new THREE.PlaneGeometry(size, size, 2, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, -Math.abs(p.getX(i)) * droop);
  g.rotateX(tilt); g.rotateY(rotY); g.translate(center.x, center.y, center.z);
  const n = g.attributes.normal, v = V();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(crownC).normalize(); v.y = v.y * 0.7 + 0.35; v.normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}
/* Laubbüschel: nah nur Blatt-Karten – innen grosse dunkle, aussen helle (ein fester Kern war als dunkle Kugel zwischen
   den Blättern zu sehen); fern eine geschlossene Form in voller Farbe */
function leafClump(o, r, lod, c, rx, ry, rz, P, nCards, cardSize) {
  const core = prep(blob(c, rx, ry, rz, r, lod ? 8 : 12, 0.14), vary(mul(P.leaf, 1.25), 0.15));      // immer rechnen: gleicher Zufall nah und fern
  if (lod) o.body.push(core); else core.dispose();
  const nIn = Math.round(nCards * 0.22);
  for (let i = 0; i < nCards; i++) {
    const inner = i < nIn, u = r() * 2 - 1, a = r() * 6.283, rr = Math.cbrt(r()) * (inner ? 0.5 : 0.95), s = Math.sqrt(1 - u * u);
    const p = V(c.x + s * Math.cos(a) * rx * rr, c.y + u * ry * rr, c.z + s * Math.sin(a) * rz * rr);
    const size = cardSize * r.range(0.8, 1.2) * (inner ? 1.6 : 1), rot = r() * 6.283, tilt = r.range(-1.1, 1.1);
    if (lod) continue;
    const g = card(p, size, rot, inner ? tilt * 0.3 : tilt, c), q = g.attributes.position, col = [];
    for (let k = 0; k < q.count; k++) {
      // Helligkeit: aussen und oben hell, innen und unten dunkel
      const x = (q.getX(k) - c.x) / rx, y = (q.getY(k) - c.y) / ry, z = (q.getZ(k) - c.z) / rz;
      const l = (0.5 + 0.55 * sstep(0.3, 1, Math.hypot(x, y, z))) * (0.88 + 0.16 * Math.max(-1, Math.min(1, y))) * (inner ? 0.7 : 0.92 + 0.16 * (rot % 1));
      col.push(l, l, l);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    o.cards.push(g);
  }
}
const out = () => ({ body: [], gloss: [], glow: [], cards: [], h: 1 });

/* ---------- Pflanzen ----------
   Jede Funktion (r, lod, P) baut eine Pflanze; lod = 1 ist die Fern-Stufe (weniger Ecken, keine kleinen Teile).
   Grosse Pflanzen rufen r() in beiden Stufen gleich oft auf, damit nah und fern dieselbe Form haben. */

/* Säulenkaktus mit Armen und Blüten */
function saguaro(r, lod, P) {
  const o = out(), H = r.range(3.5, 7.5), R0 = r.range(0.3, 0.42);
  const col = (x, y) => mix(mul(P.cactus, 0.55), P.cactus, sstep(-0.3, 1.5, y));
  const body = latheY([[R0 * 0.92, -0.5], [R0, 0.2], [R0 * 0.98, H * 0.8], [R0 * 0.82, H * 0.95], [R0 * 0.45, H + 0.08], [0, H + 0.14]], lod ? 7 : 24);
  if (!lod) ribs(body, 12, 0.14);
  o.body.push(prep(body, col));
  const arms = r.int(1, 3);
  for (let i = 0; i < arms; i++) {
    const a = r() * 6.283, y0 = H * r.range(0.3, 0.55), d = r.range(0.75, 1.15), up = r.range(1, H * 0.42);
    const cx = Math.cos(a), cz = Math.sin(a), ar = R0 * r.range(0.62, 0.75);
    const pts = [V(cx * R0 * 0.3, y0, cz * R0 * 0.3), V(cx * d * 0.7, y0 + 0.12, cz * d * 0.7), V(cx * d, y0 + 0.6, cz * d), V(cx * d, Math.min(H * 0.92, y0 + 0.6 + up), cz * d)];
    o.body.push(prep(tube(pts, (t) => ar * (t > 0.9 ? Math.sqrt(Math.max(0.08, (1 - t) / 0.1)) : 1), lod ? 6 : 14, lod ? 8 : 18), col));
  }
  const nf = r.int(3, 6);
  for (let i = 0; i < nf; i++) {
    const a = r() * 6.283, f = blob(V(Math.cos(a) * R0 * 0.5, H - 0.02, Math.sin(a) * R0 * 0.5), 0.09, 0.07, 0.09, r, 6, 0.3);
    if (!lod) o.body.push(prep(f, i % 2 ? P.accent : P.accent2));
  }
  o.h = H;
  return o;
}

/* Kugelkaktus mit Blütenkranz */
function barrel(r, lod, P) {
  const o = out(), H = r.range(0.35, 0.8), R0 = H * r.range(0.6, 0.85);
  const g = latheY([[R0 * 0.75, -0.12], [R0, H * 0.35], [R0 * 0.9, H * 0.75], [R0 * 0.45, H * 0.97], [0, H]], lod ? 7 : 20);
  if (!lod) ribs(g, 14, 0.18);
  o.body.push(prep(g, (x, y) => mix(mul(P.cactus, 0.55), P.cactus, sstep(0, H, y))));
  const n = r.int(6, 9);
  for (let i = 0; i < n && !lod; i++) {
    const a = i / n * 6.283;
    o.body.push(prep(frond(V(0, H * 0.96, 0), V(Math.cos(a), 0, Math.sin(a)), R0 * 0.5, R0 * 0.17, { lift: 0.9, droop: 0.4, segs: 3, fold: -0.2 }), i % 2 ? P.accent : P.accent2));
  }
  o.h = H;
  return o;
}

/* Dornbusch: dürre Zweige mit Blattbüscheln und Beeren */
function thornBush(r, lod, P) {
  const o = out(), H = r.range(0.7, 1.4), W = H * r.range(0.8, 1.2);
  if (lod) { o.body.push(prep(blob(V(0, H * 0.45, 0), W * 0.6, H * 0.45, W * 0.6, r, 7, 0.2), mul(P.dry, 0.8))); o.h = H; return o; }
  for (let i = 0; i < 11; i++) {
    const a = r() * 6.283, d = W * r.range(0.4, 0.75), y = H * r.range(0.6, 1);
    const e = V(Math.cos(a) * d, y, Math.sin(a) * d), m = V(e.x * 0.35, y * 0.55, e.z * 0.35);
    o.body.push(prep(tube([V(0, -0.05, 0), m, e], [0.035, 0.006], 4, 6), vgrad(P.barkDark, P.dry, 0, H)));
    o.body.push(prep(blob(e, 0.17, 0.11, 0.17, r, 6, 0.3), vary(P.dry, 0.3)));
    if (r() < 0.4) o.body.push(prep(dot(e.clone().add(V(0, 0.08, 0)), 0.04), P.accent));
  }
  o.h = H;
  return o;
}

/* Flaschenbaum: dicker, bauchiger Stamm, kurze Äste mit flachen Laubpolstern */
function bottle(r, lod, P) {
  const o = out(), H = r.range(6, 10), R0 = r.range(0.9, 1.4);
  o.body.push(prep(latheY([[R0 * 0.85, -0.6], [R0, H * 0.1], [R0 * 1.18, H * 0.32], [R0 * 0.75, H * 0.58], [R0 * 0.34, H * 0.8], [R0 * 0.22, H * 0.88]], lod ? 7 : 18),
    (x, y, z) => vary(mix(P.barkDark, P.bark, sstep(-0.5, 3, y)), 0.1)(x, y, z)));
  const top = V(0, H * 0.86, 0), n = r.int(5, 8);
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283 + r() * 0.4, d = r.range(1.6, 3), up = r.range(0.8, 1.8);
    const e = V(Math.cos(a) * d, top.y + up, Math.sin(a) * d), m = V(e.x * 0.5, top.y + up * 0.75, e.z * 0.5);
    o.body.push(prep(tube([top, m, e], [R0 * 0.2, 0.07], lod ? 4 : 6, lod ? 4 : 8), P.bark));
    o.body.push(prep(blob(e.clone().add(V(0, 0.35, 0)), r.range(1.1, 1.6), r.range(0.45, 0.65), r.range(1.1, 1.6), r, lod ? 7 : 11, 0.2), vary(P.leaf, 0.25)));
  }
  o.h = H + 2;
  return o;
}

/* Palme: geneigter, geringelter Stamm, Fächer aus gefiederten Wedeln, Früchte */
function palm(r, lod, P) {
  const o = out(), H = r.range(7, 12), lean = r.range(0.8, 3), a0 = r() * 6.283, dx = Math.cos(a0), dz = Math.sin(a0);
  const top = V(dx * lean, H, dz * lean);
  const pts = [V(0, -0.4, 0), V(dx * lean * 0.08, H * 0.35, dz * lean * 0.08), V(dx * lean * 0.42, H * 0.7, dz * lean * 0.42), top];
  o.body.push(prep(tube(pts, (t) => 0.22 * (1 - 0.3 * t) * (1 + 0.07 * Math.abs(Math.sin(t * H * 6))) + 0.16 * Math.pow(1 - t, 8), lod ? 5 : 9, lod ? 8 : Math.round(H * 6)),
    (x, y) => mul(mix(P.barkDark, P.bark, 0.5 + 0.5 * sstep(0, H, y)), 0.85 + 0.15 * Math.sin(y * 12))));
  const n = r.int(10, 14);
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283 + r() * 0.35, L = r.range(3.2, 4.6), lift = r.range(0.15, 0.55), droop = r.range(0.8, 1.3);
    o.body.push(prep(frond(top, V(Math.cos(a), 0, Math.sin(a)), L, 0.6, { lift, droop, segs: lod ? 5 : 19, fold: 0.3, comb: !lod }),
      vgrad(mul(P.leaf, 0.75), P.leaf2, top.y - 2.5, top.y + 0.6)));
  }
  for (let i = 0; i < 4; i++) {
    const a = r() * 6.283;
    o.body.push(prep(dot(top.clone().add(V(Math.cos(a) * 0.25, -0.35, Math.sin(a) * 0.25)), 0.16, lod ? 5 : 8), mix(P.bark, P.accent, 0.3)));
  }
  o.h = H;
  return o;
}

/* Mangrove: Stelzwurzeln im Bogen, kurzer Stamm, runde Laubkronen */
function mangrove(r, lod, P) {
  const o = out(), H = r.range(5, 8), base = V(0, r.range(1.6, 2.4), 0), top = V(r.range(-0.5, 0.5), H * 0.62, r.range(-0.5, 0.5));
  o.body.push(prep(tube([base, base.clone().lerp(top, 0.5).add(V(0.2, 0, -0.1)), top], [0.28, 0.14], lod ? 5 : 8), P.bark));
  const nr = r.int(6, 9);
  for (let i = 0; i < nr; i++) {
    const a = i / nr * 6.283 + r() * 0.5, y0 = base.y + r.range(-0.3, 0.9), d = r.range(1.6, 2.8);
    const s = V(Math.cos(a) * 0.2, y0, Math.sin(a) * 0.2), e = V(Math.cos(a) * d, -0.4, Math.sin(a) * d);
    const m = V(Math.cos(a) * d * 0.55, y0 + r.range(0.1, 0.6), Math.sin(a) * d * 0.55);
    o.body.push(prep(tube([s, m, e], [0.12, 0.07], lod ? 4 : 6, lod ? 4 : 10), vgrad(P.barkDark, P.bark, 0, 2)));
  }
  const nc = r.int(4, 6);
  for (let i = 0; i < nc; i++) {
    const a = i / nc * 6.283 + r(), d = r.range(1, 2.2), c = V(top.x + Math.cos(a) * d, top.y + r.range(0.3, 1.6), top.z + Math.sin(a) * d);
    o.body.push(prep(tube([top, c], [0.1, 0.05], 4, 3), P.bark));
    leafClump(o, r, lod, c, r.range(1.6, 2.2), r.range(1, 1.3), r.range(1.6, 2.2), P, 18, 1.8);
  }
  o.h = H + 1;
  return o;
}

/* Korallenstock am Strand: verzweigte, knubbelige Äste in der Akzentfarbe */
function coral(r, lod, P) {
  const o = out(), H = r.range(0.6, 1.5), col = r() < 0.5 ? P.accent : P.accent2;
  const branch = (s, dir, len, rad, depth) => {
    const e = s.clone().addScaledVector(dir, len), m = s.clone().lerp(e, 0.5).add(V(r.range(-0.1, 0.1) * len, 0, r.range(-0.1, 0.1) * len));
    o.body.push(prep(tube([s, m, e], [rad, rad * 0.75], lod ? 3 : 5, lod ? 2 : 5), vgrad(mul(col, 0.55), col, 0, H)));
    o.body.push(prep(dot(e, rad * 0.85, lod ? 3 : 5), mix(col, [1, 1, 1], 0.3)));
    if (depth > 0) for (let k = 0; k < 2; k++) branch(e, dir.clone().add(V(r.range(-0.7, 0.7), r.range(0, 0.5), r.range(-0.7, 0.7))).normalize(), len * 0.72, rad * 0.75, depth - 1);
  };
  const n = r.int(3, 5);
  for (let i = 0; i < n; i++) branch(V(0, -0.1, 0), V(r.range(-0.5, 0.5), 1, r.range(-0.5, 0.5)).normalize(), H * 0.45, 0.07, lod ? 1 : 2);
  o.h = H;
  return o;
}

/* Baumriese: Brettwurzeln, mächtiger Stamm, weit ausladende Äste mit Laubbüscheln, Lianen */
function giant(r, lod, P) {
  const o = out(), H = r.range(36, 52), R0 = r.range(1.2, 1.7), lx = r.range(-1.5, 1.5), lz = r.range(-1.5, 1.5);
  const at = (t) => V(lx * t * t, -1 + (H * 0.9 + 1) * t, lz * t * t);
  const bark = (x, y, z) => vary(mix(P.barkDark, mix(P.bark, P.leaf, 0.35 * (1 - sstep(3, 14, y))), sstep(-1, 6, y)), 0.12)(x, y, z);
  o.body.push(prep(tube([0, 0.25, 0.5, 0.75, 1].map(at), (t) => R0 * (1 - 0.6 * t) + R0 * 1.4 * Math.pow(Math.max(0, 1 - t * 7), 2), lod ? 6 : 14, lod ? 8 : 30), bark));
  const nRoot = r.int(4, 6);
  for (let i = 0; i < nRoot; i++) {
    const a = i / nRoot * 6.283 + r() * 0.5, c = Math.cos(a), s = Math.sin(a), d = R0 + r.range(2.5, 4), y0 = r.range(4, 6.5);
    if (!lod) o.body.push(prep(tube([V(c * R0 * 0.4, y0, s * R0 * 0.4), V(c * R0 * 1.5, 1.4, s * R0 * 1.5), V(c * d, -0.5, s * d)], [0.5, 0.12], 7, 10), bark));
  }
  const nb = r.int(5, 7), tips = [];
  for (let i = 0; i < nb; i++) {
    const a = i / nb * 6.283 + r() * 0.5, s0 = at(r.range(0.66, 0.9)), L = r.range(6, 10), up = r.range(3, 6);
    const e = V(s0.x + Math.cos(a) * L, s0.y + up, s0.z + Math.sin(a) * L), m = s0.clone().lerp(e, 0.5).add(V(0, 1.2, 0));
    o.body.push(prep(tube([s0, m, e], [0.55, 0.18], lod ? 4 : 8, lod ? 4 : 10), bark));
    tips.push(e);
  }
  tips.push(at(1).add(V(0, 1, 0)));
  for (const e of tips) leafClump(o, r, lod, e.clone().add(V(0, 1.2, 0)), r.range(4.5, 6.5), r.range(2.2, 3), r.range(4.5, 6.5), P, 44, 3.2);
  for (let i = 0; i < nb; i++) {
    const e = tips[i], yEnd = r.range(0.5, H * 0.35), pts = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push(V(e.x * (1 - t * 0.15) + Math.sin(t * 5 + i) * 0.4, e.y - (e.y - yEnd) * t, e.z * (1 - t * 0.15) + Math.cos(t * 4 + i) * 0.4)); }
    if (!lod) o.body.push(prep(tube(pts, 0.05, 4, 18), mix(P.leaf, P.bark, 0.5)));
  }
  o.h = H;
  return o;
}

/* Baumfarn: schlanker, faseriger Stamm mit Krone aus gefiederten Wedeln und eingerollten jungen Wedeln */
function treeFern(r, lod, P) {
  const o = out(), H = r.range(3, 6), bx = r.range(-0.6, 0.6), bz = r.range(-0.6, 0.6), top = V(bx, H, bz);
  o.body.push(prep(tube([V(0, -0.3, 0), V(bx * 0.3, H * 0.5, bz * 0.3), top], [0.2, 0.14], lod ? 5 : 8, lod ? 4 : 12), vary(P.barkDark, 0.35)));
  const n = r.int(11, 15);
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283 + r() * 0.3, L = r.range(2.2, 3.2), lift = r.range(0.6, 0.9), droop = r.range(1, 1.4);
    o.body.push(prep(frond(top, V(Math.cos(a), 0, Math.sin(a)), L, 0.5, { lift, droop, segs: lod ? 4 : 17, fold: 0.15, comb: !lod }), vgrad(mul(P.leaf, 0.8), P.leaf2, H - 1.5, H + 0.6)));
  }
  for (let i = 0; i < 3; i++) {
    const a = r() * 6.283, ca = Math.cos(a), sa = Math.sin(a), pts = [];
    for (let k = 0; k <= 8; k++) { const t = k / 8, ang = t * 4, rad = 0.28 * (1 - t * 0.8), h = Math.sin(ang) * rad + 0.05; pts.push(V(top.x + ca * h, top.y + 0.35 - Math.cos(ang) * rad, top.z + sa * h)); }
    if (!lod) o.body.push(prep(tube(pts, [0.035, 0.015], 4, 12), P.leaf2));
  }
  o.h = H;
  return o;
}

/* Bambus: Horst aus Halmen mit Knoten und Blattbüscheln */
function bamboo(r, lod, P) {
  const o = out(), n = r.int(9, 15), green = mix(P.leaf2, [0.15, 0.13, 0.04], 0.35);
  let hm = 0;
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 1.3, H = r.range(7, 13), rad = r.range(0.05, 0.08);
    const b = V(Math.cos(a) * d, -0.3, Math.sin(a) * d), e = V(b.x + Math.cos(a) * d * 0.5 + r.range(-0.6, 0.6), H, b.z + Math.sin(a) * d * 0.5 + r.range(-0.6, 0.6));
    o.body.push(prep(tube([b, b.clone().lerp(e, 0.5), e], (t) => rad * (1 - t * 0.4) * (((t * H / 0.8) % 1) < 0.06 ? 1.22 : 1), lod ? 4 : 6, lod ? 2 : Math.round(H / 0.2)),
      (x, y) => mul(green, (((y + 0.3) / 0.8) % 1 < 0.08 ? 0.6 : 1) * (0.75 + 0.3 * y / H))));
    if (lod) o.body.push(prep(blob(e.clone().add(V(0, -H * 0.15, 0)), 0.8, H * 0.18, 0.8, r, 6, 0.2), mul(P.leaf2, 0.8)));
    else for (let k = 0; k < 9; k++) {
      const p = b.clone().lerp(e, r.range(0.55, 1)), aa = r() * 6.283;
      o.body.push(prep(frond(p, V(Math.cos(aa), 0, Math.sin(aa)), r.range(0.7, 1.1), 0.08, { lift: 0.25, droop: 0.7, segs: 3, fold: 0.1 }), vary(P.leaf2, 0.2)));
    }
    hm = Math.max(hm, H);
  }
  o.h = hm;
  return o;
}

/* Blühende Pflanze (Giftblüher, Orchidee): Blattrosette, Stängel, Blüte mit Leuchtkern */
function bloomPlant(r, lod, P, orchid) {
  const o = out(), H = orchid ? r.range(0.4, 0.9) : r.range(0.8, 1.8), lean = r.range(-0.2, 0.2);
  const nl = r.int(5, 7);
  for (let i = 0; i < nl; i++) {
    const a = i / nl * 6.283 + r() * 0.4;
    o.body.push(prep(frond(V(0, 0.04, 0), V(Math.cos(a), 0, Math.sin(a)), H * (orchid ? 0.5 : 0.6), H * (orchid ? 0.12 : 0.16), { lift: 0.5, droop: 0.75, segs: lod ? 3 : 6, fold: 0.3 }), vary(P.leaf, 0.15)));
  }
  const top = V(lean * H, H, lean * 0.3 * H);
  o.body.push(prep(tube([V(0, 0, 0), V(lean * H * 0.3, H * 0.5, 0), top], [0.035 * Math.max(1, H), 0.02], lod ? 3 : 5, 6), P.leaf2));
  const np = orchid ? 5 : 7, a0 = r() * 6.283;
  const col = (x, y, z) => mix(orchid ? P.pale : P.accent2, P.accent, sstep(0, H * 0.25, Math.hypot(x - top.x, z - top.z)));
  for (let i = 0; i < np; i++) {
    const a = a0 + i / np * 6.283;
    o.body.push(prep(frond(top, V(Math.cos(a), 0, Math.sin(a)), H * (orchid ? 0.24 : 0.32), H * (orchid ? 0.12 : 0.1), { lift: orchid ? 0.5 : 1.3, droop: orchid ? 1 : 0.6, segs: lod ? 3 : 7, fold: -0.25 }), col));
  }
  o.glow.push(prep(dot(top.clone().add(V(0, H * 0.03, 0)), H * 0.05, lod ? 4 : 7), P.glow));
  o.h = H * 1.15;
  return o;
}

/* Riesenpilz: gebogener Stiel, Hut mit Lamellen (leuchten nachts) und Tupfen */
function giantShroom(r, lod, P) {
  const o = out(), H = r.range(7, 18), S = H / 12, capR = r.range(3.2, 5.5) * S, capH = capR * r.range(0.3, 0.55);
  const bx = r.range(-1, 1) * H * 0.1, bz = r.range(-1, 1) * H * 0.1, sr = S * r.range(0.5, 0.75), top = V(bx, H, bz);
  o.body.push(prep(tube([V(0, -0.6, 0), V(bx * 0.2, H * 0.35, bz * 0.2), V(bx * 0.75, H * 0.75, bz * 0.75), top], (t) => sr * (1 - 0.25 * t) + sr * 0.8 * Math.pow(1 - t, 6), lod ? 7 : 16, lod ? 6 : 20),
    (x, y, z) => vary(mix(mul(P.pale, 0.5), P.pale, sstep(0, H * 0.6, y)), 0.06)(x, y, z)));
  const cap = latheY([[0, capH], [capR * 0.4, capH * 0.92], [capR * 0.72, capH * 0.68], [capR * 0.93, capH * 0.28], [capR, 0], [capR * 0.95, -capH * 0.1], [capR * 0.6, -capH * 0.14], [sr * 0.9, -capH * 0.2]], lod ? 10 : 30);
  // gewellter Hutrand und zwei Hutfarben je Art
  const wav = r() * 6.283, capCol = r() < 0.5 ? P.cap : P.cap2, cp = cap.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i), z = cp.getZ(i), d = Math.hypot(x, z), a = Math.atan2(z, x), w = sstep(capR * 0.55, capR, d);
    const k = 1 + w * (Math.sin(a * 5 + wav) * 0.04 + Math.sin(a * 11 + wav * 2) * 0.02);
    cp.setXYZ(i, x * k, cp.getY(i) + w * Math.sin(a * 7 + wav) * capH * 0.08, z * k);
  }
  cap.computeVertexNormals();
  prep(cap, (x, y, z) => (y < -capH * 0.02 ? P.gill : vary(mix(mul(capCol, 0.7), mix(capCol, P.pale, 0.35), sstep(0, capR, Math.hypot(x, z))), 0.08)(x, y, z)));
  o.body.push(cap.translate(top.x, top.y, top.z));
  if (!lod) {
    // Lamellen unter dem Hut: dünne Blätter von innen nach aussen
    const pos = [], idx = [], n = 40;
    for (let k = 0; k < n; k++) {
      const a = k / n * 6.283, c = Math.cos(a), s = Math.sin(a), b = pos.length / 3, i0 = sr * 1.05, o0 = capR * 0.9;
      pos.push(top.x + c * i0, top.y - capH * 0.19, top.z + s * i0, top.x + c * o0, top.y - capH * 0.11, top.z + s * o0,
        top.x + c * o0, top.y - capH * 0.13 - 0.12 * S, top.z + s * o0, top.x + c * i0, top.y - capH * 0.2 - 0.45 * S, top.z + s * i0);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const gills = new THREE.BufferGeometry();
    gills.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    gills.setIndex(idx);
    o.glow.push(prep(gills, mul(P.glow, 0.4)));
  }
  const ns = r.int(10, 20);
  for (let i = 0; i < ns; i++) {
    const a = r() * 6.283, rr = Math.sqrt(r()) * capR * 0.8, y = capH * Math.pow(Math.cos(rr / capR * Math.PI / 2), 0.8), sz = capR * r.range(0.05, 0.1);
    const spot = blob(V(top.x + Math.cos(a) * rr, top.y + y - sz * 0.15, top.z + Math.sin(a) * rr), sz, sz * 0.45, sz, r, lod ? 4 : 8, 0.25);
    if (!lod || i % 3 === 0) o.glow.push(prep(spot, mix(P.glow, [1, 1, 1], 0.45)));      // fern nur jeder dritte Tupfen
  }
  o.h = H + capH;
  return o;
}

/* Gruppe kleiner Schirmlinge, deren Hüte nachts leuchten */
function shroomCluster(r, lod, P) {
  const o = out(), n = r.int(3, 7);
  let h = 0;
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = i ? Math.sqrt(r()) * 0.7 : 0, H = r.range(0.25, 1.2) * (i ? 0.75 : 1), cr = H * r.range(0.35, 0.6), sr = cr * 0.18;
    const b = V(Math.cos(a) * d, -0.05, Math.sin(a) * d), t = V(b.x + r.range(-0.1, 0.1) * H, H, b.z + r.range(-0.1, 0.1) * H);
    o.body.push(prep(tube([b, b.clone().lerp(t, 0.5), t], [sr * 1.3, sr], lod ? 3 : 6, lod ? 2 : 4), P.pale));
    const cap = latheY([[0, cr * 0.5], [cr * 0.6, cr * 0.4], [cr, 0], [cr * 0.85, -cr * 0.05], [sr, -cr * 0.1]], lod ? 5 : 11);
    prep(cap, (x, y) => (y < -0.001 ? mul(P.glow, 0.45) : mix(P.cap, P.glow, 0.3)));
    o.glow.push(cap.translate(t.x, t.y, t.z));
    h = Math.max(h, H);
  }
  o.h = h;
  return o;
}

/* Sporenbaum: spiralig gedrehter Stamm, Äste mit leuchtenden Sporenkapseln und hängenden Fäden */
function sporeTree(r, lod, P) {
  const o = out(), H = r.range(6, 11), turns = r.range(0.8, 1.6), ph = r() * 6.283, pts = [];
  for (let k = 0; k <= 8; k++) { const t = k / 8, a = ph + t * turns * 6.283, rad = 0.7 * Math.sin(Math.PI * t * 0.9); pts.push(V(Math.cos(a) * rad, -0.4 + t * H, Math.sin(a) * rad)); }
  o.body.push(prep(tube(pts, (t) => 0.38 * (1 - 0.7 * t) + 0.25 * Math.pow(1 - t, 6), lod ? 5 : 10, lod ? 10 : 28), vgrad(P.barkDark, mix(P.bark, P.leaf2, 0.4), 0, H)));
  const nb = r.int(4, 7);
  for (let i = 0; i < nb; i++) {
    const a = i / nb * 6.283 + r() * 0.5, s = pts[r.int(5, 8)], L = r.range(1.5, 3);
    const e = V(s.x + Math.cos(a) * L, s.y + r.range(0.4, 1.8), s.z + Math.sin(a) * L), m = s.clone().lerp(e, 0.5).add(V(0, 0.6, 0));
    o.body.push(prep(tube([s, m, e], [0.12, 0.05], lod ? 4 : 6, 6), P.bark));
    const pr = r.range(0.35, 0.65);
    o.glow.push(prep(blob(e.clone().add(V(0, pr * 0.6, 0)), pr, pr * 1.2, pr, r, lod ? 5 : 12, 0.08), vgrad(mul(P.glow2, 0.3), mul(P.glow2, 0.8), e.y, e.y + pr * 2)));
    for (let k = 0; k < 3; k++) {
      const dx = r.range(-0.3, 0.3), dz = r.range(-0.3, 0.3), len = r.range(0.8, 2), end = e.clone().add(V(dx * 1.2, -len, dz * 1.2));
      if (!lod) {
        o.body.push(prep(tube([e.clone().add(V(dx * 0.3, 0, dz * 0.3)), e.clone().add(V(dx, -len * 0.5, dz)), end], [0.02, 0.01], 3, 5), P.pale));
        o.glow.push(prep(dot(end, 0.06, 5), P.glow));
      }
    }
  }
  o.glow.push(prep(blob(pts[8].clone().add(V(0, 0.5, 0)), 0.7, 0.9, 0.7, r, lod ? 7 : 12, 0.1), mul(P.glow2, 0.7)));
  o.h = H + 1;
  return o;
}

/* Leuchtpolster (Leuchtmoos, Myzel, Schimmerflechten): flache Kissen mit vielen Leuchtpunkten */
function glowMoss(r, lod, P) {
  const o = out(), n = r.int(3, 7);
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 0.9, rad = r.range(0.25, 0.6), c = V(Math.cos(a) * d, -rad * 0.25, Math.sin(a) * d);
    o.body.push(prep(blob(c, rad, rad * 0.55, rad, r, lod ? 6 : 10, 0.18), vary(mix(P.leaf, P.leaf2, 0.4), 0.3)));
    const nd = lod ? 0 : r.int(5, 12);
    for (let k = 0; k < nd; k++) {
      const b = r() * 6.283, q = Math.sqrt(r()) * rad * 0.8;
      o.glow.push(prep(dot(V(c.x + Math.cos(b) * q, c.y + rad * 0.5 * Math.sqrt(1 - (q / rad) ** 2) + 0.02, c.z + Math.sin(b) * q), r.range(0.02, 0.045), 4), r() < 0.5 ? P.glow : P.glow2));
    }
  }
  o.h = 0.4;
  return o;
}

/* Kristallgruppe: klein (Kristallgras) oder gross (Kristalltürme), mit leuchtendem Fuss */
function crystalGroup(r, lod, P, big) {
  const o = out(), n = big ? r.int(4, 8) : r.int(5, 11), Hm = big ? r.range(6, 13) : r.range(0.4, 1.6), col = r() < 0.5 ? P.crystal : P.crystal2;
  let h = 0;
  for (let i = 0; i < n; i++) {
    const main = i === 0, len = Hm * (main ? 1 : r.range(0.3, 0.75)), rad = len * r.range(0.09, 0.16) * (big ? 1 : 1.3);
    const tilt = main ? r.range(0, 0.15) : r.range(0.25, 0.85), a = r() * 6.283, spin = r() * 1.05;
    const dir = V(Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a));
    const g = crystal(len, rad, 6).rotateY(spin);
    prep(g, (x, y) => mix(mul(col, 0.3), mix(col, [1, 1, 1], 0.2), sstep(0, len, y)));
    o.gloss.push(orient(g, V(Math.cos(a) * rad * 0.6, -len * 0.06, Math.sin(a) * rad * 0.6), dir));
    h = Math.max(h, len * dir.y);
  }
  if (big) o.glow.push(prep(blob(V(0, 0.1, 0), Hm * 0.14, Hm * 0.06, Hm * 0.14, r, 8, 0.25), mul(P.glow, 0.5)));
  o.h = h;
  return o;
}

/* Glasbaum: gedrehter Kristallstamm, Kristalläste mit Lichtpunkten an den Spitzen */
function glassTree(r, lod, P) {
  const o = out(), H = r.range(5, 10), tw = r.range(-1.2, 1.2);
  const trunk = crystal(H, H * 0.05, 6), p = trunk.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = y / H * tw, c = Math.cos(a), s = Math.sin(a), x = p.getX(i), z = p.getZ(i); p.setXYZ(i, x * c - z * s, y, x * s + z * c); }
  trunk.computeVertexNormals();
  o.gloss.push(prep(trunk, vgrad(mul(P.crystal, 0.45), P.crystal, 0, H)));
  const nb = r.int(6, 10);
  for (let i = 0; i < nb; i++) {
    const t = r.range(0.35, 0.9), a = r() * 6.283, len = H * r.range(0.25, 0.45) * (1.2 - t), up = r.range(0.4, 0.9);
    const dir = V(Math.cos(a), up, Math.sin(a)).normalize(), at = V(0, t * H * 0.75, 0);
    const g = crystal(len, len * 0.07, 6);
    prep(g, vgrad(P.crystal, mix(P.crystal2, [1, 1, 1], 0.3), 0, len));
    o.gloss.push(orient(g, at, dir));
    o.glow.push(prep(dot(at.clone().addScaledVector(dir, len), len * 0.06 + 0.06, lod ? 4 : 7), P.glow2));
  }
  o.h = H;
  return o;
}

/* Prismenblume: Stängel mit Blütenblättern aus Kristall und Leuchtkern */
function prismFlower(r, lod, P) {
  const o = out(), H = r.range(0.35, 0.9), bx = r.range(-0.1, 0.1), top = V(bx, H, bx * 0.5), col = r() < 0.5 ? P.crystal : P.crystal2;
  o.body.push(prep(tube([V(0, -0.05, 0), V(bx * 0.4, H * 0.5, 0), top], [0.018, 0.012], 4, 5), P.leaf2));
  const n = r.int(4, 6);
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283 + r() * 0.3, dir = V(Math.cos(a), r.range(0.5, 1.1), Math.sin(a)).normalize(), len = H * r.range(0.3, 0.45);
    const g = crystal(len, len * 0.2, 4);
    prep(g, vgrad(mul(col, 0.6), mix(col, [1, 1, 1], 0.35), 0, len));
    o.gloss.push(orient(g, top, dir));
  }
  o.glow.push(prep(dot(top, H * 0.06, 6), P.glow));
  for (let i = 0; i < 3 && !lod; i++) {
    const a = i * 2.1;
    o.body.push(prep(frond(V(0, 0.02, 0), V(Math.cos(a), 0, Math.sin(a)), H * 0.5, H * 0.08, { lift: 0.6, droop: 0.7, segs: 3 }), P.leaf));
  }
  o.h = H;
  return o;
}

/* Blasenkraut: Stängel mit glänzenden Blasen */
function bubbleWeed(r, lod, P) {
  const o = out(), n = r.int(3, 8), col = mix(P.accent, [1, 1, 0.85], 0.3);
  let h = 0;
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 0.4, H = r.range(0.4, 1.3), br = r.range(0.1, 0.28) * (0.6 + H * 0.5);
    const b = V(Math.cos(a) * d, -0.05, Math.sin(a) * d), t = V(b.x * 1.6 + r.range(-0.15, 0.15), H, b.z * 1.6 + r.range(-0.15, 0.15));
    o.body.push(prep(tube([b, b.clone().lerp(t, 0.5).add(V(0, 0, 0.05)), t], [0.025, 0.015], lod ? 3 : 5, 5), P.leaf2));
    o.gloss.push(prep(blob(t.clone().add(V(0, br * 0.8, 0)), br, br * 1.1, br, r, lod ? 5 : 12, 0.05), vgrad(mul(col, 0.6), col, H, H + br * 2)));
    h = Math.max(h, H + br * 2);
  }
  for (let i = 0; i < 4 && !lod; i++) {
    const a = i * 1.57 + 0.4;
    o.body.push(prep(frond(V(0, 0.02, 0), V(Math.cos(a), 0, Math.sin(a)), 0.45, 0.1, { lift: 0.4, droop: 0.6, segs: 4 }), P.leaf));
  }
  o.h = h;
  return o;
}

/* Säurepilze: hohe, dünne Stiele mit spitzen Hüten, die giftig leuchten */
function acidShroom(r, lod, P) {
  const o = out(), n = r.int(5, 10), stem = mix(P.pale, P.leaf2, 0.4);
  let h = 0;
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 0.6, H = r.range(1.2, 3.8), cr = r.range(0.12, 0.25) * (0.5 + H * 0.3);
    const b = V(Math.cos(a) * d, -0.05, Math.sin(a) * d), t = V(b.x * 1.5 + r.range(-0.3, 0.3), H, b.z * 1.5 + r.range(-0.3, 0.3));
    o.body.push(prep(tube([b, b.clone().lerp(t, 0.5).add(V(0.1, 0, 0)), t], [0.05, 0.025], lod ? 3 : 6, lod ? 3 : 6), stem));
    const cap = latheY([[0, cr * 1.5], [cr * 0.55, cr * 0.75], [cr, 0], [cr * 0.3, -cr * 0.15]], lod ? 5 : 12);
    prep(cap, (x, y) => mix(mul(P.glow, 0.35), mul(P.glow, 0.8), sstep(-cr * 0.1, cr * 1.2, y)));
    o.glow.push(cap.translate(t.x, t.y, t.z));
    h = Math.max(h, H + cr);
  }
  o.h = h;
  return o;
}

/* Stachelranke (oder Glasranke): spiralig aufsteigende Triebe mit Dornen und Knospe */
function thornVine(r, lod, P, glass) {
  const o = out(), n = r.int(2, 4), H = r.range(1.8, 3.8), col = glass ? P.crystal : mix(P.leaf, P.barkDark, 0.4);
  for (let i = 0; i < n; i++) {
    const ph = r() * 6.283, turns = r.range(1, 2.2), rad = r.range(0.15, 0.4), hh = H * r.range(0.6, 1), pts = [];
    for (let k = 0; k <= 12; k++) { const t = k / 12, a = ph + t * turns * 6.283, rr = rad * (1 - t * 0.5); pts.push(V(Math.cos(a) * rr, -0.2 + t * hh, Math.sin(a) * rr)); }
    const g = prep(tube(pts, [0.07, 0.015], lod ? 4 : 6, lod ? 12 : 40), vgrad(mul(col, 0.6), col, 0, hh));
    (glass ? o.gloss : o.body).push(g);
    const curve = new THREE.CatmullRomCurve3(pts);
    for (let k = 0; k < 12; k++) {
      const t = r.range(0.05, 0.92), p = curve.getPointAt(t), out = V(p.x, 0, p.z).normalize().add(V(0, 0.3, 0)).normalize();
      if (!lod) (glass ? o.gloss : o.body).push(prep(orient(new THREE.ConeGeometry(0.025, 0.13, 4), p.clone().addScaledVector(out, 0.04), out), glass ? mix(P.crystal, [1, 1, 1], 0.3) : P.dry));
    }
    o.glow.push(prep(dot(pts[12], 0.07, lod ? 4 : 7), glass ? P.glow2 : P.accent));
  }
  o.h = H;
  return o;
}

/* Schwebeblüher: lange, dünne Stängel tragen glänzende Ballons, darunter hängende Blütenblätter */
function floatBloom(r, lod, P) {
  const o = out(), n = r.int(1, 3);
  let h = 0;
  for (let i = 0; i < n; i++) {
    const H = r.range(3, 8), a = r() * 6.283, d = i ? r.range(0.3, 0.8) : 0, bend = r.range(0.3, 1.2), br = r.range(0.35, 0.7);
    const b = V(Math.cos(a) * d, -0.1, Math.sin(a) * d), top = V(b.x + Math.cos(a + 1) * bend, H, b.z + Math.sin(a + 1) * bend);
    o.body.push(prep(tube([b, b.clone().add(V(0, H * 0.35, 0)), b.clone().lerp(top, 0.7).add(V(0, 0.3, 0)), top], [0.035, 0.012], lod ? 3 : 5, lod ? 6 : 14), P.leaf2));
    const c = top.clone().add(V(0, br * 1.1, 0));
    o.gloss.push(prep(blob(c, br, br * 1.25, br, r, lod ? 8 : 14, 0.04), vgrad(mix(P.accent, [1, 1, 1], 0.2), mix(P.accent, [1, 1, 1], 0.55), c.y - br, c.y + br)));
    for (let k = 0; k < 6 && !lod; k++) {
      const aa = k / 6 * 6.283;
      o.body.push(prep(frond(top.clone().add(V(0, br * 0.3, 0)), V(Math.cos(aa), 0, Math.sin(aa)), br * 1.1, br * 0.35, { lift: -0.2, droop: 0.9, segs: 5, fold: -0.2 }), P.accent2));
    }
    o.glow.push(prep(dot(top, br * 0.25, lod ? 4 : 7), P.glow));
    h = Math.max(h, H + br * 2.4);
  }
  o.h = h;
  return o;
}

/* Spiralbaum: Stamm als weite Schraube, Laubkugeln entlang der Windungen, Licht an der Spitze */
function spiralTree(r, lod, P) {
  const o = out(), H = r.range(6, 12), turns = r.range(1.2, 2.2), ph = r() * 6.283, pts = [];
  for (let k = 0; k <= 16; k++) { const t = k / 16, a = ph + t * turns * 6.283, rad = 0.25 + 1.1 * sstep(0.1, 1, t); pts.push(V(Math.cos(a) * rad, -0.4 + t * H, Math.sin(a) * rad)); }
  o.body.push(prep(tube(pts, (t) => 0.32 * (1 - 0.75 * t) + 0.2 * Math.pow(1 - t, 6), lod ? 5 : 9, lod ? 16 : 48), vgrad(P.barkDark, mix(P.bark, P.accent2, 0.35), 0, H)));
  for (let k = 7; k <= 16; k += 3) {
    const p = pts[k], c = p.clone().add(V(p.x * 0.6, 0.5, p.z * 0.6)), s = r.range(0.9, 1.5) * (1.2 - k / 32);
    leafClump(o, r, lod, c, s * 1.2, s, s * 1.2, P, 14, 1.3);
  }
  o.glow.push(prep(dot(pts[16].clone().add(V(0, 0.3, 0)), 0.22, lod ? 5 : 8), P.glow));
  o.h = H + 1;
  return o;
}

/* Lichtpflanze: Knolle mit Tentakeln, an deren Enden Lichtkugeln sitzen */
function lightPlant(r, lod, P) {
  const o = out(), H = r.range(1.5, 3.5), br = H * 0.18;
  o.body.push(prep(latheY([[br * 0.6, -0.1], [br, br * 0.6], [br * 0.8, br * 1.4], [br * 0.3, br * 1.9], [0, br * 2]], lod ? 6 : 14), vgrad(mul(P.leaf, 0.7), P.accent2, 0, br * 2)));
  const n = r.int(6, 10), base = V(0, br * 1.8, 0);
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283 + r() * 0.4, reach = H * r.range(0.3, 0.55), hh = H * r.range(0.6, 0.95), ca = Math.cos(a), sa = Math.sin(a), pts = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6, out = reach * t, up = Math.sin(t * Math.PI * 0.65) * hh - t * t * hh * 0.25; pts.push(V(ca * out, base.y + up, sa * out)); }
    o.body.push(prep(tube(pts, [0.03 * H, 0.012], lod ? 3 : 6, lod ? 6 : 14), vgrad(mul(P.leaf, 0.8), P.accent2, 0, H)));
    o.glow.push(prep(dot(pts[6], 0.03 * H + 0.04, lod ? 4 : 7), i % 2 ? P.glow : P.glow2));
  }
  o.h = H;
  return o;
}

/* Wandelnder Strauch: Laubkugel auf gebogenen Stelzbeinen */
function walker(r, lod, P) {
  const o = out(), H = r.range(1.2, 2.2), W = H * 0.7, c = V(0, H * 0.75, 0), n = r.int(5, 7);
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283 + r() * 0.4, ca = Math.cos(a), sa = Math.sin(a);
    o.body.push(prep(tube([V(ca * W * 0.3, c.y - H * 0.2, sa * W * 0.3), V(ca * W * 1.1, H * 0.55, sa * W * 1.1), V(ca * W * 1.4, -0.1, sa * W * 1.4)], [0.07, 0.035], lod ? 3 : 6, lod ? 4 : 10), vgrad(P.barkDark, P.bark, 0, H)));
  }
  leafClump(o, r, lod, c, W, H * 0.35, W, P, 22, 0.9);
  o.h = H + H * 0.35;
  return o;
}

/* Schneeglocken-Strauch (Eis): helle Zweige mit hängenden Glocken, die nachts blau leuchten */
function bellShrub(r, lod, P) {
  const o = out(), H = r.range(0.6, 1.4), W = H * 0.8, stem = mix(P.ice, [0.3, 0.32, 0.35], 0.5);
  if (lod) { o.body.push(prep(blob(V(0, H * 0.45, 0), W * 0.6, H * 0.45, W * 0.6, r, 7, 0.2), mul(P.ice, 0.7))); o.h = H; return o; }
  for (let i = 0; i < 8; i++) {
    const a = r() * 6.283, d = W * r.range(0.3, 0.7), y = H * r.range(0.6, 1);
    const e = V(Math.cos(a) * d, y, Math.sin(a) * d), m = V(e.x * 0.3, y * 0.6, e.z * 0.3);
    o.body.push(prep(tube([V(0, -0.05, 0), m, e], [0.03, 0.008], 4, 6), stem));
    o.body.push(prep(blob(m.clone().lerp(e, 0.6), 0.1, 0.06, 0.1, r, 6, 0.3), mix(P.ice, P.leaf2, 0.2)));
    for (let k = 0; k < 2; k++) {
      const p = m.clone().lerp(e, r.range(0.6, 1)), s = H * r.range(0.6, 1);
      const bell = latheY([[0, 0], [0.05 * s, -0.01 * s], [0.07 * s, -0.06 * s], [0.095 * s, -0.12 * s], [0.06 * s, -0.115 * s]], 10);
      o.glow.push(prep(bell, mix(P.ice, P.glow, 0.5)).translate(p.x, p.y, p.z));
    }
  }
  o.h = H;
  return o;
}

/* Frostpolster (Eis): helle Moos- und Flechtenkissen mit feinen Eiskristallen */
function frostMound(r, lod, P) {
  const o = out(), n = r.int(3, 6);
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 0.8, rad = r.range(0.2, 0.55), c = V(Math.cos(a) * d, -rad * 0.25, Math.sin(a) * d);
    o.body.push(prep(blob(c, rad, rad * 0.5, rad, r, lod ? 6 : 10, 0.2), vary(mix(P.ice, P.leaf2, 0.3), 0.15)));
    for (let k = 0; k < 4 && !lod; k++) {
      const b = r() * 6.283, len = r.range(0.08, 0.2), dir = V(Math.cos(b) * 0.4, 1, Math.sin(b) * 0.4);
      o.gloss.push(orient(prep(crystal(len, len * 0.15, 4), mix(P.ice, [1, 1, 1], 0.3)), c.clone().add(V(Math.cos(b) * rad * 0.4, rad * 0.3, Math.sin(b) * rad * 0.4)), dir));
    }
  }
  o.h = 0.35;
  return o;
}

/* Schwarzer Dornbaum (Vulkan): knorriger, dunkler Stamm, gezackte Äste mit Dornen, glühende Risse und Samen */
function blackThorn(r, lod, P) {
  const o = out(), H = r.range(4, 8), lx = r.range(-0.8, 0.8), lz = r.range(-0.8, 0.8);
  const trunkPts = [V(0, -0.3, 0), V(lx * 0.3 + r.range(-0.3, 0.3), H * 0.35, lz * 0.3), V(lx * 0.7, H * 0.7, lz * 0.7 + r.range(-0.3, 0.3)), V(lx, H, lz)];
  o.body.push(prep(tube(trunkPts, (t) => 0.3 * (1 - 0.7 * t) + 0.2 * Math.pow(1 - t, 6), lod ? 5 : 9, lod ? 6 : 16), vary(P.bark, 0.3)));
  const curve = new THREE.CatmullRomCurve3(trunkPts);
  const limb = (s, dir, len, rad, depth) => {
    const e = s.clone().addScaledVector(dir, len), m = s.clone().lerp(e, 0.5).add(V(r.range(-0.3, 0.3), r.range(-0.2, 0.3), r.range(-0.3, 0.3)));
    o.body.push(prep(tube([s, m, e], [rad, rad * 0.4], lod ? 3 : 5, lod ? 3 : 6), vary(P.bark, 0.3)));
    if (!lod && depth === 0) o.glow.push(prep(blob(e, 0.07, 0.11, 0.07, r, 5, 0.1), P.glow));
    if (depth > 0) for (let k = 0; k < 2; k++) limb(e, dir.clone().add(V(r.range(-0.8, 0.8), r.range(-0.1, 0.6), r.range(-0.8, 0.8))).normalize(), len * 0.65, rad * 0.55, depth - 1);
  };
  const nb = r.int(4, 6);
  for (let i = 0; i < nb; i++) { const a = i / nb * 6.283 + r() * 0.5; limb(curve.getPointAt(r.range(0.45, 0.95)), V(Math.cos(a), r.range(0.2, 0.8), Math.sin(a)).normalize(), H * r.range(0.25, 0.4), 0.12, lod ? 1 : 2); }
  // glühende Risse im Stamm
  for (let k = 0; k < 7; k++) {
    const t = r.range(0.05, 0.6), p = curve.getPointAt(t), a = r() * 6.283, rr = 0.3 * (1 - 0.7 * t) + 0.18 * Math.pow(1 - t, 6);
    if (!lod) o.glow.push(prep(blob(p.clone().add(V(Math.cos(a) * rr * 0.9, 0, Math.sin(a) * rr * 0.9)), 0.04, r.range(0.15, 0.4), 0.04, r, 5, 0.1), P.glow));
  }
  o.h = H;
  return o;
}

/* Glutflechte (Vulkan): dunkle Krusten mit glühenden Flecken */
function emberLichen(r, lod, P) {
  const o = out(), n = r.int(3, 6);
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 0.9, rad = r.range(0.2, 0.5), c = V(Math.cos(a) * d, -rad * 0.3, Math.sin(a) * d);
    o.body.push(prep(blob(c, rad, rad * 0.45, rad, r, lod ? 6 : 9, 0.3), vary(P.bark, 0.4)));
    for (let k = 0; k < (lod ? 0 : 6); k++) {
      const b = r() * 6.283, q = Math.sqrt(r()) * rad * 0.75;
      o.glow.push(prep(blob(V(c.x + Math.cos(b) * q, c.y + rad * 0.42, c.z + Math.sin(b) * q), r.range(0.03, 0.08), 0.02, r.range(0.03, 0.08), r, 5, 0.2), P.glow));
    }
  }
  o.h = 0.3;
  return o;
}

/* ---------- Rezepte ----------
   big: Baum (weit sichtbar, bis 1,5 km), sonst klein (bis 700 m). amount: Anteil der Versuche je Zelle.
   bio: Vorliebe je Biom [Küste, Wiese, Wald, Hochland, Steppe, Tundra, Sumpf]. clump: Grösse der Gruppen (m).
   reach: Sichtweite (m), wenn kürzer als die der Bäume. sway: Wiegen im Wind (je Meter Höhe). scale: Grösse der Instanzen. sand/snow/rock: erlaubter Boden.
   coast: nur nahe am Wasser. giant: wird mit der Besonderheit „Baumriesen“ noch grösser. */
const ALL = [1, 1, 1, 1, 1, 1, 1];
const RECIPES = {
  saguaro: { build: saguaro, big: 1, reach: 1000, amount: 0.07, bio: [0.3, 1, 1, 0.6, 1, 0.4, 0.2], clump: 300, sway: 0.002, scale: [0.7, 1.3], sand: 1 },
  barrel: { build: barrel, amount: 0.14, bio: [0.5, 1, 1, 0.8, 1, 0.5, 0.3], clump: 40, sway: 0, scale: [0.7, 1.4], sand: 1 },
  thornBush: { build: thornBush, amount: 0.12, bio: ALL, clump: 60, sway: 0.03, scale: [0.7, 1.3], sand: 1 },
  bottle: { build: bottle, big: 1, amount: 0.025, bio: [0.2, 1, 1, 0.5, 1, 0.3, 0.2], clump: 400, sway: 0.002, scale: [0.8, 1.3] },
  palm: { build: palm, big: 1, amount: 0.2, bio: [1.6, 0.5, 0.6, 0.15, 0.3, 0.05, 0.4], clump: 150, sway: 0.008, scale: [0.8, 1.2], sand: 1 },
  mangrove: { build: mangrove, big: 1, reach: 1000, amount: 0.12, bio: [1.2, 0.1, 0.3, 0, 0, 0, 1.5], clump: 120, sway: 0.004, scale: [0.8, 1.2], coast: 1, sand: 1 },
  coral: { build: coral, amount: 0.25, bio: [1.5, 0.2, 0.2, 0, 0.2, 0, 0.5], clump: 30, sway: 0, scale: [0.7, 1.6], coast: 1, sand: 1 },
  giant: { build: giant, big: 1, amount: 0.035, bio: [0.1, 0.4, 1.5, 0.4, 0.1, 0, 0.6], clump: 500, sway: 0.0015, scale: [0.8, 1.25], giant: 1 },
  treeFern: { build: treeFern, big: 1, reach: 800, amount: 0.1, bio: [0.3, 0.5, 1.3, 0.6, 0.1, 0, 1], clump: 80, sway: 0.01, scale: [0.8, 1.3] },
  bamboo: { build: bamboo, big: 1, amount: 0.04, bio: [0.2, 0.6, 1, 0.8, 0.1, 0, 0.8], clump: 120, sway: 0.006, scale: [0.8, 1.2] },
  orchid: { build: (r, l, P) => bloomPlant(r, l, P, true), amount: 0.12, bio: [0.2, 0.8, 1.2, 0.6, 0.2, 0, 1], clump: 25, sway: 0.04, scale: [0.8, 1.3] },
  poisonBloom: { build: (r, l, P) => bloomPlant(r, l, P, false), amount: 0.14, bio: ALL, clump: 30, sway: 0.03, scale: [0.7, 1.4] },
  giantShroom: { build: giantShroom, big: 1, amount: 0.06, bio: [0.3, 0.8, 1.5, 0.8, 0.4, 0.3, 1.2], clump: 350, sway: 0.001, scale: [0.7, 1.5], giant: 1 },
  shroomCluster: { build: shroomCluster, amount: 0.22, bio: [0.4, 1, 1.4, 0.8, 0.4, 0.4, 1.2], clump: 30, sway: 0, scale: [0.8, 1.6] },
  sporeTree: { build: sporeTree, big: 1, amount: 0.045, bio: [0.3, 1, 1.3, 0.8, 0.5, 0.3, 1], clump: 200, sway: 0.004, scale: [0.8, 1.3] },
  glowMoss: { build: glowMoss, amount: 0.2, bio: [0.4, 1, 1.3, 0.8, 0.5, 1, 1.3], clump: 25, sway: 0, scale: [0.7, 1.5] },
  crystalTower: { build: (r, l, P) => crystalGroup(r, l, P, true), big: 1, amount: 0.05, bio: [0.5, 1, 1, 1.4, 1, 1, 0.5], clump: 400, sway: 0, scale: [0.6, 1.4], rock: 0.8, sand: 1 },
  crystalSmall: { build: (r, l, P) => crystalGroup(r, l, P, false), amount: 0.4, bio: ALL, clump: 35, sway: 0, scale: [0.6, 1.6], rock: 0.8, sand: 1 },
  glassTree: { build: glassTree, big: 1, amount: 0.045, bio: [0.3, 1, 1.2, 0.8, 0.6, 0.6, 0.5], clump: 250, sway: 0.002, scale: [0.8, 1.3], sand: 1 },
  prismFlower: { build: prismFlower, amount: 0.18, bio: ALL, clump: 20, sway: 0.03, scale: [0.8, 1.4], sand: 1 },
  acidShroom: { build: acidShroom, amount: 0.15, bio: [0.5, 1, 1.2, 0.6, 0.6, 0.4, 1.4], clump: 40, sway: 0.02, scale: [0.8, 1.4] },
  bubbleWeed: { build: bubbleWeed, amount: 0.2, bio: [0.8, 1, 1, 0.6, 0.6, 0.4, 1.4], clump: 30, sway: 0.03, scale: [0.8, 1.5] },
  thornVine: { build: (r, l, P) => thornVine(r, l, P, false), amount: 0.1, bio: ALL, clump: 50, sway: 0.015, scale: [0.8, 1.3] },
  glassVine: { build: (r, l, P) => thornVine(r, l, P, true), amount: 0.1, bio: ALL, clump: 50, sway: 0.01, scale: [0.8, 1.3], sand: 1 },
  floatBloom: { build: floatBloom, big: 1, amount: 0.06, bio: [0.5, 1.3, 0.8, 0.8, 0.6, 0.3, 1], clump: 120, sway: 0.02, scale: [0.8, 1.3] },
  spiralTree: { build: spiralTree, big: 1, amount: 0.06, bio: [0.3, 0.8, 1.4, 0.8, 0.3, 0.3, 0.8], clump: 300, sway: 0.003, scale: [0.8, 1.3] },
  lightPlant: { build: lightPlant, amount: 0.12, bio: ALL, clump: 40, sway: 0.015, scale: [0.8, 1.3] },
  walker: { build: walker, amount: 0.08, bio: [0.5, 1, 1, 0.8, 0.8, 0.3, 1], clump: 60, sway: 0.01, scale: [0.8, 1.3] },
  bellShrub: { build: bellShrub, amount: 0.16, bio: ALL, clump: 40, sway: 0.02, scale: [0.8, 1.4], snow: 1, sand: 1 },
  frostMound: { build: frostMound, amount: 0.25, bio: ALL, clump: 30, sway: 0, scale: [0.7, 1.6], snow: 1, sand: 1, rock: 0.7 },
  blackThorn: { build: blackThorn, big: 1, amount: 0.04, bio: ALL, clump: 200, sway: 0.002, scale: [0.8, 1.4], rock: 0.7, sand: 1 },
  emberLichen: { build: emberLichen, amount: 0.25, bio: ALL, clump: 30, sway: 0, scale: [0.7, 1.6], rock: 0.9, sand: 1 },
};
/* Pflanzen-Familien aus dem Steckbrief → Rezepte (leere Liste: übernimmt das Gras) */
const FAMILY = {
  'Säulenkakteen': ['saguaro'], 'Dornbüsche': ['thornBush'], 'Wüstenblumen': ['barrel'], 'Flaschenbäume': ['bottle'],
  'Frostmoose': ['frostMound'], 'Eisflechten': ['frostMound'], 'Schneeglocken-Sträucher': ['bellShrub'], 'Kristallgras': ['crystalSmall'],
  'Glutflechten': ['emberLichen'], 'Schwarze Dornbäume': ['blackThorn'],
  'Palmen': ['palm'], 'Seetang-Wälder': ['coral'], 'Korallen': ['coral'], 'Mangroven': ['mangrove'],
  'Baumriesen': ['giant'], 'Lianen': ['giant'], 'Würgefeigen': ['giant'], 'Riesenfarne': ['treeFern'], 'Orchideen': ['orchid'], 'Bambus': ['bamboo'],
  'Giftblüher': ['poisonBloom'], 'Säurepilze': ['acidShroom'], 'Stachelranken': ['thornVine'], 'Blasenkraut': ['bubbleWeed'],
  'Glasbäume': ['glassTree'], 'Prismenblumen': ['prismFlower'], 'Schimmerflechten': ['glowMoss'],
  'Riesenpilze': ['giantShroom'], 'Schirmlinge': ['shroomCluster'], 'Sporenbäume': ['sporeTree'], 'Leuchtmoos': ['glowMoss'], 'Myzelteppiche': ['glowMoss'],
  'Schwebeblüher': ['floatBloom'], 'Glasranken': ['glassVine'], 'Lichtpflanzen': ['lightPlant'], 'Spiralbäume': ['spiralTree'], 'Wandelnde Sträucher': ['walker'],
};
/* Grundbestand je Planetentyp (immer da, auch wenn der Steckbrief andere Familien nennt) */
const TYPE_BASE = {
  wueste: ['saguaro', 'barrel'], eis: ['bellShrub', 'frostMound'], vulkan: ['blackThorn', 'emberLichen'], ozean: ['palm'],
  dschungel: ['giant', 'treeFern'], giftig: ['acidShroom', 'bubbleWeed'], kristall: ['crystalTower', 'crystalSmall'],
  pilz: ['giantShroom', 'shroomCluster'], exotisch: ['spiralTree', 'lightPlant'],
};

/* ---------- Farben ---------- */
/* Palette der Pflanzen aus dem Steckbrief (lineare Farben) */
function plantPalette(pl, type) {
  const c = pl.colors, f0 = hexToLinear(c.flora[0]), f1 = hexToLinear(c.flora[1]), a = hexToLinear(c.accent);
  const gr = hexToLinear(c.ground[2]), rk = hexToLinear(c.rock[1]);
  const turn = [a[1] * 0.6 + a[0] * 0.4, a[2] * 0.6 + a[1] * 0.4, a[0] * 0.6 + a[2] * 0.4];
  const P = {
    leaf: lum(f0, 0.07), leaf2: lum(f1, 0.12), dry: lum(mix(f0, gr, 0.6), 0.09),
    bark: lum(mix(gr, rk, 0.5), 0.06), barkDark: lum(mix(gr, rk, 0.5), 0.022),
    pale: lum(mix(f1, [1, 0.95, 0.85], 0.6), 0.33), accent: lum(a, 0.2), accent2: lum(turn, 0.2),
    glow: bright(a, 0.9), glow2: bright(mix(turn, [1, 1, 1], 0.2), 0.9),
    cactus: lum(mix(f0, [0.05, 0.12, 0.04], 0.5), 0.075),
    crystal: lum(mix(a, [0.8, 0.85, 1], 0.15), 0.36), crystal2: lum(mix(turn, [0.9, 0.9, 1], 0.2), 0.36),
    ice: [0.55, 0.68, 0.85], cap: lum(a, 0.15), cap2: lum(mix(turn, a, 0.3), 0.12), gill: lum(mix(a, f1, 0.5), 0.3),
  };
  if (type === 'vulkan') Object.assign(P, { bark: [0.022, 0.019, 0.018], barkDark: [0.01, 0.009, 0.009], dry: [0.03, 0.025, 0.022], glow: [1, 0.32, 0.05], glow2: [1, 0.55, 0.12] });
  if (type === 'eis') Object.assign(P, { glow: [0.4, 0.72, 1], glow2: [0.6, 0.85, 1] });
  return P;
}
/* lineare Farbe → sRGB 0…255, mittlere Helligkeit (für die Blatt-Textur) */
function leafHue(c) {
  const s = c.map((v) => Math.pow(Math.max(v, 0), 1 / 2.2)), m = Math.max(...s) || 1;
  return s.map((v) => Math.round(v / m * 118));
}

/* ---------- Materialien ----------
   Eine Art Material für alle Teile: Farbe je Ecke, Wiegen im Wind (je Material eigene Stärke), Leuchten nachts. */
export const PLANT_U = { time: { value: 0 }, glow: { value: 0 }, boost: 1 };
export function exofloraTick(t) {
  PLANT_U.time.value = t;
  const night = 1 - (ATMO.camDay ?? 1);
  PLANT_U.glow.value = (0.08 + 1.5 * night) * PLANT_U.boost;
}
function plantMaterial(kind, sway, extra = {}) {
  const gloss = kind === 'gloss', cards = kind === 'cards';
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: gloss ? 0.14 : cards ? 1 : 0.8, metalness: 0, envMapIntensity: gloss ? 1.6 : 0.7,
    side: gloss ? THREE.FrontSide : THREE.DoubleSide, ...extra,
  });
  // Leuchten: glow nachts voll; Kristalle und Blasen schimmern auch am Tag ein wenig von innen
  const glowK = kind === 'glow' ? 1 : gloss ? 0.3 : 0, glowBase = gloss ? 0.22 : 0;
  const uSway = { value: sway };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = PLANT_U.time; sh.uniforms.uGlow = PLANT_U.glow; sh.uniforms.uSway = uSway;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uSway;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        { float ph = instanceMatrix[3][0] * 0.13 + instanceMatrix[3][2] * 0.11;
          float k = max(0.0, position.y - 0.3) * uSway;
          transformed.x += sin(uTime * 1.2 + ph + position.y * 0.25) * k + sin(uTime * 3.7 + position.x * 1.7 + ph) * k * 0.2;
          transformed.z += cos(uTime * 1.0 + ph * 1.3 + position.y * 0.2) * k * 0.7; }
        #endif`);
    if (!gloss) matteFoliage(sh, kind === 'glow' ? 0.5 : 0.25);
    if (cards) leafLight(sh);                // Licht durchs Laub, keine schwarzen Rückseiten (wie bei den Laubbäumen)
    if (glowK) {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uGlow;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += vColor.rgb * (${glowBase.toFixed(2)} + uGlow * ${glowK.toFixed(2)});`);
    }
    if (cards) {
      // Laub-Alpha je Mip-Stufe anheben (sonst dünnt das Laub in der Ferne aus, wie bei den Laubbäumen)
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        #ifdef USE_MAP
          { vec2 tx = dFdx(vMapUv * ${LEAF_TEX}.0), ty = dFdy(vMapUv * ${LEAF_TEX}.0);
            float mip = max(0.0, 0.5 * log2(max(dot(tx, tx), dot(ty, ty))));
            diffuseColor.a *= 1.0 + mip * 0.3; }
        #endif`);
    }
  };
  m.customProgramCacheKey = () => 'plant-' + kind;
  return m;
}

/* ---------- Arten für einen Planeten ----------
   Rückgabe: Liste { key, spec, near, far, dispose } – near/far sind Teile für createSectored (js/render/sectors.js). */
export function createExoKinds(profile, seed) {
  const pl = profile.plants;
  if (!pl || !profile.flora.exo) return [];
  PLANT_U.boost = pl.glowy ? 1.6 : 1;
  const P = plantPalette(pl, profile.type);
  const keys = [...new Set([...(TYPE_BASE[profile.type] || []), ...pl.families.flatMap((f) => FAMILY[f] || [])])].slice(0, 8);
  const leafTex = makeLeafTexture(mixSeed(seed, 77), { hue: leafHue(P.leaf2) });
  return keys.map((key, i) => {
    const spec = RECIPES[key], s = mixSeed(seed, 300 + i);
    const mats = {
      body: plantMaterial('body', spec.sway), gloss: plantMaterial('gloss', spec.sway), glow: plantMaterial('glow', spec.sway),
      cards: plantMaterial('cards', spec.sway, { map: leafTex, alphaTest: 0.38 }),
    };
    const near = toParts(spec.build(rng(s), 0, P), mats), far = toParts(spec.build(rng(s), 1, P), mats);
    return {
      key, spec, near, far,
      dispose() { for (const p of [...near, ...far]) p.geo.dispose(); Object.values(mats).forEach((m) => m.dispose()); },
    };
  });
}
function toParts(o, mats) {
  const list = [];
  const add = (arr, mat, extra) => {
    if (!arr.length) return;
    const g = mergeGeometries(arr);
    arr.forEach((a) => a.dispose());
    if (g) list.push({ geo: g, mat, color: true, ...extra });
  };
  add(o.body, mats.body); add(o.gloss, mats.gloss); add(o.glow, mats.glow, { shadow: false }); add(o.cards, mats.cards, { noAO: true });
  return list;
}

/* ---------- Ranken (Efeu) für Felsen und Ruinen ---------- */
/* Farben der Ranken: Erde dunkles Efeu-Grün, sonst aus der Pflanzen-Palette des Planeten. Rückgabe [dunkel, hell, Stängel] */
export function ivyColors(profile) {
  if (!profile.plants) return [[0.03, 0.062, 0.014], [0.075, 0.125, 0.028], [0.05, 0.036, 0.02]];
  const P = plantPalette(profile.plants, profile.type);
  return [mul(P.leaf, 0.6), P.leaf2, P.barkDark];
}
export function ivyMaterial() { return plantMaterial('body', 0, { roughness: 0.75 }); }

/* Ranken entlang von Pfaden: paths = [{ pts: [Vector3], nrm: [Vector3] }] (nrm zeigt von der Wand weg).
   Stängel als dünnes Rohr, dazu dichte, kleine Blätter, die flach auf der Wand liegen. */
export function vineGeometry(paths, seed, cols, scale = 1) {
  const r = rng(seed), parts = [], pos = [], nor = [], col = [], idx = [];
  const c = V(), tng = V(), nn = V(), side = V(), u = V(), w = V(), q = V();
  for (const path of paths) {
    if (path.pts.length < 2) continue;
    parts.push(prep(tube(path.pts, [0.03 * scale, 0.012 * scale], 4, path.pts.length * 2), cols[2]));
    const curve = new THREE.CatmullRomCurve3(path.pts), L = curve.getLength(), n = Math.round(L / (0.035 * scale)), last = path.pts.length - 1;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      curve.getPointAt(t, c); curve.getTangentAt(t, tng);
      const f = t * last, k0 = Math.floor(f), k1 = Math.min(last, k0 + 1);
      nn.copy(path.nrm[k0]).lerp(path.nrm[k1], f - k0).normalize();
      side.crossVectors(tng, nn).normalize();
      // Blätter streuen quer zur Ranke (breites Band), wenige weiter weg
      const sp = (r() - 0.5) * (r() < 0.25 ? 0.9 : 0.5) * scale, s = (0.08 + r() * 0.07) * scale;
      q.copy(c).addScaledVector(side, sp).addScaledVector(nn, (0.02 + r() * 0.05) * scale);
      const a = r() * 6.283;
      u.copy(tng).multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
      w.crossVectors(nn, u);
      const cc = mix(cols[0], cols[1], r()), b = pos.length / 3;
      // Raute: Spitze, links, Stiel, rechts (leicht gewölbt)
      pos.push(q.x + u.x * s, q.y + u.y * s, q.z + u.z * s,
        q.x + w.x * s * 0.55 + nn.x * s * 0.15, q.y + w.y * s * 0.55 + nn.y * s * 0.15, q.z + w.z * s * 0.55 + nn.z * s * 0.15,
        q.x - u.x * s * 0.6, q.y - u.y * s * 0.6, q.z - u.z * s * 0.6,
        q.x - w.x * s * 0.55 + nn.x * s * 0.15, q.y - w.y * s * 0.55 + nn.y * s * 0.15, q.z - w.z * s * 0.55 + nn.z * s * 0.15);
      for (let k = 0; k < 4; k++) { nor.push(nn.x, nn.y, nn.z); col.push(cc[0], cc[1], cc[2]); }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  if (pos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    parts.push(g);
  }
  if (!parts.length) return null;
  const g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return g;
}

/* Ranken über einen Felsbrocken: von unten über die Flanke nach oben, Punkte per Strahl auf die Oberfläche */
export function vinesOnRock(geo, seed, cols) {
  const r = rng(seed), mesh = new THREE.Mesh(geo), ray = new THREE.Raycaster(), paths = [];
  geo.computeBoundingSphere();
  const R = geo.boundingSphere.radius * 2 + 1, dir = V(), from = V(), nmat = new THREE.Matrix3();
  const n = r.int(3, 5);
  for (let v = 0; v < n; v++) {
    const az = r() * 6.283, drift = r.range(-0.9, 0.9), th1 = r.range(0.1, 0.9), pts = [], nrm = [];
    for (let k = 0; k <= 14; k++) {
      const t = k / 14, th = 2.0 + (th1 - 2.0) * t, a = az + drift * t + Math.sin(t * 9 + v) * 0.08;
      dir.set(Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a));
      ray.set(from.copy(dir).multiplyScalar(R), dir.clone().negate());
      const hit = ray.intersectObject(mesh, false)[0];
      if (!hit) continue;
      const fn = hit.face.normal.clone().applyMatrix3(nmat.identity()).normalize();
      pts.push(hit.point.clone().addScaledVector(fn, 0.015)); nrm.push(fn);
    }
    if (pts.length > 3) paths.push({ pts, nrm });
  }
  return vineGeometry(paths, mixSeed(seed, 1), cols, 0.7);
}
