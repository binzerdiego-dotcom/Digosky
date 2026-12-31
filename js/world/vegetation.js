/* Bäume (Laub- und Nadelbäume) und Büsche (07a) – prozedural gebaut, als Instanzen gezeichnet.
   Pro Art ein InstancedMesh für die ganze Umgebung (wenige Zeichenaufrufe). Nahe Bäume volles Modell,
   ferne Bäume vereinfacht. Lage und Grösse kommen aus dem Seed der Welt.
   Verteilt wird auf dem Kugel-Raster (js/world/sphere.js, Zellen von ~256 m): jeder Baum steht an einer
   festen Stelle des Planeten und senkrecht zur Planetenmitte. Die Instanzen hängen an einem Anker nahe der
   Kamera (Floating Origin), der bei jedem Neuverteilen mitwandert.
   Prompt 07a: Wald und Büsche folgen den Biomen (js/world/planetshape.js): dichter Wald mit Unterholz,
   einzelne Büsche auf Wiesen, dichtes Gesträuch im Hochland und im Sumpf, kaum etwas in Steppe und Tundra.
   Prompt 07b: Auf anderen Planeten kommen exotische Pflanzen aus dem Pflanzen-Generator (js/world/exoflora.js)
   dazu (Kakteen, Riesenpilze, Kristalle, Palmen, Baumriesen …), je nach Familien im Steckbrief.
   Prompt 07c: Felsen liegen jetzt in js/world/rocks.js. Jede Pflanze hat eine feste Nummer; abgeerntete Pflanzen
   (js/player/mining.js) stehen in removed und werden nicht mehr gezeichnet. Ein Teil der Büsche trägt Beeren.
   Seit 4.42: Laubkronen aus vielen Laubballen an Ästen (drei Wuchsformen), Tannen mit hängenden Astlagen, Helligkeit
   je Ecke (innen dunkel, aussen und oben hell) und eigenes Licht fürs Laub (leafLight in js/render/foliage.js). */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, mixSeed } from '../core/rng.js';
import { anchor } from '../core/origin.js';
import { matteFoliage, leafLight } from '../render/foliage.js';
import { ruinSite, RUIN_RADIUS, CELL, cellN } from './ruins.js';
import { cellsAround, cellDir, tangentBasis } from './sphere.js';
import { inOutpost } from './outpost.js';
import { inDeposit } from './deposits.js';
import { inCrash } from './crashsite.js';
import { makeBarkTexture, makeLeafTexture, makeNeedleTexture, LEAF_TEX } from '../render/textures.js';
import { createSectored } from '../render/sectors.js';
import { createExoKinds, exofloraTick } from './exoflora.js';

const CLOSE = 160;         // bis hier volle Bäume mit Schatten (Schattenbereich ist kleiner)
const NEAR = 380;          // bis hier volle Bäume ohne Schatten
const FAR = 1500;          // bis hier vereinfachte Bäume
const BUSH_FAR = 700;      // Büsche (07a) nur bis hier
const MAX_CLOSE = 900, MAX_MID = 1100, MAX_FAR = 3600;   // je Art und Sektor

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

/* Helligkeit (und leichter Farbstich) je Ecke: fn(v) → Zahl oder [r, g, b]. Ersetzt die Schatten, die sich Blätter
   im Inneren der Krone gegenseitig geben. */
function shade(g, fn) {
  const p = g.attributes.position, col = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const c = fn(v.fromBufferAttribute(p, i)), a = typeof c === 'number' ? [c, c, c] : c;
    col[i * 3] = a[0]; col[i * 3 + 1] = a[1]; col[i * 3 + 2] = a[2];
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const step01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* Viereckige Karte, deren Normalen von einem Mittelpunkt weg zeigen (weiches Kronenlicht) */
function card(center, size, rotY, tilt, from, droop = 0) {
  const g = new THREE.PlaneGeometry(size, size, 2, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, -Math.abs(x) * droop); }   // leicht hängend
  g.rotateX(tilt); g.rotateY(rotY); g.translate(center.x, center.y, center.z);
  const n = g.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(from).normalize(); v.y = v.y * 0.8 + 0.3; v.normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return g;
}

/* Rundes, leicht beuliges Laub-Volumen mit weichen Normalen: ganze Krone in der Ferne (Blatt-Karten verschwinden dort
   durch Mipmaps), dazu die Beeren */
