/* Gebäude für den Basis-Ausbau (Prompt 16): Lager, Werkstatt, Gewächshaus, Wohnmodul, Landeplatz, Garage,
   Energie (Generator → Solarfeld → Fusionsreaktor), Deko (Laterne, Bank, Blumenkübel, Fahne, Steinplatten) und
   die Basis-Bake. Eigenes Design, nur aus Baukasten-Formen (shapes.js) und -Materialien (materials.js).
   Jede höhere Stufe hat dieselbe Grundfläche, sieht aber sichtbar hochwertiger aus.

   Koordinaten: Boden des Gebäudes (Oberkante Fundament) bei y = 0, Mitte der Grundfläche im Ursprung, Vorderseite
   nach +Z. P = Tiefe des Fundaments unter dem Boden (reicht bis unter den tiefsten Geländepunkt).
   buildBuilding() gibt { group, moving, solids } zurück: group wird gebacken, moving sind bewegte Teile (nicht
   gebacken: { obj, spin } dreht sich, { obj, blink } blinkt), solids feste Kästen für die Figur
   { x, z, hw, hd, bottom, top, rot } in Gebäude-Koordinaten. */
import * as THREE from 'three';
import { roundedBox as rbox, softCylinder, tube, ring, lathe, capsule, dome, extrude, roundRect } from '../render/shapes.js';
import { MAT } from '../render/materials.js';
import { rng } from '../core/rng.js';
import { corrugated, tuft } from './hut.js';
import { buildBohrer, buildPumpe, buildSammler, storageFill } from './machines.js';
import { buildSchmelze, buildRaffinerie, buildMontage, buildVeredler, buildTerminal } from './factories.js';

/* kleine Teile mit einer Rundungs-Stufe (spart Dreiecke), grosse mit zwei */
export const box = (w, h, d, r = 0.04, seg = 1) => rbox(w, h, d, Math.min(r, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002), seg);

export function adder(g) {
  return (geo, mat, x = 0, y = 0, z = 0, parent = g) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
}
export const flat = (m) => { m.castShadow = false; return m; };
export const grp = (parent, x = 0, y = 0, z = 0, ry = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); return g; };

/* ---------- Materialien ---------- */
function materials() {
  return {
    stone: MAT.stone(0xd2c8b8, 0.3), stoneLight: MAT.stone(0xe6ddcc, 0), stoneDark: MAT.stone(0x9a9288, 0.2), concrete: MAT.concrete(),
    wood: MAT.wood(0xd6ac7c), woodDark: MAT.wood(0x8e6c4e), woodLight: MAT.wood(0xf0d6b0), woods: [MAT.wood(0xd2a678), MAT.wood(0xc49a6c), MAT.wood(0xdcb488)],
    iron: MAT.metal(0x6f7174), steel: MAT.metal(0xb4b8be), dark: MAT.dark(), darkBlue: MAT.dark(0x26303c), rubber: MAT.rubber(),
    sheet: MAT.paint(0x7d8a92, { wear: 0.8, rough: 0.55 }), clad: MAT.paint(0x6c8a7c, { wear: 0.5, rough: 0.5 }), cladDark: MAT.paint(0x4c6458, { wear: 0.5, rough: 0.5 }),
    white: MAT.paint(0xeceee8, { rough: 0.38, wear: 0.35 }), cream: MAT.paint(0xe8dcc4, { rough: 0.5, wear: 0.4 }),
    orange: MAT.paint(0xff7a2f, { rough: 0.4 }), yellow: MAT.paint(0xf2c230, { rough: 0.5 }), red: MAT.paint(0xb8432e, { rough: 0.45 }),
    blue: MAT.paint(0x3a6a9a, { rough: 0.4 }), green: MAT.paint(0x4f6b5a, { wear: 0.9, rough: 0.5 }), shutter: MAT.paint(0x52725e, { wear: 0.7, rough: 0.6 }),
    glass: MAT.glass(0xcfe6f2, 0.3), glassHouse: MAT.glass(0xe2f4ec, 0.2), inside: MAT.dark(0x1d1916),
    lit: MAT.glow(0xffd49a, 1.5), bulb: MAT.glow(0xffe2b0, 4), cyan: MAT.glow(0x6fe8ff, 3.5), plasma: MAT.glow(0xa8f6ff, 7),
    redGlow: MAT.glow(0xff4030, 4), okGlow: MAT.glow(0x6be3a0, 2.6), screen: MAT.glow(0x8fd0ff, 1.3), grow: MAT.glow(0xffb0e0, 1.6), amber: MAT.glow(0xffa040, 3.5),
    leaf: MAT.plant(0x4b7a2a), leaf2: MAT.plant(0x5d8a2e), leafDark: MAT.plant(0x3d6a26), berry: MAT.ceramic(0xa8142c),
    bloom: [MAT.plant(0xf2c230), MAT.plant(0xf4f0e4), MAT.plant(0xe8743a), MAT.plant(0xc84a6a), MAT.plant(0x9a7ae0)],
    soil: MAT.stone(0x5a4030, 0), cell: MAT.ceramic(0x10224e),
    fabric: MAT.fabric(0xe9e2d2), flag: MAT.fabric(0xff8a3d), awning: MAT.fabric(0x3f7a8a), sack: MAT.fabric(0xc9b18a), tarp: MAT.fabric(0x35587a),
  };
}
let M = null;
/* Materialien und Helfer auch für den Ausbau des Hauptgebäudes (js/models/house.js) */
export function baseMats() { return (M = M || materials()); }

/* ---------- gemeinsame Teile ---------- */
/* Fundament: Platte von y = 0 bis −P, mit Fase. stoneLook = Feldsteinsockel, sonst Beton */
export function foundation(add, w, d, P, mat) { add(box(w, P, d, 0.08, 2), mat, 0, -P / 2, 0); }

/* senkrechte Bretterwand entlang x (Länge len, Mitte 0) in einer Gruppe; top(x) = Oberkante, holes = [{x0,x1,y0,y1}] */
export function boardWall(add, parent, len, top, holes, mats, R, bw = 0.21) {
  for (let x = -len / 2 + bw / 2; x < len / 2; x += bw) {
    const t = top(x);
    let segs = [[0, t]];
    for (const h of holes) if (x > h.x0 && x < h.x1) segs = segs.flatMap(([a, b]) => [[a, Math.min(b, h.y0)], [Math.max(a, h.y1), b]].filter(([p, q]) => q - p > 0.05));
    for (const [a, b] of segs) add(box(bw - 0.014, b - a, 0.06, 0.02), mats[Math.floor(R() * mats.length)], x, (a + b) / 2, (R() - 0.5) * 0.01, parent);
  }
}
/* Satteldach mit First entlang x: Breite W (mit Überstand), halbe Spannweite half, Traufe bei y = eave, First bei ridge.
   kind 'sheet' (Wellblech) oder 'boards' (Schindelreihen). */
