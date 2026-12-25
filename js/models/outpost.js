/* Modelle für Siedlungen (eigenes Design): Wohnmodul mit Bogendach, Frachtkisten, Terminal, Tank,
   Solarpaneel und Laterne. Gebaut nur aus Baukasten-Formen (shapes.js) und -Materialien (materials.js).
   Jedes Modell steht mit dem Boden bei y = 0, vorn ist +Z. */
import * as THREE from 'three';
import { roundedBox, softCylinder, tube, ring, extrude, roundRect, capsule, lathe, dome } from '../render/shapes.js';
import { MAT, own } from '../render/materials.js';
import { padTexture } from './station.js';        // gleiche Markierung wie auf den Stationen

const WHITE = 0xe4e6e3, ACCENT = 0xff7a2f, TRIM = 0x3a434d, WARM = 0xffd49a;

function adder(g) {
  return (geo, mat, x = 0, y = 0, z = 0, parent = g) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
}

/* Querschnitt des Wohnmoduls: gerade Wände, oben elliptischer Bogen */
const HW = 2.8, WALL = 1.35, ROOF = 2.35;
function archOutline(grow = 0, n = 20) {
  const p = [[-HW - grow, 0], [HW + grow, 0]];
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; p.push([Math.cos(a) * (HW + grow), WALL + Math.sin(a) * (ROOF + grow)]); }
  return p;
}

/* Wohnmodul: Bogenhalle auf Betonsockel, Tür mit Rahmen und Licht, Bullaugen mit warmem Licht,
   Rippen, Lüftung, Antenne mit Schüssel. Länge 9 m entlang Z, Tür bei +Z. */
