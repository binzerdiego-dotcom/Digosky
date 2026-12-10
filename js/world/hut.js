/* Die Hütte am Startplatz (Prompt 14) mit ihrem Hof (Prompt 15): steht auf dem Startplaneten jeder Welt an der
   flachen Stelle, an der früher der Aussenposten stand (outpostSite, Lage und Drehung aus dem Seed). Baut das Modell
   aus js/models/hut.js für den aktuellen Reparatur-Zustand, dazu den Hof aus js/models/yard.js (Beerenbeet,
   Sammelmaschine bzw. ihr Bauplatz, Handelskiste). Liefert feste Körper (gedrehte Kästen) für die Figur, den
   Startpunkt vor der Veranda, Welt-Punkte der Stellen, an denen man etwas tun kann (spot), und die Abfrage, ob man
   nah genug zum Reparieren ist.
   Beim Wechsel des Zustands wird die Hütte neu gebaut und gebacken (passiert nur beim Reparieren und beim ersten
   Bepflanzen des Beets). Der Hof ist klein und wird einzeln neu gebaut. */
import * as THREE from 'three';
import { anchor, release } from '../core/origin.js';
import { bake } from '../render/shapes.js';
import { outpostSite } from './outpost.js';
import { buildHomestead, HUT, HUT_STEPS } from '../models/hut.js';
import { buildCrops, buildCollector, buildCrate, LAMP } from '../models/yard.js';

export { HUT_STEPS };
export const HUT_LAST = HUT_STEPS.length;         // Zustand „fertig repariert“
const REPAIR_RANGE = 7.5;                          // so nah (m, ab Hüttenmitte) muss man zum Reparieren sein
const USE_RANGE = 2.6;                             // so nah (m) muss man an Werkbank, Beet, Maschine, Kiste sein

/* Lage der Hütte: Mitte, Drehung, Umrechnung lokal → Welt, Bodenhöhe (oben = +Y am Startpunkt) */
function layout(terrain) {
  const s = outpostSite(terrain), c = Math.cos(s.rot), sn = Math.sin(s.rot);
  const toW = (lx, lz) => ({ x: s.x + lx * c + lz * sn, z: s.z - lx * sn + lz * c });
  const hAt = (lx, lz) => { const w = toW(lx, lz); return terrain.heightAt(w.x, w.z); };
  // Hüttenboden: knapp über dem höchsten Bodenpunkt unter Hütte und Veranda
  let hi = -1e9, lo = 1e9;
  const { W, D, PORCH } = HUT;
  for (const [lx, lz] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2 + PORCH], [W / 2, D / 2 + PORCH], [0, 0], [-W / 2, 0], [W / 2, 0], [0, -D / 2]]) {
    const h = hAt(lx, lz); hi = Math.max(hi, h); lo = Math.min(lo, h);
  }
  const floor = hi + 0.3;
  return { s, c, sn, toW, hAt, floor, plinth: floor - lo + 0.5 };
}

/* Startpunkt einer neuen Welt: vor der Veranda, Blick auf die Hütte */
export function hutSpawn(terrain) {
  const L = layout(terrain), p = L.toW(1.2, 11.5), door = L.toW(-0.3, 0);
  return { x: p.x, z: p.z, yaw: Math.atan2(door.x - p.x, door.z - p.z) };
}

/* Stellen auf dem Platz (Hütten-Koordinaten, Höhe über dem Boden dort): Mitte zum Benutzen und Höhe der Markierung */
const SPOTS = {
  bench: { x: HUT.bench.x, z: HUT.bench.z, y: 1.6 },
  roof: { x: 1.5, z: 1.2, y: 0, abs: 4.6, range: REPAIR_RANGE },
  door: { x: -0.65, z: HUT.D / 2 + 0.6, y: 0, abs: 2.6, range: REPAIR_RANGE },
  generator: { x: HUT.generator.x, z: HUT.generator.z, y: 1.7, range: REPAIR_RANGE },
  bed: { x: HUT.bed.x, z: HUT.bed.z, y: 0.9, range: 2.6 },
  collector: { x: HUT.collector.x, z: HUT.collector.z, y: 2.2 },
  crate: { x: HUT.crate.x, z: HUT.crate.z, y: 1.9 },
};

