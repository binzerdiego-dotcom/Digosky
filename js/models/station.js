/* Raumstationen und Andock-Plattformen (Prompt 08, eigenes Design, Baukasten aus shapes.js / materials.js).
   Gemeinsam: ein grosses Deck (44 × 44 m, Oberseite bei y = 0) mit Landefeld, Geländer und Lichtband am Rand, darauf
   eine begehbare Halle (20 × 12 m, 5 m hoch) mit Tür nach +Z, Fensterband, grossem Panoramafenster hinten,
   Deckenlichtern, Terminal, Bänken und Kisten; auf dem Dach ein Antennenmast mit Blinklicht.
   kind 'orbital': unter dem Deck Kern, Speichenring und zwei lange Solarflügel.
   kind 'plattform': unter dem Deck vier Hubtriebwerke mit leuchtenden Düsen und ein Gas-Sammeltrichter.
   Rückgabe: { group, blink, disco } – blink sind Leuchten, die der Aufrufer blinken lassen kann, disco die Materialien der
   Tanzfläche. Was die Leute für ihren Alltag brauchen (Wohntrakt, Aufzug, Markt, Tische), steht in stationlife.js.
   Die festen Körper (für Figur und Schiff) beschreibt STATION_SOLIDS im selben Rahmen. */
import * as THREE from 'three';
import { roundedBox, softCylinder, tube, ring, lathe, extrude, roundRect } from '../render/shapes.js';
import { MAT, own } from '../render/materials.js';
import { buildTerminal, buildCrate } from './outpost.js';

const WHITE = 0xdfe2e0, ACCENT = 0xff7a2f, TRIM = 0x343c45;
export const DECK = 22;                 // halbe Kantenlänge des Decks (m)
export const HALL = { x0: -10, x1: 10, z0: -20, z1: -8, h: 5, door: 3 };
export const PAD = { x: 0, z: 7, r: 11 };

function adder(g) {
  return (geo, mat, x = 0, y = 0, z = 0, parent = g) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
}

/* Landefeld: Kreis mit Ring, Kreuzmarken, Pfeilen und Nummer – als Textur auf eine flache Scheibe */
export function padTexture(label) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  g.translate(S / 2, S / 2);
  g.strokeStyle = 'rgba(255,170,60,0.95)'; g.lineWidth = 26;
  g.beginPath(); g.arc(0, 0, S * 0.46, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(240,240,235,0.85)'; g.lineWidth = 10;
  g.setLineDash([40, 28]); g.beginPath(); g.arc(0, 0, S * 0.39, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  g.fillStyle = 'rgba(240,240,235,0.9)';
  for (let i = 0; i < 4; i++) {
    g.save(); g.rotate(i * Math.PI / 2);
    g.beginPath(); g.moveTo(-34, -S * 0.3); g.lineTo(34, -S * 0.3); g.lineTo(0, -S * 0.36); g.closePath(); g.fill();
    g.fillRect(-8, -S * 0.22, 16, 70);
    g.restore();
  }
  g.font = 'bold 150px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, 0, 10);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
/* Schild über der Tür */
function signTexture(text) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#12171d'; g.fillRect(0, 0, 1024, 160);
  g.fillStyle = '#ffb066'; g.font = 'bold 92px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text.toUpperCase(), 512, 84);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/* Solarzellen: blaue Zellen mit hellem Gitter */
let cellMat = null;
function solarMat() {
  if (cellMat) return cellMat;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#b8bec6'; x.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) {
    const gr = x.createLinearGradient(0, j * 32, 0, j * 32 + 32); gr.addColorStop(0, '#203a66'); gr.addColorStop(1, '#152847');
    x.fillStyle = gr; x.fillRect(i * 64 + 2, j * 32 + 2, 60, 28);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 6); t.anisotropy = 8;
  cellMat = new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.25, metalness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15, side: THREE.DoubleSide });
  return cellMat;
}

