/* Hof der Hütte (Prompt 15): Beerenpflanzen im ersten Beet, Bauplatz und Sammelmaschine, Handelskiste.
   Eigenes Design, nur aus Baukasten-Formen (shapes.js) und -Materialien (materials.js).
   Alles in Hütten-Koordinaten wie js/models/hut.js (Hüttenboden y = 0); gy(x, z) = Geländehöhe relativ dazu.
   Jede Funktion gibt { group } zurück (wird gebacken), die Sammelmaschine zusätzlich bewegte Teile, die nicht
   gebacken werden (Bürstenwalze, Statuslampe, Füllstand im Glas). */
import * as THREE from 'three';
import { roundedBox, softCylinder, tube, ring, lathe, capsule, dome, extrude, roundRect } from '../render/shapes.js';
import { MAT } from '../render/materials.js';
import { rng } from '../core/rng.js';
import { HUT } from './hut.js';

function adder(g) {
  return (geo, mat, x = 0, y = 0, z = 0, parent = g) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
}

/* ---------- Beerenpflanzen ----------
   grow 0..1: 0 frisch gesät (kleine Keimlinge), ~0.35 junge Pflanzen, ~0.7 buschig mit Blüten, 1 reif mit Beeren */
export function buildCrops(gy, grow) {
  const g = new THREE.Group(), add = adder(g), B = HUT.bed, R = rng(1515);
  const leafGeo = new THREE.SphereGeometry(1, 9, 6), berryGeo = new THREE.SphereGeometry(1, 10, 8);
  const leaf = MAT.plant(0x4f8a2c), leafDark = MAT.plant(0x3c6e22), stem = MAT.plant(0x6a7a30);
  const berry = MAT.ceramic(0x9a1026), berryUnripe = MAT.plant(0xd9c24a), bloom = MAT.plant(0xf4f0e4);
  const k = Math.max(0, Math.min(1, grow)), size = 0.12 + 0.88 * Math.min(1, k / 0.75);
  for (const row of [-1, 0, 1]) for (let i = 0; i < 6; i++) {
    const x = B.x - B.w / 2 + 0.35 + i * (B.w - 0.7) / 5 + (R() - 0.5) * 0.08, z = B.z + row * 0.38 + (R() - 0.5) * 0.05;
    const y = gy(B.x, B.z) + 0.17, s = size * (0.85 + R() * 0.3), turn = R() * 6.3;
    // Stängel und Blätter rundherum, nach aussen geneigt
    add(capsule(0.012, 0.3 * s + 0.02, 5), stem, x, y + 0.15 * s, z).castShadow = false;
    const n = k < 0.15 ? 2 : 7;
    for (let j = 0; j < n; j++) {
      const a = turn + j / n * Math.PI * 2, r = 0.09 * s, h = y + (0.06 + (j % 3) * 0.09) * s;
      const m = add(leafGeo, j % 2 ? leaf : leafDark, x + Math.cos(a) * r, h + 0.05 * s, z + Math.sin(a) * r);
      m.scale.set(0.1 * s, 0.022 * s + 0.004, 0.06 * s); m.rotation.set(0, -a, 0.45); m.castShadow = false;
    }
    if (k > 0.55 && k < 0.95) for (let j = 0; j < 3; j++) {
      const a = turn + j * 2.1;
      add(berryGeo, bloom, x + Math.cos(a) * 0.07 * s, y + 0.3 * s, z + Math.sin(a) * 0.07 * s).scale.setScalar(0.022);
    }
    if (k >= 0.95) for (let j = 0; j < 6; j++) {
      const a = turn + j * 1.05 + R() * 0.3, r = 0.08 + R() * 0.06;
      const b = add(berryGeo, j % 5 === 4 ? berryUnripe : berry, x + Math.cos(a) * r, y + 0.13 + R() * 0.15, z + Math.sin(a) * r);
      b.scale.setScalar(0.028 + R() * 0.01); b.castShadow = false;
    }
  }
  // kleines Holzschild am Beet
  const sx = B.x + B.w / 2 + 0.25, sz = B.z - 0.35, sy = gy(sx, sz);
  add(roundedBox(0.05, 0.55, 0.05, 0.015), MAT.wood(0x8a6e50), sx, sy + 0.27, sz);
  add(roundedBox(0.04, 0.2, 0.3, 0.02), MAT.wood(0xd9b48c), sx + 0.03, sy + 0.5, sz).rotation.z = -0.08;
  add(berryGeo, berry, sx + 0.06, sy + 0.5, sz).scale.set(0.01, 0.05, 0.05);
  return { group: g };
}

