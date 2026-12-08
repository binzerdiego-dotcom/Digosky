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
   „Oben“ ist überall die Richtung von der Planetenmitte weg.
   Landen (Prompt 09b): kein Autostart, keine automatische Landung. Das Schiff steht auf seinen drei
   Fahrwerksbeinen (eingefahren: auf dem Bauch) und legt sich an Hängen auf den Boden; über ~32° rutscht es.
   Beim Aufsetzen zählen Sinkrate, Tempo quer zum Boden, Neigung und Fahrwerk: harte Landungen kosten Rumpf.
   Mit wenig Rumpf bringen die Triebwerke weniger Leistung. Wasser trägt das Schiff, Lava frisst den Rumpf.
   Die Sinkbremse im Schwebe-Modus (nur mit Fahrwerk draussen) hält das Sinken knapp über dem Boden weich. */
import * as THREE from 'three';
import { buildShipModel } from '../models/ship.js';
import { held, hit, axis, look, steps, rumble } from '../core/input.js';
import { toLocal, wpos } from '../core/origin.js';
import { camera, setFovKick } from '../render/renderer.js';
import { frameAt } from './foot.js';

const CLEAR = 1.25;                 // Abstand Schiffsmitte → Boden, wenn es steht
const BELLY = 0.55;                 // dasselbe mit eingefahrenem Fahrwerk (liegt auf dem Bauch)
const FEET = [[0, -2.3], [-1.35, 1.55], [1.35, 1.55]];   // Fahrwerksbeine (x, z) im Schiff
const SLIDE = Math.cos(32 * Math.PI / 180);               // steiler rutscht das Schiff
const SAFE_SINK = 4;                // bis zu dieser Sinkrate (m/s) bleibt eine Landung schadlos
const ATM_TOP = 80000;              // Oberkante der Luft über Grund (m), wie im Himmels-Shader
const HOVER_H = 220;                // bis zu dieser Höhe (und langsam): Schwebe-Modus
const ROLL = 1.8, TURN = 1.1, MOUSE = 0.0017;
const FWD = new THREE.Vector3(0, 0, -1), UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), m4 = new THREE.Matrix4();
const lup = new THREE.Vector3(), up = new THREE.Vector3(), wind = new THREE.Vector3(), camW = { x: 0, y: 0, z: 0 };
const rightHv = new THREE.Vector3(), tdirV = new THREE.Vector3();
const nG = new THREE.Vector3(), gp = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], fp = { x: 0, y: 0, z: 0 };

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
/* opts.onLand({ rating: 'weich'|'gut'|'hart'|'crash', dmg 0..1, sink m/s, kind }) wird beim Aufsetzen gerufen */
export function createShip(scene, terrainRef, opts = {}) {
  const floorAt = opts.floorAt || (() => -Infinity);
  const onLand = opts.onLand || (() => {});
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
    // Rumpf 0..1 (09b), Boden unter dem Schiff, Lava-Kontakt, letzter Aufsetzpunkt
    hull: 1, ground: 'fest', slope: 0, lava: false, impactAt: null, impactK: 0, slideV: 0, bump: 0,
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
  /* Höhe eines Punkts über Boden oder Deck (Wasser- und Lava-Oberfläche zählen als Boden) */
  const surfAlt = (p) => { const a = ter().altitude(p), f = floorAt(p); return f > -Infinity ? Math.min(a, p.y - f) : a; };
  /* Art des Bodens unter p: 'deck' (Landefeld, Bauwerk), 'wasser', 'lava' oder 'fest' */
  const dd = [0, 0, 0];
  function groundKind(p) {
    const f = floorAt(p);
    if (f > -Infinity && p.y - f <= ter().altitude(p) + 0.01) return 'deck';
    const t = ter();
    t.dirOf(p, dd);
    const h = t.heightDir(dd[0], dd[1], dd[2]);
    if (h >= 0 || !t.profile.liquid || t.shape.water(dd[0], dd[1], dd[2], h) <= 0.5) return 'fest';
    return t.profile.liquid === 'lava' ? 'lava' : 'wasser';
  }
  /* Leistung der Triebwerke nach Rumpf: ab 30 % abwärts weniger (bei 0 % noch 40 %) */
  const power = () => (s.hull >= 0.3 ? 1 : 0.4 + s.hull * 2);

  /* Auf den Boden stellen; pos = Welt-Position (nur die Richtung zählt), heading im Rahmen am Ort */
  function placeAt(pos, heading = 0) {
    const d = [0, 0, 0];
    ter().dirOf(pos, d);
    ter().surfacePoint(d[0], d[1], d[2], s.wp, CLEAR);
    // Steht dort ein Landefeld, darauf stellen
    const f = floorAt({ x: s.wp.x, y: s.wp.y + 3, z: s.wp.z });
    if (f > -Infinity && f + CLEAR > s.wp.y) lift(f + CLEAR - s.wp.y);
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
      const pw = power();
      const cap = (inAir ? capAir(hGap) : capSpace(hGap)) * (boost ? (inAir ? 1.8 : 2.5) : 1) * (0.5 + 0.5 * pw);
      const acc = (14 + cap * 0.55) * (boost ? 1.6 : 1) * pw;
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
        let vt = lft * (boost ? 30 : 14);
        // Sinkbremse: mit ausgefahrenem Fahrwerk wird das Sinken knapp über dem Boden langsamer
        if (lft < 0 && !boost && s.gearDown) vt = Math.max(vt, -Math.min(14, 2.2 + hGap * 0.45));
        const vu = s.vel.dot(up);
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
      // Wind versetzt das Schiff (unten stärker als oben); wer steht, steht
      if (inAir) {
        windAt(up, wind);
        const k = s.grounded ? 0 : A * (1 - Hv * 0.5) * 0.4 * clamp01(hGap / 3);
        s.wp.x += wind.x * k * dt; s.wp.y += wind.y * k * dt; s.wp.z += wind.z * k * dt;
        s.turb = clamp01(wind.length() / 18) * A * clamp01(speed / 120);
      } else s.turb = 0;
      // Hitze beim Eintritt: schnell und schon in spürbarer Luft
      speed = s.vel.length();
      const heat = inAir ? clamp01((speed - 1400) / 2600) * clamp01(A * 20) : 0;
      s.heat += (heat - s.heat) * (1 - Math.exp(-3 * dt));
      s.shake = Math.max(s.heat, s.turb * 0.35, boost && thr > 0 ? 0.06 : 0, s.bump);
    } else {
      s.thrust = 0; s.heat *= Math.exp(-3 * dt); s.shake = s.bump; s.turb = 0;
      s.vel.addScaledVector(up, -g * dt);      // Schwerkraft zur Planetenmitte (je nach Planet)
      s.vel.multiplyScalar(Math.exp(-0.8 * dt));
    }
    s.wp.x += s.vel.x * dt; s.wp.y += s.vel.y * dt; s.wp.z += s.vel.z * dt;
    contact(dt, up, g);
    s.bump *= Math.exp(-5 * dt);
  }

  /* Bodenkontakt über die drei Fahrwerksbeine (eingefahren: Auflagepunkte am Bauch).
     Liegt ein Bein im Boden, wird das Schiff angehoben, an die Bodenebene gelegt, gebremst und – beim ersten
     Aufsetzen – die Landung bewertet. */
  function contact(dt, up, g) {
    if (gap() > 6) { s.grounded = false; s.lava = false; return; }
    const cy = -(BELLY + (CLEAR - BELLY) * s.gearT);
    let minA = Infinity;
    for (let i = 0; i < 3; i++) {
      v3.set(FEET[i][0] * (0.75 + 0.25 * s.gearT), cy, FEET[i][1]).applyQuaternion(s.q);
      fp.x = s.wp.x + v3.x; fp.y = s.wp.y + v3.y; fp.z = s.wp.z + v3.z;
      const a = surfAlt(fp);
      minA = Math.min(minA, a);
      gp[i].set(fp.x - up.x * a, fp.y - up.y * a, fp.z - up.z * a);
    }
    if (minA > 0.4) { s.grounded = false; s.lava = false; return; }
    if (minA > 0) return;
    // Bodenebene aus den drei Aufsetzpunkten (Normale nach oben)
    nG.crossVectors(v3.subVectors(gp[1], gp[0]), v4.subVectors(gp[2], gp[0]));
    if (nG.lengthSq() < 1e-8) nG.copy(up); else nG.normalize();
    if (nG.dot(up) < 0) nG.negate();
    const cosS = nG.dot(up);
    s.wp.x -= up.x * minA; s.wp.y -= up.y * minA; s.wp.z -= up.z * minA;
    const vN = -s.vel.dot(nG);                                 // Tempo in den Boden hinein
    const vT = v3.copy(s.vel).addScaledVector(nG, -s.vel.dot(nG)).length();
    const kind = groundKind(s.wp);
    if (!s.grounded && vN > 0.6) land(vN, vT, kind, up);
    s.grounded = true;
    if (vN > 0) s.vel.addScaledVector(nG, vN);
    // Reibung: auf den Beinen stark, auf dem Bauch rutscht man weiter; Wasser bremst weich
    const fr = kind === 'wasser' ? 1.2 : s.gearT > 0.6 ? 4 : 1.4;
    s.vel.multiplyScalar(Math.exp(-fr * dt));
    // Bauchlandung oder Rutschen auf dem Bauch: schabt am Rumpf
    if (s.gearT < 0.6 && kind !== 'wasser' && vT > 3) s.hull = Math.max(0, s.hull - vT * 0.0015 * dt);
    // Steiler Hang: das Schiff rutscht hangabwärts
    s.slideV = 0;
    if (cosS < SLIDE && kind !== 'wasser') {
      v3.copy(up).addScaledVector(nG, -cosS).negate();          // hangabwärts
      if (v3.lengthSq() > 1e-6) {
        v3.normalize();
        const sinS = Math.sqrt(1 - cosS * cosS);
        s.vel.addScaledVector(v3, g * (sinS - 0.62 * cosS) * dt);
        s.slideV = s.vel.dot(v3);
      }
    }
    // Lava: der Rumpf schmilzt
    s.lava = kind === 'lava';
    if (s.lava) s.hull = Math.max(0, s.hull - 0.12 * dt);
    // An die Bodenebene legen (Kurs bleibt); auf Wasser nur gerade
    const n = kind === 'wasser' ? up : nG;
    const f2 = fwd().addScaledVector(n, -fwd().dot(n));
    if (f2.lengthSq() > 1e-4 && levelQuat(f2.normalize(), n, qb)) s.q.slerp(qb, Math.min(1, dt * 6));
  }

  /* Boden unter dem Schiff für die Landeanzeige: Art und Hangneigung (Grad) aus drei Punkten im Abstand von 4 m */
  const pr = { x: 0, y: 0, z: 0 };
  function probeGround() {
    const t = ter(), u = t.upAt(s.wp, lup);
    const fh = v2.copy(FWD).applyQuaternion(s.q).addScaledVector(u, -v2.dot(u));
    if (fh.lengthSq() < 1e-4) fh.copy(RIGHT).applyQuaternion(s.q);
    fh.normalize();
    const rh = v3.crossVectors(fh, u);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094;
      pr.x = s.wp.x + (fh.x * Math.cos(a) + rh.x * Math.sin(a)) * 4;
      pr.y = s.wp.y + (fh.y * Math.cos(a) + rh.y * Math.sin(a)) * 4;
      pr.z = s.wp.z + (fh.z * Math.cos(a) + rh.z * Math.sin(a)) * 4;
      const h = surfAlt(pr);
      gp[i].set(pr.x - u.x * h, pr.y - u.y * h, pr.z - u.z * h);
    }
    nG.crossVectors(v3.subVectors(gp[1], gp[0]), v4.subVectors(gp[2], gp[0]));
    s.slope = nG.lengthSq() > 1e-8 ? Math.acos(Math.min(1, Math.abs(nG.normalize().dot(u)))) * 180 / Math.PI : 0;
    s.ground = groundKind(s.wp);
    if (s.ground !== 'fest') s.slope = 0;
  }

  /* Aufsetzen bewerten: Sinkrate vN und Tempo längs des Bodens vT (m/s) */
  function land(vN, vT, kind, up) {
    const gearOK = s.gearT > 0.9;
    const tilt = Math.acos(Math.min(1, v3.copy(UP).applyQuaternion(s.q).dot(nG))) * 180 / Math.PI;
    const safe = kind === 'wasser' ? SAFE_SINK + 3 : SAFE_SINK;
    let dmg = Math.max(0, vN - safe) * 0.065 + Math.max(0, vT - 9) * 0.01 + Math.max(0, tilt - 22) * 0.004;
    if (!gearOK && kind !== 'wasser') dmg += 0.05 + vN * 0.015 + vT * 0.002;
    const speed = Math.hypot(vN, vT);
    if (speed > 70 && kind !== 'wasser') dmg = Math.max(dmg, 0.6 + (speed - 70) * 0.004);
    dmg = Math.min(1, dmg);
    s.hull = Math.max(0, s.hull - dmg);
    const rating = dmg >= 0.45 ? 'crash' : dmg > 0.005 ? 'hart' : vN < 1.6 && vT < 4 ? 'weich' : 'gut';
    s.impactK = Math.min(1, Math.max(dmg * 2, (vN - 2) / 12));
    s.impactAt = rating === 'hart' || rating === 'crash' || vN > 3 ? { x: s.wp.x - up.x * CLEAR, y: s.wp.y - up.y * CLEAR, z: s.wp.z - up.z * CLEAR } : null;
    if (s.impactK > 0.05) rumble(Math.min(1, 0.25 + s.impactK), Math.min(1, s.impactK * 1.4), 120 + s.impactK * 350);
    if (rating === 'crash' || rating === 'hart') s.bump = Math.max(s.bump, 0.5 + s.impactK);
    onLand({ rating, dmg, sink: vN, slide: vT, kind, gear: gearOK, hull: s.hull });
  }

  /* Rütteln der Kamera: Summe aus Sinus-Wellen (gleichmässig, kein Zufall nötig) */
  let shakeT = 0;
  const shakeOff = (amp) => {
    shakeT += 0.016;
    const a = amp;
    return [Math.sin(shakeT * 37.1) * Math.sin(shakeT * 13.3) * a, Math.sin(shakeT * 41.7 + 1.3) * Math.sin(shakeT * 9.1) * a];
  };

  let probeT = 0;
  /* auto = true: das Schiff fliegt ohne Eingabe (Hyperraum-Sprung), Kamera und Anzeige laufen normal */
  function frame(dt, piloted, auto = false) {
    if ((probeT -= dt) <= 0 && gap() < 600) { probeT = 0.1; probeGround(); }
    if (piloted && !auto) {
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
    canExit: () => s.grounded && s.vel.length() < 4 && gap() < 2.5 && s.ground !== 'wasser' && s.ground !== 'lava',
    /* Landeanzeige (09b): Höhe über Grund, Sinkrate, Nicken und Rollen (Grad), Fahrwerk, Boden und Hangneigung */
    landInfo() {
      const u = ter().upAt(s.wp, v4), f = fwd(), r = v2.copy(RIGHT).applyQuaternion(s.q);
      return {
        alt: Math.max(0, gap()), sink: -s.vel.dot(u), speed: s.vel.length(),
        pitch: Math.asin(Math.max(-1, Math.min(1, f.dot(u)))) * 180 / Math.PI,
        roll: Math.asin(Math.max(-1, Math.min(1, r.dot(u)))) * 180 / Math.PI,
        gear: s.gearDown, gearT: s.gearT, ground: s.ground, slope: s.slope, grounded: s.grounded, hull: s.hull,
      };
    },
    /* Wartung am Landefeld: Rumpf um k (0..1) reparieren */
    repair(k) { s.hull = Math.min(1, s.hull + k); },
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
    serialize: () => ({ x: s.wp.x, y: s.wp.y, z: s.wp.z, q: s.q.toArray(), v: s.vel.toArray(), gear: s.gearDown, cam: s.camMode, hull: +s.hull.toFixed(3) }),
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
      s.hull = Number.isFinite(d.hull) ? Math.max(0, Math.min(1, d.hull)) : 1;
    },
  };
}