export function gableRoof(add, parent, W, half, eave, ridge, mat, kind = 'sheet', over = 0.35) {
  const a = Math.atan2(ridge - eave, half), L = Math.hypot(half, ridge - eave) + over;
  for (const s of [-1, 1]) {
    const side = grp(parent, 0, (eave + ridge) / 2 + 0.06 - Math.sin(a) * over / 2, s * (half + over * Math.cos(a)) / 2);
    side.rotation.x = s * a;
    if (kind === 'sheet') add(corrugated(W, L, 0.025, 0.14), mat, 0, 0, 0, side);
    else {
      const rows = Math.ceil(L / 0.28);
      for (let i = 0; i < rows; i++) {
        const z = -L / 2 + (i + 0.5) * L / rows;
        const sh = add(box(W, 0.045, L / rows + 0.08, 0.02), mat, 0, 0.01 + (i % 2) * 0.004, z, side);
        sh.rotation.x = -0.05;
      }
    }
    add(box(W, 0.1, 0.12, 0.03), M.woodDark, 0, -0.06, s * L / 2 - s * 0.02, side);        // Traufbrett
    for (const e of [-1, 1]) add(box(0.06, 0.18, L, 0.02), M.woodDark, e * W / 2, -0.02, 0, side);  // Windbretter
  }
  add(capsule(0.07, W + 0.06, 10).rotateZ(Math.PI / 2), kind === 'sheet' ? M.iron : M.woodDark, 0, ridge + 0.1, 0, parent);
}
/* Fenster in einer Wand (Mitte im Ursprung der Gruppe, Blick nach +Z) */
export function windowAt(add, parent, w, h, frame, lit = true, cross = true) {
  for (const s of [-1, 1]) add(box(0.08, h + 0.12, 0.12, 0.02), frame, s * (w / 2 + 0.02), 0, 0.02, parent);
  for (const s of [-1, 1]) add(box(w + 0.16, 0.08, 0.12, 0.02), frame, 0, s * (h / 2 + 0.02), 0.02, parent);
  add(box(w + 0.26, 0.06, 0.2, 0.02), frame, 0, -h / 2 - 0.07, 0.08, parent);                     // Fensterbank
  if (cross) { add(box(0.045, h, 0.05, 0.01), frame, 0, 0, 0.03, parent); add(box(w, 0.045, 0.05, 0.01), frame, 0, 0.04, 0.03, parent); }
  flat(add(new THREE.PlaneGeometry(w, h), M.glass, 0, 0, 0.0, parent));
  if (lit) flat(add(new THREE.PlaneGeometry(w * 0.96, h * 0.96), M.lit, 0, 0, -0.08, parent));
  else flat(add(new THREE.PlaneGeometry(w * 0.96, h * 0.96), M.inside, 0, 0, -0.08, parent));
}
export function barrel(add, x, y, z, mat, parent) {
  add(softCylinder(0.29, 0.86, 0.05, 18), mat, x, y + 0.43, z, parent);
  for (const h of [0.15, 0.71]) add(ring(0.295, 0.02, 20), M.iron, x, y + h, z, parent);
}
export function crate(add, x, y, z, rot, s, parent) {
  const c = grp(parent, x, y + s / 2, z, rot);
  add(box(s, s, s, 0.03), M.wood, 0, 0, 0, c);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(box(0.06, s + 0.01, 0.06, 0.015), M.woodDark, sx * (s / 2 - 0.02), 0, sz * (s / 2 - 0.02), c);
  add(box(s * 1.02, 0.05, 0.05, 0.015), M.woodDark, 0, 0, s / 2 + 0.01, c).rotation.z = 0.78;
}
function sack(add, x, y, z, parent) { const m = add(new THREE.SphereGeometry(1, 12, 8), M.sack, x, y + 0.18, z, parent); m.scale.set(0.28, 0.2, 0.22); }
export function lamp(add, parent, x, y, z, out = 0.3) {
  add(tube([[x, y, z], [x, y, z + out]], 0.02, 6), M.iron, 0, 0, 0, parent);
  add(lathe([[0, 0], [0.14, 0], [0.11, 0.1], [0, 0.12]], 16), M.iron, x, y - 0.06, z + out, parent);
  flat(add(new THREE.SphereGeometry(0.07, 10, 8), M.bulb, x, y - 0.08, z + out, parent));
}
/* Blumen und Blätter in einem Kasten oder Beet (Fläche w × d, Boden bei y) */
export function flowers(add, parent, x, y, z, w, d, seed, n = 14) {
  const R = rng(seed), petal = new THREE.SphereGeometry(1, 8, 6);
  add(tuft(Math.max(w, d) * 0.45, 24, 0.24, seed), M.leaf2, x, y, z, parent).scale.set(w > d ? 1 : d / w, 1, w > d ? d / w : 1);
  for (let i = 0; i < n; i++) {
    const b = add(petal, M.bloom[Math.floor(R() * M.bloom.length)], x + (R() - 0.5) * w, y + 0.14 + R() * 0.12, z + (R() - 0.5) * d, parent);
    b.scale.set(0.05, 0.034, 0.05); b.castShadow = false;
  }
}
/* Beerenbusch (für Gewächshaus und Dachgarten) */
export function berryBush(add, parent, x, y, z, s, R) {
  const leafGeo = new THREE.SphereGeometry(1, 9, 6), berryGeo = new THREE.SphereGeometry(1, 8, 6);
  for (let j = 0; j < 7; j++) {
    const a = j / 7 * 6.283 + R(), r = 0.1 * s;
    const m = add(leafGeo, j % 2 ? M.leaf : M.leafDark, x + Math.cos(a) * r, y + (0.1 + (j % 3) * 0.08) * s, z + Math.sin(a) * r, parent);
    m.scale.set(0.12 * s, 0.05 * s, 0.09 * s); m.rotation.set(0, -a, 0.4); m.castShadow = false;
  }
  for (let j = 0; j < 5; j++) {
    const a = R() * 6.283;
    flat(add(berryGeo, M.berry, x + Math.cos(a) * 0.11 * s, y + (0.12 + R() * 0.15) * s, z + Math.sin(a) * 0.11 * s, parent)).scale.setScalar(0.03 * s);
  }
}

