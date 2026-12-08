/* Hyperraum-Sprung (Prompt 10): Ablauf in Phasen, ohne Ladebild.
   1. Ausrichten: das Schiff dreht die Nase zum Ziel und wird langsam.
   2. Aufladen: Vibration, die Sterne dehnen sich zu Linien, das Bild wird enger, Klang steigt an.
   3. Sprung: Linien schiessen nach aussen, Blickwinkel weitet sich stark, weisser Blitz.
   4. Tunnel: blau-weiss wirbelnder Hyperraum, Lichtfäden, leichtes Wackeln, Dröhnen. Unter dem Blitz wird das
      Zielsystem erzeugt (Gelände, Pflanzen, Himmel); der Tunnel dauert, bis die nahen Gelände-Kacheln da sind.
   5. Austritt: Blitz, die Linien ziehen sich zusammen, das Schiff gleitet mit abnehmendem Tempo ins neue System.
   Insgesamt etwa 6–8 Sekunden. Ab dem zweiten Sprung lässt sich der Tunnel überspringen.
   Das Schiff fliegt in dieser Zeit ohne Eingabe (ship.frame mit auto = true), die Physik rechnet dieses Modul. */
import * as THREE from 'three';
import { hit, label, rumble } from '../core/input.js';
import { camera, setFovKick } from '../render/renderer.js';
import { hyperCharge, hyperJump, setHyperDrone, hyperExit, setFlight } from '../audio/audio.js';

const ALIGN_MAX = 1.4, CHARGE = 1.9, JUMP = 0.4, EXIT = 1.3;
const TUNNEL_MIN = 2.6, TUNNEL_FIRST = 3.2, TUNNEL_MAX = 7;
const FWD = new THREE.Vector3(0, 0, -1), ZERO = new THREE.Vector3();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), qT = new THREE.Quaternion(), m4 = new THREE.Matrix4();
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

/* deps: ship, fx (js/render/hyperfx.js), arrive(target) → { speed } (Zielsystem erzeugen, Schiff hinsetzen),
   settled() → true, wenn das Gelände am Ziel fertig ist, done(), hud { showHyper }, seen() → schon einmal gesprungen */