/* ---------- Sammelmaschine ----------
   built = false: Bauplatz (Pflöcke mit Absperrband, Schild, Bodenmarkierung).
   built = true: „Sammler“ – Pflanzensammler auf Betonplatte: Gehäuse in Creme und Orange, Bürstenwalze vorn,
   Glasbehälter oben (füllt sich), Antenne mit Statuslampe, Kabel zum Generator. Vorn ist +Z. */
export function buildCollector(gy, built) {
  const C = HUT.collector, g = new THREE.Group(), add = adder(g);
  g.position.set(C.x, gy(C.x, C.z), C.z); g.rotation.y = C.rot;
  const wood = MAT.wood(0xb89a78);
  if (!built) {
    const tape = MAT.paint(0xff8a3d, { rough: 0.6, wear: 0.2 }), tapeW = MAT.paint(0xf4f0e4, { rough: 0.6, wear: 0.2 });
    const pts = [[-1.2, -0.85], [1.2, -0.85], [1.2, 0.85], [-1.2, 0.85]];
    for (const [x, z] of pts) {
      add(roundedBox(0.07, 0.8, 0.07, 0.02), wood, x, 0.3, z);
      add(new THREE.ConeGeometry(0.05, 0.1, 6), wood, x, -0.12, z).rotation.x = Math.PI;
    }
    for (let i = 0; i < 4; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % 4];
      for (let k = 0; k < 8; k++) {
        const t0 = k / 8, t1 = (k + 1) / 8, sag = (t) => -Math.sin(t * Math.PI) * 0.06;
        add(tube([[ax + (bx - ax) * t0, 0.6 + sag(t0), az + (bz - az) * t0], [ax + (bx - ax) * t1, 0.6 + sag(t1), az + (bz - az) * t1]], 0.012, 4), k % 2 ? tapeW : tape).castShadow = false;
      }
    }
    // Schild mit Umriss der Maschine
    add(roundedBox(0.06, 0.9, 0.06, 0.02), wood, 1.45, 0.4, 1.05);
    add(roundedBox(0.5, 0.36, 0.04, 0.02), MAT.wood(0xe8d6b8), 1.45, 0.78, 1.08);
    add(extrude([[-0.12, -0.08], [0.12, -0.08], [0.12, 0.04], [0.04, 0.04], [0.04, 0.1], [-0.12, 0.1]], 0.01, 0), tape, 1.45, 0.77, 1.105);
    // ausgelegte Bodenplatten und ein paar Bretter
    for (const [x, z, r] of [[-0.5, -0.3, 0.1], [0.45, 0.2, -0.15]]) add(roundedBox(0.8, 0.06, 0.6, 0.02), MAT.concrete(), x, 0.02, z).rotation.y = r;
    return { group: g };
  }
  const cream = MAT.paint(0xe8e0cc, { rough: 0.45, wear: 0.4 }), orange = MAT.paint(0xff7a2f, { rough: 0.4, wear: 0.5 });
  const dark = MAT.dark(0x2e3640), iron = MAT.metal(0x8a8e94);
  add(roundedBox(2.3, 0.2, 1.7, 0.06), MAT.concrete(), 0, 0.0, 0);
  // Fahrgestell und Gehäuse
  for (const s of [-1, 1]) add(roundedBox(1.5, 0.12, 0.12, 0.03), dark, 0, 0.16, s * 0.45);
  add(roundedBox(1.4, 0.9, 1.0, 0.12), cream, -0.05, 0.68, -0.05);
  add(roundedBox(1.44, 0.14, 1.04, 0.05), orange, -0.05, 0.3, -0.05);
  add(roundedBox(1.44, 0.08, 1.04, 0.03), orange, -0.05, 1.11, -0.05);
  // Lüftungsschlitze und Wartungsklappe an der Seite
  for (let i = 0; i < 5; i++) add(roundedBox(0.03, 0.34, 0.5, 0.012), dark, 0.67, 0.72, -0.05 - 0.2 + i * 0.1).scale.x = 0.6;
  add(roundedBox(0.04, 0.5, 0.36, 0.02), cream, -0.76, 0.7, -0.1);
  add(roundedBox(0.03, 0.04, 0.12, 0.01), iron, -0.79, 0.88, -0.1);
  // Einzug vorn: Haube über der Bürstenwalze
  add(roundedBox(1.5, 0.12, 0.5, 0.05), orange, -0.05, 0.64, 0.62).rotation.x = 0.35;
  for (const s of [-1, 1]) add(roundedBox(0.08, 0.5, 0.5, 0.03), cream, -0.05 + s * 0.72, 0.38, 0.6);
  // Glasbehälter mit Deckel, darin der Füllstand
  add(softCylinder(0.34, 0.08, 0.02, 24), iron, -0.25, 1.17, -0.15);
  add(lathe([[0.3, 0], [0.32, 0.05], [0.32, 0.42], [0.3, 0.46], [0, 0.46]], 24), MAT.glass(0xd8f0ff, 0.25), -0.25, 1.2, -0.15).castShadow = false;
  add(softCylinder(0.34, 0.07, 0.02, 24), orange, -0.25, 1.69, -0.15);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; add(capsule(0.018, 0.5, 6), iron, -0.25 + Math.cos(a) * 0.33, 1.43, -0.15 + Math.sin(a) * 0.33); }
  // Rohr vom Einzug zum Behälter
  add(tube([[0.35, 0.95, 0.35], [0.4, 1.35, 0.1], [0.15, 1.6, -0.1], [-0.05, 1.62, -0.15]], 0.06, 10), dark);
  // Bedienfeld vorn rechts
  add(roundedBox(0.36, 0.26, 0.05, 0.02), dark, 0.38, 0.86, 0.47);
  add(new THREE.PlaneGeometry(0.26, 0.14), MAT.glow(0x6be3a0, 0.8), 0.38, 0.88, 0.5).castShadow = false;
  // Antenne
  add(capsule(0.018, 0.7, 6), iron, 0.5, 1.45, -0.45);
  add(ring(0.06, 0.012, 14), iron, 0.5, 1.5, -0.45);
  // Kabel zum Generator (läuft am Boden nach hinten links)
  add(tube([[-0.75, 0.45, -0.4], [-0.95, 0.15, -0.6], [-1.3, 0.08, -0.8], [-2.0, 0.05, -1.2]], 0.025, 6), MAT.rubber());

  // bewegte Teile (werden nicht gebacken)
  const rotor = new THREE.Group(); rotor.position.set(-0.05, 0.3, 0.78);
  const ra = adder(rotor);
  ra(capsule(0.12, 1.38, 14).rotateZ(Math.PI / 2), dark);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, b = ra(roundedBox(1.3, 0.035, 0.1, 0.012), MAT.paint(0x3d4a56, { rough: 0.8 }), 0, Math.cos(a) * 0.15, Math.sin(a) * 0.15);
    b.rotation.x = -a;
  }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), MAT.glow(0x5dff9a, 3));
  lamp.position.set(0.5, 1.82, -0.45);
  const fill = new THREE.Mesh(lathe([[0, 0], [0.27, 0], [0.28, 0.4], [0, 0.4]], 20), MAT.plant(0x7fa83a));
  fill.position.set(-0.25, 1.23, -0.15); fill.castShadow = false;
  return { group: g, moving: { rotor, lamp, fill } };
}
export const LAMP = { on: () => MAT.glow(0x5dff9a, 3), off: () => MAT.glow(0xff5a3a, 2.2) };