export function buildHabitat() {
  const g = new THREE.Group(), add = adder(g);
  const hull = MAT.paint(WHITE, { wear: 0.9 }), accent = MAT.paint(ACCENT, { rough: 0.4 }), trim = MAT.dark(TRIM), metal = MAT.metal();
  const L = 9;

  // Hülle (Querschnitt extrudiert, weiche Kanten)
  add(extrude(archOutline(), L, 0.12), hull);
  // Rippen entlang des Bogens
  for (const z of [-L / 2 + 0.25, -1.5, 1.5, L / 2 - 0.25]) {
    const pts = archOutline(0.14, 24).slice(2).map(([x, y]) => [x, y, z]);
    add(tube([[HW + 0.14, 0.05, z], ...pts, [-HW - 0.14, 0.05, z]], 0.085, 10), Math.abs(z) > 4 ? trim : metal);
  }
  // oranges Band auf Wandhöhe
  for (const s of [-1, 1]) add(roundedBox(0.06, 0.16, L - 0.8, 0.03), accent, s * (HW + 0.12), 0.55, 0);

  // Bullaugen auf beiden Seiten: Ring, warmes Licht dahinter, Glas
  const warm = MAT.glow(WARM, 0.9), glass = MAT.glass(0xbfe2ff, 0.35);
  for (const s of [-1, 1]) for (const z of [-2.9, 0, 2.9]) {
    const x = s * (HW + 0.11);
    add(ring(0.36, 0.07, 32), metal, x, 1.0, z).rotation.z = Math.PI / 2;
    add(new THREE.CircleGeometry(0.34, 28), warm, x - s * 0.04, 1.0, z).rotation.y = s * Math.PI / 2;
    add(new THREE.SphereGeometry(0.36, 24, 10, 0, Math.PI * 2, 0, 0.5).scale(1, 0.25, 1), glass, x, 1.0, z).rotation.z = -s * Math.PI / 2;
  }

  // Tür vorn: Rahmen, Türblatt mit Fenster, Licht darüber, Bedienfeld
  const zf = L / 2;
  add(extrude(roundRect(1.5, 2.35, 0.28), 0.2, 0.05, [roundRect(1.08, 2.0, 0.2).reverse()]), trim, 0, 1.2, zf + 0.04);
  add(roundedBox(1.08, 2.0, 0.08, 0.04), MAT.paint(0x8a96a2, { wear: 0.6 }), 0, 1.2, zf + 0.02);
  add(roundedBox(0.5, 0.36, 0.04, 0.08), warm, 0, 1.75, zf + 0.07);
  add(roundedBox(0.06, 0.5, 0.06, 0.02), metal, 0.38, 1.15, zf + 0.09);                // Griff
  add(capsule(0.07, 0.6).rotateZ(Math.PI / 2), MAT.glow(0xfff1d6, 3), 0, 2.58, zf + 0.16).castShadow = false;
  add(roundedBox(0.8, 0.12, 0.22, 0.04), trim, 0, 2.66, zf + 0.12);
  add(roundedBox(0.3, 0.42, 0.08, 0.04), trim, 1.1, 1.3, zf + 0.04);
  add(roundedBox(0.16, 0.1, 0.02, 0.02), MAT.glow(0x5dff9a, 2), 1.1, 1.42, zf + 0.09).castShadow = false;
  // oranges Band auch vorn, links und rechts der Tür
  for (const s of [-1, 1]) add(roundedBox(1.7, 0.16, 0.06, 0.03), accent, s * 1.75, 0.55, zf + 0.03);
  // Rückseite: Wartungsklappe
  add(roundedBox(1.6, 1.0, 0.08, 0.1), trim, 0, 1.4, -zf - 0.02);

  // Dach: Lüftungsbox, Rohr, Antenne mit Schüssel
  add(roundedBox(1.2, 0.5, 1.0, 0.12), metal, -0.8, WALL + ROOF - 0.05, -1.8);
  for (const x of [-1.15, -0.45]) add(softCylinder(0.16, 0.08, 0.02, 20), trim, x, WALL + ROOF + 0.24, -1.8);
  add(tube([[1.0, WALL + ROOF - 0.2, 2.4], [1.0, WALL + ROOF + 0.2, 2.4], [1.0, WALL + ROOF + 0.35, 3.0]], 0.07), metal);
  add(tube([[0.9, WALL + ROOF - 0.1, -3.2], [0.9, WALL + ROOF + 1.6, -3.2]], 0.045), metal);
  const dish = add(dome(0.45, 0.16, 28, 0.02).rotateX(Math.PI), hull, 0.9, WALL + ROOF + 1.45, -3.2);
  dish.rotation.set(0.9, 0.4, 0);
  add(new THREE.SphereGeometry(0.05, 10, 8), MAT.glow(0xff3a2a, 4), 0.9, WALL + ROOF + 1.66, -3.2).castShadow = false;
  return g;
}

/* Schleuse vor der Tür des Wohnmoduls (Prompt 20a). Ursprung: Mitte der Rückseite am Boden, sie ragt AIRLOCK.d nach +Z heraus.
   Rückgabe { group, leaves, open(k) }: zwei Türblätter, k = 0 zu, 1 offen. */
