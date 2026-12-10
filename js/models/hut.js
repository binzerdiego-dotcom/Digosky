/* Die alte Hütte am Startplatz (Prompt 14): Holzhütte mit Steinsockel, Schindeldach, Veranda mit Vordach,
   Steinkamin, alter Generator, Werkbank, Gerümpel und ein verwilderter Garten mit Zaun und Vogelscheuche.
   Eigenes Design, gebaut nur aus Baukasten-Formen (shapes.js) und -Materialien (materials.js).

   Die Hütte hat vier Zustände (stage), jeder sichtbar schöner, auch der kaputte soll charmant wirken:
     0 kaputt: Loch im Dach mit Plane, Fenster zerbrochen und vernagelt, Tür hängt schief, Bretter fehlen,
               Vordach halb weg, Generator verrostet, überall Gerümpel
     1 Dach geflickt: neue, helle Schindeln, Vordach-Bleche wieder dran
     2 Fenster und Tür: neue Fenster mit Vorhängen, Tür gerade, Wand- und Verandabretter ersetzt
     3 Generator läuft: Licht in den Fenstern und über der Tür, Gerümpel aufgeräumt, Blumenkästen, Bank

   Alles liegt in einer Gruppe in Hütten-Koordinaten: Boden der Hütte bei y = 0, Tür nach +Z.
   gy(x, z) liefert die Geländehöhe an einer Stelle relativ zum Hüttenboden (für Sockel, Garten, Gerümpel). */
import * as THREE from 'three';
import { roundedBox as rbox, softCylinder, tube, ring, extrude, lathe, capsule, organicRock } from '../render/shapes.js';
import { MAT } from '../render/materials.js';
import { rng } from '../core/rng.js';
import { buildMainWing } from './house.js';

/* Masse der Hütte (m) und Lage der Teile auf dem Platz – js/world/hut.js baut daraus die festen Körper */
export const HUT = {
  W: 6, D: 4.6, WALL: 2.75, RIDGE: 4.5, PORCH: 1.6,
  steps: { x: -0.65, w: 1.5 },
  chimney: { x: -3.45, z: -0.4, s: 0.72 },
  generator: { x: 4.75, z: -1.1, rot: 0.25 },
  bench: { x: 4.75, z: 3.1, rot: -0.55 },
  garden: { x0: -10.4, x1: -5.4, z0: -3.6, z1: 2.6 },
  // Prompt 15: erstes Beet (das hintere im Garten), Bauplatz der Sammelmaschine, Handelskiste vorn links
  bed: { x: -7.9, z: -1.9, w: 3.4, d: 1.3 },
  collector: { x: 7.7, z: 0.9, rot: -0.35 },
  crate: { x: -3.6, z: 7.4, rot: 0.4 },
  junk: [
    { x: -3.95, z: 3.35, r: 0.45 }, { x: -4.55, z: 2.65, r: 0.45 },   // Fässer
    { x: -3.9, z: -3.0, r: 0.7 },                                     // Kisten
    { x: 3.9, z: -3.3, r: 1.1 },                                      // Bretterstapel
  ],
};
const WARM = 0xffd49a;
/* Bretter und Balken sind klein und zahlreich: eine Rundungs-Stufe reicht (spart viele Dreiecke) */
const roundedBox = (w, h, d, r = 0.04, seg = 1) => rbox(w, h, d, r, Math.min(seg, 1));

function adder(g) {
  return (geo, mat, x = 0, y = 0, z = 0, parent = g) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
}
const glowless = (m) => { m.castShadow = false; return m; };

/* Wellblech: Platte mit Sinus-Wellen quer zur Länge (w quer, l lang), Dicke über beide Seiten */
export function corrugated(w, l, amp = 0.022, wave = 0.13) {
  const nx = Math.round(w / wave * 6), g = new THREE.PlaneGeometry(w, l, nx, 1).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.sin(p.getX(i) / wave * Math.PI * 2) * amp);
  g.computeVertexNormals();
  return g;
}