/* ======================================================================== Lager */
function buildLager(g, tier, P) {
  const add = adder(g), R = rng(1601), W = 4.0, D = 3.0, H = 2.5, RID = 3.4, solids = [];
  foundation(add, 4.4, 3.6, P, tier ? M.concrete : M.stone);
  add(box(W - 0.1, 0.04, D - 0.1, 0.01), tier ? M.concrete : M.woodDark, 0, 0.02, 0);         // Boden innen
  add(box(W - 0.1, 0.04, D - 0.1, 0.01), M.inside, 0, H - 0.04, 0);                            // Decke innen
  const door = { x0: -0.95, x1: 0.95, y0: -1, y1: 2.15 };
  const gable = (z) => H + (RID - H) * (1 - Math.abs(z) / (D / 2));
  if (tier === 0) {
    const front = grp(g, 0, 0, D / 2), back = grp(g, 0, 0, -D / 2, Math.PI);
    boardWall(add, front, W, () => H, [door], M.woods, R);
    boardWall(add, back, W, () => H, [], M.woods, R);
    for (const s of [-1, 1]) boardWall(add, grp(g, s * W / 2, 0, 0, s * Math.PI / 2), D, (u) => gable(u), s > 0 ? [{ x0: -0.5, x1: 0.5, y0: 1.2, y1: 1.9 }] : [], M.woods, R);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(box(0.16, H + 0.04, 0.16, 0.03), M.woodDark, sx * (W / 2 + 0.02), H / 2, sz * (D / 2 + 0.02));
    add(box(2.1, 0.14, 0.16, 0.03), M.woodDark, 0, 2.2, D / 2 + 0.04);
    // offene Flügeltüren
    for (const s of [-1, 1]) {
      const leaf = grp(g, s * 0.95, 0.04, D / 2 + 0.06, s * 1.85);
      for (let i = 0; i < 4; i++) add(box(0.22, 2.05, 0.05, 0.015), M.woods[i % 3], -s * (0.12 + i * 0.235), 1.03, 0, leaf);
      for (const y of [0.4, 1.65]) add(box(0.9, 0.12, 0.05, 0.015), M.woodDark, -s * 0.47, y, 0.045, leaf);
    }
    // Seitenfenster
    windowAt(add, grp(g, W / 2 + 0.04, 1.55, 0, Math.PI / 2), 0.9, 0.6, M.woodDark, false);
    gableRoof(add, g, W + 0.7, D / 2, H, RID, M.sheet, 'sheet');
    // drinnen und davor: Kisten, Fässer, Säcke
    crate(add, -1.3, 0, -0.9, 0.1, 0.7, g); crate(add, -1.25, 0.7, -0.95, 0.4, 0.55, g); crate(add, -0.45, 0, -1.05, -0.2, 0.6, g);
    barrel(add, 1.3, 0, -0.9, M.green, g); barrel(add, 1.4, 0, -0.25, M.red, g);
    sack(add, 0.6, 0, -1.0, g); sack(add, 0.85, 0, -0.75, g); sack(add, 0.7, 0.25, -0.9, g);
    barrel(add, -1.75, 0, D / 2 + 0.55, M.woodDark, g); crate(add, 1.65, 0, D / 2 + 0.45, 0.3, 0.55, g);
  } else {
    // Lagerhalle: Rahmen mit Blech-Verkleidung, Rolltor halb offen, Streifen, Lampe, Schild
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(box(0.16, H + 0.04, 0.16, 0.03), M.steel, sx * (W / 2 + 0.02), H / 2, sz * (D / 2 + 0.02));
    // Rückwand und Seiten (Wellblech senkrecht)
    add(corrugated(W, H, 0.03, 0.12), M.clad, 0, H / 2, -D / 2 - 0.02).rotation.x = -Math.PI / 2;
    for (const s of [-1, 1]) {
      const side = grp(g, s * (W / 2 + 0.02), 0, 0, s * Math.PI / 2);
      add(corrugated(D, H, 0.03, 0.12), M.clad, 0, H / 2, 0, side).rotation.x = Math.PI / 2;
      // Giebeldreieck aus Blech
      add(extrude([[-D / 2, 0], [D / 2, 0], [0, RID - H]], 0.05, 0.01), M.cladDark, 0, H, 0, side);
    }
    // Innenverkleidung (Wellblech ist nur von aussen sichtbar)
    add(box(W - 0.1, H - 0.1, 0.04, 0.01), M.cladDark, 0, H / 2, -D / 2 + 0.03);
    for (const s of [-1, 1]) {
      add(box(0.04, H - 0.1, D - 0.1, 0.01), M.cladDark, s * (W / 2 - 0.03), H / 2, 0);
      add(box(1.0, H - 0.1, 0.04, 0.01), M.cladDark, s * 1.5, H / 2, D / 2 - 0.03);
    }
    // Front: links und rechts vom Tor, Sturz
    for (const s of [-1, 1]) { const p = add(corrugated(1.05, H, 0.03, 0.12), M.clad, s * 1.48, H / 2, D / 2 + 0.02); p.rotation.x = Math.PI / 2; }
    add(extrude([[-W / 2, 0], [W / 2, 0], [0, RID - H]], 0.05, 0.01), M.cladDark, 0, H, D / 2 + 0.02);
    add(box(W + 0.1, 0.3, 0.08, 0.03), M.orange, 0, H - 0.15, D / 2 + 0.08);                // Schild-Band
    for (let i = 0; i < 3; i++) flat(add(new THREE.CircleGeometry(0.08, 16), M.white, -1.5 + i * 0.2, H - 0.15, D / 2 + 0.125));
    // Rolltor: oben aufgerollt (Walze), unten halb offen
    add(softCylinder(0.2, 2.1, 0.04, 20).rotateZ(Math.PI / 2), M.cladDark, 0, 2.25, D / 2 + 0.1);
    add(corrugated(0.95, 1.9, 0.02, 0.1).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), M.white, 0, 1.62, D / 2 + 0.06);
    // Torpfosten mit Warnstreifen
    for (const s of [-1, 1]) {
      add(box(0.12, 2.2, 0.14, 0.02), M.yellow, s * 1.0, 1.1, D / 2 + 0.08);
      for (let k = 0; k < 5; k++) add(box(0.125, 0.12, 0.145, 0.01), M.dark, s * 1.0, 0.25 + k * 0.42, D / 2 + 0.08).rotation.z = 0.5;
    }
    gableRoof(add, g, W + 0.7, D / 2, H, RID, M.sheet, 'sheet');
    lamp(add, g, 0, 2.62, D / 2 + 0.05, 0.35);
    // Dachrinne und Fallrohr
    for (const s of [-1, 1]) add(tube([[-W / 2 - 0.3, H - 0.05, s * (D / 2 + 0.38)], [W / 2 + 0.3, H - 0.05, s * (D / 2 + 0.38)]], 0.05, 8), M.steel);
    add(tube([[W / 2 + 0.25, H - 0.05, D / 2 + 0.38], [W / 2 + 0.2, 0.15, D / 2 + 0.3]], 0.04, 8), M.steel);
    // drinnen: Regale mit Kisten; draussen Palette mit Fässern
    for (const x of [-1.2, 1.2]) {
      for (const y of [0.05, 0.85, 1.65]) add(box(1.3, 0.05, 0.6, 0.01), M.steel, x, y, -0.95);
      for (const s of [-1, 1]) add(box(0.05, 2.2, 0.05, 0.01), M.orange, x + s * 0.62, 1.1, -0.95);
      for (const y of [0.1, 0.9]) { crate(add, x - 0.3, y, -0.95, 0, 0.5, g); crate(add, x + 0.3, y, -0.95, 0.1, 0.5, g); }
    }
    add(box(1.2, 0.14, 1.0, 0.02), M.wood, 1.6, 0.07, D / 2 + 0.75);
    barrel(add, 1.35, 0.14, D / 2 + 0.55, M.blue, g); barrel(add, 1.9, 0.14, D / 2 + 0.95, M.blue, g); crate(add, 1.85, 0.14, D / 2 + 0.45, 0.1, 0.5, g);
  }
  // Lagerbestand und Füllstands-Anzeige (Prompt 17a, bewegt)
  const moving = [];
  storageFill(add, g, tier, W, D, H, moving);
  solids.push({ x: 0, z: 0, hw: W / 2 + 0.05, hd: D / 2 + 0.05, bottom: -P, top: RID });
  return { solids, moving };
}

/* ======================================================================== Werkstatt */
function buildWerkstatt(g, tier, P) {
  const add = adder(g), R = rng(1602), W = 4.2, D = 3.2, HB = 3.0, HF = 2.45, solids = [];
  foundation(add, 4.6, 3.6, P, M.concrete);
  // Rückwand aus Brettern, Seiten halbhoch, Pultdach auf vier Pfosten
  const back = grp(g, 0, 0, -D / 2);
  boardWall(add, back, W, () => HB - 0.1, [], M.woods, R);
  for (const s of [-1, 1]) {
    const side = grp(g, s * W / 2, 0, 0, s * Math.PI / 2);
    boardWall(add, side, D, () => 1.1, [], M.woods, R);
    add(box(0.16, HB, 0.16, 0.03), M.woodDark, s * (W / 2 + 0.02), HB / 2, -D / 2);
    add(box(0.16, HF, 0.16, 0.03), M.woodDark, s * (W / 2 + 0.02), HF / 2, D / 2);
    add(box(0.12, 0.14, D + 0.2, 0.03), M.woodDark, s * (W / 2 + 0.02), (HB + HF) / 2 - 0.1, 0).rotation.x = Math.atan2(HB - HF, D);
  }
  const slope = Math.atan2(HB - HF, D), L = Math.hypot(D, HB - HF) + 0.7;
  const roof = grp(g, 0, (HB + HF) / 2 + 0.06, 0.05); roof.rotation.x = slope;
  add(corrugated(W + 0.6, L, 0.025, 0.14), tier ? M.clad : M.sheet, 0, 0, 0, roof);
  add(box(W + 0.6, 0.1, 0.1, 0.02), M.woodDark, 0, -0.05, L / 2, roof);
  // Werkbank an der Rückwand mit Schraubstock, Werkzeugwand darüber
  add(box(3.0, 0.1, 0.75, 0.03), M.wood, -0.4, 0.9, -D / 2 + 0.5);
  for (const sx of [-1.8, 1.0]) for (const sz of [-0.3, 0.3]) add(box(0.09, 0.9, 0.09, 0.02), M.woodDark, sx, 0.45, -D / 2 + 0.5 + sz);
  add(box(2.9, 0.05, 0.6, 0.02), M.wood, -0.4, 0.25, -D / 2 + 0.5);
  add(box(0.22, 0.18, 0.16, 0.03), M.blue, 0.7, 1.04, -D / 2 + 0.35);
  add(box(2.6, 1.0, 0.04, 0.02), M.cream, -0.4, 1.75, -D / 2 + 0.1);
  const tools = [[-1.4, 0.1], [-1.0, 0.0], [-0.6, 0.12], [-0.2, 0.05], [0.25, 0.1], [0.6, 0.0]];
  tools.forEach(([x, dy], i) => {
    add(capsule(0.025, 0.45 + (i % 2) * 0.15, 6), M.woodDark, x, 1.72 + dy, -D / 2 + 0.16);
    add(box(i % 2 ? 0.16 : 0.1, 0.08, 0.05, 0.015), M.steel, x, 1.98 + dy + (i % 2) * 0.07, -D / 2 + 0.16);
  });
  // Amboss auf Holzklotz, Gasflaschen, Lampe
  add(softCylinder(0.3, 0.55, 0.04, 16), M.woodDark, 1.0, 0.275, 0.4);
  add(extrude([[-0.38, 0], [0.22, 0], [0.32, 0.08], [0.5, 0.12], [0.22, 0.16], [0.22, 0.3], [-0.3, 0.3], [-0.3, 0.12], [-0.38, 0.08]], 0.2, 0.02), M.dark, 1.0, 0.55, 0.4);
  for (const [x, m] of [[-1.75, M.red], [-1.45, M.blue]]) { add(capsule(0.13, 1.1, 14), m, x, 0.55, 0.9); add(softCylinder(0.04, 0.1, 0.01, 8), M.steel, x, 1.15, 0.9); }
  lamp(add, g, 0, HB - 0.35, -D / 2 + 0.2, 0.9);
  if (tier >= 1) {
    // Laufkran: Träger über die ganze Breite mit Katze, Kette und Haken; Schweissplatz mit Schutzwand
    add(box(W + 0.2, 0.22, 0.16, 0.02), M.yellow, 0, HF - 0.15, 0.2);
    for (const s of [-1, 1]) add(box(0.16, 0.2, D, 0.02), M.yellow, s * (W / 2 - 0.05), HF - 0.12, 0);
    add(box(0.4, 0.22, 0.3, 0.03), M.dark, 0.4, HF - 0.36, 0.2);
    add(tube([[0.4, HF - 0.48, 0.2], [0.42, 1.25, 0.22]], 0.02, 6), M.iron);
    add(ring(0.08, 0.025, 14).rotateX(Math.PI / 2), M.iron, 0.42, 1.15, 0.22);
    add(box(1.0, 1.4, 0.05, 0.02), M.orange, -1.2, 0.7, 0.2).rotation.y = 0.3;
    add(box(0.5, 0.6, 0.4, 0.04), M.green, -1.4, 0.3, -0.3);
    flat(add(new THREE.SphereGeometry(0.05, 8, 6), M.cyan, -1.25, 0.95, 0.05));
    add(tube([[-1.4, 0.55, -0.1], [-1.3, 0.3, 0.2], [-1.25, 0.9, 0.05]], 0.02, 6), M.rubber);
    add(box(0.9, 0.12, 0.08, 0.02), M.orange, 0, HB - 0.05, -D / 2 - 0.05);
  }
  solids.push({ x: 0, z: -D / 2 + 0.05, hw: W / 2 + 0.05, hd: 0.12, bottom: -P, top: HB });
  for (const s of [-1, 1]) solids.push({ x: s * (W / 2), z: 0, hw: 0.12, hd: D / 2, bottom: -P, top: 1.15 });
  solids.push({ x: -0.4, z: -D / 2 + 0.5, hw: 1.5, hd: 0.4, bottom: -P, top: 0.95 });
  solids.push({ x: 1.0, z: 0.4, hw: 0.4, hd: 0.3, bottom: -P, top: 0.85 });
  return { solids };
}

