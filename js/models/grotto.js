/* Kristallhöhle und Cyberkristalle (Prompt 18).
   - cyberGeo/cyberMaterial: Gruppen sechseckiger Kristalle, türkis, von innen leuchtend (heller, wo man durch viel
     Kristall schaut, helle Kanten, feine Adern). Ohne Punktlicht: das Leuchten auf dem Stein ist in die Ecken gebacken.
   - buildGrotto: ein Felsbuckel mit begehbarem Gewölbe. Aussen- und Innenwand sind eine einzige, durchgehende Haut:
     Querschnitte laufen aussen von hinten nach vorn, über die Lippe des Eingangs und innen wieder nach hinten.
     Rauschen macht daraus Fels mit Vorsprüngen; innen dunkler und vom Schein der Kristalle beleuchtet.
   Höhlen-Koordinaten: Eingang bei +Z, Mitte des Gewölbes im Ursprung, y = Höhe über dem Boden der Mitte. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../core/rng.js';
import { finish } from '../world/rocks.js';

const CYAN = [0.1, 0.95, 0.85];

/* ---------- Kristalle ---------- */
/* Ein Kristall: sechseckiges, leicht ungleichmässiges Prisma mit schräger Spitze; along = 0 am Fuss .. 1 an der Spitze */
function crystal(r, len, rad) {
  const n = 6, tipX = (r() - 0.5) * rad * 0.9, tipZ = (r() - 0.5) * rad * 0.9, neck = len * (0.68 + r() * 0.12), ring = [];
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, k = rad * (0.82 + r() * 0.32); ring.push([Math.cos(a) * k, Math.sin(a) * k, neck + (r() - 0.5) * rad * 1.1]); }
  // fac = Lage auf der Fläche (quer 0..1, hoch 0..1 bis zum Hals, 2 an der Spitze): daraus zeichnet das Material helle Kanten
  const pos = [], al = [], fac = [], tri = (...p) => { for (const [q, u, v] of p) { pos.push(...q); al.push(Math.min(1, q[1] / len)); fac.push(u, v); } };
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n], a0 = [a[0] * 1.06, 0, a[1] * 1.06], b0 = [b[0] * 1.06, 0, b[1] * 1.06], a1 = [a[0], a[2], a[1]], b1 = [b[0], b[2], b[1]];
    const A0 = [a0, 0, 0], B0 = [b0, 1, 0], A1 = [a1, 0, 1], B1 = [b1, 1, 1];
    tri(A0, A1, B0); tri(B0, A1, B1); tri(A1, [[tipX, len, tipZ], 0.5, 2], B1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(al, 1));
  g.setAttribute('fac', new THREE.Float32BufferAttribute(fac, 2));
  g.computeVertexNormals();
  return g;
}
/* Kristallgruppe: ein grosser in der Mitte, kleinere fächern aussen herum; Höhe etwa 1.3 m bei Grösse 1 */
export function cyberGeo(seed) {
  const r = rng(seed), list = [], n = r.int(7, 10), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r() * 0.8, k = i === 0 ? 0 : 0.35 + r() * 0.65, len = i === 0 ? 1.3 : (1.15 - k * 0.62) * (0.7 + r() * 0.5);
    const g = crystal(r, len, len * (0.1 + r() * 0.05) + 0.015);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3(Math.cos(a) * k * 0.85, 1, Math.sin(a) * k * 0.85).normalize()));
    list.push(g.translate(Math.cos(a) * k * 0.34, -0.08, Math.sin(a) * k * 0.34));
  }
  const g = mergeGeometries(list); list.forEach((x) => x.dispose());
  return g;
}
export function cyberMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x04474c, roughness: 0.07, metalness: 0, envMapIntensity: 1.7, clearcoat: 1, clearcoatRoughness: 0.05 });
  const U = { uPulse: { value: 1 } };
  m.userData.pulse = U.uPulse;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float along; attribute vec2 fac; varying float vAl; varying vec3 vCp; varying vec2 vFac;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAl = along; vCp = position; vFac = fac;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying float vAl; varying vec3 vCp; varying vec2 vFac; uniform float uPulse;
      float cyH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float cyN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(cyH(i), cyH(i + vec3(1,0,0)), f.x), mix(cyH(i + vec3(0,1,0)), cyH(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(cyH(i + vec3(0,0,1)), cyH(i + vec3(1,0,1)), f.x), mix(cyH(i + vec3(0,1,1)), cyH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
          // Blick wandert in den Kristall hinein: Schlieren und Sprünge liegen tiefer und verschieben sich mit dem Winkel
          vec3 q = vCp + normal * 0.05 * facing;
          float cloud = cyN(q * vec3(9.0, 3.5, 9.0)), fine = cyN(q * vec3(34.0, 9.0, 34.0));
          float crack = smoothstep(0.035, 0.0, abs(cyN(q * vec3(8.0, 13.0, 8.0) + 7.0) - 0.5)) * smoothstep(0.55, 0.8, cyN(q * 5.0 + 3.0));
          float milk = (1.0 - vAl) * (1.0 - vAl);                                 // unten milchig und hell, zur Spitze hin klar und dunkel
          float core = pow(facing, 1.4) * (0.16 + 0.8 * milk) * (0.35 + 0.9 * cloud) + 0.10 * smoothstep(0.55, 0.8, cloud) * fine;
          float w = max(fwidth(vFac.x), 0.012), h = max(fwidth(vFac.y), 0.012);
          float edge = max(smoothstep(0.03 + w, 0.0, min(vFac.x, 1.0 - vFac.x)), smoothstep(0.03 + h, 0.0, abs(vFac.y - 1.0)));
          float tip = smoothstep(1.2, 2.0, vFac.y);
          totalEmissiveRadiance += (vec3(0.01, 0.62, 0.58) * core + vec3(0.25, 1.0, 0.92) * (crack * 0.22 + pow(1.0 - vAl, 7.0) * 0.5 + tip * 0.10) + vec3(0.55, 1.0, 0.95) * edge * 0.20) * uPulse; }`);
  };
  return m;
}

/* ---------- Höhle ---------- */
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const MOUTH = 8.2, BACK = -8.4;
/* Innenmass bei z: halbe Breite und Höhe des Gewölbes */
const inner = (z) => {
  const t = Math.max(0, 1 - ((z + 0.6) / (z > -0.6 ? 9.4 : 7.8)) ** 2), room = Math.sqrt(t);
  return { w: Math.max(0.02, z > 3 ? 1.95 + (5.0 * room - 1.95) * (1 - sm(3, 6.6, z)) : 5.0 * room), h: Math.max(0.02, z > 2.5 ? 2.95 + (4.9 * room - 2.95) * (1 - sm(2.5, 6.4, z)) : 4.9 * room) };
};

/* look = rocks.look() (Farben des Planeten), nz = Rauschen des Geländes, gy(x, z) = Boden relativ zur Mitte
   → { shell, floor } Geometrien, walls = feste Kästen [x, z, hw, hd, unten, oben], beds = Plätze für Kristalle
   [{ x, z, s, rot, mine }], high = Kristalle an Wand und Decke [{ x, y, z, dir, s }] */
export function buildGrotto(look, nz, seed, gy) {
  const r = rng(seed), P = look.P, off = r.range(0, 60), V = new THREE.Vector3();
  // Plätze für Kristalle: am Rand der Kammer (abbaubar) und an Wänden und Decke (Schmuck)
  const beds = [], high = [];
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? 1 : -1, z = 2.6 - Math.floor(i / 2) * 2.25, m = inner(z);
    if (i === 8) beds.push({ x: 0.3, z: -6.3, s: 1.35, rot: r() * 6.28, mine: true });
    else beds.push({ x: side * (m.w - 0.85 - r() * 0.4), z: z + (r() - 0.5) * 0.7, s: 0.75 + r() * 0.5, rot: r() * 6.28, mine: true });
  }
  for (let i = 0; i < 13; i++) {
    const z = 3.6 - i * 0.82, a = 0.55 + ((i * 0.618) % 1) * 2.05, m = inner(z);
    high.push({ x: Math.cos(a) * m.w * 0.97, y: Math.sin(a) * m.h * 0.97, z, dir: [-Math.cos(a), -Math.sin(a), (r() - 0.5) * 0.5], s: 0.55 + r() * 0.75 });
  }
  /* Schein der Kristalle an einem Punkt mit Normale: 0..1 */
  const lit = (x, y, z, nx, ny, nzz) => {
    let e = 0;
    for (const [a, b, c, k] of lamps) { const dx = a - x, dy = b - y, dz = c - z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) || 1; e += k * Math.max(0, 0.1 + 0.9 * (nx * dx + ny * dy + nzz * dz) / d) / (0.35 + d2 * 1.15); }
    return Math.min(1, e * 0.4);
  };

  // Haut: Reihen von aussen hinten über die Lippe nach innen hinten
  const rows = [], NO = 30, NL = 9, NI = 46, NA = 84;
  for (let i = 0; i <= NO; i++) {                                            // aussen: hinten → vorn
    const z = -11.6 + (MOUTH + 0.2 + 11.6) * (i / NO), t = Math.sqrt(Math.max(0, 1 - ((z + 1.4) / (z > -1.4 ? 14.5 : 10.2)) ** 2));
    rows.push({ z, w: 9.1 * t + 0.05, h: 7.0 * t + 0.05, amp: 1, out: 1 });
  }
  const o = rows[NO], im = inner(MOUTH);
  for (let i = 1; i < NL; i++) { const a = i / NL * Math.PI, k = (1 - Math.cos(a)) / 2; rows.push({ z: o.z + Math.sin(a) * 1.1, w: o.w + (im.w - o.w) * k, h: o.h + (im.h - o.h) * k, amp: 1 - k * 0.72, out: 1 - k }); }
  for (let i = 0; i <= NI; i++) { const z = MOUTH + (BACK - MOUTH) * (i / NI), m = inner(z); rows.push({ z, w: m.w, h: m.h, amp: 0.28, out: 0 }); }

  /* Punkt der Haut im Querschnitt R beim Winkel (c, s): Grundform plus Fels (aussen Vorsprünge und Schichten,
     innen Nischen und Rippen, die nur nach aussen gehen, damit nichts in den begehbaren Raum ragt) */
  function skin(R, c, s) {
    // unten senkrecht in den Boden statt eingezogen
    let x = Math.sign(c) * Math.pow(Math.abs(c), R.out > 0.5 ? 0.75 : 0.8) * R.w, y = s >= 0 ? Math.pow(s, 0.9) * R.h : s * 9, z = R.z;
    const f = 0.17, n = nz.n3(x * f + off, y * f, z * f) + nz.n3(x * 0.45, y * 0.45 + off, z * 0.45) * 0.55 + nz.n3(x * 1.3 + off, y * 1.3, z * 1.3) * 0.2;
    const lay = Math.sin(y * 2.3 + nz.n3(x * 0.2, off, z * 0.2) * 3) * 0.28 * R.out;
    const rib = (1 - Math.abs(nz.n3(x * 0.55, y * 0.55 + off, z * 0.55))) ** 2 * 0.75 + (1 - Math.abs(nz.n3(x * 1.5 + off, y * 1.1, z * 1.5))) ** 3 * 0.32;
    V.set(c, Math.max(0, s) * 0.9, R.out > 0.5 ? (z > 0 ? 0.35 : -0.35) : 0).normalize();
    const d = (n * 1.5 + lay) * R.amp * (y < 0 ? 0.5 : 1) * R.out + (R.out > 0.5 ? 0.15 : 0) + (1 - R.out) * (1.05 - rib) * (0.4 + 0.6 * sm(MOUTH, 5, z));
    const shut = R.out > 0.5 ? 1 : sm(0.02, 2.2, R.w);          // hinten läuft das Gewölbe zu: dort darf nichts auseinanderrücken
    x += V.x * d * shut; y += V.y * d * shut; z += V.z * d * R.out;
    return [x, y, z];
  }
  // Kristalle an Wand und Decke sitzen mit dem Fuss im Fels
  for (const q of high) { const m = inner(q.z), [x, y] = skin({ z: q.z, w: m.w, h: m.h, amp: 0.28, out: 0 }, -q.dir[0], -q.dir[1]); q.x = x - q.dir[0] * 0.12; q.y = y - q.dir[1] * 0.12; }

  const lamps = [...beds.map((b) => [b.x, gy(b.x, b.z) + 0.6 * b.s, b.z, b.s * 1.5]), ...high.map((q) => [q.x + q.dir[0] * 0.4, q.y + q.dir[1] * 0.4, q.z, q.s])];

  const nA = NA + 1, pos = new Float32Array(rows.length * nA * 3), idx = [];
  rows.forEach((R, i) => {
    for (let j = 0; j <= NA; j++) {
      const a = -0.16 + (Math.PI + 0.32) * j / NA, c = Math.cos(a), s = Math.sin(a);
      const [x, y, z] = skin(R, c, s);
      const k = (i * nA + j) * 3; pos[k] = x; pos[k + 1] = y + gy(x, z) * (y < 1 ? 1 : Math.max(0, 1 - (y - 1) / 3)); pos[k + 2] = z;
    }
  });
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < NA; j++) { const a = i * nA + j, b = a + nA; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  let shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.BufferAttribute(pos, 3)); shell.setIndex(idx); shell.computeVertexNormals();
  const rowOf = new Float32Array(rows.length * nA); rows.forEach((R, i) => { for (let j = 0; j <= NA; j++) rowOf[i * nA + j] = R.out; });
  // Farbe: aussen Fels des Planeten, innen dunkel; Schein der Kristalle als Leuchten
  let v = 0;
  const colorAt = (x, y, z, nx, ny, nzz) => {
    const k = rowOf[v], n = 0.86 + 0.28 * nz.n3(x * 0.6, y * 0.6 + 9, z * 0.6), deep = (1 - k) * sm(MOUTH + 1, 1.5, z), base = P.base.map((q) => q * n * (1 - 0.8 * deep));
    const e = (1 - k) * lit(x, y, z, nx, ny, nzz);
    // leuchtende Stellen brauchen die Farbe des Scheins (das Material nimmt die Eckenfarbe fürs Leuchten)
    return base.map((q, i) => q + (CYAN[i] * 0.16 - q) * Math.min(1, e * 1.1));
  };
  shell = finish(shell, colorAt, (x, y, z, nx, ny, nzz) => { const k = 1 - rowOf[v++]; return k * lit(x, y, z, nx, ny, nzz); });

  // Boden der Höhle: folgt dem Gelände, dunkler Fels mit Schein
  const fg = new THREE.PlaneGeometry(13, 21, 40, 60).rotateX(-Math.PI / 2).translate(0, 0, 0.6), fp = fg.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), z = fp.getZ(i), m = z > MOUTH ? { w: 2.4 + (z - MOUTH) * 0.4 } : inner(z), edge = sm(m.w + 1.6, m.w + 0.2, Math.abs(x)) * sm(11.1, 8.6, z);
    fp.setY(i, gy(x, z) - 0.35 + 0.41 * edge + (nz.n3(x * 0.9 + off, 3, z * 0.9) * 0.08 + nz.n3(x * 2.6, off, z * 2.6) * 0.03) * edge);
  }
  fg.computeVertexNormals();
  const floor = finish(fg, (x, y, z, nx, ny, nzz) => { const deep = sm(MOUTH + 1.5, 3, z), n = 0.8 + 0.3 * nz.n3(x * 1.1, 5, z * 1.1), e = lit(x, y, z, nx, ny, nzz) * deep; return P.base.map((q, i) => { const b = q * n * (1 - 0.68 * deep) * 0.85; return b + (CYAN[i] * 0.16 - b) * Math.min(1, e * 1.6); }); },
    (x, y, z, nx, ny, nzz) => lit(x, y, z, nx, ny, nzz) * sm(MOUTH + 1.5, 3, z));

  // feste Kästen: Wände in Scheiben, Rückwand, Decke
  const walls = [];
  for (let z = BACK + 0.9; z < MOUTH + 0.6; z += 1.5) {
    const m = inner(Math.min(MOUTH, z)), oz = Math.sqrt(Math.max(0, 1 - ((z + 1.4) / (z > -1.4 ? 14.5 : 10.2)) ** 2)), ow = 9.1 * oz, top = 7.0 * oz, in0 = Math.max(0, m.w - 0.45);
    for (const s of [-1, 1]) walls.push([s * (in0 + ow) / 2, z, (ow - in0) / 2, 0.76, -2, top * 0.75]);
    walls.push([0, z, in0 + 0.2, 0.76, m.h * 0.86, top * 0.98]);
  }
  walls.push([0, BACK - 1.0, 5.6, 1.4, -2, 4.6]);
  return { shell, floor, walls, beds, high, mouth: MOUTH };
}
