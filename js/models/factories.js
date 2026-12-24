/* Fabriken und Handel für die Basis (Prompt 17b): Schmelze → Lichtbogenofen, Raffinerie → Grossraffinerie,
   Montagehalle → Robotik-Werk, Kristall-Veredler → Resonanz-Veredler, Handelsterminal → Frachthafen.
   Eigenes Design aus Baukasten-Formen und -Materialien, gleiche Koordinaten wie js/models/base.js
   (Boden y = 0, Mitte im Ursprung, Vorderseite +Z, P = Tiefe des Fundaments).

   Bewegte Teile wie in js/models/machines.js, dazu { obj, tick(t, k, dt, it) }: eigene Bewegung jedes Bild,
   t = Zeit (s), k = läuft 0..1 (sanft), it.res = Ware, an der gerade gearbeitet wird, it.phase = 0..1 im Flug-Takt
   der Fracht-Drohne (Handelsterminal). */
import * as THREE from 'three';
import { bake, roundedBox as rbox, softCylinder, tube, ring, lathe, capsule, dome, arch, extrude, fuse } from '../render/shapes.js';
import { MAT } from '../render/materials.js';
import { RESOURCES } from '../world/resources.js';
import { FLIGHT } from '../player/recipes.js';
import { corrugated } from './hut.js';
import { baseMats, adder, flat, grp, box, barrel, crate, lamp } from './base.js';
import { cabinet, beacon, flood } from './machines.js';

let M = null;
const mats = () => {
  M = M || baseMats();
  M.brick = M.brick || MAT.stone(0xa86a50, 0); M.brickDark = M.brickDark || MAT.stone(0x7c4c3c, 0);
  M.graphite = M.graphite || MAT.dark(0x24262a); M.deck = M.deck || MAT.paint(0x6a7076, { wear: 0.9, rough: 0.7 });
  M.copper = M.copper || MAT.metal(0xc97f52);
  return M;
};
const colorOf = (id, hi = 0) => new THREE.Color(RESOURCES[id]?.color || '#8b9096').lerp(new THREE.Color(RESOURCES[id]?.hi || '#fff'), hi);
/* Leuchtmaterial nur für dieses eine Gebäude (Stärke ändert sich mit dem Betrieb) */
const ownGlow = (color, strength = 1) => new THREE.MeshStandardMaterial({ color: 0x120a06, emissive: color, emissiveIntensity: strength, roughness: 0.6 });
const smooth = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/* Leiter: zwei Holme und Sprossen, senkrecht bei (x, z), Blick nach ry */
function ladder(add, g, x, z, ry, y0, y1, mat) {
  const l = grp(g, x, 0, z, ry);
  for (const s of [-1, 1]) add(tube([[s * 0.18, y0, 0], [s * 0.18, y1, 0]], 0.02, 6), mat, 0, 0, 0, l);
  for (let y = y0 + 0.2; y < y1; y += 0.3) add(tube([[-0.18, y, 0], [0.18, y, 0]], 0.014, 5), mat, 0, 0, 0, l);
}
/* Rundbühne um einen Turm: Gitterboden und Geländer */
function platform(add, x, y, z, r, mat) {
  add(new THREE.RingGeometry(r * 0.45, r, 28).rotateX(-Math.PI / 2), M.iron, x, y + 0.03, z).material = M.deck;
  add(ring(r, 0.03, 30), mat, x, y + 0.01, z);
  add(ring(r - 0.02, 0.018, 30), mat, x, y + 0.72, z); add(ring(r - 0.02, 0.012, 30), mat, x, y + 0.4, z);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; add(tube([[0, 0, 0], [0, 0.72, 0]], 0.014, 5), mat, x + Math.cos(a) * (r - 0.02), y, z + Math.sin(a) * (r - 0.02)); }
}
/* Handrad an einer Leitung */
function valve(add, x, y, z, axis = 'z') {
  const w = ring(0.11, 0.018, 18), s = tube([[0, 0, 0], [0, 0.14, 0]], 0.018, 6);
  if (axis === 'z') { w.rotateX(Math.PI / 2); add(w, M.red, x, y, z + 0.14); add(s, M.steel, x, y, z).rotation.x = Math.PI / 2; }
  else { add(w, M.red, x, y + 0.14, z); add(s, M.steel, x, y, z); }
}

/* ======================================================================== Schmelze */
/* Giesslinie: Kokillen wandern von der Rinne weg, der Barren darin kühlt von weissglühend auf Metallfarbe ab */
function castingLine(add, g, x0, x1, y, z, n, moving) {
  const L = x1 - x0, cx = (x0 + x1) / 2;
  for (const s of [-1, 1]) add(box(L + 0.2, 0.14, 0.07, 0.02), M.yellow, cx, y - 0.1, z + s * 0.24);
  for (let i = 0; i <= Math.round(L / 0.18); i++) add(softCylinder(0.035, 0.44, 0.008, 8).rotateX(Math.PI / 2), M.steel, x0 + i * 0.18, y - 0.1, z);
  for (const x of [x0 + 0.15, cx, x1 - 0.15]) for (const s of [-1, 1]) { add(box(0.07, y - 0.14, 0.07, 0.015), M.iron, x, (y - 0.14) / 2, z + s * 0.22); add(box(0.16, 0.04, 0.16, 0.01), M.dark, x, 0.03, z + s * 0.22); }
  add(rbox(0.34, 0.3, 0.3, 0.04, 2), M.darkBlue, x1 - 0.1, y - 0.36, z);                 // Antrieb
  const tray = extrude([[-0.13, 0], [0.13, 0], [0.165, 0.11], [0.13, 0.11], [0.11, 0.035], [-0.11, 0.035], [-0.13, 0.11], [-0.165, 0.11]], 0.4, 0.008);
  const barGeo = extrude([[-0.105, 0], [0.105, 0], [0.13, 0.075], [-0.13, 0.075]], 0.32, 0.015);
  const root = new THREE.Group(), list = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(tray, M.graphite), mat = new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.9, roughness: 0.38, emissive: 0xff5a14, emissiveIntensity: 0 });
    const b = new THREE.Mesh(barGeo, mat);
    const c = new THREE.Group(); c.add(m, b); b.position.y = 0.035; c.position.set(0, y - 0.05, z); root.add(c); list.push({ c, b, mat });
  }
  const hot = new THREE.Color(0xffb060), warm = new THREE.Color(0xff4a10);
  let ph = 0;
  moving.push({ obj: root, tick(t, k, dt, it) {
    ph = (ph + dt * 0.055 * k * (n / 6)) % 1;
    const base = colorOf(it.res || 'eisenbarren', 0.15);
    list.forEach((e, i) => {
      const u = (i / n + ph) % 1;
      e.c.position.x = x0 + u * L;
      e.c.position.y = y - 0.05 - smooth(0.93, 1, u) * 0.12 - smooth(0.07, 0, u) * 0.12;
      const heat = 1 - smooth(0.05, 0.72, u);
      e.mat.color.copy(base);
      e.mat.emissive.copy(warm).lerp(hot, heat * heat);
      e.mat.emissiveIntensity = heat * 4.5;
      e.b.visible = u > 0.04;
      e.c.scale.setScalar(Math.min(1, smooth(0, 0.05, u), 1 - smooth(0.96, 1, u)) * 0.98 + 0.02);
    });
  } });
}

