/* Felder, Gewächshäuser und Erntemaschinen als Modelle (Prompt 17c): Feld → Bewässertes Feld → Lichtfeld,
   Gewächshaus → Glas-Gewächshaus → Klimakuppel, Erntemaschine → Ernte-Station → Ernte-Leitwerk samt Gleiter.
   Eigenes Design, gleiche Koordinaten und bewegte Teile wie js/models/base.js und js/models/machines.js.

   Die Pflanzen gehören nicht zum Modell: plots = { list: [[x, y, z], …] in Reihen, hover = Höhe des Gleiters über dem
   Boden, door = Platz des Gleiters vor einem Gewächshaus (sonst fehlt er) }. Gezeichnet werden sie in js/world/farm.js. */
import * as THREE from 'three';
import { roundedBox as rbox, softCylinder, tube, ring, lathe, dome, extrude, organicRock, fuse } from '../render/shapes.js';
import { MAT } from '../render/materials.js';
import { rng } from '../core/rng.js';
import { baseMats, adder, flat, grp, box, foundation, flowers, barrel } from './base.js';
import { cabinet, beacon, flood } from './machines.js';

let M = null;
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

/* Ackerboden: Fläche w × d mit Dämmen in Reihen (rows = z-Lage), Krumen und dunklen Furchen; Oberkante der Dämme bei y */
function soil(w, d, rows, y, rise, seed) {
  const nx = Math.round(w / 0.16), nz = Math.round(d / 0.09), g = new THREE.PlaneGeometry(w, d, nx, nz).rotateX(-Math.PI / 2), P = g.attributes.position, R = rng(seed);
  const col = new Float32Array(P.count * 3), dark = lin(0x4a3222), light = lin(0x94694a);
  const wave = Array.from({ length: 5 }, () => [1 + R() * 5, 1 + R() * 5, R() * 6.28]);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i);
    let near = 9; for (const r of rows) near = Math.min(near, Math.abs(z - r));
    const ridge = Math.max(0, Math.cos(Math.min(1, near / 0.42) * Math.PI / 2)) ** 0.8;
    let n = 0; for (const [a, b, c] of wave) n += Math.sin(x * a * 2 + z * b * 2 + c); n = n / 10 + (R() - 0.5) * 0.7;
    const h = ridge + n * 0.22;
    P.setY(i, y + (h - 1) * rise);
    const k = Math.max(0, Math.min(1, 0.15 + ridge * 0.6 + n * 0.45));
    for (let j = 0; j < 3; j++) col[i * 3 + j] = dark[j] + (light[j] - dark[j]) * k;
  }
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
let soilMat = null;
const earth = () => soilMat || (soilMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
/* Pflanzplätze: Reihen entlang x, abwechselnd vor und zurück (so mäht der Gleiter) */
function rowsOf(rows, x0, x1, n, y) {
  const list = [];
  rows.forEach((z, r) => { for (let i = 0; i < n; i++) { const k = r % 2 ? n - 1 - i : i; list.push([x0 + (x1 - x0) * k / (n - 1), y, z]); } });
  return list;
}

/* ======================================================================== Feld */
const ROWS = [-1.68, -0.56, 0.56, 1.68];
export function buildFeld(g, tier, P) {
  M = M || baseMats();
  const add = adder(g), moving = [], solids = [], R = rng(1761), W = 6.4, D = 5.2;
  let hover = 2.1, top = 0.2;
  if (tier === 0) {
    // Feldstein-Sockel, darauf Balkenrahmen mit Eckpfosten und Eisenwinkeln
    foundation(add, W, D, P, M.stoneDark);
    for (let i = 0; i < 34; i++) {
      const e = i % 4, k = R() - 0.5, s = 0.13 + R() * 0.09;
      const x = e < 2 ? k * (W - 0.4) : (e === 2 ? 1 : -1) * (W / 2 - 0.05), z = e < 2 ? (e ? 1 : -1) * (D / 2 - 0.05) : k * (D - 0.4);
      add(organicRock(1770 + i, s, 0.3), i % 3 ? M.stone : M.stoneDark, x, -0.02, z).scale.y = 0.7;
    }
    for (const s of [-1, 1]) {
      add(box(W - 0.24, 0.17, 0.17, 0.03), M.wood, 0, 0.085, s * (D / 2 - 0.2)); add(box(W - 0.3, 0.13, 0.15, 0.03), M.woodLight, 0, 0.235, s * (D / 2 - 0.2));
      add(box(0.17, 0.17, D - 0.5, 0.03), M.wood, s * (W / 2 - 0.2), 0.085, 0); add(box(0.15, 0.13, D - 0.56, 0.03), M.woodLight, s * (W / 2 - 0.2), 0.235, 0);
      for (const t of [-1, 1]) {
        add(box(0.24, 0.46, 0.24, 0.04), M.woodDark, s * (W / 2 - 0.2), 0.21, t * (D / 2 - 0.2));
        add(box(0.26, 0.035, 0.26, 0.008), M.iron, s * (W / 2 - 0.2), 0.36, t * (D / 2 - 0.2));
      }
    }
    add(soil(W - 0.5, D - 0.5, ROWS, 0.23, 0.09, 1762), earth());
    // Schaufel, Giesskanne und Pfosten mit gespannter Schnur
    const sh = grp(g, 2.62, 0.2, -1.1); sh.rotation.set(0.16, 0.5, -0.12);
    add(softCylinder(0.02, 1.05, 0.006, 8), M.woodLight, 0, 0.62, 0, sh); add(box(0.17, 0.26, 0.025, 0.01), M.iron, 0, 0.04, 0, sh); add(box(0.17, 0.035, 0.035, 0.012), M.woodDark, 0, 1.15, 0, sh);
    const can = grp(g, -2.62, 0.2, 1.12, 0.6);
    add(softCylinder(0.13, 0.24, 0.02, 16), M.sheet, 0, 0.12, 0, can); add(tube([[0.1, 0.06, 0], [0.24, 0.16, 0], [0.32, 0.3, 0]], 0.018, 7), M.sheet, 0, 0, 0, can); add(softCylinder(0.045, 0.03, 0.008, 10), M.iron, 0.33, 0.31, 0, can);
    add(tube([[-0.12, 0.08, 0], [-0.22, 0.18, 0], [-0.1, 0.3, 0], [0.06, 0.26, 0]], 0.011, 6), M.iron, 0, 0, 0, can);
    for (const z of ROWS) for (const s of [-1, 1]) add(softCylinder(0.018, 0.34, 0.005, 6), M.woodDark, s * 2.86, 0.33, z);
    for (const z of ROWS) add(tube([[-2.86, 0.47, z], [0, 0.44, z], [2.86, 0.47, z]], 0.004, 4), M.fabric, 0, 0, 0);
  } else if (tier === 1) {
    // Betonrand mit Stahlkante, Leitungen mit Regnern, Tank und Pumpe
    foundation(add, W, D, P, M.concrete);
    for (const s of [-1, 1]) {
      add(box(W, 0.3, 0.2, 0.04, 2), M.stoneLight, 0, 0.13, s * (D / 2 - 0.1)); add(box(0.2, 0.3, D - 0.3, 0.04, 2), M.stoneLight, s * (W / 2 - 0.1), 0.13, 0);
      add(box(W - 0.02, 0.025, 0.11, 0.01), M.steel, 0, 0.285, s * (D / 2 - 0.1)); add(box(0.11, 0.025, D - 0.2, 0.01), M.steel, s * (W / 2 - 0.1), 0.285, 0);
    }
    add(soil(W - 0.36, D - 0.36, ROWS, 0.25, 0.1, 1763), earth());
    const heads = [];
    for (const z of [-1.12, 0, 1.12]) {
      add(tube([[-2.98, 0.32, z], [2.86, 0.32, z]], 0.024, 7), M.blue);
      for (const x of [-1.9, 0, 1.9]) {
        add(box(0.05, 0.2, 0.05, 0.01), M.dark, x + 0.3, 0.22, z);
        add(softCylinder(0.016, 0.62, 0.004, 7), M.steel, x, 0.62, z); add(softCylinder(0.035, 0.04, 0.008, 10), M.dark, x, 0.93, z);
        heads.push([x, 0.97, z]);
      }
    }
    // drehende Regner-Köpfe mit feinem Wasserfächer (Instanzen: zwei Zeichenaufrufe für alle neun)
    const rain = new THREE.Group(), im = new THREE.InstancedMesh(fuse(sprinkler()), MAT.vertex(), heads.length), fan = new THREE.InstancedMesh(sprayGeo(), sprayMat(), heads.length), m4 = new THREE.Matrix4();
    fan.renderOrder = 2; rain.add(im, fan);
    const turn = heads.map((h, i) => i * 1.7), place = () => { heads.forEach(([x, y, z], i) => { m4.makeRotationY(turn[i]).setPosition(x, y, z); im.setMatrixAt(i, m4); fan.setMatrixAt(i, m4); }); im.instanceMatrix.needsUpdate = fan.instanceMatrix.needsUpdate = true; };
    place(); im.computeBoundingSphere(); fan.computeBoundingSphere();
    moving.push({ obj: rain, fx: true, tick(t, k, dt) { fan.visible = k > 0.4; if (k < 0.02) return; for (let i = 0; i < turn.length; i++) turn[i] += dt * k * (1.7 + (i % 3) * 0.35); place(); } });
    add(tube([[-2.98, 0.32, -1.12], [-2.98, 0.32, 1.12]], 0.03, 8), M.blue);
    const tx = -2.86, tz = -2.26;
    add(softCylinder(0.27, 0.86, 0.05, 20), M.white, tx, 0.72, tz); add(ring(0.275, 0.02, 24), M.orange, tx, 0.95, tz); add(ring(0.275, 0.014, 24), M.steel, tx, 0.45, tz);
    add(tube([[tx, 0.36, tz + 0.2], [tx - 0.02, 0.33, tz + 0.5], [-2.98, 0.32, -1.12]], 0.026, 8), M.steel);
    cabinet(add, g, 2.82, -2.24, 0, moving);
    solids.push({ x: tx, z: tz, hw: 0.26, hd: 0.26, bottom: -P, top: 1.15 }, { x: 2.82, z: -2.24, hw: 0.3, hd: 0.2, bottom: -P, top: 1.3 });
  } else {
    // Lichtfeld: weisse Rinnen auf dunklem Deck, Wege aus Gitter, Lichtbögen darüber
    foundation(add, W, D, P, M.white);
    add(box(W - 0.24, 0.06, D - 0.24, 0.02), M.dark, 0, 0.03, 0);
    for (const s of [-1, 1]) flat(add(box(W - 0.5, 0.012, 0.03, 0.004), M.cyan, 0, 0.066, s * (D / 2 - 0.2)));
    top = 0.42;
    for (const z of ROWS) {
      for (const s of [-1, 1]) add(box(5.9, 0.38, 0.06, 0.02), M.white, 0, 0.25, z + s * 0.3);
      for (const s of [-1, 1]) add(rbox(0.07, 0.38, 0.62, 0.03, 2), M.white, s * 2.93, 0.25, z);
      add(box(5.86, 0.3, 0.56, 0.02), M.cladDark, 0, 0.2, z);
      add(soil(5.8, 0.54, [z - z], 0.415, 0.05, 1764 + z * 10).translate(0, 0, z), earth());
      for (const s of [-1, 1]) add(tube([[-2.9, 0.47, z + s * 0.24], [2.9, 0.47, z + s * 0.24]], 0.012, 5), M.steel);
      add(tube([[-3.02, 0.12, z], [-3.02, 0.36, z], [-2.9, 0.47, z]], 0.02, 6), M.cyan);
    }
    const strips = new THREE.Group();
    for (const x of [-2.25, -0.75, 0.75, 2.25]) {
      const pts = []; for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; pts.push([x, 0.1 + 1.95 * Math.sin(a) ** 0.62, -Math.cos(a) * (D / 2 - 0.2)]); }
      add(tube(pts, 0.045, 9), M.white);
      for (const s of [-1, 1]) add(softCylinder(0.1, 0.09, 0.02, 14), M.steel, x, 0.08, s * (D / 2 - 0.2));
      const c = new THREE.CatmullRomCurve3(pts.slice(2, 9).map((q) => new THREE.Vector3(q[0], q[1] - 0.05, q[2] * 0.985)));
      strips.add(new THREE.Mesh(new THREE.TubeGeometry(c, 14, 0.034, 6), M.grow));
    }
    moving.push({ obj: strips, runLit: true });
    add(tube([[-2.25, 2.03, 0], [2.25, 2.03, 0]], 0.035, 8), M.white);
    cabinet(add, g, 2.9, -2.28, 0, moving);
    solids.push({ x: 2.9, z: -2.28, hw: 0.3, hd: 0.2, bottom: -P, top: 1.3 });
    hover = 2.75;
  }
  solids.push({ x: 0, z: 0, hw: W / 2 - 0.15, hd: D / 2 - 0.15, bottom: -P, top: tier === 2 ? 0.06 : 0.18 });
  if (tier === 2) for (const z of ROWS) solids.push({ x: 0, z, hw: 2.96, hd: 0.32, bottom: -P, top: 0.42 });
  return { solids, moving, plots: { list: rowsOf(ROWS, -2.6, 2.6, 8, top), hover, rows: 4 }, spots: { dust: [0, 0.4, 0] } };
}
/* Regner: zwei Arme mit Düsen */
function sprinkler() {
  const g = new THREE.Group();
  const a = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  a(new THREE.CylinderGeometry(0.03, 0.035, 0.05, 10), M.orange, 0, 0, 0);
  for (const s of [-1, 1]) { a(new THREE.BoxGeometry(0.13, 0.018, 0.018), M.steel, s * 0.07, 0.01, 0); a(new THREE.CylinderGeometry(0.013, 0.016, 0.05, 7).rotateX(s * 0.9), M.dark, s * 0.14, 0.022, s * 0.012); }
  return g;
}
/* Wasserfächer: zwei Bögen feiner Tropfen, nach aussen dünner */
let sprayG = null, sprayM = null;
function sprayGeo() {
  if (sprayG) return sprayG.clone();
  const pos = [], col = [], R = rng(1765);
  for (const s of [-1, 1]) for (let i = 0; i < 46; i++) {
    const t = 0.08 + 0.92 * R() ** 0.7, a = (R() - 0.5) * 0.34, r = t * 0.98, y = 0.03 + r * 0.5 - r * r * 0.98, w = 0.007 + R() * 0.007, l = 0.03 + R() * 0.045;
    const x = Math.cos(a) * r * s + 0.14 * s, z = Math.sin(a) * r * s, dx = Math.cos(a) * s, dz = Math.sin(a) * s, sl = 0.5 - 1.96 * r, k = (1 - t * 0.75) * 0.9;
    const p = [[x - dz * w, y, z + dx * w], [x + dz * w, y, z - dx * w], [x + dx * l, y + sl * l, z + dz * l]];
    for (const q of p) { pos.push(...q); col.push(k, k, k); }
  }
  sprayG = new THREE.BufferGeometry();
  sprayG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sprayG.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return sprayG.clone();
}
const sprayMat = () => sprayM || (sprayM = new THREE.MeshBasicMaterial({ color: 0xcfe8f6, vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));

/* ======================================================================== Gewächshaus */
export function buildGewaechshaus(g, tier, P) {
  M = M || baseMats();
  return tier >= 2 ? buildKuppel(g, P) : buildGlashaus(g, tier, P);
}
function buildGlashaus(g, tier, P) {
  const add = adder(g), W = 4.8, D = 3.0, H = 2.0, RID = 2.85, KNEE = 0.5, solids = [], moving = [];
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
  // Hochbeete (die Pflanzen zeichnet js/world/farm.js) und Blumen vor der Tür
  for (const z of [-0.75, 0.45]) {
    add(box(W - 0.6, 0.45, 0.8, 0.04), M.wood, 0, 0.225, z);
    add(box(W - 0.72, 0.05, 0.68, 0.02), M.soil, 0, 0.44, z);
  }
  if (tier >= 1) {
    // Wachstumslampen (leuchten im Betrieb), Bewässerungsrohr, Dachfenster offen
    const lights = new THREE.Group();
    for (const x of [-1.5, 0, 1.5]) { add(box(1.0, 0.05, 0.12, 0.02), M.dark, x, H + 0.15, 0); const l = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.02, 0.08), M.grow); l.position.set(x, H + 0.12, 0); lights.add(l); }
    moving.push({ obj: lights, runLit: true });
    add(tube([[-W / 2 + 0.3, 0.6, -0.75], [W / 2 - 0.3, 0.6, -0.75]], 0.025, 8), M.steel);
    add(tube([[-W / 2 + 0.3, 0.6, 0.45], [W / 2 - 0.3, 0.6, 0.45]], 0.025, 8), M.steel);
    const vent = grp(g, 0, RID - 0.02, -0.05); vent.rotation.x = -0.5;
    add(box(1.1, 0.04, 0.7, 0.01), frame, 0, 0, -0.35, vent);
    add(softCylinder(0.35, 0.5, 0.04, 18), M.blue, W / 2 + 0.05, 0.25, -D / 2 - 0.15);       // Wassertank
  }
  flowers(add, g, -1.2, 0.0, D / 2 + 0.3, 1.0, 0.3, 1703);
  solids.push({ x: 0, z: 0, hw: W / 2 + 0.05, hd: D / 2 + 0.05, bottom: -P, top: RID });
  // Statuslampe über der Tür
  add(softCylinder(0.06, 0.05, 0.01, 12), M.dark, 0, H + 0.06, D / 2 + 0.05);
  const lampObj = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), M.okGlow); lampObj.position.set(0, H + 0.12, D / 2 + 0.05);
  moving.push({ obj: lampObj, lamp: true });
  return { solids, moving, plots: { list: rowsOf([-0.75, 0.45], -W / 2 + 0.62, W / 2 - 0.62, 6, 0.46), hover: 1.3, door: [0, 1.3, D / 2 + 1.15] }, spots: { dust: [0, 1.2, D / 2 + 0.4] } };
}

