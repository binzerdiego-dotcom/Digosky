/* Sichtbarer Transport in einer Basis (Prompt 17b): zeichnet die Verbindungen aus js/world/route.js als Förderband,
   Doppelband (hin Zutaten, zurück Ware) oder Rohr, lässt die Waren darauf laufen und schickt Fracht-Drohnen, wo kein
   Weg frei ist. Bänder laufen nur, wenn die Maschine läuft, und tragen die Waren, die sie wirklich fördert oder braucht
   (die Anzahl auf dem Band ist nur Anzeige – gerechnet wird in js/player/base.js und factory.js).

   setFlow(u, { run, in: [waren], out: [waren], rate }) sagt je Maschine, was gerade unterwegs ist:
   in = vom Lager zur Maschine, out = von der Maschine zum Lager. */
import * as THREE from 'three';
import { anchor, release } from '../core/origin.js';
import { bakeSteps, bake } from '../render/shapes.js';
import { MAT } from '../render/materials.js';
import { BUILDINGS, tierOf } from '../player/buildings.js';
import { HALF_W } from './route.js';
import { siteOf } from './base.js';
import { LANES, LANE_X, laneMaterials, laneStep, laneSurface, laneLiquid, beltFrame, pipeFrame, gate, chute, itemGeometry, itemShape, itemColor, ITEM_SHAPES, cargoDrone } from '../models/transport.js';

const STEP = 0.12, LIFT = { belt: 0.6, belt2: 0.6, pipe: 0.24 };      // Abstand der Weg-Punkte, Höhe über dem Boden
const SPEED = 0.85, SEE = 95, PER_SHAPE = 220;                        // Band (m/s), Sichtweite der Waren, Instanzen je Form
const RISE = 0.66, DROP = 0.13;                                       // Brücke über einem Band, Einmündung über dem Rand des anderen Bands
const FLY = 5.5;                                                      // Fracht-Drohne (m/s)

/* Weg aus Eckpunkten: Kurven ausrunden, gleichmässig abtasten, sanfte Höhe über dem Gelände. below = Wege, über die
   dieses Band als Brücke führt (link.over); dort bekommen die Punkte das Zeichen over. */