/* ======================================================================== Gewächshaus */
function buildGewaechshaus(g, tier, P) {
  const add = adder(g), R = rng(1603), W = 4.8, D = 3.0, H = 2.0, RID = 2.85, KNEE = 0.5, solids = [];
  foundation(add, 5.2, 3.4, P, M.stone);
  const frame = tier ? M.white : M.wood;
  // Kniemauer aus Stein
  for (const s of [-1, 1]) { add(box(W, KNEE, 0.2, 0.05), M.stoneLight, 0, KNEE / 2, s * D / 2); add(box(0.2, KNEE, D, 0.05), M.stoneLight, s * W / 2, KNEE / 2, 0); }
  // Rahmen: Pfosten, Riegel, Sparren
  const nx = 6;
  for (let i = 0; i <= nx; i++) {
    const x = -W / 2 + i * W / nx;
    for (const s of [-1, 1]) {
      if (s > 0 && Math.abs(x) < 0.5) continue;
      add(box(0.07, H - KNEE, 0.07, 0.015), frame, x, KNEE + (H - KNEE) / 2, s * D / 2);
    }
    const a = Math.atan2(RID - H, D / 2), L = Math.hypot(D / 2, RID - H);
    for (const s of [-1, 1]) { const r = add(box(0.07, 0.07, L + 0.05, 0.015), frame, x, (H + RID) / 2, s * D / 4); r.rotation.x = s * a; }
  }
  for (const s of [-1, 1]) for (const z of [-D / 2, 0, D / 2]) add(box(0.07, z === 0 ? RID - KNEE : H - KNEE, 0.07, 0.015), frame, s * W / 2, KNEE + ((z === 0 ? RID : H) - KNEE) / 2, z);
  for (const s of [-1, 1]) { add(box(W + 0.05, 0.07, 0.07, 0.015), frame, 0, H, s * D / 2); add(box(W + 0.05, 0.07, 0.07, 0.015), frame, 0, KNEE + 0.02, s * D / 2); }
  add(box(W + 0.1, 0.08, 0.08, 0.015), frame, 0, RID, 0);
  // Glasflächen (vorn mit Lücke für die Tür)
  const gh = H - KNEE, gyc = KNEE + gh / 2;
  flat(add(new THREE.PlaneGeometry(W, gh), M.glassHouse, 0, gyc, -D / 2)).rotation.y = Math.PI;
  for (const s of [-1, 1]) {
    const pw = W / 2 - 0.5;
    flat(add(new THREE.PlaneGeometry(pw, gh), M.glassHouse, s * (0.5 + pw / 2), gyc, D / 2));
    flat(add(new THREE.PlaneGeometry(D, gh), M.glassHouse, s * W / 2, gyc, 0)).rotation.y = s * Math.PI / 2;
    const gab = flat(add(extrude([[-D / 2, 0], [D / 2, 0], [0, RID - H]], 0.01, 0), M.glassHouse, s * W / 2, H, 0)); gab.rotation.y = Math.PI / 2;
    const a = Math.atan2(RID - H, D / 2), L = Math.hypot(D / 2, RID - H);
    flat(add(new THREE.PlaneGeometry(W, L), M.glassHouse, 0, (H + RID) / 2 + 0.01, s * D / 4)).rotation.x = -Math.PI / 2 + s * a;
  }
  // Tür vorn (Rahmen, offen)
  for (const s of [-1, 1]) add(box(0.08, H - 0.05, 0.08, 0.015), frame, s * 0.48, H / 2, D / 2 + 0.02);
  const door = grp(g, 0.46, 0, D / 2 + 0.04, 1.2);
  for (const x of [-0.88, -0.02]) add(box(0.06, 1.9, 0.05, 0.015), frame, x, 0.98, 0, door);
  for (const y of [0.06, 1.0, 1.9]) add(box(0.9, 0.06, 0.05, 0.015), frame, -0.45, y, 0, door);
  flat(add(new THREE.PlaneGeometry(0.75, 1.7), M.glassHouse, -0.45, 1.0, 0.03, door));
  // Hochbeete mit Beerenbüschen und Blumen
  for (const z of [-0.75, 0.45]) {
    add(box(W - 0.6, 0.45, 0.8, 0.04), M.wood, 0, 0.225, z);
    add(box(W - 0.72, 0.05, 0.68, 0.02), M.soil, 0, 0.44, z);
    for (let i = 0; i < 6; i++) berryBush(add, g, -W / 2 + 0.65 + i * 0.7, 0.44, z + (R() - 0.5) * 0.15, tier ? 1.35 : 1.1, R);
  }
  if (tier >= 1) {
    // Wachstumslampen, Bewässerungsrohr, Dachfenster offen
    for (const x of [-1.5, 0, 1.5]) { add(box(1.0, 0.05, 0.12, 0.02), M.dark, x, H + 0.15, 0); flat(add(box(0.9, 0.02, 0.08, 0.005), M.grow, x, H + 0.12, 0)); }
    add(tube([[-W / 2 + 0.3, 0.6, -0.75], [W / 2 - 0.3, 0.6, -0.75]], 0.025, 8), M.steel);
    add(tube([[-W / 2 + 0.3, 0.6, 0.45], [W / 2 - 0.3, 0.6, 0.45]], 0.025, 8), M.steel);
    const vent = grp(g, 0, RID - 0.02, -0.05); vent.rotation.x = -0.5;
    add(box(1.1, 0.04, 0.7, 0.01), frame, 0, 0, -0.35, vent);
    add(softCylinder(0.35, 0.5, 0.04, 18), M.blue, W / 2 + 0.05, 0.25, -D / 2 - 0.15);       // Wassertank
  }
  flowers(add, g, -1.2, 0.0, D / 2 + 0.3, 1.0, 0.3, 1703);
  solids.push({ x: 0, z: 0, hw: W / 2 + 0.05, hd: D / 2 + 0.05, bottom: -P, top: RID });
  return { solids };
}

