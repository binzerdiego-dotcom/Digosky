/* Station oder Andock-Plattform über dem Startpunkt eines Körpers (Prompt 08).
   Steht genau über dem Startpunkt (Richtung +Y vom Planetenmittelpunkt): dort ist „oben“ +Y, darum arbeiten die
   festen Körper wie beim Aussenposten mit y als Höhe (collideSolids). Höhe: altKm über dem Boden am Startpunkt.
   Liefert: Welt-Lage des Decks, feste Körper in Welt-Lage, Boden unter einem Punkt (für das Schiff), Startplätze
   für Figur und Schiff, Blinklichter und die Rettung, wenn jemand vom Deck fällt. */
import * as THREE from 'three';
import { anchor, release } from '../core/origin.js';
import { bake } from '../render/shapes.js';
import { buildStation, stationSolids, DECK, PAD, HALL, FLOOR } from '../models/station.js';
import { collideSolids } from './outpost.js';
import { createPadLights, circleLamps } from './padlights.js';

export function createStation(scene, terrain, def) {
  const ground = terrain.shape.ground(0, 1, 0);
  const deck = { x: 0, y: ground + def.altKm * 1000, z: 0 };
  const rot = 0.3;                                       // leicht gedreht, damit es nicht nach Raster aussieht
  const c = Math.cos(rot), s = Math.sin(rot);
  const toW = (lx, lz) => ({ x: deck.x + lx * c + lz * s, z: deck.z - lx * s + lz * c });

  const model = buildStation(def.kind, def.name);
  // Unbewegliche Teile zusammenfassen (weniger Zeichenaufrufe), Blinklichter bleiben einzeln
  for (const b of model.blink) b.removeFromParent();
  const body = bake(model.group);
  const root = new THREE.Group();
  root.add(body);
  for (const b of model.blink) root.add(b);
  // Ein warmes Licht in der Halle (die Deckenleuchten selbst leuchten nur)
  const lamp = new THREE.PointLight(0xffe6c8, 260, 26, 2);
  lamp.position.set(0, HALL.h - 0.8, (HALL.z0 + HALL.z1) / 2);
  root.add(lamp);
  // … und ein Strahler über dem Eingang, damit die Leute vor der Halle nicht im Schatten stehen (19a)
  const front = new THREE.PointLight(0xfff0dc, 170, 28, 2);
  front.position.set(0, HALL.h - 0.3, HALL.z1 + 3.4);
  root.add(front);
  // Leitlichter rund ums Landefeld (09b)
  const lights = createPadLights({ ring: circleLamps(PAD.r + 0.5, 16) });
  lights.group.position.set(PAD.x, 0.02, PAD.z);
  root.add(lights.group);
  root.rotation.y = rot;
  scene.add(root);
  anchor(root, deck.x, deck.y, deck.z);

  const solids = stationSolids().map((b) => {
    const w = toW(b.x, b.z);
    return { x: w.x, z: w.z, c: Math.cos(rot), s: Math.sin(rot), hw: b.hw, hd: b.hd, bottom: deck.y + b.bottom, top: deck.y + b.top, deck: !!b.deck };
  });

  /* Abstand (waagrecht) zur Mitte des Decks */
  const flatDist = (p) => Math.hypot(p.x - deck.x, p.z - deck.z);
  const pad = toW(PAD.x, PAD.z), door = toW(0, HALL.z1 + 3);
  let t = 0;

  return {
    def, deck, solids,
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
      return p.y > deck.y - 1 && p.y < deck.y + HALL.h && Math.abs(lx) < HALL.x1 && lz > HALL.z0 && lz < HALL.z1 ? 0.4 : 0;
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
      return deck.y + (dance ? 0.095 : hall ? 0.04 : 0.005) - p.y;
    },
    collide(p) { collideSolids(solids, p); },
    footSpot: () => ({ x: door.x, y: deck.y + 0.02, z: door.z, yaw: rot + Math.PI }),
    shipSpot: () => ({ x: pad.x, y: deck.y, z: pad.z, heading: rot + Math.PI / 2 }),
    /* Steht p (Schiff) auf dem Landefeld? Abstand zur Mitte des Feldes */
    onPad: (p) => Math.hypot(p.x - pad.x, p.z - pad.z) < PAD.r && Math.abs(p.y - deck.y) < 4,
    padDist: (p) => Math.hypot(p.x - pad.x, p.y - deck.y, p.z - pad.z),
    padLights: lights,
    /* tief unter dem Deck, aber noch in der Nähe → Rettung */
    fellOff: (p) => flatDist(p) < 3000 && p.y < deck.y - 70,
    update(dt) {
      t += dt;
      const on = (t % 1.6) < 0.18;
      for (const b of model.blink) b.visible = on;
    },
    dispose() {
      lights.dispose();
      scene.remove(root); release(root);
      root.traverse((m) => m.geometry?.dispose());
    },
  };
}
