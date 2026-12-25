/* Figuren-Baukasten (Prompt 19a): Gelenke und Netz der NPCs.
   Anders als die Spielfigur (einzelne Teile je Gelenk) ist ein NPC EIN durchgehendes Netz mit Gelenk-Gewichten:
   Ellbogen, Knie, Hals und Stoffe biegen sich weich, und die ganze Figur ist ein einziger Zeichenaufruf.
   Alle Formen entstehen in Ruhehaltung (1,8 m gross, Füsse bei y = 0, Blick nach +Z, links = +X, Arme hängen).
   Die Gelenke heissen wie bei der Spielfigur, darum passen deren Bewegungen (js/player/anim.js) auch hier.
   Mold sammelt Ecken: Lage, Normale, Farbe, Oberfläche (aMat: Rauheit, Metall, Leuchten, Muster), uv, Gewichte. */
import * as THREE from 'three';

/* ---------- kleine Rechen-Helfer ---------- */
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, k) => a + (b - a) * k;
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
/* weiches Rauschen −1..1 (nur für Falten und kleine Unregelmässigkeiten der Formen) */
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const l = (a, b, t) => a + (b - a) * t;
  return 2 * l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w) - 1;
}
/* Kurve durch Stützwerte [[x, y], …] (monoton in x), weich verbunden */
export function curve(pts) {
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    const n = pts.length; if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (x > pts[i + 1][0]) i++;
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1], h = x2 - x1, t = (x - x1) / h;
    const m1 = i > 0 ? (y2 - pts[i - 1][1]) / (x2 - pts[i - 1][0]) : (y2 - y1) / h;
    const m2 = i < n - 2 ? (pts[i + 2][1] - y1) / (pts[i + 2][0] - x1) : (y2 - y1) / h;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y1 + (t3 - 2 * t2 + t) * h * m1 + (3 * t2 - 2 * t3) * y2 + (t3 - t2) * h * m2;
  };
}
/* Farbe als [r, g, b] (linear) */
const colCache = new Map();
export function rgb(c) {
  if (Array.isArray(c)) return c;
  let v = colCache.get(c);
  if (!v) { const q = new THREE.Color(c); colCache.set(c, v = [q.r, q.g, q.b]); }
  return v;
}
export const shade = (c, k) => { const q = rgb(c); return [q[0] * k, q[1] * k, q[2] * k]; };
export const blend = (a, b, k) => { const p = rgb(a), q = rgb(b); return [mix(p[0], q[0], k), mix(p[1], q[1], k), mix(p[2], q[2], k)]; };

/* ---------- Oberflächen: [Rauheit, Metall, Leuchten, Muster] (Muster-Nummern: material.js) ---------- */
export const PAT = { plain: 0, cloth: 1, knit: 2, skin: 3, hair: 4, leather: 5, fur: 6, sequin: 7, eye: 8, decal: 9, wet: 10, denim: 11, hide: 12, feather: 13 };
export const M = {
  cloth: [0.86, 0, 0, PAT.cloth], wool: [0.94, 0, 0, PAT.knit], denim: [0.84, 0, 0, PAT.denim], satin: [0.42, 0, 0, PAT.cloth],
  leather: [0.46, 0, 0, PAT.leather], plastic: [0.4, 0, 0, PAT.plain], gloss: [0.16, 0.05, 0, PAT.plain], matte: [0.8, 0, 0, PAT.plain], rubber: [0.88, 0, 0, PAT.plain],
  metal: [0.34, 1, 0, PAT.plain], gold: [0.26, 1, 0, PAT.plain], armor: [0.36, 0.25, 0, PAT.plain],
  skin: [0.5, 0, 0, PAT.skin], hair: [0.5, 0, 0, PAT.hair], sequin: [0.24, 0.75, 0, PAT.sequin], fur: [0.95, 0, 0, PAT.fur],
  wet: [0.3, 0, 0, PAT.wet], hide: [0.78, 0, 0, PAT.hide], feather: [0.7, 0, 0, PAT.feather], eye: [0.06, 0, 0, PAT.eye], decal: [0.6, 0, 0, PAT.decal],
  glow: (k = 1.5) => [0.4, 0, k, PAT.plain],
};

/* ---------- Gelenke ---------- */
export const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'jaw', 'browL', 'browR', 'eyeL', 'eyeR', 'lidL', 'lidR',
  'shL', 'elL', 'haL', 'fiL', 'tiL', 'shR', 'elR', 'haR', 'fiR', 'tiR', 'hipL', 'knL', 'anL', 'hipR', 'knR', 'anR',
  'geL', 'geR', 'geX', 'geP', 'geC'];                             // Geräte (ausblendbar, 20a): links, rechts, Glas, D-Phone, Kiste vor der Brust
