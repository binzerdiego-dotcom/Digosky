/* Schiffsmodell „Libelle“ (eigenes Design): schlanker Rumpf, Glaskanzel, gepfeilte Flügel mit Spitzen in
   DigoSky-Orange, zwei Triebwerksgondeln mit leuchtenden Düsen, schräge Doppelflossen, einfahrbares
   Dreibein-Fahrwerk und Positionslichter. Gebaut nur aus Baukasten-Formen und -Materialien.
   Nase zeigt nach -Z, Rumpfmitte im Ursprung, Fahrwerk-Füsse bei y = -1.25.
   Für die Cockpit-Kamera (09a) gibt es eine eigene Gruppe mit Armaturenbrett, Anzeigen und Kanzelbogen;
   Rumpf, Glaskanzel, Mittelsteg und Antenne (exterior) werden dann ausgeblendet (man sitzt ja darin).
   Jedes Teil hat einen Namen (rumpf, kanzel, fluegel-links, gondel-rechts …): das Wrack (js/models/wreck.js) baut
   daraus das abgestürzte Schiff. */
import * as THREE from 'three';
import { lathe, extrude, softCylinder, tube, ring, roundedBox, capsule } from '../render/shapes.js';
import { MAT } from '../render/materials.js';

const HULL = 0xdfe3e8, ACCENT = 0xff7a2f, TRIM = 0x3a434d;

/* Drehkörper entlang Y bauen und auf die Längsachse (-Z = vorn) legen */
const alongZ = (g) => g.rotateX(-Math.PI / 2);

function wingPoints(side) {
  // Umriss in (Spannweite, Tiefe): Wurzel breit, Spitze schmal und nach hinten gepfeilt
  const p = [[0.6, -0.9], [2.4, 0.2], [4.15, 1.15], [4.35, 1.5], [4.2, 2.05], [2.6, 2.15], [0.6, 2.4]];
  const q = p.map(([x, y]) => [x * side, y]);
  return side < 0 ? q.reverse() : q;
}
function finPoints() { return [[0, 0], [0.35, 0], [1.55, 1.45], [1.6, 1.75], [1.25, 1.8], [0.15, 0.35]]; }

