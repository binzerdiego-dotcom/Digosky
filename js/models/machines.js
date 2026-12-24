/* Abbau-Maschinen für die Basis (Prompt 17a): Bohrer → Tiefbohrer, Pumpe → Kompressor-Pumpe,
   Pflanzensammler → Erntedrohnen-Station. Eigenes Design aus Baukasten-Formen und -Materialien.
   Gleiche Koordinaten wie js/models/base.js (Boden y = 0, Mitte im Ursprung, Vorderseite +Z, P = Fundament).

   Bewegte Teile (nicht gebacken) mit Bedeutung für js/world/base.js:
   { obj, spin, axis, run }  dreht sich, mit run nur wenn die Maschine läuft (sanft an- und auslaufend)
   { obj, beacon, spin }     Rundumleuchte: dreht und leuchtet nur im Betrieb
   { obj, runLit }           Leuchte, die nur im Betrieb an ist (Flutlicht, Anzeige)
   { obj, lamp }             Statuslampe (grün läuft, gelb Behälter voll, rot kein Strom, dunkel aus)
   { obj, fill }             Füllstand im Behälter (Höhe 0..1)
   { obj, bob }              schwebt auf und ab (Drohnen)
   spots: Punkte in Gebäude-Koordinaten für Staub, Dampf usw. */
import * as THREE from 'three';
import { bake, roundedBox as rbox, softCylinder, tube, ring, lathe, capsule, dome, organicRock } from '../render/shapes.js';
import { MAT } from '../render/materials.js';
import { RESOURCES } from '../world/resources.js';
import { baseMats, adder, flat, grp, box, barrel } from './base.js';

let M = null;
const pileMats = new Map();
/* Material für den Haufen im Behälter: Farbe des geförderten Rohstoffs, Metall glänzt etwas */
function pileMat(res) {
  if (pileMats.has(res)) return pileMats.get(res);
  const R = RESOURCES[res], c = new THREE.Color(R?.color || '#6a6460').lerp(new THREE.Color(R?.hi || '#999'), 0.25);
  const metal = R?.icon === 'ore';
  const m = R?.icon === 'crystal' || R?.icon === 'gem' ? MAT.glow(c.getHex(), 0.9) : metal ? MAT.metal(c.getHex()) : MAT.stone(c.getHex(), 0);
  pileMats.set(res, m);
  return m;
}

/* Gitter-Bein mit Querstreben zwischen zwei Punkten */
const strut = (add, a, b, r, mat, parent) => add(tube([a, b], r, 8), mat, 0, 0, 0, parent);

/* Schaltschrank mit Bildschirm und Statuslampe (bewegt) */
export function cabinet(add, g, x, z, ry, moving) {
  M = M || baseMats();
  const c = grp(g, x, 0, z, ry);
  add(rbox(0.62, 1.15, 0.38, 0.05, 2), M.white, 0, 0.575 + 0.08, 0, c);
  add(box(0.7, 0.08, 0.46, 0.02), M.dark, 0, 0.04, 0, c);
  add(rbox(0.5, 0.36, 0.04, 0.03, 2), M.dark, 0, 0.88, 0.19, c);
  flat(add(new THREE.PlaneGeometry(0.42, 0.26), M.screen, 0, 0.88, 0.215, c));
  add(box(0.5, 0.05, 0.03, 0.01), M.orange, 0, 0.6, 0.2, c);
  for (let i = 0; i < 3; i++) add(softCylinder(0.03, 0.03, 0.008, 10).rotateX(Math.PI / 2), M.dark, -0.15 + i * 0.15, 0.48, 0.2, c);
  add(softCylinder(0.07, 0.06, 0.01, 12), M.dark, 0, 1.27, 0, c);
  const lampObj = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), M.okGlow);
  lampObj.position.set(x, 1.34, z);
  moving.push({ obj: lampObj, lamp: true });
  return c;
}