export function buildSchmelze(g, tier, P) {
  mats();
  const add = adder(g), moving = [], solids = [], arc = tier >= 1, fx = -1.2, fz = -0.5;
  add(box(5.2, P, 4.2, 0.08, 2), M.concrete, 0, -P / 2, 0);
  add(box(2.7, 0.05, 1.5, 0.015), M.deck, 1.15, 0.025, 0.85);
  for (let i = 0; i < 8; i++) add(box(0.17, 0.012, 0.1, 0.004), i % 2 ? M.dark : M.yellow, -0.05 + i * 0.34, 0.054, 1.62).rotation.y = 0.6;
  const heat = ownGlow(0xff6a1c, 1), white = ownGlow(0xffc070, 1);
  if (!arc) {
    // gemauerter Schachtofen mit Eisenringen, Bühne und Kamin
    add(softCylinder(1.2, 0.26, 0.05, 28), M.stoneDark, fx, 0.13, fz);
    add(lathe([[1.02, 0], [1.08, 0.3], [1.1, 1.35], [1.0, 1.75], [0.72, 2.25], [0.46, 2.7], [0.42, 2.8], [0, 2.8]], 32), M.brick, fx, 0.2, fz);
    for (const [y, r] of [[0.42, 1.09], [0.98, 1.115], [1.54, 1.12], [2.0, 0.98], [2.45, 0.74]]) add(ring(r, 0.035, 34), M.iron, fx, y, fz);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + 0.5; add(box(0.07, 1.25, 0.05, 0.012), M.iron, fx + Math.cos(a) * 1.115, 0.98, fz + Math.sin(a) * 1.115).rotation.y = -a + Math.PI / 2; }
    add(softCylinder(0.34, 2.3, 0.03, 22), M.dark, fx, 4.05, fz);
    for (const y of [3.05, 3.9, 4.75]) add(ring(0.35, 0.035, 24), M.iron, fx, y, fz);
    add(lathe([[0.46, 0], [0.42, 0.05], [0.12, 0.26], [0, 0.28]], 20), M.iron, fx, 5.42, fz);
    for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283; add(box(0.03, 0.26, 0.03, 0.006), M.iron, fx + Math.cos(a) * 0.32, 5.3, fz + Math.sin(a) * 0.32); }
    platform(add, fx, 2.62, fz, 0.95, M.yellow);
    ladder(add, g, fx - 0.35, fz - 1.02, Math.PI, 0.1, 3.3, M.yellow);
    // Ofenmaul vorn: Bogen aus Eisen, dahinter Glut
    const mz = fz + 1.02;
    add(arch(0.66, 0.72, 0.12, 0.34, 0.02), M.iron, fx, 0.42, mz);
    add(box(1.0, 0.1, 0.5, 0.02), M.iron, fx, 0.38, mz + 0.06);
    add(new THREE.PlaneGeometry(0.72, 0.8), heat, fx, 0.8, mz + 0.03).castShadow = false;
    const lump = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 9; i++) { const m = add(lump, i % 3 ? heat : white, fx - 0.26 + (i % 5) * 0.13, 0.47 + Math.floor(i / 5) * 0.08, mz + 0.12); m.scale.set(0.09, 0.07, 0.08); m.castShadow = false; m.rotation.set(i, i * 2, 0); }
    // Schrägaufzug mit Kübel (links) bis zur Gicht
    const a0 = [-2.35, 0.35, 0.55], a1 = [-1.72, 2.95, fz + 0.2];
    for (const s of [-1, 1]) add(tube([[a0[0], a0[1], a0[2] + s * 0.2], [a1[0], a1[1], a1[2] + s * 0.2]], 0.035, 8), M.iron);
    for (let i = 1; i < 7; i++) { const u = i / 7, p = a0.map((v, j) => v + (a1[j] - v) * u); add(tube([[p[0], p[1], p[2] - 0.2], [p[0], p[1], p[2] + 0.2]], 0.02, 6), M.iron); }
    for (const u of [0.35, 0.7]) { const p = a0.map((v, j) => v + (a1[j] - v) * u); add(tube([[p[0] - 0.05, 0.05, p[2]], [p[0], p[1], p[2]]], 0.035, 8), M.iron); }
    add(rbox(0.42, 0.36, 0.5, 0.05, 2), M.orange, a0[0] + 0.02, 0.2, a0[2] + 0.62);
    add(box(0.62, 0.5, 0.7, 0.03), M.iron, a0[0] + 0.05, 0.25, a0[2] - 0.02);
    const bucket = new THREE.Group();
    const bk = new THREE.Mesh(lathe([[0.16, 0], [0.24, 0.05], [0.27, 0.34], [0.24, 0.34], [0.2, 0.08], [0, 0.07]], 18), M.dark); bucket.add(bk);
    const ore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1).scale(1, 0.5, 1), new THREE.MeshStandardMaterial({ color: 0x8c4a32, roughness: 0.9 })); ore.position.y = 0.3; bucket.add(ore);
    let up = 0;
    moving.push({ obj: bucket, tick(t, k, dt) {
      up = (up + dt * 0.11 * k) % 1;
      const u = up < 0.45 ? smooth(0, 0.45, up) : up < 0.55 ? 1 : 1 - smooth(0.55, 0.95, up);
      bucket.position.set(a0[0] + (a1[0] - a0[0]) * u, a0[1] + 0.12 + (a1[1] - a0[1]) * u, a0[2] + (a1[2] - a0[2]) * u);
      bucket.rotation.z = -smooth(0.44, 0.5, up) * (1 - smooth(0.52, 0.6, up)) * 1.5;
      ore.visible = up < 0.48;
    } });
    solids.push({ x: a0[0] + 0.05, z: a0[2] + 0.2, hw: 0.35, hd: 0.7, bottom: -P, top: 0.8 });
    beacon(add, g, fx + 0.7, 3.34, fz + 0.62, moving);
  } else {
    // Lichtbogenofen: gekühlter Kessel mit Deckel, drei Elektroden am Portal, dicke Absaugung zum Filterhaus
    add(softCylinder(1.32, 0.3, 0.05, 34), M.darkBlue, fx, 0.15, fz);
    add(lathe([[1.0, 0], [1.2, 0.18], [1.24, 1.2], [1.18, 1.3], [0, 1.3]], 36), M.white, fx, 0.28, fz);
    for (let i = 0; i < 4; i++) add(ring(1.255, 0.032, 40), i === 3 ? M.orange : M.copper, fx, 0.62 + i * 0.26, fz);
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; add(rbox(0.16, 0.86, 0.1, 0.03, 2), M.darkBlue, fx + Math.cos(a) * 1.25, 0.98, fz + Math.sin(a) * 1.25).rotation.y = -a + Math.PI / 2; }
    add(ring(1.14, 0.05, 40), white, fx, 1.6, fz).castShadow = false;                    // glühender Spalt unter dem Deckel
    add(lathe([[1.2, 0], [1.2, 0.08], [1.0, 0.26], [0.55, 0.4], [0, 0.42]], 36), M.steel, fx, 1.66, fz);
    // Portal hinten mit Auslegern, Elektroden (bewegt: heben und senken sich leicht)
    for (const s of [-1, 1]) add(rbox(0.2, 3.7, 0.24, 0.04, 2), M.orange, fx + s * 0.62, 1.85, fz - 1.36);
    add(rbox(1.6, 0.24, 0.3, 0.05, 2), M.orange, fx, 3.74, fz - 1.36);
    const el = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * 6.283 + Math.PI / 2, ex = fx + Math.cos(a) * 0.36, ez = fz + Math.sin(a) * 0.36;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.9, 18), M.graphite); rod.position.set(ex, 2.75, ez); el.add(rod);
      const clamp = new THREE.Mesh(softCylinder(0.17, 0.2, 0.02, 18), M.copper); clamp.position.set(ex, 3.3, ez); el.add(clamp);
      const arm = new THREE.Mesh(tube([[ex, 3.3, ez], [ex * 0.6 + fx * 0.4, 3.34, fz - 0.8], [fx + (i - 1) * 0.4, 3.34, fz - 1.3]], 0.055, 8), M.copper); el.add(arm);
      const tip = new THREE.Mesh(ring(0.115, 0.02, 18), white); tip.position.set(ex, 2.1, ez); el.add(tip);
    }
    moving.push({ obj: el, tick(t, k) { el.position.y = (1 - k) * 0.35 + k * 0.045 * Math.sin(t * 2.1) + k * 0.02 * Math.sin(t * 17); } });
    add(tube([[fx + 0.72, 1.95, fz - 0.4], [fx + 1.05, 2.9, fz - 0.8], [fx + 1.75, 3.1, -1.35], [fx + 2.3, 2.6, -1.4]], 0.24, 16), M.steel);
    add(rbox(1.6, 2.3, 1.0, 0.08, 2), M.white, 1.45, 1.2, -1.42);
    for (let i = 0; i < 6; i++) add(box(0.05, 2.1, 1.04, 0.01), M.steel, 0.78 + i * 0.27, 1.2, -1.42);
    add(rbox(1.66, 0.14, 1.06, 0.04, 2), M.orange, 1.45, 2.38, -1.42);
    add(softCylinder(0.24, 2.6, 0.03, 20), M.steel, 1.95, 3.7, -1.42);
    for (const y of [3.0, 4.2]) add(ring(0.25, 0.03, 22), M.dark, 1.95, y, -1.42);
    add(ring(0.24, 0.035, 22), M.redGlow, 1.95, 5.0, -1.42).castShadow = false;
    // Beschickung: Trichter mit Rutsche in den Deckel (links)
    add(lathe([[0.12, 0], [0.14, 0.25], [0.44, 0.75], [0.44, 0.95], [0.38, 0.95], [0.1, 0.28]], 20), M.yellow, -2.2, 2.0, fz + 0.5);
    add(tube([[-2.2, 2.05, fz + 0.5], [-1.95, 1.95, fz + 0.25], [-1.7, 1.95, fz + 0.1]], 0.13, 12), M.iron);
    for (const [dx, dz] of [[-0.25, 0.3], [0.2, 0.35], [-0.25, -0.2]]) add(tube([[-2.2 + dx, 0.05, fz + 0.5 + dz], [-2.2 + dx, 2.7, fz + 0.5 + dz]], 0.035, 8), M.iron);
    beacon(add, g, fx, 3.86, fz - 1.36, moving);
    solids.push({ x: 1.45, z: -1.42, hw: 0.85, hd: 0.55, bottom: -P, top: 2.5 });
    solids.push({ x: -2.2, z: fz + 0.55, hw: 0.32, hd: 0.36, bottom: -P, top: 2.8 });
  }
  // Glut flackert im Betrieb, glimmt sonst nach
  const flicker = new THREE.Object3D();
  moving.push({ obj: flicker, tick(t, k) {
    const f = 0.8 + 0.2 * Math.sin(t * 9.1) * Math.sin(t * 5.3 + 1) + 0.12 * Math.sin(t * 23);
    heat.emissiveIntensity = 0.12 + k * 3.6 * f; white.emissiveIntensity = 0.08 + k * (arc ? 9 : 6) * f * (arc ? 0.7 + 0.5 * (Math.sin(t * 41) > 0.2) : 1);
  } });
  // Abstich: Rinne vom Ofen zur Giesslinie, glühendes Metall darin
  const lineY = 0.92, zl = 0.72;
  const run = [[fx + 1.02, 1.2, fz + 0.45], [-0.05, 1.12, 0.35], [0.22, 1.08, zl]];
  add(tube(run, 0.12, 10), M.graphite);
  add(tube(run.map(([x, y, z]) => [x, y + 0.055, z]), 0.075, 8), heat).castShadow = false;
  add(tube([[-0.1, 0.05, 0.4], [-0.1, 1.05, 0.4]], 0.05, 8), M.iron);
  castingLine(add, g, 0.25, 2.25, lineY, zl, 6, moving);
  if (arc) castingLine(add, g, 0.25, 2.25, lineY, zl + 0.62, 6, moving);
  // Kühlwasser-Tank mit Leitung über der Linie und Sprühdüsen
  if (!arc) {
    add(softCylinder(0.52, 1.5, 0.06, 24), M.blue, 1.75, 0.95, -1.2);
    for (const y of [0.5, 1.4]) add(ring(0.525, 0.025, 28), M.steel, 1.75, y, -1.2);
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283; add(box(0.1, 0.22, 0.1, 0.02), M.iron, 1.75 + Math.cos(a) * 0.4, 0.1, -1.2 + Math.sin(a) * 0.4); }
    add(tube([[1.75, 1.72, -1.2], [1.75, 2.05, -1.2], [1.75, 2.05, 0.0], [1.75, 1.85, zl]], 0.045, 8), M.steel);
    barrel(add, 0.65, 0, -1.5, M.iron, g); barrel(add, 0.75, 0, -0.82, M.red, g);
    solids.push({ x: 1.75, z: -1.2, hw: 0.55, hd: 0.55, bottom: -P, top: 1.8 });
    solids.push({ x: 0.7, z: -1.15, hw: 0.3, hd: 0.62, bottom: -P, top: 0.9 });
  } else add(tube([[1.4, 2.3, -0.9], [1.4, 2.1, 0.1], [1.4, 1.8, zl]], 0.045, 8), M.steel);
  add(tube([[1.1, 1.8, zl], [2.1, 1.8, zl]], 0.045, 8), M.steel);
  for (const x of [1.2, 1.5, 1.8, 2.05]) add(lathe([[0.07, 0], [0.03, 0.12], [0, 0.12]], 10), M.dark, x, 1.66, zl);
  // Barren-Stapel auf Palette (vorne rechts) in der Farbe der Ware
  add(box(0.9, 0.12, 0.7, 0.02), M.wood, 2.0, 0.08, arc ? 1.75 : 1.6);
  const pal = new THREE.Group(), pm = new THREE.MeshStandardMaterial({ color: 0x8b9096, metalness: 0.95, roughness: 0.34 }), pg = extrude([[-0.1, 0], [0.1, 0], [0.075, 0.09], [-0.075, 0.09]], 0.3, 0.012);
  const bars = [];
  for (let l = 0; l < 3; l++) for (let i = 0; i < 6 - l; i++) { const b = new THREE.Mesh(pg); b.position.set(2.0 - 0.32 + i * 0.125 + l * 0.06, 0.14 + l * 0.092, arc ? 1.75 : 1.6); bars.push(b); pal.add(b); }
  const palMesh = new THREE.Mesh(fuse(pal), pm); palMesh.geometry.deleteAttribute('color');
  moving.push({ obj: palMesh, tick(t, k, dt, it) { pm.color.copy(colorOf(it.res || 'eisenbarren', 0.2)); } });
  cabinet(add, g, -2.15, 1.6, 0.3, moving);
  flood(add, g, 0.0, 2.75, -0.2, 0.7, 0.65, moving);
  add(tube([[0.0, 0.05, -0.28], [0.0, 2.6, -0.28]], 0.045, 8), M.iron);
  solids.push({ x: fx, z: fz, hw: 1.0, hd: 1.0, bottom: -P, top: 3.0 }, { x: fx, z: fz, hw: 0.72, hd: 1.2, bottom: -P, top: 2.6, rot: Math.PI / 4 });
  solids.push({ x: 1.25, z: arc ? zl + 0.31 : zl, hw: 1.15, hd: arc ? 0.62 : 0.3, bottom: -P, top: lineY });
  solids.push({ x: -2.15, z: 1.6, hw: 0.35, hd: 0.25, bottom: -P, top: 1.3, rot: 0.3 });
  return { solids, moving, spots: { smoke: arc ? [1.95, 5.1, -1.42] : [fx, 5.75, fz], steam: [1.7, 1.15, zl], top: [fx, 3.2, fz] } };
}

