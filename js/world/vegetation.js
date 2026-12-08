/* Bäume (Laub- und Nadelbäume), Büsche (07a) und Felsbrocken – prozedural gebaut, als Instanzen gezeichnet.
   Pro Art ein InstancedMesh für die ganze Umgebung (wenige Zeichenaufrufe). Nahe Bäume volles Modell,
   ferne Bäume vereinfacht. Lage und Grösse kommen aus dem Seed der Welt.
   Verteilt wird auf dem Kugel-Raster (js/world/sphere.js, Zellen von ~256 m): jeder Baum steht an einer
   festen Stelle des Planeten und senkrecht zur Planetenmitte. Die Instanzen hängen an einem Anker nahe der
   Kamera (Floating Origin), der bei jedem Neuverteilen mitwandert.
   Prompt 07a: Wald und Büsche folgen den Biomen (js/world/planetshape.js): dichter Wald mit Unterholz,
   einzelne Büsche auf Wiesen, dichtes Gesträuch im Hochland und im Sumpf, kaum etwas in Steppe und Tundra.
   Prompt 07b: Auf anderen Planeten kommen exotische Pflanzen aus dem Pflanzen-Generator (js/world/exoflora.js)
   dazu (Kakteen, Riesenpilze, Kristalle, Palmen, Baumriesen …), je nach Familien im Steckbrief. Felsbrocken
   tragen auf grünen Welten Ranken. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, mixSeed } from '../core/rng.js';
import { anchor } from '../core/origin.js';
import { mossify } from '../render/moss.js';
import { matteFoliage } from '../render/foliage.js';
import { ruinSite, RUIN_RADIUS, CELL, cellN } from './ruins.js';
import { cellsAround, cellDir, tangentBasis } from './sphere.js';
import { inOutpost } from './outpost.js';
import { makeBarkTexture, makeLeafTexture, makeNeedleTexture, makeGroundTextures } from '../render/textures.js';
import { createSectored } from '../render/sectors.js';
import { rockTint } from './terrain.js';
import { createExoKinds, exofloraTick, ivyColors, ivyMaterial, vinesOnRock } from './exoflora.js';

const CLOSE = 160;         // bis hier volle Bäume mit Schatten (Schattenbereich ist kleiner)
const NEAR = 380;          // bis hier volle Bäume ohne Schatten
const FAR = 1500;          // bis hier vereinfachte Bäume
const BUSH_FAR = 700;      // Büsche (07a) nur bis hier
const MAX_CLOSE = 900, MAX_MID = 1100, MAX_FAR = 3600, MAX_ROCKS = 2000;   // je Art und Sektor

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
function crownBlob(center, rx, ry, rz, r, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = new THREE.Vector3();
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

/* Stamm für die Fern-Stufe: schlanker, offener Kegel mit 5 Seiten (10 Dreiecke statt 120) */
function farTrunk(r0, h, lean) {
  const g = new THREE.CylinderGeometry(r0 * 0.35, r0, h, 5, 1, true).translate(0, h / 2 - 0.3, 0);
  if (lean) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = Math.max(0, p.getY(i)) / h; p.setXYZ(i, p.getX(i) + lean.x * t, p.getY(i), p.getZ(i) + lean.z * t); } }
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