/* Rundumleuchte (bewegt): Glas-Kappe mit drehendem Spiegel */
export function beacon(add, g, x, y, z, moving) {
  M = M || baseMats();
  add(softCylinder(0.09, 0.08, 0.01, 12), M.dark, x, y + 0.04, z);
  flat(add(dome(0.085, 0.13, 14), MAT.glass(0xffb060, 0.45), x, y + 0.08, z));
  const s = new THREE.Group(); s.position.set(x, y + 0.14, z);
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.03), M.amber); m.position.z = 0.02; s.add(m);
  moving.push({ obj: s, beacon: true, spin: 7, axis: 'y' });
}

/* Flutlicht: Gehäuse fest, leuchtende Scheibe nur im Betrieb */
export function flood(add, g, x, y, z, ry, tilt, moving) {
  M = M || baseMats();
  const f = grp(g, x, y, z, ry); f.rotation.x = tilt;
  add(rbox(0.4, 0.28, 0.16, 0.04, 2), M.dark, 0, 0, 0, f);
  add(box(0.06, 0.2, 0.06, 0.01), M.dark, 0, -0.2, -0.04, f);
  const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.22), M.bulb);
  f.updateMatrixWorld(true);
  lens.applyMatrix4(f.matrixWorld); lens.translateZ(0.085);
  moving.push({ obj: lens, runLit: true });
}

