/* Leute in der Welt (Prompt 19a): stellt Gruppen von NPCs auf (Stationen, Aussenposten, Schau-Gruppe zum Testen),
   baut sie nach und nach, wenn man in die Nähe kommt, und bewegt sie: Atmen, Blinzeln, Haltung zum Gerät in der Hand,
   Tanz, Blick zum Spieler. Wer wo steht, sagt places.js; wer wie aussieht, würfelt cast.js.
   Gehen, Tagesablauf und Gespräche folgen mit den Prompts 19b–20b. */
import * as THREE from 'three';
import { anchor, release } from '../core/origin.js';
import { mixSeed } from '../core/rng.js';
import { npcSteps } from '../models/npc/npc.js';
import { createAnimator, CLIP_NAMES } from '../player/anim.js';
import { castNpc, JOB_IDS } from './cast.js';

const BUILD_AT = 130, SHOW_AT = 170, DROP_AT = 420;     // Abstand zur Kamera (m): bauen, zeigen, wieder freigeben
const FULL = 22, SHADOW = 45;                           // jedes Bild bewegen, Schatten werfen
const BUDGET = 3;                                       // so viele Millisekunden je Bild darf das Bauen dauern
const FINE = 0.78;                                       // Feinheit der Netze (1 = Studio; so sieht man keinen Unterschied, spart aber ein Viertel)
const BODY = 0.6;                                       // Abstand, den die Spielfigur zu einem NPC hält (m)
const NOTICE = 7;                                       // ab hier schauen sie den Spieler an (m)

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), up = new THREE.Vector3(), qi = new THREE.Quaternion(), fwd = new THREE.Vector3(), box = new THREE.Vector3();

