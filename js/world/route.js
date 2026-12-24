/* Wege für Förderbänder und Rohre (Prompt 17b): sucht in einer Basis den Weg von jeder Maschine zum nächsten Lager
   um Gebäude, Hütte, Bäume, Felsen und Wasser herum (A* auf einem 25-cm-Raster, das am Lager ausgerichtet ist, Kurven
   kosten extra). Rohre liegen tief und dürfen unter Bändern hindurch, Bänder dürfen gerade und als kleine Brücke über
   andere Bänder, und Bänder von Maschinen, die nur liefern, dürfen seitlich in ein anderes solches Band münden. Findet sich kein vernünftiger Weg, übernimmt eine Fracht-Drohne.

   Nichts davon wird gespeichert: planSteps() rechnet nach jeder Änderung an der Basis alles neu, in Häppchen (yield nach
   jeder Suche), damit das Bild nicht stockt; planLinks() macht dasselbe in einem Zug. Gezeichnet wird in js/world/transport.js. */
import { BUILDINGS, tierOf } from '../player/buildings.js';
import { obb, frameOf } from './base.js';

const CELL = 0.25, HALF = 128, N = HALF * 2 + 1;     // Raster ±32 m um das Lager
const MAX_LEN = 30, STUB = 1.05;                      // längster Weg, erster Schritt vom Gebäude weg
const TURN = 1.4, NEAR_COST = 0.5, CROSS = 4;         // Aufpreis (m) je Kurve, je Meter dicht an Hindernissen, je Meter über Rohr oder Band
const BRIDGE_END = 2.2, BRIDGE_MAX = 4.5, TRIES = 10;   // Brücken: Abstand zu den Enden, längstes Stück; Versuche beim Verlegen
/* Halbe Breite: Rohr, einfaches Band, Doppelband (hin und zurück) */
export const HALF_W = { pipe: 0.2, belt: 0.31, belt2: 0.56 };

/* Anschluss-Stellen in Gebäude-Koordinaten: [x, z, Richtung x, Richtung z, Aufpreis] */
function portsOf(t) {
  const [w, d] = BUILDINGS[t].size, L = -w / 2, R = w / 2, B = -d / 2;
  if (t === 'lager') return [-1.05, 0.35].flatMap((z) => [[L, z, -1, 0, 0], [R, z, 1, 0, 0]]).concat([-1.4, 0, 1.4].map((x) => [x, B, 0, -1, 0]));
  if (t === 'bohrer') return [[R, 0, 1, 0, 0], [R - 0.75, B, 0, -1, 1.5], [R - 0.75, -B, 0, 1, 1.5], [L, 0, -1, 0, 4]];
  if (t === 'pumpe') return [[0.4, B, 0, -1, 0], [R, -0.5, 1, 0, 0], [L, -0.5, -1, 0, 0]];
  if (t === 'sammler') return [[0, B, 0, -1, 0], [R, 0, 1, 0, 0], [L, 0, -1, 0, 0], [0, -B, 0, 1, 3]];
  if (t === 'terminal') return [[L, -0.3, -1, 0, 0], [-0.9, B, 0, -1, 0], [R, -0.8, 1, 0, 1]];
  return [[L, -0.4, -1, 0, 0], [R, -0.4, 1, 0, 0], [0, B, 0, -1, 0]];
}
/* Verbindung einer Maschine: Art und Richtung (Band vom Lager zum Terminal, sonst zum Lager) */
export function linkKind(t) {
  const m = BUILDINGS[t].machine;
  return !m || m === 'crop' ? null : m === 'pump' ? 'pipe' : m === 'factory' ? 'belt2' : 'belt';
}

/* env: { terrain, recs, reserved: [obb], plants: [{ x, z, rad }], tries } – Hindernisse und Zahl der Versuche. Gibt [{ u, to, kind, flow, pts, len }]
   zurück; pts = Welt-Punkte [x, z] von der Maschine zum Lager (samt Wand-Punkt), kind 'drone' hat keine.
   over = Stücke [[x, z], [x, z]], die als Brücke über ein anderes Band führen.
   join = Maschine, in deren Band dieses seitlich mündet (dann endet pts an dessen Rand). */