/* ======================================================================== Bohrer */
export function buildBohrer(g, tier, P, o = {}) {
  M = M || baseMats();
  const add = adder(g), moving = [], solids = [];
  const deep = tier >= 1, paint = deep ? M.orange : M.yellow, top = deep ? 6.6 : 5.4, foot = 1.02, head = 0.3;
  add(box(3.6, P, 3.6, 0.08, 2), M.concrete, 0, -P / 2, 0);
  // Stahl-Deck mit Warnstreifen vorne und hinten
  add(box(3.2, 0.1, 3.2, 0.02), MAT.paint(0x6a7076, { wear: 0.9, rough: 0.7 }), 0, 0.05, 0);
  for (let i = 0; i < 7; i++) add(box(0.04, 0.012, 3.1, 0.005), M.iron, -1.35 + i * 0.45, 0.104, 0);      // Riffelleisten
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) add(box(0.18, 0.012, 0.12, 0.004), i % 2 ? M.dark : M.yellow, -1.44 + i * 0.36, 0.106, s * 1.52).rotation.y = 0.6;
  // Bohrloch-Kragen mit Flansch
  add(softCylinder(0.5, 0.22, 0.04, 24), M.iron, 0, 0.21, 0);
  add(ring(0.47, 0.035, 28), M.steel, 0, 0.32, 0);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(softCylinder(0.03, 0.05, 0.008, 8), M.steel, Math.cos(a) * 0.43, 0.34, Math.sin(a) * 0.43); }
  // Turm: vier Beine (unten breit, oben schmal), Querriegel und Diagonalen auf jeder Seite
  const legAt = (y) => foot + (head - foot) * (y / top);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    strut(add, [sx * foot, 0.1, sz * foot], [sx * head, top, sz * head], 0.065, paint, g);
    add(box(0.26, 0.06, 0.26, 0.02), M.iron, sx * foot, 0.13, sz * foot);                           // Fussplatte
    for (let k = 0; k < 4; k++) add(softCylinder(0.025, 0.04, 0.006, 8), M.steel, sx * foot + (k % 2 - 0.5) * 0.16, 0.18, sz * foot + (k > 1 ? 0.08 : -0.08));
  }
  const levels = deep ? [0.0, 1.5, 3.0, 4.5, 6.0] : [0.0, 1.35, 2.7, 4.05, 5.2];
  for (let i = 0; i < levels.length - 1; i++) {
    const y0 = Math.max(0.6, levels[i]), y1 = levels[i + 1], w0 = legAt(y0), w1 = legAt(y1);
    for (const [ax, az] of [[1, 0], [0, 1]]) for (const s of [-1, 1]) {
      // Seite: Querriegel oben und ein X
      const P0 = (u, y, w) => (ax ? [u * w, y, s * w] : [s * w, y, u * w]);
      strut(add, P0(-1, y1, w1), P0(1, y1, w1), 0.03, paint, g);
      if ((ax && s > 0 && i === 0)) continue;                                                        // vorne unten frei (Zugang)
      strut(add, P0(-1, y0, w0), P0(1, y1, w1), 0.022, M.iron, g);
      strut(add, P0(1, y0, w0), P0(-1, y1, w1), 0.022, M.iron, g);
    }
  }
  // Turmkrone mit Seilrolle
  add(rbox(0.86, 0.26, 0.86, 0.05, 2), paint, 0, top + 0.1, 0);
  add(box(0.96, 0.05, 0.96, 0.015), M.dark, 0, top + 0.25, 0);
  for (const s of [-1, 1]) add(box(0.06, 0.4, 0.4, 0.015), M.iron, s * 0.2, top + 0.45, 0);
  const sheave = new THREE.Group(); sheave.position.set(0, top + 0.5, 0);
  sheave.add(new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.04, 8, 24).rotateY(Math.PI / 2), M.steel));
  sheave.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 10).rotateZ(Math.PI / 2), M.dark));
  moving.push({ obj: sheave, spin: 2.2, axis: 'x', run: true });
  // Seile zur Antriebseinheit
  const driveY = deep ? 3.6 : 3.0;
  for (const s of [-1, 1]) add(tube([[0, top + 0.33, s * 0.05], [0, driveY + 0.45, s * 0.05]], 0.012, 5), M.dark);
  // Antrieb (Top Drive): Motorblock mit Kühlrippen, Getriebe, Schläuche
  const dv = grp(g, 0, driveY, 0);
  add(rbox(0.62, 0.62, 0.5, 0.07, 2), deep ? M.white : M.orange, 0, 0.1, 0, dv);
  for (let i = 0; i < 6; i++) add(box(0.66, 0.025, 0.54, 0.008), M.iron, 0, -0.12 + i * 0.08, 0, dv);
  add(softCylinder(0.2, 0.28, 0.03, 18), M.iron, 0, -0.32, 0, dv);
  add(box(0.32, 0.18, 0.12, 0.02), M.dark, 0, 0.5, 0, dv);
  add(tube([[0.28, 0.15, -0.1], [0.8, 0.0, -0.5], [0.95, -1.5, -0.9], [1.0, -driveY + 0.5, -1.05]], 0.035, 8), M.rubber);
  add(tube([[-0.28, 0.1, -0.1], [-0.7, -0.1, -0.6], [-1.05, -driveY + 0.7, -1.3]], 0.03, 8), M.rubber);
  // Führungsschienen am Turm für den Antrieb
  for (const s of [-1, 1]) add(box(0.05, top - 0.8, 0.05, 0.01), M.steel, s * 0.36, (top - 0.8) / 2 + 0.6, -0.28);
  // Bohrgestänge mit Förderschnecke (bewegt, dreht im Betrieb)
  const drill = new THREE.Group();
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, driveY - 0.55, 12), M.steel); rod.position.y = (driveY - 0.55) / 2 + 0.3; drill.add(rod);
  const turns = deep ? 5 : 4, hR = deep ? 0.3 : 0.24, hH = 1.25, pts = [];
  for (let i = 0; i <= turns * 16; i++) { const t = i / (turns * 16), a = t * turns * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * hR, 0.34 + t * hH, Math.sin(a) * hR)); }
  const helix = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), turns * 24, 0.035, 6), M.iron); drill.add(helix);
  if (deep) {
    const pts2 = pts.map((p) => new THREE.Vector3(-p.x, p.y, -p.z));
    drill.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts2), turns * 24, 0.03, 6), M.iron));
  }
  for (const y of [driveY - 0.9, 2.0]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 12), M.dark); c.position.y = y; drill.add(c); }
  moving.push({ obj: drill, spin: 5, axis: 'y', run: true });
  // Förderrinne vom Bohrloch in den Behälter (rechts) und Behälter mit Erzhaufen
  const binW = deep ? 1.0 : 0.85, binD = deep ? 1.4 : 1.15, bx = 1.32, bh = deep ? 0.85 : 0.75;
  const chute = grp(g, 0.75, 0.45, 0); chute.rotation.z = -0.32;
  add(box(0.9, 0.04, 0.34, 0.01), M.steel, 0, 0, 0, chute);
  for (const s of [-1, 1]) add(box(0.9, 0.14, 0.03, 0.01), M.steel, 0, 0.07, s * 0.17, chute);
  add(box(binW, 0.05, binD, 0.015), M.iron, bx, 0.14, 0);
  for (const s of [-1, 1]) { add(box(binW, bh, 0.05, 0.015), M.iron, bx, 0.14 + bh / 2, s * binD / 2); add(box(0.05, bh, binD, 0.015), M.iron, bx + s * binW / 2, 0.14 + bh / 2, 0); }
  for (const s of [-1, 1]) add(box(binW + 0.08, 0.05, 0.08, 0.015), paint, bx, 0.14 + bh, s * binD / 2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(box(0.08, 0.14, 0.08, 0.015), M.dark, bx + sx * (binW / 2 - 0.06), 0.07, sz * (binD / 2 - 0.06));
  const pileGeo = organicRock(1733, 0.5, 0.22); pileGeo.scale(binW * 0.95, 1.2, binD * 0.95); pileGeo.translate(0, 0.0, 0);
  const pile = new THREE.Mesh(pileGeo, pileMat(o.res || 'eisen'));
  const pileG = new THREE.Group(); pileG.position.set(bx, 0.17, 0); pileG.add(pile); pile.position.y = 0;
  pile.scale.set(1, (bh - 0.04) / 0.6, 1);
  moving.push({ obj: pileG, fill: true });
  // Schaltschrank links vorne, Kabel zum Turm
  cabinet(add, g, -1.3, 1.15, 0.35, moving);
  add(tube([[-1.3, 0.12, 0.95], [-0.9, 0.11, 0.5], [-0.5, 0.11, 0.2]], 0.03, 6), M.rubber);
  // Rundumleuchte auf der Krone, Flutlicht am Turm
  beacon(add, g, 0.3, top + 0.27, 0.3, moving);
  flood(add, g, 0, deep ? 4.6 : 3.9, legAt(deep ? 4.6 : 3.9) + 0.06, 0, 0.5, moving);
  if (deep) {
    flood(add, g, -legAt(4.6) - 0.06, 4.6, 0, -Math.PI / 2, 0.5, moving);
    // Motorhaus hinten links und Geländer
    const mh = grp(g, -1.05, 0, -1.2);
    add(rbox(1.05, 1.25, 0.85, 0.08, 2), M.white, 0, 0.7, 0, mh);
    add(rbox(1.09, 0.12, 0.89, 0.04, 2), M.darkBlue, 0, 0.2, 0, mh);
    for (let i = 0; i < 5; i++) add(box(0.6, 0.035, 0.03, 0.01), M.dark, 0, 0.6 + i * 0.1, 0.43, mh);
    add(tube([[0.3, 1.3, -0.2], [0.3, 1.9, -0.2], [0.45, 2.05, -0.2]], 0.05, 8), M.iron, 0, 0, 0, mh);
    for (const [a, b] of [[[-1.55, -1.55], [1.55, -1.55]], [[-1.55, -1.55], [-1.55, 0.6]]]) {
      for (const y of [0.55, 1.0]) add(tube([[a[0], y, a[1]], [b[0], y, b[1]]], 0.025, 6), M.yellow);
      add(tube([[a[0], 0.1, a[1]], [a[0], 1.0, a[1]]], 0.03, 6), M.yellow);
    }
    solids.push({ x: -1.05, z: -1.2, hw: 0.55, hd: 0.45, bottom: -P, top: 1.4 });
  }
  solids.push({ x: bx, z: 0, hw: binW / 2 + 0.05, hd: binD / 2 + 0.05, bottom: -P, top: 0.14 + bh });
  solids.push({ x: -1.3, z: 1.15, hw: 0.35, hd: 0.25, bottom: -P, top: 1.3, rot: 0.35 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) solids.push({ x: sx * (foot - 0.1), z: sz * (foot - 0.1), hw: 0.14, hd: 0.14, bottom: -P, top: top });
  solids.push({ x: 0, z: 0, hw: 0.5, hd: 0.5, bottom: -P, top: driveY + 0.7 });
  return { solids, moving, spots: { dust: [0, 0.4, 0], bin: [bx, 0.9, 0], top: [0, top + 0.5, 0] } };
}

/* ======================================================================== Pumpe */
export function buildPumpe(g, tier, P, o = {}) {
  M = M || baseMats();
  const add = adder(g), moving = [], solids = [], big = tier >= 1;
  add(box(3.4, P, 3.4, 0.08, 2), M.concrete, 0, -P / 2, 0);
  add(box(3.1, 0.06, 3.1, 0.02), M.concrete, 0, 0.03, 0);
  // Bohrkopf mit Ventilen (vorne links)
  const wx = -0.8, wz = 0.7, wh = grp(g, wx, 0, wz);
  add(softCylinder(0.32, 0.2, 0.03, 20), M.iron, 0, 0.16, 0, wh);
  add(softCylinder(0.16, 1.25, 0.02, 16), M.red, 0, 0.85, 0, wh);
  for (const y of [0.4, 0.8, 1.2]) { add(softCylinder(0.24, 0.08, 0.02, 18), M.iron, 0, y, 0, wh); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; add(softCylinder(0.02, 0.1, 0.005, 6), M.steel, Math.cos(a) * 0.2, y, Math.sin(a) * 0.2, wh); } }
  for (const [y, s] of [[0.62, 1], [1.02, -1]]) {
    add(tube([[0, y, 0], [s * 0.45, y, 0]], 0.06, 10), M.red, 0, 0, 0, wh);
    add(ring(0.14, 0.022, 18).rotateZ(Math.PI / 2), M.yellow, s * 0.5, y, 0, wh);
    add(capsule(0.015, 0.26, 6).rotateX(Math.PI / 2), M.yellow, s * 0.5, y, 0, wh);
  }
  add(ring(0.16, 0.03, 20), M.yellow, 0, 1.55, 0, wh);
  add(softCylinder(0.03, 0.14, 0.008, 8), M.steel, 0, 1.55, 0, wh);
  // Manometer
  add(softCylinder(0.09, 0.04, 0.01, 16).rotateX(Math.PI / 2), M.steel, 0, 1.3, 0.18, wh);
  flat(add(new THREE.CircleGeometry(0.075, 16), M.white, 0, 1.3, 0.205, wh));
  // Leitung zum Tank
  add(tube([[wx, 0.62, wz], [wx + 0.6, 0.62, wz], [wx + 0.8, 0.62, wz - 0.4], [wx + 0.8, 0.62, -0.5]], 0.06, 10), M.steel);
  // liegender Tank auf Sätteln (hinten), bei der Kompressor-Pumpe zwei
  const tanks = big ? [-0.62, 0.62] : [0];
  for (const tx of tanks) {
    const tz = -1.0;
    add(capsule(big ? 0.42 : 0.5, 1.9, 22).rotateZ(Math.PI / 2), M.white, tx * 1.0 + 0.4, big ? 0.72 : 0.8, tz);
    for (const x of [-0.5, 0.5]) add(box(0.14, 0.45, 0.8, 0.02), M.iron, tx + 0.4 + x, 0.25, tz);
    add(ring(big ? 0.43 : 0.51, 0.03, 30).rotateZ(Math.PI / 2), M.orange, tx + 0.4, big ? 0.72 : 0.8, tz);
    add(softCylinder(0.07, 0.18, 0.01, 10), M.steel, tx + 0.4, (big ? 0.72 : 0.8) + (big ? 0.48 : 0.55), tz);
  }
  // Verdichter mit Schwungrad und Riemen (rechts vorne)
  const cx = 0.95, cz = 0.65;
  add(rbox(0.8, 0.55, 0.6, 0.06, 2), big ? M.darkBlue : M.green, cx, 0.36, cz);
  for (let i = 0; i < 5; i++) add(box(0.84, 0.025, 0.04, 0.008), M.iron, cx, 0.22 + i * 0.07, cz + 0.31);
  add(softCylinder(0.15, 0.3, 0.02, 14), M.iron, cx - 0.1, 0.78, cz);
  const wheel = new THREE.Group(); wheel.position.set(cx + 0.48, 0.42, cz);
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 8, 26).rotateY(Math.PI / 2), M.dark));
  for (let i = 0; i < 4; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.44, 0.03), M.steel); sp.rotation.x = i * Math.PI / 4; wheel.add(sp); }
  moving.push({ obj: wheel, spin: 6, axis: 'x', run: true });
  add(tube([[cx - 0.3, 0.62, cz - 0.1], [cx - 0.3, 0.62, -0.45]], 0.045, 8), M.steel);
  if (big) {
    // Kühler mit Lüfter
    add(rbox(0.7, 0.7, 0.2, 0.04, 2), M.dark, 0.2, 0.5, 1.3);
    const fan = new THREE.Group(); fan.position.set(0.2, 0.5, 1.42);
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.27, 0.012), M.steel); b.position.y = 0.13; const h = new THREE.Group(); h.rotation.z = i * Math.PI / 2; h.add(b); fan.add(h); }
    moving.push({ obj: fan, spin: 9, axis: 'z', run: true });
    add(ring(0.3, 0.02, 24).rotateX(Math.PI / 2), M.steel, 0.2, 0.5, 1.42);
  }
  cabinet(add, g, -1.3, -0.35, Math.PI / 2, moving);
  beacon(add, g, wx, 1.6, wz, moving);
  // kleiner Behälter-Anzeiger: senkrechtes Glasrohr am Tank mit Füllstand
  const gx = 1.45, gz = -0.6;
  flat(add(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 12, 1, true), M.glass, gx, 0.65, gz));
  add(softCylinder(0.08, 0.05, 0.01, 12), M.steel, gx, 0.15, gz); add(softCylinder(0.08, 0.05, 0.01, 12), M.steel, gx, 1.17, gz);
  const lvl = new THREE.Group(); lvl.position.set(gx, 0.17, gz);
  const lm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.96, 10).translate(0, 0.48, 0), MAT.glow(o.res === 'wasser' ? 0x3a8ae0 : 0x7fe0ff, 1.2)); lvl.add(lm);
  moving.push({ obj: lvl, fill: true });
  solids.push({ x: wx, z: wz, hw: 0.35, hd: 0.35, bottom: -P, top: 1.6 });
  solids.push({ x: 0.4, z: -1.0, hw: big ? 1.4 : 1.25, hd: 0.55, bottom: -P, top: 1.4 });
  solids.push({ x: cx, z: cz, hw: 0.45, hd: 0.35, bottom: -P, top: 0.9 });
  solids.push({ x: -1.3, z: -0.35, hw: 0.25, hd: 0.35, bottom: -P, top: 1.3 });
  return { solids, moving, spots: { dust: [wx, 1.65, wz], top: [wx, 1.7, wz] } };
}

