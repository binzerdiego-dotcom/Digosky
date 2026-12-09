/* Zu Fuss: einfache Platzhalter-Figur (runde Formen) mit Laufen, Sprinten, Springen, Jetpack, Ducken, Schlagen,
   Ergeben und Verfolgerkamera. Tasten kommen als Aktionen aus input.js. Die richtige Spielfigur kommt in Prompt 13.
   Prompt 11: Leben und Ausdauer (vitals.js). Sprinten kostet Ausdauer; Stürze, Lava und Säure kosten Leben.
   Jetpack ohne Treibstoff: zweimal springen schaltet es ein, halten = steigen, loslassen = gleiten (langsam
   sinken, gut lenkbar); beim Aufsetzen geht es aus. Düsenflammen sind ein eigener Shader (jetflame).
   Laufen auf der Kugel (Prompt 05b): Die Figur hat einen eigenen Rahmen (Quaternion „frame“: lokal X, Y = oben,
   Z), der bei jedem Schritt so nachgedreht wird, dass Y von der Planetenmitte weg zeigt (Schwerkraft zur Mitte).
   Geschwindigkeit, Blickrichtung und Kamera rechnen in diesem Rahmen – so läuft man einmal um den Planeten,
   ohne dass sich an den Polen oder auf der Unterseite etwas verdreht. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { held, hit, twice, axis, look, steps, rumble } from '../core/input.js';
import { toLocal, wpos } from '../core/origin.js';
import { camera } from '../render/renderer.js';
import { collideSolids } from '../world/outpost.js';
import { tangentBasis } from '../world/sphere.js';
import { createVitals } from './vitals.js';
import { createJetFlames } from '../render/jetflame.js';

const WALK = 4.4, SPRINT = 8.5, CROUCH = 2.2, ACC = 14, AIR_ACC = 3, GRAV = 18, JUMP = 6.6;
const JET = 27, JET_MAX_UP = 7.5;        // Jetpack: Schubbeschleunigung, höchste Steiggeschwindigkeit
const JET_SPEED = 8.5, JET_ACC = 4.5;    // Jetpack: Tempo und Lenkbarkeit in der Luft
const GLIDE_FALL = 2.6;                  // Gleiten: höchstens so schnell sinken (m/s)
const FALL_SAFE = 13, FALL_DMG = 9;      // Sturz: ab dieser Aufprall-Geschwindigkeit Schaden (Punkte pro m/s darüber)
const LAVA_DPS = 34, ACID_DPS = 16;      // Schaden pro Sekunde auf Lava bzw. in Säure
const tmp = new THREE.Vector3(), up = new THREE.Vector3(), cur = new THREE.Vector3(), qa = new THREE.Quaternion();
const camW = { x: 0, y: 0, z: 0 };
const Y = new THREE.Vector3(0, 1, 0), basisM = new THREE.Matrix4(), e1 = [0, 0, 0], e2 = [0, 0, 0];

/* Rahmen am Ort: X = e1, Y = oben, Z = e2 (Tangentenrahmen aus sphere.js) */
export function frameAt(upv, out) {
  tangentBasis(upv.x, upv.y, upv.z, e1, e2);
  basisM.makeBasis(tmp.set(e1[0], e1[1], e1[2]), upv, cur.set(e2[0], e2[1], e2[2]));
  return out.setFromRotationMatrix(basisM);
}