/* Grasbüschel/Unkraut: n gebogene, spitze Halme aus Dreiecken (für Beete und Ecken) */
export function tuft(r, n, h, seed) {
  const R = rng(seed), pos = [];
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, d = R() * r, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const lean = R() * 0.5 + 0.15, la = R() * Math.PI * 2, hh = h * (0.55 + R() * 0.6), w = 0.025 + R() * 0.03;
    const px = Math.cos(la + Math.PI / 2) * w, pz = Math.sin(la + Math.PI / 2) * w;
    // zwei Stufen: unten breit, oben spitz und zur Seite geneigt
    const mx = x + Math.cos(la) * lean * hh * 0.35, mz = z + Math.sin(la) * lean * hh * 0.35, my = hh * 0.55;
    const tx = x + Math.cos(la) * lean * hh, tz = z + Math.sin(la) * lean * hh, ty = hh;
    pos.push(x - px, 0, z - pz, x + px, 0, z + pz, mx + px * 0.6, my, mz + pz * 0.6);
    pos.push(x - px, 0, z - pz, mx + px * 0.6, my, mz + pz * 0.6, mx - px * 0.6, my, mz - pz * 0.6);
    pos.push(mx - px * 0.6, my, mz - pz * 0.6, mx + px * 0.6, my, mz + pz * 0.6, tx, ty, tz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  // Normalen nach oben kippen: Halme wirken von allen Seiten gleich hell (wie das Gras im Spiel)
  const nm = g.attributes.normal;
  for (let i = 0; i < nm.count; i++) { const y = nm.getY(i); nm.setXYZ(i, nm.getX(i) * 0.4, Math.abs(y) * 0.4 + 0.8, nm.getZ(i) * 0.4); }
  return g;
}

/* Blätter entlang einer Ranke (Efeu): kleine, flache Blätter */
export function ivy(add, pts, seed, n = 40, mat) {
  const R = rng(seed), curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  add(tube(pts, 0.018, 5), MAT.wood(0x5a4a38));
  const leaf = new THREE.SphereGeometry(1, 7, 4);
  for (let i = 0; i < n; i++) {
    const p = curve.getPoint(R()), s = 0.07 + R() * 0.07;
    const m = add(leaf, mat, p.x + (R() - 0.5) * 0.25, p.y + (R() - 0.5) * 0.25, p.z + (R() - 0.5) * 0.25);
    m.scale.set(s, s * 0.25, s * 0.85); m.rotation.set(R() * 1.4 - 0.7, R() * 6.3, R() * 1.4 - 0.7); m.castShadow = false;
  }
}

/* ---------- Wände aus waagrechten Brettern ----------
   Eine Wand läuft entlang u (Länge len, Mitte 0), Bretter von y = 0 bis top(u). holes = Öffnungen
   [{ u0, u1, y0, y1 }]; gaps = fehlende Bretter [{ u0, u1, row }]. place(geo, mat, u, y) setzt ein Brett. */
const BOARD = 0.22;
function boardWall(len, top, holes, gaps, R, mats, put) {
  const rows = Math.ceil(Math.max(...Array.from({ length: 9 }, (_, i) => top(-len / 2 + len * i / 8))) / BOARD);
  for (let row = 0; row < rows; row++) {
    const y0 = row * BOARD, yc = y0 + BOARD / 2;
    // Breite dieser Reihe (Giebel: oben schmaler)
    let a = -len / 2, b = len / 2;
    if (top(0) > top(a) + 0.01) {
      const k = (y0 + BOARD - top(a)) / (top(0) - top(a));
      if (k > 0) { a = -len / 2 * (1 - k); b = -a; }
      if (b - a < 0.15) continue;
    }
    let segs = [[a, b]];
    const cut = (u0, u1) => { segs = segs.flatMap(([s, e]) => (u1 <= s || u0 >= e ? [[s, e]] : [[s, u0], [u1, e]].filter(([x, y]) => y - x > 0.06))); };
    for (const h of holes) if (yc > h.y0 && yc < h.y1) cut(h.u0, h.u1);
    for (const g of gaps) if (g.row === row) cut(g.u0, g.u1);
    for (const [s, e] of segs) {
      const m = mats[Math.floor(R() * mats.length)];
      put(roundedBox(e - s, BOARD - 0.018, 0.07, 0.025, 2), m, (s + e) / 2, yc, (R() - 0.5) * 0.012);
    }
  }
}

/* ---------- Fenster ---------- (Mitte der Öffnung im Ursprung, Blick nach +Z) */
function windowParts(add, w, h, stage, kind, mats) {
  const { frame, frameNew, glass, curtain, board } = mats;
  const fm = stage >= 2 ? frameNew : frame;
  // Rahmen und Fensterbank
  for (const s of [-1, 1]) add(roundedBox(0.1, h + 0.1, 0.16, 0.03), fm, s * (w / 2 + 0.03), 0, 0.02);
  add(roundedBox(w + 0.16, 0.1, 0.16, 0.03), fm, 0, h / 2 + 0.03, 0.02);
  add(roundedBox(w + 0.34, 0.07, 0.26, 0.025), fm, 0, -h / 2 - 0.06, 0.08);
  if (stage >= 2) {
    add(new THREE.BoxGeometry(w, h, 0.012), glass, 0, 0, -0.01).castShadow = false;
    add(roundedBox(0.05, h, 0.06, 0.015), frameNew, 0, 0, 0.01);
    add(roundedBox(w, 0.05, 0.06, 0.015), frameNew, 0, 0.05, 0.01);
    // Vorhänge innen, zur Seite gerafft
    for (const s of [-1, 1]) {
      const c = add(lathe([[0.02, -h / 2], [0.12, -h / 2 + 0.1], [0.05, 0], [0.11, h / 2 - 0.05], [0.0, h / 2]], 10), curtain, s * (w / 2 - 0.12), 0, -0.12);
      c.scale.set(1, 1, 0.5);
    }
  } else if (kind === 'shards') {
    // Scherben in den Ecken, ein schräg genageltes Brett
    for (const [px, py, sx, sy] of [[-1, 1, 1, -1], [1, -1, -1, 1], [1, 1, -1, -1]]) {
      const x = px * w / 2, y = py * h / 2, a = 0.25 + (px + py + 3) * 0.04;
      add(extrude([[x, y], [x + sx * w * a * 1.3, y], [x, y + sy * h * a]], 0.012, 0), glass, 0, 0, -0.01).castShadow = false;
    }
    add(roundedBox(Math.hypot(w, h) + 0.1, 0.16, 0.035, 0.012), board, 0, 0, 0.1).rotation.z = Math.atan2(h, w) * 0.9;
  } else {
    // ganz vernagelt
    [-0.3, 0.02, 0.33].forEach((k, i) => add(roundedBox(w + 0.3, 0.18, 0.035, 0.012), board, (i - 1) * 0.04, k * h, 0.1).rotation.z = (i - 1) * 0.07 + 0.03);
  }
}

/* ---------- Dachfläche ----------
   side = +1 vorn, -1 hinten. In der Gruppe der Fläche liegt die Schräge entlang z = side · v (v von 0 am First
   bis L an der Traufe), lokal +Y zeigt nach aussen. */
function roofSide(g, side, stage, M, R, over) {
  const { W, D, WALL, RIDGE } = HUT;
  const add = adder(g), sg = new THREE.Group();
  const run = D / 2, rise = RIDGE - WALL, ang = Math.atan2(rise, run), L = Math.hypot(run, rise) + over, X = W / 2 + 0.45;
  sg.position.set(0, RIDGE, 0); sg.rotation.x = side * ang; g.add(sg);
  const hole = side > 0 && stage === 0, patch = side > 0 && stage >= 1;
  const inHole = (x, v, grow = 0) => x > 0.55 - grow && x < 2.45 + grow && v > 0.85 - grow && v < 2.35 + grow;
  // Sparren unter der Dachhaut
  for (let x = -X + 0.15; x <= X; x += 0.86) {
    if (hole && x > 0.6 && x < 2.4) {
      add(roundedBox(0.1, 0.14, 0.9, 0.025), M.beam, x, -0.1, side * 0.45, sg);
      const r = add(roundedBox(0.1, 0.14, 1.8, 0.025), M.beam, x, -0.55, side * 1.9, sg);          // abgebrochen, hängt hinein
      r.rotation.x = side * 0.42;
      continue;
    }
    add(roundedBox(0.1, 0.14, L, 0.025), M.beam, x, -0.1, side * L / 2, sg);
  }
  // Dachbretter entlang der Schräge
  for (let x = -X + 0.15; x < X; x += 0.3) {
    if (hole && x > 0.55 && x < 2.45) {
      const a = 0.85 + R() * 0.2, b = 2.35 - R() * 0.25;
      add(roundedBox(0.28, 0.035, a, 0.012, 1), M.deck, x, 0, side * a / 2, sg);
      add(roundedBox(0.28, 0.035, L - b, 0.012, 1), M.deck, x, 0, side * (b + L) / 2, sg);
      continue;
    }
    add(roundedBox(0.28, 0.035, L, 0.012, 1), M.deck, x, 0, side * L / 2, sg);
  }
  // Schindeln: Reihen von der Traufe zum First, versetzt, jede leicht verschieden
  const sh = new THREE.BoxGeometry(1, 1, 1);
  let row = 0;
  for (let v = L - 0.2; v > 0.05; v -= 0.24, row++) {
    let x = -X + (row % 2 ? 0.16 : 0);
    while (x < X) {
      const w = Math.min(X - x, 0.27 + R() * 0.12), cx = x + w / 2;
      x += w + 0.012;
      if (w < 0.08) continue;
      // alle Zufallszahlen vor dem Auslassen ziehen: so bleiben die Schindeln in jedem Zustand gleich
      const ragged = R() * 0.3, old = M.shingle[Math.floor(R() * M.shingle.length)];
      const lift = R() * 0.008, rx = 0.06 + R() * 0.03, ry = (R() - 0.5) * 0.04, rz = (R() - 0.5) * 0.03, mix = R();
      if (hole && inHole(cx, v, -ragged)) continue;
      // geflickt: im Loch fast alles neu, am Rand gemischt, dazu einzelne ersetzte Schindeln auf der ganzen Fläche
      const fresh = patch && (inHole(cx, v, 0.45 - ragged * 1.4) ? mix > 0.12 : mix > 0.95);
      const s = add(sh, fresh ? M.shingleNew : old, cx, 0.035 + lift, side * (v + 0.02), sg);
      s.scale.set(w - 0.01, 0.026, 0.42);
      s.rotation.set(-side * rx, ry, rz);
    }
  }
  // Moospolster auf alten Schindeln (an der Traufe und am First)
  // jedes Polster aus mehreren kleinen Buckeln, damit es weich und unregelmässig wirkt
  const moss = new THREE.SphereGeometry(1, 8, 5), MR = rng(520 + side);
  for (let i = 0; i < 12; i++) {
    const x = -X + 0.3 + MR() * (2 * X - 0.6), v = MR() < 0.65 ? L - 0.25 - MR() * 0.6 : 0.12 + MR() * 0.35, n = 3 + Math.floor(MR() * 4);
    const skip = (patch || hole) && inHole(x, v, 0.3) || (stage >= 3 && i % 2);
    for (let k = 0; k < n; k++) {
      const dx = (MR() - 0.5) * 0.35, dv = (MR() - 0.5) * 0.22, r = 0.05 + MR() * 0.07, m = M.mossy[k % M.mossy.length];
      if (skip) continue;
      const b = add(moss, m, x + dx, 0.045 + r * 0.15, side * (v + dv), sg);
      b.scale.set(r * 1.3, r * 0.35, r); b.castShadow = false;
    }
  }
  // Windbretter an den Giebeln
  for (const s of [-1, 1]) add(roundedBox(0.06, 0.24, L, 0.02), M.trim, s * (X + 0.02), -0.06, side * L / 2, sg);
  // Plane über dem Loch, mit Steinen beschwert und angebunden
  if (hole) {
    const tarp = new THREE.PlaneGeometry(1.3, 1.2, 14, 14).rotateX(-Math.PI / 2), tp = tarp.attributes.position;
    for (let i = 0; i < tp.count; i++) {
      const u = tp.getX(i) / 1.3 + 0.5, w = tp.getZ(i) / 1.2 + 0.5;
      // hängt in der Mitte ins Loch, Falten quer, ausgefranste Ecke unten rechts
      let y = -Math.sin(u * Math.PI) * Math.sin(w * Math.PI) * 0.38 + Math.sin(u * 19 + w * 4) * 0.012 + Math.sin(w * 13) * 0.01;
      if (u > 0.8 && w > 0.75) y -= (u - 0.8) * (w - 0.75) * 4;
      tp.setY(i, y);
      tp.setX(i, tp.getX(i) + Math.sin(w * 7) * 0.03);
    }
    tarp.computeVertexNormals();
    const t = add(tarp, M.tarp, 1.95, 0.08, side * 1.5, sg);
    t.rotation.y = 0.12;
    for (const [x, v] of [[1.42, 1.0], [2.5, 1.12], [2.45, 2.05]]) add(organicRock(11 + x * 7, 0.1, 0.3), M.stone, x, 0.1, side * v, sg);
    add(tube([[1.35, 0.06, side * 2.05], [1.2, 0.03, side * 2.35], [0.9, 0.02, side * 2.8]], 0.012, 5), M.rope);
  }
  return { L, ang };
}

/* ---------- Hütte ---------- */
function buildHouse(g, stage, M, R, gy, plinthDepth) {
  const add = adder(g);
  const { W, D, WALL, RIDGE, PORCH } = HUT;
  // Steinsockel (bis unter den tiefsten Bodenpunkt) und Schwelle
  add(roundedBox(W + 0.16, plinthDepth, D + 0.16, 0.08), M.stone, 0, -plinthDepth / 2 - 0.02, 0);
  for (const s of [-1, 1]) {
    add(roundedBox(W + 0.1, 0.16, 0.18, 0.03), M.beam, 0, 0.0, s * (D / 2 + 0.01));
    add(roundedBox(0.18, 0.16, D + 0.1, 0.03), M.beam, s * (W / 2 + 0.01), 0.0, 0);
  }
  // dunkler Innenraum (sichtbar durch fehlende Bretter, Fenster und die offene Tür)
  add(new THREE.BoxGeometry(W - 0.2, WALL - 0.05, D - 0.2), M.inside, 0, WALL / 2, 0);

  const wood = stage >= 2 ? M.walls.concat([M.wallNew]) : M.walls;
  const doorU = [-1.15, -0.15], winF = [0.95, 2.15], winS = [-0.95, 0.05];
  // fehlende und lose Bretter bis zur Reparatur der Fenster und Tür
  const gaps = stage < 2 ? { front: [{ u0: 2.25, u1: 2.95, row: 2 }, { u0: 2.4, u1: 2.95, row: 3 }], side: [{ u0: 0.9, u1: 2.0, row: 1 }] } : { front: [], side: [] };
  const flat = () => WALL;
  const gable = (u) => WALL + (RIDGE - WALL) * (1 - Math.abs(u) / (D / 2));
  // vorn (z = +D/2) und hinten
  const wallAt = (z, holes, gp) => boardWall(W - 0.1, flat, holes, gp, rng(600 + z * 10), wood, (geo, m, u, y, dz) => add(geo, m, u, y, z + Math.sign(z) * dz));
  wallAt(D / 2, [{ u0: doorU[0], u1: doorU[1], y0: 0, y1: 2.02 }, { u0: winF[0], u1: winF[1], y0: 0.92, y1: 1.98 }], gaps.front);
  wallAt(-D / 2, [], []);
  // Giebelseiten (Bretter laufen entlang Z)
  for (const sx of [-1, 1]) {
    const holes = sx > 0 ? [{ u0: winS[0], u1: winS[1], y0: 1.0, y1: 1.92 }] : [];
    boardWall(D - 0.1, gable, holes, sx > 0 ? gaps.side : [], rng(610 + sx), wood, (geo, m, u, y, dz) => {
      const b = add(geo, m, sx * (W / 2 + dz), y, -u); b.rotation.y = Math.PI / 2;
    });
  }
  // Eckpfosten
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(roundedBox(0.2, WALL + 0.05, 0.2, 0.04), M.beam, sx * (W / 2 + 0.02), WALL / 2, sz * (D / 2 + 0.02));
  // Pfette unter der Traufe
  for (const sz of [-1, 1]) add(roundedBox(W + 0.6, 0.16, 0.16, 0.03), M.beam, 0, WALL - 0.12, sz * (D / 2 + 0.06));
  add(roundedBox(W + 0.9, 0.2, 0.16, 0.04), M.beam, 0, RIDGE - 0.12, 0);
  // Dach
  roofSide(g, 1, stage, M, rng(501), 0.08);      // vorn schliesst das Vordach der Veranda an
  roofSide(g, -1, stage, M, rng(502), 0.5);
  add(capsule(0.09, W + 0.9, 10).rotateZ(Math.PI / 2), stage >= 1 ? M.trimNew : M.trim, 0, RIDGE + 0.06, 0);

  // Tür: Rahmen und Blatt aus senkrechten Brettern mit Z-Strebe
  const zf = D / 2 + 0.04, dw = doorU[1] - doorU[0], dx = (doorU[0] + doorU[1]) / 2;
  for (const s of [-1, 1]) add(roundedBox(0.12, 2.12, 0.16, 0.03), stage >= 2 ? M.frameNew : M.beam, dx + s * (dw / 2 + 0.05), 1.04, zf);
  add(roundedBox(dw + 0.34, 0.14, 0.18, 0.03), stage >= 2 ? M.frameNew : M.beam, dx, 2.08, zf);
  const leaf = new THREE.Group(); leaf.position.set(doorU[0] + 0.02, 0.04, zf - 0.02); g.add(leaf);
  const dm = stage >= 2 ? M.door : M.walls[0];
  for (let i = 0; i < 5; i++) add(roundedBox(dw / 5 - 0.01, 1.94, 0.05, 0.015), dm, (i + 0.5) * dw / 5, 0.97, 0, leaf);
  for (const y of [0.35, 1.6]) add(roundedBox(dw - 0.08, 0.13, 0.04, 0.015), dm, dw / 2, y, 0.04, leaf);
  add(roundedBox(dw * 1.15, 0.12, 0.04, 0.015), dm, dw / 2, 0.97, 0.045, leaf).rotation.z = -0.95;
  add(tube([[dw - 0.16, 1.0, 0.07], [dw - 0.12, 1.0, 0.12], [dw - 0.12, 0.86, 0.12], [dw - 0.16, 0.86, 0.07]], 0.014, 6), M.iron, 0, 0, 0, leaf);
  for (const y of [0.35, 1.6]) add(roundedBox(0.32, 0.045, 0.02, 0.01), M.iron, 0.16, y, 0.07, leaf);
  if (stage < 2) { leaf.rotation.y = -0.6; leaf.rotation.z = -0.05; leaf.position.y = -0.02; }   // hängt schief und offen

  // Fenster vorn und an der rechten Seite
  const wf = new THREE.Group(); wf.position.set((winF[0] + winF[1]) / 2, 1.45, D / 2 + 0.02); g.add(wf);
  windowParts(adder(wf), winF[1] - winF[0], 1.06, stage, 'shards', M);
  const ws = new THREE.Group(); ws.position.set(W / 2 + 0.02, 1.46, -(winS[0] + winS[1]) / 2); ws.rotation.y = Math.PI / 2; g.add(ws);
  windowParts(adder(ws), winS[1] - winS[0], 0.92, stage, 'boards', M);
  // Licht hinter den Fenstern (läuft erst mit dem Generator)
  if (stage >= 3) {
    glowless(add(new THREE.PlaneGeometry(1.15, 1.0), M.lit, (winF[0] + winF[1]) / 2, 1.45, D / 2 - 0.1));
    glowless(add(new THREE.PlaneGeometry(0.95, 0.88), M.lit, W / 2 - 0.1, 1.46, -(winS[0] + winS[1]) / 2)).rotation.y = Math.PI / 2;
  }

  // Veranda: Bodenbretter auf Balken, Steinpfeiler, Stufen, Vordach auf zwei Pfosten
  const z0 = D / 2, z1 = D / 2 + PORCH;
  for (let i = 0; i < 8; i++) {
    const z = z0 + 0.1 + i * 0.2;
    if (stage < 2 && i === 5) {
      add(roundedBox(1.7, 0.05, 0.18, 0.015, 2), M.walls[1], -2.05, -0.03, z);
      add(roundedBox(1.9, 0.05, 0.18, 0.015, 2), M.walls[0], 2.0, -0.03, z);
      add(roundedBox(1.2, 0.05, 0.18, 0.015, 2), M.walls[2], 0.25, -0.2, z + 0.05).rotation.set(0.1, 0.08, -0.22);   // eingebrochen
      continue;
    }
    add(roundedBox(W - 0.04, 0.05, 0.18, 0.015, 2), stage >= 2 && (i === 5 || i === 2) ? M.wallNew : M.walls[i % 3], 0, -0.03, z);
  }
  for (const x of [-2.9, -1, 1, 2.9]) add(roundedBox(0.12, 0.16, PORCH, 0.03), M.beam, x, -0.14, (z0 + z1) / 2);
  add(roundedBox(W, 0.18, 0.12, 0.03), M.beam, 0, -0.12, z1 - 0.04);
  for (const x of [-2.85, 0.9, 2.85]) {
    const gh = -gy(x, z1 - 0.15) + 0.25;
    add(roundedBox(0.34, Math.max(0.3, gh), 0.34, 0.06), M.stone, x, -0.2 - Math.max(0.3, gh) / 2 + 0.05, z1 - 0.15);
  }
  // Vordach: schliesst an die Traufe an, flacher geneigt, Wellblech auf Sparren, zwei Pfosten
  const ra = z0 + 0.06, rb = z1 + 0.35, ya = WALL - 0.07, yb = WALL - 0.5;
  const roofAt = (z) => ya + (yb - ya) * (z - ra) / (rb - ra);
  const zp = z1 - 0.12, PH = roofAt(zp) - 0.2;
  for (const s of [-1, 1]) {
    const p = add(roundedBox(0.14, PH, 0.14, 0.03), M.beam, s * (W / 2 - 0.15), PH / 2, zp);
    if (stage < 2 && s > 0) { p.rotation.z = 0.09; p.position.x -= 0.1; }
    add(roundedBox(0.34, 0.04, 0.34, 0.02), M.iron, s * (W / 2 - 0.15), 0.0, zp);
    // Geländer an der Seite
    add(roundedBox(0.08, 0.08, PORCH - 0.2, 0.02), stage >= 2 ? M.wallNew : M.walls[1], s * (W / 2 - 0.12), 0.9, (z0 + z1) / 2 - 0.05);
    for (const z of [z0 + 0.45, z0 + 0.95]) add(roundedBox(0.06, 0.9, 0.06, 0.02), M.walls[2], s * (W / 2 - 0.12), 0.45, z);
  }
  add(roundedBox(W - 0.1, 0.14, 0.14, 0.03), M.beam, 0, PH + 0.07, zp);
  const lean = Math.atan2(ya - yb, rb - ra), len = Math.hypot(ya - yb, rb - ra), zc = (ra + rb) / 2;
  for (let i = 0; i < 3; i++) {
    const x = -W / 2 + 0.05 + (i + 0.5) * (W - 0.1) / 3;
    if (stage === 0 && i === 2) continue;                       // fehlt
    const sheet = add(corrugated((W - 0.1) / 3 + 0.08, len), stage >= 1 ? M.sheetNew : M.sheet, x, roofAt(zc) + 0.05, zc);
    sheet.rotation.x = lean;
    if (stage === 0 && i === 1) { sheet.rotation.z = 0.06; sheet.position.y -= 0.05; }
  }
  for (const x of [-2.2, 0, 2.2]) add(roundedBox(0.08, 0.1, len, 0.02), M.beam, x, roofAt(zc) - 0.03, zc).rotation.x = lean;
  // Stufen vor der Tür (aus Stein), so viele wie der Höhenunterschied braucht
  const sx = HUT.steps.x, ground = gy(sx, z1 + 0.6), rise = -ground, n = Math.max(0, Math.ceil(rise / 0.2) - 1);
  for (let i = 1; i <= n; i++) {
    const top = -rise * i / (n + 1), z = z1 + 0.05 + i * 0.32 - 0.16, hgt = top - ground + 0.25;
    add(roundedBox(HUT.steps.w, hgt, 0.36, 0.05), M.step, sx, top - hgt / 2, z);
  }

  // Lampe über der Tür: dunkel bis der Generator läuft
  const lx = dx + dw / 2 + 0.32;
  add(roundedBox(0.22, 0.08, 0.22, 0.03), M.iron, lx, 2.12, zf + 0.14);
  add(lathe([[0.0, 0], [0.09, 0.0], [0.1, 0.18], [0.07, 0.22], [0, 0.22]], 14), stage >= 3 ? M.bulbOn : M.bulbOff, lx, 1.86, zf + 0.14).castShadow = false;
  add(tube([[lx, 2.12, zf - 0.02], [lx, 2.12, zf + 0.14]], 0.02, 6), M.iron);

  // Kamin aus Feldsteinen an der linken Giebelseite
  const C = HUT.chimney, base = gy(C.x, C.z) - 0.3, topY = RIDGE + 0.75;
  for (let y = base, row = 0; y < topY; y += 0.3, row++) {
    if (stage < 1 && y > topY - 0.35 && row % 2) continue;      // oberste Steine heruntergefallen
    for (let k = 0; k < 2; k++) {
      const along = row % 2 ? [C.x, C.z + (k - 0.5) * 0.36] : [C.x + (k - 0.5) * 0.36, C.z];
      const blk = add(roundedBox(row % 2 ? C.s : 0.36, 0.29, row % 2 ? 0.36 : C.s, 0.06), M.chimney, along[0], y + 0.15, along[1]);
      blk.rotation.y = (R() - 0.5) * 0.05; blk.scale.y = 0.95 + R() * 0.08;
    }
  }
  add(roundedBox(C.s + 0.14, 0.1, C.s + 0.14, 0.03), M.stoneDark, C.x, topY + 0.03, C.z);
  add(softCylinder(0.13, 0.35, 0.02, 14), M.iron, C.x + 0.1, topY + 0.24, C.z);

  // Efeu an der linken vorderen Ecke und am Kamin
  ivy(add, [[-3.05, 0.05, D / 2 + 0.12], [-3.0, 0.9, D / 2 + 0.14], [-2.7, 1.6, D / 2 + 0.12], [-2.9, 2.4, D / 2 + 0.14]], 77, stage >= 3 ? 26 : 46, M.leaf);
  ivy(add, [[C.x + 0.38, base + 0.3, C.z + 0.3], [C.x + 0.4, 1.2, C.z + 0.2], [C.x + 0.39, 2.4, C.z - 0.1]], 78, 34, M.leaf);
  ivy(add, [[2.4, 0.05, -D / 2 - 0.1], [1.9, 1.0, -D / 2 - 0.12], [2.3, 1.9, -D / 2 - 0.11]], 79, 30, M.leaf);

  // Aufgeräumt: Blumenkasten unter dem Fenster, Bank auf der Veranda, Fussmatte
  if (stage >= 3) {
    const bx = (winF[0] + winF[1]) / 2;
    add(roundedBox(1.25, 0.2, 0.24, 0.03), M.wallNew, bx, 0.75, D / 2 + 0.2);
    flowers(add, bx, 0.86, D / 2 + 0.2, 1.1, 0.14, 31, M);
    add(roundedBox(1.5, 0.06, 0.42, 0.02), M.door, -2.15, 0.46, z0 + 0.32);
    for (const s of [-1, 1]) add(roundedBox(0.08, 0.44, 0.38, 0.02), M.beam, -2.15 + s * 0.65, 0.22, z0 + 0.32);
    add(roundedBox(1.5, 0.3, 0.05, 0.02), M.door, -2.15, 0.75, z0 + 0.12);
    add(roundedBox(0.9, 0.02, 0.55, 0.01), M.mat, dx, 0.005, z0 + 0.45).castShadow = false;
  }
}

/* Blumen in einem Kasten oder Topf: Blätter und Blüten in warmen Farben */
function flowers(add, x, y, z, w, d, seed, M) {
  const R = rng(seed), petal = new THREE.SphereGeometry(1, 8, 6);
  add(tuft(Math.max(w, d) * 0.45, 26, 0.22, seed), M.weed[1], x, y, z).scale.set(w > d ? 1 : d / w, 1, w > d ? d / w : 1);
  for (let i = 0; i < 14; i++) {
    const c = M.bloom[Math.floor(R() * M.bloom.length)], px = x + (R() - 0.5) * w, pz = z + (R() - 0.5) * d, py = y + 0.12 + R() * 0.12;
    const b = add(petal, c, px, py, pz); b.scale.set(0.045, 0.03, 0.045); b.castShadow = false;
  }
}

/* ---------- Generator ---------- (vorn +Z, Boden y = 0) */
function buildGenerator(g, stage, M) {
  const add = adder(g), on = stage >= 3;
  const body = on ? MAT.paint(0x4f6b5a, { wear: 0.9, rough: 0.5 }) : M.rust, accent = on ? MAT.paint(0xff7a2f, { rough: 0.45 }) : M.rustDark;
  for (const s of [-1, 1]) add(roundedBox(1.7, 0.1, 0.12, 0.03), M.iron, 0, 0.05, s * 0.38);
  for (const x of [-0.7, 0.7]) add(roundedBox(0.1, 0.1, 0.86, 0.03), M.iron, x, 0.12, 0);
  add(roundedBox(1.2, 0.62, 0.7, 0.08), body, -0.1, 0.5, 0);
  for (let i = 0; i < 6; i++) add(roundedBox(0.04, 0.5, 0.74, 0.015), M.iron, -0.5 + i * 0.09, 0.5, 0);
  add(softCylinder(0.28, 0.5, 0.06, 22).rotateZ(Math.PI / 2), body, 0.55, 0.47, 0);
  add(ring(0.27, 0.03, 26).rotateZ(Math.PI / 2), M.iron, 0.81, 0.47, 0);
  add(roundedBox(0.5, 0.06, 0.74, 0.02), accent, -0.1, 0.83, 0);
  // Tank oben, Auspuff, Bedienfeld
  add(capsule(0.2, 0.9, 18).rotateZ(Math.PI / 2), body, -0.15, 1.02, 0);
  add(softCylinder(0.07, 0.08, 0.02, 12), M.iron, -0.4, 1.23, 0);
  add(tube([[0.25, 0.7, -0.3], [0.35, 0.95, -0.35], [0.35, 1.35, -0.35]], 0.045, 8), on ? M.iron : M.rustDark);
  add(softCylinder(0.06, 0.12, 0.02, 10), M.iron, 0.35, 1.4, -0.35);
  add(roundedBox(0.44, 0.34, 0.06, 0.03), M.iron, -0.25, 0.55, 0.37);
  for (const x of [-0.36, -0.16]) {
    add(ring(0.055, 0.012, 16).rotateX(Math.PI / 2), M.iron, x, 0.6, 0.41);
    glowless(add(new THREE.CircleGeometry(0.05, 14), on ? M.gauge : M.inside, x, 0.6, 0.405));
  }
  glowless(add(new THREE.SphereGeometry(0.03, 10, 8), on ? MAT.glow(0x5dff9a, 3) : MAT.dark(0x3a2a22), -0.05, 0.6, 0.41));
  // Kabeltrommel an der Seite
  add(softCylinder(0.22, 0.12, 0.02, 18).rotateX(Math.PI / 2), M.iron, -0.95, 0.4, 0.1);
  add(softCylinder(0.16, 0.14, 0.02, 18).rotateX(Math.PI / 2), MAT.rubber(), -0.95, 0.4, 0.1);
  if (!on) {
    // abgefallene Abdeckung liegt daneben
    const c = add(roundedBox(0.7, 0.04, 0.5, 0.02), M.rust, 0.2, 0.04, 0.75); c.rotation.set(0.1, 0.5, 0.06);
  }
}

/* ---------- Werkbank ---------- (vorn +Z) */
function buildWorkbench(g, M) {
  const add = adder(g), top = 0.92;
  for (let i = 0; i < 3; i++) add(roundedBox(2.0, 0.07, 0.26, 0.02), M.walls[i], 0, top - 0.035, -0.27 + i * 0.27);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(roundedBox(0.1, top - 0.07, 0.1, 0.02), M.beam, sx * 0.9, (top - 0.07) / 2, sz * 0.33);
  add(roundedBox(1.9, 0.04, 0.7, 0.015), M.walls[1], 0, 0.22, 0);
  for (const sx of [-1, 1]) add(roundedBox(0.08, 0.08, 0.66, 0.02), M.beam, sx * 0.9, 0.22, 0);
  // Rückwand mit Werkzeug
  for (const sx of [-1, 1]) add(roundedBox(0.08, 1.0, 0.08, 0.02), M.beam, sx * 0.95, top + 0.48, -0.38);
  add(roundedBox(1.9, 0.75, 0.04, 0.015), M.walls[2], 0, top + 0.5, -0.4);
  add(roundedBox(2.05, 0.06, 0.2, 0.02), M.beam, 0, top + 1.0, -0.33);
  for (const [x, l] of [[-0.6, 0.32], [-0.35, 0.28], [0.3, 0.36]]) {
    add(capsule(0.02, l, 6), M.walls[0], x, top + 0.5, -0.36);
    add(roundedBox(0.12, 0.05, 0.05, 0.015), M.iron, x, top + 0.5 + l / 2, -0.35);
  }
  add(ring(0.12, 0.015, 18).rotateX(Math.PI / 2), M.iron, 0.65, top + 0.5, -0.36);
  // Schraubstock, Hammer, Säge, Kiste unten
  add(roundedBox(0.2, 0.14, 0.18, 0.03), M.rustDark, 0.82, top + 0.07, 0.2);
  add(roundedBox(0.04, 0.04, 0.3, 0.01), M.iron, 0.82, top + 0.08, 0.38);
  add(capsule(0.018, 0.34, 6).rotateZ(Math.PI / 2), M.walls[0], -0.25, top + 0.03, 0.15).rotation.y = 0.4;
  add(roundedBox(0.05, 0.05, 0.13, 0.015), M.iron, -0.4, top + 0.035, 0.08).rotation.y = 0.4;
  add(extrude([[-0.3, 0], [0.2, 0], [0.24, 0.1], [-0.3, 0.06]], 0.006, 0), M.iron, 0.2, top + 0.004, -0.05).rotation.x = -Math.PI / 2;
  add(roundedBox(0.5, 0.3, 0.4, 0.03), M.walls[1], -0.45, 0.39, 0.05);
  add(roundedBox(0.4, 0.22, 0.35, 0.03), MAT.paint(0x5a6470, { wear: 1.4 }), 0.4, 0.35, 0.1);
}

/* ---------- Gerümpel ---------- */
function barrel(add, x, y, z, M, tipped = false) {
  const b = add(lathe([[0, 0], [0.28, 0], [0.3, 0.1], [0.32, 0.42], [0.3, 0.75], [0.28, 0.85], [0, 0.85]], 22), M.rust, x, y, z);
  for (const h of [0.12, 0.42, 0.73]) {
    const r = new THREE.Mesh(ring(h === 0.42 ? 0.325 : 0.305, 0.018, 28), M.rustDark); r.position.y = h; b.add(r);
  }
  if (tipped) { b.rotation.set(Math.PI / 2, 0, 0.6); b.position.y += 0.3; }
  return b;
}
function crate(add, x, y, z, rot, M, broken) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot;
  const a = adder(g), s = 0.75;
  for (let i = 0; i < 4; i++) {
    if (broken && i === 2) continue;
    for (const sz of [-1, 1]) a(roundedBox(s, 0.15, 0.03, 0.01), M.walls[(i + 1) % 3], 0, 0.1 + i * 0.18, sz * s / 2);
    for (const sx of [-1, 1]) a(roundedBox(0.03, 0.15, s, 0.01), M.walls[i % 3], sx * s / 2, 0.1 + i * 0.18, 0);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) a(roundedBox(0.06, 0.72, 0.06, 0.015), M.beam, sx * (s / 2 - 0.03), 0.36, sz * (s / 2 - 0.03));
  if (broken) { const l = a(roundedBox(s, 0.03, s, 0.01), M.walls[2], 0.1, 0.76, 0.05); l.rotation.set(0.25, 0.3, 0.1); }
  add.parentGroup.add(g);
  return g;
}
function planks(add, x, y, z, rot, M, neat, R) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot;
  const a = adder(g);
  if (neat) {
    for (const s of [-1, 1]) a(roundedBox(0.12, 0.1, 0.9, 0.02), M.beam, s * 0.9, 0.05, 0);
    for (let l = 0; l < 4; l++) for (let i = 0; i < 4; i++) a(roundedBox(2.2, 0.05, 0.18, 0.015), M.walls[(l + i) % 3], (R() - 0.5) * 0.08, 0.13 + l * 0.055, -0.3 + i * 0.2);
  } else {
    for (let i = 0; i < 9; i++) {
      const p = a(roundedBox(1.6 + R() * 0.8, 0.05, 0.18, 0.015), M.walls[i % 3], (R() - 0.5) * 0.9, 0.04 + (i % 4) * 0.05, (R() - 0.5) * 1.1);
      p.rotation.set((R() - 0.5) * 0.12, (R() - 0.5) * 1.6, (R() - 0.5) * 0.1);
    }
  }
  add.parentGroup.add(g);
  return g;
}

