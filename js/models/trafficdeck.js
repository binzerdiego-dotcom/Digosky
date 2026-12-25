/* Frachtdeck einer Raumstation (Prompt 21): Hier starten und landen die Schiffe des Verkehrs. Ein Steg führt von der offenen
   Kante des Hauptdecks zu einer Plattform mit drei Landefeldern; auf der anderen Seite liegt ein Andockarm für Frachter.
   Alles im Rahmen der Station (Meter, y = 0 ist die Oberkante des Decks). */
import * as THREE from 'three';
import { roundedBox, softCylinder, extrude, roundRect, tube, ring } from '../render/shapes.js';
import { MAT, own } from '../render/materials.js';
import { buildCrate } from './outpost.js';
import { DECK } from './station.js';

/* x0..x1 und ±z: Kanten der Plattform; pads: Mitten der Felder; arm: hier legt ein Frachter längsseits an (Mitte des Schiffs) */
export const TRAFFIC = {
  x0: 30, x1: 51, z: 27, r: 8, bridge: 4,
  pads: [{ x: 41.4, z: -17.6 }, { x: 41.4, z: 0 }, { x: 41.4, z: 17.6 }],
  arm: { x: -41.4, y: -0.6, z: -10 },
  cargo: { x: 32.6, z: 25 },
};
const T = TRAFFIC, MX = (T.x0 + T.x1) / 2, HW = (T.x1 - T.x0) / 2;

/* Drei Landefelder auf einer Bildtafel: Ring, Kreuz, Nummer, Pfeile, Abrieb von den Triebwerken */
function padTexture() {
  const S = 512, c = document.createElement('canvas'); c.width = S * 3; c.height = S;
  const g = c.getContext('2d');
  for (let i = 0; i < 3; i++) {
    g.save(); g.translate(S * (i + 0.5), S / 2);
    g.fillStyle = '#4a5056'; g.fillRect(-S / 2, -S / 2, S, S);
    for (let k = 0; k < 900; k++) { const a = Math.sin(k * 12.9 + i) * 43758.5, b = Math.sin(k * 78.2 + i) * 12543.1, x = (a - Math.floor(a) - 0.5) * S, y = (b - Math.floor(b) - 0.5) * S; g.fillStyle = k % 2 ? 'rgba(20,22,26,.09)' : 'rgba(190,196,200,.05)'; g.beginPath(); g.ellipse(x, y, 4 + (k % 17), 2 + (k % 7), k, 0, 7); g.fill(); }
    g.strokeStyle = '#e9e4d6'; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, S * 0.455, 0, 7); g.stroke();
    g.strokeStyle = '#f0a02c'; g.lineWidth = 7; g.setLineDash([44, 26]); g.beginPath(); g.arc(0, 0, S * 0.41, 0, 7); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#e9e4d6'; g.font = '900 150px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.rotate(-Math.PI / 2); g.fillText(String(i + 1), 0, 8); g.rotate(Math.PI / 2);
    g.strokeStyle = 'rgba(233,228,214,.75)'; g.lineWidth = 6; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 95, 0); g.lineTo(s * 190, 0); g.stroke(); g.beginPath(); g.moveTo(0, s * 95); g.lineTo(0, s * 190); g.stroke(); }
    const q = g.createRadialGradient(40, 0, 10, 40, 0, S * 0.36); q.addColorStop(0, 'rgba(12,12,14,.55)'); q.addColorStop(0.5, 'rgba(16,15,14,.28)'); q.addColorStop(1, 'rgba(16,15,14,0)'); g.fillStyle = q; g.fillRect(-S / 2, -S / 2, S, S);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
