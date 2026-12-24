/* Pflanzen für Felder und Gewächshäuser (Prompt 17c): je Feldfrucht (js/player/crops.js) eine Form, die für alle
   Pflanzen dieser Art als Instanzen gezeichnet wird – ein Zeichenaufruf je Art, egal wie viele Felder.
   Eigenes Design, alles aus Ecken-Farben, Zufall aus festem Seed. Zwei Detailstufen: far = einfache Form für die Ferne.

   Wachstum steckt in Ecken und Instanzen:
   - aPivot (vec3)  Ansatz der Frucht; Früchte wachsen dort aus dem Nichts heran
   - aFx (vec4)     x = Frucht (0/1), y = Glanz, z = Leuchten, w = verfärbt sich beim Reifen (Korn wird golden)
   - aGrow (vec2)   je Instanz: Grösse der Früchte 0..1, Reife 0..1 (Farbe von grün nach voll)
   Die Grösse der ganzen Pflanze kommt aus der Matrix der Instanz (js/world/farm.js). */
import * as THREE from 'three';
import { rng } from '../core/rng.js';
import { matteFoliage } from '../render/foliage.js';

const C = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

/* ---------- Bausteine: sammeln Dreiecke mit Farbe, Ansatz und Wirkung ---------- */
function plant(build, far) {
  const pos = [], nor = [], col = [], piv = [], fx = [], idx = [];
  let pivot = null, eff = [0, 0, 0, 0];
  const vert = (p, n, c) => { pos.push(...p); nor.push(...n); col.push(...c); piv.push(...(pivot || p)); fx.push(...eff); return pos.length / 3 - 1; };
  const api = {
    /* Frucht mit Ansatz at: alles in fn() wächst von dort aus */
    fruit(at, o, fn) { pivot = at; eff = [1, o.gloss ?? 0.4, o.glow ?? 0, 0]; fn(); pivot = null; eff = [0, 0, 0, 0]; },
    /* Teile mit Glanz, Leuchten oder Verfärbung */
    part(o, fn) { eff = [0, o.gloss ?? 0, o.glow ?? 0, o.turn ?? 0]; fn(); eff = [0, 0, 0, 0]; },
    /* Blatt: Ansatz p, Richtung a (um die Hochachse), Anstieg e, Länge, Breite; bend = wie weit es sich neigt,
       fold = Rinne in der Mitte, w(t) = Umriss, c0/c1 = Farbe am Ansatz und an der Spitze */
    leaf(p, a, e, len, wid, bend, fold, c0, c1, full = 4, w = (t) => Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)) ** 0.75) {
      const ca = Math.cos(a), sa = Math.sin(a), rows = [], seg = far ? Math.min(2, full) : full;
      let r = 0, y = 0, ang = e;
      for (let i = 0; i <= seg; i++) {
        const t = i / seg, hw = Math.max(0.0015, w(t) * wid / 2), c = mix(c0, c1, t), up = [-Math.sin(ang) * ca, Math.cos(ang), -Math.sin(ang) * sa];
        const mid = [p[0] + ca * r, p[1] + y - hw * fold, p[2] + sa * r], out = [];
        for (const s of [-1, 0, 1]) {
          const q = s ? [mid[0] - sa * hw * s, p[1] + y + hw * fold * 0.4, mid[2] + ca * hw * s] : mid;
          const n = [up[0] + sa * s * fold * 0.9, up[1], up[2] - ca * s * fold * 0.9], l = Math.hypot(...n);
          out.push(vert(q, [n[0] / l, n[1] / l, n[2] / l], s ? c : mix(c, [0.75, 0.8, 0.5], 0.14)));
        }
        rows.push(out);
        r += Math.cos(ang) * len / seg; y += Math.sin(ang) * len / seg; ang -= bend / seg;
      }
      for (let i = 0; i < seg; i++) for (let k = 0; k < 2; k++) { const [A, B] = [rows[i], rows[i + 1]]; idx.push(A[k], A[k + 1], B[k], A[k + 1], B[k + 1], B[k]); }
      return [p[0] + ca * r, p[1] + y, p[2] + sa * r];
    },
    /* Stängel durch Punkte, unten r0, oben r1 dick */
    stem(pts, r0, r1, c0, c1, full = 5) {
      const sides = far ? 3 : full;
      const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q))), n = far ? 2 : Math.max(3, pts.length * 2), fr = curve.computeFrenetFrames(n, false), rows = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, q = curve.getPointAt(t), rr = r0 + (r1 - r0) * t, c = mix(c0, c1, t), out = [];
        for (let k = 0; k < sides; k++) {
          const a = k / sides * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), N = fr.normals[i], B = fr.binormals[i];
          const v = [N.x * x + B.x * z, N.y * x + B.y * z, N.z * x + B.z * z];
          out.push(vert([q.x + v[0] * rr, q.y + v[1] * rr, q.z + v[2] * rr], v, c));
        }
        rows.push(out);
      }
      for (let i = 0; i < n; i++) for (let k = 0; k < sides; k++) { const m = (k + 1) % sides; idx.push(rows[i][k], rows[i][m], rows[i + 1][k], rows[i + 1][k], rows[i][m], rows[i + 1][m]); }
      return curve;
    },
    /* fertige Form (Kugel, Kelch …) mit Farbe je Ecke: colour(x, y, z) in Form-Koordinaten */
    shape(geo, m, colour) {
      const g = geo.index ? geo : geo, P = g.attributes.position, N = g.attributes.normal, nm = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3(), n = new THREE.Vector3(), base = pos.length / 3;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i); const c = typeof colour === 'function' ? colour(v.x, v.y, v.z) : colour;
        v.applyMatrix4(m); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        vert([v.x, v.y, v.z], [n.x, n.y, n.z], c);
      }
      if (g.index) for (const k of g.index.array) idx.push(base + k); else for (let i = 0; i < P.count; i++) idx.push(base + i);
    },
  };
  build(api);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aPivot', new THREE.Float32BufferAttribute(piv, 3));
  g.setAttribute('aFx', new THREE.Float32BufferAttribute(fx, 4));
  g.setIndex(idx);
  return g;
}
const at = (x, y, z, s = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
const TAU = Math.PI * 2;

/* ---------- Die sechs Arten (Höhe und Breite in Metern, ausgewachsen) ---------- */
const SPECIES = {
  /* niedriger, dichter Strauch mit Trauben roter Beeren */
  beeren: (far) => plant((p) => {
    const R = rng(4201), dark = C(0x325f22), light = C(0x6a9a38), wood = C(0x5a4028), red = C(0xb01226), berry = far ? new THREE.OctahedronGeometry(1.25) : new THREE.SphereGeometry(1, 7, 5), N = far ? 6 : 9;
    for (let i = 0; i < N; i++) {
      const a = i / N * TAU + R() * 0.5, lean = 0.16 + R() * 0.2, h = 0.36 + R() * 0.2, tip = [Math.cos(a) * lean, h, Math.sin(a) * lean];
      p.stem([[Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03], [tip[0] * 0.45, h * 0.55, tip[2] * 0.45], tip], 0.013, 0.006, wood, light, 4);
      for (let k = 0; k < (far ? 3 : 6); k++) {
        const u = 0.3 + k * (far ? 0.28 : 0.14), b = a + (k % 2 ? 1 : -1) * (0.7 + R() * 0.7), q = [tip[0] * u, h * (0.12 + u * 0.88), tip[2] * u];
        p.leaf(q, b, 0.55 - k * 0.05 + R() * 0.3, (far ? 0.21 : 0.16) + R() * 0.06, (far ? 0.17 : 0.12) + R() * 0.03, 0.9, 0.35, dark, mix(dark, light, 0.5 + R() * 0.5), 3);
      }
      p.leaf(tip, a + R(), 1.0, 0.13, 0.09, 0.6, 0.35, light, mul(light, 1.25), 3);
      if (i % 2 === 0 || i === 3) {
        const q = [tip[0] * 1.12, h * 0.74, tip[2] * 1.12];
        p.fruit(q, { gloss: 0.8 }, () => { for (let k = 0; k < (far ? 3 : 5); k++) { const o = [(R() - 0.5) * 0.07, -0.012 - k * 0.019, (R() - 0.5) * 0.07]; p.shape(berry, at(q[0] + o[0], q[1] + o[1], q[2] + o[2], (far ? 0.034 : 0.027) + R() * 0.006), (x, y) => mix(red, [1, 0.35, 0.3], Math.max(0, y) * 0.35)); } });
      }
    }
  }, far),
  /* Büschel hoher Halme, schwere Ähren mit Grannen; wird beim Reifen ganz golden */
  korn: (far) => plant((p) => {
    const R = rng(4202), green = C(0x5c8a34), pale = C(0x8fb050), ear = C(0xf6bf48), husk = C(0xb87a1c);
    // Ähre: schlanke Form mit abgesetzten Körner-Reihen
    const spike = new THREE.CylinderGeometry(1, 1, 1, far ? 3 : 5, far ? 2 : 7, true).translate(0, 0.5, 0), P = spike.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i), a = Math.atan2(P.getZ(i), P.getX(i)), row = Math.round(y * 7), r = 0.021 * Math.sin(Math.PI * Math.min(1, y * 0.86 + 0.1)) ** 0.6 * (far ? 1.25 : row % 2 ? 1.18 : 0.76) * (1 + 0.12 * Math.cos(a * 3 + row));
      P.setXYZ(i, Math.cos(a) * r, y * 0.17, Math.sin(a) * r);
    }
    spike.computeVertexNormals();
    for (let i = 0; i < (far ? 7 : 12); i++) {
      const a = i * 2.4, r = 0.05 + 0.055 * Math.sqrt(i) + R() * 0.03, h = 0.76 + R() * 0.26, lx = Math.cos(a), lz = Math.sin(a), lean = 0.03 + R() * 0.09;
      const b = [lx * r, 0, lz * r], top = [lx * (r + lean), h, lz * (r + lean)];
      p.part({ turn: 1 }, () => {
        p.stem([b, [lx * (r + lean * 0.3), h * 0.55, lz * (r + lean * 0.3)], top], 0.0085, 0.006, green, pale, 3);
        for (let k = 0; k < (far ? 1 : 2); k++) p.leaf([lx * (r + lean * 0.3 * k), h * (0.2 + k * 0.26), lz * (r + lean * 0.3 * k)], a + k * 2.6 + R() * 2, 1.2, 0.36 + R() * 0.1, 0.032, 1.8, 0.25, green, pale, 4, (t) => (1 - t) ** 0.6);
      });
      const t = 0.22 + R() * 0.35, dx = lx * Math.sin(t), dy = Math.cos(t), dz = lz * Math.sin(t);
      p.fruit(top, { gloss: 0.2 }, () => {
        p.shape(spike, at(...top, 1, lz * t, 0, -lx * t), (x, y) => mix(husk, ear, Math.hypot(x, 0) * 18 + (Math.round(y / 0.0243) % 2 ? 0.75 : 0.1)));
        for (let s = 0; s < (far ? 0 : 4); s++) p.leaf([top[0] + dx * 0.14, top[1] + dy * 0.14, top[2] + dz * 0.14], s / 4 * TAU + i, 1.25, 0.13, 0.004, 0.2, 0, ear, mul(ear, 1.2), 1, () => 1);
      });
    }
  }, far),
  /* Ranken am Boden, breite gelappte Blätter, zwei gestreifte Melonen */
  melone: (far) => plant((p) => {
    const R = rng(4203), dark = C(0x2f5f3a), light = C(0x6b9a4a), vine = C(0x5d7a38), rind = C(0x12665f), stripe = C(0x62d8c0), ball = new THREE.SphereGeometry(1, far ? 9 : 18, far ? 6 : 12), N = far ? 4 : 5;
    const lobes = (t) => Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)) ** 0.5 * (1 + 0.16 * Math.sin(t * 15));
    for (let i = 0; i < N; i++) {
      const a = i / N * TAU + R() * 0.5, L = 0.3 + R() * 0.12, pts = [[0, 0.02, 0]];
      for (let k = 1; k <= 3; k++) pts.push([Math.cos(a + k * 0.16) * L * k / 3, 0.035 + 0.03 * Math.sin(k * 2), Math.sin(a + k * 0.16) * L * k / 3]);
      p.stem(pts, 0.012, 0.006, vine, light, 4);
      for (let k = 1; k <= 3; k++) {
        const q = pts[k], b = a + (k % 2 ? 1.1 : -1.1) + (R() - 0.5) * 0.6, h = 0.13 + R() * 0.12, t = [q[0] + Math.cos(b) * 0.05, h, q[2] + Math.sin(b) * 0.05];
        p.stem([q, [(q[0] + t[0]) / 2, h * 0.7, (q[2] + t[2]) / 2], t], 0.006, 0.005, vine, light, 3);
        p.leaf(t, b, 0.35, 0.24 + R() * 0.07, 0.25 + R() * 0.05, 0.9, 0.16, dark, mix(dark, light, 0.6 + R() * 0.4), 6, lobes);
      }
    }
    for (const [x, z, s, ry] of [[0.17, 0.12, 0.135, 0.5], [-0.17, -0.09, 0.115, 2.2]]) {
      p.fruit([x * 0.8, 0.02, z * 0.8], { gloss: 0.75 }, () => p.shape(ball, at(x, s * 0.9, z, [s * 1.12, s * 0.94, s], 0, ry, 0.12), (px, py, pz) => {
        const g = Math.atan2(pz, py) * 7 + Math.sin(px * 9) * 0.55, k = Math.max(0, Math.cos(g)) ** 1.5; return mix(rind, stripe, k * (1 - Math.abs(px) * 0.4));
      }));
    }
  }, far),
  /* Rosette aus breiten Blättern, darüber nickende Kelche mit leuchtendem Saft */
  leuchtsaft: (far) => plant((p) => {
    const R = rng(4204), N = far ? 6 : 9, dark = C(0x1f4a3e), light = C(0x4f8a62), petal = C(0x2f9e86), glow = C(0x3cf0a8), prof = [[0.004, 0], [0.028, 0.012], [0.046, 0.045], [0.043, 0.082], [0.062, 0.112]];
    for (let i = 0; i < N; i++) p.leaf([0, 0.01, 0], i / N * TAU + R() * 0.3, 0.75 - (i % 3) * 0.2, 0.32 + R() * 0.08, 0.13, 1.25, 0.3, dark, mix(dark, light, 0.7 + R() * 0.3), 5);
    const cup = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)).filter((v, i) => !far || i % 2 === 0), far ? 5 : 15), sap = new THREE.SphereGeometry(1, far ? 5 : 10, far ? 3 : 6), P = cup.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.3 * (y / 0.112) ** 2 * Math.cos(Math.atan2(z, x) * 5); P.setXYZ(i, x * k, y + (k - 1) * 0.05, z * k); }
    cup.computeVertexNormals();
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * TAU + 0.4 + R() * 0.4, h = 0.4 + R() * 0.2, r = 0.11 + R() * 0.07, tip = [Math.cos(a) * r, h, Math.sin(a) * r];
      p.stem([[0, 0, 0], [tip[0] * 0.25, h * 0.6, tip[2] * 0.25], [tip[0] * 0.75, h * 1.05, tip[2] * 0.75], tip], 0.011, 0.006, dark, light, 4);
      p.fruit(tip, { gloss: 0.5, glow: 0.16 }, () => p.shape(cup, at(...tip, 1.15, Math.sin(a) * 1.15, 0, -Math.cos(a) * 1.15), (x, y) => mix(petal, mix(glow, [0.9, 1, 0.75], 0.25), (y / 0.112) ** 1.5 * 0.85)));
      const o = [tip[0] + Math.cos(a) * 0.062, tip[1] + 0.035, tip[2] + Math.sin(a) * 0.062];
      p.fruit(tip, { gloss: 0.9, glow: 1.6 }, () => p.shape(sap, at(...o, 0.03), glow));
    }
  }, far),
  /* schmale, grasartige Blätter und sternförmige violette Blüten mit glühenden Fäden */
  safran: (far) => plant((p) => {
    const R = rng(4205), dark = C(0x2c5638), light = C(0x6f9c58), viol = C(0x6a35c8), pale = C(0xb48cf0), thread = C(0xff8a1c);
    for (let i = 0; i < (far ? 9 : 20); i++) p.leaf([Math.cos(i * 2.4) * 0.05, 0, Math.sin(i * 2.4) * 0.05], i * 2.4, 1.25 - R() * 0.35, 0.36 + R() * 0.14, far ? 0.034 : 0.017, 1.3, 0.3, dark, light, 4, (t) => (1 - t * 0.85) ** 0.7);
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * TAU + 0.6, r = 0.07 + R() * 0.06, h = 0.3 + R() * 0.12, tip = [Math.cos(a) * r, h, Math.sin(a) * r];
      p.stem([[tip[0] * 0.3, 0, tip[2] * 0.3], [tip[0] * 0.7, h * 0.6, tip[2] * 0.7], tip], 0.008, 0.007, dark, pale, 4);
      p.fruit(tip, { gloss: 0.35, glow: 0.06 }, () => { for (let k = 0; k < 6; k += far ? 2 : 1) p.leaf(tip, k / 6 * TAU + i, k % 2 ? 1.0 : 0.72, 0.145, far ? 0.1 : 0.062, 0.55, 0.3, pale, viol, 4); });
      p.fruit(tip, { gloss: 0.3, glow: 1.4 }, () => { for (let k = 0; k < 3; k++) p.leaf([tip[0], tip[1] + 0.02, tip[2]], k / 3 * TAU + i + 0.5, 1.2, 0.12, 0.013, 0.9, 0, thread, mul(thread, 1.1), 3, () => 1); });
    }
  }, far),
  /* fleischige blaugrüne Blätter um eine Gruppe wachsender Kristalle */
  kristall: (far) => plant((p) => {
    const R = rng(4206), dark = C(0x1d4450), light = C(0x4b8c98), deep = C(0x2a4fd0), tipC = C(0xb8d4ff);
    for (let i = 0; i < 10; i += far ? 2 : 1) p.leaf([0, 0.005, 0], i / 10 * TAU + R() * 0.3, 0.95 - (i % 2) * 0.45, 0.24 + R() * 0.08, 0.1, 1.0, 0.45, dark, mix(dark, light, 0.8), 4);
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * TAU, c = i === 0, lean = c ? 0 : 0.3 + R() * 0.35, h = c ? 0.42 : 0.2 + R() * 0.14, r = c ? 0.05 : 0.03 + R() * 0.012;
      const prism = new THREE.CylinderGeometry(r * 0.92, r * 0.72, h * 0.78, 6, 1).translate(0, h * 0.39, 0), cap = new THREE.ConeGeometry(r * 0.92, h * 0.24, 6, 1).translate(0, h * 0.9, 0);
      const b = [Math.cos(a) * (c ? 0 : 0.045), 0.04, Math.sin(a) * (c ? 0 : 0.045)], m = at(...b, 1, Math.sin(a) * lean, 0, -Math.cos(a) * lean);
      p.fruit(b, { gloss: 1, glow: 0.35 }, () => { for (const g of [prism, cap]) p.shape(g.toNonIndexed(), m, (x, y) => mix(deep, tipC, Math.max(0, y / h) ** 1.4)); });
    }
  }, far),
};
const geos = {};
export const cropGeometry = (id, far = false) => geos[id + far] || (geos[id + far] = SPECIES[id](far));
/* Wuchs auf dem Feld: s = Grösse, per = Pflanzen je Pflanzplatz, gap = ihr Abstand (m) */
export const CROP_FIELD = { beeren: { s: 1.05, per: 1, gap: 0 }, korn: { s: 1, per: 3, gap: 0.2 }, melone: { s: 1.05, per: 1, gap: 0 }, leuchtsaft: { s: 1.05, per: 1, gap: 0 }, safran: { s: 1.0, per: 2, gap: 0.17 }, kristall: { s: 1.35, per: 1, gap: 0 } };