function makePath(link, terrain, y0, y1, C, below) {
  const src = link.pts, R = link.kind === 'belt2' ? 1.0 : link.kind === 'pipe' ? 0.5 : 0.75, fine = [];
  const put = (x, z) => { const l = fine[fine.length - 1]; if (!l || Math.hypot(l[0] - x, l[1] - z) > 0.004) fine.push([x, z]); };
  put(...src[0]);
  for (let i = 1; i + 1 < src.length; i++) {
    const [ax, az] = src[i - 1], [bx, bz] = src[i], [cx, cz] = src[i + 1];
    const l1 = Math.hypot(bx - ax, bz - az), l2 = Math.hypot(cx - bx, cz - bz);
    const r = Math.min(R, l1 * (i === 1 ? 0.55 : 0.5), l2 * (i + 2 === src.length ? 0.55 : 0.5));
    const p = [bx + (ax - bx) / l1 * r, bz + (az - bz) / l1 * r], q = [bx + (cx - bx) / l2 * r, bz + (cz - bz) / l2 * r];
    for (let k = 0; k <= 12; k++) { const t = k / 12, u = 1 - t, w = 0.75; const m = u * u + 2 * u * t * w + t * t; put((p[0] * u * u + bx * 2 * u * t * w + q[0] * t * t) / m, (p[1] * u * u + bz * 2 * u * t * w + q[1] * t * t) / m); }
  }
  put(...src[src.length - 1]);
  let len = 0; const at = [0];
  for (let i = 1; i < fine.length; i++) at.push(len += Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const n = Math.max(4, Math.round(len / STEP)), path = [];
  for (let i = 0, k = 0; i <= n; i++) {
    const s = len * i / n;
    while (k + 2 < at.length && at[k + 1] < s) k++;
    const t = Math.min(1, (s - at[k]) / Math.max(1e-6, at[k + 1] - at[k]));
    path.push({ x: fine[k][0] + (fine[k + 1][0] - fine[k][0]) * t, z: fine[k][1] + (fine[k + 1][1] - fine[k][1]) * t, s });
  }
  const hw = HALF_W[link.kind], ds = len / n;
  for (let i = 0; i <= n; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, p = path[i];
    p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; p.rx = -p.tz; p.rz = p.tx;
  }
  for (const p of path) { p.g = terrain.heightAt(p.x, p.z); p.top = Math.max(p.g, terrain.heightAt(p.x + p.rx * hw, p.z + p.rz * hw), terrain.heightAt(p.x - p.rx * hw, p.z - p.rz * hw)); }
  // Höhe: überall mindestens LIFT über dem Boden, an den Enden auf Höhe der Schleuse, höchstens 45 % Steigung
  const lift = LIFT[link.kind], y = path.map((p) => p.top + lift), low = path.map((p) => p.top + lift * 0.75);
  for (const [a, b] of link.over || []) {
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, half = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2 + 0.12;
    path.forEach((p, i) => {
      if (Math.hypot(p.x - mx, p.z - mz) > half) return;
      let h = p.top;
      for (const q of below) for (const v of q) if (Math.hypot(v.x + C.x - p.x, v.z + C.z - p.z) < 1.2) h = Math.max(h, v.y + C.y);
      p.over = true; low[i] = y[i] = Math.max(y[i], h + RISE);
    });
  }
  const slope = 0.45 * ds, flatN = Math.ceil(0.6 / ds);
  for (let i = 0; i <= flatN && i <= n; i++) { y[i] = Math.max(y[i], y0); y[n - i] = Math.max(y[n - i], y1); }
  for (let i = 1; i <= n; i++) y[i] = Math.max(y[i], y[i - 1] - slope);
  for (let i = n - 1; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - slope);
  for (let pass = 0; pass < 14; pass++) for (let i = 1; i < n; i++) if (i > flatN * 0.7 && i < n - flatN * 0.7) y[i] = Math.max(low[i], (y[i - 1] + y[i] * 2 + y[i + 1]) / 4);
  for (let i = 0; i <= n; i++) {
    const p = path[i], dy = (y[Math.min(n, i + 1)] - y[Math.max(0, i - 1)]) / ((Math.min(n, i + 1) - Math.max(0, i - 1)) * ds), l = Math.hypot(1, dy);
    p.ty = dy / l; p.th = 1 / l; p.x -= C.x; p.z -= C.z; p.y = y[i] - C.y; p.g -= C.y;
  }
  return path;
}

export function createTransport(scene, terrain) {
  const mats = laneMaterials(), root = new THREE.Group();
  const solids = [], C = { x: 0, y: 0, z: 0 };
  let links = [], lanes = [], drones = [], built = null, placed = false;
  scene.add(root);
  /* Waren: je Form ein Instanzen-Netz */
  const shapes = {}, m4 = new THREE.Matrix4(), col = new THREE.Color(), counts = {};
  for (const s of ITEM_SHAPES) {
    const im = new THREE.InstancedMesh(itemGeometry(s), MAT.vertex(), PER_SHAPE);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(PER_SHAPE * 3).fill(1), 3);
    im.count = 0; im.visible = false; im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true;
    shapes[s] = im; root.add(im);
  }
  const dropBuilt = () => { if (built) { root.remove(built); built.traverse((o) => o.geometry?.dispose()); built = null; } for (const d of drones) root.remove(d.f.root); drones = []; };

  /* plan = Ergebnis von planLinks, recs = Gebäude der Basis. Gebaut wird ein Weg nach dem andern (yield dazwischen),
     getauscht erst am Schluss: bis dahin laufen die alten Bänder weiter. */
  function* build(plan, recs) {
    if (!plan.length) { dropBuilt(); lanes = []; solids.length = 0; links = plan; return; }
    const C = { x: 0, y: 0, z: 0 }, lanes = [], next = { C, lanes, drones: [], solids: [] };
    const byU = new Map(recs.map((r) => [r.u, r])), first = byU.get(plan[0].to);
    const site = new Map(), siteFor = (r) => { let s = site.get(r.u); if (!s) site.set(r.u, s = siteOf(terrain, r.t, r.x, r.z, r.r)); return s; };
    C.x = first.x; C.z = first.z; C.y = siteFor(first).floor;
    const all = new THREE.Group(), belts = [], flows = [], paths = new Map();
    const lane = (link, path, x, dir, key) => {
      const len = path[path.length - 1].s;
      const l = { key, no: lanes.length % LANES, u: link.u, kind: link.kind, dir, x, path, len, k: 0, run: false, ids: [], gap: 2.6, wait: 0, n: 0, into: null, fed: false, items: [], fresh: true,
        mid: { x: path[path.length >> 1].x, z: path[path.length >> 1].z } };
      lanes.push(l); return l;
    };
    for (const link of plan) {
      const fixed = new THREE.Group();
      const a = byU.get(link.u), b = byU.get(link.to), sa = siteFor(a), sb = siteFor(b);
      if (link.kind === 'drone') { addDrone(next, link, a, b, sa, sb); continue; }
      const lift = LIFT[link.kind], end1 = link.pts[link.pts.length - 1];
      // Einmündung: Stelle auf dem anderen Band, dort etwas höher enden
      let into = null;
      if (link.join) { const l = lanes.find((q) => q.u === link.join); let bd = 1e9; l.path.forEach((p) => { const d = Math.hypot(p.x + C.x - end1[0], p.z + C.z - end1[1]); if (d < bd) { bd = d; into = { lane: l, s: p.s, y: p.y + C.y }; } }); }
      const path = makePath(link, terrain, sa.floor + lift - 0.05, into ? into.y + DROP : sb.floor + lift - 0.05, C, [...paths.values()]), hw = HALF_W[link.kind], end = path[path.length - 1];
      if (link.kind !== 'pipe') paths.set(link.u, path);
      yield;
      gate(fixed, { x: path[0].x, z: path[0].z, a: Math.atan2(path[0].tx, path[0].tz), y: path[0].y, g: path[3].g, hw, pipe: link.kind === 'pipe' });
      if (into) chute(fixed, { x: end.x, z: end.z, a: Math.atan2(end.tx, end.tz), y: end.y, hw });
      else gate(fixed, { x: end.x, z: end.z, a: Math.atan2(-end.tx, -end.tz), y: end.y, g: path[path.length - 4].g, hw, pipe: link.kind === 'pipe', back: 0.3 });
      if (link.kind === 'pipe') {
        const l = lane(link, path, 0, 1, link.u + ':out');
        for (const piece of pipeFrame(fixed, path)) flows.push(laneLiquid(piece, 0.082, 1, l.no, a.res));
      } else {
        const both = link.kind === 'belt2';
        yield;
        beltFrame(fixed, path, hw, both);
        yield;
        if (both || link.flow === 'in') { const l = lane(link, path, both ? LANE_X : 0, 1, link.u + ':out'); l.into = into; belts.push(laneSurface(path, l.x, 1, l.no)); }
        if (both || link.flow === 'out') { const l = lane(link, path, both ? -LANE_X : 0, -1, link.u + ':in'); belts.push(laneSurface(path, l.x, -1, l.no)); }
      }
      addSolids(next, path, hw, link.kind === 'pipe' ? 0.12 : 0.06);
      all.add(bake(fixed));
      yield;
    }
    const made = yield* bakeSteps(all);
    for (const [list, mat] of [[belts, mats.belt], [flows, mats.flow]]) {
      if (!list.length) continue;
      const m = new THREE.Mesh(joinLanes(list), mat); m.receiveShadow = true; made.add(m);
    }
    swap(next, made, plan);
  }
  /* Neue Bänder einsetzen; was auf gleich langen Bahnen unterwegs war, fährt weiter */
  function swap(next, made, plan) {
    const old = new Map(lanes.map((l) => [l.key, l]));
    for (const l of next.lanes) {
      const was = old.get(l.key);
      if (!was) continue;
      Object.assign(l, { k: was.k, run: was.run, ids: was.ids, gap: was.gap, n: was.n, fresh: false });
      if (Math.abs(was.len - l.len) < 0.3) l.items = was.items;
    }
    dropBuilt();
    lanes = next.lanes; drones = next.drones; links = plan;
    solids.length = 0; solids.push(...next.solids);
    Object.assign(C, next.C);
    if (placed) release(root);
    anchor(root, C.x, C.y, C.z); placed = true;
    for (const d of drones) root.add(d.f.root);
    built = made; root.add(built);
  }
  /* Lauf-Flächen mit dem Attribut aLane zusammenlegen (bake kennt nur position, normal, uv) */
  function joinLanes(list) {
    const g = new THREE.BufferGeometry();
    for (const k of Object.keys(list[0].attributes)) {
      const size = list[0].attributes[k].itemSize, out = new Float32Array(list.reduce((n, q) => n + q.attributes[k].array.length, 0));
      let o = 0; for (const q of list) { out.set(q.attributes[k].array, o); o += q.attributes[k].array.length; }
      g.setAttribute(k, new THREE.BufferAttribute(out, size));
    }
    list.forEach((q) => q.dispose());
    return g;
  }
  /* feste Körper: gerade Stücke als gedrehte Kästen */
  function addSolids({ C, solids }, path, hw, over) {
    for (let i = 0; i + 1 < path.length;) {
      let j = i + 1;
      while (j + 1 < path.length && path[j].s - path[i].s < 2.4 && path[j].tx * path[i].tx + path[j].tz * path[i].tz > 0.97 && Math.abs(path[j].y - path[i].y) < 0.3) j++;
      const p = path[i], q = path[j], a = Math.atan2(q.x - p.x, q.z - p.z);
      solids.push({ x: (p.x + q.x) / 2 + C.x, z: (p.z + q.z) / 2 + C.z, c: Math.cos(a), s: Math.sin(a), hw: hw + 0.05, hd: Math.hypot(q.x - p.x, q.z - p.z) / 2 + 0.04,
        bottom: Math.min(p.g, q.g) - 0.4 + C.y, top: Math.max(p.y, q.y) + over + C.y });
      i = j;
    }
  }
  function addDrone({ C, drones }, link, a, b, sa, sb) {
    const f = cargoDrone(), H = (r) => BUILDINGS[r.t].size[1] * 0.35 + 3.4;
    f.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    drones.push({ f, u: link.u, flow: link.flow, a: [a.x - C.x, sa.floor - C.y + H(a), a.z - C.z], b: [b.x - C.x, sb.floor - C.y + H(b), b.z - C.z], k: 0, run: false, t: 0, len: Math.hypot(a.x - b.x, a.z - b.z) });
  }

  const px = new THREE.Vector3(), py = new THREE.Vector3(), pz = new THREE.Vector3();
  function placeItem(l, it) {
    const n = l.path.length - 1, f = Math.max(0, Math.min(n - 0.001, it.s / l.len * n)), i = Math.floor(f), t = f - i, p = l.path[i], q = l.path[i + 1];
    const shape = itemShape(it.id), im = shapes[shape], c = counts[shape];
    if (c >= PER_SHAPE) return;
    const ty = p.ty + (q.ty - p.ty) * t, th = p.th + (q.th - p.th) * t, tx = p.tx + (q.tx - p.tx) * t, tz = p.tz + (q.tz - p.tz) * t, hl = Math.hypot(tx, tz) || 1;
    py.set(-tx / hl * ty, th, -tz / hl * ty); pz.set(tx / hl * th, ty, tz / hl * th);
    const cs = Math.cos(it.a), sn = Math.sin(it.a);
    px.crossVectors(py, pz);
    const ax = px.x * cs - pz.x * sn, ay = px.y * cs - pz.y * sn, az = px.z * cs - pz.z * sn;
    pz.set(px.x * sn + pz.x * cs, px.y * sn + pz.y * cs, px.z * sn + pz.z * cs); px.set(ax, ay, az);
    const x = l.x + it.o;
    m4.makeBasis(px, py, pz).setPosition(p.x + (q.x - p.x) * t + p.rx * x + py.x * 0.005, p.y + (q.y - p.y) * t + py.y * 0.005, p.z + (q.z - p.z) * t + p.rz * x + py.z * 0.005);
    im.setMatrixAt(c, m4); im.setColorAt(c, itemColor(it.id, col));
    counts[shape]++;
  }
  /* neue Ware am Anfang der Bahn; kleine Unterschiede in Lage und Drehung aus der laufenden Nummer */
  const spawn = (l, s) => { const k = l.n++; return { id: l.ids[k % l.ids.length], s, a: Math.sin(k * 12.9898) * 0.22, o: Math.sin(k * 78.233) * 0.03 }; };

  return {
    solids, build,
    links: () => links,
    setFlow(u, f) {
      for (const l of lanes) if (l.u === u) {
        l.ids = (l.dir > 0 ? f.out : f.in) || []; l.run = f.run && (l.ids.length > 0 || l.kind === 'pipe'); l.gap = f.gap || 2.6;
        // beim Laden liegt schon Ware auf dem Band
        if (l.fresh && l.run && l.kind !== 'pipe') { for (let s = 0.4; s < l.len - 0.3; s += l.gap * SPEED) l.items.push(spawn(l, l.dir > 0 ? s : l.len - s)); l.k = 1; l.wait = l.gap * 0.8; }
        l.fresh = false;
      }
      for (const d of drones) if (d.u === u) d.run = f.run;
    },
    tick(dt, focus) {
      if (!placed) return;
      const fx = focus.x - C.x, fz = focus.z - C.z;
      for (const s of ITEM_SHAPES) counts[s] = 0;
      // Ein Band läuft auch, wenn nur ein einmündendes Band Ware bringt (einmündende stehen immer hinter ihrem Ziel)
      for (const l of lanes) l.fed = false;
      for (let i = lanes.length - 1; i >= 0; i--) { const l = lanes[i]; if (l.into && (l.run || l.fed)) l.into.lane.fed = true; }
      for (const l of lanes) {
        l.k += Math.max(-dt / 0.8, Math.min(dt / 1.2, (l.run || l.fed ? 1 : 0) - l.k));
        const ds = SPEED * l.k * dt;
        mats.offsets[l.no] = (mats.offsets[l.no] + laneStep(ds)) % 1024;
        if (l.kind === 'pipe') continue;
        for (const it of l.items) it.s += ds * l.dir;
        const over = l.into && l.items.find((it) => it.s >= l.len - 0.12);
        if (over) {                                          // fällt auf das andere Band, wenn dort gerade Platz ist (sonst verschwindet sie)
          const { lane: t, s } = l.into;
          if (t.items.every((it) => Math.abs(it.s - s) > 0.34)) t.items.push({ ...over, s, a: over.a + 1.2 });
        }
        l.items = l.items.filter((it) => it.s > 0.12 && it.s < l.len - 0.12);
        if (l.k > 0.6 && l.run && (l.wait -= dt * l.k) <= 0 && l.ids.length) { l.items.push(spawn(l, l.dir > 0 ? 0.14 : l.len - 0.14)); l.wait = l.gap; }
        if (Math.hypot(l.mid.x - fx, l.mid.z - fz) < SEE) for (const it of l.items) placeItem(l, it);
      }
      for (const s of ITEM_SHAPES) { const im = shapes[s], c = counts[s]; im.count = c; im.visible = c > 0; if (c) { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; } }
      for (const d of drones) flyDrone(d, dt);
    },
    dispose() {
      dropBuilt(); lanes = []; solids.length = 0; scene.remove(root); if (placed) release(root);
      for (const s of ITEM_SHAPES) { shapes[s].geometry.dispose(); shapes[s].dispose(); }
      for (const m of [mats.belt, mats.flow]) { m.map.dispose(); m.dispose(); }
    },
  };

  /* Pendelflug: a = Maschine, b = Lager. Lädt je 2 s über dem Gebäude, fliegt im Bogen hinüber. */
  function flyDrone(d, dt) {
    const fly = d.len / FLY + 1.5, wait = 2.2, T = 2 * (fly + wait);
    const parked = d.t % T < wait * 0.5;                      // ohne Betrieb wartet sie über der Maschine
    if (d.run || !parked) d.t += dt;
    const t = d.t % T, out = t < wait + fly, u = out ? Math.max(0, t - wait) / fly : 1 - Math.max(0, t - 2 * wait - fly) / fly;
    const e = u * u * (3 - 2 * u), arc = Math.sin(e * Math.PI) * 1.6, dip = u <= 0 || u >= 1 ? Math.sin(Math.min(1, ((out ? t : t - wait - fly) % (wait + 0.001)) / wait) * Math.PI) * 1.3 : 0;
    const { root: g, rotors, cargo } = d.f, dx = d.b[0] - d.a[0], dz = d.b[2] - d.a[2], v = 6 * u * (1 - u);
    g.position.set(d.a[0] + dx * e, d.a[1] + (d.b[1] - d.a[1]) * e + arc - dip + Math.sin(d.t * 2.6) * 0.05, d.a[2] + dz * e);
    const want = Math.atan2(dx, dz) + (out ? 0 : Math.PI);
    d.yaw = d.yaw === undefined ? want : d.yaw + Math.atan2(Math.sin(want - d.yaw), Math.cos(want - d.yaw)) * Math.min(1, dt * 2.5);
    g.rotation.set(0.2 * v / 1.5, d.yaw, 0, 'YXZ');
    for (const r of rotors) r.rotation.y += 38 * dt * r.userData.dir;
    // beladen: vom Lager zur Maschine mit Zutaten (flow 'out' oder 'both'), zum Lager mit Ware (flow 'in' oder 'both')
    cargo.visible = out ? d.flow !== 'out' && t > wait * 0.5 || d.flow !== 'in' && t < wait * 0.5 : d.flow !== 'out' && t < wait * 1.5 + fly || d.flow !== 'in' && t > wait * 1.5 + fly;
  }
}
export const hasStore = (r) => !!tierOf(r.t, r.tier).store;