/* Beschriftung am Eingang des Stegs */
function signTexture() {
  const c = document.createElement('canvas'); c.width = 768; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#10161d'; g.fillRect(0, 0, 768, 128);
  g.fillStyle = '#ffb45a'; g.font = '900 74px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FRACHTDECK  1 – 3', 384, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* Baut Plattform, Steg und Andockarm in die Gruppe g. Liefert blinkende Lampen (wie buildStation). */
export function buildTrafficDeck(g, kind) {
  const blink = [], add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const hull = MAT.paint(0xdfe2e0, { wear: 0.8 }), accent = MAT.paint(0xff7a2f, { rough: 0.4 }), trim = MAT.dark(0x343c45), metal = MAT.metal(), plate = MAT.paint(0x8d949a, { rough: 0.7, wear: 1.3 });
  // Plattform mit Deckplatte und Fugen
  add(extrude(roundRect(HW * 2, T.z * 2, 3.4, 8), 1.1, 0.22).rotateX(-Math.PI / 2), hull, MX, -0.62, 0);
  add(roundedBox(HW * 2 - 1, 0.12, T.z * 2 - 1, 0.05), plate, MX, -0.06, 0);
  for (let i = -4; i <= 4; i++) add(roundedBox(HW * 2 - 1.6, 0.02, 0.06, 0.01), trim, MX, 0.005, i * 5.85);
  // Landefelder
  const mat = own(new THREE.MeshStandardMaterial({ map: padTexture(), roughness: 0.72, metalness: 0.15 }));
  T.pads.forEach((p, i) => {
    const c = new THREE.CircleGeometry(T.r, 56).rotateX(-Math.PI / 2), uv = c.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (uv.getX(k) + i) / 3);
    add(c, mat, p.x, 0.022, p.z).castShadow = false;
    add(ring(T.r + 0.06, 0.05, 64), metal, p.x, 0.03, p.z);
  });
  // Laufweg entlang der Innenseite, gelbe Linie, Leuchtkanten
  add(roundedBox(0.16, 0.02, T.z * 2 - 3, 0.01), MAT.paint(0xf0b428, { rough: 0.6 }), T.x0 + 3, 0.012, 0).castShadow = false;
  const glow = MAT.glow(0x8fd0ff, 2.2);
  for (const s of [-1, 1]) add(roundedBox(HW * 2 - 4, 0.05, 0.1, 0.02), glow, MX, 0.03, s * (T.z - 0.4)).castShadow = false;
  add(roundedBox(0.1, 0.05, T.z * 2 - 5, 0.02), MAT.glow(0xffb050, 2.2), T.x1 - 0.4, 0.03, 0).castShadow = false;
  // Steg vom Hauptdeck
  const b = T.bridge, x0 = DECK - 0.1, len = T.x0 - x0 + 0.3;
  add(roundedBox(len, 0.5, b * 2, 0.08), hull, x0 + len / 2 - 0.1, -0.3, 0); add(roundedBox(len, 0.06, b * 2 - 0.5, 0.02), plate, x0 + len / 2 - 0.1, -0.03, 0);
  const rail = (pts) => {
    add(tube(pts.map(([x, z]) => [x, 1.1, z]), 0.05, 8), metal); add(tube(pts.map(([x, z]) => [x, 0.55, z]), 0.03, 8), metal);
    for (let k = 1; k < pts.length; k++) { const a = new THREE.Vector2(...pts[k - 1]), e = new THREE.Vector2(...pts[k]), n = Math.max(1, Math.round(a.distanceTo(e) / 3)); for (let i = k > 1 ? 1 : 0; i <= n; i++) { const p = a.clone().lerp(e, i / n); add(softCylinder(0.06, 1.1, 0.02, 10), trim, p.x, 0.55, p.y); } }
  };
  for (const s of [-1, 1]) { rail([[x0 - 0.7, s * (b - 0.1)], [T.x0 + 0.5, s * (b - 0.1)]]); rail([[T.x0 + 0.5, s * (b - 0.1)], [T.x0 + 0.5, s * (T.z - 0.8)]]); rail([[T.x0 + 0.5, s * (T.z - 0.8)], [T.x1 - 1.4, s * (T.z - 0.8)]]); }
  // Tor mit Schild
  for (const s of [-1, 1]) add(roundedBox(0.3, 3.1, 0.3, 0.06), accent, x0 + 1.2, 1.55, s * (b - 0.1));
  add(roundedBox(0.34, 0.7, b * 2 + 0.2, 0.08), trim, x0 + 1.2, 3.1, 0);
  const sm = own(new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: signTexture(), emissiveIntensity: 1.3, roughness: 0.3 }));
  for (const s of [-1, 1]) { const q = add(new THREE.PlaneGeometry(3.4, 0.56), sm, x0 + 1.2 + s * 0.19, 3.1, 0); q.rotation.y = s * Math.PI / 2; q.castShadow = false; }
  // Lichtmasten in den Ecken der Innenseite, Kisten, Schlauchtrommel, Tankstutzen je Feld
  for (const z of [-26, -8.9, 8.9, 26]) { add(softCylinder(0.11, 5.4, 0.03, 12), trim, T.x0 + 1.1, 2.7, z); const h = add(roundedBox(0.9, 0.16, 0.5, 0.05), trim, T.x0 + 1.5, 5.4, z); h.rotation.z = -0.25; const l = add(roundedBox(0.76, 0.05, 0.38, 0.02), MAT.glow(0xfff1dc, 4), T.x0 + 1.52, 5.31, z); l.rotation.z = -0.25; l.castShadow = false; }
  T.pads.forEach((p, i) => {
    const z = p.z + 6.4, x = T.x0 + 1.5;
    add(roundedBox(0.8, 1.05, 0.7, 0.08), accent, x, 0.55, z); add(ring(0.34, 0.09, 24).rotateZ(Math.PI / 2), MAT.rubber(), x + 0.45, 0.72, z); add(roundedBox(0.5, 0.16, 0.05, 0.02), MAT.glow(0x6fe0ff, 2), x, 0.9, z + 0.36).castShadow = false;
    if (i !== 1) for (const [dx, dz, col, h] of [[0.2, -2.1, 0x4f6b5a, 1], [0.35, -3.6, 0x5a6470, 0.8]]) { const c = buildCrate(col, 1.2, h, 1); c.position.set(x + dx, 0.02, z + dz); c.rotation.y = dz * 0.06; g.add(c); }
  });
  // Fachwerk zum Rumpf
  for (const z of [-20, 0, 20]) { add(tube([[T.x0 + 5, -1.2, z], [15, -3.4, z * 0.45], [5.6, -7, z * 0.12]], 0.36, 10), trim); add(tube([[T.x1 - 3, -1.2, z], [T.x0 + 2, -4.4, z * 0.8], [15, -3.4, z * 0.45]], 0.22, 8), metal); }
  for (const s of [-1, 1]) { const lt = add(new THREE.SphereGeometry(0.2, 12, 8), MAT.glow(0xffb040, 6).clone(), T.x1 - 0.6, 0.25, s * (T.z - 0.8)); lt.castShadow = false; blink.push(lt); }
  // Andockarm für Frachter (die Plattform über Gasriesen hat ihn schon)
  if (kind === 'orbital') {
    add(roundedBox(14, 1.4, 2.4, 0.4), trim, -(DECK + 6), -0.9, -10); add(softCylinder(1.6, 2.2, 0.3, 24).rotateZ(Math.PI / 2), accent, -(DECK + 13.5), -0.9, -10);
    const lt = add(new THREE.SphereGeometry(0.25, 12, 8), MAT.glow(0xffb040, 6).clone(), -(DECK + 14.7), 0.9, -10); lt.castShadow = false; blink.push(lt);
  }
  return blink;
}

