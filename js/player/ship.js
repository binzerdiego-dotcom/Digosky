/* Spielerschiff „Libelle“ (Modell: js/models/ship.js) mit Flugmodell in Zonen (Prompt 09a).
   Die Zonen gehen weich ineinander über, es gibt keinen Schalter und keinen Ladebruch:
   - Weltraum: Newton mit Flug-Assistenz. Das Schiff behält seinen Schwung, die Assistenz nimmt seitliches
     Rutschen langsam heraus. Erlaubtes Tempo wächst mit dem Abstand zum Planeten (bis viele km/s).
   - Orbit: wie Weltraum, dazu „Bahn halten“: ohne Eingabe gleitet das Schiff in gleicher Höhe um den Planeten.
   - Atmosphäre: Schwerkraft, Auftrieb aus Vorwärtstempo, Luftwiderstand (bremst auf das Tempo der Luftschicht),
     Wind versetzt das Schiff, Kurvenflug über Rollen, die Assistenz richtet die Flügel wieder waagrecht.
     Wer zu schnell in die Luft taucht, wird hart abgebremst: Plasma, Rütteln, Lärm (Atmosphäreneintritt).
   - Bodennähe: Schwebe-Modus. Höhe wird gehalten, Schub wirkt waagrecht, Rollen schiebt seitlich,
     das Schiff liegt von selbst gerade. Ohne Eingabe bleibt es auf der Stelle stehen.
   Körper ohne Luft (Monde, Asteroiden) haben statt der Atmosphäre den „Tiefflug“: Assistenz gleicht die
   Schwerkraft aus, kein Auftrieb, kein Widerstand.
   Kameras: Verfolger (gefedert, mit Rütteln und weiterem Blickwinkel bei hohem Tempo) und Cockpit.
   „Oben“ ist überall die Richtung von der Planetenmitte weg. Landen von Hand und Schäden folgen in 09b. */
import * as THREE from 'three';
import { buildShipModel } from '../models/ship.js';
import { held, hit, axis, look, steps, rumble } from '../core/input.js';
import { toLocal, wpos } from '../core/origin.js';
import { camera, setFovKick } from '../render/renderer.js';
import { frameAt } from './foot.js';

const CLEAR = 1.25;                 // Abstand Schiffsmitte → Boden, wenn es steht
const ATM_TOP = 80000;              // Oberkante der Luft über Grund (m), wie im Himmels-Shader
const HOVER_H = 220;                // bis zu dieser Höhe (und langsam): Schwebe-Modus
const ROLL = 1.8, TURN = 1.1, MOUSE = 0.0017;
const FWD = new THREE.Vector3(0, 0, -1), UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), m4 = new THREE.Matrix4();
const lup = new THREE.Vector3(), up = new THREE.Vector3(), wind = new THREE.Vector3(), camW = { x: 0, y: 0, z: 0 };
const rightHv = new THREE.Vector3(), tdirV = new THREE.Vector3();

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/* Erlaubtes Tempo (m/s) nach Höhe: im All wächst es stark mit dem Abstand, in der Luft langsamer */
export const capSpace = (h) => 70 + 0.12 * h;
export const capAir = (h) => 75 + 0.06 * h;

/* Lage mit Nase f und „oben“ u (Rollen weg), als Quaternion in out */
function levelQuat(f, u, out) {
  const z = v3.copy(f).negate();
  const x = v4.crossVectors(u, z);
  if (x.lengthSq() < 1e-6) return null;
  x.normalize();
  const y = v2.crossVectors(z, x);
  return out.setFromRotationMatrix(m4.makeBasis(x, y, z));
}

/* opts.floorAt(p): Oberkante eines Bauwerks unter p (Landedeck einer Station) oder -Infinity
   opts.windAt(up, out): Wind am Ort in m/s (Welt-Richtung, waagrecht) */