export function planLinks(env) { const g = planSteps(env); for (;;) { const s = g.next(); if (s.done) return s.value; } }
export function* planSteps(env) {
  const stores = env.recs.filter((r) => tierOf(r.t, r.tier).store);
  const jobs = [];
  if (!stores.length) return [];
  for (const r of env.recs) {
    const kind = linkKind(r.t);
    if (!kind) continue;
    const near = stores.map((s) => ({ s, d: Math.hypot(s.x - r.x, s.z - r.z) })).sort((a, b) => a.d - b.d || a.s.u - b.s.u);
    jobs.push({ r, kind, near });
  }
  // Die Reihenfolge entscheidet, wer noch einen Weg findet. Probiert wird: kurze zuerst; Fabriken und Terminal zuerst;
  // eine liefernde Maschine als Sammelband, dann die Fabriken. Wer dabei leer ausgeht, kommt im nächsten Versuch zuerst
  // dran, dann folgen ein paar gemischte Reihenfolgen. Das beste Ergebnis gewinnt (wenig Drohnen, kurze Bänder).
  const byLen = (a, b) => a.near[0].d - b.near[0].d || a.r.u - b.r.u, sorted = (rank) => [...jobs].sort((a, b) => rank(a) - rank(b) || byLen(a, b));
  const mine = sorted(() => 0).find((j) => !needsBelt(j)), plans = [sorted(() => 0), sorted((j) => (needsBelt(j) ? 0 : 1)), sorted((j) => (j === mine ? 0 : needsBelt(j) ? 1 : 2))];
  const fields = new Map(), tooFar = jobs.filter((j) => j.near[0].d > MAX_LEN).length;
  let best = null;
  for (let n = 0; n < (env.tries || TRIES); n++) {
    const order = plans[n] || sorted((j) => (j.r.u * 7919 + n * 104729) % 613);
    const got = yield* layAll(env, order, fields);
    if (!best || got.score < best.score) best = got;
    if (got.failed.size <= tooFar) break;
    if (n < 3) plans[n + 3] = [...order.filter((j) => got.failed.has(j.r.u)), ...order.filter((j) => !got.failed.has(j.r.u))];
  }
  return best.links;
}
/* Fabriken und Terminal stehen meist nah am Lager und bekommen das Band vor weit entfernten Maschinen */
const needsBelt = (j) => j.kind === 'belt2' || BUILDINGS[j.r.t].machine === 'trade';
/* Alle Verbindungen in dieser Reihenfolge verlegen */
function* layAll(env, order, fields) {
  const laid = [], used = new Set(), links = [], failed = new Set();
  let score = 0;
  for (const f of fields.values()) f.reset();
  for (const { r, kind, near } of order) {
    const flow = BUILDINGS[r.t].machine === 'trade' ? 'out' : kind === 'belt2' ? 'both' : 'in';
    let best = null;
    for (const { s, d } of near.slice(0, 2)) {
      if (d > MAX_LEN || (best && d > best.len)) continue;
      let f = fields.get(s.u);
      if (!f) { f = makeField(env, s); for (const l of laid) f.addPath(l); fields.set(s.u, f); }
      const trunks = kind === 'belt' && flow === 'in' ? laid.filter((l) => l.kind === 'belt' && l.flow === 'in' && l.to === s.u) : [];
      const w = f.search(r, kind, used, d * 1.8 + 9, trunks);
      yield;
      if (w && (!best || w.cost < best.cost)) best = { ...w, to: s.u };
    }
    if (!best) { failed.add(r.u); score += near[0].d > MAX_LEN ? 0 : needsBelt({ r, kind }) ? 1500 : 1000; links.push({ u: r.u, to: near[0].s.u, kind: 'drone', flow, pts: null, len: near[0].d }); continue; }
    if (best.port) used.add(best.port);
    score += best.cost;
    const link = { u: r.u, to: best.to, kind, flow, pts: best.pts, over: best.over, len: best.len, ...(best.join ? { join: best.join } : {}) };
    laid.push(link); links.push(link);
    for (const f of fields.values()) f.addPath(link);
  }
  return { links, failed, score };
}