function crownBlob(center, rx, ry, rz, r, detail = 1) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-3);                         // gemeinsame Ecken, sonst sieht man jedes Dreieck
  const p = g.attributes.position, v = new THREE.Vector3(), o1 = r() * 10, o2 = r() * 10;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const bump = 1 + Math.sin(v.x * 3.1 + o1) * Math.sin(v.z * 2.7 + o2) * 0.14 + Math.sin(v.y * 4.3 + o1) * 0.07;
    p.setXYZ(i, center.x + v.x * rx * bump, center.y + v.y * ry * bump, center.z + v.z * rz * bump);
  }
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

/* Wuchsformen der Laubbäume: Breite und Höhe der Krone (× Kronenradius), Höhe der Kronenmitte und des ersten Astes
   (× Baumhöhe), Anzahl der Laubballen, wie rund oder locker (Ballen-Radius × Kronenradius) */
const FORMS = {
  eiche: { w: 1.16, h: 0.84, mid: 0.68, fork: 0.3, balls: 12, ball: 0.44 },     // breit und knorrig
  linde: { w: 0.94, h: 1.06, mid: 0.64, fork: 0.28, balls: 12, ball: 0.43 },    // hohes Oval
  ahorn: { w: 1.02, h: 0.94, mid: 0.68, fork: 0.32, balls: 11, ball: 0.47 },    // rundlich, grosse Ballen
};
const GOLD = 2.39996;

/* Laubbaum: Stamm, Äste zu den Laubballen, je Ballen Blatt-Karten – innen dunkle, aussen helle. Kein fester Kern: Den
   sah man als dunkle Kugel zwischen den Blättern. Die Ballen liegen auf der Aussenseite einer Kronen-Form (unten
   offen, dort sieht man Äste); zwischen ihnen bleibt Himmel sichtbar. */
