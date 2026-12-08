/* Asteroidengürtel von innen (Prompt 08): Steht man auf einem Asteroiden, ziehen ringsum andere Brocken des Gürtels
   über den Himmel – ein Band entlang der Bahnebene, wenige grosse, viele kleine.
   Echte Abstände (Tausende Kilometer) passen nicht in die Sichtweite. Darum stehen die Brocken wie der Himmel um die
   Kamera herum (ohne Parallaxe) in 4–11 km Abstand, so gross, wie sie aus der Ferne wirken (gleicher Sehwinkel).
   Nahe Hügel verdecken sie trotzdem richtig, weil sie in der Tiefe hinter dem nahen Gelände liegen.
   Instanzen: 5 Formen × je bis zu 110 Brocken, ein Zeichenaufruf je Form. Alles aus dem Seed des Gürtels. */
import * as THREE from 'three';
import { rng, mixSeed } from '../core/rng.js';
import { makeNoise } from '../core/noise.js';
import { ECLIPTIC_N } from './daycycle.js';

const FORMS = 5, PER_FORM = 110;

/* Kartoffel-Form: Kugel mit grossen Beulen, Kratern und feinem Rauschen */
function rockGeometry(seed) {
  const g = new THREE.IcosahedronGeometry(1, 4);
  const nz = makeNoise(seed), r = rng(seed);
  const stretch = [r.range(0.75, 1.35), r.range(0.65, 1), r.range(0.7, 1.15)];
  const craters = Array.from({ length: 5 }, () => ({ d: new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize(), s: r.range(0.18, 0.42) }));
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let h = 1 + nz.n3(v.x * 1.3, v.y * 1.3, v.z * 1.3) * 0.28 + nz.n3(v.x * 4, v.y * 4, v.z * 4) * 0.07 + nz.n3(v.x * 11, v.y * 11, v.z * 11) * 0.02;
    for (const c of craters) {
      const q = v.distanceTo(c.d) / c.s;
      if (q < 1.4) h += (q < 1 ? (q * q - 1) * 0.1 : 0) + Math.exp(-(((q - 1) / 0.2) ** 2)) * 0.03;
    }
    p.setXYZ(i, v.x * h * stretch[0], v.y * h * stretch[1], v.z * h * stretch[2]);
  }
  g.computeVertexNormals();
  return g;
}

export function createBeltRocks(scene) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  let meshes = [], key = null;
  const mat = new THREE.MeshStandardMaterial({ color: 0x6a645c, roughness: 0.96, metalness: 0 });
  const q = new THREE.Quaternion(), spin = new THREE.Quaternion();

  function build(belt) {
    for (const m of meshes) { group.remove(m); m.geometry.dispose(); }
    meshes = [];
    const r = rng(mixSeed(belt.seed || 1, 808));
    // Grundrichtungen der Gürtel-Ebene im Himmelsrahmen
    const n = ECLIPTIC_N.clone().normalize();
    const u = new THREE.Vector3(1, 0, 0).cross(n);
    if (u.lengthSq() < 1e-4) u.set(0, 0, 1).cross(n);
    u.normalize();
    const w = new THREE.Vector3().crossVectors(n, u);
    const m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), rq = new THREE.Quaternion(), e = new THREE.Euler();
    const col = new THREE.Color();
    for (let f = 0; f < FORMS; f++) {
      const geo = rockGeometry(mixSeed(belt.seed || 1, 809, f));
      const mesh = new THREE.InstancedMesh(geo, mat, PER_FORM);
      mesh.frustumCulled = false;
      for (let i = 0; i < PER_FORM; i++) {
        const a = r() * Math.PI * 2;
        // Breite des Bandes: die meisten nah an der Ebene, einige weiter draussen
        const g = (r() + r() + r() - 1.5) * 0.16;
        const D = 4500 + r() * 6500;
        pos.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)).addScaledVector(n, g).normalize().multiplyScalar(D);
        // Sehwinkel: Potenzgesetz, wenige grosse Brocken
        const ang = 0.0007 + 0.022 * Math.pow(r(), 7);
        const s = ang * D;
        sc.set(s, s, s);
        rq.setFromEuler(e.set(r() * 6.28, r() * 6.28, r() * 6.28));
        m4.compose(pos, rq, sc);
        mesh.setMatrixAt(i, m4);
        const b = 0.75 + r() * 0.45;
        mesh.setColorAt(i, col.setRGB(b * (0.95 + r() * 0.1), b, b * (0.92 + r() * 0.1)));
      }
      group.add(mesh);
      meshes.push(mesh);
    }
  }

  return {
    /* belt: Gürtel aus dem System, wenn man auf einem seiner Asteroiden steht, sonst null */
    setBelt(belt) {
      group.visible = !!belt;
      if (!belt) return;
      const k = (belt.seed || 1) + ':' + belt.name;
      if (k !== key) { build(belt); key = k; }
    },
    /* rot: Himmelsrahmen → Welt (aus dem Tageszyklus); t: Spielzeit (s) für das langsame Ziehen */
    update(cameraPos, rot, t) {
      if (!group.visible) return;
      group.position.copy(cameraPos);
      spin.setFromAxisAngle(ECLIPTIC_N, t * 0.0015);
      group.quaternion.copy(q.copy(rot).multiply(spin));
    },
  };
}