function broadleaf(seed, lod) {
  const r = rng(seed), H = r.range(7, 11), bark = [], leaf = [];
  const lean = new THREE.Vector3(r.range(-0.4, 0.4), 0, r.range(-0.4, 0.4));
  const pts = [new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(lean.x * 0.3, H * 0.3, lean.z * 0.3), new THREE.Vector3(lean.x * 0.6, H * 0.55, lean.z * 0.6), new THREE.Vector3(lean.x, H * 0.8, lean.z)];
  const r0 = r.range(0.28, 0.38);
  bark.push(lod ? farTrunk(r0, H * 0.75, lean) : tube(pts, r0, 0.08, 9));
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
      leaf.push(crownBlob(c, CR * r.range(0.7, 0.85), CR * r.range(0.6, 0.75), CR * r.range(0.7, 0.85), r, 1));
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
  const r0 = r.range(0.25, 0.33);
  bark.push(lod ? farTrunk(r0, H * 0.5, null) : tube([new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(0, H * 0.5, 0), new THREE.Vector3(0, H, 0)], r0, 0.04, 8));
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

/* Busch: kurze Zweige aus dem Boden, rundliche, unten abgeflachte Laubmasse aus Blatt-Karten mit dichtem Kern */
function bush(seed, lod) {
  const r = rng(seed), H = r.range(1.1, 1.7), CR = r.range(0.95, 1.35), bark = [], leaf = [];
  const c = new THREE.Vector3(r.range(-0.1, 0.1), H * 0.5, r.range(-0.1, 0.1));
  if (lod) {
    leaf.push(crownBlob(c, CR * 0.95, H * 0.5, CR * 0.95, r, 1));
    bark.push(farTrunk(0.06, 0.4, null));
    return { bark: mergeGeometries(bark.map((g) => { g.deleteAttribute('uv'); return g; })), leaf: mergeGeometries(leaf), h: H };
  }
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * 6.283 + r() * 0.5;
    const e = new THREE.Vector3(Math.cos(a) * CR * 0.6, H * r.range(0.5, 0.8), Math.sin(a) * CR * 0.6);
    bark.push(tube([new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(e.x * 0.3, e.y * 0.45, e.z * 0.3), e], 0.045, 0.012, 3));
  }
  for (let i = 0; i < 40; i++) {
    const u = r() * 1.6 - 0.6, a = r() * 6.283, rr = Math.cbrt(r()) * 0.85, s = Math.sqrt(1 - u * u);
    const p = c.clone().add(new THREE.Vector3(s * Math.cos(a) * CR * rr, u * H * 0.45 * rr, s * Math.sin(a) * CR * rr));
    leaf.push(card(p, 0.95 * r.range(0.8, 1.2), r() * 6.283, r.range(-1.2, 1.2), c, 0.12));
  }
  const core = crownBlob(c, CR * 0.7, H * 0.36, CR * 0.7, r, 1);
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

export function vegetationTime(t) { windTime.value = t; exofloraTick(t); }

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
  const flora = terrain.profile.flora;
  mossify(rockMat, flora.moss);
  { const t = rockTint(); rockMat.color.setRGB(t.x, t.y, t.z); }      // Felsen in der Farbe des Planeten-Gesteins

  const group = new THREE.Group();
  scene.add(group);
  /* Arten: je Art drei Stufen – nah mit Schatten (ein Stück), mittel und fern (je 4 Sektoren nach
     Richtung, damit alles hinter der Kamera weggeschnitten wird). Teile: Rinde, Laub, Kronenkern. */
  const kinds = [];
  const addKind = (build, leafMat, s, farLeafMat) => {
    const near = build(s, 0), far = build(s, 1);
    const nearParts = [
      { geo: near.bark, mat: barkMat }, { geo: near.leaf, mat: leafMat, color: true, noAO: true }, { geo: near.core, mat: farLeafMat, shadow: false },
    ];
    kinds.push({
      close: createSectored(group, nearParts, { sectors: 1, perSector: MAX_CLOSE, castShadow: true }),
      mid: createSectored(group, nearParts, { sectors: 4, perSector: MAX_MID }),
      far: createSectored(group, [{ geo: far.bark, mat: farBarkMat }, { geo: far.leaf, mat: farLeafMat, color: true }], { sectors: 4, perSector: MAX_FAR, receiveShadow: false }),
      reach: build === bush ? BUSH_FAR : FAR, tint: build === bush,
    });
  };
  addKind(broadleaf, leafMats[0], mixSeed(seed, 101), farLeafMats[0]);
  addKind(broadleaf, leafMats[1], mixSeed(seed, 102), farLeafMats[1]);
  addKind(broadleaf, leafMats[0], mixSeed(seed, 103), farLeafMats[0]);
  addKind(conifer, leafMats[2], mixSeed(seed, 104), farLeafMats[2]);
  addKind(conifer, leafMats[2], mixSeed(seed, 105), farLeafMats[2]);
  addKind(bush, leafMats[1], mixSeed(seed, 106), farLeafMats[1]);         // Art 5: Büsche
  // Exotische Arten (07b): ab Index EXO, je Art nah/mittel/fern wie die Bäume
  const EXO = kinds.length, exo = createExoKinds(terrain.profile, seed);
  for (const e of exo) {
    kinds.push({
      close: createSectored(group, e.near, { sectors: 1, perSector: MAX_CLOSE, castShadow: true }),
      // kleine Pflanzen: volle Form nur bis CLOSE, dahinter schon die einfache Form
      mid: createSectored(group, e.spec.big ? e.near : e.far, { sectors: 4, perSector: MAX_MID }),
      far: createSectored(group, e.far, { sectors: 4, perSector: MAX_FAR, receiveShadow: false }),
      reach: e.spec.reach || (e.spec.big ? FAR : BUSH_FAR), tint: false,
    });
  }
  const rockGeos = [0, 1, 2].map((i) => boulder(mixSeed(seed, 200 + i), terrain.nz));
  const rockKinds = rockGeos.map((geo) => createSectored(group, [{ geo, mat: rockMat }], { sectors: 4, perSector: MAX_ROCKS, castShadow: true }));
  // Ranken auf Felsen (07b): eigene Felsarten 3–5 mit denselben Brocken plus Efeu, nur auf Welten mit Moos und Pflanzen
  const vines = flora.moss > 0 && (flora.grass > 0 || flora.trees > 0);
  const ivyMat = vines ? ivyMaterial() : null, ivyCol = ivyColors(terrain.profile);
  const vineGeos = vines ? rockGeos.map((g, i) => vinesOnRock(g, mixSeed(seed, 210 + i), ivyCol)) : [];
  vineGeos.forEach((vg, i) => {
    const parts = [{ geo: rockGeos[i], mat: rockMat }];
    if (vg) parts.push({ geo: vg, mat: ivyMat, noAO: true });
    rockKinds.push(createSectored(group, parts, { sectors: 4, perSector: MAX_ROCKS, castShadow: true }));
  });
  const allSets = () => [...kinds.flatMap((k) => [k.close, k.mid, k.far]), ...rockKinds];

  /* Pro Zelle: Liste von Bäumen/Felsen (einmal berechnet, dann zwischengespeichert).
     Je Eintrag 9 Zahlen: Welt-Position (x, y, z), oben (x, y, z), Grösse, Drehung, Art. */
  const R = terrain.radius, N = cellN(terrain), cache = new Map();
  const W = [0, 0, 0, 0, 0], D = [0, 0, 0], P = {};
  const shape = terrain.shape;
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // Büsche: wo Bäume wachsen, sonst ein paar auf grasigen Welten
  // Büsche: wo Bäume wachsen, sonst ein paar auf grasigen Welten (nicht, wo exotische Pflanzen das Unterholz stellen)
  const bushAmt = flora.trees ? Math.min(1.3, flora.trees) : exo.length ? 0 : flora.grass * 0.5;
  const exoAmt = (flora.exo || 0) * 1.3, giants = terrain.profile.plants?.giants;
  const gt = terrain.profile.grassTint, gl = gt[0] * 0.2126 + gt[1] * 0.7152 + gt[2] * 0.0722 || 1;
  const bushTint = new THREE.Color(gt[0] / gl, gt[1] / gl, gt[2] / gl);
  // Obergrenze der Annahme je Versuch (schneller Vorab-Test ohne Höhenabfrage)
  for (const e of exo) e.maxBio = Math.max(...e.spec.bio);
  const exoTop = Math.min(1, exo.reduce((a, e) => a + e.spec.amount * e.maxBio * (e.spec.clump ? 1.8 : 1), 0) * exoAmt);
  let useNo = 0;
  /* Bodenpunkt in Richtung D aus der schon bekannten Höhe (spart eine Höhenabfrage) */
  const onGround = (h, lift) => { const r = R + Math.max(0, h) + lift; P.x = D[0] * r; P.y = D[1] * r - R; P.z = D[2] * r; };
  function chunkItems(c) {
    let it = cache.get(c.key);
    if (it) { it.used = useNo; return it; }
    const r = rng(mixSeed(seed, c.face, c.i, c.j, 3)), trees = [], rocks = [], floats = [];
    const ruin = ruinSite(terrain, c.face, c.i, c.j);           // in Ruinen wachsen keine Bäume
    const blocked = (p) => (ruin && Math.hypot(p.x - ruin.p.x, p.y - ruin.p.y, p.z - ruin.p.z) < RUIN_RADIUS) || inOutpost(terrain, p, 3);
    for (let i = 0; i < (flora.trees ? 420 : 0); i++) {
      const fu = r(), fv = r(), roll = r(), sc = r(), rot = r() * 6.283, pick = r(), open = r();
      cellDir(c.face, c.i, c.j, N, fu, fv, D);
      const x = D[0] * R, y = D[1] * R, z = D[2] * R;
      // Wald-Rauschen wie das Biom „Wald“ am Boden (dichter Kern, lichter Rand, einzelne Bäume auf Wiesen)
      const forest = shape.forestAt(D[0], D[1], D[2]);
      const dens = Math.min(0.85, (0.012 + 0.1 * sstep(-0.12, 0.02, forest) + 0.45 * sstep(0.02, 0.2, forest)) * flora.trees);
      if (roll > dens) continue;
      const h = terrain.heightDir(D[0], D[1], D[2]);
      if (h < 1.5) continue;                                   // nicht im Wasser und nicht direkt am Ufer
      const tree = terrain.shape.snowLine(D[0], D[1], D[2]) - 900;
      if (h > tree) continue;
      const sl = terrain.slopeDir(D[0], D[1], D[2], h);
      terrain.weightsDir(D[0], D[1], D[2], sl, h, W);
      if (W[2] > 0.3 || W[1] > 0.75 || W[3] > 0.3 || W[4] > 0.05 || sl > 0.45) continue;
      const B = shape.bio;                                     // Steppe, Tundra, Küste und Hochland: kaum Bäume
      if (open < B[4] * 0.85 + B[5] * 0.9 + B[0] * 0.75 + B[3] * 0.6) continue;
      onGround(h, -0.15);
      if (blocked(P)) continue;
      const con = terrain.nz2.n3(x / 900, y / 900, z / 900) + (h - (tree - 1300)) / 500 > 0.1;   // höher und in manchen Gegenden Nadelwald
      const kind = con ? 3 + (pick < 0.5 ? 0 : 1) : Math.floor(pick * 3);
      trees.push(P.x, P.y, P.z, D[0], D[1], D[2], 0.75 + sc * 0.6, rot, kind);
    }
    // Büsche: Menge nach Biom (Unterholz im Wald, Gesträuch in Hochland und Sumpf, einzeln auf Wiesen)
    const br = rng(mixSeed(seed, c.face, c.i, c.j, 5));
    for (let i = 0; i < (bushAmt ? 260 : 0); i++) {
      const fu = br(), fv = br(), roll = br(), sc = br(), rot = br() * 6.283, pick = br();
      if (roll > 0.5 * bushAmt) continue;
      cellDir(c.face, c.i, c.j, N, fu, fv, D);
      const h = terrain.heightDir(D[0], D[1], D[2]);
      if (h < 1.2) continue;
      terrain.weightsDir(D[0], D[1], D[2], 0.1, h, W);
      const B = shape.bio;
      const want = (B[0] * 0.06 + B[1] * 0.035 + B[2] * 0.22 + B[3] * 0.24 + B[4] * 0.02 + B[5] * 0.08 + B[6] * 0.28) * bushAmt
        * (0.5 + sstep(-0.3, 0.3, terrain.nz2.n3(D[0] * R / 60, D[1] * R / 60, D[2] * R / 60)));       // in Gruppen
      if (roll > want || W[0] + W[1] < 0.5 || W[4] > 0.1) continue;
      const sl = terrain.slopeDir(D[0], D[1], D[2], h);
      if (sl > 0.4) continue;
      onGround(h, -0.1);
      if (blocked(P)) continue;
      // Hochland und Tundra: niedriges, breites Gesträuch
      const low = B[3] + B[5], s = (0.6 + sc * 0.75) * (1 - low * 0.3);
      trees.push(P.x, P.y, P.z, D[0], D[1], D[2], s * (0.9 + pick * 0.25), rot, 5);
    }
    // Exotische Pflanzen (07b): ein gemeinsamer Versuch je Stelle, die Art wird nach Biom, Gruppen und Menge gewählt
    if (exo.length) {
      const er = rng(mixSeed(seed, c.face, c.i, c.j, 41)), want = new Float64Array(exo.length), clump = new Float64Array(exo.length);
      for (let i = 0; i < 480; i++) {
        const fu = er(), fv = er(), roll = er(), sc = er(), rot = er() * 6.283;
        if (roll > exoTop) continue;
        cellDir(c.face, c.i, c.j, N, fu, fv, D);
        // Vorab-Test ohne Höhenabfrage: Gruppen-Rauschen und beste Biom-Vorliebe je Art (spart die meisten Abfragen)
        const x = D[0] * R, y = D[1] * R, z = D[2] * R;
        let top = 0;
        for (let e = 0; e < exo.length; e++) {
          const sp = exo[e].spec;
          clump[e] = sp.clump ? 0.15 + 1.65 * sstep(-0.25, 0.35, terrain.nz2.n3(x / sp.clump + e * 17.3, y / sp.clump, z / sp.clump)) : 1;
          top += sp.amount * exo[e].maxBio * clump[e] * exoAmt;
        }
        if (roll >= top) continue;
        const h = terrain.heightDir(D[0], D[1], D[2]);
        if (h < 0.6) continue;
        terrain.weightsDir(D[0], D[1], D[2], 0.1, h, W);
        const B = shape.bio;
        let sum = 0;
        for (let e = 0; e < exo.length; e++) {
          const sp = exo[e].spec, pb = sp.bio;
          sum += (B[0] * pb[0] + B[1] * pb[1] + B[2] * pb[2] + B[3] * pb[3] + B[4] * pb[4] + B[5] * pb[5] + B[6] * pb[6]) * sp.amount * exoAmt * clump[e];
          want[e] = sum;
        }
        if (roll >= sum) continue;
        let e = 0;
        while (want[e] <= roll) e++;
        const sp = exo[e].spec;
        if (h < (sp.coast ? 0.6 : 1.2) || (sp.coast && h > 9)) continue;
        if (W[2] > (sp.rock ?? 0.45) || (!sp.snow && W[4] > 0.3) || (!sp.sand && W[3] > 0.5)) continue;
        if (terrain.slopeDir(D[0], D[1], D[2], h) > (sp.big ? 0.42 : 0.6)) continue;
        onGround(h, sp.big ? -0.15 : -0.05);
        if (blocked(P)) continue;
        let s = sp.scale[0] + (sp.scale[1] - sp.scale[0]) * sc;
        if (giants && sp.giant && sc > 0.6) s *= 1 + (sc - 0.6) * 3;        // Besonderheit „Baumriesen“: einzelne Riesen
        trees.push(P.x, P.y, P.z, D[0], D[1], D[2], s, rot, EXO + e);
      }
    }
    const vr = rng(mixSeed(seed, c.face, c.i, c.j, 6));
    for (let i = 0; i < 60; i++) {
      const fu = r(), fv = r(), roll = r(), sc = r(), rot = r() * 6.283, kind = r.int(0, 2);
      cellDir(c.face, c.i, c.j, N, fu, fv, D);
      const h = terrain.heightDir(D[0], D[1], D[2]);
      if (h < 0.5) continue;
      const sl = terrain.slopeDir(D[0], D[1], D[2], h);
      terrain.weightsDir(D[0], D[1], D[2], sl, h, W);
      if (roll > 0.1 + W[2] * 0.9 + W[1] * 0.2 + W[4] * 0.3) continue;
      const s = (0.35 + Math.pow(sc, 2.2) * 2.6) * (1 + W[2]);
      onGround(h, -s * 0.3);
      if (blocked(P)) continue;
      // Ranken: eher auf grösseren Brocken im Grünen (eigener Zufall, die Felsen selbst bleiben gleich)
      const ivy = vines && vr() < W[0] * 0.6 * Math.min(1, s * 0.8);
      rocks.push(P.x, P.y, P.z, D[0], D[1], D[2], s, rot, ivy ? kind + 3 : kind);
    }
    // Schwebende Felsen (exotische Welten, Besonderheit „Schwebende Felsen“): grosse Brocken hoch über dem Boden
    if (flora.floaters) {
      const fr = rng(mixSeed(seed, c.face, c.i, c.j, 17)), n = fr() < 0.45 ? fr.int(1, 3) : 0;
      for (let i = 0; i < n; i++) {
        cellDir(c.face, c.i, c.j, N, fr(), fr(), D);
        const h = terrain.heightDir(D[0], D[1], D[2]), s = 5 + Math.pow(fr(), 1.8) * 26;
        onGround(Math.max(h, 0), 25 + s * 2 + fr() * 160);
        if (blocked(P)) continue;
        floats.push(P.x, P.y, P.z, D[0], D[1], D[2], s, fr() * 6.283, fr.int(0, 2));
      }
    }
    it = { trees: new Float64Array(trees), rocks: new Float64Array(rocks), floats: new Float64Array(floats), used: useNo };
    cache.set(c.key, it);
    return it;
  }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qUp = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0), upv = new THREE.Vector3(), col = new THREE.Color();
  const A = { x: 0, y: 0, z: 0 };            // Anker der Instanzen (Welt)
  const F = { x: 0, y: 0, z: 0 }, fe1 = [0, 0, 0], fe2 = [0, 0, 0], FD = [0, 0, 0];   // Fokus und Bodenebene dort
  let ready = false;

  /* Instanzen neu verteilen – in zwei Takten, damit nichts auf einen Schlag umspringt:
     - nah (bis NEAR, mit Schatten bis CLOSE): alle NEAR_STEP Meter neu, kostet unter 1 ms
     - alles (auch fern und Felsen): alle FAR_STEP Meter neu
     Früher sprangen alle Bäume nur alle 256 m in eine andere Stufe (Schatten an/aus, grob/fein) – beim
     Fliegen alle paar Sekunden ein sichtbares Flackern. Die ferne Stufe beginnt FAR_STEP Meter früher als
     NEAR, so bleibt zwischen den Takten nie eine Lücke (doppelte Bäume dort decken sich mit dem Kronenkern). */
  const NEAR_STEP = 20, FAR_STEP = 128;
  const nearAt = { x: 1e12, y: 0, z: 0 }, farAt = { x: 1e12, y: 0, z: 0 };
  const dist = (t, i, p) => Math.hypot(t[i] - p.x, t[i + 1] - p.y, t[i + 2] - p.z);
  function setFocus(focus) {
    F.x = focus.x; F.y = focus.y; F.z = focus.z;
    terrain.dirOf(F, FD);
    tangentBasis(FD[0], FD[1], FD[2], fe1, fe2);
  }
  /* Instanz eintragen: senkrecht zur Planetenmitte, gedreht, relativ zum Anker; Sektor nach Lage in der Bodenebene */
  function place(t, i, set, color) {
    upv.set(t[i + 3], t[i + 4], t[i + 5]);
    qUp.setFromUnitVectors(Y, upv);
    q.setFromAxisAngle(Y, t[i + 7]).premultiply(qUp);
    sv.setScalar(t[i + 6]);
    pv.set(t[i] - A.x, t[i + 1] - A.y, t[i + 2] - A.z);
    m4.compose(pv, q, sv);
    const dx = t[i] - F.x, dy = t[i + 1] - F.y, dz = t[i + 2] - F.z;
    const tx = dx * fe1[0] + dy * fe1[1] + dz * fe1[2], tz = dx * fe2[0] + dy * fe2[1] + dz * fe2[2];
    if (color) {
      const v = ((t[i] * 13.1 + t[i + 2] * 7.7 + t[i + 1] * 3.3) % 1 + 1) % 1;
      col.setRGB(0.85 + v * 0.3, 0.88 + v * 0.22, 0.8 + v * 0.15);
      if (kinds[t[i + 8]].tint) col.multiply(bushTint);         // Büsche in der Farbe des Bewuchses (fremde Planeten)
    }
    set.add(tx, tz, m4, color ? col : undefined);
  }
  const nearSets = () => kinds.flatMap((k) => [k.close, k.mid]);
  function rebuildNear(focus) {
    setFocus(focus);
    for (const set of nearSets()) set.begin(0, 0);
    for (const c of cellsAround(FD[0], FD[1], FD[2], R, N, NEAR)) {
      const t = chunkItems(c).trees;
      for (let i = 0; i < t.length; i += 9) {
        const dd = dist(t, i, F);
        if (dd < NEAR) { const k = kinds[t[i + 8]]; place(t, i, dd < CLOSE ? k.close : k.mid, true); }
      }
    }
    for (const set of nearSets()) set.finish();
    nearAt.x = focus.x; nearAt.y = focus.y; nearAt.z = focus.z;
  }
  let ahead = [];
  function rebuild(focus) {
    useNo++;
    setFocus(focus);
    A.x = Math.round(focus.x); A.y = Math.round(focus.y); A.z = Math.round(focus.z);
    anchor(group, A.x, A.y, A.z);
    for (const k of kinds) k.far.begin(0, 0);
    for (const set of rockKinds) set.begin(0, 0);
    for (const c of cellsAround(FD[0], FD[1], FD[2], R, N, FAR)) {
      const it = chunkItems(c);
      const t = it.trees;
      for (let i = 0; i < t.length; i += 9) {
        const dd = dist(t, i, F);
        // Büsche sind klein: in der Ferne nicht mehr zu sehen, nur bis BUSH_FAR
        if (dd >= NEAR - FAR_STEP && dd <= kinds[t[i + 8]].reach) place(t, i, kinds[t[i + 8]].far, true);
      }
      const ro = it.rocks;
      for (let i = 0; i < ro.length; i += 9) if (dist(ro, i, F) <= FAR * 0.6) place(ro, i, rockKinds[ro[i + 8]]);
      const fl = it.floats;
      for (let i = 0; i < fl.length; i += 9) if (dist(fl, i, F) <= FAR) place(fl, i, rockKinds[fl[i + 8]]);
    }
    for (const k of kinds) k.far.finish();
    for (const set of rockKinds) set.finish();
    rebuildNear(focus);            // gleicher Anker → nahe Stufe neu
    farAt.x = focus.x; farAt.y = focus.y; farAt.z = focus.z;
    // Speicher: lange nicht gebrauchte Zellen aus dem Zwischenspeicher werfen
    for (const [key, it] of cache) if (it.used < useNo - 6) cache.delete(key);
    // Zellen knapp ausserhalb der Sichtweite: werden nach und nach vorausberechnet
    ahead = cellsAround(FD[0], FD[1], FD[2], R, N, FAR + CELL * 1.5).filter((c) => !cache.has(c.key));
    ready = true;
  }

  /* Vorrechnen: pro Bild eine noch fehlende Zelle im Ring um die Sichtweite berechnen, damit beim
     Neuverteilen nichts mehr gerechnet werden muss (sonst kurzer Ruckler). */
  function prefetch() {
    while (ahead.length) { const c = ahead.pop(); if (!cache.has(c.key)) { chunkItems(c); return; } }
  }
  const moved = (a, f) => Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z);

  return {
    update(focus, force) {
      if (force || !ready || moved(farAt, focus) > FAR_STEP) rebuild(focus);
      else if (moved(nearAt, focus) > NEAR_STEP) rebuildNear(focus);
      else prefetch();
    },
    setVisible(v) { group.visible = v; },
    count: () => kinds.reduce((n, k) => n + k.close.total() + k.mid.total() + k.far.total(), 0),
    dispose() {
      scene.remove(group); group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
      rockGeos.forEach((g) => g.dispose()); vineGeos.forEach((g) => g?.dispose()); ivyMat?.dispose(); exo.forEach((e) => e.dispose());
    },
  };
}
