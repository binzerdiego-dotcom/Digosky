/* Zu Fuss: Spielfigur (Modell models/astronaut.js, Animationen anim.js) mit Laufen, Sprinten, Springen, Jetpack,
   Ducken, Schlagen, Ergeben, Tanzen, Telefonieren, Einsteigen und Sitzen im Cockpit. Tasten kommen als Aktionen aus input.js.
   Prompt 13: Kamera wahlweise in Ich-Sicht (im Helm, Kopf ausgeblendet) oder dahinter; die Verfolgerkamera geht
   nicht durch Bauten und Hügel (Strahl gegen die Kästen und Höhenproben, rückt schnell heran, gleitet langsam zurück).
   Prompt 11: Leben und Ausdauer (vitals.js). Sprinten kostet Ausdauer; Stürze, Lava und Säure kosten Leben.
   Jetpack ohne Treibstoff: zweimal springen schaltet es ein, halten = steigen, loslassen = gleiten (langsam
   sinken, gut lenkbar); beim Aufsetzen geht es aus. Düsenflammen sind ein eigener Shader (jetflame).
   Laufen auf der Kugel (Prompt 05b): Die Figur hat einen eigenen Rahmen (Quaternion „frame“: lokal X, Y = oben,
   Z), der bei jedem Schritt so nachgedreht wird, dass Y von der Planetenmitte weg zeigt (Schwerkraft zur Mitte).
   Geschwindigkeit, Blickrichtung und Kamera rechnen in diesem Rahmen – so läuft man einmal um den Planeten,
   ohne dass sich an den Polen oder auf der Unterseite etwas verdreht. */
import * as THREE from 'three';
import { bus } from '../core/bus.js';
import { held, hit, twice, axis, look, steps, rumble } from '../core/input.js';
import { toLocal, wpos, origin } from '../core/origin.js';
import { camera } from '../render/renderer.js';
import { collideSolids } from '../world/outpost.js';
import { tangentBasis } from '../world/sphere.js';
import { createVitals } from './vitals.js';
import { createJetFlames } from '../render/jetflame.js';
import { buildAstronaut, disposeAstronaut, NOZZLES, EYE, normLook } from '../models/astronaut.js';
import { createAnimator, CLIP_NAMES } from './anim.js';
import { setFaceLight } from '../models/npc/material.js';

const WALK = 4.4, SPRINT = 8.5, CROUCH = 2.2, ACC = 14, AIR_ACC = 3, GRAV = 18, JUMP = 6.6;
const JET = 27, JET_MAX_UP = 7.5;        // Jetpack: Schubbeschleunigung, höchste Steiggeschwindigkeit
const JET_SPEED = 8.5, JET_ACC = 4.5;    // Jetpack: Tempo und Lenkbarkeit in der Luft
const GLIDE_FALL = 2.6;                  // Gleiten: höchstens so schnell sinken (m/s)
const FALL_SAFE = 13, FALL_DMG = 9;      // Sturz: ab dieser Aufprall-Geschwindigkeit Schaden (Punkte pro m/s darüber)
const LAVA_DPS = 34, ACID_DPS = 16;      // Schaden pro Sekunde auf Lava bzw. in Säure
const tmp = new THREE.Vector3(), up = new THREE.Vector3(), cur = new THREE.Vector3(), qa = new THREE.Quaternion();
const camW = { x: 0, y: 0, z: 0 };
const SEAT = new THREE.Vector3(0, -0.96, -1.3);    // Fusspunkt der sitzenden Figur im Schiff (Schiffs-Rahmen, Nase = -Z); Helm reicht in die Kanzel
const BOARD_TIME = 0.8;                            // Einsteigen dauert so lange (s)
const smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const Y = new THREE.Vector3(0, 1, 0), basisM = new THREE.Matrix4(), e1 = [0, 0, 0], e2 = [0, 0, 0];

/* Rahmen am Ort: X = e1, Y = oben, Z = e2 (Tangentenrahmen aus sphere.js) */
export function frameAt(upv, out) {
  tangentBasis(upv.x, upv.y, upv.z, e1, e2);
  basisM.makeBasis(tmp.set(e1[0], e1[1], e1[2]), upv, cur.set(e2[0], e2[1], e2[2]));
  return out.setFromRotationMatrix(basisM);
}