const NOZZLE_X = [-0.13, 0.13], NOZZLE_Y = 0.8;     // Düsen-Austritt im Modell der Figur
function buildFigure() {
  const g = new THREE.Group();
  const suit = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.6 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xff9a3c, roughness: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a4a5a, roughness: 0.4 });
  const visor = new THREE.MeshStandardMaterial({ color: 0x5ad1ff, roughness: 0.15, metalness: 0.3, emissive: 0x0d3a52 });
  const add = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  add(new THREE.CapsuleGeometry(0.34, 0.5, 6, 16), suit, 0, 1.05, 0);                    // Rumpf
  add(new THREE.TorusGeometry(0.3, 0.06, 8, 24).rotateX(Math.PI / 2), accent, 0, 0.92, 0); // Gürtel
  const head = add(new THREE.SphereGeometry(0.3, 24, 16), suit, 0, 1.68, 0);              // Helm
  add(new THREE.SphereGeometry(0.22, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(Math.PI / 2), visor, 0, 0, 0.14, head).scale.set(1, 0.8, 0.7);
  add(new RoundedBoxGeometry(0.46, 0.56, 0.24, 3, 0.09), accent, 0, 1.15, -0.3);           // Rucksack
  // Zwei Düsen unter dem Rucksack (dunkles Metall, innen leicht glühend) und ihre Flammen
  const metal = new THREE.MeshStandardMaterial({ color: 0x4a525c, roughness: 0.35, metalness: 0.8 });
  for (const x of NOZZLE_X) {
    add(new THREE.CylinderGeometry(0.062, 0.085, 0.13, 16, 1, true), metal, x, NOZZLE_Y + 0.065, -0.3);
    add(new THREE.TorusGeometry(0.075, 0.016, 6, 16).rotateX(Math.PI / 2), dark, x, NOZZLE_Y + 0.005, -0.3);
  }
  const flames = createJetFlames(NOZZLE_X.map((x) => [x, NOZZLE_Y, -0.3]));
  g.add(flames.group);
  const limb = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10).translate(0, -l / 2 - r * 0.5, 0);
  const mkJoint = (x, y, geo, mat) => { const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p); add(geo, mat, 0, 0, 0, p); return p; };
  const armL = mkJoint(0.44, 1.38, limb(0.1, 0.5), suit), armR = mkJoint(-0.44, 1.38, limb(0.1, 0.5), suit);
  const legL = mkJoint(0.16, 0.78, limb(0.12, 0.5), dark), legR = mkJoint(-0.16, 0.78, limb(0.12, 0.5), dark);
  return { g, armL, armR, legL, legR, flames };
}