/* Bar und Tanzfläche in der Halle (Prompt 19a): Tresen mit Holzplatte und Lichtkante, Regal mit Flaschen an der +X-Wand,
   Hocker davor; gegenüber eine kleine Tanzfläche aus leuchtenden Feldern */
export const BAR = { x: 6.9, z: -14.8, len: 4.4 }, FLOOR = { x: -5.5, z: -14.4, half: 2 };
function buildBar(add, metal, accent, disco) {
  const { x, z, len } = BAR, dark = MAT.dark(0x2b3138), wood = MAT.wood(0xb98a5c);
  add(roundedBox(0.46, 1.0, len, 0.05), dark, x, 0.54, z);
  for (let i = 0; i < 5; i++) add(roundedBox(0.05, 0.74, len / 5 - 0.12, 0.03), MAT.wood(0x8a6040), x - 0.24, 0.58, z + (i - 2) * len / 5);
  add(roundedBox(0.72, 0.07, len + 0.2, 0.03), wood, x - 0.04, 1.08, z);
  add(roundedBox(0.03, 0.035, len - 0.05, 0.012), MAT.glow(0xffb066, 3), x - 0.29, 1.0, z).castShadow = false;
  add(tube([[x - 0.46, 0.2, z - len / 2 + 0.1], [x - 0.46, 0.2, z + len / 2 - 0.1]], 0.025, 8), metal);
  // Regal: drei Böden, Rückwand mit Licht, Flaschen
  const sx = HALL.x1 - 0.42;
  add(roundedBox(0.06, 1.95, len, 0.03), dark, HALL.x1 - 0.2, 1.05, z);
  for (const s of [-1, 1]) add(roundedBox(0.36, 1.95, 0.07, 0.03), wood, sx, 1.05, z + s * len / 2);
  const cols = [0x3f7a4a, 0xb0602a, 0x2f5a8a, 0xd8c8a0, 0x8a2f3a], prof = [[0, 0], [0.042, 0], [0.045, 0.01], [0.045, 0.17], [0.03, 0.21], [0.015, 0.235], [0.015, 0.3], [0.018, 0.305], [0.018, 0.32], [0, 0.32]];
  for (let k = 0; k < 3; k++) {
    const y = 0.72 + k * 0.52;
    add(roundedBox(0.34, 0.045, len - 0.05, 0.015), wood, sx, y, z);
    add(roundedBox(0.02, 0.02, len - 0.3, 0.008), MAT.glow(0xffd9a0, 2.4), HALL.x1 - 0.25, y + 0.44, z).castShadow = false;
    for (let i = 0; i < 13; i++) { const q = Math.sin(i * 12.9 + k * 78.2) * 0.5 + 0.5; if (q < 0.16) continue; add(lathe(prof, 14).scale(0.9 + q * 0.35, 0.8 + ((q * 7) % 1) * 0.45, 0.9 + q * 0.35), MAT.ceramic(cols[(i * 3 + k + Math.floor(q * 9)) % 5]), sx + (q - 0.5) * 0.08, y + 0.023, z - len / 2 + 0.3 + i * (len - 0.6) / 12); }
  }
  // Hocker
  for (const dz of [-1.9, 0.15, 1.95]) { add(softCylinder(0.19, 0.07, 0.03, 20), accent, x - 0.85, 0.76, z + dz); add(softCylinder(0.03, 0.72, 0.01, 10), metal, x - 0.85, 0.38, z + dz); add(softCylinder(0.2, 0.03, 0.012, 24), metal, x - 0.85, 0.055, z + dz); add(ring(0.13, 0.012, 24), metal, x - 0.85, 0.3, z + dz); }
  // Tanzfläche: 4 × 4 Felder, sanft leuchtend
  const f = FLOOR, tiles = [0x2f6fd0, 0xb03f9a, 0x2fa89a, 0xd08a2f].map((c) => { const m = own(MAT.glow(c, 0.75).clone()); disco.push(m); return m; });
  add(roundedBox(f.half * 2 + 0.24, 0.05, f.half * 2 + 0.24, 0.02), dark, f.x, 0.055, f.z);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) add(roundedBox(0.94, 0.02, 0.94, 0.01), tiles[(i * 2 + j * 3 + (i * j) % 3) % 4], f.x - 1.5 + i, 0.085, f.z - 1.5 + j).castShadow = false;
}