/* ======================================================================== Wohnmodul */
function buildWohnen(g, tier, P) {
  const add = adder(g), R = rng(1604), W = 4.6, D = 3.0, H = 2.6, LIFT = 0.55, solids = [];
  foundation(add, 5.4, 4.2, P, M.concrete);
  // Stelzen und Körper
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    add(softCylinder(0.1, LIFT + 0.1, 0.02, 12), M.steel, sx * (W / 2 - 0.4), LIFT / 2, sz * (D / 2 - 0.4) - 0.4);
    add(softCylinder(0.2, 0.06, 0.02, 14), M.dark, sx * (W / 2 - 0.4), 0.03, sz * (D / 2 - 0.4) - 0.4);
  }
  const zc = -0.4;
  add(rbox(W, H, D, 0.45, 4), M.white, 0, LIFT + H / 2, zc);
  add(rbox(W + 0.04, 0.22, D + 0.04, 0.1, 2), M.darkBlue, 0, LIFT + 0.2, zc);                   // dunkles Band unten
  add(rbox(W + 0.06, 0.08, D + 0.06, 0.04, 2), M.orange, 0, LIFT + H - 0.35, zc);              // Zierstreifen
  // Panoramafenster vorn, Seitenfenster, Tür an der rechten Seite
  const fw = grp(g, -0.55, LIFT + 1.45, zc + D / 2 + 0.01);
  add(rbox(2.5, 1.2, 0.1, 0.12, 2), M.darkBlue, 0, 0, -0.02, fw);
  flat(add(new THREE.PlaneGeometry(2.25, 0.95), M.lit, 0, 0, 0.036, fw));
  flat(add(new THREE.PlaneGeometry(2.3, 1.0), M.glass, 0, 0, 0.046, fw));
  for (const x of [-0.4, 0.4]) add(box(0.05, 1.0, 0.04, 0.01), M.darkBlue, x, 0, 0.05, fw);
  const sw = grp(g, -W / 2 - 0.01, LIFT + 1.5, zc, -Math.PI / 2);
  add(rbox(1.4, 0.7, 0.1, 0.12, 2), M.darkBlue, 0, 0, -0.02, sw);
  flat(add(new THREE.PlaneGeometry(1.25, 0.58), M.lit, 0, 0, 0.04, sw));
  const dg = grp(g, W / 2 + 0.01, LIFT, zc + 0.2, Math.PI / 2);
  add(rbox(1.0, 2.0, 0.12, 0.12, 2), M.darkBlue, 0, 1.0, -0.02, dg);
  add(rbox(0.82, 1.85, 0.06, 0.08, 2), M.steel, 0, 0.98, 0.03, dg);
  flat(add(new THREE.PlaneGeometry(0.35, 0.9), M.lit, 0, 1.3, 0.07, dg));
  flat(add(new THREE.SphereGeometry(0.04, 8, 6), M.okGlow, 0.33, 1.05, 0.08, dg));
  for (let i = 0; i < 3; i++) add(box(0.9, 0.08, 0.32, 0.02), M.steel, W / 2 + 0.25 + i * 0.3, LIFT - 0.12 - i * 0.17, zc + 0.2);
  // Terrasse vorn aus Holz mit Geländer
  const tz = zc + D / 2 + 0.6;
  for (let i = 0; i < 6; i++) add(box(W - 0.1, 0.05, 0.19, 0.015), M.woods[i % 3], 0, LIFT - 0.02, tz - 0.5 + i * 0.2);
  add(box(W, 0.12, 1.2, 0.02), M.woodDark, 0, LIFT - 0.12, tz);
  for (const x of [-W / 2 + 0.1, W / 2 - 0.1]) add(softCylinder(0.07, LIFT, 0.01, 10), M.steel, x, LIFT / 2 - 0.1, tz + 0.5);
  for (let i = 0; i <= 8; i++) add(box(0.04, 0.85, 0.04, 0.01), M.steel, -W / 2 + 0.1 + i * (W - 0.2) / 8, LIFT + 0.42, tz + 0.55);
  add(tube([[-W / 2 + 0.1, LIFT + 0.86, tz + 0.55], [W / 2 - 0.1, LIFT + 0.86, tz + 0.55]], 0.035, 8), M.wood);
  // Dach: Klimagerät, Antenne, kleines Solarpaneel
  add(box(0.8, 0.4, 0.6, 0.06, 2), M.steel, 1.4, LIFT + H + 0.2, zc - 0.6);
  add(ring(0.18, 0.02, 16).rotateX(Math.PI / 2), M.dark, 1.4, LIFT + H + 0.2, zc - 0.29);
  add(tube([[-1.8, LIFT + H, zc - 0.9], [-1.8, LIFT + H + 1.4, zc - 0.9]], 0.025, 6), M.steel);
  flat(add(new THREE.SphereGeometry(0.05, 8, 6), M.redGlow, -1.8, LIFT + H + 1.43, zc - 0.9));
  if (tier >= 1) {
    // Dachgarten mit Pflanzkästen, kleinem Baum und Geländer; Markise über der Terrasse
    for (const [x, z, w] of [[-1.3, zc - 0.4, 1.4], [0.3, zc + 0.9, 2.6], [-0.1, zc - 1.1, 1.6]]) {
      add(box(w, 0.35, 0.5, 0.04), M.wood, x, LIFT + H + 0.17, z);
      flowers(add, g, x, LIFT + H + 0.33, z, w - 0.15, 0.35, 1704 + Math.round(x * 10), 10);
    }
    add(capsule(0.05, 0.9, 8), M.woodDark, 0.8, LIFT + H + 0.45, zc - 0.3);
    for (let i = 0; i < 6; i++) { const a = i * 1.05; add(new THREE.SphereGeometry(0.32, 12, 8), i % 2 ? M.leaf : M.leaf2, 0.8 + Math.cos(a) * 0.22, LIFT + H + 1.05 + (i % 3) * 0.1, zc - 0.3 + Math.sin(a) * 0.22); }
    for (let i = 0; i <= 10; i++) add(box(0.03, 0.5, 0.03, 0.01), M.steel, -W / 2 + 0.3 + i * (W - 0.6) / 10, LIFT + H + 0.25, zc + D / 2 - 0.15);
    add(tube([[-W / 2 + 0.3, LIFT + H + 0.5, zc + D / 2 - 0.15], [W / 2 - 0.3, LIFT + H + 0.5, zc + D / 2 - 0.15]], 0.025, 6), M.steel);
    const aw = grp(g, -0.3, LIFT + 2.45, zc + D / 2 + 0.1); aw.rotation.x = 0.32;
    add(box(3.4, 0.03, 1.1, 0.01), M.awning, 0, 0, 0.55, aw);
    for (let i = 0; i < 8; i++) add(box(0.42, 0.18, 0.02, 0.005), i % 2 ? M.awning : M.fabric, -1.5 + i * 0.43, -0.08, 1.1, aw);
    for (const x of [-1.6, 1.0]) lamp(add, g, x, LIFT + 2.15, zc + D / 2, 0.15);
  }
  solids.push({ x: 0, z: zc, hw: W / 2, hd: D / 2, bottom: -P, top: LIFT + H + 0.3 });
  solids.push({ x: 0, z: tz, hw: W / 2, hd: 0.6, bottom: -P, top: LIFT });
  return { solids };
}