export function buildShipModel() {
  const g = new THREE.Group();
  let part = 'rumpf';                               // Name des Teils, zu dem die nächsten Formen gehören
  const LR = (side) => (side < 0 ? '-links' : '-rechts');
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = g) => {
    const m = new THREE.Mesh(geo, mat); m.name = part; m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const hull = MAT.paint(HULL), accent = MAT.paint(ACCENT, { rough: 0.35 }), trim = MAT.dark(TRIM), metal = MAT.metal();

  // Rumpf: Drehkörper, leicht abgeflacht
  const body = alongZ(lathe([[0, -4.1], [0.42, -4.02], [0.68, -3.75], [0.92, -3.05], [1.08, -1.6], [1.13, 0], [1.06, 1.4],
    [0.88, 2.6], [0.6, 3.5], [0.3, 4.08], [0.08, 4.3], [0, 4.32]], 40));
  body.scale(1, 0.8, 1);
  const bodyM = add(body, hull);
  part = 'band';
  // Zierband hinter der Kanzel und Bauchwanne in dunkel
  add(new THREE.TorusGeometry(1.125, 0.055, 10, 56).scale(1, 0.8, 1), accent, 0, 0, 0.35);
  const belly = roundedBox(1.3, 0.35, 4.2, 0.16); add(belly, trim, 0, -0.78, 0.2);

  // Kanzel: Glas mit Rahmen und Mittelsteg
  const canopy = new THREE.SphereGeometry(0.78, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(0.82, 0.62, 1.85);
  const exterior = [];
  part = 'kanzel';
  const glassM = add(canopy, MAT.glass(0x8fd0ff, 0.42), 0, 0.42, -1.55); glassM.castShadow = false;
  exterior.push(bodyM, glassM, add(tube([[0, 0.9, -2.95], [0, 0.95, -1.9], [0, 0.93, -0.9], [0, 0.72, -0.2]], 0.045), trim));

  // Flügel (dick genug für runde Kanten), leichte V-Stellung, orange Spitzen
  for (const side of [-1, 1]) {
    part = 'fluegel' + LR(side);
    const w = extrude(wingPoints(side), 0.24, 0.08).rotateX(Math.PI / 2);
    const wing = add(w, hull, 0, -0.32, -0.2);
    wing.rotation.z = side * 0.07;
    add(capsule(0.16, 1.1).rotateX(Math.PI / 2), accent, side * 4.25, -0.02, 1.4);                    // orange Spitze
    part = 'licht' + LR(side);
    // Positionslicht an der Flügelspitze (rot links, grün rechts)
    add(new THREE.SphereGeometry(0.07, 12, 8), MAT.glow(side < 0 ? 0xff3a2a : 0x3aff6a, 4), side * 4.25, -0.02, 0.83).castShadow = false;
  }

  // Triebwerksgondeln: Ansaugring vorn, Körper, Düse aus gebürstetem Metall mit Leuchten
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffa040, emissiveIntensity: 3 });
  const glows = [];
  for (const side of [-1, 1]) {
    const x = side * 1.42, y = -0.12, z = 2.0;
    part = 'gondel' + LR(side);
    add(alongZ(lathe([[0.3, -1.75], [0.4, -1.62], [0.47, -1.3], [0.52, -0.6], [0.53, 0.4], [0.5, 1.15], [0.44, 1.5], [0.4, 1.58]], 32)), hull, x, y, z);
    add(ring(0.42, 0.06), metal, x, y, z - 1.6).rotation.x = Math.PI / 2;
    add(new THREE.CircleGeometry(0.4, 28), MAT.dark(0x15191d), x, y, z - 1.55).rotation.y = Math.PI;      // Ansaugöffnung
    add(alongZ(lathe([[0.36, 0], [0.38, 0.1], [0.34, 0.45], [0.28, 0.5]], 28)).rotateX(Math.PI), metal, x, y, z + 1.6);
    const n = add(new THREE.CircleGeometry(0.27, 28), glowMat, x, y, z + 1.92); n.castShadow = false; glows.push(n);
    // Verbindung zum Rumpf
    add(roundedBox(0.9, 0.24, 1.6, 0.1), hull, side * 0.95, -0.15, 1.7);
    add(ring(0.53, 0.035), accent, x, y, z - 0.9).rotation.x = Math.PI / 2;
  }

  // Doppelflossen, nach außen geneigt
  for (const side of [-1, 1]) {
    part = 'flosse' + LR(side);
    const f = extrude(finPoints(), 0.16, 0.06).rotateY(-Math.PI / 2);   // Profil läuft nach hinten
    const fin = add(f, hull, side * 0.55, 0.45, 2.3);
    fin.rotation.z = -side * 0.35;
    add(new THREE.SphereGeometry(0.05, 10, 8), MAT.glow(0xffffff, 3), side * 1.15, 2.1, 3.95).castShadow = false;
  }
  // Antenne und Rücklicht
  part = 'antenne';
  exterior.push(add(tube([[0, 0.85, 0.6], [0, 1.3, 0.9]], 0.02), metal));
  add(new THREE.SphereGeometry(0.06, 10, 8), MAT.glow(0xff5030, 3), 0, -0.95, 3.6).castShadow = false;

  // Fahrwerk: Bein, Gelenk, Gummifuss; jede Gruppe fährt einzeln ein
  const gear = [];
  part = 'fahrwerk';
  for (const [x, z] of [[0, -2.3], [-1.35, 1.5], [1.35, 1.5]]) {
    const leg = new THREE.Group();
    leg.position.set(x, 0, z); g.add(leg);
    add(tube([[0, -0.55, 0], [0, -1.05, 0.05]], 0.08), metal, 0, 0, 0, leg);
    add(softCylinder(0.13, 0.22, 0.05, 20), trim, 0, -0.55, 0, leg);
    add(softCylinder(0.28, 0.12, 0.05, 24), MAT.rubber(), 0, -1.17, 0.05, leg);
    leg.userData.y0 = 0;
    gear.push(leg);
  }

  const cockpit = buildCockpit(trim, accent);
  g.add(cockpit);
  return { g, glows, glow: glowMat, gear, cockpit, exterior };
}