/* Klimakuppel: gewölbtes Glas auf weissen Rippen, Pflanzrinnen, Sonnenlampen, Klimagerät */
function buildKuppel(g, P) {
  const add = adder(g), moving = [], solids = [], W = 4.7, D = 3.0, H = 2.75;
  foundation(add, 5.2, 3.4, P, M.white);
  add(box(4.9, 0.05, 3.15, 0.02), M.dark, 0, 0.025, 0);
  const arc = (z01) => { const a = Math.PI * z01; return [0.34 + (H - 0.34) * Math.sin(a) ** 0.72, -Math.cos(a) * D / 2]; };
  // Sockel mit Lichtband
  for (const s of [-1, 1]) { add(box(W + 0.1, 0.34, 0.16, 0.05, 2), M.white, 0, 0.17, s * D / 2); add(box(0.16, 0.34, D + 0.1, 0.05, 2), M.white, s * W / 2, 0.17, 0); }
  flat(add(box(W - 0.2, 0.035, 0.012, 0.004), M.cyan, 0, 0.2, -D / 2 - 0.082));
  for (const s of [-1, 1]) flat(add(box(1.7, 0.035, 0.012, 0.004), M.cyan, s * 1.45, 0.2, D / 2 + 0.082));
  // Rippen und Längsholme
  for (let i = 0; i <= 6; i++) {
    const x = -W / 2 + W * i / 6, pts = []; for (let k = 0; k <= 14; k++) { const [y, z] = arc(k / 14); pts.push([x, y, z]); }
    if (i === 3) { add(tube(pts.slice(0, 11), 0.04, 8), M.white); continue; }                          // über der Tür endet die Rippe
    add(tube(pts, i % 6 ? 0.038 : 0.06, 8), M.white);
  }
  for (const k of [0.2, 0.36, 0.5, 0.64]) { const [y, z] = arc(k); add(tube([[-W / 2, y, z], [W / 2, y, z]], 0.022, 6), M.steel); }
  // Glas: Gewölbe (vorn mit Lücke für die Tür) und Stirnseiten
  const vault = (x0, x1, k0, k1) => {
    const n = 16, pos = [], idx = [];
    for (let k = 0; k <= n; k++) { const [y, z] = arc(k0 + (k1 - k0) * k / n); pos.push(x0, y, z, x1, y, z); }
    for (let k = 0; k < n; k++) idx.push(k * 2, k * 2 + 2, k * 2 + 1, k * 2 + 1, k * 2 + 2, k * 2 + 3);
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setIndex(idx); q.computeVertexNormals(); return q;
  };
  flat(add(vault(-W / 2, -0.55, 0, 1), M.glassHouse)); flat(add(vault(0.55, W / 2, 0, 1), M.glassHouse)); flat(add(vault(-0.55, 0.55, 0, 0.72), M.glassHouse));
  const cap = [[-D / 2, 0.3]]; for (let k = 0; k <= 16; k++) { const [y, z] = arc(k / 16); cap.push([z, y]); } cap.push([D / 2, 0.3]);
  for (const s of [-1, 1]) {
    flat(add(extrude(cap, 0.012, 0), M.glassHouse, s * W / 2, 0, 0)).rotation.y = Math.PI / 2;
    add(box(0.05, H - 0.35, 0.05, 0.012), M.white, s * W / 2, 0.34 + (H - 0.4) / 2, 0); add(box(0.05, 0.05, D - 0.3, 0.012), M.white, s * W / 2, 1.35, 0);
  }
  // Schleuse vorn: runder Rahmen mit Lichtkante, offene Schiebetür
  for (const s of [-1, 1]) add(rbox(0.13, 2.02, 0.5, 0.05, 2), M.white, s * 0.58, 1.01, 1.38);
  add(rbox(1.29, 0.16, 0.52, 0.06, 2), M.white, 0, 2.06, 1.38);
  flat(add(tube([[-0.5, 0.08, 1.635], [-0.5, 1.96, 1.635], [0.5, 1.96, 1.635], [0.5, 0.08, 1.635]], 0.014, 5), M.cyan));
  add(box(0.1, 1.9, 0.05, 0.02), M.steel, -0.46, 0.98, 1.3);
  // Rinnen in zwei Reihen auf Füssen, Sonnenlampen, Nebelrohr
  for (const z of [-0.8, 0.42]) {
    add(rbox(W - 0.5, 0.26, 0.72, 0.06, 2), M.white, 0, 0.36, z); add(box(W - 0.62, 0.02, 0.6, 0.006), M.soil, 0, 0.49, z);
    for (const x of [-1.7, 0, 1.7]) add(box(0.1, 0.26, 0.5, 0.02), M.steel, x, 0.14, z);
    add(tube([[-W / 2 + 0.3, 0.55, z - 0.3], [W / 2 - 0.3, 0.55, z - 0.3]], 0.014, 6), M.cyan);
  }
  const lights = new THREE.Group();
  for (const z of [-0.75, 0.4]) {
    for (const x of [-1.55, 0, 1.55]) {
      add(rbox(1.15, 0.05, 0.2, 0.02, 2), M.white, x, 2.0, z); for (const s of [-1, 1]) add(softCylinder(0.008, 0.45, 0.002, 5), M.dark, x + s * 0.45, 2.24, z);
      const l = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.012, 0.13), M.grow); l.position.set(x, 1.97, z); lights.add(l);
    }
  }
  moving.push({ obj: lights, runLit: true });
  // Klimagerät an der Stirnseite mit zwei Lüftern
  const ac = grp(g, W / 2 + 0.12, 0, 0);
  add(rbox(0.2, 0.62, 1.6, 0.05, 2), M.white, 0, 0.75, 0, ac); add(box(0.03, 0.05, 1.5, 0.01), M.orange, 0.1, 1.0, 0, ac);
  for (const z of [-0.4, 0.4]) {
    add(ring(0.24, 0.022, 26).rotateZ(Math.PI / 2), M.steel, W / 2 + 0.225, 0.72, z); flat(add(new THREE.CircleGeometry(0.23, 22).rotateY(Math.PI / 2), M.inside, W / 2 + 0.223, 0.72, z));
    const f = new THREE.Group(); f.position.set(W / 2 + 0.235, 0.72, z);
    for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.2, 0.07), M.steel); b.position.y = 0.11; b.rotation.y = 0.4; const h = new THREE.Group(); h.rotation.x = i * Math.PI * 0.4; h.add(b); f.add(h); }
    moving.push({ obj: f, spin: 7, axis: 'x', run: true });
  }
  // schmales Statuslicht über der Tür
  const lampObj = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.3, 4, 10).rotateZ(Math.PI / 2), M.okGlow); lampObj.position.set(0, 2.06, 1.655);
  moving.push({ obj: lampObj, lamp: true });
  for (const s of [-1, 1]) { add(rbox(1.1, 0.24, 0.26, 0.05, 2), M.white, s * 1.5, 0.12, D / 2 + 0.05 + 0.02); flowers(add, g, s * 1.5, 0.22, D / 2 + 0.07, 0.95, 0.14, 1703 + s); }
  solids.push({ x: 0, z: 0, hw: W / 2 + 0.06, hd: D / 2 + 0.06, bottom: -P, top: H });
  return { solids, moving, plots: { list: rowsOf([-0.8, 0.42], -W / 2 + 0.55, W / 2 - 0.55, 6, 0.49), hover: 1.35, door: [0, 1.35, D / 2 + 1.15] }, spots: { dust: [0, 1.2, D / 2 + 0.4] } };
}