/* ======================================================================== Raffinerie */
export function buildRaffinerie(g, tier, P) {
  mats();
  const add = adder(g), moving = [], solids = [], big = tier >= 1;
  add(box(5.6, P, 4.4, 0.08, 2), M.concrete, 0, -P / 2, 0);
  add(box(5.1, 0.04, 3.9, 0.015), M.deck, 0, 0.02, 0);
  // Trennkolonnen: schlanke Türme mit Flanschen, Bühnen, Leiter und Kopfleitung
  const cols = big ? [[-1.95, -1.05, 5.6], [-0.95, -1.15, 4.7], [0.0, -1.2, 3.8]] : [[-1.85, -1.05, 4.9], [-0.7, -1.15, 3.7]];
  cols.forEach(([x, z, h], i) => {
    const r = 0.36 - i * 0.03, paint = i % 2 ? M.steel : M.white;
    add(lathe([[r + 0.16, 0], [r + 0.16, 0.08], [r + 0.04, 0.42], [r, 0.5]], 24), M.darkBlue, x, 0.04, z);
    add(lathe([[r, 0], [r, h - 0.7], [r * 0.82, h - 0.52], [r * 0.4, h - 0.4], [0, h - 0.38]], 26), paint, x, 0.5, z);
    for (let y = 1.2; y < h - 0.2; y += 0.85) add(ring(r + 0.012, 0.028, 26), y % 1.7 < 0.85 ? M.orange : M.iron, x, y, z);
    platform(add, x, h - 1.05, z, r + 0.42, M.yellow);
    add(tube([[x, h + 0.08, z], [x, h + 0.42, z], [x + 0.28, h + 0.55, z + 0.1], [x + 0.5, h + 0.3, z + 0.28], [x + 0.5, 2.2, z + 0.42]], 0.07, 10), M.steel);
    add(tube([[x + 0.5, 2.2, z + 0.42], [x + 0.5, 0.7, z + 0.42], [x + 0.7, 0.55, z + 0.6]], 0.07, 10), M.steel);
    solids.push({ x, z, hw: r + 0.12, hd: r + 0.12, bottom: -P, top: h });
  });
  ladder(add, g, cols[0][0], cols[0][1] - 0.42, Math.PI, 0.1, cols[0][2] - 0.4, M.yellow);
  // Kugeltank(s) auf Beinen
  const sph = big ? [[1.75, -0.95, 0.92], [1.75, 1.0, 0.72]] : [[1.65, -0.85, 0.95]];
  for (const [x, z, r] of sph) {
    const cy = r + 0.62;
    add(new THREE.SphereGeometry(r, 34, 24), M.white, x, cy, z);
    add(ring(r + 0.008, 0.03, 44), M.orange, x, cy, z);
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; add(tube([[x + Math.cos(a) * (r + 0.02), 0.05, z + Math.sin(a) * (r + 0.02)], [x + Math.cos(a) * (r - 0.02), cy, z + Math.sin(a) * (r - 0.02)]], 0.05, 8), M.steel); add(box(0.18, 0.05, 0.18, 0.012), M.dark, x + Math.cos(a) * (r + 0.02), 0.05, z + Math.sin(a) * (r + 0.02)); }
    add(softCylinder(0.16, 0.16, 0.02, 14), M.steel, x, cy + r + 0.04, z); valve(add, x, cy + r + 0.1, z, 'y');
    solids.push({ x, z, hw: r * 0.85, hd: r * 0.85, bottom: -P, top: cy + r });
  }
  // Wärmetauscher (liegend) mit Leitungen und Handrädern
  add(capsule(0.34, 2.3, 22).rotateZ(Math.PI / 2), big ? M.white : M.blue, -0.95, 0.85, 0.35);
  for (const x of [-1.75, -0.15]) { add(ring(0.355, 0.035, 26).rotateZ(Math.PI / 2), M.iron, x, 0.85, 0.35); add(box(0.14, 0.5, 0.6, 0.02), M.iron, x + (x < -1 ? 0.2 : -0.2), 0.28, 0.35); }
  add(tube([[-0.35, 1.15, 0.35], [-0.35, 1.55, 0.35], [0.4, 1.6, 0.2], [0.95, 1.55, -0.3]], 0.07, 10), M.copper);
  add(tube([[-1.55, 1.15, 0.35], [-1.55, 1.5, 0.2], [-1.6, 1.5, -0.6]], 0.07, 10), M.copper);
  valve(add, 0.4, 1.6, 0.24); valve(add, -1.55, 1.45, 0.3);
  // Rohrbündel vorn auf Böcken mit farbigen Ringen
  for (let i = 0; i < 3; i++) {
    add(tube([[-2.5, 0.34 + i * 0.16, 1.25], [0.6, 0.34 + i * 0.16, 1.25], [0.95, 0.34 + i * 0.16, 1.0], [0.95, 0.34 + i * 0.16, 0.0]], 0.055, 8), [M.steel, M.copper, M.steel][i]);
    for (const x of [-2.0, -0.6]) add(ring(0.062, 0.016, 14).rotateZ(Math.PI / 2), [M.yellow, M.blue, M.red][i], x, 0.34 + i * 0.16, 1.25);
  }
  for (const x of [-2.2, -0.9, 0.3]) add(box(0.08, 0.78, 0.2, 0.015), M.iron, x, 0.4, 1.25);
  // Schauglas-Säule: Flüssigkeit steigt im Takt der Arbeit, Farbe der Ware
  const tx = 0.55, tz = 0.85;
  flat(add(new THREE.CylinderGeometry(0.2, 0.2, 1.4, 20, 1, true), M.glass, tx + 0.1, 1.05, tz));
  for (const y of [0.32, 1.78]) add(softCylinder(0.25, 0.1, 0.02, 20), M.steel, tx + 0.1, y, tz);
  const liqM = ownGlow(0xffffff, 0.7), liq = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 1.36, 18).translate(0, 0.68, 0), liqM);
  liq.position.set(tx + 0.1, 0.37, tz);
  moving.push({ obj: liq, tick(t, k, dt, it) { liq.scale.y = 0.15 + 0.8 * (it.prog || 0); liqM.emissive.copy(colorOf(it.res || 'treibstoff', 0.15)); liqM.emissiveIntensity = 0.35 + k * 0.9; } });
  solids.push({ x: tx + 0.1, z: tz, hw: 0.25, hd: 0.25, bottom: -P, top: 1.8 });
  // Fackel (Sicherheitsflamme) auf dünnem Mast
  const flx = big ? 0.75 : 0.5, flz = -1.75, fh = big ? 6.0 : 5.0;
  add(softCylinder(0.07, fh, 0.01, 12), M.steel, flx, fh / 2, flz);
  for (const s of [-1, 1]) add(tube([[flx + s * 0.55, 0.05, flz + 0.15], [flx, fh * 0.55, flz]], 0.02, 6), M.iron);
  add(lathe([[0.08, 0], [0.16, 0.22], [0.14, 0.26], [0.06, 0.05]], 14), M.dark, flx, fh, flz);
  const fl = new THREE.Group(); fl.position.set(flx, fh + 0.2, flz);
  const f1 = new THREE.Mesh(lathe([[0, 0], [0.13, 0.16], [0.11, 0.36], [0.04, 0.72], [0, 0.85]], 12), MAT.glow(0xff7a1e, 5)), f2 = new THREE.Mesh(lathe([[0, 0], [0.07, 0.1], [0.05, 0.3], [0, 0.46]], 10), MAT.glow(0xffe0a0, 9));
  fl.add(f1, f2);
  moving.push({ obj: fl, tick(t, k) { fl.visible = k > 0.05; const w = 1 + 0.16 * Math.sin(t * 13) + 0.1 * Math.sin(t * 31); fl.scale.set(k * (2 - w), k * w, k * (2 - w)); fl.rotation.set(0.12 * Math.sin(t * 5.1), t * 2, 0.14 * Math.sin(t * 3.7)); } });
  cabinet(add, g, -2.35, 1.75, 0.2, moving);
  barrel(add, 1.75 + (big ? 0.6 : -0.3), 0, big ? 1.95 : 1.6, M.red, g);
  if (!big) { barrel(add, 2.1, 0, 1.55, M.red, g); barrel(add, 1.8, 0, 1.02, M.blue, g); solids.push({ x: 1.8, z: 1.4, hw: 0.6, hd: 0.6, bottom: -P, top: 0.88 }); }
  beacon(add, g, cols[0][0], cols[0][2] + 0.1, cols[0][1], moving);
  flood(add, g, 0.55, 2.7, -1.62, 0.15, 0.6, moving);
  solids.push({ x: -0.95, z: 0.35, hw: 1.2, hd: 0.4, bottom: -P, top: 1.2 }, { x: -0.95, z: 1.25, hw: 1.55, hd: 0.14, bottom: -P, top: 0.8 }, { x: -2.35, z: 1.75, hw: 0.35, hd: 0.25, bottom: -P, top: 1.3, rot: 0.2 });
  return { solids, moving, spots: { smoke: [cols[0][0] + 0.28, cols[0][2] + 0.75, cols[0][1] + 0.1], top: [0, 4.4, -0.8] } };
}