export const PARENT = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', jaw: 'head', browL: 'head', browR: 'head', eyeL: 'head', eyeR: 'head', lidL: 'head', lidR: 'head',
  shL: 'chest', elL: 'shL', haL: 'elL', fiL: 'haL', tiL: 'fiL', shR: 'chest', elR: 'shR', haR: 'elR', fiR: 'haR', tiR: 'fiR',
  hipL: 'hips', knL: 'hipL', anL: 'knL', hipR: 'hips', knR: 'hipR', anR: 'knR',
  geL: 'haL', geR: 'haR', geX: 'haR', geP: 'haR', geC: 'chest' };

/* Lage aller Gelenke in Ruhe. o: Schulterbreite (Mitte bis Gelenk), Hals- und Kopf-Massstab, Gesicht (Augen, Kiefer) */
export function joints(o = {}) {
  const sw = o.shoulder ?? 0.182, nk = o.neckLen ?? 0.094, hs = o.headScale ?? 1, f = o.face || {};
  const R = { hips: [0, 1.0, 0], spine: [0, 1.08, 0], chest: [0, 1.28, 0], neck: [0, 1.495, -0.012], head: [0, 1.495 + nk, 0.004] };
  const H = R.head, eye = f.eye || [0.0315, 0.069, 0.07], jaw = f.jaw || [0, 0.028, 0.0];
  R.jaw = [0, H[1] + jaw[1] * hs, H[2] + jaw[2] * hs];
  for (const [s, k] of [['L', 1], ['R', -1]]) {
    R['eye' + s] = R['lid' + s] = [k * eye[0] * hs, H[1] + eye[1] * hs, H[2] + eye[2] * hs];
    R['brow' + s] = [k * eye[0] * hs, H[1] + (eye[1] + 0.018) * hs, H[2] + eye[2] * hs];
    R['sh' + s] = [k * sw, 1.44, -0.005];
    R['el' + s] = [k * sw, 1.158, -0.005];
    R['ha' + s] = [k * sw, 0.905, -0.005];
    R['fi' + s] = [k * sw, 0.812, 0];
    R['ti' + s] = [k * sw, 0.768, 0];
    R['hip' + s] = [k * 0.092, 0.94, 0];
    R['kn' + s] = [k * 0.092, 0.505, 0.004];
    R['an' + s] = [k * 0.092, 0.085, -0.008];
  }
  R.geL = R.haL; R.geR = R.geX = R.geP = R.haR; R.geC = R.chest;
  return R;
}
/* ---------- Gewichte: aus der Lage in Ruhehaltung ---------- */
export function weights(R) {
  const hipY = R.hipL[1], knY = R.knL[1], anY = R.anL[1], elY = R.elL[1], haY = R.haL[1], shX = R.shL[0];
  const torso = (p) => {
    const y = p[1], a = ss(1.02, 1.14, y), b = ss(1.2, 1.35, y), c = ss(R.neck[1] - 0.012, R.neck[1] + 0.035, y);
    const s = 0.55 * ss(shX * 0.68, shX * 1.12, Math.abs(p[0])) * ss(1.33, 1.43, y) * (1 - c);
    return [['hips', 1 - a], ['spine', a * (1 - b)], ['chest', a * b * (1 - c) * (1 - s)], ['neck', c], [p[0] > 0 ? 'shL' : 'shR', a * b * s]];
  };
  const arm = (s) => (p) => {
    const y = p[1], k = s === 'L' ? 1 : -1, e = ss(elY + 0.05, elY - 0.05, y), h = ss(haY + 0.03, haY - 0.015, y);
    const c = 0.5 * ss(1.3, 1.43, y) * ss(shX + 0.03, shX - 0.05, p[0] * k);          // innen an der Achsel zieht die Brust mit
    return [['chest', c], ['sh' + s, (1 - c) * (1 - e)], ['el' + s, (1 - c) * e * (1 - h)], ['ha' + s, (1 - c) * e * h]];
  };
  const leg = (s) => (p) => {
    const y = p[1], a = ss(hipY + 0.07, hipY - 0.07, y), k = ss(knY + 0.06, knY - 0.06, y), f = ss(anY + 0.05, anY - 0.01, y);
    return [['hips', 1 - a], ['hip' + s, a * (1 - k)], ['kn' + s, a * k * (1 - f)], ['an' + s, a * k * f]];
  };
  /* Röcke, Mäntel, Schürzen: oben Becken, darunter liegen sie auf den Oberschenkeln (auch im Sitzen), ab dem Knie hängen sie */
  const skirt = (p) => {
    const y = p[1]; if (y > hipY + 0.06) return torso(p);
    const d = 0.13 * ss(0.01, -0.07, p[2]), a = ss(hipY + 0.07 - d, hipY - 0.1 - d, y) * 0.97, l = ss(-0.085, 0.085, p[0]), k = ss(knY + 0.08, knY - 0.1, y) * 0.6;
    return [['hips', 1 - a], ['hipL', a * l * (1 - k)], ['hipR', a * (1 - l) * (1 - k)], ['knL', a * l * k], ['knR', a * (1 - l) * k]];
  };
  /* Haare: am Kopf fest, lange Strähnen legen sich auf Hals und Schultern */
  const hair = (p) => {
    const a = 0.85 * ss(R.head[1] - 0.01, R.head[1] - 0.15, p[1]), b = ss(R.neck[1] + 0.02, R.neck[1] - 0.12, p[1]);
    return [['head', 1 - a], ['neck', a * (1 - b)], ['chest', a * b]];
  };
  /* Kopfhaut: unter dem Kiefer weich in den Hals */
  const headskin = (p) => { const a = ss(R.head[1] - 0.02, R.head[1] - 0.09, p[1] + Math.max(0, p[2]) * 0.5); return [['head', 1 - a], ['neck', a]]; };
  return { torso, armL: arm('L'), armR: arm('R'), legL: leg('L'), legR: leg('R'), skirt, hair, headskin };
}