/* Offene Liste der Suche: Heap in festen Feldern, damit keine Millionen kleiner Listen entstehen */
const heapF = new Float32Array(1 << 19), heapG = new Float32Array(1 << 19), heapK = new Int32Array(1 << 19);
function openHeap() {
  let n = 0;
  const top = { f: 0, g: 0, key: 0 };
  const put = (c, f, g, key) => { heapF[c] = f; heapG[c] = g; heapK[c] = key; };
  return {
    size: () => n,
    push(key, g, f) {
      if (n >= heapF.length) return;
      let c = n++;
      while (c > 0) { const p = (c - 1) >> 1; if (heapF[p] <= f) break; put(c, heapF[p], heapG[p], heapK[p]); c = p; }
      put(c, f, g, key);
    },
    pop() {
      top.f = heapF[0]; top.g = heapG[0]; top.key = heapK[0];
      const f = heapF[--n], g = heapG[n], key = heapK[n];
      let c = 0;
      for (;;) { let m = 2 * c + 1; if (m >= n) break; if (m + 1 < n && heapF[m + 1] < heapF[m]) m++; if (heapF[m] >= f) break; put(c, heapF[m], heapG[m], heapK[m]); c = m; }
      put(c, f, g, key);
      return top;
    },
  };
}

/* Geländehöhen je Lager bleiben zwischen zwei Planungen erhalten (das Gelände ändert sich nicht) */
const heights = new WeakMap();
function heightsOf(terrain, s) {
  let m = heights.get(terrain);
  if (!m) heights.set(terrain, m = new Map());
  const key = [s.x, s.z, s.r].join();
  if (!m.has(key)) { if (m.size > 6) m.clear(); m.set(key, new Float32Array(N * N).fill(NaN)); }
  return m.get(key);
}
/* Raster um ein Lager: Abstand zum nächsten Hindernis je Zelle (vorab), Höhe und Wasser erst, wenn gebraucht */
function makeField(env, s) {
  const F = frameOf(s.x, s.z, s.r), far = () => new Float32Array(N * N).fill(9), high = heightsOf(env.terrain, s);
  const dist = far(), distBelt = far(), distPipe = far(), distHigh = far();     // feste Dinge, Bänder, Rohre, Schleusen und Brücken
  const idx = (i, j) => (j + HALF) * N + (i + HALF);
  const toL = (x, z) => { const dx = x - s.x, dz = z - s.z; return [dx * F.c - dz * F.s, dx * F.s + dz * F.c]; };
  const RIM = 1.0;
  /* Abstand zu einem gedrehten Rechteck bzw. Kreis eintragen */
  function rect(q) {
    const [cx, cz] = toL(q.x, q.z), rad = Math.hypot(q.hw, q.hd) + RIM, a = Math.atan2(q.s, q.c) - s.r, c = Math.cos(a), sn = Math.sin(a);
    range(cx, cz, rad, (x, z) => {
      const dx = x - cx, dz = z - cz, ax = Math.abs(dx * c - dz * sn) - q.hw, az = Math.abs(dx * sn + dz * c) - q.hd;
      return Math.max(ax, az) <= 0 ? Math.max(ax, az) : Math.hypot(Math.max(ax, 0), Math.max(az, 0));
    });
  }
  function range(cx, cz, rad, fn, into = dist) {
    const i0 = Math.max(-HALF, Math.floor((cx - rad) / CELL)), i1 = Math.min(HALF, Math.ceil((cx + rad) / CELL));
    const j0 = Math.max(-HALF, Math.floor((cz - rad) / CELL)), j1 = Math.min(HALF, Math.ceil((cz + rad) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = fn(i * CELL, j * CELL), k = idx(i, j); if (d < into[k]) into[k] = d; }
  }
  for (const r of env.recs) {
    const B = BUILDINGS[r.t];
    if (B.flat && B.deco) continue;                    // Wegplatten dürfen darunter liegen
    rect(obb(r.x, r.z, r.r, B.size[0] / 2, B.size[1] / 2));
  }
  for (const q of env.reserved) rect(q);
  for (const p of env.plants) { const [cx, cz] = toL(p.x, p.z); if (Math.max(Math.abs(cx), Math.abs(cz)) < HALF * CELL + 2) range(cx, cz, p.rad + RIM, (x, z) => Math.hypot(x - cx, z - cz) - p.rad); }

  const height = (k, i, j) => {
    let h = high[k];
    if (h !== h) {
      const p = F.toW(i * CELL, j * CELL);
      h = env.terrain.heightAt(p.x, p.z);
      if (env.terrain.waterDepth({ x: p.x, y: h, z: p.z }) > 0.4) h = 1e6;       // Wasser: kein Weg
      high[k] = h;
    }
    return h;
  };
  const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const dirOf = (x, z) => { let b = 0, bd = -9; DIR.forEach(([a, c], i) => { const d = a * x + c * z; if (d > bd) { bd = d; b = i; } }); return b; };

  /* Abstand zu einem geraden Stück Band oder Rohr eintragen */
  function strip([ax, az], [bx, bz], hw, into) {
    const len = Math.hypot(bx - ax, bz - az) || 1e-6, ux = (bx - ax) / len, uz = (bz - az) / len;
    range((ax + bx) / 2, (az + bz) / 2, len / 2 + hw + RIM, (x, z) => {
      const t = Math.max(0, Math.min(len, (x - ax) * ux + (z - az) * uz));
      return Math.hypot(x - ax - ux * t, z - az - uz * t) - hw;
    }, into);
  }
  /* Stücke eines Wegs (Lager-Koordinaten), die über einem anderen Band liegen */
  function overRuns(pts, need) {
    const runs = [];
    let run = null;
    for (let n = 0; n + 1 < pts.length; n++) {
      const [ax, az] = pts[n], [bx, bz] = pts[n + 1], m = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1);
      for (let i = 0; i <= m; i++) {
        const p = [ax + (bx - ax) * i / m, az + (bz - az) * i / m];
        if (distBelt[idx(Math.round(p[0] / CELL), Math.round(p[1] / CELL))] < need) { if (run) run[1] = p; else runs.push(run = [p, p]); } else run = null;
      }
    }
    return runs;
  }
  // Suche: Kosten und Herkunft je Zelle × Richtung (wiederverwendet)
  const guess = new Float32Array(N * N), cost = new Float32Array(N * N * 4), from = new Int32Array(N * N * 4);

  return {
    reset() { distBelt.fill(9); distPipe.fill(9); distHigh.fill(9); },
    addPath({ pts, kind, over, join }) {
      const p = pts.map((q) => toL(...q)), hw = HALF_W[kind];
      for (let n = 0; n + 1 < p.length; n++) strip(p[n], p[n + 1], hw, kind === 'pipe' ? distPipe : distBelt);
      if (kind === 'pipe') return;
      // über Schleusen und andere Brücken führt keine Brücke
      for (const [a, b] of [[p[0], p[1]], ...(join ? [] : [[p[p.length - 1], p[p.length - 2]]])]) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = 0.7 / l; strip(a, [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], hw + 0.2, distHigh); }
      for (const [a, b] of over || []) { const [x, z] = toL(...a), [u, w] = toL(...b), l = Math.hypot(u - x, w - z) || 1, ex = (u - x) / l * 1.6, ez = (w - z) / l * 1.6; strip([x - ex, z - ez], [u + ex, w + ez], hw, distHigh); }
    },
    /* A* von den Anschlüssen der Maschine r zu den freien Anschlüssen des Lagers. Zustand = Zelle × Richtung. */
    search(r, kind, used, maxLen, trunks) {
      const need = HALF_W[kind] + 0.08, own = kind === 'pipe' ? distPipe : distBelt, other = kind === 'pipe' ? distBelt : distPipe, mf = frameOf(r.x, r.z, r.r), sr = r.r - s.r, mc = Math.cos(sr), ms = Math.sin(sr);
      const goals = new Map(), starts = [];
      portsOf('lager').forEach(([x, z, nx, nz, extra], n) => {
        const id = s.u + ':' + n, i = Math.round((x + nx * STUB) / CELL), j = Math.round((z + nz * STUB) / CELL);
        if (used.has(id) || Math.min(dist[idx(i, j)], own[idx(i, j)]) < need) return;
        goals.set(idx(i, j), { id, extra, wall: [x, z], stub: [x + nx * STUB, z + nz * STUB], dir: dirOf(-nx, -nz) });
      });
      // seitlich in ein anderes Band: alle 50 cm an dessen geraden, flachen Stücken
      for (const l of trunks) {
        const p = l.pts.map((q) => toL(...q));
        for (let n = 1; n + 2 < p.length; n++) {
          const [ax, az] = p[n], [bx, bz] = p[n + 1], ax1 = Math.abs(bx - ax) > Math.abs(bz - az) ? 0 : 1, lo = Math.min(p[n][ax1], p[n + 1][ax1]) + 0.9, hi = Math.max(p[n][ax1], p[n + 1][ax1]) - 0.9;
          if (Math.min(Math.abs(bx - ax), Math.abs(bz - az)) > 0.02) continue;
          for (let c = Math.ceil(lo / CELL); c * CELL <= hi; c += 2) for (const side of [-1, 1]) {
            const mid = ax1 ? [ax, c * CELL] : [c * CELL, az], off = (k) => (ax1 ? [mid[0] + side * k, mid[1]] : [mid[0], mid[1] + side * k]);
            const stub = off(STUB), i = Math.round(stub[0] / CELL), j = Math.round(stub[1] / CELL);
            if (Math.max(Math.abs(i), Math.abs(j)) >= HALF) continue;
            const k = idx(i, j), m = idx(Math.round(mid[0] / CELL), Math.round(mid[1] / CELL));
            if (goals.has(k) || Math.min(dist[k], own[k]) < need || distHigh[m] < need) continue;
            goals.set(k, { join: l.u, extra: 0, wall: off(HALF_W.belt + 0.05), stub, dir: ax1 ? dirOf(-side, 0) : dirOf(0, -side) });
          }
        }
      }
      if (!goals.size) return null;
      for (const [x, z, nx, nz, extra] of portsOf(r.t)) {
        const w = mf.toW(x, z), [lx, lz] = toL(w.x, w.z), dx = nx * mc + nz * ms, dz = -nx * ms + nz * mc;
        const sx = lx + dx * STUB, sz = lz + dz * STUB, i = Math.round(sx / CELL), j = Math.round(sz / CELL);
        if (Math.max(Math.abs(i), Math.abs(j)) >= HALF || Math.min(dist[idx(i, j)], own[idx(i, j)]) < need) continue;
        starts.push({ i, j, dir: dirOf(dx, dz), extra, wall: [lx, lz], stub: [sx, sz] });
      }
      if (!starts.length) return null;
      const G = [...goals.keys()].map((k) => [k % N - HALF, Math.floor(k / N) - HALF]);
      guess.fill(-1);
      const est = (i, j) => { const k = idx(i, j); if (guess[k] >= 0) return guess[k]; let b = 1e9; for (const [a, c] of G) b = Math.min(b, Math.abs(a - i) + Math.abs(c - j)); return guess[k] = b * CELL * 1.08; };        // leicht überschätzt: sucht zielstrebiger
      const heap = openHeap(), limit = maxLen + 6 * TURN;
      cost.fill(1e9);
      const nearEnd = (i, j) => est(i, j) < BRIDGE_END || starts.some((q) => Math.abs(q.i - i) + Math.abs(q.j - j) < BRIDGE_END / CELL);
      starts.forEach((q, n) => { const key = idx(q.i, q.j) * 4 + q.dir; if (q.extra < cost[key]) { cost[key] = q.extra; from[key] = -1 - n; heap.push(key, q.extra, q.extra + est(q.i, q.j)); } });
      let end = null;
      while (heap.size()) {
        const { f, key, g } = heap.pop();
        if (f > limit) break;
        if (g > cost[key] + 1e-3) continue;
        const cell = key >> 2, dir = key & 3, i = cell % N - HALF, j = Math.floor(cell / N) - HALF, goal = goals.get(cell);
        if (goal && dir === goal.dir) { end = { key, g, goal }; break; }
        const h0 = height(cell, i, j);
        for (let nd = 0; nd < 4; nd++) {
          if (nd === ((dir + 2) & 3)) continue;
          const turn = nd !== dir;
          // Kurve: auf der Stelle drehen, kostet extra (und gibt den Bogen frei)
          const ni = turn ? i : i + DIR[nd][0], nj = turn ? j : j + DIR[nd][1];
          if (Math.max(Math.abs(ni), Math.abs(nj)) >= HALF) continue;
          const nc = idx(ni, nj);
          const over = own[nc] < need, room = over ? dist[nc] : Math.min(dist[nc], own[nc]), cross = over || other[nc] < need;
          if (room < need || (cross && turn)) continue;                    // Kreuzungen nur gerade
          if (over && (kind === 'pipe' || distHigh[nc] < need || nearEnd(ni, nj))) continue;
          const h1 = turn ? h0 : height(nc, ni, nj), slope = Math.abs(h1 - h0) / CELL;
          if (h1 > 1e5 || slope > 1.1) continue;
          const ng = g + (turn ? TURN : CELL * (1 + slope * 1.5 + (room < need + 0.35 ? NEAR_COST : 0) + (cross ? CROSS : 0))), nk = nc * 4 + nd;
          if (ng < cost[nk] - 1e-3) { cost[nk] = ng; from[nk] = key; heap.push(nk, ng, ng + est(ni, nj)); }
        }
      }
      if (!end) return null;
      // Weg zurückverfolgen, gerade Stücke zusammenfassen
      const cells = [];
      let key = end.key, st = null;
      while (!st) { const c = key >> 2; cells.push([(c % N - HALF) * CELL, (Math.floor(c / N) - HALF) * CELL]); key = from[key]; if (key < 0) st = starts[-1 - key]; }
      cells.reverse();
      const line = straighten([st.stub, ...cells, end.goal.stub], st, end.goal);
      const path = soften([st.wall, ...line, end.goal.wall]), world = ([x, z]) => { const p = F.toW(x, z); return [p.x, p.z]; };
      let len = 0; for (let n = 1; n < path.length; n++) len += Math.hypot(path[n][0] - path[n - 1][0], path[n][1] - path[n - 1][1]);
      const over = kind === 'pipe' ? [] : overRuns(end.goal.join ? path.slice(0, -1) : path, HALF_W[kind] + 0.02);
      if (len > maxLen || over.some(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > BRIDGE_MAX)) return null;
      return { pts: path.map(world), over: over.map((q) => q.map(world)), len, cost: end.g, port: end.goal.id, join: end.goal.join };
    },
  };
}
/* Raster-Weg glätten: gleiche Richtung zusammenfassen und die kleinen Versätze an beiden Enden (Raster gegen
   Anschluss) auf die lange Strecke daneben schieben, damit kein Knick entsteht */
