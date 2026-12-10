/* Ausbau des Hauptgebäudes der Heimatbasis (Prompt 16): Hütte → Haus → Basis-Zentrale.
   Wird von buildHomestead() (js/models/hut.js) zur reparierten Hütte dazugebaut, in Hütten-Koordinaten
   (Hüttenboden y = 0, Tür nach +Z). gy(x, z) = Geländehöhe relativ zum Hüttenboden.
     Stufe 1 Haus: Steinanbau hinter der Hütte mit hohem Quergiebel (Fachwerk-Giebel, Schindeldach), Fenster mit
                   Läden und Blumenkästen, Steinplattenweg mit zwei Laternen vor der Veranda.
     Stufe 2 Basis-Zentrale: dazu ein rundes Kommandomodul mit Glaskuppel hinter dem Anbau (Glasgang dazwischen),
                   Funkmast mit Schüssel und Blinklicht, Solarpaneele auf dem Hüttendach, Schild über der Veranda.
   WING enthält die Masse – js/world/hut.js baut daraus feste Körper und hält die Fläche für den Ausbau frei. */
import * as THREE from 'three';
import { roundedBox as rbox, tube, ring, lathe, dome, softCylinder, extrude } from '../render/shapes.js';
import { MAT } from '../render/materials.js';
import { rng } from '../core/rng.js';
import { baseMats, adder, flat, grp, box, boardWall, gableRoof, windowAt, flowers, lamp } from './base.js';

export const WING = {
  house: { x0: -2.6, x1: 2.6, z0: -6.7, z1: -2.3, wall: 3.3, ridge: 5.5 },
  module: { x: 0, z: -10.6, r: 3.0, wall: 3.0, dome: 2.4, lift: 0.5 },
  corridor: { w: 1.8, z0: -7.7, z1: -6.7, h: 2.5 },
  mast: { x: 4.6, z: -9.4, h: 9.5 },
};

