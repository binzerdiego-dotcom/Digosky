/* Station oder Andock-Plattform über dem Startpunkt eines Körpers (Prompt 08).
   Steht genau über dem Startpunkt (Richtung +Y vom Planetenmittelpunkt): dort ist „oben“ +Y, darum arbeiten die
   festen Körper wie beim Aussenposten mit y als Höhe (collideSolids). Höhe: altKm über dem Boden am Startpunkt.
   Liefert: Welt-Lage des Decks, feste Körper in Welt-Lage, Boden unter einem Punkt (für das Schiff), Startplätze
   für Figur und Schiff, Blinklichter und die Rettung, wenn jemand vom Deck fällt. */
import * as THREE from 'three';
import { anchor, release } from '../core/origin.js';
import { bake } from '../render/shapes.js';
import { disposeTree } from '../render/materials.js';
import { buildStation, stationSolids, DECK, PAD, HALL, FLOOR } from '../models/station.js';
import { furnish, lifeSolids, LIFE } from '../models/stationlife.js';
import { buildTrafficDeck, trafficSolids, TRAFFIC } from '../models/trafficdeck.js';
import { collideSolids } from './outpost.js';
import { createPadLights, circleLamps } from './padlights.js';
import { createDoor, atCabin } from './door.js';

const band = (h, a, b, soft) => { const w = (x) => ((x % 24) + 24) % 24, up = w(h - a), len = w(b - a); return up > len ? 0 : Math.min(1, up / soft, (len - up) / soft); };   // 1 zwischen a und b Uhr, weich ein und aus