/* ======================================================================== Montagehalle */
/* Roboterarm mit zwei Gliedern. Ziele werden mit echter Kinematik angefahren, das Werkzeug zeigt nach unten. */
function robotArm(scale = 1) {
  const A = 0.86 * scale, B = 0.78 * scale, T = 0.34 * scale, V = MAT.vertex(), root = new THREE.Group();
  const part = (build) => { const p = new THREE.Group(), ad = adder(p); build(ad); const m = new THREE.Mesh(fuse(p), V); m.castShadow = true; m.receiveShadow = true; return m; };
  const s = scale, yaw = new THREE.Group(), sh = new THREE.Group(), el = new THREE.Group(), wr = new THREE.Group();
  root.add(part((ad) => { ad(lathe([[0.3 * s, 0], [0.3 * s, 0.08 * s], [0.2 * s, 0.14 * s], [0.18 * s, 0.24 * s], [0, 0.24 * s]], 22), M.dark); }), yaw);
  yaw.position.y = 0.24 * s;
  yaw.add(part((ad) => { ad(softCylinder(0.19 * s, 0.14 * s, 0.03 * s, 20), M.orange, 0, 0.07 * s, 0); for (const k of [-1, 1]) ad(rbox(0.07 * s, 0.34 * s, 0.26 * s, 0.03 * s, 2), M.orange, k * 0.13 * s, 0.26 * s, 0); ad(softCylinder(0.075 * s, 0.36 * s, 0.01, 14).rotateZ(Math.PI / 2), M.dark, 0, 0.34 * s, 0); }), sh);
  sh.position.y = 0.34 * s;
  // Oberarm und Unterarm liegen in +Y ihres Gelenks
  sh.add(part((ad) => { ad(extrude([[-0.09 * s, 0], [0.09 * s, 0], [0.065 * s, A], [-0.065 * s, A]], 0.15 * s, 0.025 * s).rotateY(Math.PI / 2), M.orange); ad(rbox(0.06 * s, A * 0.55, 0.05 * s, 0.015, 2), M.dark, 0.09 * s, A * 0.48, 0); ad(softCylinder(0.1 * s, 0.22 * s, 0.02 * s, 18).rotateZ(Math.PI / 2), M.dark, 0, A, 0); }), el);
  el.position.y = A;
  el.add(part((ad) => { ad(extrude([[-0.075 * s, -0.12 * s], [0.075 * s, -0.12 * s], [0.045 * s, B], [-0.045 * s, B]], 0.12 * s, 0.02 * s).rotateY(Math.PI / 2), M.white); ad(rbox(0.13 * s, 0.16 * s, 0.13 * s, 0.03 * s, 2), M.dark, 0, -0.12 * s, 0); ad(tube([[0.07 * s, 0, 0.05 * s], [0.11 * s, B * 0.5, 0.05 * s], [0.05 * s, B, 0]], 0.014 * s, 6), M.rubber); ad(softCylinder(0.06 * s, 0.14 * s, 0.012, 14).rotateZ(Math.PI / 2), M.dark, 0, B, 0); }), wr);
  wr.position.y = B;
  wr.add(part((ad) => { ad(softCylinder(0.05 * s, 0.14 * s, 0.01, 14), M.dark, 0, -0.08 * s, 0); ad(softCylinder(0.075 * s, 0.05 * s, 0.01, 16), M.orange, 0, -0.16 * s, 0); for (const k of [-1, 1]) ad(box(0.025 * s, 0.13 * s, 0.05 * s, 0.006), M.steel, k * 0.045 * s, -0.25 * s, 0); }));
  const tip = new THREE.Group(); tip.position.y = -T; wr.add(tip);
  /* Werkzeugspitze an (x, y, z) relativ zum Fuss des Arms stellen */
  function reach(x, y, z) {
    const a = Math.atan2(x, z), r = Math.max(0.12, Math.hypot(x, z)), h = y + T - 0.58 * s, d = Math.min(A + B - 0.01, Math.hypot(r, h));
    const up = Math.atan2(r, h) - Math.acos(Math.max(-1, Math.min(1, (A * A + d * d - B * B) / (2 * A * d))));
    const be = Math.PI - Math.acos(Math.max(-1, Math.min(1, (A * A + B * B - d * d) / (2 * A * B))));
    yaw.rotation.y = a; sh.rotation.x = up; el.rotation.x = be; wr.rotation.x = -(up + be);
  }
  return { root, reach, tip };
}

