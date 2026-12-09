/* Die Hütte am Startplatz (Prompt 14): steht auf dem Startplaneten jeder Welt an der flachen Stelle, an der
   früher der Aussenposten stand (outpostSite, Lage und Drehung aus dem Seed). Baut das Modell aus
   js/models/hut.js für den aktuellen Reparatur-Zustand, liefert feste Körper (gedrehte Kästen) für die Figur,
   den Startpunkt vor der Veranda und die Abfrage, ob man nah genug zum Reparieren ist.
   Beim Wechsel des Zustands wird der ganze Platz neu gebaut und gebacken (passiert nur beim Reparieren). */
import { anchor, release } from '../core/origin.js';
import { bake } from '../render/shapes.js';
import { outpostSite } from './outpost.js';
import { buildHomestead, HUT, HUT_STEPS } from '../models/hut.js';

export { HUT_STEPS };
export const HUT_LAST = HUT_STEPS.length;         // Zustand „fertig repariert“
const REPAIR_RANGE = 7.5;                          // so nah (m, ab Hüttenmitte) muss man zum Reparieren sein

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

export function createHut(scene, terrain, stage = 0) {
  const L = layout(terrain), { s, toW, hAt, floor } = L;
  const gy = (lx, lz) => hAt(lx, lz) - floor;
  const solids = [];
  let model = null;

  /* fester Kasten in Hütten-Koordinaten: Mitte (lx, lz), halbe Breite/Tiefe, Unter-/Oberkante relativ zum Boden */
  function box(lx, lz, hw, hd, bottom, top, rot = 0) {
    const w = toW(lx, lz), a = s.rot + rot;
    solids.push({ x: w.x, z: w.z, c: Math.cos(a), s: Math.sin(a), hw, hd, bottom: floor + bottom, top: floor + top });
  }
  function buildSolids() {
    solids.length = 0;
    const { W, D, PORCH, RIDGE, chimney: C, generator: G, bench: B, junk: J, steps: S } = HUT;
    const deep = -L.plinth;
    box(0, 0, W / 2 + 0.08, D / 2 + 0.08, deep, RIDGE);                  // Hütte
    box(0, D / 2 + PORCH / 2, W / 2, PORCH / 2, deep, 0);                // Veranda (begehbar)
    for (const sx of [-1, 1]) box(sx * (W / 2 - 0.15), D / 2 + PORCH - 0.12, 0.1, 0.1, 0, 2.3);   // Pfosten
    box(C.x, C.z, C.s / 2, C.s / 2, deep, RIDGE + 0.8);                  // Kamin
    box(G.x, G.z, 0.85, 0.45, gy(G.x, G.z) - 0.5, gy(G.x, G.z) + 1.15, G.rot);
    box(B.x, B.z, 1.02, 0.42, gy(B.x, B.z) - 0.5, gy(B.x, B.z) + 0.94, B.rot);
    for (const j of J) box(j.x, j.z, j.r * 0.75, j.r * 0.75, gy(j.x, j.z) - 0.5, gy(j.x, j.z) + (j.r > 1 ? 0.3 : 0.8));
    // Stufen vor der Tür
    const z1 = D / 2 + PORCH, ground = gy(S.x, z1 + 0.6), rise = -ground, n = Math.max(0, Math.ceil(rise / 0.2) - 1);
    for (let i = 1; i <= n; i++) box(S.x, z1 + 0.05 + i * 0.32 - 0.16, S.w / 2, 0.18, ground - 0.5, -rise * i / (n + 1));
  }

  function build(st) {
    if (model) { scene.remove(model); release(model); model.traverse((m) => m.geometry?.dispose()); }
    model = bake(buildHomestead(st, gy, L.plinth));
    model.rotation.y = s.rot;
    scene.add(model);
    anchor(model, s.x, floor, s.z);
    stage = st;
  }
  build(stage);
  buildSolids();

  const center = { x: s.x, y: floor, z: s.z };
  return {
    site: s, solids, floor,
    get stage() { return stage; },
    setStage(st) { if (st !== stage) build(st); },
    /* Abstand von p zur Hüttenmitte (im Raum, damit die andere Seite des Planeten nicht anschlägt) */
    dist: (p) => Math.hypot(p.x - center.x, p.y - center.y, p.z - center.z),
    near(p) { return this.dist(p) < 60; },
    canRepair(p) { return this.dist(p) < REPAIR_RANGE; },
    /* Welt-Punkte für Staubwolken beim Reparieren (je Schritt dort, wo gearbeitet wird) */
    workSpots(step) {
      const pts = step === 0 ? [[1.5, 3.4, 1.2], [0, 4.0, 0.5], [-1.5, 3.6, 1]] : step === 1 ? [[1.55, 1.4, 2.5], [-0.65, 1.0, 2.5], [3.2, 1.4, -0.45]] : [[HUT.generator.x, 0.8, HUT.generator.z], [-4, 0.5, 2.9], [3.9, 0.3, -3.3]];
      return pts.map(([lx, y, lz]) => { const w = toW(lx, lz); return { x: w.x, y: floor + y, z: w.z }; });
    },
    dispose() {
      if (model) { scene.remove(model); release(model); model.traverse((m) => m.geometry?.dispose()); model = null; }
      solids.length = 0;
    },
  };
}