export function buildStation(kind = 'orbital', name = 'Station') {
  const g = new THREE.Group(), add = adder(g), blink = [], disco = [];
  const hull = MAT.paint(WHITE, { wear: 0.8 }), accent = MAT.paint(ACCENT, { rough: 0.4 }), trim = MAT.dark(TRIM), metal = MAT.metal();
  const deckMat = MAT.paint(0x8d949a, { rough: 0.7, wear: 1.3 });

  /* ---------- Deck ---------- */
  add(extrude(roundRect(DECK * 2, DECK * 2, 5, 8), 1.4, 0.25).rotateX(-Math.PI / 2), hull, 0, -0.75, 0);
  add(roundedBox(DECK * 2 - 1.2, 0.12, DECK * 2 - 1.2, 0.05), deckMat, 0, -0.06, 0);
  // Schattenplatte im Deck: Nachts scheint die Sonne von unten, ohne sie dringt Licht an den Sockeln durch den Boden
  add(new THREE.PlaneGeometry(DECK * 2 - 3, DECK * 2 - 3).rotateX(-Math.PI / 2), own(new THREE.MeshBasicMaterial({ color: 0x20242a, shadowSide: THREE.DoubleSide })), 0, -0.3, 0);
  // Plattenfugen als feine dunkle Linien
  for (let i = -3; i <= 3; i++) {
    add(roundedBox(0.06, 0.02, DECK * 2 - 2, 0.01), trim, i * 6, 0.005, 0).receiveShadow = true;
    add(roundedBox(DECK * 2 - 2, 0.02, 0.06, 0.01), trim, 0, 0.005, i * 6).receiveShadow = true;
  }
  // Landefeld
  const pad = new THREE.Mesh(new THREE.CircleGeometry(PAD.r, 64).rotateX(-Math.PI / 2),
    own(new THREE.MeshStandardMaterial({ map: padTexture(kind === 'orbital' ? 'O1' : 'W1'), transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })));
  pad.position.set(PAD.x, 0.02, PAD.z); pad.receiveShadow = true; g.add(pad);
  // Randleiste mit Lichtband und Geländer (Lücke von 8 m an der +X-Seite)
  const glowEdge = MAT.glow(0x8fd0ff, 2.2);
  for (const [x, z, w, d] of [[0, -DECK + 0.4, DECK * 2 - 6, 0.12], [0, DECK - 0.4, DECK * 2 - 6, 0.12], [-DECK + 0.4, 0, 0.12, DECK * 2 - 6]]) {
    add(roundedBox(w, 0.08, d, 0.03), glowEdge, x, 0.05, z).castShadow = false;
  }
  const rail = (pts) => {
    add(tube(pts.map(([x, z]) => [x, 1.1, z]), 0.05, 8), metal);
    add(tube(pts.map(([x, z]) => [x, 0.55, z]), 0.03, 8), metal);
    const a = new THREE.Vector2(...pts[0]), b = new THREE.Vector2(...pts[1]), n = Math.ceil(a.distanceTo(b) / 3);
    for (let i = 0; i <= n; i++) { const p = a.clone().lerp(b, i / n); add(softCylinder(0.06, 1.1, 0.02, 10), trim, p.x, 0.55, p.y); }
  };
  const E = DECK - 0.8;
  rail([[-E, -E], [E, -E]]); rail([[-E, E], [E, E]]); rail([[-E, -E], [-E, E]]);
  rail([[E, -E], [E, -4]]); rail([[E, 4], [E, E]]);
  // Markierung an der offenen Kante
  for (let i = -3; i <= 3; i++) add(roundedBox(0.6, 0.02, 0.35, 0.01), accent, E + 0.2, 0.02, i * 1.1);

  /* ---------- Halle ---------- */
  const H = HALL, hw = (H.x1 - H.x0) / 2, hd = (H.z1 - H.z0) / 2, hz = (H.z0 + H.z1) / 2;
  const wall = (w, d, x, z, h = H.h, y = 0) => add(roundedBox(w, h, d, 0.06), hull, x, y + h / 2, z);
  // Rückwand mit Panoramafenster
  wall(hw * 2, 0.3, 0, H.z0, 1.0);
  wall(hw * 2, 0.3, 0, H.z0, 1.0, H.h - 1.0);
  for (const x of [-hw + 0.3, -3.4, 3.4, hw - 0.3]) wall(0.5, 0.3, x, H.z0, H.h - 2.0, 1.0);
  add(roundedBox(hw * 2 - 0.6, H.h - 2.0, 0.06, 0.02), MAT.glass(0xbfe4ff, 0.25), 0, 1.0 + (H.h - 2.0) / 2, H.z0).castShadow = false;
  // Seitenwände mit Fensterband
  for (const s of [-1, 1]) {
    wall(0.3, hd * 2, s * hw, hz, 2.2);
    wall(0.3, hd * 2, s * hw, hz, 1.2, H.h - 1.2);
    add(roundedBox(0.06, 1.6, hd * 2 - 0.8, 0.02), MAT.glass(0xbfe4ff, 0.3), s * hw, 3.0, hz).castShadow = false;
    for (const z of [H.z0 + 3, hz, H.z1 - 3]) wall(0.34, 0.4, s * hw, z, 1.6, 2.2);
    add(roundedBox(0.06, 0.18, hd * 2 - 0.6, 0.03), accent, s * (hw + 0.16), 1.0, hz);
  }
  // Vorderwand mit Tür (Breite H.door)
  const side = (hw - H.door / 2);
  for (const s of [-1, 1]) wall(side, 0.3, s * (H.door / 2 + side / 2), H.z1);
  wall(H.door, 0.3, 0, H.z1, 1.6, H.h - 1.6);
  for (const s of [-1, 1]) add(roundedBox(0.22, H.h - 1.6, 0.42, 0.06), accent, s * (H.door / 2 + 0.11), (H.h - 1.6) / 2, H.z1);
  add(roundedBox(H.door + 0.44, 0.22, 0.42, 0.06), accent, 0, H.h - 1.6, H.z1);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.0), own(new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: signTexture(name), emissiveIntensity: 1.4, roughness: 0.3 })));
  sign.position.set(0, H.h - 0.75, H.z1 + 0.17); g.add(sign);
  // Eckpfeiler in Dunkelgrau und Lichtleiste unter dem Dachrand (vorn und an den Seiten)
  for (const [x, z] of [[-hw, H.z0], [hw, H.z0], [-hw, H.z1], [hw, H.z1]]) add(roundedBox(0.75, H.h + 0.1, 0.75, 0.12), trim, x, (H.h + 0.1) / 2, z);
  add(roundedBox(hw * 2 - 1, 0.08, 0.1, 0.03), MAT.glow(0xfff0d8, 2.6), 0, H.h - 0.12, H.z1 + 0.42).castShadow = false;
  for (const sx of [-1, 1]) add(roundedBox(0.1, 0.08, hd * 2 - 1, 0.03), MAT.glow(0xfff0d8, 2.6), sx * (hw + 0.42), H.h - 0.12, hz).castShadow = false;
  // Dach: leicht gewölbt, mit Überstand und Kante
  add(roundedBox(hw * 2 + 0.8, 0.45, hd * 2 + 0.8, 0.2), hull, 0, H.h + 0.2, hz);
  add(roundedBox(hw * 2 - 2, 0.35, hd * 2 - 2, 0.15), MAT.paint(0xc8ccce, { wear: 1 }), 0, H.h + 0.55, hz);
  for (let i = 0; i < 3; i++) add(roundedBox(2.4, 0.5, 1.6, 0.1), trim, -5 + i * 5, H.h + 0.95, hz - 2);      // Technik auf dem Dach
  // Antennenmast mit Blinklicht
  add(tube([[hw - 2, H.h + 0.4, H.z0 + 2], [hw - 2, H.h + 7, H.z0 + 2]], 0.09, 8), metal);
  add(ring(0.9, 0.04, 24), metal, hw - 2, H.h + 5.5, H.z0 + 2);
  const bl = add(new THREE.SphereGeometry(0.16, 14, 10), MAT.glow(0xff3020, 6).clone(), hw - 2, H.h + 7.1, H.z0 + 2);
  bl.castShadow = false; blink.push(bl);
  // Innen: dunklerer Boden, Deckenlichter, Terminal, Bänke, Kisten, Pflanzkübel
  add(roundedBox(hw * 2 - 0.6, 0.04, hd * 2 - 0.6, 0.02), MAT.paint(0x868f96, { rough: 0.45, wear: 0.6 }), 0, 0.02, hz).receiveShadow = true;
  for (const x of [-5, 0, 5]) for (const z of [hz - 3, hz + 3]) add(roundedBox(2.6, 0.06, 0.5, 0.03), MAT.glow(0xfff1dc, 3), x, H.h - 0.04, z).castShadow = false;
  const term = buildTerminal(); term.position.set(-hw + 1.4, 0.04, H.z1 - 2.2); term.rotation.y = Math.PI / 2; g.add(term);
  for (const x of [-4, 4]) {
    add(roundedBox(3.2, 0.12, 0.8, 0.05), MAT.dark(0x4a525a), x, 0.5, H.z0 + 2.2);
    for (const dx of [-1.3, 1.3]) add(roundedBox(0.1, 0.45, 0.6, 0.03), metal, x + dx, 0.24, H.z0 + 2.2);
  }
  const c1 = buildCrate(0x4f6b5a, 1.4, 1.0, 1.0); c1.position.set(hw - 1.4, 0.04, H.z1 - 1.6); g.add(c1);
  const c2 = buildCrate(0xb8572a, 1.0, 0.8, 0.9); c2.position.set(hw - 2.75, 0.04, H.z1 - 1.3); c2.rotation.y = 0.1; g.add(c2);
  for (const x of [-hw + 1.2, hw - 1.2]) {
    add(softCylinder(0.45, 0.8, 0.08, 20), MAT.paint(0x5a636b, { wear: 1 }), x, 0.42, H.z0 + 1.2);
    add(new THREE.SphereGeometry(0.55, 14, 10).scale(1, 0.8, 1), MAT.plant(0x3f6b2a), x, 1.05, H.z0 + 1.2);
  }
  buildBar(add, metal, accent, disco);
  // Kisten und Tank draussen am Rand des Decks
  const c3 = buildCrate(0x5a6470, 1.2, 0.9, 0.9); c3.position.set(-DECK + 3, 0.02, 2); g.add(c3);
  const c4 = buildCrate(0x4f6b5a, 1.2, 0.9, 0.9); c4.position.set(-DECK + 3.2, 0.02, 3.4); c4.rotation.y = 0.25; g.add(c4);

  /* ---------- Unterbau ---------- */
  add(lathe([[0, -16], [3, -16], [5.5, -12], [6.5, -6], [6.5, -2.5], [8, -1.4], [0, -1.4]], 40), hull, 0, 0, 0);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    add(tube([[Math.cos(a) * 6, -2.5, Math.sin(a) * 6], [Math.cos(a) * (DECK - 3), -1.6, Math.sin(a) * (DECK - 3)]], 0.45, 10), trim);
  }
  for (let y = -14; y < -3; y += 3) add(ring(6.2 - (y < -10 ? 1 : 0), 0.12, 40), accent, 0, y, 0);
  add(new THREE.SphereGeometry(0.2, 12, 8), MAT.glow(0xa8e0ff, 5), 0, -16.1, 0).castShadow = false;

  if (kind === 'orbital') {
    // Speichenring mit Wohnmodulen
    const R = 46, ry = -9;
    add(new THREE.TorusGeometry(R, 2.2, 16, 96).rotateX(Math.PI / 2), hull, 0, ry, 0);
    add(new THREE.TorusGeometry(R, 2.28, 6, 96).rotateX(Math.PI / 2).scale(1, 0.12, 1), accent, 0, ry, 0);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      add(tube([[Math.cos(a) * 6.3, ry, Math.sin(a) * 6.3], [Math.cos(a) * (R - 2), ry, Math.sin(a) * (R - 2)]], 0.7, 10), metal);
      // Fensterreihen am Ring (Lichtpunkte)
      for (let k = 0; k < 4; k++) {
        const b = a + (k + 1.5) / 6 / 6 * Math.PI * 2;
        add(roundedBox(0.9, 0.5, 0.2, 0.08), MAT.glow(0xffe3b8, 2.5), Math.cos(b) * (R + 2.15), ry, Math.sin(b) * (R + 2.15)).lookAt(0, ry, 0);
      }
    }
    // Zwei Solarflügel an einem Träger quer unter dem Deck
    add(tube([[-120, -5, 0], [120, -5, 0]], 0.6, 10), trim);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const x = s * (58 + k * 15);
        for (const zs of [-1, 1]) {
          const panel = add(new THREE.PlaneGeometry(13, 16), solarMat(), x, -5, zs * 9.5);
          panel.rotation.x = -Math.PI / 2 + 0.35 * zs;
          add(roundedBox(13.3, 0.18, 0.25, 0.05), metal, x, -5, zs * 1.6);
        }
        add(tube([[x, -5, -17.5], [x, -5, 17.5]], 0.12, 6), metal);
      }
      const lt = add(new THREE.SphereGeometry(0.3, 12, 8), MAT.glow(s < 0 ? 0xff3030 : 0x30ff70, 6).clone(), s * 121, -5, 0);
      lt.castShadow = false; blink.push(lt);
    }
  } else {
    // Hubtriebwerke an den vier Ecken, Düsen nach unten
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = sx * (DECK - 4), z = sz * (DECK - 4);
      add(lathe([[0, -9], [2.2, -9], [3.4, -7.4], [3.6, -3], [3.0, -1.4], [0, -1.4]], 32), hull, x, 0, z);
      add(ring(3.55, 0.16, 40), accent, x, -5.2, z);
      add(lathe([[1.6, -10.8], [2.6, -10.6], [2.3, -9], [1.4, -9]], 32), trim, x, 0, z);
      const flame = add(new THREE.CircleGeometry(1.9, 32).rotateX(Math.PI / 2), MAT.glow(0x9fd6ff, 7), x, -10.7, z);
      flame.castShadow = false;
      const cone = add(new THREE.ConeGeometry(1.8, 9, 24, 1, true).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0x5aa8ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }), x, -15.3, z);
      cone.castShadow = false;
    }
    // Gas-Sammeltrichter mit Leitung nach unten
    add(lathe([[0.8, -36], [1.0, -34], [1.0, -20], [3.5, -17], [3.0, -16]], 32), metal, 0, 0, 0);
    add(lathe([[0, -40], [4.5, -38], [1.1, -35.5], [0, -35.5]], 32), accent, 0, 0, 0);
    // Andockarm für Frachter (auf der anderen Seite liegt seit Prompt 21 das Frachtdeck, trafficdeck.js)
    for (const s of [-1]) {
      add(roundedBox(14, 1.4, 2.4, 0.4), trim, s * (DECK + 6), -0.9, -10);
      add(softCylinder(1.6, 2.2, 0.3, 24).rotateZ(Math.PI / 2), accent, s * (DECK + 13.5), -0.9, -10);
      const lt = add(new THREE.SphereGeometry(0.25, 12, 8), MAT.glow(0xffb040, 6).clone(), s * (DECK + 14.7), -0.2, -10);
      lt.castShadow = false; blink.push(lt);
    }
  }
  return { group: g, blink, disco };
}