export function createShip(scene, terrainRef, opts = {}) {
  const floorAt = opts.floorAt || (() => -Infinity);
  const windAt = opts.windAt || ((u, out) => out.set(0, 0, 0));
  const m = buildShipModel();
  scene.add(m.g);
  const s = {
    wp: wpos(0, 0, 0), vel: new THREE.Vector3(), q: new THREE.Quaternion(),
    grounded: true, thrust: 0, camDist: 13, gearDown: true, gearT: 1,
    camPos: new THREE.Vector3(), camVel: new THREE.Vector3(), camQ: new THREE.Quaternion(), camInit: false,
    camMode: 'chase', camPitch: 0, fovKick: 0,
    // Für Anzeige, Klang und Effekte
    zone: 'boden', heat: 0, shake: 0, air: 0, hover: 1, boost: false, alt: 0, turb: 0,
  };
  const ter = () => terrainRef.current;
  const fwd = () => v1.copy(FWD).applyQuaternion(s.q);
  const airDensity = () => ter().profile?.air?.density ?? 0;

  // Abstand Fahrwerk → Boden (oder Landedeck einer Station darunter)
  const gap = () => {
    const a = ter().altitude(s.wp), f = floorAt(s.wp);
    return (f > -Infinity ? Math.min(a, s.wp.y - f) : a) - CLEAR;
  };
  const lift = (h) => { ter().upAt(s.wp, lup); s.wp.x += lup.x * h; s.wp.y += lup.y * h; s.wp.z += lup.z * h; };

  /* Auf den Boden stellen; pos = Welt-Position (nur die Richtung zählt), heading im Rahmen am Ort */
  function placeAt(pos, heading = 0) {
    const d = [0, 0, 0];
    ter().dirOf(pos, d);
    ter().surfacePoint(d[0], d[1], d[2], s.wp, CLEAR);
    frameAt(lup.set(d[0], d[1], d[2]), s.q).multiply(qa.setFromAxisAngle(UP, heading));
    s.vel.set(0, 0, 0); s.grounded = true; s.camInit = false; s.gearDown = true; s.gearT = 1;
  }

  /* Genau an eine Welt-Position stellen (Landefeld einer Station): Fahrwerk auf pos, Kurs heading */
  function placeOn(pos, heading = 0) {
    s.wp.x = pos.x; s.wp.y = pos.y; s.wp.z = pos.z;
    ter().upAt(s.wp, lup);
    s.wp.x += lup.x * CLEAR; s.wp.y += lup.y * CLEAR; s.wp.z += lup.z * CLEAR;
    frameAt(lup, s.q).multiply(qa.setFromAxisAngle(UP, heading));
    s.vel.set(0, 0, 0); s.grounded = true; s.camInit = false; s.gearDown = true; s.gearT = 1;
  }

  /* Maus und rechter Stick drehen das Schiff direkt (pro Bild, damit es nicht von der Bildrate abhängt).
     Im Schwebe-Modus neigt die Maus nur die Kamera, das Schiff bleibt gerade. */
  function steer(dt) {
    const ms = look(dt);
    if (ms.dx || ms.dy) {
      if (s.grounded && s.vel.length() < 2) {
        s.q.premultiply(qa.setFromAxisAngle(ter().upAt(s.wp, lup), -ms.dx * MOUSE));
        s.camPitch = Math.max(-0.6, Math.min(0.5, s.camPitch - ms.dy * MOUSE));
        return;
      }
      // Gieren: im Schwebe-Modus um „oben“ am Ort, sonst um die Hochachse des Schiffs
      const h = s.hover;
      if (h > 0.01) s.q.premultiply(qa.setFromAxisAngle(ter().upAt(s.wp, lup), -ms.dx * MOUSE * 0.8 * h));
      if (h < 0.99) s.q.multiply(qa.setFromAxisAngle(UP, -ms.dx * MOUSE * 0.6 * (1 - h)));
      s.q.multiply(qa.setFromAxisAngle(RIGHT, -ms.dy * MOUSE * (1 - h)));
      s.camPitch = Math.max(-0.6, Math.min(0.5, s.camPitch - ms.dy * MOUSE * h));
      s.q.normalize();
    }
    const z = steps('zoomOut') - steps('zoomIn');
    s.camDist = Math.max(7, Math.min(40, s.camDist * (1 + z * 0.1)));
  }

  function fixed(dt, piloted) {
    const t = ter(), f = fwd();
    t.upAt(s.wp, up);
    const R = t.radius, hGap = Math.max(0, gap());
    const hAir = Math.max(0, t.altitude(s.wp) - CLEAR);       // Höhe über dem Gelände (nicht über einem Deck)
    const dens = airDensity();
    const inAir = dens > 0 && hAir < ATM_TOP;
    // Luft-Wirkung 0..1: unten voll, zur Oberkante hin quadratisch weniger
    const A = inAir ? dens * Math.pow(1 - hAir / ATM_TOP, 2) : 0;
    let speed = s.vel.length();
    const Hv = piloted ? (1 - smooth(HOVER_H, HOVER_H * 2.2, hGap)) * (1 - smooth(45, 95, speed)) : 0;
    s.hover = Hv; s.air = A; s.alt = hGap;
    const g = 9.81 * Math.max(0.05, t.gravity) * (R / (R + hAir)) ** 2;
    const orbitTop = Math.max(300000, R * 0.5);
    s.zone = Hv > 0.5 ? 'boden' : inAir ? 'luft' : dens <= 0 && hAir < 20000 ? 'tief' : hAir < orbitTop ? 'orbit' : 'all';

    if (piloted) {
      const boost = s.boost = held('boost');
      const cap = (inAir ? capAir(hGap) : capSpace(hGap)) * (boost ? (inAir ? 1.8 : 2.5) : 1);
      const acc = (14 + cap * 0.55) * (boost ? 1.6 : 1);
      const thr = axis('brake', 'thrust');                  // Gamepad-Trigger wirken stufenlos
      const lft = axis('sink', 'rise');
      const roll = axis('rollR', 'rollL'), pitch = axis('pitchD', 'pitchU'), yaw = axis('yawR', 'yawL');
      // Nase in die Bodenebene gelegt (für Schwebe-Modus)
      const fh = v2.copy(f).addScaledVector(up, -f.dot(up));
      if (fh.lengthSq() < 1e-4) {
        // Nase genau senkrecht: dann zeigt der Rücken (Nase runter) bzw. der Bauch (Nase hoch) in Flugrichtung
        fh.copy(UP).applyQuaternion(s.q).multiplyScalar(f.dot(up) < 0 ? 1 : -1);
        fh.addScaledVector(up, -fh.dot(up));
      }
      fh.normalize();
      const rightH = rightHv.crossVectors(fh, up).normalize();
      // Schubrichtung: im Schwebe-Modus waagrecht, sonst entlang der Nase
      const tdir = tdirV.copy(f).lerp(fh, Hv).normalize();
      s.thrust = 0;
      if (thr > 0) {
        // Schub nur bis zum erlaubten Tempo (darüber bremst die Luft bzw. die Assistenz)
        const room = clamp01((cap - s.vel.dot(tdir)) / (0.1 * cap));
        s.vel.addScaledVector(tdir, thr * acc * room * dt);
        s.thrust = thr * (boost ? 1 : 0.6);
      } else if (thr < 0) {
        const vf = s.vel.dot(f);
        if (vf > 2 || speed > 20) s.vel.multiplyScalar(Math.max(0, speed - acc * 1.2 * -thr * dt) / Math.max(speed, 1e-6));
        else if (vf > -15) s.vel.addScaledVector(tdir, thr * 10 * dt);            // langsam rückwärts
        s.thrust = -thr * 0.3;
      }
      // Steigen/Sinken: im Schwebe-Modus als Zielgeschwindigkeit senkrecht, sonst entlang der Hochachse
      if (Hv > 0) {
        const vt = lft * (boost ? 30 : 14), vu = s.vel.dot(up);
        s.vel.addScaledVector(up, (vt - vu) * (1 - Math.exp(-3 * dt)) * Hv);
      }
      if (lft && Hv < 1) s.vel.addScaledVector(v3.copy(UP).applyQuaternion(s.q), lft * (12 + cap * 0.25) * dt * (1 - Hv));
      // Schwebe-Modus: Rollen schiebt seitlich, ohne Eingabe bleibt das Schiff stehen
      if (Hv > 0) {
        if (roll) s.vel.addScaledVector(rightH, -roll * 22 * dt * Hv);
        if (!thr && !roll) {
          const vu = s.vel.dot(up);
          v3.copy(s.vel).addScaledVector(up, -vu);
          s.vel.addScaledVector(v3, -(1 - Math.exp(-1.6 * dt)) * Hv);
        }
      }
      // Drehen mit Tasten
      if (roll && !s.grounded) s.q.multiply(qa.setFromAxisAngle(FWD, -roll * ROLL * dt * (1 - Hv)));
      if (pitch) s.q.multiply(qa.setFromAxisAngle(RIGHT, pitch * TURN * dt * (1 - Hv * 0.7)));
      if (yaw) s.q.premultiply(qa.setFromAxisAngle(Hv > 0.5 ? up : v3.copy(UP).applyQuaternion(s.q), yaw * TURN * dt));
      // Kurvenflug in der Luft: Schräglage zieht die Nase herum (nach links geneigt = Linkskurve)
      const aero = A * (1 - Hv);
      if (aero > 0.001 && speed > 20) {
        const bank = v3.copy(RIGHT).applyQuaternion(s.q).dot(up);
        s.q.premultiply(qa.setFromAxisAngle(up, bank * 0.9 * aero * clamp01(speed / 70) * dt));
      }
      // Assistenz richtet aus: im Schwebe-Modus ganz gerade, in der Luft nur die Flügel (wenn nicht gerollt wird)
      if (Hv > 0.01 && levelQuat(fh, up, qb)) s.q.slerp(qb, 1 - Math.exp(-2.5 * Hv * dt));
      else if (aero > 0.01 && !roll && levelQuat(fwd(), up, qb)) s.q.slerp(qb, 1 - Math.exp(-0.8 * aero * dt));
      s.q.normalize();
      const nf = fwd();
      speed = s.vel.length();
      // Auftrieb: die Luft lenkt die Bewegung in Richtung der Nase (fühlt sich nach Flugzeug an)
      if (aero > 0.001 && speed > 10 && s.vel.dot(nf) > 0) {
        v3.copy(nf).multiplyScalar(speed);
        s.vel.lerp(v3, 1 - Math.exp(-1.5 * aero * clamp01((speed - 10) / 40) * dt));
      }
      // Weltraum-Assistenz: seitliches Rutschen langsam herausnehmen (Newton bleibt spürbar)
      const spaceK = (1 - A) * (1 - Hv);
      if (spaceK > 0.01 && speed > 1) {
        v3.copy(s.vel).addScaledVector(nf, -s.vel.dot(nf));
        s.vel.addScaledVector(v3, -(1 - Math.exp(-0.3 * spaceK * dt)));
      }
      // Stillstand halten: langsam und ohne Eingabe kommt das Schiff von selbst zur Ruhe
      if (!thr && !lft && speed < 30 && Hv < 0.99) s.vel.multiplyScalar(Math.exp(-0.8 * (1 - Hv) * dt));
      // Bahn halten: im Orbit ohne Eingabe gleitet das Schiff in gleicher Höhe weiter
      if (!inAir && hAir > 20000 && !thr && !lft) {
        const vr = s.vel.dot(up);
        if (Math.abs(vr) < 0.2 * speed) s.vel.addScaledVector(up, -vr * (1 - Math.exp(-0.4 * dt)));
      }
      // Schwerkraft und was sie ausgleicht: Auftrieb (Tempo), Schwebe-Düsen, im All der Bordrechner
      const fwdSpeed = Math.max(0, s.vel.dot(nf));
      let support = 1;
      if (inAir) {
        const airSup = Math.max(Hv, 0.55 + 0.45 * clamp01((fwdSpeed - 25) / 60));
        support = 1 + (airSup - 1) * clamp01(A * 20);
      }
      s.vel.addScaledVector(up, -g * (1 - support) * dt);
      // Luftwiderstand: leicht immer, über dem Tempo der Luftschicht stark (Atmosphäreneintritt)
      speed = s.vel.length();
      if (inAir) s.vel.multiplyScalar(Math.exp(-0.12 * A * dt));
      if (speed > cap) {
        const k = inAir ? 0.3 + 1.8 * A : 0.8;
        const ns = cap + (speed - cap) * Math.exp(-k * dt);
        s.vel.multiplyScalar(ns / speed);
      }
      // Wind versetzt das Schiff (unten stärker als oben)
      if (inAir) {
        windAt(up, wind);
        const k = A * (1 - Hv * 0.5) * 0.4;
        s.wp.x += wind.x * k * dt; s.wp.y += wind.y * k * dt; s.wp.z += wind.z * k * dt;
        s.turb = clamp01(wind.length() / 18) * A * clamp01(speed / 120);
      } else s.turb = 0;
      // Hitze beim Eintritt: schnell und schon in spürbarer Luft
      speed = s.vel.length();
      const heat = inAir ? clamp01((speed - 1400) / 2600) * clamp01(A * 20) : 0;
      s.heat += (heat - s.heat) * (1 - Math.exp(-3 * dt));
      s.shake = Math.max(s.heat, s.turb * 0.35, boost && thr > 0 ? 0.06 : 0);
    } else {
      s.thrust = 0; s.heat *= Math.exp(-3 * dt); s.shake = 0; s.turb = 0;
      s.vel.addScaledVector(up, -g * dt);      // Schwerkraft zur Planetenmitte (je nach Planet)
      s.vel.multiplyScalar(Math.exp(-0.8 * dt));
    }
    s.wp.x += s.vel.x * dt; s.wp.y += s.vel.y * dt; s.wp.z += s.vel.z * dt;
    // Boden
    const gg = gap();
    if (gg <= 0) {
      ter().upAt(s.wp, lup);
      const vUp = s.vel.dot(lup);
      if (!s.grounded && vUp < -4) rumble(Math.min(1, -vUp / 15), 0.4, 200);   // Aufsetzen spüren
      lift(-gg);
      if (vUp < 0) s.vel.addScaledVector(lup, -vUp);
      s.vel.multiplyScalar(Math.exp(-3 * dt));
      s.grounded = true;
      // auf dem Boden gerade ausrichten, Kurs bleibt
      const f2 = fwd().addScaledVector(lup, -fwd().dot(lup));
      if (f2.lengthSq() > 1e-4 && levelQuat(f2.normalize(), lup, qb)) s.q.slerp(qb, Math.min(1, dt * 4));
    } else if (gg > 0.4) s.grounded = false;
  }

  /* Rütteln der Kamera: Summe aus Sinus-Wellen (gleichmässig, kein Zufall nötig) */
  let shakeT = 0;
  const shakeOff = (amp) => {
    shakeT += 0.016;
    const a = amp;
    return [Math.sin(shakeT * 37.1) * Math.sin(shakeT * 13.3) * a, Math.sin(shakeT * 41.7 + 1.3) * Math.sin(shakeT * 9.1) * a];
  };

  function frame(dt, piloted) {
    if (piloted) {
      steer(dt);
      if (hit('boost')) rumble(0.15, 0.35, 120);
      if (hit('camera')) { s.camMode = s.camMode === 'chase' ? 'cockpit' : 'chase'; s.camInit = false; }
      if (s.heat > 0.15) rumble(Math.min(1, s.heat * 0.7), Math.min(1, s.heat), 60);
    }
    const cockpit = piloted && s.camMode === 'cockpit';
    m.cockpit.visible = cockpit;
    for (const e of m.exterior) e.visible = !cockpit;
    // Fahrwerk ein-/ausfahren (Kufen gleiten in den Rumpf)
    s.gearT += ((s.gearDown ? 1 : 0) - s.gearT) * Math.min(1, dt * 5);
    for (const g of m.gear) { g.position.y = g.userData.y0 + (1 - s.gearT) * 0.75; g.visible = s.gearT > 0.05; }
    toLocal(s.wp, m.g.position);
    m.g.quaternion.copy(s.q);
    const k = piloted ? Math.min(1, Math.max(0.15, s.thrust + 0.25)) : 0.05;
    m.glow.emissive.setRGB(1, 0.5 + k * 0.4, 0.2 + k * 0.6);
    m.glow.emissiveIntensity = 0.6 + k * 4;
    for (const n of m.glows) n.scale.setScalar(0.8 + k * 0.25);
    if (!piloted) { setFovKick(0); return; }
    // Schwebe-Modus verlassen: Kamera-Neigung geht wieder in die Nase über
    if (s.hover < 0.3) s.camPitch *= Math.exp(-dt * 2);
    // Weiterer Blickwinkel bei hohem Tempo und Boost
    const kick = 7 * clamp01((s.vel.length() - 60) / 900) + (s.boost && s.thrust > 0 ? 4 : 0);
    s.fovKick += (kick - s.fovKick) * (1 - Math.exp(-dt * 2.5));
    setFovKick(s.fovKick);
    const [sx, sy] = shakeOff(s.shake * 0.012);
    if (cockpit) {
      // Cockpit: Augenpunkt fest im Schiff, Blick folgt fast sofort
      camera.position.set(0, 1.2, -1.0).applyQuaternion(s.q).add(m.g.position);
      if (!s.camInit) { s.camQ.copy(s.q); s.camInit = true; }
      s.camQ.slerp(s.q, 1 - Math.exp(-dt * 25));
      camera.quaternion.copy(s.camQ);
      camera.rotateX(s.camPitch - 0.06 + sy);
      camera.rotateY(sx);
      return;
    }
    // Verfolgerkamera, gefedert: Feder zieht zum Ziel, Dämpfung etwas unter dem Grenzfall (leichtes Nachschwingen).
    // Geglättet wird der ABSTAND zum Schiff, nicht die Position – so stört das Verschieben des Ursprungs nicht.
    const off = v2.set(0, s.camDist * 0.26, s.camDist).applyQuaternion(s.q);
    if (!s.camInit) { s.camPos.copy(off); s.camVel.set(0, 0, 0); s.camQ.copy(s.q); s.camInit = true; }
    const K = 38, C = 2 * Math.sqrt(K) * 0.78;
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) {
      v3.copy(off).sub(s.camPos).multiplyScalar(K).addScaledVector(s.camVel, -C);
      s.camVel.addScaledVector(v3, h);
      s.camPos.addScaledVector(s.camVel, h);
    }
    // nie zu weit weg oder zu nah (bei sehr schnellen Drehungen)
    const d = s.camPos.length(), dw = off.length();
    if (d > dw * 1.6) s.camPos.multiplyScalar(dw * 1.6 / d);
    s.camQ.slerp(s.q, 1 - Math.exp(-dt * 6));
    camera.position.copy(m.g.position).add(s.camPos);
    camW.x = s.wp.x + s.camPos.x; camW.y = s.wp.y + s.camPos.y; camW.z = s.wp.z + s.camPos.z;
    const ga = ter().altitude(camW);
    if (ga < 0.8) camera.position.addScaledVector(ter().upAt(camW, lup), 0.8 - ga);
    camera.quaternion.copy(s.camQ);
    camera.rotateX(-0.12 + s.camPitch + sy);
    camera.rotateY(sx);
  }

  return {
    s, model: m.g, placeAt, placeOn, fixed, frame,
    focus: () => s.wp,
    speed: () => s.vel.length(),
    altitude: () => gap(),
    up: () => ter().upAt(s.wp, new THREE.Vector3()),
    canExit: () => s.gearDown && s.vel.length() < 4 && gap() < 2.5,
    /* Sinkrate (m/s, positiv = fällt) */
    sink: () => -s.vel.dot(ter().upAt(s.wp, v4)),
    /* Fahrwerk umschalten; am Boden bleibt es draussen. Rückgabe: neuer Zustand oder null */
    toggleGear() { if (s.grounded && s.gearDown) return null; s.gearDown = !s.gearDown; return s.gearDown; },
    resetCam() { s.camInit = false; s.camPitch = 0; },
    /* Ausstiegspunkt links neben dem Schiff (Welt-Koordinaten) */
    exitPoint() {
      ter().upAt(s.wp, lup);
      const r = v2.copy(RIGHT).applyQuaternion(s.q); r.addScaledVector(lup, -r.dot(lup)).normalize();
      const p = { x: s.wp.x - r.x * 4, y: s.wp.y - r.y * 4, z: s.wp.z - r.z * 4 };
      // Blickrichtung der Figur im Rahmen am Ausstiegspunkt
      const fq = frameAt(ter().upAt(p, v3), qb), f = fwd().applyQuaternion(qa.copy(fq).invert());
      return { p, yaw: Math.atan2(f.x, f.z) };
    },
    distTo(w) { return Math.hypot(w.x - s.wp.x, w.y - s.wp.y, w.z - s.wp.z); },
    serialize: () => ({ x: s.wp.x, y: s.wp.y, z: s.wp.z, q: s.q.toArray(), v: s.vel.toArray(), gear: s.gearDown, cam: s.camMode }),
    restore(d) {
      s.wp.x = d.x; s.wp.y = d.y; s.wp.z = d.z;
      s.q.fromArray(d.q || [0, 0, 0, 1]).normalize();
      s.vel.fromArray(d.v || [0, 0, 0]);
      const g = gap();
      if (g < 0) lift(-g);
      s.grounded = g <= 0.05;
      s.gearDown = d.gear !== false || s.grounded; s.gearT = s.gearDown ? 1 : 0;
      s.camMode = d.cam === 'cockpit' ? 'cockpit' : 'chase';
      s.camInit = false; s.heat = 0;
    },
  };
}