function broadleaf(seed, lod, form = FORMS.eiche) {
  const r = rng(seed), H = r.range(7, 11), bark = [], leaf = [];
  const lean = new THREE.Vector3(r.range(-0.4, 0.4), 0, r.range(-0.4, 0.4));
  const pts = [new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(lean.x * 0.3, H * 0.3, lean.z * 0.3), new THREE.Vector3(lean.x * 0.6, H * 0.55, lean.z * 0.6), new THREE.Vector3(lean.x, H * 0.82, lean.z)];
  const r0 = r.range(0.28, 0.38);
  const CR = r.range(3, 4.2), C = new THREE.Vector3(lean.x, H * form.mid, lean.z), RX = CR * form.w, RY = Math.min(CR * form.h, H * 0.98 - C.y + CR * 0.1);
  bark.push(lod ? farTrunk(r0, H * 0.75, lean) : tube(pts, r0, 0.07, 9));
  const trunkAt = (y) => { const t = Math.min(1, Math.max(0, y / (H * 0.82))); return new THREE.Vector3(lean.x * t, y, lean.z * t); };
  // Laubballen auf der Kronen-Form verteilen (goldener Winkel: gleichmässig, aber ohne sichtbares Muster)
  const balls = [], a0 = r() * 6.283;
  for (let i = 0; i < form.balls; i++) {
    const v = 1 - (i + 0.5) / form.balls * 1.42, q = Math.sqrt(Math.max(0, 1 - v * v)), a = a0 + i * GOLD + r.range(-0.3, 0.3), k = r.range(0.56, 0.74);
    const rad = CR * form.ball * r.range(0.82, 1.16) * (v > 0.7 ? 0.88 : 1);
    balls.push({ c: new THREE.Vector3(C.x + Math.cos(a) * q * RX * k, C.y + v * RY * k, C.z + Math.sin(a) * q * RX * k), r: rad });
  }
  // Helligkeit im Laub: innen und unten dunkel, aussen und oben hell
  const light = (p, k = 1) => {
    const d = Math.hypot((p.x - C.x) / RX, (p.y - C.y) / RY, (p.z - C.z) / RX), up = (p.y - C.y) / RY;
    return k * (0.58 + 0.5 * step01(0.3, 1.0, d)) * (0.93 + 0.12 * up);
  };
  if (lod) {
    // Fern: vier runde Laubmassen, zusammen so breit und hoch wie die nahe Krone
    for (let i = 0; i < 4; i++) {
      const a = a0 + i * 2.1, top = i === 3, k = top ? 0 : 0.42;
      const c = new THREE.Vector3(C.x + Math.cos(a) * RX * k, C.y + (top ? 0.3 : -0.12 + i * 0.08) * RY, C.z + Math.sin(a) * RX * k);
      leaf.push(crownBlob(c, RX * r.range(0.6, 0.68), RY * r.range(0.6, 0.7), RX * r.range(0.6, 0.68), r));
    }
    return { bark: mergeGeometries(bark.map((g) => { g.deleteAttribute('uv'); return g; })), leaf: shade(mergeGeometries(leaf), (p) => light(p, 0.98)), h: H };
  }
  balls.forEach((b, i) => {
    // Ast vom Stamm bis in den Ballen (die obersten sitzen direkt auf dem Stamm)
    if (i > 1) {
      const y0 = Math.max(H * form.fork, Math.min(H * 0.7, b.c.y - Math.hypot(b.c.x, b.c.z) * r.range(0.55, 0.85))), s0 = trunkAt(y0), m = s0.clone().lerp(b.c, 0.5);
      m.y -= 0.12 * CR * r.range(0.2, 0.8);
      bark.push(tube([s0, m, b.c], 0.11 + 0.012 * (form.balls - i > 6 ? 0 : 3), 0.025, 5));
    }
    for (let k = 0; k < 16; k++) {
      // die ersten drei Karten füllen die Mitte des Ballens und sind dunkler
      const inner = k < 3, u = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - u * u), d = b.r * (inner ? 0.12 : 0.42 + 0.5 * Math.sqrt(r()));
      const c = new THREE.Vector3(b.c.x + q * Math.cos(a) * d, b.c.y + u * d * 0.85, b.c.z + q * Math.sin(a) * d);
      // Normalen: vom Ballen weg, etwas zur ganzen Krone hin gemischt (Ballen und Krone sind beide rund beleuchtet)
      const from = b.c.clone().lerp(C, 0.35), tone = r.range(0.88, 1.12) * (inner ? 0.6 : 1), ye = r();
      leaf.push(shade(card(c, b.r * (inner ? 1.7 : r.range(0.95, 1.3)), inner ? k * 1.05 + r() * 0.5 : r() * 6.283, inner ? r.range(-0.4, 0.4) : r.range(-1.25, 1.25), from, 0.18), (p) => { const l = light(p, tone); return [l * (1 + 0.12 * ye), l * (1 + 0.03 * ye), l * (1 - 0.08 * ye)]; }));
    }
  });
  return { bark: mergeGeometries(bark), leaf: mergeGeometries(leaf), h: H };
}
const eiche = (seed, lod) => broadleaf(seed, lod, FORMS.eiche), linde = (seed, lod) => broadleaf(seed, lod, FORMS.linde), ahorn = (seed, lod) => broadleaf(seed, lod, FORMS.ahorn);

/* Ein Nadelast: Streifen vom Stamm nach aussen, der durchhängt und an der Spitze leicht aufsteigt, quer wie ein Dach
   (die Seitenzweige hängen herab, so sieht man auch von der Seite dichte Nadeln). Am Stamm dunkel, Spitze hell. */
