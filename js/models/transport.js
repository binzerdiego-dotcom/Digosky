/* Formen für den Transport in der Basis (Prompt 17b): Förderband (einfach und doppelt), Rohr mit Glas-Stücken,
   Schleusen an den Enden, Waren auf dem Band und kleine Fracht-Drohne. Eigenes Design aus Baukasten-Formen.

   Ein Weg ist eine Liste gleich weit entfernter Punkte { x, y, z, tx, ty, tz, rx, rz, s, g }: Lage des Bands, Richtung,
   Richtung nach rechts, Weg-Länge und Höhe des Bodens darunter. Feste Teile kommen in eine Gruppe (danach bake),
   laufende Bänder und Flüssigkeiten in eigene Netze mit laneMaterial (verschieben ihre Textur je Bahn). */
import * as THREE from 'three';
import { roundedBox as rbox, softCylinder, ring, tube, fuse, organicRock, merge, smooth } from '../render/shapes.js';
import { MAT } from '../render/materials.js';
import { RESOURCES } from '../world/resources.js';
import { baseMats, adder, box, grp } from './base.js';
import { freighter } from './factories.js';

export const LANES = 64, LANE_X = 0.265;                 // höchstens so viele Bahnen; Abstand der Bahnen zur Mitte
const BELT_W = 0.44, TEX = 0.5;                          // Breite des Gummis, Länge eines Musters (m)

/* ---------- laufende Bahnen ---------- */
/* Gummiband mit Pfeil-Rippen */
function beltTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#3a3c40'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) { const v = 40 + (i * 37) % 40; g.fillStyle = `rgba(${v},${v},${v + 3},.35)`; g.fillRect((i * 53) % 128, (i * 97) % 128, 2, 1); }
  for (const [off, col, w] of [[5, '#15161a', 12], [0, '#74777d', 9]]) {
    g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round';
    for (const y of [-32, 32, 96, 160]) { g.beginPath(); g.moveTo(4, y + 14 + off); g.lineTo(64, y - 14 + off); g.lineTo(124, y + 14 + off); g.stroke(); }
  }
  g.fillStyle = 'rgba(210,205,190,.16)'; g.fillRect(0, 0, 5, 128); g.fillRect(123, 0, 5, 128);
  return wrap(new THREE.CanvasTexture(c));
}
/* Flüssigkeit im Glas: Schlieren und Blasen */
function flowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 26; i++) { const x = (i * 47) % 128, y = (i * 83) % 128, r = 2 + (i * 7) % 6; for (const oy of [-128, 0, 128]) { g.fillStyle = i % 3 ? 'rgba(255,255,255,.75)' : 'rgba(90,90,90,.4)'; g.beginPath(); g.ellipse(x, y + oy, r, r * (i % 4 ? 1.1 : 3), 0, 0, 7); g.fill(); } }
  return wrap(new THREE.CanvasTexture(c));
}
const wrap = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

/* Material, dessen Textur je Bahn (Attribut aLane) um offsets[bahn] weiterläuft */
function laneMaterial(mat, offsets) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uLane = { value: offsets };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aLane;\nuniform float uLane[${LANES}];`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        { float laneOff = uLane[int(aLane + 0.5)];
        #ifdef USE_MAP
          vMapUv.y -= laneOff;
        #endif
        #ifdef USE_BUMPMAP
          vBumpMapUv.y -= laneOff;
        #endif
        }`);
  };
  return mat;
}
export function laneMaterials() {
  const offsets = new Float32Array(LANES), b = beltTexture();
  return {
    offsets,
    belt: laneMaterial(new THREE.MeshStandardMaterial({ map: b, bumpMap: b, bumpScale: 1.2, roughness: 0.86, metalness: 0 }), offsets),
    flow: laneMaterial(new THREE.MeshPhysicalMaterial({ map: flowTexture(), vertexColors: true, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.08 }), offsets),
  };
}
export const laneStep = (m) => m / TEX;                  // Meter auf dem Band → Verschiebung der Textur

