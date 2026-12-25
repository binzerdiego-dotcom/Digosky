/* Einfachere Netze für die Detailstufen der NPCs (Prompt 19b). Ausgangspunkt ist immer dieselbe Figur: Jede Fläche der
   Figur ist ein Raster (rig.js, Mold.grid). simplify() behält davon nur die Zeilen und Spalten, die man bei einer erlaubten
   Abweichung (eps, in Metern) für Umriss und Farben braucht. Ärmel bleiben Ärmel, Säume bleiben Säume, nur eben gröber.
   MID: mittlere Entfernung, FAR: ferne Leute, die alle zusammen in EINEM Zeichenaufruf gezeichnet werden (js/npc/batch.js). */
import * as THREE from 'three';

/* eps: erlaubte Abweichung, tint: wie stark Farbsprünge zählen (m je ganzer Farbstufe), drop: kleinere Teile weglassen,
   strand: von dünnen Strähnen nur jede n-te behalten (dafür breiter), grow: Hülle etwas nach aussen (gleicht Ecken aus),
   verts/index: so viel Platz hat ein Netz im Vorrat; braucht eine Figur mehr, wird sie gröber */
export const MID = { eps: 0.0048, tint: 0.04, drop: 0.02, strand: 1, grow: 0.001, verts: 6000, index: 28800 };
export const FAR = { eps: 0.013, tint: 0.07, drop: 0.05, strand: 3, grow: 0.003, verts: 2000, index: 9000 };
const REACH = new THREE.Sphere(new THREE.Vector3(0, 0.85, 0), 1.45); // Hülle für jede Haltung (auch liegend, Arme oben)