/* blockers(): weitere Hindernisse für die Kamera als Kugeln [{ x, y, z, r }] in Welt-Koordinaten (z. B. das Schiff) */
export function createFoot(scene, terrainRef, solids = () => [], blockers = () => []) {
  let fig = null, flames = null, figLook = normLook(null), shown = false;
  const handItems = [];                // Dinge in der rechten Hand (Abbau-Laser), überleben einen Umbau der Figur
  function rebuild() {
    if (fig) { scene.remove(fig.g); disposeAstronaut(fig); }
    fig = buildAstronaut(figLook);
    flames = flames || createJetFlames(NOZZLES);
    fig.J.chest.add(flames.group);
    for (const o of handItems) fig.hands.R.add(o);
    fig.g.visible = shown;
    scene.add(fig.g);
    anim?.setFigure(fig);
  }
  let anim = null;
  rebuild();
  anim = createAnimator(fig);
  const targets = Object.fromEntries(CLIP_NAMES.map((n) => [n, 0])), over = { punch: 0, aim: 0, phone: 0, surrender: 0 };
  const lookAt = { yaw: 0, pitch: 0 };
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
    view: 'third',                // Kamera: 'third' (dahinter) oder 'first' (Ich-Sicht)
    camCur: 6, camH: 1.5,         // Kamera-Abstand nach Hindernissen, Höhe des Blickpunkts
    dance: false, phone: false,   // Tanzen, Telefonieren
    landT: 1, landAmp: 0,         // Einfedern nach dem Landen
    board: null,                  // Einsteigen läuft: { t, from, to(), yaw0, done }
    shove: { x: 0, z: 0 },        // Stoss von aussen (Schubser, Schläge; 20b), klingt schnell ab
    talk: null, talkK: 0,         // Gespräch: Kopf der anderen Person { x, y, z, h } (Füsse und Kopfhöhe), Kamera-Übergang 0..1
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
    p.jet = p.jetOn = p.hands = false; p.jetK = 0; p.board = p.talk = null; p.talkK = p.shove.x = p.shove.z = 0; p.dance = false; p.camCur = p.camDist;
  }

  /* Genau an eine Welt-Position stellen (Deck einer Station, Prompt 08); „oben“ von der Planetenmitte weg */
  function placeOn(pos, yaw = 0) {
    p.wp.x = pos.x; p.wp.y = pos.y; p.wp.z = pos.z;
    ter().upAt(p.wp, up);
    frameAt(up, p.frame);
    p.vx = p.vy = p.vz = 0; p.yaw = yaw; p.camYaw = yaw + Math.PI; p.grounded = true;
    p.jet = p.jetOn = p.hands = false; p.jetK = 0; p.board = p.talk = null; p.talkK = p.shove.x = p.shove.z = 0; p.dance = false; p.camCur = p.camDist;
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
    if (p.board) return;                             // Einsteigen: Bewegung kommt aus frame()
    if (vitals.v.down) { p.vx = p.vz = 0; p.jet = p.jetOn = false; }
    realign();
    let f = axis('moveB', 'moveF'), s = axis('moveL', 'moveR');
    if (p.hands || p.talk) f = s = 0;                // ergeben oder im Gespräch: stehen bleiben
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
    tmp.set(p.vx + p.shove.x, p.vy, p.vz + p.shove.z).applyQuaternion(p.frame).multiplyScalar(dt);
    const fade = Math.exp(-6 * dt); p.shove.x *= fade; p.shove.z *= fade;
    p.wp.x += tmp.x; p.wp.y += tmp.y; p.wp.z += tmp.z;
    const gap = groundGap();
    ter().upAt(p.wp, up);
    const lift = (h) => { p.wp.x += up.x * h; p.wp.y += up.y * h; p.wp.z += up.z * h; };
    if (gap <= 0) {
      if (p.vy < -9) rumble(0.6, 0.3, 140);
      // Sturz: Aufprall-Tempo über der sicheren Grenze kostet Leben (im Wasser nicht)
      if (!p.swim && -p.vy > FALL_SAFE) { vitals.damage((-p.vy - FALL_SAFE) * FALL_DMG, 'Sturz'); rumble(0.9, 0.6, 260); }
      if (!p.grounded && p.vy < -3) { p.landT = 0; p.landAmp = Math.min(1, (-p.vy - 2) / 9); }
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
    } else if (p.talk) {
      p.yaw += wrap(yawTo(p.talk) - p.yaw) * Math.min(1, dt * 9);
    } else if (p.view === 'first') {
      p.yaw = p.camYaw + Math.PI;                    // Ich-Sicht: Körper schaut immer in Blickrichtung
    } else if (p.speed > 0.3) {
      const want = Math.atan2(p.vx, p.vz);
      let d = want - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      p.yaw += d * Math.min(1, dt * 12);
    }
  }

  /* Strahl vom Blickpunkt zur Kamera gegen die Kästen der Bauten (dort ist „oben“ +Y): erster Treffer (m) */
  function rayBoxes(o, d, maxD) {
    let best = maxD;
    for (const b of solids(o)) {
      const dx = o.x - b.x, dz = o.z - b.z;
      const ox = dx * b.c - dz * b.s, oz = dx * b.s + dz * b.c, oy = o.y;
      const vx = d.x * b.c - d.z * b.s, vz = d.x * b.s + d.z * b.c, vy = d.y;
      let t0 = 0, t1 = best, ok = true;
      for (const [os, vs, lo, hi] of [[ox, vx, -b.hw, b.hw], [oy, vy, b.bottom, b.top], [oz, vz, -b.hd, b.hd]]) {
        if (Math.abs(vs) < 1e-6) { if (os < lo || os > hi) { ok = false; break; } continue; }
        let a = (lo - os) / vs, c = (hi - os) / vs;
        if (a > c) [a, c] = [c, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, c);
        if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 > 0) best = Math.min(best, t0);        // Blickpunkt im Kasten selbst: nicht zählen
    }
    // Kugeln (Schiff): Strahl-Kugel-Schnitt
    for (const k of blockers()) {
      const ox = o.x - k.x, oy = o.y - k.y, oz = o.z - k.z;
      const bq = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - k.r * k.r;
      if (c < 0) continue;                                  // Blickpunkt in der Kugel: nicht zählen
      const disc = bq * bq - c;
      if (disc > 0) { const t = -bq - Math.sqrt(disc); if (t > 0) best = Math.min(best, t); }
    }
    return best;
  }

  /* Ziel-Gewichte der Animationen aus dem Zustand der Figur */
  function animTargets() {
    for (const n of CLIP_NAMES) targets[n] = 0;
    const v = p.speed;
    if (vitals.v.down) targets.down = 1;
    else if (p.board) targets.board = 1;
    else if (p.swim) targets.swim = 1;
    else if (!p.grounded) {
      if (p.jetOn) targets.jet = 1;
      else if (p.jet) targets.glide = 1;
      else { const up1 = smooth01(-4, 2, p.vy); targets.jumpUp = up1; targets.fall = 1 - up1; }
    } else if (p.crouch) {
      const m = smooth01(0.2, 1, v);
      targets.crouchWalk = m; targets.crouch = 1 - m;
    } else {
      const move = smooth01(0.15, 1.2, v), run = smooth01(3, 6.5, v);
      targets.run = run; targets.walk = move * (1 - run);
      if (p.dance && v < 0.3) targets.dance = 1; else targets.idle = 1 - move;
    }
    over.punch = p.punchT > 0 ? 1 : 0;
    over.aim = p.aim ? 1 : 0;
    over.phone = p.phone && !p.aim && !p.hands && !vitals.v.down ? 1 : 0;
    over.surrender = p.hands ? 1 : 0;
  }

  /* Figur animieren (gemeinsam für zu Fuss, Sitzen und Vorschau) */
  function animate(dt, look) {
    const ctx = anim.ctx;
    ctx.punch = 1 - p.punchT / 0.35;
    const lv = tmp.set(p.vx, 0, p.vz).applyAxisAngle(Y, -p.yaw);
    ctx.lean = Math.max(-0.6, Math.min(0.6, lv.z / 9)); ctx.side = Math.max(-0.5, Math.min(0.5, -lv.x / 9));
    p.landT += dt;
    const landK = p.landT < 0.45 ? Math.sin(p.landT / 0.45 * Math.PI) ** 0.7 * p.landAmp : 0;
    anim.update(dt, targets, over, landK, look);
    fig.phone.visible = anim.overlay.phone > 0.3;
  }

  function frame(dt) {
    const down = vitals.v.down;
    // Einmal-Aktionen (pro Bild abgefragt)
    if (!p.board && !down) {
      if (twice('jump') && !p.grounded && !p.jet) { p.jet = true; rumble(0.3, 0.5, 160); }
      if (hit('punch') && p.punchT <= 0 && !p.hands) { p.punchT = 0.35; p.dance = false; rumble(0.2, 0.6, 90); }
      if (hit('surrender')) { p.hands = !p.hands; p.dance = false; }
      if (hit('dance')) { p.dance = !p.dance; p.hands = false; }
      if (hit('phone')) p.phone = !p.phone;
      if (hit('camera')) setView(p.view === 'first' ? 'third' : 'first');
      const moving = Math.abs(axis('moveB', 'moveF')) > 0.5 || Math.abs(axis('moveL', 'moveR')) > 0.5;
      if (moving) { p.hands = false; p.dance = false; }
      if (!p.grounded || p.crouch) p.dance = false;
    }
    const before = p.punchT; p.punchT = Math.max(0, p.punchT - dt);
    if (before > 0.24 && p.punchT <= 0.24) bus.emit('player:punch', { p: p.wp, dir: new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw)).applyQuaternion(p.frame) });   // die Faust ist vorn (19b)
    const fp = p.view === 'first';
    const m = p.talk ? talkLook(dt, fp) : look(dt);
    p.camYaw -= m.dx * 0.0024;
    p.camPitch = Math.max(fp ? -1.35 : -0.5, Math.min(fp ? 1.4 : 1.25, p.camPitch + m.dy * 0.0022));
    const z = steps('zoomOut') - steps('zoomIn');
    if (z > 0 && fp) setView('third');
    else if (z < 0 && !fp && p.camDist <= 2.5) setView('first');      // ganz heranzoomen → Ich-Sicht
    else p.camDist = Math.max(2.5, Math.min(14, p.camDist * (1 + z * 0.1)));
    if (p.board) boardStep(dt);
    // Schrittakt: ein ganzer Takt = zwei Schritte, Schrittlänge wächst mit dem Tempo
    if (p.grounded) anim.ctx.ph += dt * p.speed / (1.1 + 0.4 * p.speed) * Math.PI * 2;
    // Figur aufstellen und animieren
    toLocal(p.wp, fig.g.position);
    fig.g.quaternion.copy(p.frame).multiply(qa.setFromAxisAngle(Y, p.yaw));
    animTargets();
    // Kopf folgt dem Blick der Kamera (seitlich nur, solange die Kamera nicht von vorn schaut)
    if (fp) { lookAt.yaw = 0; lookAt.pitch = Math.max(-0.7, Math.min(0.8, p.camPitch * 0.75)); }
    else {
      const rel = wrap(p.camYaw + Math.PI - p.yaw), fade = smooth01(2.1, 1.3, Math.abs(rel));
      lookAt.yaw = Math.max(-0.9, Math.min(0.9, rel)) * fade * (p.aim || p.board || down ? 0 : 1);
      lookAt.pitch = Math.max(-0.3, Math.min(0.35, p.camPitch * 0.3)) * fade;
    }
    animate(dt, lookAt);
    flames.update(dt, p.jetK);
    fig.headVis.visible = !fp;
    camFrame(dt, fp);
  }

  /* Gespräch (20b): Die Maus gehört dem Gesprächsrad, der Blick wandert von selbst zur anderen Person */
  const yawTo = (q) => { tmp.set(q.x - p.wp.x, q.y - p.wp.y, q.z - p.wp.z).applyQuaternion(qa.copy(p.frame).invert()); return Math.atan2(tmp.x, tmp.z); };
  const NO_LOOK = { dx: 0, dy: 0 }, talkAt = { x: 0, y: 0, z: 0, h: 1.5 };
  function talkLook(dt, fp) {
    const q = p.talk, k = 1 - Math.exp(-dt * 6);
    p.camYaw += wrap(yawTo(q) + Math.PI - p.camYaw) * k;
    const d = Math.max(0.8, Math.hypot(tmp.x, tmp.z)), eyeY = EYE[1] + 1.5;
    p.camPitch += ((fp ? Math.atan2(eyeY - q.h - tmp.y, d) : 0.16) - p.camPitch) * k;
    return NO_LOOK;
  }
  /* Kamera im Gespräch: über die rechte Schulter, die andere Person links der Mitte (rechts ist Platz fürs Rad) */
  const talkN = new THREE.Vector3(), talkF = new THREE.Vector3(), talkR = new THREE.Vector3(), talkC = new THREE.Vector3();
  /* Über welche Schulter? Rechts, ausser dort steht etwas zwischen Kamera und der anderen Person und links ist frei */
  const talkO = { x: 0, y: 0, z: 0 };
  let talkS = 1, talkTo = 1, talkT = 0;
  function sideFree(s, feet) {
    dirW.copy(feet).addScaledVector(up, 1.5).addScaledVector(talkF, -0.62).addScaledVector(talkR, 0.78 * s);
    talkO.x = talkAt.x + up.x * talkAt.h * 0.92; talkO.y = talkAt.y + up.y * talkAt.h * 0.92; talkO.z = talkAt.z + up.z * talkAt.h * 0.92;
    dirW.x += origin.x - talkO.x; dirW.y += origin.y - talkO.y; dirW.z += origin.z - talkO.z;
    const far = dirW.length();
    if (rayBoxes(talkO, dirW.divideScalar(far || 1), far + 0.2) < far) return false;
    return !p.talk.clear || p.talk.clear(talkO, dirW, far);
  }
  function talkCam(dt, target) {
    if (p.talk) Object.assign(talkAt, p.talk);
    p.talkK = Math.max(0, Math.min(1, p.talkK + (p.talk ? dt * 1.9 : -dt * 2.4)));
    setFaceLight(0.5 * p.talkK);
    if (p.talkK <= 0) { talkTo = 1; talkT = 0; return; }
    const k = smooth01(0, 1, p.talkK), feet = fig.g.position;
    toLocal(talkAt, talkN);
    talkF.copy(talkN).sub(feet); talkF.addScaledVector(up, -talkF.dot(up));
    const d = Math.max(0.6, talkF.length());
    talkF.normalize(); talkR.crossVectors(talkF, up);
    if (p.talk && (talkT -= dt) <= 0) { talkT = 0.4; if (!sideFree(talkTo, feet) && sideFree(-talkTo, feet)) talkTo = -talkTo; }
    if (p.talkK < 0.1 && p.talk) talkS = talkTo;
    talkS += (talkTo - talkS) * (1 - Math.exp(-dt * 5));
    const wide = camera.aspect > 1.2 ? 1 : 0;               // hochkant: Person in die Mitte, das Rad liegt unten
    talkC.copy(feet).addScaledVector(up, 1.42 + 0.3 * (talkAt.h - 1.4)).addScaledVector(talkF, -0.62).addScaledVector(talkR, 0.78 * talkS);
    // nichts zwischen Kopf der Figur und Kamera
    dirW.copy(talkC).sub(target);
    const far = dirW.length();
    dirW.divideScalar(far || 1);
    const free = rayBoxes(tW, dirW, far + 0.3) - 0.3;
    if (free < far) talkC.copy(target).addScaledVector(dirW, Math.max(0.25, free));
    talkN.addScaledVector(up, talkAt.h - (wide ? 0.24 : 0.8)).addScaledVector(talkR, wide * (0.34 + 0.2 * d));
    camera.position.lerp(talkC, k);
    target.lerp(talkN, k);
  }

  /* Kamera: Ich-Sicht im Helm oder Verfolgerkamera (im Rahmen der Figur, dann in die Welt gedreht) */
  const eye = new THREE.Vector3(), dirW = new THREE.Vector3(), tW = { x: 0, y: 0, z: 0 }, probe = { x: 0, y: 0, z: 0 };
  function camFrame(dt, fp) {
    up.copy(Y).applyQuaternion(p.frame);
    const cp = Math.cos(p.camPitch);
    dirW.set(Math.sin(p.camYaw) * cp, Math.sin(p.camPitch), Math.cos(p.camYaw) * cp).applyQuaternion(p.frame);   // von der Figur zur Kamera
    camera.up.copy(up);
    if (fp) {
      fig.g.updateMatrixWorld(true);
      fig.J.head.localToWorld(eye.set(EYE[0], EYE[1], EYE[2]));
      camera.position.copy(eye);
      camera.lookAt(eye.sub(dirW));
      p.camCur = 0.5;
      return;
    }
    p.camH += ((p.crouch ? 1.1 : vitals.v.down ? 0.9 : 1.5) - p.camH) * Math.min(1, dt * 8);
    const target = fig.g.position.clone().addScaledVector(up, p.camH);
    // Hindernisse zwischen Figur und Kamera: Bauten (Strahl gegen Kästen) und Gelände (Höhenproben entlang des Strahls)
    tW.x = p.wp.x + up.x * p.camH; tW.y = p.wp.y + up.y * p.camH; tW.z = p.wp.z + up.z * p.camH;
    let allowed = rayBoxes(tW, dirW, p.camDist) - 0.3;
    for (let i = 1; i <= 6; i++) {
      const d = p.camDist * i / 6;
      if (d > allowed) break;
      probe.x = tW.x + dirW.x * d; probe.y = tW.y + dirW.y * d; probe.z = tW.z + dirW.z * d;
      if (ter().altitude(probe) < 0.25) { allowed = Math.min(allowed, p.camDist * (i - 0.6) / 6); break; }
    }
    allowed = Math.max(0.6, allowed);
    // schnell heranrücken, langsam wieder zurückgleiten
    p.camCur = allowed < p.camCur ? allowed : p.camCur + (allowed - p.camCur) * (1 - Math.exp(-dt * 2.5));
    camera.position.copy(target).addScaledVector(dirW, p.camCur);
    talkCam(dt, target);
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
    camera.lookAt(target);
  }

  function setView(v) {
    p.view = v === 'first' ? 'first' : 'third';
    if (p.view === 'third') { p.camPitch = Math.max(-0.5, Math.min(1.25, p.camPitch)); p.camDist = Math.max(p.camDist, 3.2); p.camCur = 0.8; }
  }

  /* Einsteigen: kurz in die Knie, dann in einem Bogen auf den Sitz springen; danach done() */
  function boardStep(dt) {
    const b = p.board;
    b.t += dt;
    const k = Math.min(1, b.t / BOARD_TIME);
    anim.ctx.board = k;
    const to = b.to();
    // zum Schiff drehen
    tmp.set(to.x - b.from.x, to.y - b.from.y, to.z - b.from.z).applyQuaternion(qa.copy(p.frame).invert());
    p.yaw += wrap(Math.atan2(tmp.x, tmp.z) - p.yaw) * Math.min(1, dt * 10);
    if (k > 0.35) {
      const u = smooth01(0.35, 1, k), hop = Math.sin(u * Math.PI) * 1.1;
      ter().upAt(b.from, up);
      p.wp.x = b.from.x + (to.x - b.from.x) * u + up.x * hop;
      p.wp.y = b.from.y + (to.y - b.from.y) * u + up.y * hop;
      p.wp.z = b.from.z + (to.z - b.from.z) * u + up.z * hop;
    }
    if (k >= 1) { const done = b.done; p.board = null; done(); }
  }

  const seatW = { x: 0, y: 0, z: 0 }, qs = new THREE.Quaternion(), YAW_PI = new THREE.Quaternion().setFromAxisAngle(Y, Math.PI);
  /* Welt-Position des Sitzes im Schiff */
  function seatPoint(shipWp, shipQ, out = seatW) {
    tmp.copy(SEAT).applyQuaternion(shipQ);
    out.x = shipWp.x + tmp.x; out.y = shipWp.y + tmp.y; out.z = shipWp.z + tmp.z;
    return out;
  }

  return {
    p, vitals,
    get fig() { return fig; },
    get look() { return figLook; },
    /* Aussehen ändern (Charakter-Editor, Laden einer Welt): Figur wird neu gebaut */
    setLook(l) {
      const n = normLook(l);
      if (JSON.stringify(n) === JSON.stringify(figLook)) return;
      figLook = n; rebuild();
    },
    /* Ding in die rechte Hand legen (bleibt auch beim Umbau der Figur) */
    attachHand(o) { handItems.push(o); fig.hands.R.add(o); },
    /* Welt-Positionen der Düsen-Austritte (für Partikel) und Richtung der Flammen (nach unten, Welt) */
    nozzles(out, dir) {
      fig.g.updateMatrixWorld(true);
      for (let i = 0; i < NOZZLES.length; i++) {
        fig.J.chest.localToWorld(tmp.set(NOZZLES[i][0], NOZZLES[i][1] - 0.02, NOZZLES[i][2]));
        out[i].x = tmp.x + origin.x; out[i].y = tmp.y + origin.y; out[i].z = tmp.z + origin.z;
      }
      dir.set(0, -1, 0).applyQuaternion(fig.J.chest.getWorldQuaternion(qs));
    },
    show(v) { shown = v; fig.g.visible = v; },
    placeAt, placeOn, fixed, frame, setView,
    /* Einsteigen beginnen: shipWp/shipQ liefern Lage des Schiffs, done() wenn man sitzt */
    board(ship, done) {
      p.board = { t: 0, from: { ...p.wp }, to: () => seatPoint(ship.wp, ship.q), done };
      p.dance = p.hands = false; p.phone = false; p.jet = p.jetOn = false; p.jetK = 0;
    },
    boarding: () => !!p.board,
    /* Im Schiff sitzen (Zustand „ship“): Figur auf dem Sitz, sichtbar nur mit Verfolgerkamera */
    seated(dt, ship, visible) {
      fig.g.visible = shown = visible;
      if (!visible) return;
      seatPoint(ship.wp, ship.q);
      toLocal(seatW, fig.g.position);
      fig.g.quaternion.copy(ship.q).multiply(YAW_PI);
      for (const n of CLIP_NAMES) targets[n] = 0;
      targets.sit = 1; over.punch = over.aim = over.phone = over.surrender = 0;
      anim.update(dt, targets, over, 0, null, 14);
      fig.phone.visible = false;
      fig.headVis.visible = true;
      flames.update(dt, 0);
    },
    /* Stoss: dir = Richtung in der Welt, force = Tempo (m/s). Die Figur taumelt ein Stück und geht kurz in die Knie. */
    shove(dir, force) {
      tmp.set(dir.x, dir.y, dir.z).applyQuaternion(qa.copy(p.frame).invert());
      p.shove.x += tmp.x * force; p.shove.z += tmp.z * force;
      p.landT = 0; p.landAmp = Math.min(0.8, force / 8); p.dance = false;
    },
    /* Augenhöhe der Figur in der Welt (für Sichtprüfungen) */
    head(out) { ter().upAt(p.wp, up); out.x = p.wp.x + up.x * 1.5; out.y = p.wp.y + up.y * 1.5; out.z = p.wp.z + up.z * 1.5; return out; },
    /* Nach dem Aussteigen: kurz einfedern */
    hopOut() { p.landT = 0; p.landAmp = 0.7; },
    /* Vorschau im Hauptmenü (Charakter-Editor): Figur steht an pos und schaut in Richtung yaw */
    preview(dt, pos, yaw) {
      if (Math.abs(pos.x - p.wp.x) + Math.abs(pos.z - p.wp.z) > 0.01) placeAt(pos, yaw);
      p.yaw = yaw; p.speed = 0; p.crouch = p.hands = p.phone = p.dance = false; p.punchT = 0; p.aim = null;
      toLocal(p.wp, fig.g.position);
      fig.g.quaternion.copy(p.frame).multiply(qa.setFromAxisAngle(Y, p.yaw));
      animTargets();
      animate(dt, null);
      fig.headVis.visible = true;
      flames.update(dt, 0);
    },
    focus: () => p.wp,
    up: () => ter().upAt(p.wp, new THREE.Vector3()),
    serialize: () => ({ x: p.wp.x, y: p.wp.y, z: p.wp.z, yaw: p.yaw, camYaw: p.camYaw, camPitch: p.camPitch, camDist: p.camDist, frame: p.frame.toArray(),
      hp: Math.round(vitals.v.health), view: p.view }),
    restore(d) {
      Object.assign(p, { yaw: d.yaw || 0, camYaw: d.camYaw ?? (d.yaw || 0) + Math.PI, camPitch: d.camPitch ?? 0.25, camDist: d.camDist ?? 6, vx: 0, vy: 0, vz: 0 });
      p.view = d.view === 'first' ? 'first' : 'third';
      p.camCur = p.camDist; p.board = null; p.dance = p.phone = p.hands = false;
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