export function createCrowd(scene, renderer, camera) {
  const groups = new Map();                             // Name → Liste der Figuren
  let work = null, frame = 0, ready = false, waiting = false;

  /* Gruppe aufstellen. spots: [{ x, y, z (Welt, Füsse), yaw, job, species?, fem?, seed, clip? }], q: Lage des Bodens (sonst „oben“ = +Y) */
  function add(name, spots, q = null) {
    remove(name);
    groups.set(name, spots.map((s) => ({ s, q: q ? q.clone() : new THREE.Quaternion(), fig: null, anim: null, look: { yaw: 0, pitch: 0 }, late: 0, d: Infinity, targets: null, over: {} })));
  }
  function drop(n) {
    if (work?.n === n) work = null;
    if (!n.fig) return;
    scene.remove(n.fig.g); release(n.fig.g); n.fig.dispose(); n.fig = n.anim = null;
  }
  function remove(name) { for (const n of groups.get(name) || []) drop(n); groups.delete(name); }

  function finish(n, fig) {
    n.fig = fig; n.anim = createAnimator(fig);
    n.anim.ctx.t = (n.s.seed % 1000) * 0.37;            // jeder in einem eigenen Takt
    n.targets = Object.fromEntries(CLIP_NAMES.map((c) => [c, 0])); n.targets[n.s.clip || 'idle'] = 1;
    n.over = fig.pose && n.s.clip !== 'dance' ? { [fig.pose]: 1 } : {};
    fig.g.quaternion.copy(n.q).multiply(qi.setFromAxisAngle(Y, n.s.yaw));
    for (let i = 0; i < 3; i++) n.anim.update(0.4, n.targets, n.over, 0);     // gleich in der Haltung stehen
    scene.add(fig.g); anchor(fig.g, n.s.x, n.s.y, n.s.z);
    // Das Material wird beim ersten Mal im Hintergrund übersetzt, damit das Bild nicht stockt
    if (!ready && !waiting) { waiting = true; const done = () => { ready = true; }; renderer.compileAsync(fig.g, camera, scene).then(done, done); }
  }
  /* Bauen: immer die nächste Figur zuerst, höchstens BUDGET ms je Bild */
  function build() {
    if (!work) {
      let best = null;
      for (const l of groups.values()) for (const n of l) if (!n.fig && n.d < BUILD_AT && (!best || n.d < best.d)) best = n;
      if (!best) return;
      work = { n: best, steps: npcSteps({ ...castNpc(best.s.seed, best.s), fine: FINE }) };
    }
    const t0 = performance.now();
    while (performance.now() - t0 < BUDGET) {
      const r = work.steps.next();
      if (r.done) { const n = work.n; work = null; finish(n, r.value); return; }
    }
  }

  /* Blick zum Spieler: Kopf (und den Rest mit den Augen), nur nach vorn und nicht weiter, als ein Hals reicht */
  function watch(n, player, dt) {
    let yaw = 0, pitch = 0, on = 0;
    if (player && n.d < NOTICE * 3 && n.s.clip !== 'dance') {
      v.set(player.x - n.s.x, player.y - n.s.y, player.z - n.s.z).applyQuaternion(qi.copy(n.q).invert());
      const flat = Math.hypot(v.x, v.z), rel = wrap(Math.atan2(v.x, v.z) - n.s.yaw);
      if (flat < NOTICE && Math.abs(rel) < 1.9 && Math.abs(v.y) < 4) { on = 1; yaw = clamp(rel, -1.15, 1.15); pitch = clamp(Math.atan2(n.fig.eyeY - v.y, Math.max(0.6, flat)), -0.5, 0.5); }
    }
    const k = 1 - Math.exp(-dt * 4);
    n.look.yaw += (yaw - n.look.yaw) * k; n.look.pitch += (pitch - n.look.pitch) * k;
    n.anim.ctx.calm += (on - n.anim.ctx.calm) * k;
  }

  /* eye: Kamera (Welt), player: Augen der Spielfigur (Welt) oder null */
  function update(dt, eye, player = null) {
    frame++;
    fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    for (const l of groups.values()) l.forEach((n, i) => {
      const dx = n.s.x - eye.x, dy = n.s.y - eye.y, dz = n.s.z - eye.z;
      n.d = Math.hypot(dx, dy, dz);
      if (!n.fig) return;
      if (n.d > DROP_AT) { drop(n); return; }
      const g = n.fig.g; g.visible = ready && n.d < SHOW_AT;
      if (!g.visible) return;
      n.fig.mesh.castShadow = n.d < SHADOW;
      n.late += dt;
      // weiter weg oder hinter der Kamera seltener bewegen
      const behind = box.set(dx, dy, dz).dot(fwd) < -2, every = behind ? 12 : n.d < FULL ? 1 : n.d < 60 ? 3 : 8;
      if ((frame + i) % every) return;
      const t = Math.min(0.5, n.late); n.late = 0;
      watch(n, player, t);
      n.anim.update(t, n.targets, n.over, 0, n.look);
    });
    build();
  }

  /* Spielfigur nicht durch die Leute laufen lassen: p (Welt, Füsse) wird zur Seite geschoben */
  function push(p) {
    for (const l of groups.values()) for (const n of l) {
      if (!n.fig || n.d > 40) continue;
      up.copy(Y).applyQuaternion(n.q); v.set(p.x - n.s.x, p.y - n.s.y, p.z - n.s.z);
      const h = v.dot(up); if (h < -1 || h > n.fig.height) continue;
      v.addScaledVector(up, -h); const d = v.length();
      if (d >= BODY) continue;
      if (d < 1e-3) v.set(Math.sin(n.s.yaw), 0, Math.cos(n.s.yaw)).applyQuaternion(n.q); else v.divideScalar(d);
      const k = BODY - d; p.x += v.x * k; p.y += v.y * k; p.z += v.z * k;
    }
  }

  /* Test (F9): Schau-Gruppe aus 20 Leuten vor dem Spieler, jeder Beruf zweimal. place(seitlich, vorwärts) → Welt-Punkt am Boden */
  let round = 0;
  function show(place, q, yaw, seed) {
    if (groups.has('schau')) { remove('schau'); return false; }
    round++;
    const spots = [], rows = [6, 7, 7];
    let i = 0;
    rows.forEach((n, r) => { for (let k = 0; k < n; k++, i++) {
      const side = (k - (n - 1) / 2) * 1.15, w = place(side, 5 + r * 1.5 - Math.abs(side) * 0.12);
      spots.push({ ...w, yaw: yaw + Math.PI + side * 0.07, job: JOB_IDS[i % JOB_IDS.length], seed: mixSeed(seed, round, i), ...(i % 10 === 7 ? { clip: 'dance' } : {}) });
    } });
    add('schau', spots, q);
    return true;
  }

  return {
    add, remove, update, push, show, groups,
    clear() { for (const k of [...groups.keys()]) remove(k); },
    count() { let built = 0, all = 0; for (const l of groups.values()) for (const n of l) { all++; if (n.fig) built++; } return { built, all }; },
    /* Noch offene Arbeit in der Nähe? (Tests, Vorschaubilder) */
    busy: () => !!work || (!ready && waiting) || [...groups.values()].some((l) => l.some((n) => !n.fig && n.d < BUILD_AT)),
  };
}