export const AIRLOCK = { w: 2.0, d: 1.45, h: 2.6, door: 1.06 };
export function buildAirlock() {
  const g = new THREE.Group(), add = adder(g), A = AIRLOCK, side = (A.w - A.door) / 2, high = 2.1;
  const hull = MAT.paint(WHITE, { wear: 0.9 }), accent = MAT.paint(ACCENT, { rough: 0.4 }), trim = MAT.dark(TRIM), metal = MAT.metal();
  for (const s of [-1, 1]) {
    // Seitenwand mit Fenster, Pfosten neben der Tür
    add(roundedBox(0.14, 1.15, A.d, 0.04), hull, s * (A.w / 2 - 0.07), 0.58, A.d / 2);
    add(roundedBox(0.14, 0.5, A.d, 0.04), hull, s * (A.w / 2 - 0.07), A.h - 0.35, A.d / 2);
    for (const z of [0.12, A.d - 0.14]) add(roundedBox(0.15, A.h - 0.2, 0.26, 0.04), hull, s * (A.w / 2 - 0.07), (A.h - 0.2) / 2, z);
    add(roundedBox(0.04, 1.0, A.d - 0.4, 0.015), MAT.glass(0xbfe2ff, 0.35), s * (A.w / 2 - 0.07), 1.6, A.d / 2).castShadow = false;
    add(roundedBox(0.03, 0.14, A.d - 0.2, 0.01), accent, s * (A.w / 2 + 0.005), 0.55, A.d / 2);
    add(roundedBox(side, A.h - 0.2, 0.16, 0.05), hull, s * (A.door + side) / 2, (A.h - 0.2) / 2, A.d - 0.06);
    add(roundedBox(0.09, high + 0.08, 0.24, 0.03), accent, s * (A.door / 2 + 0.03), (high + 0.08) / 2, A.d - 0.05);
  }
  add(roundedBox(A.door + 0.24, 0.12, 0.24, 0.04), accent, 0, high + 0.06, A.d - 0.05);
  add(roundedBox(A.door + 0.1, A.h - 0.2 - high, 0.16, 0.04), hull, 0, (A.h - 0.2 + high) / 2, A.d - 0.06);
  add(roundedBox(A.w + 0.3, 0.26, A.d + 0.35, 0.11), hull, 0, A.h - 0.1, A.d / 2 + 0.05);
  add(roundedBox(0.9, 0.16, 0.6, 0.05), trim, 0, A.h + 0.08, A.d / 2);
  add(roundedBox(A.w - 0.2, 0.03, A.d - 0.1, 0.01), MAT.dark(0x4a525a), 0, 0.012, A.d / 2);
  add(roundedBox(0.8, 0.04, 0.5, 0.015), MAT.glow(0xfff1d6, 3), 0, A.h - 0.25, A.d / 2).castShadow = false;
  // Lampe über der Tür, Bedienfeld, Handlauf innen
  add(capsule(0.05, 0.5).rotateZ(Math.PI / 2), MAT.glow(0xfff1d6, 3), 0, high + 0.24, A.d + 0.09).castShadow = false;
  add(roundedBox(0.7, 0.08, 0.16, 0.03), trim, 0, high + 0.31, A.d + 0.06);
  add(roundedBox(0.2, 0.3, 0.05, 0.03), trim, A.door / 2 + 0.26, 1.25, A.d + 0.03);
  add(roundedBox(0.11, 0.07, 0.02, 0.01), MAT.glow(0x5dff9a, 2), A.door / 2 + 0.26, 1.33, A.d + 0.06).castShadow = false;
  for (const s of [-1, 1]) add(tube([[s * 0.8, 1.0, 0.25], [s * 0.8, 1.0, A.d - 0.3]], 0.02, 8), metal);
  const leaves = [-1, 1].map((k) => {
    const leaf = new THREE.Group(), put = adder(leaf), w = A.door / 2;
    put(roundedBox(w - 0.008, high - 0.02, 0.06, 0.02), MAT.paint(0x8a96a2, { wear: 0.6 }), k * w / 2, high / 2 + 0.01, 0);
    put(roundedBox(0.28, 0.7, 0.07, 0.05), MAT.glass(0xbfe4ff, 0.45), k * w / 2, 1.5, 0);
    put(roundedBox(w - 0.06, 0.09, 0.072, 0.02), accent, k * w / 2, 0.45, 0);
    put(roundedBox(0.04, 0.5, 0.1, 0.015), metal, k * 0.07, 1.1, 0);
    leaf.position.z = A.d - 0.06;
    return leaf;
  });
  return { group: g, leaves, open: (k) => leaves.forEach((l, i) => { l.position.x = (i ? 1 : -1) * k * (A.door / 2 - 0.04); }) };
}

/* Betonsockel; h = Höhe über dem tiefsten Bodenpunkt. steps = Oberkanten der Stufen vor der Tür
   (relativ zur Sockel-Oberkante, z. B. [-0.15, -0.3]), jede 0.5 m tief. */