/* ======================================================================== Landeplatz */
function buildLandeplatz(g, tier, P) {
  const add = adder(g), S = 12, solids = [];
  foundation(add, S, S, P, M.concrete);
  // Fugen, Markierung (Kreis, Pfeile), Randstreifen
  for (const k of [-1, 1]) { flat(add(box(S - 0.4, 0.012, 0.04, 0.005), M.stoneDark, 0, 0.006, k * S / 4)); flat(add(box(0.04, 0.012, S - 0.4, 0.005), M.stoneDark, k * S / 4, 0.006, 0)); }
  flat(add(ring(3.6, 0.13, 64).scale(1, 0.08, 1), M.yellow, 0, 0.012, 0));
  flat(add(ring(2.7, 0.06, 64).scale(1, 0.08, 1), M.white, 0, 0.012, 0));
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, arrow = flat(add(extrude([[-0.35, 0], [0.35, 0], [0, 0.55]], 0.02, 0), M.white, Math.sin(a) * 4.5, 0.012, Math.cos(a) * 4.5));
    arrow.rotation.set(-Math.PI / 2, 0, a + Math.PI);
  }
  // eigenes Zeichen in der Mitte: Stern aus zwei Rauten
  for (const r of [0, Math.PI / 4]) { const m = flat(add(extrude([[0, -1.1], [0.32, 0], [0, 1.1], [-0.32, 0]], 0.02, 0), M.orange, 0, 0.014, 0)); m.rotation.set(-Math.PI / 2, 0, r); }
  // Warnstreifen an den Kanten
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    for (let k = -4; k <= 4; k++) {
      const u = k * 1.2, x = Math.cos(a) * u + Math.sin(a) * (S / 2 - 0.25), z = -Math.sin(a) * u + Math.cos(a) * (S / 2 - 0.25);
      flat(add(box(0.6, 0.012, 0.18, 0.004), k % 2 ? M.yellow : M.dark, x, 0.008, z)).rotation.y = a;
    }
  }
  // Randlichter
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, side = Math.floor(i / 3), t = (i % 3 - 1) * 4;
    const ax = [[t, S / 2 - 0.08], [S / 2 - 0.08, -t], [-t, -S / 2 + 0.08], [-S / 2 + 0.08, t]][side];
    add(softCylinder(0.12, 0.1, 0.02, 12), M.steel, ax[0], 0.05, ax[1]);
    flat(add(dome(0.09, 0.07, 12, 0), i % 3 === 1 ? M.amber : M.okGlow, ax[0], 0.1, ax[1]));
    void a;
  }
  // Rampe vorn und Info-Säule
  add(box(3, 0.4, 1.0, 0.05), M.concrete, 0, -0.2, S / 2 + 0.3).rotation.x = -0.25;
  add(rbox(0.35, 1.2, 0.25, 0.06, 2), M.white, S / 2 - 0.6, 0.6, S / 2 - 0.6);
  flat(add(new THREE.PlaneGeometry(0.25, 0.3), M.screen, S / 2 - 0.6, 0.85, S / 2 - 0.47));
  solids.push({ x: 0, z: 0, hw: S / 2, hd: S / 2, bottom: -P, top: 0 });
  return { solids, walk: true };
}

/* ======================================================================== Garage */
function buildGarage(g, tier, P) {
  const add = adder(g), R = rng(1606), W = 5.8, D = 4.8, H = 3.1, solids = [];
  foundation(add, 6.2, 5.2, P, M.concrete);
  add(new THREE.BoxGeometry(W - 0.3, H - 0.1, D - 0.3), M.inside, 0, H / 2, 0);
  // Wände aus Paneelen (abgerundete Platten), Ecksäulen, Dach mit Überstand
  const panels = (len, x0, z, ry, skip) => {
    const n = Math.round(len / 0.96);
    for (let i = 0; i < n; i++) {
      const u = -len / 2 + (i + 0.5) * len / n;
      if (skip && skip(u)) continue;
      const p = add(rbox(len / n - 0.03, H - 0.1, 0.12, 0.04, 2), i % 3 === 1 ? M.cladDark : M.clad, 0, 0, 0);
      const q = grp(g, x0, H / 2, z, ry); q.add(p); p.position.set(u, 0, 0);
    }
  };
  panels(W, 0, -D / 2, 0); panels(D, -W / 2, 0, Math.PI / 2); panels(D, W / 2, 0, -Math.PI / 2, (u) => Math.abs(u + 0.9) < 0.55);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(rbox(0.26, H + 0.1, 0.26, 0.06, 2), M.white, sx * W / 2, H / 2, sz * D / 2);
  add(rbox(W + 0.6, 0.26, D + 0.6, 0.08, 2), M.white, 0, H + 0.08, 0);
  add(rbox(W + 0.64, 0.06, D + 0.64, 0.03, 2), M.orange, 0, H - 0.05, 0);
  // Front: Rolltor (Lamellen) zwischen zwei Pfeilern, Fenster-Streifen rechts
  for (const s of [-1, 1]) add(rbox(0.5, H, 0.2, 0.05, 2), M.white, s * (W / 2 - 0.25), H / 2, D / 2);
  add(rbox(W - 1.0, 0.5, 0.2, 0.05, 2), M.white, 0, H - 0.25, D / 2);
  for (let i = 0; i < 10; i++) add(box(W - 1.05, 0.24, 0.06, 0.03), i % 5 === 4 ? M.steel : M.sheet, 0, 0.14 + i * 0.255, D / 2 - 0.04);
  for (let i = 0; i < 3; i++) flat(add(new THREE.PlaneGeometry(0.5, 0.14), M.glass, -1.2 + i * 1.2, 1.9, D / 2 + 0.0));
  lamp(add, g, 0, H - 0.6, D / 2 + 0.1, 0.25);
  // Seitentür rechts mit Licht
  const dg = grp(g, W / 2 + 0.07, 0, -0.9, Math.PI / 2);
  add(box(0.95, 2.1, 0.08, 0.02), M.steel, 0, 1.05, 0, dg);
  flat(add(new THREE.PlaneGeometry(0.5, 0.4), M.lit, 0, 1.6, 0.05, dg));
  add(box(0.1, 0.05, 0.08, 0.02), M.dark, 0.32, 1.0, 0.07, dg);
  // Dachaufbauten, Ölfässer, Reifenstapel
  add(rbox(1.0, 0.45, 0.8, 0.08, 2), M.steel, 1.6, H + 0.42, -1.0);
  add(ring(0.25, 0.03, 18).rotateX(Math.PI / 2), M.dark, 1.6, H + 0.67, -1.0);
  barrel(add, -W / 2 - 0.45, 0, 1.4, M.red, g); barrel(add, -W / 2 - 0.45, 0, 0.75, M.yellow, g);
  for (let i = 0; i < 3; i++) add(ring(0.32, 0.12, 22), M.rubber, -W / 2 - 0.5, 0.12 + i * 0.24, -1.2);
  void R;
  solids.push({ x: 0, z: 0, hw: W / 2 + 0.1, hd: D / 2 + 0.1, bottom: -P, top: H + 0.3 });
  return { solids };
}

