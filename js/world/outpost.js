/* Aussenposten am Startpunkt jeder Welt: Wohnmodul auf Betonsockel, Kisten, Terminal, Tank, Solarpaneele
   und Laternen. Lage und Drehung kommen aus dem Seed der Welt (immer gleich). Liefert feste Körper
   (gedrehte Kästen) für die Figur und eine Freifläche, auf der weder Bäume noch Gras wachsen.
   Der Posten steht am Startpunkt (Richtung +Y vom Planetenmittelpunkt); dort ist „oben“ +Y und er wird
   flach mit heightAt(x, z) aufgebaut. Die Abfragen (inOutpost, Nähe) rechnen im Raum, damit sie auf der
   anderen Seite des Planeten nicht fälschlich anschlagen. */
import * as THREE from 'three';
import { rng, mixSeed } from '../core/rng.js';
import { anchor, release } from '../core/origin.js';
import { bake } from '../render/shapes.js';
import { disposeTree } from '../render/materials.js';
import { buildHabitat, buildFoundation, buildCrate, buildTerminal, buildTank, buildSolar, buildLamp, buildDrillRig, buildLandingPad, buildAirlock, AIRLOCK } from '../models/outpost.js';
import { buildBench } from '../models/stationlife.js';
import { createDoor, atCabin } from './door.js';
import { createPadLights, squareLamps } from './padlights.js';

const PORCH = 6.8;                // so weit reicht der Sockel nach vorn und hinten (m), vorn als Vorplatz mit Bänken (20a)
const CLEAR_RADIUS = 15;          // Freifläche um die Mitte (m)
export const PAD_HALF = 6.5;      // Landefeld (09b): halbe Seite der Betonplatte (m)
const sites = new WeakMap();      // Gelände → Platz (einmal berechnet)

/* Flache Stelle nahe dem Ursprung (auch Startpunkt der Figur) */
export function outpostSite(terrain) {
  if (sites.has(terrain)) return sites.get(terrain);
  let best = null;
  for (let i = 0; i < 120; i++) {
    const a = i * 2.4, r = 20 + i * 9, x = Math.cos(a) * r, z = Math.sin(a) * r;
    let sl = 0;
    for (let k = 0; k < 6; k++) { const b = k / 6 * 6.283; sl += Math.abs(terrain.heightAt(x + Math.cos(b) * 16, z + Math.sin(b) * 16) - terrain.heightAt(x, z)); }
    if (!best || sl < best.sl) best = { x, z, sl };
  }
  const r = rng(mixSeed(terrain.seed, 0, 0, 501));
  // Der Posten steht rechts vor dem Startpunkt; Figur bei (x, z), Schiff bei z + 16
  const site = { spawn: { x: best.x, z: best.z }, x: best.x + 17, z: best.z + 8, rot: -Math.PI / 2 + r.range(-0.35, 0.35) };
  site.y = terrain.heightAt(site.x, site.z);
  // Landefeld (09b): die flachste Stelle im Umkreis von 8 m um den alten Schiffsplatz (16 m vor der Figur).
  // Oberkante knapp über dem höchsten Bodenpunkt der Platte.
  const span = (x, z) => {
    let hi = -1e9, lo = 1e9;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      const h = terrain.heightAt(x + i * PAD_HALF / 2, z + j * PAD_HALF / 2);
      hi = Math.max(hi, h); lo = Math.min(lo, h);
    }
    return { hi, lo };
  };
  let pad = null;
  for (let k = 0; k < 17; k++) {
    const a = k * 0.785, r = k === 0 ? 0 : k <= 8 ? 4 : 8;
    const x = best.x + Math.sin(a) * r, z = best.z + 16 + Math.cos(a) * r;
    if (Math.hypot(x - site.x, z - site.z) < 17) continue;
    const sp = span(x, z), cost = sp.hi - sp.lo + r * 0.03;          // bei Gleichstand: nahe am alten Platz
    if (!pad || cost < pad.cost) pad = { x, z, rot: 0, cost, ...sp };
  }
  pad.top = pad.hi + 0.14; pad.bottom = pad.lo - 0.6; pad.y = pad.top;
  site.pad = pad;
  sites.set(terrain, site);
  return site;
}