/* yard = { bed: bepflanzt?, grow: 0..1, collector: gebaut? } */
export function createHut(scene, terrain, stage = 0, yard = {}) {
  const L = layout(terrain), { s, toW, hAt, floor } = L;
  const gy = (lx, lz) => hAt(lx, lz) - floor;
  const solids = [];
  let model = null, bedClean = !!yard.bed, collectorBuilt = !!yard.collector;

  /* fester Kasten in Hütten-Koordinaten: Mitte (lx, lz), halbe Breite/Tiefe, Unter-/Oberkante relativ zum Boden */
  function box(lx, lz, hw, hd, bottom, top, rot = 0) {
    const w = toW(lx, lz), a = s.rot + rot;
    solids.push({ x: w.x, z: w.z, c: Math.cos(a), s: Math.sin(a), hw, hd, bottom: floor + bottom, top: floor + top });
  }
  function buildSolids() {
    solids.length = 0;
    const { W, D, PORCH, RIDGE, chimney: C, generator: G, bench: B, junk: J, steps: S, crate: T, collector: M } = HUT;
    const deep = -L.plinth;
    box(0, 0, W / 2 + 0.08, D / 2 + 0.08, deep, RIDGE);                  // Hütte
    box(0, D / 2 + PORCH / 2, W / 2, PORCH / 2, deep, 0);                // Veranda (begehbar)
    for (const sx of [-1, 1]) box(sx * (W / 2 - 0.15), D / 2 + PORCH - 0.12, 0.1, 0.1, 0, 2.3);   // Pfosten
    box(C.x, C.z, C.s / 2, C.s / 2, deep, RIDGE + 0.8);                  // Kamin
    box(G.x, G.z, 0.85, 0.45, gy(G.x, G.z) - 0.5, gy(G.x, G.z) + 1.15, G.rot);
    box(B.x, B.z, 1.02, 0.42, gy(B.x, B.z) - 0.5, gy(B.x, B.z) + 0.94, B.rot);
    for (const j of J) box(j.x, j.z, j.r * 0.75, j.r * 0.75, gy(j.x, j.z) - 0.5, gy(j.x, j.z) + (j.r > 1 ? 0.3 : 0.8));
    box(T.x, T.z, 0.62, 0.44, gy(T.x, T.z) - 0.5, gy(T.x, T.z) + 0.85, T.rot);                // Handelskiste
    if (collectorBuilt) box(M.x, M.z, 0.78, 0.7, gy(M.x, M.z) - 0.5, gy(M.x, M.z) + 1.7, M.rot);   // Sammelmaschine
    // Stufen vor der Tür
    const z1 = D / 2 + PORCH, ground = gy(S.x, z1 + 0.6), rise = -ground, n = Math.max(0, Math.ceil(rise / 0.2) - 1);
    for (let i = 1; i <= n; i++) box(S.x, z1 + 0.05 + i * 0.32 - 0.16, S.w / 2, 0.18, ground - 0.5, -rise * i / (n + 1));
  }

  const disposeObj = (o) => { if (!o) return; scene.remove(o); release(o); o.traverse((m) => m.geometry?.dispose()); };
  /* Teil des Platzes als eigenes, gebackenes Stück in die Welt setzen */
  function place(group) {
    const wrap = new THREE.Group(); wrap.add(group);
    const m = bake(wrap);
    m.rotation.y = s.rot;
    scene.add(m);
    anchor(m, s.x, floor, s.z);
    return m;
  }
  function build(st) {
    disposeObj(model);
    model = place(buildHomestead(st, gy, L.plinth, { bedClean }));
    stage = st;
  }

  /* ---------- Hof ---------- */
  let crate = place(buildCrate(gy).group), crops = null, cropKey = -1, coll = null, moving = null, lampOn = null;
  function buildCollectorModel() {
    disposeObj(coll);
    if (moving) { disposeObj(moving.root); moving = null; }
    const c = buildCollector(gy, collectorBuilt);
    coll = place(c.group);
    if (c.moving) {
      // bewegte Teile: gleiche Lage wie die Maschine, nicht gebacken
      const root = new THREE.Group(), inner = new THREE.Group(), C = HUT.collector;
      inner.position.set(C.x, gy(C.x, C.z), C.z); inner.rotation.y = C.rot;
      inner.add(c.moving.rotor, c.moving.lamp, c.moving.fill);
      root.add(inner); root.rotation.y = s.rot;
      root.traverse((o) => { if (o.isMesh) { o.castShadow = o !== c.moving.lamp && o !== c.moving.fill; o.receiveShadow = true; } });
      scene.add(root); anchor(root, s.x, floor, s.z);
      moving = { root, ...c.moving };
      lampOn = null;
    }
  }
  /* Pflanzen im Beet: nur bei sichtbarem Wachstums-Sprung neu bauen */
  function setCrops(planted, grow) {
    const key = !planted ? -1 : grow >= 1 ? 3 : grow >= 0.66 ? 2 : grow >= 0.3 ? 1 : 0;
    if (key === cropKey) return;
    cropKey = key;
    disposeObj(crops); crops = null;
    if (key >= 0) crops = place(buildCrops(gy, [0.08, 0.45, 0.8, 1][key]).group);
  }

  build(stage);
  buildCollectorModel();
  setCrops(bedClean, yard.grow || 0);
  buildSolids();

  const center = { x: s.x, y: floor, z: s.z };
  /* Welt-Punkt einer Stelle (Markierung über dem Ding) */
  function spot(name) {
    const d = SPOTS[name], w = toW(d.x, d.z);
    return { x: w.x, y: d.abs != null ? floor + d.abs : hAt(d.x, d.z) + d.y, z: w.z };
  }
  /* waagrechter Abstand der Figur zu einer Stelle (Höhe grob mitgeprüft) */
  function spotDist(name, p) {
    const d = SPOTS[name], w = toW(d.x, d.z), h = hAt(d.x, d.z);
    if (Math.abs(p.y - h) > 4) return Infinity;
    return Math.hypot(p.x - w.x, p.z - w.z);
  }
  return {
    site: s, solids, floor,
    get stage() { return stage; },
    setStage(st) { if (st !== stage) build(st); },
    /* Beet bepflanzt (erstes Mal: Unkraut weg, Hütte neu bauen) und Wachstum */
    setBed(planted, grow) {
      if (planted !== bedClean) { bedClean = planted; build(stage); }
      setCrops(planted, grow);
    },
    setCollector(built) { if (built !== collectorBuilt) { collectorBuilt = built; buildCollectorModel(); buildSolids(); } },
    /* Sammelmaschine bewegen: läuft (Strom), Füllstand 0..1 */
    animate(dt, running, fill) {
      if (!moving) return;
      if (running) moving.rotor.rotation.x -= dt * 5.5;
      if (lampOn !== running) { lampOn = running; moving.lamp.material = running ? LAMP.on() : LAMP.off(); }
      const k = Math.max(0.02, Math.min(1, fill));
      moving.fill.scale.set(1, k, 1);
    },
    spot, spotDist,
    canUse: (name, p) => spotDist(name, p) < (SPOTS[name].range || USE_RANGE),
    /* Abstand von p zur Hüttenmitte (im Raum, damit die andere Seite des Planeten nicht anschlägt) */
    dist: (p) => Math.hypot(p.x - center.x, p.y - center.y, p.z - center.z),
    near(p) { return this.dist(p) < 60; },
    canRepair(p) { return this.dist(p) < REPAIR_RANGE; },
    /* Welt-Punkte für Staubwolken beim Reparieren (je Schritt dort, wo gearbeitet wird) */
    workSpots(step) {
      const pts = step === 0 ? [[1.5, 3.4, 1.2], [0, 4.0, 0.5], [-1.5, 3.6, 1]] : step === 1 ? [[1.55, 1.4, 2.5], [-0.65, 1.0, 2.5], [3.2, 1.4, -0.45]] : [[HUT.generator.x, 0.8, HUT.generator.z], [-4, 0.5, 2.9], [3.9, 0.3, -3.3]];
      return pts.map(([lx, y, lz]) => { const w = toW(lx, lz); return { x: w.x, y: floor + y, z: w.z }; });
    },
    /* Welt-Punkte für Staub beim Bauen am Hof */
    yardSpots(name) {
      const d = SPOTS[name], out = [];
      for (const [dx, dz] of [[0, 0], [0.8, 0.3], [-0.7, -0.4]]) { const w = toW(d.x + dx, d.z + dz); out.push({ x: w.x, y: hAt(d.x + dx, d.z + dz) + 0.4, z: w.z }); }
      return out;
    },
    dispose() {
      disposeObj(model); model = null;
      disposeObj(crate); crate = null;
      disposeObj(crops); crops = null;
      disposeObj(coll); coll = null;
      if (moving) { disposeObj(moving.root); moving = null; }
      solids.length = 0;
    },
  };
}
