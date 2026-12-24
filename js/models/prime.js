/* Dritte Stufe der Maschinen (Prompt 17c): perlweisser Lack, Anthrazit und Gold statt Werkstatt-Farben, dazu je
   Maschine ein eigenes Zusatzteil – Plasmastrahl, Magnetkolben, Schweberinge, Leitstrahl … Eigenes Design.
   Ausserdem das Regal mit den Modul-Kartuschen (Tempo cyan, Ausbeute gold), das an jeder Maschine mit Modulen steht.

   Verwendung in js/models/base.js (buildBuilding): primePaint(), bauen, primeParts(), dann undo(). */
import * as THREE from 'three';
import { roundedBox as rbox, softCylinder, tube, ring, lathe, dome, fuse } from '../render/shapes.js';
import { MAT } from '../render/materials.js';
import { baseMats, adder, flat, grp, box } from './base.js';

/* Farben tauschen: M ist die gemeinsame Material-Liste, undo() stellt sie wieder her */
export function primePaint() {
  const M = baseMats(), pearl = MAT.paint(0xf6f3ec, { rough: 0.24, wear: 0.06 }), gold = MAT.metal(0xe0ac4a), ink = MAT.paint(0x232b35, { rough: 0.3, wear: 0.08 });
  const swap = { concrete: MAT.paint(0xdcdad3, { rough: 0.55, wear: 0.15 }), stone: MAT.paint(0xdcdad3, { rough: 0.55, wear: 0.15 }), white: pearl, cream: pearl, clad: pearl, sheet: pearl,
    orange: gold, yellow: gold, red: ink, blue: ink, green: ink, darkBlue: ink, cladDark: ink, iron: MAT.metal(0x565c66), steel: MAT.metal(0xdfe3e8), deck: MAT.paint(0x39414b, { rough: 0.45, wear: 0.25 }), copper: gold };
  const old = {};
  for (const k in swap) { old[k] = M[k]; M[k] = swap[k]; }
  return () => { for (const k in old) if (old[k]) M[k] = old[k]; else delete M[k]; };
}

const add2 = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
/* leuchtender Ring mit Segmenten, der um etwas kreist oder schwebt (ein Netz) */
function halo(r, thick, segs, paint) {
  const M = baseMats(), g = new THREE.Group(), glow = new THREE.Group(), a = adder(g);
  a(ring(r, thick, 48), paint);
  for (let i = 0; i < segs; i++) { const t = i / segs * Math.PI * 2, m = a(rbox(thick * 3, thick * 3.2, thick * 5, thick * 0.6, 2), i % 2 ? M.dark : M.white, Math.cos(t) * r, 0, Math.sin(t) * r); m.rotation.y = -t; const l = new THREE.Mesh(new THREE.BoxGeometry(thick * 0.5, thick * 1.2, thick * 3)); l.position.set(Math.cos(t) * (r + thick * 1.6), 0, Math.sin(t) * (r + thick * 1.6)); l.rotation.y = -t; glow.add(l); }
  const root = new THREE.Group(); root.add(new THREE.Mesh(fuse(g), MAT.vertex()));
  for (const m of glow.children) m.material = M.dark;
  const lg = fuse(glow); lg.deleteAttribute('color'); root.add(new THREE.Mesh(lg, M.cyan));
  return root;
}