/* Anzeige-Bild fürs Cockpit (einmal gezeichnet): Fluglage, Umgebungs-Radar oder Triebwerks-Balken */
function screenTexture(kind) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 128;
  const x = cv.getContext('2d');
  x.fillStyle = '#04121c'; x.fillRect(0, 0, 256, 128);
  x.lineWidth = 3; x.lineCap = 'round';
  if (kind === 'lage') {
    x.fillStyle = '#0b2a3d'; x.fillRect(0, 64, 256, 64);
    x.strokeStyle = '#7fd4ff'; x.beginPath(); x.moveTo(10, 64); x.lineTo(246, 64); x.stroke();
    x.lineWidth = 2;
    for (const d of [-36, -18, 18, 36]) { x.beginPath(); x.moveTo(98, 64 + d); x.lineTo(158, 64 + d); x.stroke(); }
    x.strokeStyle = '#ffb26a'; x.lineWidth = 4;
    x.beginPath(); x.moveTo(92, 64); x.lineTo(118, 64); x.lineTo(128, 74); x.lineTo(138, 64); x.lineTo(164, 64); x.stroke();
  } else if (kind === 'radar') {
    x.strokeStyle = '#4fb8e8'; x.lineWidth = 2;
    for (const r of [18, 36, 54]) { x.beginPath(); x.arc(128, 64, r, 0, Math.PI * 2); x.stroke(); }
    x.beginPath(); x.moveTo(128, 6); x.lineTo(128, 122); x.moveTo(70, 64); x.lineTo(186, 64); x.stroke();
    x.fillStyle = '#ffb26a'; x.beginPath(); x.arc(150, 44, 5, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#9ff0c0'; x.beginPath(); x.arc(104, 82, 4, 0, Math.PI * 2); x.fill();
  } else {
    const h = [70, 92, 54, 80, 38];
    h.forEach((v, i) => { x.fillStyle = i === 1 ? '#ffd08a' : '#ff9a4a'; x.fillRect(40 + i * 38, 112 - v, 22, v); });
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* Cockpit von innen (Augenpunkt (0, 1.2, -1.0)): breites Armaturenbrett mit drei Anzeigen und weicher Kante,
   dazu die beiden vorderen Kanzelholme am Bildrand. Das Brett deckt den Rumpf darunter ab. */
function buildCockpit(trim, accent) {
  const c = new THREE.Group();
  c.visible = false;
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); c.add(m); return m; };
  const dashMat = MAT.dark(0x1d2329);
  const dash = add(roundedBox(2.4, 0.22, 0.72, 0.1), dashMat, 0, 0.85, -2.22);
  dash.rotation.x = 0.08;
  // Verkleidung darunter (bis unter den Bildrand), damit kein Spalt zum Rumpf bleibt
  add(roundedBox(2.3, 0.9, 0.3, 0.12), MAT.dark(0x161b20), 0, 0.38, -1.95);
  add(capsule(0.022, 2.2).rotateZ(Math.PI / 2), accent, 0, 0.955, -1.88);             // weiche Kante zum Piloten
  // Anzeigen, leicht zum Piloten geneigt
  for (const [x, kind, w] of [[-0.5, 'lage', 0.36], [0.5, 'radar', 0.36], [0, 'schub', 0.26]]) {
    const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: screenTexture(kind), emissiveIntensity: 0.9, roughness: 0.3 });
    const sc = add(new THREE.PlaneGeometry(w, w / 2), m, x, 0.975, -2.08);
    sc.rotation.order = 'YXZ';
    sc.rotation.x = -1.15;
    sc.rotation.y = -x * 0.3;
  }
  // Vordere Kanzelholme (A-Säulen), vom Brett schräg nach oben innen
  for (const side of [-1, 1]) add(tube([[side * 1.18, 0.93, -2.35], [side * 0.95, 1.4, -2.15], [side * 0.68, 1.8, -1.9], [side * 0.4, 2.05, -1.55]], 0.032), trim, 0, 0, 0);
  return c;
}
