/* Schiffsmodell „Libelle“ (eigenes Design): schlanker Rumpf, Glaskanzel, gepfeilte Flügel mit Spitzen in
   DigoSky-Orange, zwei Triebwerksgondeln mit leuchtenden Düsen, schräge Doppelflossen, einfahrbares
   Dreibein-Fahrwerk und Positionslichter. Gebaut nur aus Baukasten-Formen und -Materialien.
   Nase zeigt nach -Z, Rumpfmitte im Ursprung, Fahrwerk-Füsse bei y = -1.25. */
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
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = g) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const hull = MAT.paint(HULL), accent = MAT.paint(ACCENT, { rough: 0.35 }), trim = MAT.dark(TRIM), metal = MAT.metal();

  // Rumpf: Drehkörper, leicht abgeflacht
  const body = alongZ(lathe([[0, -4.1], [0.42, -4.02], [0.68, -3.75], [0.92, -3.05], [1.08, -1.6], [1.13, 0], [1.06, 1.4],
    [0.88, 2.6], [0.6, 3.5], [0.3, 4.08], [0.08, 4.3], [0, 4.32]], 40));
  body.scale(1, 0.8, 1);
  add(body, hull);
  // Zierband hinter der Kanzel und Bauchwanne in dunkel
  add(new THREE.TorusGeometry(1.125, 0.055, 10, 56).scale(1, 0.8, 1), accent, 0, 0, 0.35);
  const belly = roundedBox(1.3, 0.35, 4.2, 0.16); add(belly, trim, 0, -0.78, 0.2);

  // Kanzel: Glas mit Rahmen und Mittelsteg
  const canopy = new THREE.SphereGeometry(0.78, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.52).scale(0.82, 0.62, 1.85);
  add(canopy, MAT.glass(0x8fd0ff, 0.42), 0, 0.42, -1.55).castShadow = false;
  add(tube([[0, 0.9, -2.95], [0, 0.95, -1.9], [0, 0.93, -0.9], [0, 0.72, -0.2]], 0.045), trim);

  // Flügel (dick genug für runde Kanten), leichte V-Stellung, orange Spitzen
  for (const side of [-1, 1]) {
    const w = extrude(wingPoints(side), 0.24, 0.08).rotateX(Math.PI / 2);
    const wing = add(w, hull, 0, -0.32, -0.2);
    wing.rotation.z = side * 0.07;
    add(capsule(0.16, 1.1).rotateX(Math.PI / 2), accent, side * 4.25, -0.02, 1.4);                    // orange Spitze
    // Positionslicht an der Flügelspitze (rot links, grün rechts)
    add(new THREE.SphereGeometry(0.07, 12, 8), MAT.glow(side < 0 ? 0xff3a2a : 0x3aff6a, 4), side * 4.25, -0.02, 0.83).castShadow = false;
  }

  // Triebwerksgondeln: Ansaugring vorn, Körper, Düse aus gebürstetem Metall mit Leuchten
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffa040, emissiveIntensity: 3 });
  const glows = [];
  for (const side of [-1, 1]) {
    const x = side * 1.42, y = -0.12, z = 2.0;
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
    const f = extrude(finPoints(), 0.16, 0.06).rotateY(-Math.PI / 2);   // Profil läuft nach hinten
    const fin = add(f, hull, side * 0.55, 0.45, 2.3);
    fin.rotation.z = -side * 0.35;
    add(new THREE.SphereGeometry(0.05, 10, 8), MAT.glow(0xffffff, 3), side * 1.15, 2.1, 3.95).castShadow = false;
  }
  // Antenne und Rücklicht
  add(tube([[0, 0.85, 0.6], [0, 1.3, 0.9]], 0.02), metal);
  add(new THREE.SphereGeometry(0.06, 10, 8), MAT.glow(0xff5030, 3), 0, -0.95, 3.6).castShadow = false;

  // Fahrwerk: Bein, Gelenk, Gummifuss; jede Gruppe fährt einzeln ein
  const gear = [];
  for (const [x, z] of [[0, -2.3], [-1.35, 1.5], [1.35, 1.5]]) {
    const leg = new THREE.Group();
    leg.position.set(x, 0, z); g.add(leg);
    add(tube([[0, -0.55, 0], [0, -1.05, 0.05]], 0.08), metal, 0, 0, 0, leg);
    add(softCylinder(0.13, 0.22, 0.05, 20), trim, 0, -0.55, 0, leg);
    add(softCylinder(0.28, 0.12, 0.05, 24), MAT.rubber(), 0, -1.17, 0.05, leg);
    leg.userData.y0 = 0;
    gear.push(leg);
  }

  return { g, glows, glow: glowMat, gear };
}