/* ======================================================================== Energie */
function buildEnergie(g, tier, P) {
  const add = adder(g), solids = [], moving = [];
  if (tier === 0) {
    // Generator auf Betonplatte: Motorblock mit Lüftungsrippen, Tank, Auspuff, Kabeltrommel, Zaun aus Pfosten
    foundation(add, 5.6, 4.4, P, M.concrete);
    const gg = grp(g, -0.4, 0, -0.3);
    for (const s of [-1, 1]) add(box(2.6, 0.14, 0.16, 0.03), M.iron, 0, 0.07, s * 0.6, gg);
    add(rbox(1.9, 1.0, 1.1, 0.12, 2), M.green, -0.2, 0.65, 0, gg);
    for (let i = 0; i < 9; i++) add(box(0.05, 0.8, 1.16, 0.015), M.iron, -0.95 + i * 0.1, 0.65, 0, gg);
    add(softCylinder(0.45, 0.8, 0.08, 24).rotateZ(Math.PI / 2), M.green, 1.05, 0.62, 0, gg);
    add(ring(0.44, 0.04, 28).rotateZ(Math.PI / 2), M.iron, 1.46, 0.62, 0, gg);
    add(rbox(0.8, 0.1, 1.15, 0.03, 2), M.orange, -0.2, 1.18, 0, gg);
    add(tube([[0.2, 1.15, -0.35], [0.2, 1.9, -0.35], [0.35, 2.1, -0.35]], 0.06, 10), M.iron, 0, 0, 0, gg);
    add(rbox(0.5, 0.36, 0.05, 0.04, 2), M.dark, -0.6, 0.85, 0.57, gg);
    flat(add(new THREE.PlaneGeometry(0.3, 0.12), M.okGlow, -0.6, 0.9, 0.6, gg));
    // Tank auf Wiege
    add(capsule(0.45, 2.2, 18).rotateZ(Math.PI / 2), M.red, 0.3, 0.75, 1.45);
    for (const x of [-0.5, 1.1]) add(box(0.12, 0.4, 0.8, 0.02), M.iron, x, 0.2, 1.45);
    add(tube([[0.3, 0.7, 1.0], [0.1, 0.3, 0.6], [-0.3, 0.3, 0.3]], 0.03, 6), M.rubber);
    // Kabeltrommel und Kabel
    const reel = grp(g, 2.1, 0.45, -1.2);
    for (const s of [-1, 1]) add(softCylinder(0.42, 0.04, 0.01, 20).rotateX(Math.PI / 2), M.woodDark, 0, 0, s * 0.2, reel);
    add(softCylinder(0.25, 0.4, 0.02, 16).rotateX(Math.PI / 2), M.dark, 0, 0, 0, reel);
    // Pfosten mit Kette am Rand
    for (const [x, z] of [[-2.6, -2.0], [-2.6, 2.0], [2.6, 2.0], [2.6, -2.0]]) { add(softCylinder(0.06, 0.9, 0.01, 10), M.yellow, x, 0.45, z); add(softCylinder(0.075, 0.08, 0.01, 10), M.dark, x, 0.92, z); }
    for (const [a, b] of [[[-2.6, -2.0], [-2.6, 2.0]], [[2.6, 2.0], [2.6, -2.0]], [[-2.6, -2.0], [2.6, -2.0]]]) add(tube([[a[0], 0.8, a[1]], [(a[0] + b[0]) / 2, 0.6, (a[1] + b[1]) / 2], [b[0], 0.8, b[1]]], 0.015, 5), M.iron);
    solids.push({ x: -0.4, z: -0.3, hw: 1.5, hd: 0.65, bottom: -P, top: 1.3 });
    solids.push({ x: 0.3, z: 1.45, hw: 1.3, hd: 0.5, bottom: -P, top: 1.2 });
  } else if (tier === 1) {
    // Solarfeld: 2 × 3 Paneele auf Gestellen, nach Süden geneigt, Wechselrichter-Kasten
    foundation(add, 5.6, 4.4, P, M.concrete);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
      const x = -1.75 + c * 1.75, z = -1.0 + r * 1.85, pg = grp(g, x, 1.05, z); pg.rotation.x = -0.42;
      add(rbox(1.6, 0.06, 1.1, 0.02, 2), M.steel, 0, 0, 0, pg);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) add(box(0.36, 0.02, 0.33, 0.01), M.cell, -0.585 + i * 0.39, 0.035, -0.36 + j * 0.36, pg);
      add(softCylinder(0.05, 1.2, 0.01, 8), M.steel, x, 0.5, z - 0.3); add(softCylinder(0.05, 0.75, 0.01, 8), M.steel, x, 0.37, z + 0.35);
    }
    add(rbox(0.6, 0.9, 0.35, 0.06, 2), M.white, 2.45, 0.45, 1.7);
    flat(add(new THREE.PlaneGeometry(0.3, 0.15), M.screen, 2.45, 0.6, 1.88));
    flat(add(new THREE.SphereGeometry(0.035, 8, 6), M.okGlow, 2.6, 0.8, 1.88));
    add(box(5.0, 0.08, 0.2, 0.02), M.iron, 0, 0.04, 0.0);
    solids.push({ x: 0, z: 0, hw: 2.6, hd: 1.9, bottom: -P, top: 1.35 });
  } else {
    // Fusionsreaktor: stehender Ring auf Wiege mit leuchtendem Kern und Plasmaring, Kühltürme, Leitungen, Pult
    foundation(add, 5.6, 4.4, P, M.concrete);
    add(rbox(4.6, 0.25, 2.2, 0.08, 2), M.white, 0, 0.12, -0.3);
    for (let i = 0; i < 2; i++) { flat(add(ring(1.45 - i * 0.35, 0.03, 48).scale(1, 0.1, 1), M.cyan, 0, 0.26, -0.3)); }
    const core = grp(g, 0, 1.9, -0.3);
    add(ring(1.25, 0.32, 56).rotateX(Math.PI / 2), M.white, 0, 0, 0, core);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; add(rbox(0.3, 0.3, 0.78, 0.05, 2), M.darkBlue, Math.cos(a) * 1.25, Math.sin(a) * 1.25, 0, core).rotation.z = a; }
    for (const s of [-1, 1]) add(ring(1.25, 0.06, 56).rotateX(Math.PI / 2), M.steel, 0, 0, s * 0.34, core);
    flat(add(new THREE.SphereGeometry(0.38, 24, 16), M.plasma, 0, 0, 0, core));
    // Wiege
    for (const s of [-1, 1]) add(extrude([[-0.6, 0], [0.6, 0], [0.35, 0.95], [-0.35, 0.95]], 0.5, 0.04), M.steel, s * 0.9, 0.25, -0.3);
    // Kühltürme links und rechts mit Leitungen
    for (const s of [-1, 1]) {
      add(lathe([[0.55, 0], [0.5, 0.6], [0.4, 1.6], [0.45, 2.3], [0.5, 2.4], [0, 2.4]], 28), M.white, s * 2.1, 0.25, 0.9);
      add(ring(0.47, 0.04, 28), M.orange, s * 2.1, 2.2, 0.9);
      add(tube([[s * 1.75, 0.9, 0.7], [s * 1.2, 1.3, 0.2], [s * 0.6, 1.9, -0.3]], 0.09, 10), M.steel);
      flat(add(ring(0.5, 0.03, 28), M.cyan, s * 2.1, 2.62, 0.9));
    }
    // Pult mit Bildschirm
    add(rbox(1.0, 0.85, 0.5, 0.06, 2), M.darkBlue, 0, 0.42, 1.6);
    const scr = flat(add(new THREE.PlaneGeometry(0.8, 0.35), M.screen, 0, 0.95, 1.5)); scr.rotation.x = -0.5;
    add(rbox(0.9, 0.06, 0.45, 0.02, 2), M.steel, 0, 0.88, 1.55).rotation.x = -0.5;
    // drehender Plasmaring (bewegt, nicht gebacken)
    const spin = new THREE.Group(); spin.position.set(0, 1.9, -0.3);
    const pr = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.045, 10, 64), M.plasma); spin.add(pr);
    const pr2 = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.045, 10, 64), M.cyan); pr2.rotation.y = Math.PI / 2; spin.add(pr2);
    moving.push({ obj: spin, spin: 1.6, axis: 'z' });
    solids.push({ x: 0, z: -0.3, hw: 1.8, hd: 0.6, bottom: -P, top: 3.4 });
    for (const s of [-1, 1]) solids.push({ x: s * 2.1, z: 0.9, hw: 0.55, hd: 0.55, bottom: -P, top: 2.6 });
    solids.push({ x: 0, z: 1.6, hw: 0.5, hd: 0.25, bottom: -P, top: 1.0 });
  }
  return { solids, moving };
}