export function buildFoundation(h, steps = [], len = 10.4, wid = 6.6) {
  const g = new THREE.Group(), add = adder(g), c = MAT.concrete();
  add(roundedBox(wid, h, len, 0.12), c, 0, -h / 2, 0);
  steps.forEach((top, i) => { const sh = h + top; add(roundedBox(1.8, sh, 0.52, 0.06), c, 0, top - sh / 2, len / 2 + 0.25 + i * 0.5); });
  return g;
}

/* Landefeld am Boden (Prompt 09b): quadratische Betonplatte mit Fase, halbe Seite half, Höhe h (Oberkante y = 0),
   oben die Markierung (Ring, Kreuzmarken, Nummer) und ein Rand aus Warnstreifen. */
export function buildLandingPad(h, half = 6.5, label = 'H1') {
  const g = new THREE.Group(), add = adder(g), c = MAT.concrete();
  add(roundedBox(half * 2, h, half * 2, 0.22), c, 0, -h / 2, 0);
  // Warnstreifen am Rand: abwechselnd Orange und Dunkel
  const n = 14, w = (half * 2 - 0.8) / n;
  for (let s = 0; s < 4; s++) for (let i = 0; i < n; i++) {
    const u = -half + 0.4 + w * (i + 0.5), e = half - 0.32;
    const [x, z, rx] = [[u, -e, 0], [e, u, 1], [-u, e, 0], [-e, -u, 1]][s];
    const m = add(roundedBox(rx ? 0.36 : w * 0.94, 0.02, rx ? w * 0.94 : 0.36, 0.008), i % 2 ? MAT.dark(TRIM) : MAT.paint(ACCENT, { rough: 0.7, wear: 1.6 }), x, 0.005, z);
    m.castShadow = false;
  }
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(half * 1.75, half * 1.75).rotateX(-Math.PI / 2),
    own(new THREE.MeshStandardMaterial({ map: padTexture(label), transparent: true, roughness: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })));
  mark.position.y = 0.012; mark.receiveShadow = true;
  g.add(mark);
  return g;
}

/* Frachtkiste: lackierter Körper, Metallecken, Mittelband, Griffe, Aufschrift-Feld */
export function buildCrate(color = 0x4f6b5a, w = 1.2, h = 0.9, d = 0.9) {
  const g = new THREE.Group(), add = adder(g), metal = MAT.metal(0x9aa0a6), trim = MAT.dark(TRIM);
  add(roundedBox(w, h, d, 0.07), MAT.paint(color, { wear: 1.2, rough: 0.5 }), 0, h / 2, 0);
  for (const sx of [-1, 1]) for (const sy of [0, 1]) for (const sz of [-1, 1])
    add(roundedBox(0.2, 0.2, 0.2, 0.05), metal, sx * (w / 2 - 0.07), sy ? h - 0.07 : 0.07, sz * (d / 2 - 0.07));
  for (const sz of [-1, 1]) {
    add(roundedBox(w - 0.36, 0.1, 0.03, 0.015), trim, 0, h / 2, sz * (d / 2 + 0.005));
    add(roundedBox(w * 0.38, h * 0.26, 0.02, 0.03), MAT.paint(0xe9e4d6, { wear: 1.5 }), -w * 0.18, h * 0.72, sz * (d / 2 + 0.005));
  }
  for (const sx of [-1, 1]) add(tube([[sx * (w / 2 + 0.01), h * 0.62, -0.18], [sx * (w / 2 + 0.07), h * 0.62, -0.1], [sx * (w / 2 + 0.07), h * 0.62, 0.1], [sx * (w / 2 + 0.01), h * 0.62, 0.18]], 0.025, 8), metal);
  return g;
}