/* bewegte Teile (nicht gebacken) – Blinklicht am Mast */
export function buildMainWing(g, tier, gy, Mh) {
  const M = baseMats(), add = adder(g), R = rng(1650), moving = [];
  if (tier < 1) return moving;
  const H = WING.house, W = H.x1 - H.x0, D = H.z1 - H.z0, zc = (H.z0 + H.z1) / 2;
  const stone = MAT.stone(0xd8ccb8, 0.25), quoin = MAT.stone(0xeee6d6, 0), timber = MAT.wood(0x6e5440);
  // Sockel bis unter den tiefsten Bodenpunkt
  let lo = 0;
  for (const [x, z] of [[H.x0, H.z0], [H.x1, H.z0], [H.x0, H.z1], [H.x1, H.z1], [0, zc]]) lo = Math.min(lo, gy(x, z));
  add(box(W + 0.3, -lo + 0.6, D + 0.3, 0.08, 2), Mh.stone, 0, (lo - 0.6) / 2, zc);
  // Steinwände (dick, mit hellen Eckquadern und Fensterlaibungen)
  const T = 0.32;
  for (const s of [-1, 1]) {
    add(box(T, H.wall, D, 0.05, 2), stone, s * (W / 2 - T / 2), H.wall / 2, zc);
  }
  add(box(W, H.wall, T, 0.05, 2), stone, 0, H.wall / 2, H.z0 + T / 2);
  add(box(W, H.wall - 2.75 + 0.2, T, 0.05, 2), stone, 0, (H.wall + 2.55) / 2, H.z1 - T / 2);
  for (const sx of [-1, 1]) for (const sz of [H.z0, H.z1]) for (let y = 0, k = 0; y < H.wall - 0.1; y += 0.42, k++) {
    if (sz === H.z1 && y < 2.4) continue;
    const big = k % 2 === 0;
    add(box(big ? 0.62 : 0.42, 0.4, big ? 0.42 : 0.62, 0.06), quoin, sx * (W / 2 - (big ? 0.27 : 0.17)), y + 0.21, sz + (sz < zc ? 1 : -1) * (big ? 0.17 : 0.27));
  }
  // Fachwerk-Band oben und Giebel aus Brettern an beiden Enden
  for (const s of [-1, 1]) add(box(0.2, 0.2, D + 0.3, 0.04), timber, s * (W / 2 + 0.02), H.wall + 0.1, zc);
  const gable = (u) => H.wall + 0.2 + (H.ridge - H.wall - 0.2) * (1 - Math.abs(u) / (W / 2));
  for (const z of [H.z0, H.z1]) {
    const gg = grp(g, 0, 0, z + (z > zc ? 0.05 : -0.05), z > zc ? 0 : Math.PI);
    boardWall(add, gg, W, (u) => gable(u), [{ x0: -10, x1: 10, y0: -1, y1: H.wall + 0.2 }, { x0: -0.35, x1: 0.35, y0: H.wall + 0.55, y1: H.wall + 1.25 }], [MAT.wood(0xe2cdaa), MAT.wood(0xd8bf98)], R, 0.2);
    // Rundfenster im Giebel
    add(ring(0.38, 0.06, 28).rotateX(Math.PI / 2), timber, 0, H.wall + 0.9, 0.06, gg);
    flat(add(new THREE.CircleGeometry(0.34, 24), M.lit, 0, H.wall + 0.9, -0.02, gg));
    add(box(0.05, 0.68, 0.05, 0.01), timber, 0, H.wall + 0.9, 0.07, gg);
  }
  // Dach (First entlang z): gableRoof baut First entlang x, darum um 90° gedreht
  const rg = grp(g, 0, 0, zc, Math.PI / 2);
  gableRoof(add, rg, D + 0.8, W / 2, H.wall + 0.15, H.ridge, MAT.wood(0xa3502e), 'boards', 0.45);
  // Fenster mit Läden und Blumenkästen: je zwei an den Seiten, eins hinten unten
  const wins = [[1, -3.4], [1, -5.6], [-1, -3.6], [-1, -5.6]];
  for (const [s, z] of wins) {
    const wg = grp(g, s * (W / 2 + 0.01), 1.55, z, s * Math.PI / 2);
    windowAt(add, wg, 0.9, 1.1, timber, true, true);
    for (const k of [-1, 1]) {
      const sh = grp(wg, k * 0.78, 0, 0.06);
      for (let i = 0; i < 3; i++) add(box(0.2, 1.18, 0.04, 0.01), M.shutter, k * (-0.2 + i * 0.2) * 0 + (i - 1) * 0.205, 0, 0, sh);
      add(box(0.6, 0.08, 0.05, 0.01), M.shutter, 0, 0.3, 0.03, sh);
      add(box(0.6, 0.08, 0.05, 0.01), M.shutter, 0, -0.3, 0.03, sh);
    }
    add(box(1.05, 0.2, 0.26, 0.03), MAT.wood(0xd9b48c), 0, -0.72, 0.2, wg);
    flowers(add, wg, 0, -0.62, 0.2, 0.9, 0.16, 1660 + Math.round(z * 10) + s, 12);
  }
  const bw = grp(g, 0.8, 0, H.z0 - 0.01, Math.PI);
  windowAt(add, grp(bw, 0, 1.55, 0), 1.0, 1.1, timber, true, true);
  // Hintertür
  add(box(0.95, 2.05, 0.08, 0.02), MAT.wood(0x8a5a3a), -1.0, 1.03, H.z0 - 0.03);
  add(box(1.15, 0.12, 0.14, 0.02), timber, -1.0, 2.1, H.z0 - 0.04);
  flat(add(new THREE.SphereGeometry(0.035, 8, 6), MAT.metal(0xc8a060), -0.66, 1.0, H.z0 - 0.09));
  // Steinplattenweg von der Veranda nach vorn mit zwei Laternen
  for (let i = 0; i < 6; i++) {
    const x = -0.65 + Math.sin(i * 0.8) * 0.25, z = 6.6 + i * 0.85, y = gy(x, z);
    const pts = []; for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283 + R() * 0.4, r = 0.36 + R() * 0.1; pts.push([Math.cos(a) * r * 1.3, Math.sin(a) * r]); }
    add(extrude(pts, 0.14, 0.03), MAT.stone(0xd6cfc2, 0), x, y + 0.02, z).rotation.set(-Math.PI / 2, 0, R() * 0.4);
  }
  for (const s of [-1, 1]) {
    const x = -0.65 + s * 1.25, z = 6.9, y = gy(x, z);
    add(lathe([[0.16, 0], [0.14, 0.15], [0.05, 0.22], [0.045, 1.55], [0.07, 1.6], [0, 1.6]], 14), M.iron, x, y, z);
    add(lathe([[0.1, 0], [0.13, 0.04], [0, 0.04]], 12), M.iron, x, y + 1.6, z);
    flat(add(new THREE.CylinderGeometry(0.1, 0.1, 0.28, 10, 1, true), M.glass, x, y + 1.78, z));
    flat(add(new THREE.SphereGeometry(0.06, 10, 8), M.bulb, x, y + 1.78, z));
    add(lathe([[0.16, 0], [0.08, 0.12], [0, 0.16]], 12), M.iron, x, y + 1.92, z);
  }

  if (tier < 2) return moving;
  /* ---------- Basis-Zentrale ---------- */
  const Mo = WING.module, C = WING.corridor;
  let lo2 = 0;
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; lo2 = Math.min(lo2, gy(Mo.x + Math.cos(a) * Mo.r, Mo.z + Math.sin(a) * Mo.r)); }
  const base = Mo.lift;
  // achteckiger Betonsockel mit Stufen
  add(lathe([[Mo.r + 0.45, lo2 - 0.6], [Mo.r + 0.45, base - 0.08], [Mo.r + 0.38, base], [0, base]], 8), M.concrete, Mo.x, 0, Mo.z);
  // Wand: weisser Zylinder, Fensterband (leuchtet), dunkles Band unten, oranger Ring
  add(lathe([[Mo.r, 0], [Mo.r, Mo.wall], [Mo.r - 0.1, Mo.wall + 0.08], [0, Mo.wall + 0.08]], 40), M.white, Mo.x, base, Mo.z);
  add(softCylinder(Mo.r + 0.03, 0.35, 0.04, 40), M.darkBlue, Mo.x, base + 0.18, Mo.z);
  add(ring(Mo.r + 0.04, 0.05, 48), M.orange, Mo.x, base + Mo.wall - 0.25, Mo.z);
  flat(add(new THREE.CylinderGeometry(Mo.r + 0.015, Mo.r + 0.015, 0.8, 40, 1, true), M.lit, Mo.x, base + 1.55, Mo.z));
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; add(box(0.1, 0.9, 0.1, 0.02), M.darkBlue, Mo.x + Math.cos(a) * (Mo.r + 0.03), base + 1.55, Mo.z + Math.sin(a) * (Mo.r + 0.03)).rotation.y = -a; }
  // Glaskuppel mit Rippen und Spitze, drinnen Pflanzen und ein leuchtendes Pult
  flat(add(dome(Mo.r - 0.1, Mo.dome, 40, 0.03), M.glass, Mo.x, base + Mo.wall + 0.06, Mo.z));
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.283, pts = [];
    for (let k = 0; k <= 8; k++) { const t = k / 8 * Math.PI / 2; pts.push([Mo.x + Math.cos(a) * Math.cos(t) * (Mo.r - 0.08), base + Mo.wall + 0.08 + Math.sin(t) * Mo.dome, Mo.z + Math.sin(a) * Math.cos(t) * (Mo.r - 0.08)]); }
    add(tube(pts, 0.045, 6), M.steel);
  }
  add(lathe([[0.5, 0], [0.42, 0.18], [0.12, 0.3], [0, 0.32]], 20), M.white, Mo.x, base + Mo.wall + Mo.dome - 0.05, Mo.z);
  add(tube([[Mo.x, base + Mo.wall + Mo.dome + 0.2, Mo.z], [Mo.x, base + Mo.wall + Mo.dome + 1.4, Mo.z]], 0.03, 6), M.steel);
  add(new THREE.CircleGeometry(Mo.r - 0.12, 32).rotateX(-Math.PI / 2), M.cream, Mo.x, base + Mo.wall + 0.07, Mo.z);
  for (let i = 0; i < 5; i++) { const a = i * 1.3, r = 1.6; add(new THREE.SphereGeometry(0.42, 12, 8), i % 2 ? M.leaf : M.leaf2, Mo.x + Math.cos(a) * r, base + Mo.wall + 0.45, Mo.z + Math.sin(a) * r).scale.y = 0.8; }
  add(rbox(1.2, 0.7, 0.6, 0.1, 2), M.darkBlue, Mo.x, base + Mo.wall + 0.42, Mo.z);
  flat(add(new THREE.PlaneGeometry(1.0, 0.35), M.screen, Mo.x, base + Mo.wall + 0.6, Mo.z + 0.31));
  // Glasgang zum Steinhaus
  const cz = (C.z0 + C.z1) / 2, cl = C.z1 - C.z0 + 0.6;
  add(rbox(C.w, 0.3, cl, 0.08, 2), M.white, 0, base - 0.15 + 0.15, cz);
  add(rbox(C.w, 0.25, cl, 0.08, 2), M.white, 0, C.h + 0.1, cz);
  for (const s of [-1, 1]) {
    flat(add(new THREE.PlaneGeometry(cl, C.h - base - 0.1), M.glass, s * C.w / 2, (C.h + base) / 2, cz)).rotation.y = s * Math.PI / 2;
    for (const z of [C.z0 - 0.2, cz, C.z1 + 0.2]) add(box(0.1, C.h - base, 0.1, 0.02), M.steel, s * C.w / 2, (C.h + base) / 2, z);
  }
  flat(add(new THREE.BoxGeometry(C.w - 0.2, C.h - base - 0.2, cl - 0.1), M.inside, 0, (C.h + base) / 2, cz));
  // Treppe zum Eingang der Zentrale (Seite +X)
  const ex = Mo.x + Mo.r, eg = grp(g, ex + 0.02, base, Mo.z, Math.PI / 2);
  add(rbox(1.2, 2.2, 0.2, 0.08, 2), M.darkBlue, 0, 1.1, 0, eg);
  add(rbox(1.0, 2.0, 0.08, 0.05, 2), M.steel, 0, 1.0, 0.08, eg);
  flat(add(new THREE.PlaneGeometry(0.6, 0.06), M.okGlow, 0, 2.05, 0.13, eg));
  for (let i = 0; i < 3; i++) add(box(1.3, 0.16, 0.35, 0.03), M.concrete, ex + 0.5 + i * 0.32, base - 0.1 - i * 0.16 - 0.08, Mo.z);
  // Funkmast: drei Beine, Querstreben, Schüssel, Blinklicht
  const Ms = WING.mast, my = gy(Ms.x, Ms.z);
  add(box(1.6, 0.5 - my, 1.6, 0.06, 2), M.concrete, Ms.x, (my - 0.5) / 2 + 0.1 + my * 0, Ms.z);
  const legs = [0, 1, 2].map((i) => { const a = i / 3 * 6.283 + 0.3; return [Math.cos(a), Math.sin(a)]; });
  for (const [cx, sz] of legs) add(tube([[Ms.x + cx * 0.6, 0.15, Ms.z + sz * 0.6], [Ms.x + cx * 0.12, Ms.h, Ms.z + sz * 0.12]], 0.05, 6), M.steel);
  for (let k = 0; k < 7; k++) {
    const y = 0.5 + k * 1.25, t = y / Ms.h, r = 0.6 * (1 - t) + 0.12 * t;
    for (let i = 0; i < 3; i++) {
      const a = legs[i], b = legs[(i + 1) % 3];
      add(tube([[Ms.x + a[0] * r, y, Ms.z + a[1] * r], [Ms.x + b[0] * r, y + 0.6, Ms.z + b[1] * r]], 0.022, 4), k % 2 ? M.steel : M.orange);
    }
  }
  const dish = grp(g, Ms.x - 0.35, 6.4, Ms.z + 0.1, 0.9); dish.rotation.x = -0.35;
  add(lathe([[0, -0.25], [0.35, -0.2], [0.65, -0.05], [0.8, 0.12], [0.78, 0.14], [0.62, -0.02], [0.33, -0.16], [0, -0.2]], 28).rotateX(Math.PI / 2), M.white, 0, 0, 0, dish);
  add(tube([[0, 0, 0], [0, 0, 0.55]], 0.025, 6), M.steel, 0, 0, 0, dish);
  add(tube([[0, 0, -0.2], [0.35, -0.2, -0.3]], 0.05, 6), M.steel, 0, 0, 0, dish);
  const blink = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), M.redGlow);
  blink.position.set(Ms.x, Ms.h + 0.1, Ms.z);
  moving.push({ obj: blink, blink: 1.2 });
  // Solarpaneele auf dem vorderen Hüttendach
  const a = Math.atan2(4.5 - 2.75, 2.3);
  for (let i = 0; i < 3; i++) {
    const x = -1.9 + i * 1.25, pg = grp(g, x, 3.55, 1.25); pg.rotation.x = a;
    add(rbox(1.1, 0.06, 1.5, 0.02, 2), M.steel, 0, 0.12, 0, pg);
    for (let u = 0; u < 3; u++) for (let v = 0; v < 4; v++) add(box(0.33, 0.02, 0.33, 0.01), M.cell, -0.35 + u * 0.35, 0.16, -0.53 + v * 0.355, pg);
  }
  // Schild über der Veranda: orange Tafel mit Zeichen
  const sg = grp(g, -0.65, 2.55, 2.3 + 1.6 - 0.12);
  add(rbox(1.7, 0.42, 0.08, 0.06, 2), M.orange, 0, 0, 0, sg);
  for (const r of [0, Math.PI / 4]) { const st = flat(add(extrude([[0, -0.15], [0.05, 0], [0, 0.15], [-0.05, 0]], 0.02, 0), M.white, -0.6, 0, 0.05, sg)); st.rotation.z = r; }
  for (let i = 0; i < 5; i++) add(box(0.14, 0.06, 0.02, 0.01), M.white, -0.3 + i * 0.2, 0, 0.05, sg);
  return moving;
}