export function buildMontage(g, tier, P) {
  mats();
  const add = adder(g), moving = [], solids = [], big = tier >= 1, W = 5.9, D = 4.1, H = 2.6, RISE = 1.0;
  add(box(6.4, P, 4.8, 0.08, 2), M.concrete, 0, -P / 2, 0);
  add(box(W - 0.1, 0.04, D - 0.1, 0.01), M.deck, 0, 0.02, -0.05);
  for (const s of [-1, 1]) for (let i = 0; i < 15; i++) add(box(0.2, 0.01, 0.09, 0.003), i % 2 ? M.dark : M.yellow, -2.66 + i * 0.38, 0.046, s > 0 ? 1.92 : -0.62).rotation.y = 0.6;
  const frame = big ? M.white : M.orange, skin = big ? M.white : M.clad, dark = big ? M.darkBlue : M.cladDark;
  // Stahlrahmen: Bogenbinder über die Tiefe (Tonnendach), vorn offen
  const roofY = (u) => H + RISE * Math.sqrt(Math.max(0, 1 - u * u));               // u = −1..1 über die Breite
  const nx = 5;
  for (let i = 0; i < nx; i++) {
    const z = -D / 2 + 0.04 + i * (D - 0.08) / (nx - 1), pts = [];
    for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16, u = -Math.cos(a); pts.push([u * W / 2, H + RISE * Math.sin(a), z]); }
    add(tube(pts, 0.06, 8), frame);
    for (const s of [-1, 1]) { add(rbox(0.17, H, 0.17, 0.03, 2), frame, s * W / 2, H / 2, z); if (i === 0 || i === nx - 1) add(box(0.3, 0.05, 0.3, 0.015), M.dark, s * W / 2, 0.03, z); }
  }
  // Dachhaut aus Wellblech-Streifen, dazwischen Glas-Bänder
  const seg = 12;
  for (let k = 0; k < seg; k++) {
    const a0 = Math.PI * k / seg, a1 = Math.PI * (k + 1) / seg, p0 = [-Math.cos(a0) * W / 2, H + RISE * Math.sin(a0)], p1 = [-Math.cos(a1) * W / 2, H + RISE * Math.sin(a1)];
    const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), m = grp(g, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 + 0.07, 0); m.rotation.z = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
    if (k === 4 || k === 7) flat(add(new THREE.PlaneGeometry(L, D + 0.2).rotateX(-Math.PI / 2), M.glassHouse, 0, 0, 0, m));
    else add(box(L + 0.02, 0.05, D + 0.24, 0.015), k % 2 ? skin : dark, 0, 0, 0, m);
  }
  // Rückwand und Seitenwände: Blech unten, Fensterband oben
  const wall = (len, x, z, ry, port) => {
    const w = grp(g, x, 0, z, ry);
    for (const s of port ? [-1, 1] : [0]) {
      const l = port ? (len - 1.5) / 2 : len, c = port ? s * (0.75 + l / 2) : 0;
      const p = add(corrugated(l, 1.35, 0.025, 0.12), skin, c, 0.72, 0, w); p.rotation.x = Math.PI / 2;
      add(box(l, 1.35, 0.03, 0.01), dark, c, 0.72, -0.05, w);
    }
    if (port) { add(box(1.5, 0.2, 0.1, 0.02), dark, 0, 1.3, -0.02, w); for (const s of [-1, 1]) add(box(0.1, 1.2, 0.14, 0.02), M.yellow, s * 0.72, 0.6, 0, w); }
    add(box(len, 0.08, 0.14, 0.02), frame, 0, 1.44, 0, w); add(box(len, 0.08, 0.12, 0.02), frame, 0, H - 0.04, 0, w);
    flat(add(new THREE.PlaneGeometry(len, H - 1.5), M.glassHouse, 0, 1.44 + (H - 1.44) / 2, 0, w));
    for (let i = 1; i < 4; i++) add(box(0.05, H - 1.5, 0.05, 0.01), frame, -len / 2 + i * len / 4, 1.44 + (H - 1.44) / 2, 0.01, w);
  };
  wall(W - 0.15, 0, -D / 2 - 0.02, Math.PI, true); wall(D - 0.1, -W / 2 - 0.02, 0, -Math.PI / 2, true); wall(D - 0.1, W / 2 + 0.02, 0, Math.PI / 2, true);
  // Giebel hinten (Glas mit Sprossen), vorn Blende mit Schild
  const gab = [[-W / 2, 0]]; for (let k = 1; k < 16; k++) { const a = Math.PI * k / 16; gab.push([-Math.cos(a) * W / 2, RISE * Math.sin(a)]); } gab.push([W / 2, 0]);
  flat(add(extrude(gab, 0.02, 0), M.glassHouse, 0, H, -D / 2));
  for (const u of [-0.5, 0, 0.5]) add(box(0.05, roofY(u) - H, 0.06, 0.01), frame, u * W / 2, H + (roofY(u) - H) / 2, -D / 2);
  add(rbox(3.3, 0.52, 0.12, 0.05, 2), dark, 0, H + 0.36, D / 2 + 0.04);
  add(box(W - 0.2, 0.14, 0.14, 0.02), frame, 0, H + 0.02, D / 2);
  // Schild: Zahnrad mit Stern (Zeichen der Werkstätten), Leuchtstreifen
  const gear = []; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, r = i % 5 < 2 ? 0.2 : 0.155; gear.push([Math.cos(a) * r, Math.sin(a) * r]); }
  add(extrude(gear, 0.05, 0.008, [[[0.07, 0], [0, 0.07], [-0.07, 0], [0, -0.07]]]), M.orange, -1.25, H + 0.36, D / 2 + 0.12);
  for (let i = 0; i < 3; i++) flat(add(box(0.62, 0.05, 0.02, 0.008), i === 1 ? M.amber : M.cyan, -0.35 + i * 0.75, H + 0.36, D / 2 + 0.11));
  // Linie(n): Band quer durch die Halle, Werkstücke wandern, Arme greifen zu
  const lines = big ? [{ z: 0.45, arms: [[-1.25, -0.42], [1.05, -0.42]] }, { z: -1.05, arms: [[-0.2, -0.42 + 0.02], [1.9, -0.42]] }] : [{ z: 0.25, arms: [[-1.05, -0.72], [1.15, -0.72]] }];
  const y = 0.86, partGeo = {
    body: rbox(0.36, 0.14, 0.28, 0.03, 2), top: rbox(0.22, 0.12, 0.2, 0.03, 2), knob: softCylinder(0.05, 0.08, 0.01, 12),
  };
  for (const ln of lines) {
    const L = W - 0.7;
    add(box(L, 0.07, 0.5, 0.015), M.rubber, 0, y, ln.z);
    for (const s of [-1, 1]) add(box(L + 0.08, 0.15, 0.06, 0.015), M.white, 0, y, ln.z + s * 0.28);
    for (let i = 0; i < 6; i++) { const x = -L / 2 + 0.2 + i * (L - 0.4) / 5; for (const s of [-1, 1]) add(box(0.07, y - 0.05, 0.07, 0.012), M.iron, x, (y - 0.05) / 2, ln.z + s * 0.24); }
    for (const s of [-1, 1]) add(softCylinder(0.07, 0.52, 0.01, 14).rotateX(Math.PI / 2), M.steel, s * L / 2, y - 0.02, ln.z);
    // Prüf-Tunnel am Ende
    add(rbox(0.7, 0.56, 0.72, 0.07, 2), M.white, L / 2 - 0.55, y + 0.34, ln.z); flat(add(box(0.72, 0.05, 0.74, 0.01), M.cyan, L / 2 - 0.55, y + 0.5, ln.z));
    flat(add(new THREE.PlaneGeometry(0.42, 0.36), M.inside, L / 2 - 0.905, y + 0.26, ln.z)).rotation.y = -Math.PI / 2;
    flat(add(new THREE.PlaneGeometry(0.42, 0.36), M.inside, L / 2 - 0.195, y + 0.26, ln.z)).rotation.y = Math.PI / 2;
    const n = 5, work = new THREE.Group(), list = [], mat = new THREE.MeshStandardMaterial({ color: 0x9aa4ae, metalness: 0.6, roughness: 0.4 }), mat2 = new THREE.MeshStandardMaterial({ color: 0xf0f4f8, metalness: 0.4, roughness: 0.35 });
    for (let i = 0; i < n; i++) { const c = new THREE.Group(), a = new THREE.Mesh(partGeo.body, mat), b = new THREE.Mesh(partGeo.top, mat2), k1 = new THREE.Mesh(partGeo.knob, mat2); a.position.y = 0.1; b.position.set(-0.04, 0.22, 0); k1.position.set(0.13, 0.2, 0.05); c.add(a, b, k1); c.position.set(0, y + 0.02, ln.z); work.add(c); list.push({ c, b, k1 }); }
    // Takt: weiter wandern, stehen bleiben (Arme arbeiten), weiter wandern
    const st = { ph: 0, move: 0 }; let clock = Math.abs(ln.z) * 2;
    moving.push({ obj: work, tick(t, k, dt, it) {
      clock += dt * k; const cyc = (clock % 3.6) / 3.6, step = Math.floor(clock / 3.6) + smooth(0.68, 1, cyc);
      st.cyc = cyc; st.k = k;
      mat.color.copy(colorOf(it.res || 'bauteile', 0.1)); mat2.color.copy(colorOf(it.res || 'bauteile', 0.75));
      list.forEach((e, i) => { const u = ((i + step) / n) % 1; e.c.position.x = -L / 2 + 0.1 + u * (L - 0.2); e.b.visible = u > 0.3; e.k1.visible = u > 0.62; e.c.visible = u > 0.02 && u < 0.985; });
    } });
    // Arme: holen ein Teil aus der Kiste hinter sich und setzen es auf das Werkstück, dabei blitzt der Schweisspunkt
    ln.arms.forEach(([ax, az], j) => {
      const arm = robotArm(1), z0 = ln.z + az; arm.root.position.set(ax, 0.04, z0);
      const spark = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 1), MAT.glow(0xbfe8ff, 14)); arm.tip.add(spark);
      const held = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.09), mat2); held.position.y = -0.02; arm.tip.add(held);
      // Werkstück-Plätze stehen bei u = i / n: der nächste zum Arm
      let bx = 0, bd = 9; for (let i = 0; i < n; i++) { const x = -L / 2 + 0.1 + i / n * (L - 0.2); if (Math.abs(x - ax) < bd) { bd = Math.abs(x - ax); bx = x; } }
      const pick = [0.62 * (j ? 1 : -1), 0.52, 0.05], over = [bx - ax, y + 0.55, -az], down = [bx - ax, y + 0.3, -az], pos = [...pick];
      moving.push({ obj: arm.root, tick(t, k) {
        const c = ((st.cyc || 0) + j * 0.05) % 1, seq = [[0, over], [0.1, down], [0.48, down], [0.6, over], [0.78, [pick[0], pick[1] + 0.35, pick[2]]], [0.86, pick], [0.92, [pick[0], pick[1] + 0.35, pick[2]]], [1, over]];
        let a = seq[0], b = seq[1]; for (let i = 0; i < seq.length - 1; i++) if (c >= seq[i][0]) { a = seq[i]; b = seq[i + 1]; }
        const u = smooth(a[0], b[0], c), weld = c > 0.12 && c < 0.46;
        for (let i = 0; i < 3; i++) pos[i] = a[1][i] + (b[1][i] - a[1][i]) * u;
        if (weld) { pos[0] += Math.sin(t * 5) * 0.09; pos[2] += Math.cos(t * 5) * 0.06; }
        arm.reach(...pos);
        spark.visible = weld && k > 0.5 && Math.sin(t * 47 + j) > -0.3; spark.scale.setScalar(0.7 + 0.7 * Math.abs(Math.sin(t * 61)));
        held.visible = c > 0.88 || c < 0.1;
      } });
      // Teilekiste
      const kx = ax + pick[0], kz = z0 + pick[2];
      add(rbox(0.42, 0.36, 0.42, 0.03, 2), [M.blue, M.red][j % 2], kx, 0.24, kz); add(box(0.34, 0.04, 0.34, 0.01), M.steel, kx, 0.42, kz);
      for (let i = 0; i < 5; i++) add(box(0.09, 0.07, 0.09, 0.01), M.steel, kx - 0.1 + (i % 3) * 0.1, 0.46, kz - 0.08 + Math.floor(i / 3) * 0.14).rotation.y = i;
    });
    solids.push({ x: 0, z: ln.z, hw: L / 2, hd: 0.32, bottom: -P, top: y + 0.06 });
  }
  // Hallenlicht, Werkbank mit Bildschirm, Regal, Kabelkanal
  for (const x of [-1.6, 0, 1.6]) { add(box(1.1, 0.08, 0.18, 0.02), M.dark, x, H + 0.32, -0.1); flat(add(box(1.0, 0.03, 0.12, 0.008), M.bulb, x, H + 0.27, -0.1)); add(tube([[x, H + 0.36, -0.1], [x, roofY(x / (W / 2)), -0.1]], 0.012, 5), M.dark); }
  add(tube([[-W / 2 + 0.2, H - 0.12, -1.7], [W / 2 - 0.2, H - 0.12, -1.7]], 0.05, 8), M.orange);
  if (!big) {
    for (const yy of [0.35, 0.95, 1.55]) add(box(1.7, 0.05, 0.42, 0.01), M.steel, -1.7, yy, -1.72);
    for (const s of [-1, 1]) add(box(0.05, 1.7, 0.42, 0.01), M.iron, -1.7 + s * 0.85, 0.87, -1.72);
    for (let i = 0; i < 8; i++) add(rbox(0.3, 0.24, 0.32, 0.03, 2), [M.blue, M.red, M.yellow, M.green][i % 4], -2.35 + (i % 4) * 0.42, i < 4 ? 0.5 : 1.1, -1.7);
    solids.push({ x: -1.7, z: -1.72, hw: 0.88, hd: 0.24, bottom: -P, top: 1.7 });
  }
  cabinet(add, g, -2.72, 2.12, 0.15, moving);
  beacon(add, g, 1.5, H + 0.62, D / 2 + 0.04, moving);
  for (const x of [-2.1, 2.1]) lamp(add, g, x, H - 0.1, D / 2 + 0.05, 0.28);
  crate(add, 2.75, 0, 2.05, 0.2, 0.55, g);
  for (const s of [-1, 1]) for (const [z, hd] of [[-1.4, 0.68], [1.4, 0.68]]) solids.push({ x: s * W / 2, z, hw: 0.12, hd, bottom: -P, top: H });
  for (const s of [-1, 1]) solids.push({ x: s * 1.88, z: -D / 2, hw: 1.1, hd: 0.12, bottom: -P, top: H });
  solids.push({ x: 0, z: 0, hw: W / 2, hd: D / 2, bottom: H + 0.1, top: H + RISE * 0.8 });
  solids.push({ x: -2.72, z: 2.12, hw: 0.35, hd: 0.25, bottom: -P, top: 1.3, rot: 0.15 }, { x: 2.75, z: 2.05, hw: 0.3, hd: 0.3, bottom: -P, top: 0.55, rot: 0.2 });
  return { solids, moving, spots: { top: [0, H + RISE + 0.4, 0] } };
}