/* ---------- Handelskiste ----------
   Versandkiste aus Holz mit Metallecken und orangem Band, daneben ein Pfosten mit kleinem Bildschirm und
   Leuchtfeuer (die Fracht-Drohne holt die Ware ab). Vorn ist +Z. */
export function buildCrate(gy) {
  const T = HUT.crate, g = new THREE.Group(), add = adder(g);
  g.position.set(T.x, gy(T.x, T.z) - 0.03, T.z); g.rotation.y = T.rot;
  const wood = [MAT.wood(0xc9a77e), MAT.wood(0xb89470)], iron = MAT.metal(0x6f7174), orange = MAT.paint(0xff7a2f, { rough: 0.45, wear: 0.6 });
  const W = 1.15, H = 0.72, D = 0.78;
  add(roundedBox(W + 0.06, 0.08, D + 0.06, 0.02), MAT.wood(0x7d6a58), 0, 0.04, 0);
  for (let i = 0; i < 4; i++) {
    for (const s of [-1, 1]) add(roundedBox(W, 0.16, 0.04, 0.015), wood[(i + (s > 0)) % 2], 0, 0.17 + i * 0.17, s * D / 2);
    for (const s of [-1, 1]) add(roundedBox(0.04, 0.16, D, 0.015), wood[i % 2], s * W / 2, 0.17 + i * 0.17, 0);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(roundedBox(0.08, H + 0.04, 0.08, 0.02), iron, sx * W / 2, H / 2 + 0.08, sz * D / 2);
  add(roundedBox(W + 0.04, 0.12, D + 0.04, 0.02), orange, 0, 0.5, 0);
  // Deckel, leicht offen, mit Griff
  const lid = new THREE.Group(); lid.position.set(0, H + 0.1, -D / 2); lid.rotation.x = -0.12; g.add(lid);
  const la = adder(lid);
  la(roundedBox(W + 0.08, 0.07, D + 0.08, 0.025), wood[0], 0, 0.03, D / 2);
  la(roundedBox(W + 0.1, 0.08, 0.12, 0.02), orange, 0, 0.04, D / 2);
  la(tube([[-0.15, 0.07, D + 0.03], [-0.13, 0.13, D + 0.05], [0.13, 0.13, D + 0.05], [0.15, 0.07, D + 0.03]], 0.014, 6), iron);
  // Ware schaut heraus
  add(capsule(0.07, 0.6, 8).rotateZ(Math.PI / 2), MAT.wood(0x8a5a32), -0.15, H + 0.05, 0.05).rotation.y = 0.3;
  add(new THREE.SphereGeometry(0.09, 10, 8), MAT.ceramic(0xc0233c), 0.28, H + 0.06, 0.1);
  // Pfosten mit Bildschirm und Leuchtfeuer
  add(roundedBox(0.09, 1.5, 0.09, 0.03), MAT.dark(0x3a4550), W / 2 + 0.28, 0.75, -0.15);
  add(roundedBox(0.4, 0.3, 0.07, 0.04), MAT.dark(0x2a323a), W / 2 + 0.28, 1.25, -0.08).rotation.x = -0.2;
  add(extrude(roundRect(0.32, 0.22, 0.03), 0.01, 0), MAT.glow(0xffb26a, 1.1), W / 2 + 0.28, 1.255, -0.035).rotation.x = -0.2;
  add(dome(0.07, 0.08, 14, 0.01), MAT.glow(0xff8a3d, 2.4), W / 2 + 0.28, 1.5, -0.15);
  add(softCylinder(0.085, 0.04, 0.01, 14), iron, W / 2 + 0.28, 1.5, -0.15);
  return { group: g };
}