/* ======================================================================== Erntemaschine */
export const PAD = [0, 0.3, 0.5];                        // Landeplatz des Gleiters (Mitte, Höhe der Kufen)
export function buildErnter(g, tier, P) {
  M = M || baseMats();
  const add = adder(g), moving = [], solids = [], big = tier >= 1, [px, py, pz] = PAD;
  add(box(3.6, P, 3.6, 0.08, 2), M.concrete, 0, -P / 2, 0);
  add(box(3.3, 0.05, 3.3, 0.02), M.iron, 0, 0.025, 0);
  // runde Landeplatte mit Leuchtring und Pfeil-Markierung
  add(lathe([[0, 0], [1.28, 0], [1.28, 0.12], [1.2, 0.2], [0.9, 0.22], [0, 0.22]], 48), M.dark, px, 0.05, pz);
  add(ring(1.24, 0.035, 48), big ? M.white : M.orange, px, 0.22, pz);
  flat(add(new THREE.RingGeometry(0.86, 0.92, 44).rotateX(-Math.PI / 2), M.white, px, 0.277, pz));
  const glowRing = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.018, 6, 48).rotateX(Math.PI / 2), M.cyan); glowRing.position.set(px, 0.275, pz);
  moving.push({ obj: glowRing, runLit: true });
  for (let i = 0; i < 3; i++) flat(add(extrude([[-0.13, 0], [0, 0.13], [0.13, 0], [0.13, 0.06], [0, 0.19], [-0.13, 0.06]], 0.006, 0).rotateX(-Math.PI / 2), M.orange, px, 0.276, pz + 0.72 - i * 0.17));
  // Behälter hinten: Trichter auf Füssen, Glasfenster mit Füllstand, Greifarm zum Entladen
  const hz = -1.12, hw = big ? 1.9 : 1.6, hh = big ? 1.5 : 1.2, y0 = 0.42;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(box(0.09, y0 + 0.1, 0.09, 0.02), M.dark, sx * (hw / 2 - 0.12), y0 / 2, hz + sz * 0.3);
  add(rbox(hw, hh, 0.86, 0.1, 3), big ? M.white : M.cream, 0, y0 + hh / 2, hz);
  add(box(hw + 0.05, 0.09, 0.91, 0.03), big ? M.steel : M.orange, 0, y0 + hh - 0.1, hz); add(box(hw + 0.05, 0.06, 0.91, 0.02), M.dark, 0, y0 + 0.12, hz);
  const ww = hw - 0.7, wh = hh - 0.5;
  add(rbox(ww + 0.12, wh + 0.12, 0.05, 0.04, 2), M.dark, 0, y0 + hh / 2, hz + 0.43);
  flat(add(new THREE.PlaneGeometry(ww, wh), M.inside, 0, y0 + hh / 2, hz + 0.457));
  const crop = new THREE.Group(); crop.position.set(0, y0 + hh / 2 - wh / 2, hz + 0.463);
  crop.add(new THREE.Mesh(new THREE.PlaneGeometry(ww - 0.02, wh - 0.02).translate(0, wh / 2, 0), pileMat()));
  moving.push({ obj: crop, fill: true });
  flat(add(new THREE.PlaneGeometry(ww, wh), M.glass, 0, y0 + hh / 2, hz + 0.468));
  add(lathe([[0.3, 0], [0.62, 0.3], [0.62, 0.36], [0.56, 0.36], [0.26, 0.04]], 4).rotateY(Math.PI / 4), M.steel, 0, y0 + hh, hz).scale.set(hw * 0.72, 1, 0.8);
  // Greifrohr vom Trichter zum Gleiter
  add(tube([[hw / 2 - 0.3, y0 + hh + 0.1, hz], [hw / 2 - 0.2, y0 + hh + 0.5, hz + 0.25], [hw / 2 - 0.3, y0 + hh + 0.45, hz + 0.75], [hw / 2 - 0.42, y0 + hh * 0.72, hz + 0.95]], 0.075, 10), M.orange);
  add(softCylinder(0.12, 0.16, 0.03, 14), M.dark, hw / 2 - 0.42, y0 + hh * 0.66, hz + 0.95);
  // Mast mit Leitlicht und drehender Antenne
  const mx = -1.45, mz = -1.45, mh = big ? 3.3 : 2.7;
  add(softCylinder(0.055, mh, 0.01, 10), M.steel, mx, mh / 2, mz); add(box(0.26, 0.1, 0.26, 0.02), M.dark, mx, 0.05, mz);
  for (let i = 0; i < 3; i++) add(ring(0.075, 0.018, 16), M.orange, mx, 0.7 + i * 0.7, mz);
  const dish = new THREE.Group(); dish.position.set(mx, mh + 0.05, mz);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.07), M.white); dish.add(bar); const eye = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.045, 0.012), M.cyan); eye.position.z = 0.04; dish.add(eye);
  moving.push({ obj: dish, spin: 1.6, axis: 'y', run: true });
  cabinet(add, g, 1.42, -1.42, 0, moving);
  beacon(add, g, -hw / 2 + 0.2, y0 + hh, hz, moving);
  if (big) { flood(add, g, mx, mh - 0.5, mz + 0.12, 0.5, 0.55, moving); for (const s of [-1, 1]) flat(add(box(0.03, hh - 0.3, 0.02, 0.005), M.cyan, s * (hw / 2 - 0.13), y0 + hh / 2, hz + 0.435)); }
  else barrel(add, 1.42, 0.02, -0.5, M.green);
  solids.push({ x: 0, z: hz, hw: hw / 2, hd: 0.45, bottom: -P, top: y0 + hh }, { x: px, z: pz, hw: 1.0, hd: 1.0, bottom: -P, top: 0.27 },
    { x: 1.42, z: -1.42, hw: 0.32, hd: 0.2, bottom: -P, top: 1.3 }, { x: mx, z: mz, hw: 0.12, hd: 0.12, bottom: -P, top: mh });
  if (!big) solids.push({ x: 1.42, z: -0.5, hw: 0.27, hd: 0.27, bottom: -P, top: 0.88 });
  return { solids, moving, spots: { dust: [px, 0.35, pz], top: [0, y0 + hh + 0.3, hz] } };
}
/* bunter Haufen im Sichtfenster: gemalte Ernte */
let pileM = null;
function pileMat() {
  if (pileM) return pileM;
  const c = document.createElement('canvas'); c.width = 256; c.height = 192;
  const q = c.getContext('2d'), R = rng(1766);
  q.fillStyle = '#3c4a1c'; q.fillRect(0, 0, 256, 192);
  for (let i = 0; i < 700; i++) { const v = R(); q.fillStyle = v < 0.5 ? '#c9952e' : v < 0.72 ? '#a81a2c' : v < 0.9 ? '#5d8a2e' : '#e8c25a'; q.globalAlpha = 0.75 + R() * 0.25; q.beginPath(); q.ellipse(R() * 256, R() * 192, 4 + R() * 6, 3 + R() * 4, R() * 3, 0, 7); q.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (pileM = new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 3, roughness: 0.8 }));
}