/* ======================================================================== Kristall-Veredler */
export function buildVeredler(g, tier, P) {
  mats();
  const add = adder(g), moving = [], solids = [], big = tier >= 1, n = big ? 6 : 4, R = big ? 1.62 : 1.5, CY = big ? 2.05 : 1.85;
  add(box(4.6, P, 4.2, 0.08, 2), M.concrete, 0, -P / 2, 0);
  // runder Sockel mit Stufen, Leuchtring und Kabeln nach aussen
  add(lathe([[2.0, 0], [2.0, 0.1], [1.92, 0.16], [1.55, 0.18], [1.5, 0.3], [0, 0.3]], 48), M.white, 0, 0, 0);
  add(ring(1.72, 0.035, 56), M.darkBlue, 0, 0.19, 0);
  flat(add(ring(1.3, 0.022, 56), M.cyan, 0, 0.31, 0));
  // Fassung in der Mitte: Kelch aus Metall, darin schwebt der Kristall
  add(lathe([[0.62, 0], [0.55, 0.12], [0.26, 0.28], [0.2, 0.62], [0.34, 0.86], [0.42, 0.98], [0.36, 0.98], [0.16, 0.7], [0, 0.68]], 32), M.steel, 0, 0.28, 0);
  add(ring(0.4, 0.03, 34), M.orange, 0, 1.26, 0);
  // Strahler: geschwungene Pylone rundherum, Linse zeigt auf den Kristall
  const beamM = new THREE.MeshBasicMaterial({ color: 0x8fdcff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const beams = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + Math.PI / n, p = grp(g, Math.cos(a) * R, 0.16, Math.sin(a) * R, -a);
    add(extrude([[0.26, 0], [0.5, 0], [0.42, CY * 0.55], [0.16, CY + 0.28], [-0.06, CY + 0.34], [-0.1, CY + 0.2], [0.02, CY + 0.05], [0.18, CY * 0.55]], 0.26, 0.04), i % 2 ? M.white : M.darkBlue, -0.25, 0, 0, p);
    add(softCylinder(0.13, 0.3, 0.025, 18).rotateZ(Math.PI / 2), M.dark, -0.3, CY - 0.16, 0, p);
    add(ring(0.11, 0.022, 20).rotateZ(Math.PI / 2), M.copper, -0.45, CY - 0.16, 0, p);
    flat(add(new THREE.SphereGeometry(0.08, 14, 10), M.cyan, -0.46, CY - 0.16, 0, p));
    add(tube([[0.2, 0.05, 0.1], [0.3, CY * 0.4, 0.17], [-0.1, CY, 0.12]], 0.022, 6), M.rubber, 0, 0, 0, p);
    const L = R - 0.62, b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, L, 8, 1, true).rotateZ(Math.PI / 2), beamM);
    const bg = new THREE.Group(); bg.rotation.y = -a; b.position.set(0.18 + L / 2, CY, 0); bg.add(b); beams.add(bg);
    solids.push({ x: Math.cos(a) * R, z: Math.sin(a) * R, hw: 0.24, hd: 0.24, bottom: -P, top: CY + 0.4, rot: -a });
  }
  moving.push({ obj: beams, tick(t, k, dt, it) { beams.visible = k > 0.03; beamM.opacity = k * (0.45 + 0.25 * Math.sin(t * 11) * Math.sin(t * 4.3)); beamM.color.copy(colorOf(it.res || 'energiezelle', 0.6)).multiplyScalar(2.4); } });
  // schwebender Kristall: Doppelspitze mit Facetten, Farbe der Ware, dreht sich
  const cm = new THREE.MeshPhysicalMaterial({ color: 0x9fd8ff, emissive: 0x3a8fff, emissiveIntensity: 1, roughness: 0.08, clearcoat: 1, flatShading: true, transparent: true, opacity: 0.93 });
  const cg = new THREE.Group(); cg.position.y = CY;
  const cr = (r, h, x = 0, yy = 0, rz = 0) => { const m = new THREE.Mesh(lathe([[0, -h], [r, -h * 0.35], [r * 0.92, h * 0.3], [0, h]], 7).toNonIndexed(), cm); m.geometry.computeVertexNormals(); m.position.set(x, yy, 0); m.rotation.z = rz; cg.add(m); };
  cr(0.24, 0.52); cr(0.1, 0.26, 0.2, -0.1, -0.5); cr(0.09, 0.22, -0.18, -0.14, 0.55);
  moving.push({ obj: cg, tick(t, k, dt, it) {
    cg.rotation.y += dt * (0.15 + k * 1.1); cg.position.y = CY + Math.sin(t * 1.3) * 0.05 - (1 - k) * 0.16;
    const c = colorOf(it.res || 'energiezelle', 0.1); cm.color.copy(c).lerp(new THREE.Color(0xffffff), 0.35); cm.emissive.copy(c); cm.emissiveIntensity = 0.25 + k * (0.9 + 1.4 * (it.prog || 0) + 0.3 * Math.sin(t * 7));
  } });
  // Kreisel-Ringe um den Kristall
  for (let i = 0; i < (big ? 3 : 2); i++) {
    const rg = new THREE.Group(); rg.position.y = CY; const r = 0.62 + i * 0.1;
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.026, 10, 56), i % 2 ? M.orange : M.steel); rg.add(m);
    for (let j = 0; j < 4; j++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), j % 2 ? M.dark : M.cyan); b.position.set(Math.cos(j * Math.PI / 2) * r, Math.sin(j * Math.PI / 2) * r, 0); rg.add(b); }
    rg.rotation.set(0.5 + i, i * 1.1, 0);
    moving.push({ obj: rg, tick(t, k, dt) { rg.rotation.x += dt * k * (0.9 - i * 0.35); rg.rotation.y += dt * k * (0.7 + i * 0.5); } });
  }
  if (big) {
    // Resonanz-Krone: Ring über allem, getragen von den Pylonen, mit Leuchtsegmenten und Glaskuppel
    add(ring(1.32, 0.09, 64), M.white, 0, CY + 0.62, 0); flat(add(ring(1.32, 0.03, 64), M.cyan, 0, CY + 0.72, 0));
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; add(rbox(0.16, 0.24, 0.24, 0.03, 2), i % 2 ? M.darkBlue : M.orange, Math.cos(a) * 1.32, CY + 0.62, Math.sin(a) * 1.32).rotation.y = -a; }
    flat(add(dome(1.26, 0.7, 40, 0.02), M.glassHouse, 0, CY + 0.64, 0));
  }
  // Rohkristalle in Schalen, Kondensatoren hinten, Schaltschrank
  for (const [x, z] of [[-1.95, 1.75], [1.95, -1.75]]) {
    add(rbox(0.5, 0.3, 0.46, 0.05, 2), M.dark, x, 0.16, z);
    for (let i = 0; i < 5; i++) { const c = add(lathe([[0.05, 0], [0.06, 0.12], [0, 0.26]], 6), [MAT.glow(0x5b8cff, 0.9), MAT.glow(0xd23f78, 0.7)][i % 2], x - 0.13 + (i % 3) * 0.13, 0.28, z - 0.08 + Math.floor(i / 3) * 0.16); c.rotation.set(0.25 - i * 0.12, i, 0.3 - i * 0.16); }
  }
  for (let i = 0; i < 3; i++) { add(softCylinder(0.17, 0.95, 0.04, 20), M.copper, -1.95 + i * 0.4, 0.5, -1.78); add(ring(0.172, 0.02, 20), M.dark, -1.95 + i * 0.4, 0.75, -1.78); flat(add(softCylinder(0.06, 0.06, 0.01, 10), M.cyan, -1.95 + i * 0.4, 1.0, -1.78)); }
  add(tube([[-1.55, 0.15, -1.6], [-0.9, 0.2, -1.4], [-0.5, 0.3, -1.0]], 0.045, 8), M.rubber);
  cabinet(add, g, 1.92, 1.72, -0.35, moving);
  beacon(add, g, -1.55, 1.02, -1.78, moving);
  solids.push({ x: 0, z: 0, hw: 1.9, hd: 0.9, bottom: -P, top: 0.18 }, { x: 0, z: 0, hw: 0.9, hd: 1.9, bottom: -P, top: 0.18 }, { x: 0, z: 0, hw: 0.6, hd: 0.6, bottom: -P, top: CY + 0.6 });
  solids.push({ x: -1.55, z: -1.78, hw: 0.6, hd: 0.2, bottom: -P, top: 1.0 }, { x: 1.92, z: 1.72, hw: 0.35, hd: 0.25, bottom: -P, top: 1.3, rot: -0.35 });
  return { solids, moving, spots: { top: [0, CY + 1.2, 0] } };
}