function straighten(p, a, b) {
  const cells = p.slice(1, -1).filter((v, i, l) => !i || Math.hypot(v[0] - l[i - 1][0], v[1] - l[i - 1][1]) > 1e-6);
  const keep = cells.filter((v, i) => { const u = cells[i - 1], w = cells[i + 1]; return !u || !w || Math.abs((v[0] - u[0]) * (w[1] - v[1]) - (v[1] - u[1]) * (w[0] - v[0])) > 1e-6; }).map((v) => v.slice());
  // Enden: die Achse quer zum Anschluss auf dessen genaue Lage setzen (nur bei gerader Ausrichtung zum Raster)
  const fit = (list, end) => {
    if (list.length < 3) return;
    const dx = Math.abs(end.stub[0] - end.wall[0]), dz = Math.abs(end.stub[1] - end.wall[1]), ax = dx < 0.02 ? 0 : dz < 0.02 ? 1 : -1;
    if (ax < 0) return;
    const at = list[0][ax];
    for (const v of list) { if (Math.abs(v[ax] - at) > 1e-6) break; v[ax] = end.stub[ax]; }
  };
  fit(keep, a); keep.reverse(); fit(keep, b); keep.reverse();
  const q = [p[0], ...keep, p[p.length - 1]];
  // Punkte, die fast aufeinander oder auf einer Geraden liegen, weglassen
  for (let i = q.length - 2; i > 0; i--) {
    const u = q[i - 1], v = q[i], w = q[i + 1], l1 = Math.hypot(v[0] - u[0], v[1] - u[1]), l2 = Math.hypot(w[0] - v[0], w[1] - v[1]);
    const c = Math.abs((v[0] - u[0]) * (w[1] - v[1]) - (v[1] - u[1]) * (w[0] - v[0])) / Math.max(1e-6, l1 * l2);
    if (l1 < 0.13 || l2 < 0.13 || c < 0.02) q.splice(i, 1);
  }
  return q;
}
/* Kleiner seitlicher Versatz: als sanftes S über eine längere Strecke ziehen statt als Zickzack */
function soften(q) {
  for (let i = 1; i + 2 < q.length; i++) {
    const [a0, b0, c0, d0] = [q[i - 1], q[i], q[i + 1], q[i + 2]], dir = (u, v) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [(v[0] - u[0]) / l, (v[1] - u[1]) / l, l]; };
    const u = dir(a0, b0), m = dir(b0, c0), w = dir(c0, d0);
    if (m[2] > 0.9 || u[0] * w[0] + u[1] * w[1] < 0.98) continue;
    const e = Math.min(0.8, u[2] * 0.5), f = Math.min(0.8, w[2] * 0.5);
    q[i] = [b0[0] - u[0] * e, b0[1] - u[1] * e]; q[i + 1] = [c0[0] + w[0] * f, c0[1] + w[1] * f];
  }
  return q;
}