export function createFoot(scene, terrainRef, solids = () => []) {
  const fig = buildFigure();
  scene.add(fig.g);
  const p = {
    wp: wpos(0, 0, 0), vx: 0, vy: 0, vz: 0,       // Geschwindigkeit im Rahmen der Figur (vy = nach oben)
    frame: new THREE.Quaternion(),
    yaw: 0,                       // Blickrichtung der Figur
    camYaw: 0, camPitch: 0.25, camDist: 6,
    grounded: true, phase: 0, speed: 0, swim: false,
    jet: false, jetOn: false,     // Jetpack aktiv (nach Doppelsprung) / schiebt gerade
    jetK: 0,                      // Stärke der Flammen 0..1 (weich nachgeführt; Gleiten = kleine Flamme)
    sprinting: false,
    crouch: false, punchT: 0, hands: false,
    aim: null,                    // Welt-Punkt, auf den die Figur den Abbau-Laser richtet (07c), sonst null
  };
  const ter = () => terrainRef.current;
  const vitals = createVitals();
  let hazardT = 0, hazard = '';       // Boden unter den Füssen alle 0,25 s prüfen: '' | 'lava' | 'acid'
  // Schwerkraft des Planeten (1 = Erde); sehr leichte Monde nicht ganz so schwebend, damit man noch gut läuft
  const gravityK = () => Math.max(0.3, ter().gravity ?? 1);

  /* Rahmen so nachdrehen, dass lokal Y wieder genau von der Planetenmitte weg zeigt (kleinste Drehung) */
  function realign() {
    ter().upAt(p.wp, up);
    cur.copy(Y).applyQuaternion(p.frame);
    p.frame.premultiply(qa.setFromUnitVectors(cur, up)).normalize();
  }
  /* Auf den Boden stellen; pos = Welt-Position (nur die Richtung zählt), yaw im Rahmen am Ort */
  function placeAt(pos, yaw = 0) {
    const d = [0, 0, 0];
    ter().dirOf(pos, d);
    ter().surfacePoint(d[0], d[1], d[2], p.wp);
    frameAt(up.set(d[0], d[1], d[2]), p.frame);
    p.vx = p.vy = p.vz = 0; p.yaw = yaw; p.camYaw = yaw + Math.PI; p.grounded = true;   // Kamera hinter der Figur
    p.jet = p.jetOn = p.hands = false; p.jetK = 0;
  }

  /* Genau an eine Welt-Position stellen (Deck einer Station, Prompt 08); „oben“ von der Planetenmitte weg */
  function placeOn(pos, yaw = 0) {
    p.wp.x = pos.x; p.wp.y = pos.y; p.wp.z = pos.z;
    ter().upAt(p.wp, up);
    frameAt(up, p.frame);
    p.vx = p.vy = p.vz = 0; p.yaw = yaw; p.camYaw = yaw + Math.PI; p.grounded = true;
    p.jet = p.jetOn = p.hands = false; p.jetK = 0;
  }

  /* Höhe der Füsse über dem Boden (m), Bauten am Aussenposten mitgerechnet. Schiebt die Figur aus Kästen. */
  /* Abstand zum Boden. Im Wasser (06b) liegt der „Boden“ unter der Oberfläche: man sinkt bis zur Brust ein und schwimmt */
  const SWIM_DEPTH = 1.25;
  function groundGap() {
    let gap = ter().altitude(p.wp);
    const wd = gap < 2 ? ter().waterDepth(p.wp) : 0;
    p.swim = wd > 0.6 && gap < 0.3;
    if (wd > 0) gap += Math.min(SWIM_DEPTH, wd);
    // Bauten in der Nähe (Aussenposten, Stationen): dort ist „oben“ +Y, Kästen arbeiten mit y als Höhe
    const near = solids(p.wp);
    if (near.length) {
      const top = collideSolids(near, p.wp);
      if (top > -Infinity) gap = Math.min(gap, p.wp.y - top);
    }
    return gap;
  }

  /* Flüssigkeit unter der Figur: 'lava', 'acid' oder '' (wie die Bodenart beim Schiff) */
  const hd = [0, 0, 0];
  function hazardHere() {
    const t = ter(), liq = t.profile?.liquid;
    if (liq !== 'lava' && liq !== 'acid') return '';
    if (t.altitude(p.wp) > 1.5) return '';
    t.dirOf(p.wp, hd);
    const h = t.heightDir(hd[0], hd[1], hd[2]);
    if (h >= 0 || t.shape.water(hd[0], hd[1], hd[2], h) <= 0.5) return '';
    return liq;
  }

  function fixed(dt) {
    if (vitals.v.down) { p.vx = p.vz = 0; p.jet = p.jetOn = false; }
    realign();
    let f = axis('moveB', 'moveF'), s = axis('moveL', 'moveR');
    if (p.hands) f = s = 0;                          // ergeben: stehen bleiben
    p.crouch = held('crouch') && p.grounded;
    const sprint = held('sprint') && !p.crouch && vitals.canSprint() && !p.jet;
    let tx = 0, tz = 0;
    if (f || s) {
      const run = p.jet ? JET_SPEED : p.swim ? (sprint ? 3.2 : 2.1) : p.crouch ? CROUCH : sprint && f >= 0 ? SPRINT : WALK;
      const L = Math.max(1, Math.hypot(f, s)), sp = run / L;
      // vorwärts = weg von der Kamera (-sin, -cos), rechts = (cos, -sin)
      const sy = Math.sin(p.camYaw), cy = Math.cos(p.camYaw);
      tx = (-sy * f + cy * s) * sp; tz = (-cy * f - sy * s) * sp;
    }
    p.sprinting = sprint && (f > 0.1 || Math.abs(s) > 0.1) && p.speed > 1.5;
    vitals.tick(dt, p.sprinting);
    const k = Math.min(1, (p.grounded ? ACC : p.jet ? JET_ACC : AIR_ACC) * dt);
    p.vx += (tx - p.vx) * k;
    p.vz += (tz - p.vz) * k;
    if (p.grounded && held('jump') && !p.crouch && !p.hands && !vitals.v.down) { p.vy = p.swim ? JUMP * 0.55 : JUMP; p.grounded = false; }
    // Jetpack: nach zweimal Springen; halten = steigen, loslassen = gleiten
    p.jetOn = p.jet && !p.grounded && held('jump');
    if (p.jetOn) p.vy = Math.min(JET_MAX_UP, p.vy + JET * dt);
    const fall = GRAV * gravityK() * dt;             // Schwerkraft zur Planetenmitte (lokal -Y), je nach Planet
    if (p.jet && !p.jetOn) {
      // Gleiten: höchstens GLIDE_FALL sinken; wer schneller fällt, wird weich abgefangen
      if (p.vy > -GLIDE_FALL) p.vy = Math.max(-GLIDE_FALL, p.vy - fall);
      else p.vy += (-GLIDE_FALL - p.vy) * Math.min(1, 4 * dt);
    } else p.vy -= fall;
    p.jetK += ((p.jetOn ? 1 : p.jet && !p.grounded ? 0.28 : 0) - p.jetK) * Math.min(1, dt * (p.jetOn ? 14 : 6));
    tmp.set(p.vx, p.vy, p.vz).applyQuaternion(p.frame).multiplyScalar(dt);
    p.wp.x += tmp.x; p.wp.y += tmp.y; p.wp.z += tmp.z;
    const gap = groundGap();
    ter().upAt(p.wp, up);
    const lift = (h) => { p.wp.x += up.x * h; p.wp.y += up.y * h; p.wp.z += up.z * h; };
    if (gap <= 0) {
      if (p.vy < -9) rumble(0.6, 0.3, 140);
      // Sturz: Aufprall-Tempo über der sicheren Grenze kostet Leben (im Wasser nicht)
      if (!p.swim && -p.vy > FALL_SAFE) { vitals.damage((-p.vy - FALL_SAFE) * FALL_DMG, 'Sturz'); rumble(0.9, 0.6, 260); }
      lift(-gap); p.vy = Math.max(0, p.vy); p.grounded = true; p.jet = false;
    }
    else if (gap > 0.25) p.grounded = false;
    else if (p.vy <= 0) { lift(-gap); p.vy = 0; p.grounded = true; }   // Hang hinunter: am Boden bleiben
    p.speed = Math.hypot(p.vx, p.vz);
    // Gefährlicher Boden: auf Lava stehen oder in Säure schwimmen kostet Leben
    if ((hazardT -= dt) <= 0) { hazardT = 0.25; hazard = hazardHere(); }
    if (hazard && (p.grounded || p.swim)) vitals.damage((hazard === 'lava' ? LAVA_DPS : ACID_DPS) * dt, hazard === 'lava' ? 'Lava' : 'Säure');
    // Beim Abbauen schaut die Figur zum Ziel, sonst in Laufrichtung
    if (p.aim) {
      tmp.set(p.aim.x - p.wp.x, p.aim.y - p.wp.y, p.aim.z - p.wp.z).applyQuaternion(qa.copy(p.frame).invert());
      let d = Math.atan2(tmp.x, tmp.z) - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      p.yaw += d * Math.min(1, dt * 14);
    } else if (p.speed > 0.3) {
      const want = Math.atan2(p.vx, p.vz);
      let d = want - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      p.yaw += d * Math.min(1, dt * 12);
    }
  }

  function frame(dt) {
    // Einmal-Aktionen (pro Bild abgefragt)
    if (twice('jump') && !p.grounded && !p.jet) { p.jet = true; rumble(0.3, 0.5, 160); }
    if (hit('punch') && p.punchT <= 0 && !p.hands) { p.punchT = 0.35; rumble(0.2, 0.6, 90); }
    if (hit('surrender')) p.hands = !p.hands;
    if (p.hands && (Math.abs(axis('moveB', 'moveF')) > 0.5 || Math.abs(axis('moveL', 'moveR')) > 0.5)) p.hands = false;
    p.punchT = Math.max(0, p.punchT - dt);
    const m = look(dt);
    p.camYaw -= m.dx * 0.0024;
    p.camPitch = Math.max(-0.5, Math.min(1.25, p.camPitch + m.dy * 0.0022));
    const z = steps('zoomOut') - steps('zoomIn');
    p.camDist = Math.max(2.5, Math.min(14, p.camDist * (1 + z * 0.1)));
    // Figur zeichnen
    toLocal(p.wp, fig.g.position);
    fig.g.quaternion.copy(p.frame).multiply(qa.setFromAxisAngle(Y, p.yaw));
    p.phase += dt * (p.grounded ? p.speed * 1.9 : 0);
    const sw = Math.sin(p.phase) * Math.min(1, p.speed / 4) * 0.7;
    fig.legL.rotation.x = sw; fig.legR.rotation.x = -sw; fig.armL.rotation.x = -sw * 0.8; fig.armR.rotation.x = sw * 0.8;
    if (!p.grounded) { fig.legL.rotation.x = 0.4; fig.legR.rotation.x = -0.2; }
    if (p.punchT > 0) fig.armR.rotation.x = -Math.sin((1 - p.punchT / 0.35) * Math.PI) * 1.7;     // Schlag nach vorn
    if (p.hands) { fig.armL.rotation.x = fig.armR.rotation.x = Math.PI * 0.95; }                  // Hände hoch
    if (p.aim) {
      // Abbau-Laser: rechter Arm zeigt nach vorn, leicht zur Höhe des Ziels geneigt
      tmp.set(p.aim.x - p.wp.x, p.aim.y - p.wp.y, p.aim.z - p.wp.z).applyQuaternion(qa.copy(p.frame).invert());
      const pitch = Math.atan2(tmp.y - 1.35, Math.max(0.3, Math.hypot(tmp.x, tmp.z)));
      fig.armR.rotation.x = -Math.PI / 2 - Math.max(-0.9, Math.min(0.9, pitch));
    }
    // Ducken: Figur tiefer und etwas gestaucht
    const cr = p.crouch ? 1 : 0;
    fig.g.scale.y += ((1 - cr * 0.28) - fig.g.scale.y) * Math.min(1, dt * 12);
    fig.flames.update(dt, p.jetK);
    // Verfolgerkamera (im Rahmen der Figur, dann in die Welt gedreht)
    const cp = Math.cos(p.camPitch);
    tmp.set(Math.sin(p.camYaw) * cp, Math.sin(p.camPitch), Math.cos(p.camYaw) * cp).multiplyScalar(p.camDist).applyQuaternion(p.frame);
    up.copy(Y).applyQuaternion(p.frame);
    const target = fig.g.position.clone().addScaledVector(up, 1.5 * fig.g.scale.y);
    camera.position.copy(target).add(tmp);
    // nicht in den Boden: Höhe der Kamera über Grund prüfen und notfalls nach oben schieben
    camW.x = p.wp.x + camera.position.x - fig.g.position.x; camW.y = p.wp.y + camera.position.y - fig.g.position.y; camW.z = p.wp.z + camera.position.z - fig.g.position.z;
    let ga = ter().altitude(camW);
    // Deck einer Station: Kamera nicht unter das Deck (dort ist „oben“ +Y)
    for (const b of solids(camW)) {
      if (!b.deck) continue;
      const dx = camW.x - b.x, dz = camW.z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      if (Math.abs(lx) < b.hw + 2 && Math.abs(lz) < b.hd + 2 && camW.y > b.bottom - 3) ga = Math.min(ga, camW.y - b.top);
    }
    if (ga < 0.4) camera.position.addScaledVector(ter().upAt(camW, cur), 0.4 - ga);
    camera.up.copy(up);
    camera.lookAt(target);
  }

  return {
    p, fig, vitals,
    /* Welt-Positionen der Düsen-Austritte (für Partikel) und Richtung der Flammen (nach unten, Welt) */
    nozzles(out, dir) {
      for (let i = 0; i < NOZZLE_X.length; i++) {
        tmp.set(NOZZLE_X[i], NOZZLE_Y - 0.05, -0.3).multiply(fig.g.scale).applyQuaternion(fig.g.quaternion);
        out[i].x = p.wp.x + tmp.x; out[i].y = p.wp.y + tmp.y; out[i].z = p.wp.z + tmp.z;
      }
      dir.set(0, -1, 0).applyQuaternion(fig.g.quaternion);
    },
    show(v) { fig.g.visible = v; },
    placeAt, placeOn, fixed, frame,
    focus: () => p.wp,
    up: () => ter().upAt(p.wp, new THREE.Vector3()),
    serialize: () => ({ x: p.wp.x, y: p.wp.y, z: p.wp.z, yaw: p.yaw, camYaw: p.camYaw, camPitch: p.camPitch, camDist: p.camDist, frame: p.frame.toArray(),
      hp: Math.round(vitals.v.health) }),
    restore(d) {
      Object.assign(p, { yaw: d.yaw || 0, camYaw: d.camYaw ?? (d.yaw || 0) + Math.PI, camPitch: d.camPitch ?? 0.25, camDist: d.camDist ?? 6, vx: 0, vy: 0, vz: 0 });
      p.wp.x = d.x; p.wp.y = d.y ?? 0; p.wp.z = d.z;
      vitals.revive();
      if (d.hp > 0) vitals.v.health = Math.min(vitals.v.health, d.hp);
      if (d.frame) p.frame.fromArray(d.frame).normalize(); else frameAt(ter().upAt(p.wp, up), p.frame);
      realign();
      // immer auf dem Boden (oder Deck) starten: nie darin, und nie in der Luft (sonst Sturz beim Laden)
      const gap = groundGap();
      ter().upAt(p.wp, up); p.wp.x -= up.x * gap; p.wp.y -= up.y * gap; p.wp.z -= up.z * gap;
      p.grounded = true; p.jet = p.jetOn = false; p.jetK = 0;
    },
  };
}