/* ======================================================================== Handelsterminal */
/* Fracht-Drohne: rundlicher Rumpf mit Cockpit-Band, vier Mantelpropeller, Greifer für den Container */
export function freighter(big) {
  M = M || baseMats();                    // auch ohne Fabrik nötig: die Transport-Drohne nutzt dasselbe Modell
  const s = big ? 1.25 : 1, root = new THREE.Group(), hull = new THREE.Group(), ad = adder(hull), V = MAT.vertex();
  ad(new THREE.SphereGeometry(1, 28, 18), M.white, 0, 1.0 * s, 0).scale.set(0.62 * s, 0.3 * s, 0.95 * s);
  ad(rbox(0.7 * s, 0.2 * s, 1.2 * s, 0.08 * s, 3), M.darkBlue, 0, 0.86 * s, -0.05 * s);
  ad(rbox(0.3 * s, 0.07 * s, 1.5 * s, 0.03 * s, 2), M.orange, 0, 1.28 * s, -0.08 * s);
  ad(extrude([[0, 0], [0.42 * s, 0], [0.12 * s, 0.4 * s], [0, 0.4 * s]], 0.05 * s, 0.012).rotateY(Math.PI / 2), M.orange, 0, 1.24 * s, -0.55 * s);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * 0.98 * s, z = sz * 0.72 * s;
    ad(tube([[sx * 0.4 * s, 1.0 * s, z * 0.6], [x * 0.8, 1.06 * s, z]], 0.06 * s, 8), M.dark);
    ad(lathe([[0.4 * s, -0.09 * s], [0.44 * s, -0.04 * s], [0.43 * s, 0.08 * s], [0.38 * s, 0.1 * s], [0.36 * s, 0], [0.4 * s, -0.09 * s]], 28), sz > 0 ? M.orange : M.white, x, 1.08 * s, z);
    ad(softCylinder(0.07 * s, 0.16 * s, 0.02, 12), M.dark, x, 1.08 * s, z); ad(box(0.76 * s, 0.02, 0.04 * s, 0.005), M.dark, x, 1.0 * s, z);
    ad(tube([[sx * 0.42 * s, 0.85 * s, sz * 0.5 * s], [sx * 0.62 * s, 0.05 * s, sz * 0.58 * s]], 0.032 * s, 6), M.steel); ad(softCylinder(0.09 * s, 0.04 * s, 0.01, 12), M.rubber, sx * 0.62 * s, 0.03 * s, sz * 0.58 * s);
  }
  const hm = new THREE.Mesh(fuse(hull), V); hm.castShadow = true; root.add(hm);
  const lights = new THREE.Mesh(rbox(0.5 * s, 0.09 * s, 0.1 * s, 0.03, 2), M.cyan); lights.position.set(0, 1.04 * s, 0.9 * s); root.add(lights);
  const rotors = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const r = new THREE.Group(); for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.34 * s, 0.014, 0.07 * s).translate(0.18 * s, 0, 0), M.dark); b.rotation.y = i * 2.094; b.rotation.x = 0.2; r.add(b); }
    const f = new THREE.Mesh(fuse(r), V); f.position.set(sx * 0.98 * s, 1.1 * s, sz * 0.72 * s); f.userData.dir = sx * sz; root.add(f); rotors.push(f);
  }
  const box2 = new THREE.Group(), bd = adder(box2);
  for (const z of big ? [-0.32, 0.32] : [0]) { bd(rbox(0.62 * s, 0.5 * s, (big ? 0.58 : 0.8) * s, 0.04, 2), big && z > 0 ? M.blue : M.yellow, 0, 0.46 * s, z * s); for (const k of [-1, 1]) bd(box(0.66 * s, 0.05 * s, 0.05 * s, 0.01), M.dark, 0, (0.46 + k * 0.2) * s, (z + (big ? 0.27 : 0.38)) * s); }
  const cargo = new THREE.Mesh(fuse(box2), V); cargo.castShadow = true; root.add(cargo);
  return { root, rotors, cargo };
}