/* Gleiter: schwebt über die Pflanzen, vorne (+Z) der Schneidkamm, hinten der Korb.
   Gibt { root, load, beam, jets, width } zurück: load = Ernte im Korb, beam = Licht unter dem Kamm */
export function harvestGlider(tier) {
  M = M || baseMats();
  const g = new THREE.Group(), add = adder(g), big = tier >= 1, top = tier >= 2, w = big ? 1.9 : 1.45;
  const hull = top ? MAT.paint(0xf4f1ea) : big ? M.white : M.orange, trim = top ? MAT.metal(0xd9a948) : big ? M.orange : M.white;
  // Rumpf: flache Linse mit Kanzel und Sensorauge
  add(lathe([[0, -0.13], [0.3, -0.13], [0.5, -0.05], [0.56, 0.03], [0.44, 0.13], [0.2, 0.19], [0, 0.2]], 28), hull, 0, 0.32, 0).scale.set(0.95, 1, 1.15);
  add(ring(0.56, 0.02, 36), trim, 0, 0.35, 0).scale.set(0.96, 1, 1.16);
  add(dome(0.23, 0.16, 20), M.darkBlue, 0, 0.49, 0.2).scale.z = 1.3;
  const eye = grp(g, 0, 0.36, 0.62);
  add(softCylinder(0.09, 0.08, 0.02, 14).rotateX(Math.PI / 2), M.dark, 0, 0, 0, eye);
  // Korb hinten, aus Gitter
  for (const s of [-1, 1]) add(box(0.03, 0.26, 0.5, 0.01), M.steel, s * 0.33, 0.55, -0.32);
  for (const z of [-0.57, -0.07]) add(box(0.66, 0.26, 0.03, 0.01), M.steel, 0, 0.55, z);
  // Schneidkamm vorne mit Zinken an zwei Armen
  for (const s of [-1, 1]) add(tube([[s * 0.32, 0.32, 0.35], [s * 0.45, 0.24, 0.62], [s * 0.45, 0.12, 0.78]], 0.03, 7), M.dark);
  add(rbox(w, 0.09, 0.12, 0.03, 2), hull, 0, 0.1, 0.82); add(box(w + 0.04, 0.03, 0.05, 0.01), trim, 0, 0.16, 0.8);
  const teeth = big ? 15 : 11; for (let i = 0; i < teeth; i++) add(new THREE.ConeGeometry(0.02, 0.16, 5).rotateX(Math.PI / 2), M.steel, (i / (teeth - 1) - 0.5) * (w - 0.1), 0.09, 0.95);
  // Düsen in Ringen an Auslegern
  const pods = big ? [[-0.86, 0.36], [0.86, 0.36], [-0.86, -0.42], [0.86, -0.42]] : [[-0.8, -0.06], [0.8, -0.06]], pr = big ? 0.24 : 0.29;
  for (const [x, z] of pods) {
    add(box(Math.abs(x) - 0.4, 0.05, 0.1, 0.02), M.dark, x * 0.72, 0.33, z * 0.8);
    add(lathe([[pr - 0.03, -0.07], [pr + 0.03, -0.06], [pr + 0.04, 0.03], [pr, 0.08], [pr - 0.04, 0.05]], 24), hull, x, 0.34, z); add(ring(pr + 0.025, 0.012, 24), trim, x, 0.38, z);
    add(softCylinder(0.05, 0.1, 0.02, 10), M.dark, x, 0.33, z); for (let i = 0; i < 3; i++) add(box(pr * 2 - 0.06, 0.014, 0.04, 0.004), M.steel, x, 0.33, z).rotation.y = i * Math.PI / 3 + 0.3;
  }
  // Kufen
  for (const s of [-1, 1]) { add(tube([[s * 0.36, 0.02, 0.42], [s * 0.36, 0.0, 0.2], [s * 0.36, 0.0, -0.35], [s * 0.36, 0.02, -0.55]], 0.018, 6), M.dark); for (const z of [-0.25, 0.25]) add(tube([[s * 0.36, 0, z], [s * 0.28, 0.2, z]], 0.014, 5), M.dark); }
  const root = new THREE.Group(), body = new THREE.Mesh(fuse(g), MAT.vertex()); body.castShadow = true; root.add(body);
  // Licht: Auge, Düsen, Kamm
  const lightGeo = [], put = (geo, x, y, z) => { geo.translate(x, y, z); lightGeo.push(geo); };
  put(new THREE.CircleGeometry(0.06, 14), 0, 0.36, 0.665);
  for (const [x, z] of pods) put(new THREE.CircleGeometry(pr - 0.06, 18).rotateX(Math.PI / 2), x, 0.27, z);
  put(new THREE.BoxGeometry(w - 0.1, 0.02, 0.03), 0, 0.05, 0.84);
  const lg = new THREE.Group(); for (const q of lightGeo) lg.add(new THREE.Mesh(q, M.dark));
  const jets = new THREE.Mesh(fuse(lg), M.cyan); jets.geometry.deleteAttribute('color'); root.add(jets);
  const load = new THREE.Mesh(organicRock(1767, 0.33, 0.22).scale(1, 0.55, 0.78), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 })); load.position.set(0, 0.6, -0.32); load.visible = false; root.add(load);
  // Lichtfächer unter dem Kamm
  const beam = new THREE.Mesh(beamGeo(w - 0.1, 1.5), beamMat()); beam.position.set(0, 0.05, 0.84); beam.visible = false; beam.renderOrder = 3; root.add(beam);
  return { root, load, beam, jets, width: w };
}
/* Vorhang aus Licht: oben hell, unten durchsichtig, unten etwas breiter */
function beamGeo(w, h) {
  const g = new THREE.BufferGeometry(), a = w / 2, b = w / 2 + 0.14, p = [], c = [];
  for (const [z0, z1] of [[0, 0.12], [0, -0.16]]) { for (const [x, y, z, k] of [[-a, 0, z0, 1], [a, 0, z0, 1], [b, -h, z1, 0], [-a, 0, z0, 1], [b, -h, z1, 0], [-b, -h, z1, 0]]) { p.push(x, y, z); c.push(k, k, k); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
}
let beamM = null;
const beamMat = () => beamM || (beamM = new THREE.MeshBasicMaterial({ color: 0x9ff0ff, vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