/* ---------- Formen entlang eines Wegs ---------- */
/* Punkt neben dem Weg: x nach rechts, y nach oben (senkrecht zur Neigung) */
function at(p, x, y) { return [p.x + p.rx * x - p.tx * p.ty * y, p.y + p.th * y, p.z + p.rz * x - p.tz * p.ty * y]; }
/* geschlossenes Profil [[x, y], …] (gegen den Uhrzeigersinn) am Weg entlangziehen */
function sweep(path, profile, round = false) {
  const pos = [], nor = [], n = profile.length;
  const nrm = profile.map((a, i) => { const b = profile[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
  const cx = profile.reduce((a, p) => a + p[0], 0) / n, cy = profile.reduce((a, p) => a + p[1], 0) / n;
  const dir = (p, e) => [p.rx * e[0] - p.tx * p.ty * e[1], p.th * e[1], p.rz * e[0] - p.tz * p.ty * e[1]];
  const radial = (v) => { const l = Math.hypot(v[0] - cx, v[1] - cy) || 1; return [(v[0] - cx) / l, (v[1] - cy) / l]; };
  for (let i = 0; i + 1 < path.length; i++) {
    const p = path[i], q = path[i + 1];
    for (let e = 0; e < n; e++) {
      const v0 = profile[e], v1 = profile[(e + 1) % n], n0 = round ? radial(v0) : nrm[e], n1 = round ? radial(v1) : nrm[e];
      const a = at(p, ...v0), b = at(p, ...v1), c = at(q, ...v1), d = at(q, ...v0);
      pos.push(...a, ...c, ...b, ...a, ...d, ...c);
      const pa = dir(p, n0), pb = dir(p, n1), qa = dir(q, n0), qb = dir(q, n1);
      nor.push(...pa, ...qb, ...pb, ...pa, ...qa, ...qb);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
const circle = (r, n = 12, x = 0, y = 0) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
/* Rechteck mit gebrochenen Ecken */
const chamfer = (x0, y0, x1, y1, c) => [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c], [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];

/* Fläche einer Bahn (Gummi): x = Mitte der Bahn, dir = Laufrichtung (+1 mit dem Weg, −1 dagegen) */
export function laneSurface(path, x, dir, lane, w = BELT_W) {
  const pos = [], nor = [], uv = [], ln = [];
  for (let i = 0; i + 1 < path.length; i++) {
    const p = path[i], q = path[i + 1], hw = w / 2;
    const L0 = at(p, x - hw, 0), R0 = at(p, x + hw, 0), L1 = at(q, x - hw, 0), R1 = at(q, x + hw, 0), np = at(p, 0, 1), up = [np[0] - p.x, np[1] - p.y, np[2] - p.z];
    const v0 = dir * p.s / TEX, v1 = dir * q.s / TEX;
    pos.push(...L0, ...R0, ...R1, ...L0, ...R1, ...L1); uv.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
    for (let k = 0; k < 6; k++) { nor.push(...up); ln.push(lane); }
  }
  return laneGeo(pos, nor, uv, ln);
}
/* Flüssigkeit in einem Glas-Stück: runder Schlauch in der Farbe des Rohstoffs */
export function laneLiquid(path, r, dir, lane, id) {
  const g = sweep(path, circle(r, 10), true), n = g.attributes.position.count, uv = [], ln = new Float32Array(n).fill(lane), col = [];
  const c = new THREE.Color(RESOURCES[id]?.color || '#6ab0c8').lerp(new THREE.Color(RESOURCES[id]?.hi || '#fff'), 0.25);
  for (let i = 0; i + 1 < path.length; i++) for (let e = 0; e < 10; e++) { const v0 = dir * path[i].s / TEX, v1 = dir * path[i + 1].s / TEX, u0 = e / 5, u1 = (e + 1) / 5; uv.push(u0, v0, u1, v1, u1, v0, u0, v0, u0, v1, u1, v1); }
  for (let i = 0; i < n; i++) col.push(c.r, c.g, c.b);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aLane', new THREE.BufferAttribute(ln, 1)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
function laneGeo(pos, nor, uv, ln) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aLane', new THREE.Float32BufferAttribute(ln, 1));
  return g;
}

/* ---------- Förderband: Rahmen, Rollen, Beine, Antrieb ---------- */
export function beltFrame(g, path, hw, double) {
  const M = baseMats(), add = adder(g), len = path[path.length - 1].s;
  for (const s of [-1, 1]) {
    add(sweep(path, chamfer(s * hw - 0.03, -0.15, s * hw + 0.03, 0.07, 0.014)), M.white);            // Wangen
    add(sweep(path, chamfer(s * (hw + 0.034) - 0.006, -0.075, s * (hw + 0.034) + 0.006, -0.03, 0.004)), M.orange);   // Zierstreifen
  }
  if (double) add(sweep(path, chamfer(-0.028, -0.12, 0.028, 0.05, 0.012)), M.white);
  add(sweep(path, chamfer(-hw + 0.02, -0.14, hw - 0.02, -0.1, 0.01)), M.dark);                      // Blech unter dem Band
  // Achsen der Rollen aussen an den Wangen
  each(path, 0.5, 0.3, len - 0.3, (p, a) => { for (const s of [-1, 1]) add(softCylinder(0.026, 0.024, 0.006, 8).rotateZ(Math.PI / 2), M.steel, ...rel(p, s * (hw + 0.04), 0.02)).rotation.y = a; });
  // Beine: Pfosten bis in den Boden, Fussplatte, Querstrebe; hohe Beine mit Kreuz
  // (über einem anderen Band keine, dafür an beiden Seiten der Brücke)
  const leg = (p, a) => {
    const l = grp(g, p.x, 0, p.z, a), h = p.y - 0.12 - p.g;
    for (const s of [-1, 1]) {
      add(box(0.06, h + 0.3, 0.06, 0.012), M.dark, s * (hw - 0.05), p.g + (h - 0.3) / 2, 0, l);
      add(box(0.17, 0.035, 0.17, 0.01), M.iron, s * (hw - 0.05), p.g + 0.02, 0, l);
    }
    add(box(2 * hw - 0.08, 0.05, 0.045, 0.01), M.dark, 0, p.y - 0.17, 0, l);
    if (h > 0.55) add(box(2 * hw - 0.1, 0.035, 0.035, 0.008), M.iron, 0, p.g + 0.2, 0, l);
    if (h > 0.95) for (const s of [-1, 1]) add(tube([[-(hw - 0.06), p.g + 0.22, 0], [hw - 0.06, p.y - 0.2, 0]].map((v) => [v[0] * s, v[1], v[2]]), 0.014, 5), M.iron, 0, 0, 0, l);
  };
  const ds = path[1].s, span = path.map((p, i) => { const k = Math.round(0.25 / ds); return path.slice(Math.max(0, i - k), i + k + 1).some((q) => q.over); });
  const ends = path.filter((p, i) => span[i] !== (span[i + 1] ?? span[i]) || span[i] !== (span[i - 1] ?? span[i])).filter((p, i, list) => !i || p.s - list[i - 1].s > ds * 1.5);
  for (const p of ends) leg(p, Math.atan2(p.tx, p.tz));
  each(path, 1.7, 0.75, len - 0.75, (p, a) => { if (!span[path.indexOf(p)] && !ends.some((q) => Math.abs(q.s - p.s) < 0.6)) leg(p, a); });
  // Antrieb in der Mitte: Motor quer unter dem Band
  each(path, 9, Math.min(1.6, len / 2), len - 0.8, (p, a) => {
    if (span[path.indexOf(p)]) return;
    const l = grp(g, p.x, p.y, p.z, a);
    add(rbox(0.26, 0.2, 0.3, 0.04, 2), M.orange, hw + 0.13, -0.11, 0, l);
    add(softCylinder(0.085, 0.3, 0.02, 14).rotateX(Math.PI / 2), M.darkBlue, hw + 0.13, -0.12, 0.26, l);
    for (let i = 0; i < 4; i++) add(ring(0.09, 0.008, 14).rotateX(Math.PI / 2), M.dark, hw + 0.13, -0.12, 0.17 + i * 0.06, l);
  });
}
const rel = (p, x, y) => at(p, x, y);
/* fn(Punkt, Drehung um y) alle step Meter zwischen a und b, gleichmässig verteilt */
function each(path, step, a, b, fn) {
  if (b < a) { if (path.length > 2) { const p = path[path.length >> 1]; fn(p, Math.atan2(p.tx, p.tz)); } return; }
  const n = Math.max(1, Math.round((b - a) / step)), ds = path[1].s;
  for (let i = 0; i <= n; i++) { const p = path[Math.max(0, Math.min(path.length - 1, Math.round((a + (b - a) * i / n) / ds)))]; fn(p, Math.atan2(p.tx, p.tz)); }
}

/* ---------- Rohr: Stahl mit Flanschen, dazwischen Glas-Stücke, auf Böcken ----------
   Gibt die Glas-Stücke zurück (Liste von Wegen) */
export function pipeFrame(g, path) {
  const M = baseMats(), add = adder(g), ds = path[1].s, len = path[path.length - 1].s, glass = [];
  let i = 0;
  const steelN = Math.round(1.3 / ds), glassN = Math.round(0.9 / ds), end = path.length - 1;
  while (i < end) {
    let j = Math.min(end, i + steelN);
    if (end - j < glassN + steelN * 0.6) j = end;
    add(sweep(path.slice(i, j + 1), circle(0.1, 14), true), M.blue);
    for (const k of [i, j]) if (k > 0 && k < end) flange(add, path[k]);
    if (j >= end) break;
    const k = j + glassN;
    glass.push(path.slice(j, k + 1));
    add(sweep(path.slice(j, k + 1), circle(0.105, 14), true), M.glass).castShadow = false;
    i = k;
  }
  each(path, 1.7, 0.7, len - 0.7, (p, a) => {
    const l = grp(g, p.x, 0, p.z, a), h = p.y - 0.12 - p.g;
    add(box(0.07, h + 0.3, 0.07, 0.014), M.dark, 0, p.g + (h - 0.3) / 2, 0, l); add(box(0.24, 0.04, 0.2, 0.012), M.iron, 0, p.g + 0.02, 0, l);
    add(box(0.26, 0.05, 0.1, 0.015), M.dark, 0, p.y - 0.12, 0, l);
    add(new THREE.TorusGeometry(0.115, 0.016, 8, 20), M.steel, 0, p.y, 0, l);
  });
  return glass;
}
function flange(add, p) {
  const f = add(softCylinder(0.145, 0.05, 0.01, 18).rotateX(Math.PI / 2), baseMats().steel, p.x, p.y, p.z);
  f.rotation.set(-Math.asin(p.ty), Math.atan2(p.tx, p.tz), 0, 'YXZ');
}

/* ---------- Schleuse am Ende eines Bands (steht an der Wand des Gebäudes) ----------
   o: { x, z, a (Drehung, +Z zeigt vom Gebäude weg), y (Band), g (Boden), hw, pipe, back (so weit nach hinten bis zur Wand) } */
export function gate(g, o) {
  const M = baseMats(), add = adder(g), l = grp(g, o.x, 0, o.z, o.a), w = 2 * o.hw + 0.3, back = o.back ?? 0.12, D = 0.5 + back;
  if (o.pipe) {                                        // Rohr: Verteiler-Block mit Flansch und Handrad
    add(rbox(0.5, o.y + 0.24 - o.g + 0.3, 0.42, 0.05, 2), M.darkBlue, 0, (o.y + 0.24 + o.g - 0.3) / 2, 0.16, l);
    if (back > 0.2) add(softCylinder(0.13, back + 0.1, 0.02, 14).rotateX(Math.PI / 2), M.blue, 0, o.y, -back / 2, l);
    add(softCylinder(0.19, 0.09, 0.02, 20).rotateX(Math.PI / 2), M.steel, 0, o.y, 0.4, l);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(softCylinder(0.018, 0.03, 0.005, 6).rotateX(Math.PI / 2), M.iron, Math.cos(a) * 0.155, o.y + Math.sin(a) * 0.155, 0.45, l); }
    add(tube([[0, o.y + 0.2, 0.16], [0, o.y + 0.38, 0.16]], 0.022, 8), M.steel, 0, 0, 0, l); add(ring(0.13, 0.02, 22), M.red, 0, o.y + 0.38, 0.16, l);
    for (const s of [0, 1]) add(box(0.24, 0.018, 0.018, 0.005), M.red, 0, o.y + 0.38, 0.16, l).rotation.y = s * Math.PI / 2;
    add(box(0.54, 0.05, 0.46, 0.015), M.orange, 0, o.y + 0.02 - 0.3, 0.16, l);
    return;
  }
  const y = o.y, top = y + 0.5;
  add(rbox(w - 0.06, y - 0.16 - o.g + 0.35, 0.54, 0.04, 2), M.darkBlue, 0, (y - 0.16 + o.g - 0.35) / 2, 0.21, l);         // Sockel
  for (const s of [-1, 1]) add(rbox(0.09, 0.7, D, 0.03, 2), M.white, s * (w / 2 - 0.045), y + 0.18, D / 2 - back, l);
  add(rbox(w + 0.06, 0.1, D + 0.12, 0.035, 2), M.orange, 0, top + 0.03, D / 2 - back + 0.02, l);                                             // Dach
  add(rbox(w, 0.12, 0.06, 0.02, 2), M.white, 0, top - 0.07, 0.48, l);
  add(box(w - 0.12, 0.62, 0.03, 0.005), M.inside, 0, y + 0.2, 0.02, l);                                                              // dunkel innen
  // Gummi-Lamellen, die Ware schiebt sich hindurch
  const n = Math.round((w - 0.2) / 0.085);
  for (let i = 0; i < n; i++) { const m = add(box(0.075, 0.36, 0.012, 0.004), M.rubber, (i - (n - 1) / 2) * 0.085, y + 0.25, 0.42 + (i % 2) * 0.012, l); m.rotation.x = 0.05 + ((i * 7) % 5) * 0.035; }
  add(box(w * 0.5, 0.03, 0.02, 0.006), M.okGlow, 0, top - 0.065, 0.515, l).castShadow = false;                                    // Leuchtstreifen
  for (let i = 0; i < 5; i++) add(box(0.05, 0.05, 0.012, 0.003), i % 2 ? M.dark : M.yellow, (i - 2) * (w - 0.2) / 5, y - 0.2, 0.485, l);   // Warnstreifen
}

/* Einmündung in ein anderes Band: Umlenkrolle und ein kurzes Blech, über das die Ware hinunterrutscht */
export function chute(g, o) {
  const M = baseMats(), add = adder(g), l = grp(g, o.x, o.y, o.z, o.a);
  add(softCylinder(0.075, 2 * o.hw - 0.02, 0.015, 16).rotateZ(Math.PI / 2), M.steel, 0, -0.075, -0.02, l);
  for (const s of [-1, 1]) add(rbox(0.07, 0.24, 0.2, 0.03, 2), M.orange, s * o.hw, -0.04, -0.02, l);
  add(box(2 * o.hw - 0.08, 0.018, 0.2, 0.006), M.steel, 0, -0.055, 0.1, l).rotation.x = 0.42;
}

/* ---------- Waren auf dem Band ----------
   Je Form eine Geometrie mit Ecken-Farben; die Farbe des Rohstoffs kommt je Instanz dazu. */
const SHAPE_OF = { rock: 'lump', ore: 'lump', grains: 'lump', shard: 'lump', ice: 'lump', bar: 'bar', pane: 'pane', crystal: 'crystal', gem: 'crystal', lens: 'crystal', gas: 'can', drop: 'can', can: 'can', log: 'log', leaf: 'bale', berry: 'bale', spore: 'bale', ear: 'bale', bloom: 'bale', melon: 'lump', jar: 'can', tin: 'can' };
export const itemShape = (id) => SHAPE_OF[RESOURCES[id]?.icon] || 'crate';
export const ITEM_SHAPES = ['lump', 'bar', 'pane', 'crystal', 'can', 'log', 'bale', 'crate'];
const tones = {};
const tone = (v) => tones[v] || (tones[v] = new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v) }));
export function itemGeometry(shape) {
  const g = new THREE.Group(), add = adder(g);
  if (shape === 'lump') for (const [x, y, z, s, k] of [[0, 0.075, 0, 0.125, 1], [0.1, 0.05, 0.07, 0.075, 1.35], [-0.09, 0.05, 0.05, 0.08, 0.8], [0.03, 0.05, -0.12, 0.07, 1.6], [-0.05, 0.16, -0.02, 0.06, 1.25]]) add(smooth(organicRock(k * 100 | 0, s, 0.3)), tone(k), x, y, z);
  if (shape === 'bar') for (const [x, y, r] of [[-0.075, 0, 0.04], [0.075, 0, -0.05], [0, 0.082, 0.02]]) {
    const b = add(merge([new THREE.CylinderGeometry(0.062, 0.088, 0.075, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 2.4)]), tone(1.05), x, y + 0.038, 0); b.rotation.y = r;
  }
  if (shape === 'pane') { for (let i = 0; i < 4; i++) add(box(0.34, 0.016, 0.26, 0.005), tone(1 + i * 0.12), (i % 2) * 0.012, 0.03 + i * 0.026, 0); for (const s of [-1, 1]) add(box(0.03, 0.13, 0.29, 0.006), tone(0.35), s * 0.12, 0.065, 0); }
  if (shape === 'crystal') for (const [x, z, h, rx, rz, k] of [[0, 0, 0.27, 0.1, 0.05, 1.2], [0.08, 0.04, 0.19, 0.3, -0.4, 0.95], [-0.08, 0.03, 0.2, 0.2, 0.42, 1.05], [0.01, -0.09, 0.16, -0.5, 0, 0.85]]) {
    const m = add(new THREE.CylinderGeometry(0.028, 0.045, h * 0.75, 6).translate(0, h * 0.37, 0), tone(k), x, 0, z); m.rotation.set(rx, 0, rz);
    const t = add(new THREE.ConeGeometry(0.028, h * 0.28, 6).translate(0, h * 0.885, 0), tone(k * 1.25), x, 0, z); t.rotation.set(rx, 0, rz);
  }
  if (shape === 'can') { add(softCylinder(0.1, 0.24, 0.025, 16), tone(1), 0, 0.125, 0); add(softCylinder(0.045, 0.05, 0.01, 12), tone(0.3), 0, 0.27, 0); for (const y of [0.05, 0.2]) add(ring(0.1, 0.009, 18), tone(0.5), 0, y, 0); add(box(0.09, 0.09, 0.02, 0.004), tone(1.9), 0, 0.125, 0.094); }
  if (shape === 'log') for (const [x, y, r] of [[-0.07, 0.065, 0.065], [0.07, 0.06, 0.06], [0, 0.17, 0.06]]) { add(softCylinder(r, 0.36, 0.008, 12).rotateX(Math.PI / 2), tone(0.95), x, y, 0); for (const s of [-1, 1]) add(softCylinder(r * 0.82, 0.01, 0.002, 12).rotateX(Math.PI / 2), tone(1.8), x, y, s * 0.18); }
  if (shape === 'bale') { add(rbox(0.32, 0.2, 0.26, 0.055, 3), tone(1), 0, 0.105, 0); for (const s of [-1, 1]) add(box(0.025, 0.212, 0.272, 0.006), tone(0.4), s * 0.08, 0.105, 0); add(rbox(0.2, 0.04, 0.16, 0.018, 2), tone(1.3), 0, 0.205, 0); }
  if (shape === 'crate') { add(rbox(0.32, 0.2, 0.28, 0.025, 2), tone(1), 0, 0.105, 0); add(rbox(0.345, 0.04, 0.305, 0.015, 2), tone(0.75), 0, 0.205, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(box(0.035, 0.19, 0.035, 0.006), tone(0.4), sx * 0.155, 0.1, sz * 0.135); add(box(0.13, 0.09, 0.01, 0.003), tone(2), 0, 0.11, 0.144); add(box(0.11, 0.012, 0.11, 0.003), tone(1.8), 0, 0.228, 0); }
  return fuse(g);
}
/* Farbe eines Rohstoffs auf dem Band */
export function itemColor(id, out) { const R = RESOURCES[id]; return out.set(R?.color || '#999').lerp(new THREE.Color(R?.hi || '#fff'), ['bar', 'pane', 'crystal', 'gem', 'lens'].includes(R?.icon) ? 0.22 : 0.08); }

/* ---------- kleine Fracht-Drohne (wo kein Band hinkommt) ---------- */
export function cargoDrone() {
  const f = freighter(false);
  f.root.scale.setScalar(0.42);
  return f;
}