/* ======================================================================== Deko */
function buildLaterne(g, tier, P) {
  const add = adder(g);
  foundation(add, 0.6, 0.6, P, M.stone);
  add(lathe([[0.2, 0], [0.18, 0.2], [0.08, 0.28], [0.06, 2.1], [0.09, 2.15], [0, 2.15]], 16), M.iron, 0, 0, 0);
  const lg = grp(g, 0, 2.15, 0);
  add(lathe([[0.14, 0], [0.18, 0.05], [0.18, 0.08], [0, 0.08]], 16), M.iron, 0, 0, 0, lg);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; add(box(0.03, 0.42, 0.03, 0.01), M.iron, Math.cos(a) * 0.15, 0.3, Math.sin(a) * 0.15, lg); }
  flat(add(new THREE.CylinderGeometry(0.13, 0.13, 0.4, 12, 1, true), M.glass, 0, 0.3, 0, lg));
  flat(add(new THREE.SphereGeometry(0.08, 12, 8), M.bulb, 0, 0.3, 0, lg));
  add(lathe([[0.22, 0], [0.12, 0.16], [0.03, 0.22], [0, 0.26]], 16), M.iron, 0, 0.5, 0, lg);
  return { solids: [{ x: 0, z: 0, hw: 0.16, hd: 0.16, bottom: -P, top: 2.6 }] };
}
function buildBank(g, tier, P) {
  const add = adder(g);
  foundation(add, 1.8, 0.7, P, M.stone);
  for (const s of [-1, 1]) {
    add(extrude([[-0.25, 0], [0.25, 0], [0.22, 0.42], [0.28, 0.45], [0.18, 0.9], [0.1, 0.88], [0.18, 0.48], [-0.25, 0.42]], 0.07, 0.02), M.iron, s * 0.7, 0, 0).rotation.y = Math.PI / 2;
  }
  for (let i = 0; i < 4; i++) add(box(1.7, 0.05, 0.1, 0.02), M.woods[i % 3], 0, 0.46, -0.16 + i * 0.12);
  for (let i = 0; i < 3; i++) { const b = add(box(1.7, 0.1, 0.04, 0.02), M.woods[i % 3], 0, 0.6 + i * 0.12, -0.24 - i * 0.025); b.rotation.x = -0.2; }
  return { solids: [{ x: 0, z: 0, hw: 0.85, hd: 0.3, bottom: -P, top: 0.5 }] };
}
function buildKuebel(g, tier, P) {
  const add = adder(g);
  foundation(add, 0.9, 0.9, Math.max(0.1, P), M.stone);
  add(lathe([[0.3, 0], [0.42, 0.05], [0.46, 0.55], [0.5, 0.6], [0.5, 0.65], [0.4, 0.65], [0.38, 0.5], [0, 0.5]], 24), M.stoneLight, 0, 0, 0);
  add(new THREE.CylinderGeometry(0.39, 0.39, 0.04, 20), M.soil, 0, 0.6, 0);
  flowers(add, g, 0, 0.6, 0, 0.6, 0.6, 1711, 22);
  for (let i = 0; i < 5; i++) { const a = i * 1.25; add(new THREE.SphereGeometry(0.12, 10, 7), M.leaf, Math.cos(a) * 0.25, 0.68, Math.sin(a) * 0.25).scale.y = 0.6; }
  return { solids: [{ x: 0, z: 0, hw: 0.45, hd: 0.45, bottom: -P, top: 0.65 }] };
}
function buildFahne(g, tier, P) {
  const add = adder(g), moving = [];
  foundation(add, 0.7, 0.7, P, M.stone);
  add(lathe([[0.25, 0], [0.22, 0.15], [0.1, 0.22], [0, 0.22]], 16), M.stoneLight, 0, 0, 0);
  add(capsule(0.04, 5.0, 8), M.steel, 0, 2.6, 0);
  add(new THREE.SphereGeometry(0.07, 10, 8), M.orange, 0, 5.12, 0);
  // Fahnentuch mit sanften Wellen: Ebene, zur Seite verbogen
  const cloth = new THREE.PlaneGeometry(1.6, 1.0, 16, 6), p = cloth.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 0.8; p.setZ(i, Math.sin(x * 3.2) * 0.12 * x / 1.6 + Math.sin(p.getY(i) * 2) * 0.02); }
  cloth.computeVertexNormals();
  const fg = grp(g, 0.84, 4.45, 0);
  const cl = add(cloth, MAT.fabric(0xff8a3d), 0, 0, 0, fg); cl.material = MAT.fabric(0xff8a3d);
  const em = new THREE.CircleGeometry(0.22, 24), emp = em.attributes.position;
  for (let i = 0; i < emp.count; i++) { const x = emp.getX(i) + 0.8 - 0.25; emp.setZ(i, Math.sin(x * 3.2) * 0.12 * x / 1.6 + 0.012); }
  em.computeVertexNormals();
  flat(add(em, MAT.fabric(0xf6f0e2), -0.25, 0, 0, fg));
  for (const m of fg.children) m.material.side = THREE.DoubleSide;
  return { solids: [{ x: 0, z: 0, hw: 0.2, hd: 0.2, bottom: -P, top: 5 }], moving };
}
function buildWeg(g, tier, P) {
  const add = adder(g), R = rng(1712);
  // vier unregelmässige Platten, leicht verschieden hoch und gedreht, mit Fugen (Gras darf in die Fugen)
  for (let i = 0; i < 4; i++) {
    const x = (i % 2 - 0.5) * 1.0, z = (Math.floor(i / 2) - 0.5) * 1.0;
    const pts = []; for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2 + R() * 0.3, r = 0.5 + R() * 0.08; pts.push([Math.cos(a) * r * 1.0, Math.sin(a) * r * 1.0]); }
    const s = add(extrude(pts.map(([a, b]) => [Math.max(-0.47, Math.min(0.47, a)), Math.max(-0.47, Math.min(0.47, b))]), 0.12 + P, 0.03), R() < 0.5 ? M.stoneLight : M.stone, x, -P / 2 - 0.04, z);
    s.rotation.set(-Math.PI / 2, 0, R() * 0.2 - 0.1);
  }
  return { solids: [], walk: true };
}
function buildBake(g, tier, P) {
  const add = adder(g), moving = [];
  foundation(add, 1.8, 1.8, P, M.concrete);
  add(lathe([[0.85, 0], [0.85, 0.15], [0.7, 0.25], [0.32, 0.35], [0.2, 2.6], [0.26, 2.7], [0.26, 2.9], [0.12, 3.0], [0, 3.0]], 28), M.white, 0, 0, 0);
  add(ring(0.62, 0.05, 32), M.orange, 0, 0.27, 0);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; add(extrude([[0, 0], [0.5, 0], [0.12, 1.6], [0, 1.6]], 0.06, 0.015), M.darkBlue, Math.cos(a) * 0.22, 0.3, Math.sin(a) * 0.22).rotation.y = -a; }
  flat(add(new THREE.SphereGeometry(0.14, 16, 12), M.amber, 0, 3.05, 0));
  add(softCylinder(0.06, 0.05, 0.01, 12), M.dark, 0, 0.4, 0.75);
  // drehender Lichtring oben (bewegt)
  const spin = new THREE.Group(); spin.position.set(0, 2.78, 0);
  spin.add(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 8, 40).rotateX(Math.PI / 2), M.amber));
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.42), M.steel); b.rotation.y = i * Math.PI / 3 * 2; b.position.set(Math.sin(i * 2.094) * 0.2, 0, Math.cos(i * 2.094) * 0.2); spin.add(b); }
  moving.push({ obj: spin, spin: 1.2, axis: 'y' });
  return { solids: [{ x: 0, z: 0, hw: 0.4, hd: 0.4, bottom: -P, top: 3.1 }, { x: 0, z: 0, hw: 0.85, hd: 0.85, bottom: -P, top: 0.3 }], moving };
}

const BUILDERS = { lager: buildLager, werkstatt: buildWerkstatt, gewaechshaus: buildGewaechshaus, wohnen: buildWohnen, landeplatz: buildLandeplatz,
  garage: buildGarage, energie: buildEnergie, laterne: buildLaterne, bank: buildBank, kuebel: buildKuebel, fahne: buildFahne, weg: buildWeg, bake: buildBake,
  bohrer: buildBohrer, pumpe: buildPumpe, sammler: buildSammler,
  schmelze: buildSchmelze, raffinerie: buildRaffinerie, montage: buildMontage, veredler: buildVeredler, terminal: buildTerminal };

/* Gebäude bauen: type aus js/player/buildings.js, tier = Stufe, P = Tiefe des Fundaments (m),
   opts: { res } – geförderter Rohstoff (Farbe des Haufens im Behälter einer Maschine) */
export function buildBuilding(type, tier, P = 0.6, opts = {}) {
  M = M || materials();
  const g = new THREE.Group();
  const r = BUILDERS[type](g, tier, Math.max(0.15, P), opts);
  return { group: g, moving: r.moving || [], solids: r.solids || [], walk: !!r.walk, spots: r.spots || {} };
}