/* ======================================================================== Pflanzensammler */
function drone(M2, scale = 1) {
  const d = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 10), M2.white); body.scale.set(1.25, 0.55, 1.25); d.add(body);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 6, 20).rotateX(Math.PI / 2), M2.orange); d.add(band);
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4, x = Math.cos(a) * 0.38, z = Math.sin(a) * 0.38;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.05), M2.dark); arm.position.set(x / 2, 0, z / 2); arm.rotation.y = -a; d.add(arm);
    const rotor = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.012, 4, 18).rotateX(Math.PI / 2), M2.dark); rotor.position.set(x, 0.04, z); d.add(rotor);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.12, 14).rotateX(-Math.PI / 2), MAT.glass(0xdddddd, 0.18)); disc.position.set(x, 0.05, z); d.add(disc);
  }
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), M2.cyan); eye.position.set(0, -0.08, 0.2); d.add(eye);
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.12, 12, 1, true), M2.dark); basket.position.y = -0.16; d.add(basket);
  const out = bake(d); out.scale.setScalar(scale);      // 16 Teile werden fünf
  return out;
}
export function buildSammler(g, tier, P, o = {}) {
  M = M || baseMats();
  const add = adder(g), moving = [], solids = [], big = tier >= 1;
  add(box(3.0, P, 3.0, 0.08, 2), M.stone, 0, -P / 2, 0);
  add(box(2.7, 0.05, 2.7, 0.02), M.concrete, 0, 0.025, 0);
  // Sammelbehälter aus Glas auf Stahlbeinen, oben Landeplatte der Drohne
  const cr = big ? 0.6 : 0.5, ch = big ? 1.5 : 1.25, cy = 0.55;
  for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + 0.78; add(tube([[Math.cos(a) * (cr + 0.15), 0.05, Math.sin(a) * (cr + 0.15)], [Math.cos(a) * cr * 0.9, cy + 0.1, Math.sin(a) * cr * 0.9]], 0.04, 8), M.steel); }
  add(lathe([[0, 0], [cr * 0.5, 0], [cr, 0.18], [cr, 0.24], [0, 0.24]], 26), M.darkBlue, 0, cy - 0.1, 0);
  flat(add(new THREE.CylinderGeometry(cr, cr, ch, 26, 1, true), M.glassHouse, 0, cy + 0.14 + ch / 2, 0));
  for (const y of [cy + 0.14, cy + 0.14 + ch]) add(ring(cr + 0.01, 0.035, 30), M.steel, 0, y, 0);
  for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283; add(box(0.04, ch, 0.04, 0.01), M.steel, Math.cos(a) * cr, cy + 0.14 + ch / 2, Math.sin(a) * cr); }
  const lid = cy + 0.14 + ch;
  add(lathe([[0, 0], [cr + 0.12, 0], [cr + 0.12, 0.08], [cr * 0.6, 0.16], [0, 0.18]], 26), M.white, 0, lid, 0);
  flat(add(ring(cr * 0.45, 0.02, 24), M.cyan, 0, lid + 0.19, 0));
  // Inhalt (bewegt): grüne Pflanzenfasern, Höhe = Füllstand
  const inner = new THREE.Group(); inner.position.set(0, cy + 0.15, 0);
  const content = new THREE.Mesh(new THREE.CylinderGeometry(cr - 0.04, cr - 0.04, ch - 0.06, 22).translate(0, (ch - 0.06) / 2, 0), MAT.plant(0x5d8a2e));
  inner.add(content);
  const topLeaves = new THREE.Mesh(organicRock(1741, cr - 0.04, 0.18).scale(1, 0.35, 1), MAT.plant(0x6f9a36));
  topLeaves.position.y = ch - 0.06; inner.add(topLeaves);
  moving.push({ obj: inner, fill: true });
  // Mast mit drehender Sensorschüssel
  const mx = -1.05, mz = -1.0;
  add(softCylinder(0.06, 2.4, 0.01, 10), M.steel, mx, 1.2, mz);
  add(box(0.3, 0.1, 0.3, 0.02), M.dark, mx, 0.05, mz);
  const dish = new THREE.Group(); dish.position.set(mx, 2.45, mz);
  const dg = new THREE.Mesh(dome(0.32, 0.12, 18), M.white); dg.rotation.x = Math.PI / 2 + 0.4; dg.position.z = 0.05; dish.add(dg);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), M.dark); ant.rotation.x = Math.PI / 2 - 0.4; ant.position.set(0, 0.06, 0.18); dish.add(ant);
  moving.push({ obj: dish, spin: 0.9, axis: 'y', run: true });
  // Schaltschrank und kleine Werkzeugkiste
  cabinet(add, g, 1.05, -1.0, -0.4, moving);
  add(rbox(0.6, 0.35, 0.4, 0.04, 2), M.red, 1.0, 0.2, 1.0);
  add(box(0.3, 0.04, 0.05, 0.01), M.dark, 1.0, 0.39, 1.0);
  // Drohnen auf Kreisbahn (bewegt): eine, zwei, vier
  const orbit = new THREE.Group(); orbit.position.set(0, 0, 0);
  const n = [1, 2, 4][tier] || 1;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, d = drone(M, big ? 1.1 : 1), far = 5.5 - (n > 2 && i % 2 ? 1.5 : 0);
    const holder = new THREE.Group(); holder.position.set(Math.cos(a) * far, 3.2 + (i % 2) * 0.6, Math.sin(a) * far); holder.rotation.y = -a;
    holder.add(d); orbit.add(holder);
    moving.push({ obj: holder, bob: 0.25, phase: i * 2 });
  }
  moving.push({ obj: orbit, spin: 0.35, axis: 'y', run: true });
  beacon(add, g, 0, lid + 0.18, 0, moving);
  solids.push({ x: 0, z: 0, hw: cr + 0.15, hd: cr + 0.15, bottom: -P, top: lid + 0.2 });
  solids.push({ x: 1.05, z: -1.0, hw: 0.35, hd: 0.3, bottom: -P, top: 1.3, rot: -0.4 });
  solids.push({ x: mx, z: mz, hw: 0.15, hd: 0.15, bottom: -P, top: 2.4 });
  return { solids, moving, spots: { dust: [0, lid + 0.3, 0], top: [0, lid + 0.3, 0] } };
}