/* ---------- Ecken-Sammler ---------- */
export class Mold {
  constructor() {
    this.pos = []; this.nor = []; this.col = []; this.mat = []; this.uv = []; this.tan = []; this.si = []; this.sw = []; this.idx = [];
    this.parts = [];                                            // Verzeichnis der Teile, für die einfacheren Detailstufen (detail.js)
    this.id = Object.fromEntries(BONES.map((n, i) => [n, i]));
    this.fine = 1;                                              // Feinheit der Netze (Detailstufen ab Prompt 19b)
    this.todo = null;                                           // Liste → Teile erst in drain() bauen, in kleinen Schritten
  }
  /* Ein Teil bauen: sofort oder (mit todo) später Stück für Stück, damit das Spiel beim Bauen einer Figur nicht ruckelt */
  #run(steps) { if (this.todo) this.todo.push(steps); else while (!steps.next().done); }
  *drain() { const l = this.todo.splice(0); for (const s of l) { yield* s; yield; if (this.todo.length) yield* this.drain(); } }
  /* eigene Vorarbeit in Schritten (Generator), z. B. Wege für viele Strähnen */
  prepare(steps) { this.#run(steps); }
  grid(nu, nv, fn, o = {}) { this.#run(this.#grid(nu, nv, fn, o)); }
  add(geo, o = {}) { this.#run(this.#add(geo, o)); }
  get count() { return this.pos.length / 3; }
  #weight(w, p, u, v) {
    let l = typeof w === 'string' ? [[w, 1]] : typeof w === 'function' ? w(p, u, v) : w;
    if (typeof l === 'string') l = [[l, 1]];
    l = l.filter((q) => q[1] > 0.004);
    if (l.length > 4) { l.sort((a, b) => b[1] - a[1]); l.length = 4; }
    let s = 0; for (const q of l) s += q[1];
    for (let i = 0; i < 4; i++) { this.si.push(i < l.length ? this.id[l[i][0]] : 0); this.sw.push(i < l.length ? l[i][1] / s : 0); }
  }
  /* Fläche aus einem Raster: fn(u, v) → [x, y, z] mit u, v in 0..1. wrap: in u rundum geschlossen.
     o: col (Farbe oder fn(p, u, v)), m (Oberfläche oder fn), w (Gelenk, Liste oder fn(p, u, v)), uv (fn), nrm (eigene Normalen), flip */
  *#grid(nu, nv, fn, o) {
    const wrap = o.wrap ?? true, base = this.count, W = nu + 1, P = new Array(W * (nv + 1)); let work = 0;
    for (let j = 0; j <= nv; j++) { for (let i = 0; i <= nu; i++) P[j * W + i] = wrap && i === nu ? P[j * W] : fn(i / nu, j / nv, i, j); if ((work += W) > 120) { work = 0; yield; } }
    const at = (i, j) => P[clamp(j, 0, nv) * W + (wrap ? (i + nu) % nu : clamp(i, 0, nu))];
    const N = new Array(P.length);
    let out = 0;
    for (let j = 0; j <= nv; j++) {
      let cx = 0, cy = 0, cz = 0; for (let i = 0; i < nu; i++) { const q = P[j * W + i]; cx += q[0] / nu; cy += q[1] / nu; cz += q[2] / nu; }
      for (let i = 0; i <= nu; i++) {
        const a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), d = at(i, j + 1);
        const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
        let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z);
        const p = P[j * W + i];
        if (l < 1e-12) { N[j * W + i] = null; continue; }
        x /= l; y /= l; z /= l; N[j * W + i] = [x, y, z];
        out += x * (p[0] - cx) + y * (p[1] - cy) + z * (p[2] - cz);
      }
    }
    const sign = o.flip != null ? (o.flip ? -1 : 1) : wrap ? (out < 0 ? -1 : 1) : 1;
    // Pole: Normale aus der Nachbarreihe mitteln
    for (const [j, k] of [[0, 1], [nv, nv - 1]]) {
      if (N.slice(j * W, j * W + W).every(Boolean)) continue;
      const s = [0, 0, 0]; for (let i = 0; i < nu; i++) { const n = N[k * W + i]; if (n) { s[0] += n[0]; s[1] += n[1]; s[2] += n[2]; } }
      const l = Math.hypot(...s) || 1; for (let i = 0; i <= nu; i++) N[j * W + i] = [s[0] / l, s[1] / l, s[2] / l];
    }
    for (let j = 0; j <= nv; j++) { if ((work += W) > 120) { work = 0; yield; } for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = P[j * W + i], q = N[j * W + i] || [0, 1, 0], n = o.nrm ? o.nrm(p, u, v) : [q[0] * sign, q[1] * sign, q[2] * sign];
      this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]);
      const c = rgb(typeof o.col === 'function' ? o.col(p, u, v, n) : o.col ?? 0xffffff); this.col.push(c[0], c[1], c[2]);
      const m = typeof o.m === 'function' ? o.m(p, u, v) : o.m || M.cloth; this.mat.push(m[0], m[1], m[2], m[3]);
      const t = o.uv ? o.uv(u, v, p) : [u, v]; this.uv.push(t[0], t[1]);
      const h0 = at(i, j - 1), h1 = at(i, j + 1), hx = h1[0] - h0[0], hy = h1[1] - h0[1], hz = h1[2] - h0[2], hl = Math.hypot(hx, hy, hz) || 1; this.tan.push(hx / hl * 127, hy / hl * 127, hz / hl * 127, 0);
      this.#weight(o.w, p, u, v);
    } }
    const i0 = this.idx.length;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * W + i, b = a + 1, c = a + W, d = c + 1;
      if (sign > 0) this.idx.push(a, b, c, b, d, c); else this.idx.push(a, c, b, b, c, d);
    }
    this.parts.push({ a: base, n: P.length, nu, nv, s: sign, i0, i1: this.idx.length });
  }
  /* Strähne / Band entlang eines Wegs: path = [[x,y,z], …], up = Richtung nach aussen je Punkt, wid(v) = halbe Breite,
     thk(v) = halbe Dicke. Flacher, linsenförmiger Querschnitt, uv.x in Metern (für die Strähnen im Shader). */
  lock(path, up, wid, thk, o = {}) {
    const n = path.length - 1, nu = o.seg ?? 6, side = [];
    for (let j = 0; j <= n; j++) {
      const a = path[Math.max(0, j - 1)], b = path[Math.min(n, j + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = up[j];
      const s = [t[1] * q[2] - t[2] * q[1], t[2] * q[0] - t[0] * q[2], t[0] * q[1] - t[1] * q[0]], l = Math.hypot(...s) || 1; side.push([s[0] / l, s[1] / l, s[2] / l]);
    }
    const seed = o.seed ?? 0;
    this.grid(nu, n, (u, v, i, j) => {
      const a = u * Math.PI * 2, c = Math.cos(a) * wid(v), h = Math.sin(a) * thk(v), p = path[j], s = side[j], q = up[j];
      return [p[0] + s[0] * c + q[0] * h, p[1] + s[1] * c + q[1] * h, p[2] + s[2] * c + q[2] * h];
    }, { m: M.hair, uv: (u, v) => [seed + Math.cos(u * Math.PI * 2) * 0.5 * wid(0.4) * 2, v], ...o });
  }
  /* Starres Teil (aus render/shapes.js) an ein Gelenk oder mit Gewichten; at: Lage, rot: Drehung (XYZ), sc: Massstab */
  *#add(geo, o) {
    const base = this.count, g = geo, P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot || [0, 0, 0]))), at = o.at || [0, 0, 0];
    const sc = o.sc == null ? [1, 1, 1] : Array.isArray(o.sc) ? o.sc : [o.sc, o.sc, o.sc], a = new THREE.Vector3(), n = new THREE.Vector3();
    const m0 = o.mat;                                             // zusätzliche Lage (Matrix4), z. B. gespiegelt
    for (let i = 0; i < P.count; i++) {
      a.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
      a.set(a.x * sc[0], a.y * sc[1], a.z * sc[2]).applyQuaternion(q); n.set(n.x / sc[0], n.y / sc[1], n.z / sc[2]).applyQuaternion(q).normalize();
      a.x += at[0]; a.y += at[1]; a.z += at[2];
      if (m0) { a.applyMatrix4(m0); n.transformDirection(m0); }
      const p = [a.x, a.y, a.z];
      this.pos.push(...p); this.nor.push(n.x, n.y, n.z);
      const c = rgb(typeof o.col === 'function' ? o.col(p, P.getX(i), P.getY(i), P.getZ(i)) : o.col ?? 0xffffff); this.col.push(c[0], c[1], c[2]);
      const m = typeof o.m === 'function' ? o.m(p) : o.m || M.plastic; this.mat.push(m[0], m[1], m[2], m[3]);
      if (o.uv) this.uv.push(...o.uv(P.getX(i), P.getY(i), P.getZ(i))); else if (T) this.uv.push(T.getX(i), T.getY(i)); else this.uv.push(p[0], p[1]);
      this.tan.push(0, 127, 0, 0);
      this.#weight(o.w, p, 0, 0);
    }
    const mirror = m0 && m0.determinant() < 0, I = g.index;
    const cnt = I ? I.count : P.count, id = (k) => base + (I ? I.getX(k) : k), i0 = this.idx.length;
    for (let k = 0; k < cnt; k += 3) if (mirror) this.idx.push(id(k), id(k + 2), id(k + 1)); else this.idx.push(id(k), id(k + 1), id(k + 2));
    this.parts.push({ a: base, n: P.count, nu: 0, nv: 0, s: 1, i0, i1: this.idx.length });
  }
  /* Alles ab Ecke `from` spiegeln (x → −x) und L-Gelenke gegen R-Gelenke tauschen */
  mirror(from, idxFrom) {
    const n0 = this.count, d = n0 - from, sw = BONES.map((b) => (/[a-z]L$/.test(b) ? this.id[b.slice(0, -1) + 'R'] : /[a-z]R$/.test(b) ? this.id[b.slice(0, -1) + 'L'] : this.id[b]));
    for (let i = from; i < n0; i++) {
      this.pos.push(-this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]); this.nor.push(-this.nor[i * 3], this.nor[i * 3 + 1], this.nor[i * 3 + 2]);
      this.col.push(this.col[i * 3], this.col[i * 3 + 1], this.col[i * 3 + 2]); this.uv.push(this.uv[i * 2], this.uv[i * 2 + 1]);
      for (let k = 0; k < 4; k++) { this.tan.push(k ? this.tan[i * 4 + k] : -this.tan[i * 4]); this.mat.push(this.mat[i * 4 + k]); this.si.push(sw[this.si[i * 4 + k]]); this.sw.push(this.sw[i * 4 + k]); }
    }
    const e = this.idx.length;
    for (const p of [...this.parts]) if (p.a >= from) this.parts.push({ ...p, a: p.a + d, s: -p.s, i0: p.i0 + e - idxFrom, i1: p.i1 + e - idxFrom });
    for (let k = idxFrom; k < e; k += 3) this.idx.push(this.idx[k] + d, this.idx[k + 2] + d, this.idx[k + 1] + d);
  }
  /* Beidseitig bauen: fill baut die linke Seite, rechts entsteht gespiegelt */
  both(fill) {
    const m = this, at = [0, 0];
    m.#run((function* () { at[0] = m.count; at[1] = m.idx.length; })()); fill(); m.#run((function* () { m.mirror(at[0], at[1]); })());
  }

  geometry() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('color', f(this.col, 3));
    g.setAttribute('aMat', f(this.mat, 4)); g.setAttribute('aTan', new THREE.BufferAttribute(new Int8Array(this.tan), 4, true)); g.setAttribute('uv', f(this.uv, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(this.si), 4)); g.setAttribute('skinWeight', f(this.sw, 4));
    g.setIndex(this.count > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.idx), 1) : new THREE.BufferAttribute(new Uint16Array(this.idx), 1));
    return g;
  }
}