function fanBranch(y, ang, len, wide, rise, sag, hang, tone) {
  const pos = [], nor = [], uv = [], col = [], idx = [], ca = Math.cos(ang), sa = Math.sin(ang), N = 2;
  for (let i = 0; i <= N; i++) {
    const t = i / N, out = t * len, h = y + rise * out - sag * len * (i === 1 ? 1 : 0);
    const w = wide * [0.75, 1, 0.42][i];
    for (const side of [-1, 0, 1]) {
      const a = Math.abs(side), l = tone * (0.34 + 0.72 * Math.pow(t, 0.8)) * (1 - a * 0.16);
      pos.push(ca * out - sa * w * side, h - a * w * hang, sa * out + ca * w * side);
      const n = new THREE.Vector3(ca * 0.7 - sa * side * 0.6, 0.62, sa * 0.7 + ca * side * 0.6).normalize();
      nor.push(n.x, n.y, n.z); uv.push(0.02 + t * 0.96, side * 0.5 + 0.5); col.push(l, l, l);
    }
  }
  for (let i = 0; i < N; i++) for (const q of [0, 1]) { const a = i * 3 + q; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/* Nadelbaum (Fichte): Astlagen mit unregelmässig langen Ästen, unten hängend, oben aufgerichtet, schlanke Spitze */
function conifer(seed, lod) {
  const r = rng(seed), H = r.range(11, 17), bark = [], leaf = [];
  const r0 = r.range(0.25, 0.33), RB = H * r.range(0.2, 0.235), Y0 = H * 0.1;
  const radius = (t) => RB * Math.pow(1 - t, 0.88) + 0.16;              // Kronenradius nach Höhe (t = 0 unterste Lage)
  bark.push(lod ? farTrunk(r0, H * 0.5, null) : tube([new THREE.Vector3(0, -0.3, 0), new THREE.Vector3(0, H * 0.5, 0), new THREE.Vector3(0, H * 0.99, 0)], r0, 0.03, 8));
  if (lod) {
    for (let w = 0; w < 5; w++) {
      const t0 = w / 5, y0 = Y0 + t0 * (H - Y0) - H * 0.035, h = H * (0.3 - t0 * 0.08), rad = radius(t0) * 0.92;
      const g = new THREE.ConeGeometry(rad, h, 8, 1);
      g.translate(0, y0 + h / 2, 0); g.deleteAttribute('uv');
      // Unterseite dunkel, unter der nächsten Lage dunkel, zum Rand hin hell
      leaf.push(shade(g, (p) => (p.y > y0 + h * 0.5 ? 0.62 : Math.hypot(p.x, p.z) < rad * 0.4 ? 0.35 : 1.0)));
    }
    return { bark: mergeGeometries(bark.map((g) => { g.deleteAttribute('uv'); return g; })), leaf: mergeGeometries(leaf), h: H };
  }
  const whorls = 21;
  for (let w = 0; w < whorls; w++) {
    const t = w / whorls, y = Y0 + (H * 0.965 - Y0) * Math.pow(t, 0.92), n = Math.max(5, Math.round(7 - t * 2.4));
    for (let i = 0; i < n; i++) {
      const len = radius(t) * r.range(0.74, 1.16), ang = i / n * 6.283 + w * 1.1 + r.range(-0.3, 0.3);
      leaf.push(fanBranch(y + r.range(-0.3, 0.3) * H * 0.025, ang, len, len * r.range(0.4, 0.52) + 0.06, -0.3 + t * 0.85, 0.09 * (1 - t), 0.85 - t * 0.3, r.range(0.84, 1.16) * (0.86 + 0.22 * t)));
    }
  }
  // Spitze: schmaler, senkrechter Trieb aus drei Karten
  for (let i = 0; i < 3; i++) leaf.push(fanBranch(H * 0.955, i * 2.1 + 0.4, 0.1, 0.13, 7.5, 0, 0.6, 1.1));
  return { bark: mergeGeometries(bark), leaf: mergeGeometries(leaf), h: H };
}

/* Busch: kurze Zweige aus dem Boden, rundliche, unten abgeflachte Laubmasse aus Blatt-Karten mit dichtem Kern.
   berries: Beerenstrauch – Trauben aus kleinen roten Beeren aussen auf der Laubmasse (sichtbarer Rohstoff) */
function bush(seed, lod, berries = false) {
  const r = rng(seed), H = r.range(1.1, 1.7), CR = r.range(0.95, 1.35), bark = [], leaf = [];
  const c = new THREE.Vector3(r.range(-0.1, 0.1), H * 0.46, r.range(-0.1, 0.1));
  const light = (p, k = 1) => k * (0.46 + 0.6 * step01(0.3, 1.0, Math.hypot((p.x - c.x) / CR, (p.y - c.y) / (H * 0.55), (p.z - c.z) / CR))) * (0.72 + 0.32 * step01(0, H * 0.6, p.y));
  if (lod) {
    leaf.push(crownBlob(c, CR * 0.95, H * 0.5, CR * 0.95, r));
    bark.push(farTrunk(0.06, 0.4, null));
    return { bark: mergeGeometries(bark.map((g) => { g.deleteAttribute('uv'); return g; })), leaf: shade(mergeGeometries(leaf), (p) => light(p, 1)), h: H };
  }
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * 6.283 + r() * 0.5;
    const e = new THREE.Vector3(Math.cos(a) * CR * 0.6, H * r.range(0.5, 0.8), Math.sin(a) * CR * 0.6);
    bark.push(tube([new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(e.x * 0.3, e.y * 0.45, e.z * 0.3), e], 0.045, 0.012, 3));
  }
  // Fünf Laubballen: vier rundherum bis auf den Boden, einer oben
  const a0 = r() * 6.283;
  for (let b = 0; b < 5; b++) {
    const a = a0 + b * 1.571 + r.range(-0.25, 0.25), top = b === 4, br = CR * r.range(0.48, 0.6);
    const bc = new THREE.Vector3(c.x + (top ? 0 : Math.cos(a) * CR * 0.44), top ? H * 0.68 : H * r.range(0.3, 0.46), c.z + (top ? 0 : Math.sin(a) * CR * 0.44));
    for (let k = 0; k < 12; k++) {
      const inner = k < 3, u = r() * 1.7 - 0.7, an = r() * 6.283, q = Math.sqrt(Math.max(0, 1 - u * u)), d = br * (inner ? 0.1 : 0.4 + 0.5 * Math.sqrt(r()));
      const p = new THREE.Vector3(bc.x + q * Math.cos(an) * d, Math.max(H * 0.14, bc.y + u * d * 0.8), bc.z + q * Math.sin(an) * d), tone = r.range(0.86, 1.14) * (inner ? 0.62 : 1);
      leaf.push(shade(card(p, br * (inner ? 1.6 : r.range(1.0, 1.35)), inner ? k * 1.05 : r() * 6.283, inner ? r.range(-0.3, 0.3) : r.range(-1.2, 1.2), bc.clone().lerp(c, 0.35), 0.15), (v) => light(v, tone)));
    }
  }
  let berry = null;
  if (berries) {
    const bs = [];
    for (let k = 0; k < 16; k++) {
      const u = r.range(-0.3, 0.75), a = r() * 6.283, s = Math.sqrt(1 - u * u);
      const at = c.clone().add(new THREE.Vector3(s * Math.cos(a) * CR * 0.82, u * H * 0.42, s * Math.sin(a) * CR * 0.82));
      for (let b = 0; b < 5; b++) {
        const g = crownBlob(new THREE.Vector3(), 1, 1, 1, () => 0, 0);         // runde Beere aus 20 Dreiecken
        g.scale(...Array(3).fill(r.range(0.035, 0.05)));
        bs.push(g.translate(at.x + r.range(-0.06, 0.06), at.y - b * 0.03 + r.range(-0.03, 0.03), at.z + r.range(-0.06, 0.06)));
      }
    }
    berry = mergeGeometries(bs);
    bs.forEach((g) => g.dispose());
  }
  return { bark: mergeGeometries(bark), leaf: mergeGeometries(leaf), berry, h: H };
}
const berryBush = (seed, lod) => bush(seed, lod, true);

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
    // Ausgleich: Alpha je Mip-Stufe anheben.
    matteFoliage(sh);
    leafLight(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
        { vec2 tx = dFdx(vMapUv * ${LEAF_TEX}.0), ty = dFdy(vMapUv * ${LEAF_TEX}.0);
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
  const T = makeBarkTexture();
  const barkMat = new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normal, roughness: 0.95, normalScale: new THREE.Vector2(1.2, 1.2) });
  // vertexColors: Helligkeit je Ecke (shade). Kein alphaToCoverage: An jedem Blattrand schiene Himmel durch (helle Punkte in der Krone).
  const mkLeafMat = (tex, s) => {
    const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.38, vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0, envMapIntensity: 0.7 });
    windify(m, s);
    return m;
  };
  const leafMats = [mkLeafMat(makeLeafTexture(11, { hue: [84, 112, 40] }), 0.02), mkLeafMat(makeLeafTexture(12, { hue: [92, 115, 42] }), 0.02), mkLeafMat(makeNeedleTexture(13), 0.01)];
  // Fern-Laub: geschlossene Kronen, Farbe passend zum Blatt-Mittelwert
  const farLeafMats = [0x51682a, 0x5c6c2d, 0x30492a].map((c) => {
    const m = new THREE.MeshStandardMaterial({ color: c, vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.7 });
    m.onBeforeCompile = (sh) => { matteFoliage(sh); leafLight(sh, { flip: false }); };
    return m;
  });
  const farBarkMat = new THREE.MeshStandardMaterial({ color: 0x4a3c30, roughness: 0.95 });
  const berryMat = new THREE.MeshStandardMaterial({ color: 0x8a0c1c, roughness: 0.32, metalness: 0, envMapIntensity: 1.2 });
  const flora = terrain.profile.flora;

  const group = new THREE.Group();
  scene.add(group);
  /* Arten: je Art drei Stufen – nah mit Schatten (ein Stück), mittel und fern (je 4 Sektoren nach
     Richtung, damit alles hinter der Kamera weggeschnitten wird). Teile: Rinde und Laub (oder Nadeln). */
  const kinds = [];
  /* key: Name für Ausbeute und Hinweis (js/world/resources.js), h: Höhe der Pflanze bei Grösse 1 */
  const addKind = (build, leafMat, s, farLeafMat, key) => {
    const near = build(s, 0), far = build(s, 1), small = build === bush || build === berryBush;
    const nearParts = [{ geo: near.bark, mat: barkMat }, { geo: near.leaf, mat: leafMat, color: true, noAO: true }];
    if (near.berry) nearParts.push({ geo: near.berry, mat: berryMat, shadow: false });
    kinds.push({
      close: createSectored(group, nearParts, { sectors: 1, perSector: MAX_CLOSE, castShadow: true }),
      mid: createSectored(group, nearParts, { sectors: 4, perSector: MAX_MID }),
      far: createSectored(group, [{ geo: far.bark, mat: farBarkMat }, { geo: far.leaf, mat: farLeafMat, color: true }], { sectors: 4, perSector: MAX_FAR, receiveShadow: false }),
      reach: small ? BUSH_FAR : FAR, tint: small, key, h: near.h,
    });
  };
  addKind(eiche, leafMats[0], mixSeed(seed, 101), farLeafMats[0], 'laub');
  addKind(linde, leafMats[1], mixSeed(seed, 102), farLeafMats[1], 'laub');
  addKind(ahorn, leafMats[0], mixSeed(seed, 103), farLeafMats[0], 'laub');
  addKind(conifer, leafMats[2], mixSeed(seed, 104), farLeafMats[2], 'nadel');
  addKind(conifer, leafMats[2], mixSeed(seed, 105), farLeafMats[2], 'nadel');
  addKind(bush, leafMats[1], mixSeed(seed, 106), farLeafMats[1], 'busch');          // Art 5: Büsche
  addKind(berryBush, leafMats[1], mixSeed(seed, 107), farLeafMats[1], 'beeren');   // Art 6: Beerensträucher
  // Exotische Arten (07b): ab Index EXO, je Art nah/mittel/fern wie die Bäume
  const EXO = kinds.length, exo = createExoKinds(terrain.profile, seed);
  for (const e of exo) {
    let h = 1;
    for (const p of e.near) { p.geo.computeBoundingBox(); h = Math.max(h, p.geo.boundingBox.max.y); }
    kinds.push({
      close: createSectored(group, e.near, { sectors: 1, perSector: MAX_CLOSE, castShadow: true }),
      // kleine Pflanzen: volle Form nur bis CLOSE, dahinter schon die einfache Form
      mid: createSectored(group, e.spec.big ? e.near : e.far, { sectors: 4, perSector: MAX_MID }),
      far: createSectored(group, e.far, { sectors: 4, perSector: MAX_FAR, receiveShadow: false }),
      reach: e.spec.reach || (e.spec.big ? FAR : BUSH_FAR), tint: false, key: e.key, h,
    });
  }

  /* Pro Zelle: Liste der Pflanzen (einmal berechnet, dann zwischengespeichert).
     Je Eintrag 10 Zahlen: Welt-Position (x, y, z), oben (x, y, z), Grösse, Drehung, Art, Nummer. */
  const S = 10;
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
  const dry = terrain.profile.liquid === 'none';       // ohne Flüssigkeit liegt der Boden auch unter 0
  const onGround = (h, lift) => { const r = R + (dry ? h : Math.max(0, h)) + lift; P.x = D[0] * r; P.y = D[1] * r - R; P.z = D[2] * r; };
  function chunkItems(c) {
    let it = cache.get(c.key);
    if (it) { it.used = useNo; return it; }
    const r = rng(mixSeed(seed, c.face, c.i, c.j, 3)), trees = [];
    // feste Nummer je Pflanze: Zelle × 2048 + laufende Nummer (bleibt gleich, solange die Verteilung gleich bleibt)
    const idBase = ((c.face * N + c.i) * N + c.j) * 2048;
    // An der Absturzstelle (Prompt 18) fehlen die Pflanzen, ihre Nummer bleibt aber vergeben (gefällte Bäume alter Welten)
    let no = 0;
    const add = (P, s, rot, kind) => {
      if (!inCrash(terrain, P, 2)) trees.push(P.x, P.y, P.z, D[0], D[1], D[2], s, rot, kind, idBase + no);
      no++;
    };
    const ruin = ruinSite(terrain, c.face, c.i, c.j);           // in Ruinen wachsen keine Bäume
    const blocked = (p) => (ruin && Math.hypot(p.x - ruin.p.x, p.y - ruin.p.y, p.z - ruin.p.z) < RUIN_RADIUS) || inOutpost(terrain, p, 3) || inDeposit(terrain, p, 1.5);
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
      add(P, 0.75 + sc * 0.6, rot, kind);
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
      // etwa jeder dritte Busch trägt Beeren (gleicher Zufall wie die Grösse, die Verteilung bleibt wie in 4.17)
      add(P, s * (0.9 + pick * 0.25), rot, (pick * 7.13) % 1 < 0.33 ? 6 : 5);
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
        add(P, s, rot, EXO + e);
      }
    }
    it = { trees: new Float64Array(trees), used: useNo };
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
     NEAR, so bleibt zwischen den Takten nie eine Lücke (doppelte Bäume dort decken sich fast genau). */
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
      for (let i = 0; i < t.length; i += S) {
        if (removed.size && removed.has(t[i + 9])) continue;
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
    for (const c of cellsAround(FD[0], FD[1], FD[2], R, N, FAR)) {
      const t = chunkItems(c).trees;
      for (let i = 0; i < t.length; i += S) {
        if (removed.size && removed.has(t[i + 9])) continue;
        const dd = dist(t, i, F);
        // Büsche sind klein: in der Ferne nicht mehr zu sehen, nur bis BUSH_FAR
        if (dd >= NEAR - FAR_STEP && dd <= kinds[t[i + 8]].reach) place(t, i, kinds[t[i + 8]].far, true);
      }
    }
    for (const k of kinds) k.far.finish();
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

  /* Abgeerntete Pflanzen (Nummern) und Suche für das Abbauen */
  let removed = new Set();
  const DN = [0, 0, 0];
  function findNear(pos, radius) {
    terrain.dirOf(pos, DN);
    const list = [];
    for (const c of cellsAround(DN[0], DN[1], DN[2], R, N, radius + 10)) {
      const t = chunkItems(c).trees;
      for (let i = 0; i < t.length; i += S) {
        const id = t[i + 9];
        if (removed.has(id)) continue;
        const d = Math.hypot(t[i] - pos.x, t[i + 1] - pos.y, t[i + 2] - pos.z);
        if (d > radius) continue;
        const k = kinds[t[i + 8]], s = t[i + 6];
        // Bäume erreicht man am Stamm, Büsche und kleine Pflanzen haben etwas Umfang
        list.push({ id, t: t.slice(i, i + S), d, s, key: k.key, h: k.h * s, rad: k.tint ? 0.9 * s : k.h * s < 3 ? 0.5 * s : 0.45 });
      }
    }
    return list;
  }

  return {
    update(focus, force) {
      if (force || !ready || moved(farAt, focus) > FAR_STEP) rebuild(focus);
      else if (moved(nearAt, focus) > NEAR_STEP) rebuildNear(focus);
      else prefetch();
    },
    setVisible(v) { group.visible = v; },
    findNear,
    remove(id) { removed.add(id); if (ready) rebuild(F); },
    setRemoved(list) { removed = new Set(list || []); if (ready) rebuild(F); },
    removedList: () => [...removed],
    count: () => kinds.reduce((n, k) => n + k.close.total() + k.mid.total() + k.far.total(), 0),
    dispose() {
      scene.remove(group); group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
      exo.forEach((e) => e.dispose()); berryMat.dispose();
    },
  };
}