/* Zusatzteile je Maschine; spots = Stellen aus dem Modell, [w, d] = Grundfläche */
const PARTS = {
  /* Plasmastrahl im Turm, zwei Magnetringe fahren an ihm auf und ab */
  bohrer(add, g, moving) {
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 2.75, 14, 1, true).translate(0, 1.7, 0), add2(0xd8fbff, 0.95)), veil = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.3, 2.75, 18, 1, true).translate(0, 1.7, 0), add2(0x3fd0ff, 0.3));
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.46, 28).rotateX(-Math.PI / 2).translate(0, 0.345, 0), baseMats().plasma);
    const b = new THREE.Group(); b.add(core, veil, pool);
    const rings = [halo(0.42, 0.035, 6, MAT.metal(0xe0ac4a)), halo(0.42, 0.035, 6, MAT.metal(0xe0ac4a))], root = new THREE.Group(); root.add(b, ...rings);
    moving.push({ obj: root, fx: true, tick(t, k, dt) {
      b.visible = k > 0.05; const w = k * (0.9 + 0.16 * Math.sin(t * 23) + 0.08 * Math.sin(t * 57)); core.scale.set(w, 1, w); veil.scale.set(w * 1.05, 1, w * 1.05); pool.scale.set(k, 1, k);
      rings.forEach((r, i) => { r.position.y = 1.1 + i * 1.15 + Math.sin(t * 1.4 + i * 1.9) * 0.4 * k; r.rotation.y += dt * k * (i ? -2.2 : 2.2); });
    } });
  },
  /* Glasrohr über dem Bohrkopf, darin ein Magnetkolben */
  pumpe(add, g, moving, [x, y, z]) {
    const M = baseMats(), H = 1.7;
    add(lathe([[0, 0], [0.4, 0], [0.4, 0.08], [0.3, 0.16], [0.28, 0.2], [0, 0.2]], 26), M.white, x, y, z); add(lathe([[0, 0], [0.28, 0], [0.32, 0.05], [0.38, 0.12], [0.24, 0.24], [0, 0.26]], 26), M.white, x, y + H, z);
    flat(add(new THREE.CylinderGeometry(0.24, 0.24, H - 0.1, 26, 1, true), M.glass, x, y + H / 2 + 0.1, z));
    for (let i = 0; i < 4; i++) add(ring(0.262, 0.026, 28), i % 2 ? M.steel : M.orange, x, y + 0.36 + i * 0.38, z);
    for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + 0.4; add(softCylinder(0.022, H, 0.006, 7), M.steel, x + Math.cos(a) * 0.33, y + H / 2, z + Math.sin(a) * 0.33); }
    const p = new THREE.Group(); p.add(new THREE.Mesh(softCylinder(0.2, 0.3, 0.05, 22), M.dark)); const l = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 8, 26).rotateX(Math.PI / 2), M.cyan); p.add(l); p.position.set(x, y + 0.5, z);
    let ph = 0; moving.push({ obj: p, fx: true, tick(t, k, dt) { ph += dt * k * 2.4; const s = Math.sin(ph); p.position.y = y + 0.42 + (0.5 + 0.5 * s * (1.4 - 0.4 * s * s)) * (H - 0.72); } });
  },
  sammler(add, g, moving, top) {
    const h = halo(0.85, 0.03, 8, MAT.metal(0xe0ac4a)); h.position.set(0, top[1] + 0.35, 0);
    moving.push({ obj: h, spin: 0.7, axis: 'y', run: true }, { obj: h, fx: true, seen: true, tick(t, k) { h.position.y = top[1] + 0.35 + Math.sin(t * 1.2) * 0.06 * k; } });
  },
  /* Magnetringe über dem Ofen halten einen Tropfen flüssigen Metalls */
  schmelze(add, g, moving, top) {
    const M = baseMats(), x = -1.2, y = 5.0, z = -1.86, drop = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 3), MAT.glow(0xff8a2c, 3.2)), rs = [0.62, 0.8, 0.98].map((r, i) => { const h = halo(r, 0.035, 6 + i * 2, i === 1 ? M.white : M.orange); return h; }), root = new THREE.Group();
    root.position.set(x, y, z); root.add(drop, ...rs); rs.forEach((h, i) => h.rotation.set(0.3 + i * 0.7, i * 0.9, 0));
    add(lathe([[0.2, 0], [0.34, 0.12], [0.44, 0.34], [0.4, 0.34], [0.28, 0.14], [0, 0.1]], 26), M.orange, x, y - 0.95, z); add(softCylinder(0.24, 0.2, 0.03, 20), M.dark, x, y - 1.02, z);
    moving.push({ obj: root, fx: true, tick(t, k, dt, it) { rs.forEach((h, i) => { h.rotation.x += dt * k * (0.8 - i * 0.3); h.rotation.y += dt * k * (0.5 + i * 0.35); }); const s = (0.55 + 0.45 * (it.prog || 0)) * (0.35 + 0.65 * k); drop.scale.set(s * (1 + 0.06 * Math.sin(t * 5)), s * (1 - 0.06 * Math.sin(t * 5)), s); drop.position.y = Math.sin(t * 1.6) * 0.06 * k; } });
  },
  /* zwei Glassäulen, in denen Leuchtringe aufsteigen */
  raffinerie(add, g, moving) {
    const M = baseMats(), H = 2.7, at = [[-0.1, 1.72], [-0.95, 1.78]], lights = new THREE.InstancedMesh(new THREE.TorusGeometry(0.15, 0.022, 6, 20).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }), 12), c = new THREE.Color(), m = new THREE.Matrix4();
    for (const [x, z] of at) {
      add(softCylinder(0.3, 0.24, 0.04, 24), M.white, x, 0.14, z); add(lathe([[0, 0], [0.24, 0], [0.3, 0.05], [0.28, 0.2], [0.1, 0.32], [0, 0.33]], 24), M.white, x, H, z);
      flat(add(new THREE.CylinderGeometry(0.21, 0.21, H - 0.24, 24, 1, true), M.glass, x, H / 2 + 0.12, z)); for (const y of [0.32, H / 2 + 0.1, H - 0.04]) add(ring(0.225, 0.022, 26), M.orange, x, y, z);
    }
    lights.boundingSphere = new THREE.Sphere(new THREE.Vector3(-0.5, 1.4, 1.75), 2);
    moving.push({ obj: lights, fx: true, tick(t, k) {
      for (let i = 0; i < 12; i++) { const [x, z] = at[i % 2], u = (i / 12 + t * 0.11) % 1, s = Math.sin(u * Math.PI) ** 0.4 * (0.4 + 0.6 * k); m.makeScale(s, 1, s).setPosition(x, 0.36 + u * (H - 0.6), z); lights.setMatrixAt(i, m); lights.setColorAt(i, c.setHSL(0.5 + 0.3 * u + (i % 2) * 0.25, 0.9, 0.6).multiplyScalar(0.3 + 1.6 * k)); }
      lights.instanceMatrix.needsUpdate = true; lights.instanceColor.needsUpdate = true;
    } });
  },
  /* Lichtdach: Leuchtbänder auf den Bögen und ein schwebendes Zahnrad als Zeichen */
  montage(add, g, moving) {
    const W = 5.9, H = 2.6, strips = new THREE.Group();
    for (const z of [-1.98, 0.99 - 0.99, 1.98]) { const pts = []; for (let k = 1; k <= 15; k++) { const a = Math.PI * k / 16; pts.push(new THREE.Vector3(-Math.cos(a) * W / 2 * 1.02, H + 1.0 * Math.sin(a) + 0.15, z)); } strips.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.03, 6), baseMats().cyan)); }
    moving.push({ obj: strips, runLit: true });
    const h = halo(0.5, 0.045, 8, MAT.metal(0xe0ac4a)); h.rotation.x = Math.PI / 2; const s = new THREE.Group(); s.add(h); const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), baseMats().plasma); star.scale.set(1, 1.5, 0.5); s.add(star); s.position.set(0, 4.65, 0);
    add(softCylinder(0.16, 0.12, 0.03, 18), baseMats().dark, 0, 3.72, 0);
    moving.push({ obj: s, fx: true, tick(t, k, dt) { s.rotation.y += dt * (0.2 + 0.7 * k); h.rotation.z += dt * k * 1.2; s.position.y = 4.62 + Math.sin(t * 1.1) * 0.08; star.visible = k > 0.4; } });
  },
  /* drei grosse Ringe kreisen um die ganze Krone */
  veredler(add, g, moving) {
    const rs = [1.75, 1.98, 2.2].map((r, i) => halo(r, 0.04, 8 + i * 4, i === 1 ? baseMats().white : MAT.metal(0xe0ac4a))), root = new THREE.Group(); root.position.set(0, 2.75, 0); root.add(...rs);
    moving.push({ obj: root, fx: true, tick(t, k, dt) { rs.forEach((h, i) => { h.rotation.y += dt * k * (i % 2 ? -0.5 : 0.7); h.rotation.x = Math.sin(t * 0.5 + i * 2.1) * 0.22 * k; h.rotation.z = Math.cos(t * 0.43 + i * 2.1) * 0.22 * k; h.position.y = (i - 1) * 0.16 + Math.sin(t * 0.9 + i) * 0.05; }); } });
  },
  /* Leitstrahl über dem Landefeld und Lichtkranz auf vier Säulen */
  terminal(add, g, moving, [x, , z]) {
    const M = baseMats(), beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.25, 14, 40, 1, true).translate(0, 7, 0), beamMat()), lift = [0, 1, 2].map(() => new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.02, 6, 56).rotateX(Math.PI / 2), M.cyan)), root = new THREE.Group();
    root.position.set(x, 0.3, z); root.add(beam, ...lift);
    moving.push({ obj: root, fx: true, tick(t, k) { root.visible = k > 0.05; beam.material.opacity = 0.16 * k * (0.85 + 0.15 * Math.sin(t * 2.2)); lift.forEach((m, i) => { const u = (t * 0.16 + i / 3) % 1; m.position.y = u * 7; m.scale.setScalar(1.18 - 0.05 * u + (1 - k)); m.visible = u < 0.94; }); } });
    for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + 0.785, px = x + Math.cos(a) * 2.12, pz = z + Math.sin(a) * 2.12; if (pz > 2.3 || px < -2.7) continue; add(softCylinder(0.09, 1.5, 0.03, 14), M.white, px, 0.78, pz); add(ring(0.1, 0.02, 16), M.orange, px, 1.2, pz); flat(add(dome(0.09, 0.14, 14), M.cyan, px, 1.53, pz)); }
  },
  /* Lichtkranz um die Landeplatte und Leitring am Mast */
  ernter(add, g, moving) {
    const h = halo(0.34, 0.03, 6, MAT.metal(0xe0ac4a)); h.position.set(-1.45, 2.9, -1.45); moving.push({ obj: h, spin: -1.4, axis: 'y', run: true });
    const wave = new THREE.Mesh(new THREE.TorusGeometry(1, 0.02, 6, 56).rotateX(Math.PI / 2), baseMats().cyan); wave.position.set(0, 0.32, 0.5);
    moving.push({ obj: wave, fx: true, tick(t, k) { const u = (t * 0.45) % 1; wave.visible = k > 0.3; wave.scale.setScalar(0.3 + u * 0.95); wave.position.y = 0.3 + (1 - u) * 0.05; } });
  },
};
/* Leitstrahl: unten hell, nach oben durchsichtig */
let beamM = null;
function beamMat() {
  if (beamM) return beamM;
  beamM = add2(0x7fe4ff, 0.16);
  beamM.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = position.y / 14.0;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vUp;').replace('#include <opaque_fragment>', 'diffuseColor.a *= pow(1.0 - vUp, 2.0);\n#include <opaque_fragment>'); };
  return beamM;
}
/* Zusatzteile einer Maschine und Zierkante ums Fundament: Goldleiste, Lichtband, Eckleuchten */
export function primeParts(type, g, moving, spots, [w, d], P) {
  const M = baseMats(), add = adder(g), gold = MAT.metal(0xe0ac4a);
  const h = Math.min(0.1, P * 0.3);
  for (const s of [-1, 1]) {
    add(box(w - 0.1, 0.03, 0.02, 0.006), gold, 0, -h, s * (d / 2 + 0.005)); add(box(0.02, 0.03, d - 0.1, 0.006), gold, s * (w / 2 + 0.005), -h, 0);
    flat(add(box(w - 0.7, 0.014, 0.035, 0.005), M.cyan, 0, 0.008, s * (d / 2 - 0.09))); flat(add(box(0.035, 0.014, d - 0.7, 0.005), M.cyan, s * (w / 2 - 0.09), 0.008, 0));
    for (const t of [-1, 1]) { add(softCylinder(0.1, 0.06, 0.02, 16), gold, s * (w / 2 - 0.14), 0.03, t * (d / 2 - 0.14)); flat(add(dome(0.06, 0.05, 14, 0), M.cyan, s * (w / 2 - 0.14), 0.055, t * (d / 2 - 0.14))); }
  }
  PARTS[type]?.(add, g, moving, spots.top || [0, 2, 0]);
}