export function createHyper(deps) {
  const { ship, fx, hud } = deps;
  const h = { phase: null, t: 0, target: null, name: '', dir: new THREE.Vector3(), kick: 0, speed: 0, exitSpeed: 0, time: 0, rumbleT: 0, skip: false };

  /* Lage mit Nase dir (Welt-Richtung) und „oben“ möglichst nah an up */
  function lookQuat(dir, up, out) {
    const u = Math.abs(dir.dot(up)) > 0.995 ? v2.set(1, 0, 0) : up;
    m4.lookAt(ZERO, dir, u);
    return out.setFromRotationMatrix(m4);
  }

  function start(target, dir, name) {
    h.target = target; h.name = name; h.dir.copy(dir).normalize();
    h.phase = 'align'; h.t = 0; h.kick = 0; h.time = 0; h.skip = false;
    h.speed = ship.s.vel.length();
    fx.clear();
  }

  function setPhase(p) {
    h.phase = p; h.t = 0;
    if (p === 'charge') hyperCharge(CHARGE);
    if (p === 'jump') { hyperJump(); rumble(1, 1, 450); }
    if (p === 'tunnel') {
      // Unter dem vollen Blitz: Zielsystem erzeugen (das kann einen Moment dauern), Schiff in den Tunnel
      const r = deps.arrive(h.target);
      h.exitSpeed = r.speed;
      ship.s.vel.set(0, 0, 0);
      fx.enterTunnel(ship.model);
    }
    if (p === 'exit') {
      fx.leaveTunnel(ship.model);
      hyperExit(); rumble(0.7, 0.9, 350);
    }
  }

  /* Physik: das Schiff fliegt selbst, keine Schwerkraft (der Hyperantrieb hält es) */
  function fixed(dt) {
    const s = ship.s;
    if (!h.phase) return;
    const f = v1.copy(FWD).applyQuaternion(s.q);
    if (h.phase === 'align') {
      s.q.slerp(lookQuat(h.dir, ship.up(), qT), 1 - Math.exp(-3.2 * dt));
      s.vel.multiplyScalar(Math.exp(-1.8 * dt));
    } else if (h.phase === 'charge') {
      s.q.slerp(lookQuat(h.dir, ship.up(), qT), 1 - Math.exp(-4 * dt));
      s.vel.copy(f).multiplyScalar(4 + 26 * (h.t / CHARGE));
    } else if (h.phase === 'jump') {
      const j = h.t / JUMP;
      s.vel.copy(f).multiplyScalar(30 + j * j * 4000);
    } else if (h.phase === 'tunnel') {
      s.vel.set(0, 0, 0);
    } else if (h.phase === 'exit') {
      // vom Austritt mit vierfachem Tempo weich auf das Reisetempo
      const e = ease(h.t / EXIT);
      s.vel.copy(f).multiplyScalar(h.exitSpeed * (1 + 3 * (1 - e)));
    }
    s.wp.x += s.vel.x * dt; s.wp.y += s.vel.y * dt; s.wp.z += s.vel.z * dt;
    s.grounded = false; s.heat *= Math.exp(-3 * dt);
  }

  const ndc = new THREE.Vector3();
  function frame(dt) {
    if (!h.phase) return;
    const s = ship.s;
    h.t += dt; h.time += dt;
    let streak = 0, len = 0, flash = 0, glow = 0, kick = 0, shake = 0, status = '', k = 0;
    const seen = deps.seen();

    if (h.phase === 'align') {
      const ang = Math.acos(Math.min(1, v1.copy(FWD).applyQuaternion(s.q).dot(h.dir)));
      status = 'Ausrichten auf ' + h.name;
      k = 0;
      glow = 0.15 * ease(h.t / 0.6);
      if ((h.t > 0.5 && ang < 0.05) || h.t > ALIGN_MAX) setPhase('charge');
      if (hit('hyper')) { stop(true); return; }
    } else if (h.phase === 'charge') {
      const c = h.t / CHARGE;
      streak = Math.pow(c, 1.4) * 0.85; len = 0.015 + c * c * 0.22; glow = 0.15 + c * 0.55;
      kick = -6 * ease(c); shake = 0.05 + 0.25 * c;
      status = 'Hyperantrieb lädt'; k = c;
      if ((h.rumbleT -= dt) <= 0) { h.rumbleT = 0.1; rumble(0.15 + 0.6 * c, 0.3 + 0.7 * c, 140); }
      if (hit('hyper')) { stop(true); return; }
      if (c >= 1) setPhase('jump');
    } else if (h.phase === 'jump') {
      const j = h.t / JUMP;
      streak = 1; len = 0.25 + j * j * 1.4; glow = 0.7 + j * 0.6;
      kick = -6 + 56 * ease(j); flash = ease((j - 0.45) / 0.55); shake = 0.4;
      status = 'Sprung'; k = 1;
      if (j >= 1) setPhase('tunnel');
    } else if (h.phase === 'tunnel') {
      flash = Math.max(0, 1 - h.t / 0.45);
      streak = 0.45; len = 1.1; glow = 0;
      kick = 26 + 22 * Math.exp(-h.t * 2.5) + Math.sin(h.time * 1.3) * 2.5; shake = 0.12;
      const minT = h.skip ? 0.5 : seen ? TUNNEL_MIN : TUNNEL_FIRST;
      status = 'Hyperraum · Ziel ' + h.name;
      k = clamp01(h.t / Math.max(minT, 0.01));
      if (seen && !h.skip && (hit('hyper') || hit('interact'))) h.skip = true;
      if ((h.rumbleT -= dt) <= 0) { h.rumbleT = 0.15; rumble(0.12, 0.25, 180); }
      if ((h.t >= minT && deps.settled()) || h.t >= TUNNEL_MAX) setPhase('exit');
    } else if (h.phase === 'exit') {
      const e = h.t / EXIT;
      flash = Math.max(0, 0.95 - e * 2.6);
      streak = Math.pow(1 - clamp01(e), 1.5); len = 1.3 * Math.pow(1 - clamp01(e), 2.2);
      kick = 40 * Math.pow(1 - ease(e), 2); shake = 0.2 * (1 - e);
      status = 'Austritt'; k = 1;
      if (e >= 1) { finish(); return; }
    }

    // Schiff und Kamera (Verfolger), dann Blickwinkel und Wackeln dazu
    s.shake = shake;
    s.thrust = h.phase === 'align' ? 0.2 : h.phase === 'charge' ? 0.4 + (h.t / CHARGE) * 0.6 : h.phase === 'tunnel' ? 0 : 1;
    ship.frame(dt, true, true);
    h.kick += (kick - h.kick) * (1 - Math.exp(-dt * (h.phase === 'jump' ? 30 : 8)));
    setFovKick(s.fovKick + h.kick);
    if (h.phase === 'tunnel') camera.rotateZ(Math.sin(h.time * 0.9) * 0.025 + Math.sin(h.time * 2.3) * 0.008);

    // Fluchtpunkt: dort, wohin die Nase zeigt
    ndc.copy(camera.position).addScaledVector(v1.copy(FWD).applyQuaternion(s.q), 5000).project(camera);
    const inFront = ndc.z < 1;
    fx.setCenter(inFront ? THREE.MathUtils.clamp(ndc.x, -1.2, 1.2) : 0, inFront ? THREE.MathUtils.clamp(ndc.y, -1.2, 1.2) : 0, camera.aspect);
    fx.set({ streak, len, flash, glow, time: h.time });

    // Klang: Triebwerk bis zum Sprung, im Tunnel Dröhnen
    setFlight({ on: dt > 0 && h.phase !== 'tunnel', thrust: s.thrust, speed: 0, air: 0, heat: 0 }, dt);
    setHyperDrone(h.phase === 'tunnel' ? 1 : h.phase === 'exit' ? Math.max(0, 1 - h.t * 2) : 0, dt);

    const canSkip = h.phase === 'tunnel' && seen && !h.skip;
    const canStop = h.phase === 'align' || h.phase === 'charge';
    hud.showHyper({ name: h.name, status, k, phase: h.phase, key: canSkip ? `[${label('hyper')}] Überspringen` : canStop ? `[${label('hyper')}] Abbrechen` : '' });
  }

  function finish() {
    h.phase = null;
    fx.clear(); setHyperDrone(0);
    deps.done();
  }

  /* Abbrechen (nur vor dem Sprung) oder Aufräumen beim Verlassen des Zustands */
  function stop(cancel = false) {
    const was = h.phase;
    h.phase = null;
    fx.clear(); fx.leaveTunnel(ship.model);
    setHyperDrone(0); setFovKick(0);
    hud.showHyper(null);
    if (cancel && was) deps.cancelled?.();
  }

  return { start, fixed, frame, stop, active: () => !!h.phase, inTunnel: () => fx.inTunnel() };
}