/* ---------- Garten ---------- Zaun aus Latten (bis zur Reparatur fehlen welche), Beete mit Unkraut, Vogelscheuche */
function buildGarden(g, stage, M, R, gy, bedClean) {
  const add = adder(g), G = HUT.garden;
  const picket = extrude([[-0.045, 0], [0.045, 0], [0.045, 0.82], [0, 0.9], [-0.045, 0.82]], 0.022, 0.006);
  const side = (ax, az, bx, bz, gate) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 0.16), rot = Math.atan2(bz - az, bx - ax);
    for (let i = 0; i <= n; i++) {
      const k = i / n, x = ax + (bx - ax) * k, z = az + (bz - az) * k;
      if (gate && k > 0.42 && k < 0.58) continue;
      const missing = stage < 3 && R() < 0.12, lean = stage < 3 && R() < 0.15;
      if (missing) continue;
      const p = add(picket, M.picket, x, gy(x, z) - 0.06, z);
      p.rotation.y = -rot; if (lean) p.rotation.z = (R() - 0.5) * 0.5;
    }
    // Querlatten und Pfosten
    for (const h of [0.25, 0.65]) {
      const segs = gate ? [[0, 0.42], [0.58, 1]] : [[0, 1]];
      for (const [k0, k1] of segs) {
        const x0 = ax + (bx - ax) * k0, z0 = az + (bz - az) * k0, x1 = ax + (bx - ax) * k1, z1 = az + (bz - az) * k1;
        if (stage < 3 && h > 0.5 && R() < 0.3) continue;
        add(tube([[x0, gy(x0, z0) + h, z0], [x1, gy(x1, z1) + h, z1]], 0.025, 6), M.beam);
      }
    }
    for (const k of [0, 0.42, 0.58, 1]) {
      if (!gate && (k === 0.42 || k === 0.58)) continue;
      const x = ax + (bx - ax) * k, z = az + (bz - az) * k;
      add(roundedBox(0.1, 1.05, 0.1, 0.02), M.beam, x, gy(x, z) + 0.45, z);
    }
  };
  side(G.x0, G.z0, G.x1, G.z0, false);
  side(G.x1, G.z0, G.x1, G.z1, true);
  side(G.x1, G.z1, G.x0, G.z1, false);
  side(G.x0, G.z1, G.x0, G.z0, false);
  // Beete mit Holzrand: verwildert (hohes Unkraut, ein paar Blüten)
  const leaf = new THREE.SphereGeometry(1, 9, 5);
  for (const [cx, cz] of [[-7.9, -1.9], [-7.9, 0.9]]) {
    const y = gy(cx, cz), bw = 3.4, bd = 1.3, clean = bedClean && cx === HUT.bed.x && cz === HUT.bed.z;
    for (const s of [-1, 1]) {
      add(roundedBox(bw, 0.22, 0.06, 0.02), clean ? M.wallNew : M.walls[1], cx, y + 0.05, cz + s * bd / 2);
      add(roundedBox(0.06, 0.22, bd, 0.02), clean ? M.wallNew : M.walls[2], cx + s * bw / 2, y + 0.05, cz);
    }
    add(roundedBox(bw - 0.08, 0.06, bd - 0.08, 0.02), clean ? M.soilFresh : M.soil, cx, y + 0.1, cz);
    if (clean) {
      // umgegraben: drei Erdwälle der Länge nach, die Pflanzen setzt js/models/yard.js darauf
      for (const k of [-1, 0, 1]) add(capsule(0.13, bw - 0.3, 10).rotateZ(Math.PI / 2), M.soilFresh, cx, y + 0.12, cz + k * 0.38).scale.set(1, 0.45, 1);
      // die Zufallszahlen trotzdem ziehen, damit alles andere gleich bleibt
      for (let i = 0; i < 7 * 4 + 8 * 5 + 10 * 3; i++) R();     // Unkraut, Blätter, Blüten
      continue;
    }
    for (let i = 0; i < 7; i++) {
      const t = add(tuft(0.35, 22, 0.55 + R() * 0.35, 300 + i + cx * 10 + cz), M.weed[i % M.weed.length], cx + (R() - 0.5) * (bw - 0.6), y + 0.1, cz + (R() - 0.5) * (bd - 0.4));
      t.rotation.y = R() * 6.3; t.castShadow = false;
    }
    // breite Blätter von verwildertem Gemüse
    for (let i = 0; i < 8; i++) {
      const b = add(leaf, M.leafBig, cx + (R() - 0.5) * (bw - 0.5), y + 0.2, cz + (R() - 0.5) * (bd - 0.4));
      b.scale.set(0.22, 0.04, 0.12); b.rotation.set(R() - 0.5, R() * 6.3, R() * 0.8 - 0.4); b.castShadow = false;
    }
    for (let i = 0; i < 10; i++) {
      const b = add(leaf, M.bloom[i % M.bloom.length], cx + (R() - 0.5) * (bw - 0.4), y + 0.45 + R() * 0.3, cz + (R() - 0.5) * (bd - 0.3));
      b.scale.setScalar(0.04); b.castShadow = false;
    }
  }
  // Vogelscheuche: Pfahl, Querholz, Hemd, alter Helm
  const sx = -9.5, sz = -0.4, y = gy(sx, sz);
  add(roundedBox(0.08, 2.0, 0.08, 0.02), M.beam, sx, y + 0.9, sz);
  add(roundedBox(1.3, 0.07, 0.07, 0.02), M.beam, sx, y + 1.45, sz);
  const shirt = add(roundedBox(0.62, 0.62, 0.22, 0.09), M.shirt, sx, y + 1.25, sz); shirt.rotation.z = 0.05;
  for (const s of [-1, 1]) add(capsule(0.08, 0.5, 8).rotateZ(Math.PI / 2), M.shirt, sx + s * 0.42, y + 1.45, sz);
  add(new THREE.SphereGeometry(0.17, 16, 12), M.sack, sx, y + 1.78, sz);
  add(lathe([[0.22, 0], [0.2, 0.05], [0.17, 0.12], [0.1, 0.2], [0, 0.22]], 18), M.rust, sx, y + 1.85, sz).rotation.z = 0.18;
  // Giesskanne am Beet
  const wx = -6.0, wz = -0.2, wy = gy(wx, wz);
  add(lathe([[0, 0], [0.14, 0], [0.15, 0.25], [0.12, 0.3], [0, 0.3]], 16), M.rust, wx, wy, wz).rotation.z = 1.35;
  add(tube([[wx, wy + 0.18, wz + 0.1], [wx - 0.05, wy + 0.25, wz + 0.4]], 0.02, 6), M.rust);
}