/* Bildschirm-Inhalt des Terminals (feste Zeichnung, kein Zufall) */
function screenTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 192;
  const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 192); gr.addColorStop(0, '#0c2a3e'); gr.addColorStop(1, '#071722');
  x.fillStyle = gr; x.fillRect(0, 0, 256, 192);
  x.fillStyle = '#ff9a4a'; x.fillRect(14, 14, 6, 22);
  x.font = 'bold 20px sans-serif'; x.fillStyle = '#e8f6ff'; x.fillText('DIGO-NET', 28, 33);
  x.font = '12px sans-serif'; x.fillStyle = '#7fc8ec'; x.fillText('Aussenposten · online', 28, 52);
  const bars = [0.8, 0.55, 0.92, 0.35];
  bars.forEach((v, i) => {
    x.fillStyle = 'rgba(127,200,236,0.18)'; x.fillRect(16, 72 + i * 24, 224, 10);
    x.fillStyle = i === 2 ? '#ff9a4a' : '#5fd0ff'; x.fillRect(16, 72 + i * 24, 224 * v, 10);
  });
  x.fillStyle = '#5dff9a'; x.beginPath(); x.arc(236, 26, 5, 0, 6.283); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
let screenMat = null;

/* Terminal: Sockel, Säule, schräger Kopf mit leuchtendem Bildschirm und Tastenleiste */
export function buildTerminal() {
  const g = new THREE.Group(), add = adder(g), body = MAT.paint(0xd9dcd8, { wear: 1 }), trim = MAT.dark(TRIM);
  screenMat ??= new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: screenTexture(), emissiveIntensity: 1.6, roughness: 0.15 });
  add(softCylinder(0.42, 0.4, 0.05, 28), trim, 0, -0.06, 0); // reicht in den Boden, falls er schief ist
  add(roundedBox(0.36, 1.0, 0.28, 0.08), body, 0, 0.62, 0);
  add(roundedBox(0.4, 0.06, 0.32, 0.02), MAT.paint(ACCENT, { rough: 0.4 }), 0, 0.35, 0);
  const head = new THREE.Group(); head.position.set(0, 1.18, 0.05); head.rotation.x = -0.55; g.add(head);
  add(roundedBox(0.8, 0.62, 0.14, 0.06), body, 0, 0, 0, head);
  add(roundedBox(0.68, 0.48, 0.02, 0.03), trim, 0, 0.02, 0.07, head);
  add(new THREE.PlaneGeometry(0.62, 0.44), screenMat, 0, 0.02, 0.082, head).castShadow = false;
  add(roundedBox(0.84, 0.05, 0.12, 0.02), MAT.paint(ACCENT, { rough: 0.4 }), 0, 0.33, -0.01, head);
  add(roundedBox(0.7, 0.08, 0.26, 0.03), trim, 0, 0.92, 0.26);       // Tastenleiste
  for (let i = 0; i < 5; i++) add(roundedBox(0.1, 0.03, 0.1, 0.015), MAT.metal(0xc8ccd0), -0.24 + i * 0.12, 0.97, 0.28);
  return g;
}

/* Liegender Tank auf zwei Böcken mit Leitung */
export function buildTank() {
  const g = new THREE.Group(), add = adder(g), body = MAT.paint(0xc9cdc9, { wear: 1.1 }), trim = MAT.dark(TRIM), metal = MAT.metal();
  add(capsule(0.75, 4.2, 28).rotateZ(Math.PI / 2), body, 0, 1.05, 0);
  for (const x of [-1.2, 1.2]) {
    add(roundedBox(0.3, 0.6, 1.3, 0.06), trim, x, 0.3, 0);
    add(ring(0.77, 0.05, 40).rotateZ(Math.PI / 2), metal, x, 1.05, 0);
  }
  add(roundedBox(0.04, 0.24, 1.6, 0.02), MAT.paint(ACCENT, { rough: 0.4 }), 0, 1.05, 0.76).rotation.y = Math.PI / 2;
  add(tube([[2.0, 1.05, 0], [2.4, 1.05, 0], [2.5, 0.6, 0], [2.5, 0.1, 0.4]], 0.06), metal);
  add(softCylinder(0.12, 0.2, 0.03, 16), trim, 0.4, 1.85, 0);
  return g;
}