export function buildTerminal(g, tier, P) {
  mats();
  const add = adder(g), moving = [], solids = [], big = tier >= 1, px = -0.75, pz = -0.25, pr = big ? 1.75 : 1.55;
  add(box(5.6, P, 5.0, 0.08, 2), M.concrete, 0, -P / 2, 0);
  // Landefeld: Achteck mit Rand, Ringen und Pfeilen
  const oct = (r) => Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) / 8 * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; });
  add(extrude(oct(pr + 0.16), 0.2, 0.03).rotateX(-Math.PI / 2), M.white, px, 0.1, pz);
  add(extrude(oct(pr), 0.22, 0.02).rotateX(-Math.PI / 2), M.deck, px, 0.1, pz);
  flat(add(ring(pr * 0.78, 0.045, 52).scale(1, 0.15, 1), M.yellow, px, 0.213, pz)); flat(add(ring(pr * 0.36, 0.035, 40).scale(1, 0.15, 1), M.white, px, 0.213, pz));
  for (const r of [0, Math.PI / 4]) flat(add(extrude([[0, -0.36], [0.1, 0], [0, 0.36], [-0.1, 0]], 0.012, 0), M.orange, px, 0.217, pz)).rotation.set(-Math.PI / 2, 0, r);
  const padLights = new THREE.Group(), lm = ownGlow(0x6fe8ff, 3);
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2, m = new THREE.Mesh(dome(0.065, 0.05, 12, 0), lm); m.position.set(px + Math.cos(a) * (pr + 0.02), 0.205, pz + Math.sin(a) * (pr + 0.02)); padLights.add(m); }
  const padMesh = bake(padLights);                                                       // acht Lampen, ein Zeichenaufruf
  moving.push({ obj: padMesh, tick(t, k, dt, it) { const p = it.phase ?? 0.5, busy = p < FLIGHT.land || p > FLIGHT.load && p < FLIGHT.start; lm.emissive.setHex(busy ? 0xffa040 : 0x6fe8ff); lm.emissiveIntensity = k < 0.5 ? 0.2 : busy ? (t % 0.5 < 0.25 ? 6 : 1) : 2.6; } });
  // Kiosk mit grossem Bildschirm, Tresen und Dach
  const kx = 1.9, kz = 1.35, kg = grp(g, kx, 0, kz, -0.35);
  add(rbox(1.35, 2.3, 0.62, 0.1, 3), big ? M.white : M.darkBlue, 0, 1.17, -0.18, kg);
  add(rbox(1.4, 0.16, 0.68, 0.05, 2), M.orange, 0, 0.16, -0.18, kg);
  add(rbox(1.14, 0.8, 0.08, 0.06, 3), M.dark, 0, 1.52, 0.14, kg);
  flat(add(new THREE.PlaneGeometry(1.0, 0.66), M.inside, 0, 1.52, 0.185, kg));
  // Kurs-Balken und Münz-Zeichen auf dem Bildschirm (bewegt: Balken leben)
  const bars = new THREE.Group(); bars.position.set(kx, 0, kz); bars.rotation.y = -0.35; const bl = [];
  for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.42).translate(0, 0.21, 0), i % 3 === 2 ? M.amber : M.okGlow); b.position.set(-0.4 + i * 0.1, 1.26, 0.19); bars.add(b); bl.push(b); }
  const coin = new THREE.Mesh(new THREE.RingGeometry(0.055, 0.09, 24), M.amber); coin.position.set(0.38, 1.7, 0.19); bars.add(coin);
  moving.push({ obj: bars, tick(t, k) { bl.forEach((b, i) => { b.scale.y = Math.max(0.05, (0.45 + 0.4 * Math.sin(t * 0.7 + i * 1.7) * Math.cos(t * 0.31 + i)) * (0.15 + 0.85 * k)); }); coin.scale.x = Math.cos(t * 1.6) * 0.95 + 0.05; } });
  add(rbox(1.3, 0.09, 0.46, 0.03, 2), M.steel, 0, 0.95, 0.32, kg); add(rbox(0.34, 0.05, 0.22, 0.015, 2), M.dark, 0.3, 1.01, 0.34, kg);
  add(box(1.0, 0.5, 0.05, 0.02), M.cladDark, 0, 0.58, 0.15, kg);
  add(rbox(1.75, 0.09, 1.35, 0.04, 2), M.orange, 0, 2.44, 0.12, kg); flat(add(box(1.4, 0.03, 0.08, 0.01), M.bulb, 0, 2.385, 0.45, kg));
  // Funkmast mit Schüssel
  const ax = 2.4, az = -2.05, ah = big ? 5.4 : 4.4;
  for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283; add(tube([[ax + Math.cos(a) * 0.24, 0.04, az + Math.sin(a) * 0.24], [ax + Math.cos(a) * 0.06, ah, az + Math.sin(a) * 0.06]], 0.026, 6), M.steel); }
  for (let y = 0.6; y < ah - 0.3; y += 0.6) add(ring(0.24 - 0.18 * y / ah, 0.014, 12), M.steel, ax, y, az);
  const dish = new THREE.Group(); dish.position.set(ax, ah - 0.9, az);
  const db = new THREE.Group(), dd = adder(db); dd(lathe([[0, 0], [0.2, 0.03], [0.38, 0.12], [0.46, 0.2], [0.43, 0.2], [0.2, 0.06], [0, 0.03]], 26), M.white); dd(tube([[0, 0.04, 0], [0, 0.34, 0]], 0.012, 6), M.dark); dd(new THREE.SphereGeometry(0.035, 10, 8), M.orange, 0, 0.35, 0); dd(softCylinder(0.07, 0.2, 0.01, 12), M.dark, 0, -0.08, 0);
  const dm = new THREE.Mesh(fuse(db), MAT.vertex()); dm.rotation.x = 0.95; dm.position.z = 0.2; dish.add(dm);
  moving.push({ obj: dish, tick(t, k) { dish.rotation.y = 0.6 + Math.sin(t * 0.22) * 0.9 * k; } });
  flat(add(new THREE.SphereGeometry(0.05, 10, 8), M.redGlow, ax, ah + 0.06, az));
  beacon(add, g, kx - 0.05, 2.48, kz - 0.05, moving);
  // Container-Stapel und Kisten hinten rechts
  const cont = (x, y, z, ry, mat) => { const c = grp(g, x, y, z, ry); add(rbox(0.62, 0.5, 0.85, 0.04, 2), mat, 0, 0.27, 0, c); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) add(box(0.02, 0.38, 0.05, 0.006), M.dark, s * 0.315, 0.27, -0.27 + i * 0.18, c); for (const yy of [0.06, 0.48]) add(box(0.65, 0.05, 0.88, 0.012), M.dark, 0, yy, 0, c); };
  cont(1.5, 0, -1.55, 0.05, M.yellow); cont(1.45, 0.52, -1.55, -0.08, M.blue);
  if (big) { cont(1.5, 0, -0.5, 0.02, M.red); cont(1.52, 0.52, -0.52, 0.04, M.yellow); cont(1.46, 1.04, -1.5, 0.0, M.red); }
  else { crate(add, 2.05, 0, -0.75, 0.3, 0.5, g); crate(add, 1.5, 0, -0.55, -0.15, 0.55, g); }
  // Übergabe-Tisch zwischen Band (links/hinten) und Landefeld
  add(rbox(0.5, 0.42, 1.5, 0.04, 2), M.steel, -2.5, 0.25, pz); add(box(0.4, 0.05, 1.4, 0.01), M.rubber, -2.5, 0.48, pz);
  cabinet(add, g, -2.35, 2.05, 0.25, moving);
  // Fracht-Drohne: kommt vom Himmel, lädt, fliegt davon
  const f = freighter(big); let bobT = 0, wasLoaded = 0;
  moving.push({ obj: f.root, tick(t, k, dt, it) {
    const p = it.phase ?? 0.5, F = FLIGHT; bobT += dt;
    let h = 0, away = 0, yaw = 0.5, spin = 0;
    if (p < F.land) { const u = 1 - p / F.land; away = Math.pow(Math.max(0, u - 0.3) / 0.7, 2); h = Math.pow(u, 1.7); spin = 1; }
    else if (p > F.load && p < F.start) { const u = (p - F.load) / (F.start - F.load); away = Math.pow(Math.max(0, u - 0.25) / 0.75, 2.2); h = Math.pow(u, 1.9); spin = 1; yaw += smooth(0.05, 0.5, u) * 1.9; }
    f.root.visible = p <= F.start;
    if (!f.root.visible) { wasLoaded = 0; return; }
    const dir = p < F.land ? [0.8, -0.6] : [-0.55, -0.83];
    f.root.position.set(px + dir[0] * away * 85, 0.21 + h * 44 + (h > 0.002 ? Math.sin(bobT * 3) * 0.05 : 0), pz + dir[1] * away * 85);
    f.root.rotation.set((p < F.land ? 1 : -1) * -0.25 * Math.min(1, away * 6) * (away > 0 ? 1 : 0), yaw, h > 0.002 ? Math.sin(bobT * 1.9) * 0.04 : 0);
    const sp = (spin ? 34 : 2.5 * k) * dt; for (const r of f.rotors) r.rotation.y += sp * r.userData.dir;
    // Container senkt sich beim Laden ein: erst leer, dann beladen
    const u = smooth(F.land + 0.12, F.land + 0.24, p) * (it.loaded === false ? 0 : 1); wasLoaded += (u - wasLoaded) * Math.min(1, dt * 4);
    f.cargo.visible = wasLoaded > 0.02 || p > F.load; const c = p > F.load ? 1 : wasLoaded; f.cargo.scale.set(1, c, 1);
  } });
  solids.push({ x: px, z: pz, hw: pr * 0.98, hd: pr * 0.7, bottom: -P, top: 0.21 }, { x: px, z: pz, hw: pr * 0.7, hd: pr * 0.98, bottom: -P, top: 0.21 });
  solids.push({ x: kx, z: kz, hw: 0.7, hd: 0.36, bottom: -P, top: 2.5, rot: -0.35 }, { x: 1.55, z: big ? -1.0 : -1.2, hw: 0.4, hd: big ? 1.0 : 0.85, bottom: -P, top: 1.05 }, { x: ax, z: az, hw: 0.26, hd: 0.26, bottom: -P, top: ah });
  solids.push({ x: -2.5, z: pz, hw: 0.27, hd: 0.77, bottom: -P, top: 0.5 }, { x: -2.35, z: 2.05, hw: 0.35, hd: 0.25, bottom: -P, top: 1.3, rot: 0.25 });
  return { solids, moving, spots: { pad: [px, 0.6, pz], top: [px, 2.4, pz] } };
}