/* ---------- Materialien (einmal je Zustand; MAT speichert zwischen) ---------- */
function materials() {
  return {
    walls: [MAT.wood(0xa69a8e), MAT.wood(0x8f8579), MAT.wood(0xb3a796)],   // verwittert, grau-braun
    wallNew: MAT.wood(0xf2e0c8), frame: MAT.wood(0x8a7c6e), frameNew: MAT.wood(0xe9d2b4),
    door: MAT.wood(0xd9b48c), beam: MAT.wood(0x7d6a58), deck: MAT.wood(0x6e6258),
    shingle: [MAT.wood(0x6b6058), MAT.wood(0x5d544e), MAT.wood(0x786a5c)], shingleNew: MAT.wood(0xb39a7c),
    trim: MAT.wood(0x5e5046), trimNew: MAT.wood(0xb08a64), picket: MAT.wood(0xb8ad9e),
    stone: MAT.stone(0xc9c0b2, 0.5), stoneDark: MAT.stone(0x8f887e, 0.3), chimney: MAT.stone(0xe2d6c4, 0.3),
    inside: MAT.dark(0x1d1916), iron: MAT.metal(0x6f7174),
    rust: MAT.paint(0x8a5636, { wear: 1.8, rough: 0.85 }), rustDark: MAT.paint(0x5e3a26, { wear: 1.4, rough: 0.9 }),
    sheet: MAT.paint(0x8c6a52, { wear: 1.6, rough: 0.8 }), sheetNew: MAT.paint(0x7d8a92, { wear: 0.8, rough: 0.55 }),
    glass: MAT.glass(0xcfe6f2, 0.3), curtain: MAT.fabric(0xd8c39a), board: MAT.wood(0xb9a68e),
    tarp: MAT.fabric(0x35587a), rope: MAT.fabric(0xb8a27c), mossy: [MAT.plant(0x4a5a26), MAT.plant(0x5c6a2e), MAT.plant(0x3e4e22)],
    step: MAT.stone(0xbdb5a8, 0),
    leaf: MAT.plant(0x3d6a26), leafBig: MAT.plant(0x5b8a32), soil: MAT.stone(0x5a4030, 0), soilFresh: MAT.stone(0x4a3324, 0),
    weed: [MAT.plant(0x5d8a2e), MAT.plant(0x7a9a3a), MAT.plant(0x4e7a2c)],
    bloom: [MAT.plant(0xf2c230), MAT.plant(0xf4f0e4), MAT.plant(0xe8743a), MAT.plant(0xc84a6a)],
    shirt: MAT.fabric(0x6c7fa0), sack: MAT.fabric(0xc9b18a), mat: MAT.fabric(0x8a4a3a),
    lit: MAT.glow(WARM, 1.5), bulbOn: MAT.glow(0xffe2b0, 4), bulbOff: MAT.glass(0xd8d0c0, 0.6), gauge: MAT.glow(0xbfe6ff, 1.2),
  };
}