/* Solarzellen-Textur: dunkelblaue Zellen mit feinem Raster */
function cellTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#c9ced4'; x.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const gr = x.createLinearGradient(0, j * 64, 0, j * 64 + 64); gr.addColorStop(0, '#1b2f52'); gr.addColorStop(1, '#13223f');
    x.fillStyle = gr; x.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
    x.strokeStyle = 'rgba(160,190,230,0.25)'; x.lineWidth = 1;
    for (let k = 1; k < 4; k++) { x.beginPath(); x.moveTo(i * 64 + 2, j * 64 + k * 15 + 2); x.lineTo(i * 64 + 62, j * 64 + k * 15 + 2); x.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
let cellMat = null;

/* Solarpaneel auf Ständer, nach oben geneigt */
export function buildSolar() {
  const g = new THREE.Group(), add = adder(g), metal = MAT.metal();
  cellMat ??= new THREE.MeshPhysicalMaterial({ map: cellTexture(), roughness: 0.22, metalness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.15 });
  add(softCylinder(0.3, 0.12, 0.04, 20), MAT.concrete(), 0, 0.06, 0);
  add(tube([[0, 0.1, 0], [0, 1.3, 0]], 0.07), metal);
  const p = new THREE.Group(); p.position.set(0, 1.4, 0); p.rotation.x = -0.6; g.add(p);
  add(roundedBox(2.6, 0.08, 1.6, 0.03), MAT.dark(0x2a3038), 0, 0, 0, p);
  const top = add(new THREE.PlaneGeometry(2.48, 1.48).rotateX(-Math.PI / 2), cellMat, 0, 0.045, 0, p);
  top.castShadow = false;
  add(softCylinder(0.12, 0.2, 0.04, 16), MAT.dark(TRIM), 0, -0.1, 0, p);
  return g;
}

/* Laterne: gebogener Mast mit leuchtendem Kopf */
export function buildLamp() {
  const g = new THREE.Group(), add = adder(g), trim = MAT.dark(TRIM);
  add(softCylinder(0.22, 0.12, 0.04, 20), MAT.concrete(), 0, 0.06, 0);
  add(tube([[0, 0.1, 0], [0, 2.6, 0], [0.12, 2.9, 0], [0.45, 3.0, 0]], 0.06), trim);
  add(lathe([[0, 0.12], [0.2, 0.1], [0.24, 0.02], [0.22, 0]], 24), trim, 0.5, 2.92, 0);
  add(new THREE.CircleGeometry(0.2, 20).rotateX(Math.PI / 2), MAT.glow(0xffe2b0, 4), 0.5, 2.915, 0).castShadow = false;
  return g;
}



/* Bohrturm für Bergbau-Aussenposten auf Asteroiden (Prompt 08): Gittermast aus vier Stützen mit Streben,
   Bohrgestänge in der Mitte, Antriebskopf oben, Arbeitsbühne mit Geländer, Erztrichter mit Förderband
   und Warnleuchten. Grundfläche etwa 4 × 4 m, Höhe 11 m, Förderband nach +X. */
export function buildDrillRig() {
  const g = new THREE.Group(), add = adder(g);
  const frame = MAT.paint(0xd9a032, { rough: 0.45, wear: 1.2 }), trim = MAT.dark(TRIM), metal = MAT.metal(), accent = MAT.paint(ACCENT, { rough: 0.4 });
  const H = 10.5, B = 1.8, T = 0.7;            // Höhe, halbe Breite unten und oben
  const corner = (sx, sz, y) => { const k = y / H, w = B + (T - B) * k; return [sx * w, y, sz * w]; };
  // Sockel und Fundamente
  add(roundedBox(4.6, 0.35, 4.6, 0.08), MAT.concrete(), 0, 0.17, 0);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    add(softCylinder(0.32, 0.3, 0.06, 18), trim, sx * B, 0.45, sz * B);
    add(tube([corner(sx, sz, 0.4), corner(sx, sz, H)], 0.11, 10), frame);
  }
  // Streben: waagrechte Ringe und Kreuzstreben je Feld
  const levels = [0.5, 2.9, 5.3, 7.7, H];
  const sides = [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]];
  for (let i = 0; i < levels.length; i++) {
    for (const [a, b] of sides) {
      add(tube([corner(...a, levels[i]), corner(...b, levels[i])], 0.06, 8), frame);
      if (i < levels.length - 1) add(tube([corner(...a, levels[i]), corner(...b, levels[i + 1])], 0.045, 8), frame);
    }
  }
  // Bohrgestänge mit Muffen, Bohrkopf im Boden
  add(softCylinder(0.16, H + 0.6, 0.03, 16), metal, 0, (H + 0.6) / 2 - 0.3, 0);
  for (let y = 1.2; y < H; y += 1.9) add(softCylinder(0.22, 0.22, 0.04, 16), trim, 0, y, 0);
  add(lathe([[0.0, -0.1], [0.38, 0.0], [0.42, 0.25], [0.2, 0.5]], 20), trim, 0, 0.35, 0);
  // Antriebskopf oben mit Motorgehäuse und Kühlrippen
  add(roundedBox(1.7, 0.9, 1.7, 0.12), accent, 0, H + 0.45, 0);
  add(roundedBox(1.1, 0.6, 1.1, 0.1), trim, 0, H + 1.15, 0);
  for (let i = 0; i < 5; i++) add(roundedBox(1.2, 0.05, 0.06, 0.02), metal, 0, H + 0.95 + i * 0.09, 0.58);
  add(tube([[0.5, H + 1.4, 0], [0.5, H + 2.4, 0]], 0.03, 6), metal);              // Antenne
  add(new THREE.SphereGeometry(0.09, 12, 8), MAT.glow(0xff3020, 5), 0.5, H + 2.45, 0).castShadow = false;
  // Arbeitsbühne mit Geländer auf 2,9 m
  const py = 2.9;
  add(roundedBox(3.0, 0.1, 3.0, 0.03), MAT.dark(0x3a4048), 0, py, 0);
  for (const [a, b] of sides) {
    const p0 = [a[0] * 1.5, py + 1.0, a[1] * 1.5], p1 = [b[0] * 1.5, py + 1.0, b[1] * 1.5];
    add(tube([p0, p1], 0.035, 6), accent);
    add(tube([[p0[0], py, p0[2]], p0], 0.03, 6), metal);
  }
  // Leiter nach oben
  for (const sx of [-0.25, 0.25]) add(tube([[sx, 0.4, B + 0.1], [sx, py, B * 0.88 + 0.1]], 0.03, 6), metal);
  for (let y = 0.7; y < py; y += 0.32) add(tube([[-0.25, y, B + 0.1 - (y / py) * B * 0.12], [0.25, y, B + 0.1 - (y / py) * B * 0.12]], 0.022, 6), metal);
  // Erztrichter und Förderband nach +X
  add(lathe([[0.35, 0], [0.4, 0.1], [1.0, 1.0], [1.05, 1.15]], 4), MAT.paint(0x6c7276, { wear: 1.4 }), 3.4, 1.0, 0).rotation.y = Math.PI / 4;
  for (const z of [-0.8, 0.8]) for (const x of [2.9, 3.9]) add(tube([[x, 0.35, z], [x, 1.05, z * 0.6]], 0.05, 8), trim);
  add(roundedBox(4.6, 0.22, 0.75, 0.05), trim, 6.0, 0.75, 0).rotation.z = 0.12;
  add(roundedBox(4.4, 0.04, 0.6, 0.02), MAT.rubber(), 6.0, 0.88, 0).rotation.z = 0.12;
  for (const x of [4.6, 7.4]) add(tube([[x, 0.3, 0], [x, 0.66 + (x - 6) * 0.12, 0]], 0.06, 8), trim);
  // Warnleuchten an zwei Ecken der Bühne
  for (const [sx, sz] of [[-1, -1], [1, 1]]) add(new THREE.SphereGeometry(0.08, 12, 8), MAT.glow(0xffa030, 4), sx * 1.5, py + 1.12, sz * 1.5).castShadow = false;
  return g;
}