export function createStation(scene, terrain, def) {
  const ground = terrain.shape.ground(0, 1, 0);
  const deck = { x: 0, y: ground + def.altKm * 1000, z: 0 };
  const rot = 0.3;                                       // leicht gedreht, damit es nicht nach Raster aussieht
  const c = Math.cos(rot), s = Math.sin(rot);
  const toW = (lx, lz) => ({ x: deck.x + lx * c + lz * s, z: deck.z - lx * s + lz * c });

  const model = buildStation(def.kind, def.name), life = furnish(model.group);
  model.blink.push(...buildTrafficDeck(model.group, def.kind));      // Frachtdeck für den Schiffsverkehr (Prompt 21)
  // Unbewegliche Teile zusammenfassen (weniger Zeichenaufrufe), Blinklichter bleiben einzeln
  for (const b of model.blink) b.removeFromParent();
  // … ebenso Aufzugtür, Auslagen, Rollläden und Bettdecken (20a)
  const moving = [life.door, ...life.stalls.flatMap((s) => [s.goods, s.shut])];
  for (const m of [...moving, life.blankets]) m.removeFromParent();
  const body = bake(model.group);
  const root = new THREE.Group();
  root.add(body, life.door, life.blankets);
  const stalls = life.stalls.map((s) => { const goods = bake(s.goods), shut = bake(s.shut); root.add(goods, shut); return { goods, shut }; });
  for (const b of model.blink) root.add(b);
  // Ein warmes Licht in der Halle (die Deckenleuchten selbst leuchten nur)
  const lamp = new THREE.PointLight(0xffe6c8, 260, 26, 2);
  lamp.position.set(0, HALL.h - 0.8, (HALL.z0 + HALL.z1) / 2);
  root.add(lamp);
  // … und ein Strahler über dem Eingang, damit die Leute vor der Halle nicht im Schatten stehen (19a)
  const front = new THREE.PointLight(0xfff0dc, 170, 28, 2);
  front.position.set(0, HALL.h - 0.3, HALL.z1 + 3.4);
  root.add(front);
  // Wohntrakt und Markt (20a): Helligkeit nach Uhrzeit, siehe setHour()
  const q = LIFE.quarters, night = new THREE.PointLight(0xffc890, 60, 13, 2), market = new THREE.PointLight(0xffd2a0, 0, 17, 2);
  night.position.set((q.x0 + q.x1) / 2, q.h - 0.5, (q.z0 + q.z1) / 2);
  market.position.set(16, 3.6, -11);
  root.add(night, market);
  // Leitlichter rund ums Landefeld (09b)
  const lights = createPadLights({ ring: circleLamps(PAD.r + 0.5, 16) });
  lights.group.position.set(PAD.x, 0.02, PAD.z);
  root.add(lights.group);
  // … und um die drei Felder des Frachtdecks, dazu ein Licht am Steg
  const dockLights = createPadLights({ ring: TRAFFIC.pads.flatMap((p) => circleLamps(TRAFFIC.r + 0.35, 10).map(([x, z]) => [p.x + x, p.z + z])) });
  dockLights.group.position.y = 0.02;
  const dock = new THREE.PointLight(0xffe2bc, 760, 52, 2); dock.position.set(TRAFFIC.x0 + 9, 12.5, 0);
  root.add(dockLights.group, dock);
  root.rotation.y = rot;
  scene.add(root);
  anchor(root, deck.x, deck.y, deck.z);

  const solids = [...stationSolids(), ...lifeSolids(), ...trafficSolids()].map((b) => {
    const w = toW(b.x, b.z);
    return { x: w.x, z: w.z, c: Math.cos(rot), s: Math.sin(rot), hw: b.hw, hd: b.hd, bottom: deck.y + b.bottom, top: deck.y + b.top, deck: !!b.deck };
  });

  // Tür des Aufzugs: ein eigener fester Körper, der beim Öffnen im Boden verschwindet
  const L = LIFE.lift, lw = toW(L.x, L.z + L.d / 2), leaf = { x: lw.x, z: lw.z, c, s, hw: L.door / 2, hd: 0.1, bottom: deck.y, top: deck.y + 2.3, deck: false };
  solids.push(leaf);
  const lift = createDoor({ solid: leaf, low: deck.y, high: deck.y + 2.3, move: life.open, near: atCabin(leaf, L.d) });

  /* Licht, Marktstände und Tanzfläche nach Uhrzeit (0..24) */
  let shut = -1;
  function setHour(h, dt) {
    const eve = Math.max(band(h, 17, 25.5, 0.8), band(h, 4.8, 8.6, 0.6)), k = dt ? 1 - Math.exp(-dt * 1.5) : 1, ease = (o, key, v) => { o[key] += (v - o[key]) * k; };
    ease(night, 'intensity', 22 + 33 * band(h, 5.6, 22.4, 0.9));
    ease(market, 'intensity', 14 + 90 * eve);
    ease(life.bulbs, 'emissiveIntensity', 0.15 + 4 * eve);
    const club = band(h, 19, 27.2, 0.6);
    model.disco.forEach((m, i) => { m.emissiveIntensity = 0.1 + club * (0.75 + 0.5 * Math.sin(t * 6.28 + i * 1.57)); });
    const want = band(h, 7.9, 19.1, 0.02) > 0 ? 0 : 1, was = shut;
    shut = shut < 0 || !dt ? want : shut + Math.max(-dt / 2.4, Math.min(dt / 2.4, want - shut));
    if (shut !== was) for (const q of stalls) { q.shut.visible = shut > 0; q.goods.visible = shut < 1; q.shut.scale.y = Math.max(0.02, shut); q.shut.position.y = 2.1 * (1 - q.shut.scale.y); }
  }

  /* Abstand (waagrecht) zur Mitte des Decks */
  const flatDist = (p) => Math.hypot(p.x - deck.x, p.z - deck.z);
  const pad = toW(PAD.x, PAD.z), door = toW(0, HALL.z1 + 3);
  let t = 0;

  return {
    def, deck, solids, rot, lift, setHour,
    /* Bettdecke i: 0 = liegt flach auf dem gemachten Bett, 1 = jemand schläft darunter */
    cover: life.cover,
    /* nahe genug für Kollision? */
    near: (p) => flatDist(p) < 140 && Math.abs(p.y - deck.y) < 160,
    /* höchste Oberkante unter p (für das Schiff): nur über einer Fläche und nicht weiter als 0,6 m darunter */
    floorBelow(p) {
      let best = -Infinity;
      for (const b of solids) {
        if (b.top > p.y + 0.6) continue;
        const dx = p.x - b.x, dz = p.z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
        if (Math.abs(lx) <= b.hw && Math.abs(lz) <= b.hd) best = Math.max(best, b.top);
      }
      return best;
    },
    /* Startplätze: Figur vor der Halle (Blick zur Tür, Kamera über dem Landefeld), Schiff auf dem Landefeld */
    /* 0..1: in der Halle (das Auge gewöhnt sich ans Lampenlicht, renderer.setIndoor) */
    inside(p) {
      const dx = p.x - deck.x, dz = p.z - deck.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (p.y < deck.y - 1 || p.y > deck.y + HALL.h) return 0;
      return Math.abs(lx) < HALL.x1 && lz > HALL.z0 && lz < HALL.z1 ? 0.4 : lx > q.x0 && lx < q.x1 && lz > q.z0 && lz < q.z1 ? 0.55 : 0;
    },
    /* Platz im Rahmen des Modells → Welt (für die Leute, npc/places.js) */
    place(lx, lz, yaw, inside) {
      const w = toW(lx, lz), dance = Math.max(Math.abs(lx - FLOOR.x), Math.abs(lz - FLOOR.z)) < FLOOR.half;
      return { x: w.x, y: deck.y + (dance ? 0.095 : inside ? 0.04 : 0.005), z: w.z, yaw: rot + yaw };
    },
    /* Für die Leute (19b): wie hoch der Boden über p liegt; null neben dem Deck. Aus Wänden schieben. */
    floor(p) {
      const dx = p.x - deck.x, dz = p.z - deck.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
      if (Math.max(Math.abs(lx), Math.abs(lz)) > DECK - 1.2) return null;
      const dance = Math.max(Math.abs(lx - FLOOR.x), Math.abs(lz - FLOOR.z)) < FLOOR.half, hall = Math.abs(lx) < HALL.x1 && lz > HALL.z0 && lz < HALL.z1;
      const home = lx > q.x0 && lx < q.x1 && lz > q.z0 && lz < q.z1, cabin = Math.abs(lx - L.x) < L.w / 2 && Math.abs(lz - L.z) < L.d / 2;
      return deck.y + (dance ? 0.095 : home ? 0.055 : cabin ? 0.045 : hall ? 0.04 : 0.018) - p.y;
    },
    collide(p) { collideSolids(solids, p); },
    footSpot: () => ({ x: door.x, y: deck.y + 0.02, z: door.z, yaw: rot + Math.PI }),
    shipSpot: () => ({ x: pad.x, y: deck.y, z: pad.z, heading: rot + Math.PI / 2 }),
    /* Steht p (Schiff) auf dem Landefeld? Abstand zur Mitte des Feldes */
    onPad: (p) => Math.hypot(p.x - pad.x, p.z - pad.z) < PAD.r && Math.abs(p.y - deck.y) < 4,
    padDist: (p) => Math.hypot(p.x - pad.x, p.y - deck.y, p.z - pad.z),
    padLights: lights,
    /* Frachtdeck (Prompt 21): Punkt im Rahmen des Modells → Welt; Leitlichter der drei Felder */
    local: (x, y, z) => { const w = toW(x, z); return { x: w.x, y: deck.y + y, z: w.z }; },
    dockLights,
    /* tief unter dem Deck, aber noch in der Nähe → Rettung */
    fellOff: (p) => flatDist(p) < 3000 && p.y < deck.y - 70,
    /* hour: Uhrzeit über der Station, player: Füsse der Spielfigur oder null */
    update(dt, hour = 12, player = null) {
      t += dt; setHour(hour, dt); lift.update(dt, player);
      const on = (t % 1.6) < 0.18;
      for (const b of model.blink) b.visible = on;
    },
    dispose() {
      lights.dispose(); dockLights.dispose();
      scene.remove(root); release(root);
      disposeTree(root);
    },
  };
}
