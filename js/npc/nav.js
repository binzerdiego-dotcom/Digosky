/* Wegfindung der Leute (Prompt 20a): ein feines Gitter über einem Ort (Station, Aussenposten, später Städte).
   Jedes Feld ist frei oder versperrt und hat einen Preis: Gehwege sind billig, Tanzfläche und Plätze vor Ständen teuer,
   nah an Wänden wird es auch teurer. path() sucht den günstigsten Weg (A*) und zieht ihn danach glatt, darum gehen die
   Leute in ruhigen Linien statt im Zickzack.
   Alle Längen in Metern im Rahmen des Ortes (x, z); local() und world() rechnen zwischen Ort und Welt um. */
const S2 = Math.SQRT2;
const NEXT = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, S2],
  [1, -1, S2],
  [-1, 1, S2],
  [-1, -1, S2],
];
const REACH = 1.6, // so weit wirkt eine Wand auf den Preis (m)
  CLIMB = 0.34; // so hoch darf es von Feld zu Feld gehen (m)

/* o: x0, z0, x1, z1 = Rechteck des Ortes; free(x, z) = hat hier jemand Platz? cost(x, z) = Preis je Meter (1 = Gehweg);
   height(x, z) = Höhe des Bodens (nur nötig, wo er nicht eben ist: höhere Stufen als CLIMB sind versperrt);
   frame { x, z, c, s, rot } = Lage und Drehung des Ortes in der Welt; floor(p) = Höhe des Bodens über p (wie in life.js) */