/* ---------- Material ---------- */
export const CROP_U = { time: { value: 0 }, glow: { value: 0.5 } };
const HEAD = `attribute vec3 aPivot; attribute vec4 aFx; attribute vec2 aGrow; uniform float uTime; varying vec3 vCropFx; varying float vRipe;`;
const BODY = `
  float cropG = mix(1.0, max(0.0, aGrow.x), aFx.x);
  transformed = aPivot + (transformed - aPivot) * cropG;`;
let mat = null, depth = null;
/* ein Material für alle Arten */
export function cropMaterial() {
  if (mat) return mat;
  mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = CROP_U.time; sh.uniforms.uCropGlow = CROP_U.glow;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${BODY}
        vCropFx = vec3(aFx.y * aFx.x, aFx.z * cropG, max(aFx.x, aFx.w)); vRipe = aGrow.y;
        #ifdef USE_INSTANCING
          vec2 cropAt = instanceMatrix[3].xz;
          float gust = sin(uTime * 1.6 + cropAt.x * 0.55 + cropAt.y * 0.4) + 0.5 * sin(uTime * 3.7 + cropAt.x * 1.9);
          transformed.xz += vec2(0.026, 0.018) * gust * transformed.y * transformed.y;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uCropGlow; varying vec3 vCropFx; varying float vRipe;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        // unreif grün, beim Reifen die volle Farbe; Halme und Ähren werden golden
        vec3 cropRaw = diffuseColor.rgb; float cropL = dot(cropRaw, vec3(0.3, 0.6, 0.1));
        vec3 cropGreen = vec3(0.16, 0.3, 0.05) * (0.6 + 2.2 * cropL);
        if (vCropFx.x > 0.001 || vCropFx.y > 0.001) diffuseColor.rgb = mix(cropGreen, cropRaw, smoothstep(0.35, 1.0, vRipe));
        else if (vCropFx.z > 0.5) diffuseColor.rgb = mix(cropRaw, vec3(0.78, 0.5, 0.13) * (0.45 + 1.7 * cropL), smoothstep(0.45, 1.0, vRipe));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.2, vCropFx.x);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vCropFx.y * uCropGlow * smoothstep(0.3, 1.0, vRipe);');
    matteFoliage(sh, 0.45);
  };
  return mat;
}
/* Schattenwurf mit demselben Wachstum */
export function cropDepth() {
  if (depth) return depth;
  depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aPivot; attribute vec4 aFx; attribute vec2 aGrow;').replace('#include <begin_vertex>', '#include <begin_vertex>' + BODY);
  };
  return depth;
}