/* Den ganzen Platz bauen. gy(x, z) = Geländehöhe relativ zum Hüttenboden. plinthDepth = Sockel unter dem Boden.
   opts: { bedClean, tier } – tier = Ausbau des Hauptgebäudes (Prompt 16: 0 Hütte, 1 Haus, 2 Basis-Zentrale).
   Gibt eine (noch nicht gebackene) Gruppe zurück; bewegte Teile des Ausbaus stehen in group.userData.moving. */
export function buildHomestead(stage, gy, plinthDepth, opts = {}) {
  const g = new THREE.Group(), M = materials(), R = rng(1414);
  const add = adder(g); add.parentGroup = g;
  buildHouse(g, stage, M, R, gy, plinthDepth);

  const gen = new THREE.Group(), GN = HUT.generator;
  gen.position.set(GN.x, gy(GN.x, GN.z) - 0.02, GN.z); gen.rotation.y = GN.rot; g.add(gen);
  buildGenerator(gen, stage, M);
  // Kabel vom Generator am Boden entlang zur Hüttenwand
  const cab = [[GN.x - 0.9, 0, GN.z + 0.1], [GN.x - 1.3, 0, GN.z + 0.25], [HUT.W / 2 + 0.25, 0, GN.z + 0.5], [HUT.W / 2 + 0.06, 0, GN.z + 0.55]];
  add(tube([...cab.map(([x, , z]) => [x, gy(x, z) + 0.03, z]), [HUT.W / 2 + 0.06, 0.4, GN.z + 0.55], [HUT.W / 2 + 0.06, 0.9, GN.z + 0.55]], 0.025, 6), MAT.rubber());
  add(roundedBox(0.16, 0.22, 0.1, 0.03), M.iron, HUT.W / 2 + 0.08, 0.95, GN.z + 0.55);

  const wb = new THREE.Group(), B = HUT.bench;
  wb.position.set(B.x, gy(B.x, B.z) - 0.02, B.z); wb.rotation.y = B.rot; g.add(wb);
  buildWorkbench(wb, M);

  // Gerümpel: bis der Generator läuft liegt alles herum, danach ordentlich gestapelt
  const J = HUT.junk, tidy = stage >= 3;
  barrel(add, J[0].x, gy(J[0].x, J[0].z), J[0].z, M);
  if (tidy) flowers(add, J[0].x, gy(J[0].x, J[0].z) + 0.78, J[0].z, 0.5, 0.5, 41, M);
  barrel(add, J[1].x, gy(J[1].x, J[1].z), J[1].z, M, !tidy);
  crate(add, J[2].x, gy(J[2].x, J[2].z), J[2].z, 0.3, M, !tidy);
  if (tidy) crate(add, J[2].x + 0.05, gy(J[2].x, J[2].z) + 0.74, J[2].z, 0.5, M, false);
  else crate(add, J[2].x - 0.9, gy(J[2].x - 0.9, J[2].z + 0.4), J[2].z + 0.4, 1.1, M, true);
  planks(add, J[3].x, gy(J[3].x, J[3].z), J[3].z, 0.15, M, tidy, R);
  if (!tidy) {
    // Wellblech an der Rückwand, alter Reifen im Gras, Unkraut an der Hütte
    const s = add(corrugated(1.0, 1.9), M.sheet, -1.3, gy(-1.3, -HUT.D / 2 - 0.55) + 0.85, -HUT.D / 2 - 0.45);
    s.rotation.set(-1.25, 0.05, 0.08);
    const t = add(ring(0.3, 0.11, 24), MAT.rubber(), -4.9, gy(-4.9, 4.4) + 0.1, 4.4); t.rotation.set(0.15, 0, 0.1);
  } else {
    const t = add(ring(0.3, 0.11, 24), MAT.rubber(), -4.9, gy(-4.9, 4.4) + 0.1, 4.4);
    flowers(add, -4.9, gy(-4.9, 4.4) + 0.12, 4.4, 0.4, 0.4, 43, M); void t;
  }
  // hohes Gras und Unkraut am Sockel (beim Aufräumen weniger)
  for (let i = 0; i < (tidy ? 6 : 16); i++) {
    const a = R() * Math.PI * 2, along = R();
    const x = Math.cos(a) > 0 ? (along - 0.5) * HUT.W : (R() < 0.5 ? -1 : 1) * (HUT.W / 2 + 0.25);
    const z = Math.cos(a) > 0 ? (R() < 0.5 ? -1 : 1) * (HUT.D / 2 + 0.25) : (along - 0.5) * HUT.D;
    if (z > 0 && Math.abs(x) < 3.2) continue;           // nicht vor der Veranda
    const t = add(tuft(0.3, 16, 0.45 + R() * 0.3, 500 + i), M.weed[i % 3], x, gy(x, z) - 0.02, z); t.castShadow = false;
  }
  buildGarden(g, stage, M, R, gy, !!opts.bedClean);
  g.userData.moving = stage >= 3 ? buildMainWing(g, opts.tier || 0, gy, M) : [];
  return g;
}

/* Reparaturschritte: was es kostet und was dabei passiert (Texte für den Hinweis) */
export const HUT_STEPS = [
  { name: 'Dach flicken', cost: { holz: 8, fasern: 4 }, done: 'Das Dach ist dicht' },
  { name: 'Fenster und Tür reparieren', cost: { holz: 6, stein: 4 }, done: 'Fenster und Tür sind repariert' },
  { name: 'Generator reparieren', cost: { stein: 5, fasern: 4, holz: 2 }, done: 'Der Generator läuft · es gibt Licht' },
];