/* Feste Körper im Rahmen des Modells (x, z, halbe Breiten, Unter- und Oberkante). Wände der Halle einzeln, damit
   man durch die Tür hineingeht. */
export function stationSolids() {
  const H = HALL, hw = (H.x1 - H.x0) / 2, hz = (H.z0 + H.z1) / 2, hd = (H.z1 - H.z0) / 2, E = DECK - 0.8;
  const side = (hw - H.door / 2);
  return [
    { x: 0, z: 0, hw: DECK, hd: DECK, bottom: -1.4, top: 0, deck: true },
    { x: 0, z: H.z0, hw, hd: 0.2, bottom: 0, top: H.h },
    { x: -hw, z: hz, hw: 0.2, hd, bottom: 0, top: H.h },
    { x: hw, z: hz, hw: 0.2, hd, bottom: 0, top: H.h },
    { x: -(H.door / 2 + side / 2), z: H.z1, hw: side / 2, hd: 0.25, bottom: 0, top: H.h },
    { x: H.door / 2 + side / 2, z: H.z1, hw: side / 2, hd: 0.25, bottom: 0, top: H.h },
    { x: 0, z: hz, hw: hw + 0.4, hd: hd + 0.4, bottom: H.h - 0.1, top: H.h + 0.45 },
    // Geländer (an der +X-Seite eine Lücke)
    { x: 0, z: -E, hw: E, hd: 0.1, bottom: 0, top: 1.15 },
    { x: 0, z: E, hw: E, hd: 0.1, bottom: 0, top: 1.15 },
    { x: -E, z: 0, hw: 0.1, hd: E, bottom: 0, top: 1.15 },
    { x: E, z: -(E + 4) / 2, hw: 0.1, hd: (E - 4) / 2, bottom: 0, top: 1.15 },
    { x: E, z: (E + 4) / 2, hw: 0.1, hd: (E - 4) / 2, bottom: 0, top: 1.15 },
    // Terminal, Bänke, Kisten
    { x: -hw + 1.4, z: H.z1 - 2.2, hw: 0.4, hd: 0.4, bottom: 0, top: 1.4 },
    { x: hw - 1.4, z: H.z1 - 1.6, hw: 0.75, hd: 0.55, bottom: 0, top: 1.0 },
    { x: hw - 2.75, z: H.z1 - 1.3, hw: 0.55, hd: 0.5, bottom: 0, top: 0.84 },
    { x: -DECK + 3, z: 2.7, hw: 0.7, hd: 1.3, bottom: 0, top: 0.9 },
    ...[-4, 4].map((x) => ({ x, z: H.z0 + 2.2, hw: 1.6, hd: 0.4, bottom: 0, top: 0.56 })),
    // Bar, Regal, Tanzfläche (19a)
    { x: BAR.x, z: BAR.z, hw: 0.36, hd: BAR.len / 2 + 0.1, bottom: 0, top: 1.12 },
    { x: H.x1 - 0.42, z: BAR.z, hw: 0.2, hd: BAR.len / 2 + 0.05, bottom: 0, top: 2.05 },
    { x: FLOOR.x, z: FLOOR.z, hw: FLOOR.half + 0.12, hd: FLOOR.half + 0.12, bottom: 0, top: 0.095 },
  ];
}