/* ---------- Module ---------- */
/* freier Platz am Rand der Grundfläche: vorne zuerst (dort kommt kein Band an), dann die Ecken der anderen Seiten */
function freeSpot(solids, w, d) {
  const hit = (x, z, hw, hd) => solids.some((s) => s.top > 0.3 && s.bottom < 0.9 && Math.abs(s.x - x) < hw + Math.max(s.hw, s.rot ? s.hd : 0) + 0.05 && Math.abs(s.z - z) < hd + Math.max(s.hd, s.rot ? s.hw : 0) + 0.05);
  const spots = [];
  for (const k of [0.8, 0.6, -0.6, -0.8, 0.4, -0.4, 0.2, -0.2, 0]) spots.push([k * (w / 2 - 0.2), d / 2 - 0.2, 0]);
  for (const s of [1, -1]) for (const k of [0.75, 0.5, -0.5, -0.75]) spots.push([s * (w / 2 - 0.2), k * (d / 2 - 0.2), s * Math.PI / 2]);
  for (const k of [0.8, -0.8, 0.5, -0.5]) spots.push([k * (w / 2 - 0.2), -(d / 2 - 0.2), Math.PI]);
  return spots.find(([x, z, r]) => { const side = Math.abs(Math.sin(r)) > 0.5; return !hit(x, z, side ? 0.12 : 0.34, side ? 0.34 : 0.12); }) || [w / 2 - 0.42, d / 2 - 0.12, 0];
}
/* Regal mit Kartuschen: oben Tempo (cyan), unten Ausbeute (gold), leere Fächer bleiben dunkel */
export function moduleRack(g, solids, [w, d], mods, y = 0) {
  if (!(mods?.tempo > 0) && !(mods?.ertrag > 0)) return;
  const M = baseMats(), add = adder(g), [x, z, r] = freeSpot(solids, w, d), k = grp(g, x, y, z, r), gold = MAT.metal(0xe0ac4a), amber = MAT.glow(0xffb638, 2.6);
  add(rbox(0.6, 0.05, 0.24, 0.02, 2), M.dark, 0, 0.025, 0, k);
  for (const s of [-1, 1]) add(box(0.045, 0.88, 0.16, 0.012), M.steel, s * 0.27, 0.46, 0, k);
  add(rbox(0.62, 0.07, 0.24, 0.03, 2), M.white, 0, 0.9, 0, k); add(rbox(0.5, 0.74, 0.05, 0.02, 2), M.darkBlue, 0, 0.47, -0.07, k);
  for (const [row, n, core] of [[0.68, mods.tempo || 0, M.cyan], [0.32, mods.ertrag || 0, amber]]) {
    add(box(0.5, 0.025, 0.15, 0.008), M.steel, 0, row - 0.155, 0.01, k);
    for (let i = 0; i < 3; i++) {
      const cx = -0.155 + i * 0.155;
      if (i >= n) { add(softCylinder(0.048, 0.02, 0.006, 12), M.dark, cx, row - 0.135, 0.02, k); continue; }
      flat(add(softCylinder(0.044, 0.2, 0.012, 12), core, cx, row - 0.02, 0.02, k));
      for (const s of [-1, 1]) add(softCylinder(0.055, 0.05, 0.014, 14), s > 0 ? gold : M.steel, cx, row - 0.02 + s * 0.105, 0.02, k);
    }
  }
}