/* Liegt die Welt-Position p auf der Freifläche des Postens? (für Bäume, Felsen und Gras) */
export function inOutpost(terrain, p, margin = 0) {
  const s = outpostSite(terrain), d = s.pad;
  return Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) < CLEAR_RADIUS + margin
    || Math.hypot(p.x - d.x, p.y - d.y, p.z - d.z) < PAD_HALF * 1.45 + margin;
}
/* Abstand zum Posten (für die Kollision der Figur nur in der Nähe) */
export function outpostDist(terrain, p) {
  const s = outpostSite(terrain);
  return Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z);
}

/* opts.mining: Bergbau-Aussenposten (Asteroiden, Prompt 08) – zusätzlich ein Bohrturm mit Förderband hinter dem Wohnmodul
   und Erzkisten */
export function createOutpost(scene, terrain, opts = {}) {
  const s = outpostSite(terrain);
  const c = Math.cos(s.rot), sn = Math.sin(s.rot);
  // lokale Lage (lx, lz) → Welt; Drehung wie Object3D.rotation.y
  const toW = (lx, lz) => ({ x: s.x + lx * c + lz * sn, z: s.z - lx * sn + lz * c });
  const hAt = (lx, lz) => { const w = toW(lx, lz); return terrain.heightAt(w.x, w.z); };
  const root = new THREE.Group(), solids = [], parts = [];

  /* Teil aufstellen: lx/lz lokal, Höhe vom Gelände (oder fest), eigene Drehung; optional fester Kasten */
  function place(obj, lx, lz, rot = 0, y = null, box = null) {
    if (obj.children.length) obj = bake(obj);
    const w = toW(lx, lz), wy = y ?? terrain.heightAt(w.x, w.z) - 0.03;
    obj.rotation.y = s.rot + rot;
    scene.add(obj); anchor(obj, w.x, wy, w.z); parts.push(obj);
    if (box) solids.push({ x: w.x, z: w.z, c: Math.cos(s.rot + rot), s: Math.sin(s.rot + rot), hw: box[0], hd: box[1], bottom: wy - 1, top: wy + box[2] });
    return obj;
  }

  // Sockel: oben waagrecht, knapp über dem höchsten Bodenpunkt
  let hi = -1e9, lo = 1e9;
  for (const [lx, lz] of [[-3.3, -PORCH], [3.3, -PORCH], [-3.3, PORCH], [3.3, PORCH], [0, 0], [0, PORCH + 1]]) { const h = hAt(lx, lz); hi = Math.max(hi, h); lo = Math.min(lo, h); }
  const floor = hi + 0.3, fh = floor - lo + 0.6;
  // Stufen vor der Tür, je nach Höhenunterschied zum Boden
  const rise = floor - hAt(0, PORCH + 1), n = Math.max(0, Math.ceil(rise / 0.22) - 1), steps = [];
  for (let i = 1; i <= n; i++) steps.push(-rise * i / (n + 1));
  place(buildFoundation(fh, steps, PORCH * 2), 0, 0, 0, floor, [3.3, PORCH, 0]);
  Object.assign(solids.at(-1), { bottom: floor - fh, walk: true });
  steps.forEach((top, i) => { place(new THREE.Group(), 0, PORCH + 0.25 + i * 0.5, 0, floor + top, [0.9, 0.25, 0]); Object.assign(solids.at(-1), { bottom: floor - fh, walk: true }); });
  place(buildHabitat(), 0, 0, 0, floor, [2.95, 4.6, 3.75]);
  // Schleuse mit Schiebetür (20a): hier gehen die Leute hinein und kommen heraus
  const lockAt = 4.55, lock = buildAirlock(), A = AIRLOCK, jamb = (A.w - A.door) / 4;
  place(lock.group, 0, lockAt, 0, floor);
  const leaves = new THREE.Group(); leaves.add(...lock.leaves);
  // Ein warmes Licht über dem Vorplatz, brennt von der Dämmerung bis zum Morgen
  const lamp = new THREE.PointLight(0xffdfb4, 0, 19, 2); lamp.position.set(0.9, 3.1, 3.2); leaves.add(lamp);
  const doorAt = toW(0, lockAt); leaves.rotation.y = s.rot; scene.add(leaves); anchor(leaves, doorAt.x, floor, doorAt.z); parts.push(leaves);
  const wall = (lx, lz, hw, hd, bottom, top) => { const w = toW(lx, lz), b = { x: w.x, z: w.z, c, s: sn, hw, hd, bottom: floor + bottom, top: floor + top }; solids.push(b); return b; };
  for (const k of [-1, 1]) { wall(k * (A.w / 2 - 0.07), lockAt + A.d / 2, 0.08, A.d / 2, 0, A.h); wall(k * (A.door / 2 + jamb), lockAt + A.d - 0.06, jamb, 0.09, 0, A.h); }
  wall(0, lockAt + A.d / 2, A.w / 2 + 0.1, A.d / 2 + 0.1, A.h - 0.22, A.h + 0.05);
  const leaf = wall(0, lockAt + A.d - 0.06, A.door / 2, 0.06, 0, 2.1); leaf.door = true;
  const door = createDoor({ solid: leaf, low: floor, high: floor + 2.1, move: lock.open, near: atCabin(leaf, A.d) });
  // Zwei Bänke links und rechts der Schleuse
  const benches = [{ x: -2.16, z: 4.98 }, { x: 2.16, z: 4.98 }];
  for (const b of benches) { const g = new THREE.Group(); buildBench(g, { x: 0, z: 0, yaw: 0 }); place(g, b.x, b.z, 0, floor, [1.0, 0.33, 0.85]); }

  // Kisten neben der Tür, eine gestapelt
  place(buildCrate(0x4f6b5a), 3.9, 3.6, 0.15, null, [0.65, 0.5, 0.9]);
  place(buildCrate(0xb8572a, 1.0, 0.8, 0.8), 4.0, 5.0, -0.25, null, [0.55, 0.45, 0.8]);
  const top = toW(3.9, 3.6);
  place(buildCrate(0x5a6470, 0.9, 0.7, 0.7), 3.9, 3.6, 0.5, terrain.heightAt(top.x, top.z) - 0.03 + 0.9, null);
  solids.push({ ...solids.at(-2), top: solids.at(-2).top + 0.7 });
  place(buildCrate(0x4f6b5a, 1.4, 0.7, 1.0), -4.2, -2.5, 0.4, null, [0.75, 0.55, 0.7]);

  // Terminal vor dem Eingang, Tank hinten, Solarpaneele, Laternen
  place(buildTerminal(), -2.4, 7.2, 0.35, null, [0.3, 0.3, 1.4]);
  place(buildTank(), -5.3, 2.0, Math.PI / 2, null, [0.8, 2.6, 1.8]);
  place(buildSolar(), 5.6, -2.0, 0.1, null, [0.2, 0.2, 1.4]);
  place(buildSolar(), 5.8, -5.2, 0.1, null, [0.2, 0.2, 1.4]);
  place(buildLamp(), 3.8, 7.0, Math.PI, null, [0.15, 0.15, 3]);
  place(buildLamp(), -4.6, -5.8, 0, null, [0.15, 0.15, 3]);

  // Landefeld (09b) mit Leitlichtern und Anflug-Linie nach -Z (weg vom Posten)
  const pd = s.pad;
  const padObj = buildLandingPad(pd.top - pd.bottom, PAD_HALF);
  scene.add(padObj); anchor(padObj, pd.x, pd.top, pd.z); parts.push(padObj);
  const padSolid = { x: pd.x, z: pd.z, c: 1, s: 0, hw: PAD_HALF, hd: PAD_HALF, bottom: pd.bottom, top: pd.top, pad: true, walk: true };
  solids.push(padSolid);
  const approach = [];
  for (let i = 0; i < 6; i++) approach.push([0, -PAD_HALF - 2.5 - i * 3.2]);
  const lights = createPadLights({ ring: squareLamps(PAD_HALF - 0.8, 4), approach });
  // Anflug-Lampen stehen im Gras: jede auf ihre eigene Bodenhöhe setzen
  scene.add(lights.group); anchor(lights.group, pd.x, pd.top, pd.z); parts.push(lights.group);
  lights.group.traverse((o) => {
    if (!o.isInstancedMesh) return;
    const m = new THREE.Matrix4(), v = new THREE.Vector3();
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m); v.setFromMatrixPosition(m);
      if (Math.abs(v.x) > PAD_HALF + 1 || Math.abs(v.z) > PAD_HALF + 1) {
        m.elements[13] += terrain.heightAt(pd.x + v.x, pd.z + v.z) - pd.top - 0.02; o.setMatrixAt(i, m);
      }
    }
    o.instanceMatrix.needsUpdate = true;
  });
  const halo = lights.group.children.find((o) => o.isPoints);
  const hp = halo.geometry.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i), z = hp.getZ(i);
    if (Math.abs(x) > PAD_HALF + 1 || Math.abs(z) > PAD_HALF + 1) hp.setY(i, terrain.heightAt(pd.x + x, pd.z + z) - pd.top + 0.18);
  }
  hp.needsUpdate = true;

  if (opts.mining) {
    // Bohrturm: waagrecht auf dem höchsten Punkt seiner Grundfläche, Förderband zeigt zur Seite des Postens
    let top = -1e9;
    for (const [lx, lz] of [[-2.3, -12.3], [2.3, -12.3], [-2.3, -7.7], [2.3, -7.7], [0, -10], [7.5, -10]]) top = Math.max(top, hAt(lx, lz));
    place(buildDrillRig(), 0, -10, 0, top - 0.05, [2.3, 2.3, 0.35]);
    solids.push({ ...solids.at(-1), hw: 0.3, hd: 0.3, top: top + 12 });
    // Erzkisten am Ende des Förderbands
    place(buildCrate(0x6a4a36, 1.3, 0.9, 1.0), 8.6, -8.9, 0.2, null, [0.7, 0.55, 0.9]);
    place(buildCrate(0x5a6470, 1.1, 0.8, 0.9), 9.0, -11.2, -0.3, null, [0.6, 0.5, 0.8]);
  }

  /* Liegt (x, z) in der Grundfläche des Kastens b, um r vergrössert? */
  const within = (b, x, z, r) => { const dx = x - b.x, dz = z - b.z; return Math.abs(dx * b.c - dz * b.s) < b.hw + r && Math.abs(dx * b.s + dz * b.c) < b.hd + r; };
  const walks = solids.filter((b) => b.walk), blocks = solids.filter((b) => !b.walk && !b.door);
  /* Boden, auf dem man geht: Gelände, Sockel, Stufen oder Landefeld */
  const groundAt = (x, z) => { let y = terrain.heightAt(x, z); for (const b of walks) if (b.top > y && within(b, x, z, 0)) y = b.top; return y; };

  return {
    site: s, solids, pad: pd, benches,
    /* Schleuse für die Leute (npc/places.js): Tür, Stehplätze innen, Warteplätze davor, Bereich, der die Tür offen hält */
    lock: {
      door,
      slots: [[-0.36, lockAt + 0.62], [0.36, lockAt + 0.72]],
      wait: [[1.25, PORCH + n * 0.5 + 0.75], [-0.95, PORCH + n * 0.5 + 1.0], [0.6, PORCH + n * 0.5 + 1.9]],
      zone: { x0: -A.w / 2, x1: A.w / 2, z0: lockAt, z1: PORCH + n * 0.5 + 0.2 },
    },
    update(dt, player, hour = 12) {
      door.update(dt, player);
      const dusk = Math.max(0, Math.min(1, Math.max(hour - 17, 7.8 - hour)));
      lamp.intensity += (44 * dusk - lamp.intensity) * (1 - Math.exp(-dt * 3));
    },
    /* Für das Wegenetz: Höhe des Bodens, und ob hier jemand gehen kann (weder Hindernis noch Kante noch Landefeld) */
    height(lx, lz) { const w = toW(lx, lz); return groundAt(w.x, w.z); },
    walkable(lx, lz) {
      const w = toW(lx, lz), y = groundAt(w.x, w.z);
      if (within(padSolid, w.x, w.z, 0.4)) return false;
      for (const b of blocks) if (b.top > y + 0.45 && b.bottom < y + 1.9 && within(b, w.x, w.z, 0.3)) return false;
      for (const b of walks) if (b.top > y + 0.45 && within(b, w.x, w.z, 0.28)) return false;
      // auf Sockel und Stufen: nicht bis an die Kante
      if (y > terrain.heightAt(w.x, w.z)) for (const [ex, ez] of [[0.24, 0], [-0.24, 0], [0, 0.24], [0, -0.24]]) if (groundAt(w.x + ex, w.z + ez) < y - 0.45) return false;
      return true;
    },
    /* Platz im Rahmen des Postens → Welt */
    place(lx, lz, yaw) { const w = toW(lx, lz); return { x: w.x, y: groundAt(w.x, w.z), z: w.z, yaw: s.rot + yaw }; },
    /* Für die Leute (19b): wie hoch der Boden über p liegt (mit Landefeld); aus Wänden schieben */
    collide(p) { collideSolids(solids, p); },
    floor: (p) => groundAt(p.x, p.z) - p.y,
    /* Oberkante des Landefelds unter p (für das Schiff) oder -Infinity */
    floorBelow(p) {
      if (p.y < pd.top - 3) return -Infinity;
      return Math.abs(p.x - pd.x) <= PAD_HALF && Math.abs(p.z - pd.z) <= PAD_HALF ? pd.top : -Infinity;
    },
    /* Steht p (Schiff) auf dem Landefeld? */
    onPad: (p) => Math.abs(p.x - pd.x) <= PAD_HALF && Math.abs(p.z - pd.z) <= PAD_HALF && Math.abs(p.y - pd.top) < 4,
    padDist: (p) => Math.hypot(p.x - pd.x, p.y - pd.top, p.z - pd.z),
    padLights: lights,
    dispose() {
      lights.dispose();
      for (const o of parts) { scene.remove(o); release(o); disposeTree(o); }
      parts.length = 0; solids.length = 0;
    },
  };
}

/* Figur gegen feste Kästen schieben. Gibt die Höhe zurück, auf der sie stehen kann (oder -Infinity).
   pos = Weltposition der Füsse, R = Radius der Figur, step = Stufe, die man einfach hinaufgeht. */
export function collideSolids(solids, pos, R = 0.35, step = 0.45) {
  let ground = -Infinity;
  for (const b of solids) {
    if (pos.y + 1.8 < b.bottom) continue;
    const dx = pos.x - b.x, dz = pos.z - b.z;
    let lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
    const ex = b.hw + R - Math.abs(lx), ez = b.hd + R - Math.abs(lz);
    if (ex <= 0 || ez <= 0) continue;
    if (pos.y >= b.top - step) {                       // oben drauf oder Stufe hinauf
      if (Math.abs(lx) < b.hw + R * 0.4 && Math.abs(lz) < b.hd + R * 0.4) ground = Math.max(ground, b.top);
      continue;
    }
    if (ex < ez) lx += Math.sign(lx || 1) * ex; else lz += Math.sign(lz || 1) * ez;
    pos.x = b.x + lx * b.c + lz * b.s;
    pos.z = b.z - lx * b.s + lz * b.c;
  }
  return ground;
}
