/* Spielerschiff: Modell „Libelle“ (js/models/ship.js) und einfaches Flugmodell in der Atmosphäre.
   Das richtige Flugmodell (Zonen, Atmosphäreneintritt) kommt in 09a, Landen von Hand in 09b, weitere Schiffe in 21. */
import * as THREE from 'three';
import { buildShipModel } from '../models/ship.js';
import { held, hit, axis, look, steps, rumble } from '../core/input.js';
import { toLocal, wpos } from '../core/origin.js';
import { camera } from '../render/renderer.js';

const THRUST = 26, BOOST = 95, BRAKE = 22, LIFT = 16, DRAG = 0.36, ROLL = 1.7, TURN = 1.1, MOUSE = 0.0017;
const CLEAR = 1.25;                 // Abstand Schiffsmitte → Boden, wenn es steht
const FWD = new THREE.Vector3(0, 0, -1), UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();

export function createShip(scene, terrainRef) {
  const m = buildShipModel();
  scene.add(m.g);
  const s = {
    wp: wpos(0, 0, 0), vel: new THREE.Vector3(), q: new THREE.Quaternion(),
    grounded: true, scale: 1, thrust: 0, camDist: 13, gearDown: true, gearT: 1,
    camPos: new THREE.Vector3(), camQ: new THREE.Quaternion(), camInit: false,
  };
  const ter = () => terrainRef.current;
  const fwd = () => v1.copy(FWD).applyQuaternion(s.q);

  function placeAt(x, z, heading = 0) {
    s.wp.x = x; s.wp.z = z; s.wp.y = ter().heightAt(x, z) + CLEAR;
    s.vel.set(0, 0, 0); s.q.setFromAxisAngle(UP, heading); s.grounded = true; s.camInit = false; s.gearDown = true; s.gearT = 1;
  }

  /* Maus und rechter Stick drehen das Schiff direkt (pro Bild, damit es nicht von der Bildrate abhängt) */
  function steer(dt) {
    const ms = look(dt);
    if (ms.dx || ms.dy) {
      if (s.grounded && s.vel.length() < 2) { s.q.multiply(qa.setFromAxisAngle(UP, -ms.dx * MOUSE)); return; }
      s.q.multiply(qa.setFromAxisAngle(UP, -ms.dx * MOUSE * 0.6));
      s.q.multiply(qa.setFromAxisAngle(RIGHT, -ms.dy * MOUSE));
      s.q.normalize();
    }
    const z = steps('zoomOut') - steps('zoomIn');
    s.camDist = Math.max(7, Math.min(40, s.camDist * (1 + z * 0.1)));
  }

  function fixed(dt, piloted) {
    const f = fwd();
    if (piloted) {
      const boost = held('boost');
      const w = axis('brake', 'thrust');              // Gamepad-Trigger wirken stufenlos
      s.thrust = w > 0 ? w * (boost ? BOOST : THRUST) : w * BRAKE;
      s.vel.addScaledVector(f, s.thrust * dt);
      const lift = axis('sink', 'rise');
      s.vel.addScaledVector(v2.copy(UP).applyQuaternion(s.q), lift * LIFT * dt);
      const roll = axis('rollR', 'rollL'), pitch = axis('pitchD', 'pitchU'), yaw = axis('yawR', 'yawL');
      if (roll && !s.grounded) s.q.multiply(qa.setFromAxisAngle(FWD, -roll * ROLL * dt));
      if (pitch) s.q.multiply(qa.setFromAxisAngle(RIGHT, pitch * TURN * dt));
      if (yaw) s.q.multiply(qa.setFromAxisAngle(UP, yaw * TURN * dt));
      s.q.normalize();
      s.vel.multiplyScalar(Math.exp(-DRAG * dt));                       // Luftwiderstand
      // Seitliches Rutschen langsam in Flugrichtung ziehen (fühlt sich nach Flugzeug an)
      const sp = s.vel.length();
      if (sp > 5) { v2.copy(f).multiplyScalar(sp * Math.sign(s.vel.dot(f) || 1)); s.vel.lerp(v2, Math.min(1, dt * 0.9)); }
    } else {
      s.thrust = 0;
      s.vel.y -= 9.81 * dt;
      s.vel.multiplyScalar(Math.exp(-0.8 * dt));
    }
    // Weit oben wird alles grösser: mit der Höhe wächst der Massstab der Bewegung, so kommt man in
    // einer knappen Minute vom Orbit zum Boden (das richtige Flugmodell mit Zonen folgt in 09a)
    const h0 = ter().heightAt(s.wp.x, s.wp.z) + CLEAR;
    s.scale = 1 + Math.max(0, s.wp.y - h0) / 1500;
    const k = dt * s.scale;
    s.wp.x += s.vel.x * k; s.wp.y += s.vel.y * k; s.wp.z += s.vel.z * k;
    // Boden
    const h = ter().heightAt(s.wp.x, s.wp.z) + CLEAR;
    if (s.wp.y <= h) {
      if (!s.grounded && s.vel.y < -4) rumble(Math.min(1, -s.vel.y / 15), 0.4, 200);   // Aufsetzen spüren
      s.wp.y = h;
      if (s.vel.y < 0) s.vel.y = 0;
      s.vel.multiplyScalar(Math.exp(-3 * dt));
      s.grounded = true;
      // auf dem Boden gerade ausrichten, Kurs bleibt
      f.y = 0;
      if (f.lengthSq() > 1e-4) { qb.setFromAxisAngle(UP, Math.atan2(-f.x, -f.z)); s.q.slerp(qb, Math.min(1, dt * 4)); }
    } else if (s.wp.y > h + 0.4) s.grounded = false;
  }

  function frame(dt, piloted) {
    if (piloted) {
      steer(dt);
      if (hit('boost')) rumble(0.15, 0.35, 120);
    }
    // Fahrwerk ein-/ausfahren (Kufen gleiten in den Rumpf)
    s.gearT += ((s.gearDown ? 1 : 0) - s.gearT) * Math.min(1, dt * 5);
    for (const g of m.gear) { g.position.y = g.userData.y0 + (1 - s.gearT) * 0.75; g.visible = s.gearT > 0.05; }
    toLocal(s.wp, m.g.position);
    m.g.quaternion.copy(s.q);
    const k = piloted ? Math.min(1, Math.max(0.15, s.thrust / BOOST + 0.25)) : 0.05;
    m.glow.emissive.setRGB(1, 0.5 + k * 0.4, 0.2 + k * 0.6);
    m.glow.emissiveIntensity = 0.6 + k * 4;
    for (const n of m.glows) n.scale.setScalar(0.8 + k * 0.25);
    if (!piloted) return;
    // Verfolgerkamera, weich nachgeführt
    // geglättet wird der ABSTAND zum Schiff, nicht die Position – so stört das Verschieben des Ursprungs nicht
    const off = v2.set(0, s.camDist * 0.26, s.camDist).applyQuaternion(s.q);
    if (!s.camInit) { s.camPos.copy(off); s.camQ.copy(s.q); s.camInit = true; }
    s.camPos.lerp(off, 1 - Math.exp(-dt * 6));
    s.camQ.slerp(s.q, 1 - Math.exp(-dt * 7));
    camera.position.copy(m.g.position).add(s.camPos);
    const gh = ter().heightAt(s.wp.x + s.camPos.x, s.wp.z + s.camPos.z) - (s.wp.y - m.g.position.y) + 0.8;
    if (camera.position.y < gh) camera.position.y = gh;
    camera.quaternion.copy(s.camQ);
    camera.rotateX(-0.12);
  }

  return {
    s, model: m.g, placeAt, fixed, frame,
    focus: () => s.wp,
    speed: () => s.vel.length() * s.scale,
    altitude: () => s.wp.y - CLEAR - ter().heightAt(s.wp.x, s.wp.z),
    canExit: () => s.gearDown && s.vel.length() < 4 && s.wp.y - CLEAR - ter().heightAt(s.wp.x, s.wp.z) < 2.5,
    /* Fahrwerk umschalten; am Boden bleibt es draussen. Rückgabe: neuer Zustand oder null */
    toggleGear() { if (s.grounded && s.gearDown) return null; s.gearDown = !s.gearDown; return s.gearDown; },
    resetCam() { s.camInit = false; },
    /* Ausstiegspunkt links neben dem Schiff (Welt-Koordinaten) */
    exitPoint() {
      const r = v2.copy(RIGHT).applyQuaternion(s.q); r.y = 0; r.normalize();
      const f = fwd(); f.y = 0; f.normalize();
      return { x: s.wp.x - r.x * 4, z: s.wp.z - r.z * 4, yaw: Math.atan2(f.x, f.z) };
    },
    distTo(w) { return Math.hypot(w.x - s.wp.x, w.y - s.wp.y, w.z - s.wp.z); },
    serialize: () => ({ x: s.wp.x, y: s.wp.y, z: s.wp.z, q: s.q.toArray(), v: s.vel.toArray(), gear: s.gearDown }),
    restore(d) {
      s.wp.x = d.x; s.wp.y = d.y; s.wp.z = d.z;
      s.q.fromArray(d.q || [0, 0, 0, 1]).normalize();
      s.vel.fromArray(d.v || [0, 0, 0]);
      const h = ter().heightAt(d.x, d.z) + CLEAR;
      if (s.wp.y < h) s.wp.y = h;
      s.grounded = s.wp.y <= h + 0.05;
      s.gearDown = d.gear !== false || s.grounded; s.gearT = s.gearDown ? 1 : 0;
      s.camInit = false;
    },
  };
}