/* Feste Körper im Rahmen der Station (wie stationSolids) */
export function trafficSolids() {
  const b = T.bridge, out = [
    { x: MX, z: 0, hw: HW, hd: T.z, bottom: -1.2, top: 0, deck: true },
    { x: (DECK + T.x0) / 2, z: 0, hw: (T.x0 - DECK) / 2 + 0.3, hd: b, bottom: -0.55, top: 0, deck: true },
    { x: DECK + 1.1, z: 0, hw: 0.2, hd: b, bottom: 2.72, top: 3.45 },
  ];
  for (const s of [-1, 1]) {
    out.push({ x: (DECK + T.x0) / 2 + 0.2, z: s * (b - 0.1), hw: (T.x0 - DECK) / 2 + 0.6, hd: 0.1, bottom: 0, top: 1.15 });
    out.push({ x: T.x0 + 0.5, z: s * (T.z - 0.8 + b) / 2, hw: 0.1, hd: (T.z - 0.8 - b) / 2, bottom: 0, top: 1.15 });
    out.push({ x: MX - 0.4, z: s * (T.z - 0.8), hw: HW - 1, hd: 0.1, bottom: 0, top: 1.15 });
    out.push({ x: DECK + 1.1, z: s * (b - 0.1), hw: 0.2, hd: 0.2, bottom: 0, top: 3.1 });
  }
  for (const z of [-26, -8.9, 8.9, 26]) out.push({ x: T.x0 + 1.1, z, hw: 0.15, hd: 0.15, bottom: 0, top: 5.4 });
  T.pads.forEach((p, i) => { out.push({ x: T.x0 + 1.5, z: p.z + 6.4, hw: 0.5, hd: 0.45, bottom: 0, top: 1.08 }); if (i !== 1) out.push({ x: T.x0 + 1.8, z: p.z + 3.6, hw: 0.7, hd: 1.3, bottom: 0, top: 1 }); });
  return out;
}