/* Lagerbestand für die Lager-Gebäude (bewegt): Kisten und Säcke, die je nach Füllstand erscheinen, und eine
   Füllstands-Anzeige mit 8 Leuchtsegmenten neben dem Tor. Wird von js/models/base.js eingebaut. */
export function storageFill(add, g, tier, W, D, H, moving) {
  M = M || baseMats();
  // Ware: Reihen von Kisten (Holz) und Erz-Säcken, vom Boden an gestapelt
  const items = [], spots = [];
  const cols = tier ? [-0.45, 0.0, 0.45] : [-0.55, 0.0, 0.55], z0 = tier ? 0.15 : -0.15;
  for (let layer = 0; layer < (tier ? 3 : 2); layer++) for (let r = 0; r < 2; r++) for (const x of cols) spots.push([x + (r % 2) * 0.05, layer * 0.47, z0 + r * 0.5]);
  const crateGeo = rbox(0.42, 0.42, 0.42, 0.025, 1), sackGeo = new THREE.SphereGeometry(1, 12, 8).scale(0.22, 0.17, 0.2);
  spots.forEach(([x, y, z], i) => {
    const sack = i % 3 === 1;
    const m = new THREE.Mesh(sack ? sackGeo : crateGeo, sack ? M.sack : M.woods[i % 3]);
    m.position.set(x, y + (sack ? 0.15 : 0.23), z); m.rotation.y = (i * 0.37) % 0.3 - 0.15;
    m.castShadow = true; m.receiveShadow = true;
    items.push(m);
  });
  const stock = new THREE.Group(); items.forEach((m) => stock.add(m));
  moving.push({ obj: stock, stock: items });
  // Anzeige: Rahmen fest, Segmente bewegt
  const gx = W / 2 - 0.35, gz = D / 2 + 0.07;
  add(rbox(0.22, 1.05, 0.08, 0.03, 2), M.dark, gx, 1.3, gz);
  const gauge = new THREE.Group(), segs = [];
  for (let i = 0; i < 8; i++) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.09), M.dark);
    s.position.set(gx, 0.87 + i * 0.118, gz + 0.042); gauge.add(s); segs.push(s);
  }
  moving.push({ obj: gauge, gauge: segs });
}