export function createNav(o) {
  const cell = o.cell ?? 0.25,
    W = Math.ceil((o.x1 - o.x0) / cell),
    H = Math.ceil((o.z1 - o.z0) / cell),
    N = W * H;
  const open = new Uint8Array(N),
    wall = new Float32Array(N),
    price = new Float32Array(N),
    tall = o.height ? new Float32Array(N) : null,
    X = (i) => o.x0 + ((i % W) + 0.5) * cell,
    Z = (i) => o.z0 + (Math.floor(i / W) + 0.5) * cell;
  const at = (x, z) => {
    const i = Math.floor((x - o.x0) / cell),
      j = Math.floor((z - o.z0) / cell);
    return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i;
  };

  /* Gitter füllen; geschieht erst, wenn der erste Weg gebraucht wird */
  let ready = false;
  function build() {
    ready = true;
    for (let i = 0; i < N; i++) open[i] = o.free(X(i), Z(i)) ? 1 : 0;
    if (tall) for (let i = 0; i < N; i++) tall[i] = o.height(X(i), Z(i));
    // Abstand zur nächsten Wand: zweimal über das Gitter laufen
    for (let i = 0; i < N; i++) wall[i] = open[i] ? REACH : 0;
    const pull = (i, x, z, dx, dz, d) => {
      const a = x + dx,
        b = z + dz,
        v = a < 0 || b < 0 || a >= W || b >= H ? 0 : wall[b * W + a];
      if (v + d * cell < wall[i]) wall[i] = v + d * cell;
    };
    for (let z = 0; z < H; z++)
      for (let x = 0; x < W; x++) {
        const i = z * W + x;
        pull(i, x, z, -1, 0, 1);
        pull(i, x, z, 0, -1, 1);
        pull(i, x, z, -1, -1, S2);
        pull(i, x, z, 1, -1, S2);
      }
    for (let z = H - 1; z >= 0; z--)
      for (let x = W - 1; x >= 0; x--) {
        const i = z * W + x;
        pull(i, x, z, 1, 0, 1);
        pull(i, x, z, 0, 1, 1);
        pull(i, x, z, 1, 1, S2);
        pull(i, x, z, -1, 1, S2);
      }
    for (let i = 0; i < N; i++) price[i] = (o.cost ? o.cost(X(i), Z(i)) : 1) * (1 + 1.4 * Math.max(0, 1 - wall[i] / 0.7) ** 2);
  }

  const free = (x, z) => {
    if (!ready) build();
    const i = at(x, z);
    return i >= 0 && open[i] === 1;
  };
  const room = (x, z) => {
    if (!ready) build();
    const i = at(x, z);
    return i < 0 ? 0 : wall[i];
  };
  /* nächstes freies Feld (für Leute, die auf einem Stuhl oder im Bett sind) */
  function nearest(x, z) {
    if (!ready) build();
    let i = at(x, z);
    if (i >= 0 && open[i]) return i;
    const a = Math.floor((x - o.x0) / cell),
      b = Math.floor((z - o.z0) / cell);
    for (let r = 1; r < 14; r++) {
      let best = -1,
        bd = Infinity;
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx += Math.abs(dz) === r ? 1 : 2 * r) {
          const p = a + dx,
            q = b + dz;
          if (p < 0 || q < 0 || p >= W || q >= H || !open[q * W + p]) continue;
          i = q * W + p;
          const d = Math.hypot(X(i) - x, Z(i) - z);
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
      if (best >= 0) return best;
    }
    return -1;
  }

  /* ---------- A* mit Halde; die Felder werden je Suche mit einer Nummer gestempelt statt gelöscht ---------- */
  const g = new Float32Array(N),
    from = new Int32Array(N),
    seen = new Uint32Array(N),
    shut = new Uint32Array(N),
    extra = new Float32Array(N),
    marked = [];
  let turn = 0,
    size = 0,
    heapI = new Int32Array(4096),
    heapF = new Float32Array(4096);
  function push(i, f) {
    if (size === heapI.length) {
      const a = new Int32Array(size * 2),
        b = new Float32Array(size * 2);
      a.set(heapI);
      b.set(heapF);
      heapI = a;
      heapF = b;
    }
    let k = size++;
    while (k > 0) {
      const u = (k - 1) >> 1;
      if (heapF[u] <= f) break;
      heapI[k] = heapI[u];
      heapF[k] = heapF[u];
      k = u;
    }
    heapI[k] = i;
    heapF[k] = f;
  }
  function pop() {
    const top = heapI[0],
      i = heapI[--size],
      f = heapF[size];
    let k = 0;
    for (;;) {
      let c = 2 * k + 1;
      if (c >= size) break;
      if (c + 1 < size && heapF[c + 1] < heapF[c]) c++;
      if (heapF[c] >= f) break;
      heapI[k] = heapI[c];
      heapF[k] = heapF[c];
      k = c;
    }
    heapI[k] = i;
    heapF[k] = f;
    return top;
  }
  /* Preis der geraden Strecke, Infinity wenn etwas im Weg ist */
  function line(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az),
      n = Math.max(1, Math.ceil(d / (cell * 0.5)));
    let sum = 0,
      was = -1;
    for (let k = 0; k <= n; k++) {
      const i = at(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
      if (i < 0 || !open[i]) return Infinity;
      if (tall && was >= 0 && Math.abs(tall[i] - tall[was]) > CLIMB) return Infinity;
      was = i;
      sum += price[i] + extra[i];
    }
    return (sum / (n + 1)) * d;
  }

  /* Weg von a nach b: [[x, z], …] ohne den Startpunkt, oder null. crowd: Leute, die herumstehen, [[x, z], …] – um sie wird
     ein Bogen gemacht. */
  function path(ax, az, bx, bz, crowd = null) {
    const a = nearest(ax, az),
      b = nearest(bx, bz);
    if (a < 0 || b < 0) return null;
    if (crowd)
      for (const [x, z] of crowd) {
        const r = 0.75,
          n = Math.ceil(r / cell);
        for (let dz = -n; dz <= n; dz++)
          for (let dx = -n; dx <= n; dx++) {
            const i = at(x + dx * cell, z + dz * cell),
              d = Math.hypot(dx, dz) * cell;
            if (i >= 0 && d < r) {
              if (!extra[i]) marked.push(i);
              extra[i] = Math.max(extra[i], 9 * (1 - d / r) + 2);
            }
          }
      }
    turn++;
    size = 0;
    const tx = b % W,
      tz = Math.floor(b / W),
      guess = (i) => {
        const x = Math.abs((i % W) - tx),
          z = Math.abs(Math.floor(i / W) - tz);
        return (x > z ? x + (S2 - 1) * z : z + (S2 - 1) * x) * cell;
      };
    g[a] = 0;
    from[a] = -1;
    seen[a] = turn;
    push(a, guess(a));
    let found = false;
    while (size) {
      const i = pop();
      if (shut[i] === turn) continue;
      shut[i] = turn;
      if (i === b) {
        found = true;
        break;
      }
      const x = i % W,
        z = (i - x) / W;
      for (const [dx, dz, d] of NEXT) {
        const p = x + dx,
          q = z + dz;
        if (p < 0 || q < 0 || p >= W || q >= H) continue;
        const j = q * W + p;
        if (tall && Math.abs(tall[j] - tall[i]) > CLIMB) continue;
        if (!open[j] || shut[j] === turn || (d > 1 && (!open[z * W + p] || !open[q * W + x]))) continue;
        const v = g[i] + d * cell * 0.5 * (price[i] + price[j] + extra[i] + extra[j]);
        if (seen[j] === turn && g[j] <= v) continue;
        seen[j] = turn;
        g[j] = v;
        from[j] = i;
        push(j, v + guess(j));
      }
    }
    let out = null;
    if (found) {
      const l = [];
      for (let i = b; i >= 0; i = from[i]) l.push(i);
      l.reverse();
      out = pull(l);
      if (at(bx, bz) === b) out[out.length - 1] = [bx, bz];
    }
    for (const i of marked) extra[i] = 0;
    marked.length = 0;
    return out;
  }
  /* Faden straffen: Ecken weglassen, solange die gerade Strecke nicht teurer ist als der gefundene Weg */
  function pull(l) {
    const out = [];
    let k = 0;
    while (k < l.length - 1) {
      let m = k + 1;
      for (let j = Math.min(l.length - 1, k + 90); j > k + 1; j -= j - k > 24 ? 3 : 1)
        if (line(X(l[k]), Z(l[k]), X(l[j]), Z(l[j])) <= (g[l[j]] - g[l[k]]) * 1.04 + 0.02) {
          m = j;
          break;
        }
      out.push([X(l[m]), Z(l[m])]);
      k = m;
    }
    if (!out.length) out.push([X(l[0]), Z(l[0])]);
    return out;
  }

  /* Bewegliche Hindernisse (gelandetes Schiff): Kreise [[x, z, r], …] sperren, bis sich die Liste ändert */
  const held = [];
  function block(list) {
    if (!ready) build();
    for (const i of held) open[i] = 1;
    held.length = 0;
    for (const [x, z, r] of list)
      for (let j = Math.max(0, Math.floor((z - r - o.z0) / cell)); j < Math.min(H, (z + r - o.z0) / cell); j++)
        for (let i = Math.max(0, Math.floor((x - r - o.x0) / cell)); i < Math.min(W, (x + r - o.x0) / cell); i++) {
          const k = j * W + i;
          if (open[k] && Math.hypot(X(k) - x, Z(k) - z) < r) {
            open[k] = 0;
            held.push(k);
          }
        }
  }

  const F = o.frame || { x: 0, z: 0, c: 1, s: 0 },
    clear = (ax, az, bx, bz) => {
      if (!ready) build();
      return line(ax, az, bx, bz) < Infinity;
    };
  return {
    free,
    room,
    path,
    clear,
    block,
    nearest(x, z) {
      const i = nearest(x, z);
      return i < 0 ? null : [X(i), Z(i)];
    },
    /* Welt → Ort: schreibt [x, z] nach out */
    local(p, out = [0, 0]) {
      const dx = p.x - F.x,
        dz = p.z - F.z;
      out[0] = dx * F.c - dz * F.s;
      out[1] = dx * F.s + dz * F.c;
      return out;
    },
    /* Ort → Welt (Höhe vom Boden, ausgehend von y) */
    world(x, z, y) {
      const p = { x: F.x + x * F.c + z * F.s, y, z: F.z - x * F.s + z * F.c };
      p.y += o.floor?.(p) ?? 0;
      return p;
    },
    size: [W, H],
    rot: F.rot || 0,
  };
}

/* free() für einen Ort aus festen Kästen { x, z, hw, hd, bottom, top, c?, s? } im selben Rahmen wie die Abfrage.
   R: halbe Breite einer Person. Was niedriger ist als eine Stufe, zählt nicht; low/high begrenzen die Höhe einer Person. */
export function boxesFree(boxes, { R = 0.3, step = 0.4, high = 2 } = {}) {
  const l = boxes.filter((b) => b.top > step && b.bottom < high);
  return (x, z) => {
    for (const b of l) {
      const dx = x - b.x,
        dz = z - b.z,
        u = b.c == null ? dx : dx * b.c - dz * b.s,
        v = b.c == null ? dz : dx * b.s + dz * b.c;
      if (Math.abs(u) < b.hw + R && Math.abs(v) < b.hd + R) return false;
    }
    return true;
  };
}
/* Abstand eines Punktes zu einem Linienzug [[x, z], …] (für Gehwege) */
export function lineDist(pts, x, z) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1],
      bx = pts[i][0] - ax,
      bz = pts[i][1] - az,
      t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1)));
    best = Math.min(best, Math.hypot(x - ax - bx * t, z - az - bz * t));
  }
  return best;
}