/* Generator (Pausen für js/npc/crowd.js): m = Mold mit allen Teilen, o = MID oder FAR */
export function* simplify(m, o) {
  for (let k = 1; ; k *= 1.35) {
    const g = yield* reduce(m, { ...o, eps: o.eps * k, drop: o.drop * k });
    if (g.attributes.position.count <= o.verts && g.index.count <= o.index) return g;
    yield;
  }
}
function* reduce(m, o) {
  const P = m.pos,
    C = m.col,
    A = m.mat,
    use = [],
    idx = [],
    map = new Int32Array(m.count).fill(-1),
    wide = new Map();
  const id = (v, w) => {
    if (map[v] < 0) {
      map[v] = use.length;
      use.push(v);
      if (w) wide.set(v, w);
    }
    return map[v];
  };
  let strand = 0,
    work = 0;
  for (const p of m.parts) {
    if ((work += p.n) > 6000) {
      work = 0;
      yield;
    }
    // Grösse des Teils
    let x0 = 1e9,
      x1 = -1e9,
      y0 = 1e9,
      y1 = -1e9,
      z0 = 1e9,
      z1 = -1e9;
    for (let i = p.a, e = p.a + p.n; i < e; i++) {
      const x = P[i * 3],
        y = P[i * 3 + 1],
        z = P[i * 3 + 2];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
    }
    if (Math.hypot(x1 - x0, y1 - y0, z1 - z0) < o.drop) continue;
    if (!p.nu || p.nu * p.nv <= 4) {
      // festes Teil (Kiste, Knopf …): Ecken auf ein Gitter zusammenziehen
      const cell = p.n > 40 || o.eps > 0.01 ? o.eps * 2 : 0,
        key = new Map();
      const rep = (v) => {
        if (!cell) return v;
        const k = Math.round((P[v * 3] - x0) / cell) + 100 * Math.round((P[v * 3 + 1] - y0) / cell) + 1e4 * Math.round((P[v * 3 + 2] - z0) / cell);
        const q = key.get(k);
        if (q != null) return q;
        key.set(k, v);
        return v;
      };
      for (let k = p.i0; k < p.i1; k += 3) {
        const a = rep(m.idx[k]),
          b = rep(m.idx[k + 1]),
          c = rep(m.idx[k + 2]);
        if (a !== b && b !== c && a !== c) idx.push(id(a), id(b), id(c));
      }
      continue;
    }
    const W = p.nu + 1,
      at = (j, i) => p.a + j * W + i;
    /* Abweichung der Ecke v von der Strecke a–b (Lage, Farbe, Muster) */
    const off = (v, a, b) => {
      const ax = P[a * 3],
        ay = P[a * 3 + 1],
        az = P[a * 3 + 2],
        bx = P[b * 3] - ax,
        by = P[b * 3 + 1] - ay,
        bz = P[b * 3 + 2] - az,
        x = P[v * 3] - ax,
        y = P[v * 3 + 1] - ay,
        z = P[v * 3 + 2] - az,
        l = bx * bx + by * by + bz * bz;
      const t = l > 1e-12 ? Math.min(1, Math.max(0, (x * bx + y * by + z * bz) / l)) : 0,
        dx = x - bx * t,
        dy = y - by * t,
        dz = z - bz * t;
      let c = 0;
      for (let k = 0; k < 3; k++) {
        const q = C[a * 3 + k],
          d = Math.abs(C[v * 3 + k] - q - (C[b * 3 + k] - q) * t);
        if (d > c) c = d;
      }
      return (
        Math.sqrt(dx * dx + dy * dy + dz * dz) + c * o.tint + (Math.floor(A[v * 4 + 3]) !== Math.floor(A[(t < 0.5 ? a : b) * 4 + 3]) ? 0.004 : 0)
      );
    };
    /* Welche Reihen braucht es? n Reihen, err(j, a, b) = grösste Abweichung der Reihe j zwischen a und b */
    const pick = (n, err) => {
      const keep = [0, n],
        open = [[0, n]];
      while (open.length) {
        const [a, b] = open.pop();
        let worst = o.eps,
          w = -1;
        for (let j = a + 1; j < b; j++) {
          const e = err(j, a, b);
          if (e > worst) {
            worst = e;
            w = j;
          }
        }
        if (w > 0) {
          keep.push(w);
          open.push([a, w], [w, b]);
        }
      }
      return keep.sort((a, b) => a - b);
    };
    const step = Math.max(1, Math.floor(p.nu / 14)),
      rows = pick(p.nv, (j, a, b) => {
        let e = 0;
        for (let i = 0; i <= p.nu; i += step) {
          const q = off(at(j, i), at(a, i), at(b, i));
          if (q > e) e = q;
        }
        return e;
      });
    const cols = pick(p.nu, (i, a, b) => {
      let e = 0;
      for (const j of rows) {
        const q = off(at(j, i), at(j, a), at(j, b));
        if (q > e) e = q;
      }
      return e;
    });
    let w = 0;
    const pat = Math.floor(A[p.a * 4 + 3]),
      thin = pat === 4 || pat === 6 || pat === 13;
    if (o.strand > 1 && pat === 9) continue; // Abzeichen sieht man von weitem nicht
    if (cols.length <= 3 && o.strand > 1 && thin) {
      if (strand++ % o.strand) continue;
      w = o.strand * 0.8;
    } // dünne Strähnen: weniger, dafür breiter
    else if (cols.length === 2) continue;
    const V = (j, i) => id(at(rows[j], cols[i]), w);
    for (let j = 0; j < rows.length - 1; j++)
      for (let i = 0; i < cols.length - 1; i++) {
        const a = at(rows[j], cols[i]),
          b = at(rows[j], cols[i + 1]),
          c = at(rows[j + 1], cols[i]),
          d = at(rows[j + 1], cols[i + 1]),
          same = (u, v) => Math.abs(P[u * 3] - P[v * 3]) + Math.abs(P[u * 3 + 1] - P[v * 3 + 1]) + Math.abs(P[u * 3 + 2] - P[v * 3 + 2]) < 1e-6;
        if (!same(a, b)) {
          if (p.s > 0) idx.push(V(j, i), V(j, i + 1), V(j + 1, i));
          else idx.push(V(j, i), V(j + 1, i), V(j, i + 1));
        }
        if (!same(c, d)) {
          if (p.s > 0) idx.push(V(j, i + 1), V(j + 1, i + 1), V(j + 1, i));
          else idx.push(V(j, i + 1), V(j + 1, i), V(j + 1, i + 1));
        }
      }
    if (w) widen(m, p, rows, cols, at, w, wide);
  }
  yield;
  return pack(m, use, idx, wide, o.grow);
}
/* Strähne verbreitern: Ecken von der Mittellinie wegschieben */
function widen(m, p, rows, cols, at, w, wide) {
  for (const j of rows) {
    let x = 0,
      y = 0,
      z = 0;
    for (const i of cols.slice(0, -1)) {
      const v = at(j, i) * 3;
      x += m.pos[v];
      y += m.pos[v + 1];
      z += m.pos[v + 2];
    }
    const n = cols.length - 1;
    for (const i of cols) {
      const v = at(j, i),
        q = v * 3;
      if (wide.has(v)) wide.set(v, [(m.pos[q] - x / n) * (w - 1), (m.pos[q + 1] - y / n) * (w - 1), (m.pos[q + 2] - z / n) * (w - 1)]);
    }
  }
}
/* Ausgewählte Ecken platzsparend verpacken (64 Byte je Ecke) */
function pack(m, use, idx, wide, grow) {
  const n = use.length,
    pos = new Float32Array(n * 3),
    nor = new Int8Array(n * 4),
    col = new Float32Array(n * 3),
    mat = new Float32Array(n * 4),
    tan = new Int8Array(n * 4),
    uv = new Float32Array(n * 2),
    si = new Uint8Array(n * 4),
    sw = new Uint8Array(n * 4);
  use.forEach((v, i) => {
    const w = wide.get(v);
    for (let k = 0; k < 3; k++) {
      pos[i * 3 + k] = m.pos[v * 3 + k] + m.nor[v * 3 + k] * grow + (w ? w[k] : 0);
      nor[i * 4 + k] = Math.round(m.nor[v * 3 + k] * 127);
      col[i * 3 + k] = m.col[v * 3 + k];
    }
    let sum = 0,
      top = 0;
    for (let k = 0; k < 4; k++) {
      mat[i * 4 + k] = m.mat[v * 4 + k];
      tan[i * 4 + k] = m.tan[v * 4 + k];
      si[i * 4 + k] = m.si[v * 4 + k];
      const q = Math.round(m.sw[v * 4 + k] * 255);
      sw[i * 4 + k] = q;
      sum += q;
      if (q > sw[i * 4 + top]) top = k;
    }
    sw[i * 4 + top] += 255 - sum;
    uv[i * 2] = m.uv[v * 2];
    uv[i * 2 + 1] = m.uv[v * 2 + 1];
  });
  const g = new THREE.BufferGeometry(),
    set = (name, a, k, norm = false) => g.setAttribute(name, new THREE.BufferAttribute(a, k, norm));
  set('position', pos, 3);
  set('normal', nor, 4, true);
  set('color', col, 3);
  set('aMat', mat, 4);
  set('aTan', tan, 4, true);
  set('uv', uv, 2);
  set('skinIndex', si, 4);
  set('skinWeight', sw, 4, true);
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
  g.boundingSphere = REACH.clone();
  return g;
}
