/* Abbauen (Prompt 07c): Gestein, Pflanzen und Cyberkristalle (Prompt 18) mit dem Abbau-Laser abbauen.
   - Ziel: der nächste Fels oder die nächste Pflanze in Reichweite, ungefähr in Blickrichtung der Kamera.
   - Halten der Taste „Abbauen“: die Figur dreht sich zum Ziel, hebt den Laser, ein Strahl trifft das Ziel,
     Funken und Gesteinsbrocken spritzen, der Fels wackelt und schrumpft (er wird dafür einzeln gezeichnet).
     Härteres Gestein dauert länger. Ist der Balken voll, zerfällt der Fels (Klang, Brocken) und die Rohstoffe
     landen im Inventar (js/player/inventory.js).
   - Abgebaute Felsen und Pflanzen merken sich rocks.js und vegetation.js (Nummern, gespeichert je Planet),
     Cyberkristalle die Absturzstelle (js/world/crash.js; sie wachsen nach).
   Die Ausbeute kommt aus dem Seed (Nummer des Ziels), Funken und Wackeln sind nur Optik. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { held } from '../core/input.js';
import { toLocal, origin } from '../core/origin.js';
import { rng, mixSeed } from '../core/rng.js';
import { camera } from '../render/renderer.js';
import { ROCK_KINDS } from '../world/rocks.js';
import { PLANT_YIELD, PLANT_NAME, rollYield } from '../world/resources.js';
import { addItem } from './inventory.js';
import { addXp } from './progress.js';
import { setMining, crumble, rustle, pickupSound } from '../audio/audio.js';

const CYBER_ID = 7e15;        // Nummern der Cyberkristalle beginnen hier (js/world/crash.js), Felsen liegen weit darunter
const REACH = 2.6;            // so nah muss man an der Oberfläche des Ziels stehen (m)
const CYBER = { name: 'Cyberkristall', can: true, hard: 1.8, yield: [['cyber', 2, 1]], bright: 1 }, CYBER_DUST = [0.05, 0.75, 0.7];
const MAX_ROCK = 3.4;         // grössere Felsen (Halbmesser) sind zu gross zum Abbauen

/* ---------- Abbau-Laser in der Hand ---------- */
function buildTool() {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0x2c3340, metalness: 0.6, roughness: 0.35 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xff8a3d, roughness: 0.45 });
  const glow = new THREE.MeshStandardMaterial({ color: 0x331a08, emissive: 0xff9a4a, emissiveIntensity: 2.2 });
  const add = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; g.add(m); return m; };
  add(new RoundedBoxGeometry(0.1, 0.26, 0.12, 3, 0.03), body, 0);
  add(new THREE.TorusGeometry(0.062, 0.014, 8, 20).rotateX(Math.PI / 2), accent, -0.1);
  add(new THREE.CylinderGeometry(0.035, 0.05, 0.1, 12), body, -0.17);
  add(new THREE.SphereGeometry(0.03, 12, 8), glow, -0.225);
  const tip = new THREE.Object3D(); tip.position.y = -0.24; g.add(tip);
  g.position.set(0, -0.075, 0.01);
  g.visible = false;
  return { g, tip };
}

/* Weiche, runde Punkt-Textur für Funken und Staub */
function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* Teilchen (Funken oder Brocken): Welt-Positionen in 64 Bit, gezeichnet relativ zum Ursprung */
function particles(scene, max, opts) {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.PointsMaterial({ size: opts.size, map: opts.map, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: opts.add ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  const W = new Float64Array(max * 3), Vv = new Float32Array(max * 3), life = new Float32Array(max), c0 = new Float32Array(max * 3);
  let n = 0, next = 0;
  return {
    spawn(x, y, z, vx, vy, vz, l, r, g, b) {
      const i = next; next = (next + 1) % max; if (n < max) n++;
      W[i * 3] = x; W[i * 3 + 1] = y; W[i * 3 + 2] = z; Vv[i * 3] = vx; Vv[i * 3 + 1] = vy; Vv[i * 3 + 2] = vz;
      life[i] = l; c0[i * 3] = r; c0[i * 3 + 1] = g; c0[i * 3 + 2] = b;
    },
    update(dt, origin, gx, gy, gz, drag) {
      for (let i = 0; i < n; i++) {
        const k = i * 3;
        if (life[i] <= 0) { pos[k] = pos[k + 1] = pos[k + 2] = 0; col[k] = col[k + 1] = col[k + 2] = 0; continue; }
        life[i] -= dt;
        Vv[k] += gx * dt; Vv[k + 1] += gy * dt; Vv[k + 2] += gz * dt;
        const d = Math.max(0, 1 - drag * dt);
        Vv[k] *= d; Vv[k + 1] *= d; Vv[k + 2] *= d;
        W[k] += Vv[k] * dt; W[k + 1] += Vv[k + 1] * dt; W[k + 2] += Vv[k + 2] * dt;
        pos[k] = W[k] - origin.x; pos[k + 1] = W[k + 1] - origin.y; pos[k + 2] = W[k + 2] - origin.z;
        const f = Math.min(1, life[i] * 3);
        col[k] = c0[k] * f; col[k + 1] = c0[k + 1] * f; col[k + 2] = c0[k + 2] * f;
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
      geo.setDrawRange(0, n);
    },
  };
}

/* Mittlere Farbe einer Fels-Variante (für die Brocken), einmal je Variante berechnet */
const dustCache = new WeakMap();
function dustColor(v) {
  let c = dustCache.get(v);
  if (c) return c;
  const a = v.parts[0].geo.attributes.color, s = [0, 0, 0];
  for (let i = 0; i < a.count; i += 7) { s[0] += a.getX(i); s[1] += a.getY(i); s[2] += a.getZ(i); }
  const n = Math.ceil(a.count / 7);
  c = s.map((x) => Math.min(1, x / n));
  dustCache.set(v, c);
  return c;
}

export function createMining(scene, { terrainRef, rocks, veg, crash, foot, now }) {
  const tool = buildTool();
  foot.attachHand(tool.g);
  const dot = dotTexture();
  const sparks = particles(scene, 260, { size: 0.07, map: dot, add: true });
  const chips = particles(scene, 320, { size: 0.11, map: dot, add: false });
  // Strahl: äusserer Schein und heller Kern, dazu ein Leuchtpunkt am Ziel
  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, 0.5, 0);
  const beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.45, 0.12).multiplyScalar(3), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.85, 0.6).multiplyScalar(5), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const beam = new THREE.Mesh(beamGeo, beamMat), core = new THREE.Mesh(beamGeo, coreMat);
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: new THREE.Color(1, 0.6, 0.3).multiplyScalar(4), blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  for (const o of [beam, core, flare]) { o.visible = false; o.frustumCulled = false; o.renderOrder = 5; scene.add(o); }

  const ter = () => terrainRef.current;
  const progress = new Map();          // angefangene Ziele (Nummer → 0..1), nur bis zum Neuladen
  let target = null, scanT = 0, mining = false, proxy = null, proxyId = -1, hint = '', bar = 0;
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), up = new THREE.Vector3(), fw = new THREE.Vector3(), tipL = new THREE.Vector3(), hitL = new THREE.Vector3();
  const C = { x: 0, y: 0, z: 0 }, hitW = { x: 0, y: 0, z: 0 };

  /* Infos zu einem Ziel: Name, abbaubar, Härte, Ausbeute, Mittelpunkt */
  function describe(it) {
    if (it.type === 'cyber') return { ...CYBER, hard: 1.1 + it.s * 0.7, size: Math.min(1.8, Math.max(0.8, it.s)) };
    if (it.type === 'rock') {
      const K = ROCK_KINDS[it.key.replace('+', '')];
      const can = !!K.mine && it.rad <= MAX_ROCK;
      return { name: it.name, can, why: K.mine ? 'Zu gross zum Abbauen' : 'Lässt sich nicht abbauen', hard: K.hard * (0.6 + it.rad * 0.35), yield: K.yield, size: Math.min(2.5, Math.max(0.5, it.rad * 0.8)), bright: K.ore ? 0.9 : K.hard / 3 };
    }
    const big = it.h > 3;
    return { name: PLANT_NAME[it.key] || 'Pflanze', can: true, hard: big ? 1.4 + it.h * 0.08 : 0.7, yield: PLANT_YIELD[it.key] || [['fasern', 1, 1]], size: big ? Math.min(2, it.s) : 1, bright: 0.15 };
  }
  /* Mittelpunkt des Ziels (Welt) – dorthin zielt der Strahl */
  function centerOf(it, out) {
    if (it.type === 'rock') return rocks().centerOf(it, out);
    if (it.type === 'cyber') return crash().centerOf(it, out);
    const t = it.t, k = Math.min(1.1, it.h * 0.4);
    out.x = t[0] + t[3] * k; out.y = t[1] + t[4] * k; out.z = t[2] + t[5] * k;
    return out;
  }

  /* Bestes Ziel in Reichweite und in Blickrichtung */
  function scan() {
    const p = foot.p.wp, list = [];
    for (const r of rocks().findNear(p, 6)) { r.type = 'rock'; list.push(r); }
    for (const t of veg().findNear(p, 6)) { t.type = 'plant'; list.push(t); }
    if (crash()) list.push(...crash().findNear(p, 6));
    ter().upAt(p, up);
    fw.set(0, 0, -1).applyQuaternion(camera.quaternion);
    fw.addScaledVector(up, -fw.dot(up)).normalize();
    let best = null, bs = 1e9;
    for (const it of list) {
      centerOf(it, C);
      v1.set(C.x - p.x, C.y - p.y, C.z - p.z);
      v1.addScaledVector(up, -v1.dot(up));
      const horiz = v1.length(), surf = horiz - it.rad * 0.85;
      if (surf > REACH) continue;
      const dot = horiz > 0.05 ? v1.divideScalar(horiz).dot(fw) : 1;
      if (dot < 0.25 && surf > 0.6) continue;
      const score = surf - dot * 1.2;
      if (score < bs) { bs = score; best = it; }
    }
    return best;
  }

  function dropProxy() {
    if (proxy) { scene.remove(proxy); proxy = null; }
    if (proxyId >= 0) { (proxyId >= CYBER_ID ? crash() : rocks())?.hide(-1); proxyId = -1; }
  }
  /* Laser heben, ohne etwas abzubauen (Prompt 20b): Die Figur zielt in Blickrichtung. Leute davor bekommen Angst. */
  let drawn = false;
  const ahead = { x: 0, y: 0, z: 0 };
  function draw(p) {
    fw.set(0, 0, -1).applyQuaternion(camera.quaternion);
    fw.addScaledVector(up, -fw.dot(up)).normalize();
    for (const a of ['x', 'y', 'z']) ahead[a] = p[a] + up[a] * 1.35 + fw[a] * 9;
    foot.p.aim = ahead; drawn = true;
    tool.g.visible = true;
  }
  function stop() {
    mining = drawn = false; bar = 0;
    dropProxy();
    tool.g.visible = beam.visible = core.visible = flare.visible = false;
    foot.p.aim = null;
    setMining(0);
  }

  function finish(it, info) {
    const r = rng(mixSeed(it.id % 4294967296, Math.floor(it.id / 4294967296), 77));
    const got = rollYield(info.yield, info.size, r);
    centerOf(it, C);
    if (it.type !== 'plant') {
      const cy = it.type === 'cyber', col = cy ? CYBER_DUST : dustColor(it.v);
      for (let i = 0; i < 90; i++) {
        const a = Math.random() * 6.283, s = 1.5 + Math.random() * 4, u = 1.5 + Math.random() * 4;
        v1.set(Math.cos(a), 0, Math.sin(a)); v1.addScaledVector(up, -v1.dot(up)).normalize();
        const k = 2.2 + Math.random() * 1.4;
        chips.spawn(C.x + (Math.random() - 0.5) * it.rad, C.y + (Math.random() - 0.5) * it.h * 0.5, C.z + (Math.random() - 0.5) * it.rad,
          v1.x * s + up.x * u, v1.y * s + up.y * u, v1.z * s + up.z * u, 0.8 + Math.random() * 0.8, col[0] * k, col[1] * k, col[2] * k);
      }
      crumble(it.rad);
      if (cy) crash().remove(it.id, now()); else rocks().remove(it.id);
      proxyId = -1;
    } else {
      for (let i = 0; i < 60; i++) {
        const a = Math.random() * 6.283, s = 0.5 + Math.random() * 2;
        chips.spawn(C.x + (Math.random() - 0.5) * 1.2, C.y + Math.random() * it.h * 0.6, C.z + (Math.random() - 0.5) * 1.2,
          Math.cos(a) * s + up.x, up.y * 1.5, Math.sin(a) * s + up.z, 1 + Math.random(), 0.14, 0.3, 0.06);
      }
      rustle();
      veg().remove(it.id);
    }
    for (const [id, n] of got) addItem(id, n);
    addXp(got.reduce((sum, [, n]) => sum + n, 0));      // 1 EP je abgebautes Stück (Prompt 15)
    if (got.length) pickupSound();
    progress.delete(it.id);
  }

  return {
    /* gezogener Laser: Richtung (Welt) oder null */
    aiming: () => (drawn || mining ? fw : null),
    /* Pro Bild zu Fuss (nicht in der Pause). Gibt den Hinweis-Text zurück. */
    frame(dt, mineKey) {
      if (!rocks() || !veg()) return '';
      const p = foot.p.wp;
      ter().upAt(p, up);
      scanT -= dt;
      const want = held('mine');
      // Ziel: beim Abbauen festhalten, solange es in Reichweite bleibt; sonst alle 0,15 s neu suchen
      if (!mining || !target) {
        if (scanT <= 0) { target = scan(); scanT = 0.15; }
      } else {
        centerOf(target, C);
        v1.set(C.x - p.x, C.y - p.y, C.z - p.z); v1.addScaledVector(up, -v1.dot(up));
        if (v1.length() - target.rad * 0.85 > REACH + 0.6) { stop(); target = null; }
      }
      const info = target ? describe(target) : null;
      if (!info) {
        if (mining) stop();
        if (want) draw(p); else if (drawn) stop();
        hint = ''; return '';
      }
      if (drawn) stop();
      if (!info.can) { if (mining) stop(); hint = info.name + ' · ' + info.why; return hint; }
      if (!want) {
        if (mining) stop();
        hint = `[${mineKey}] Abbauen · ${info.name}`;
        return hint;
      }
      // --- Abbauen ---
      if (!mining) {
        mining = true;
        if (target.type !== 'plant') {
          const from = target.type === 'cyber' ? crash() : rocks();
          proxyId = target.id;
          from.hide(target.id);
          proxy = from.makeProxy(target);
          scene.add(proxy);
        }
      }
      let pr = (progress.get(target.id) || 0) + dt / info.hard;
      progress.set(target.id, pr);
      bar = Math.min(1, pr);
      centerOf(target, C);
      foot.p.aim = { x: C.x, y: C.y, z: C.z };
      tool.g.visible = true;
      // Fels wackelt und schrumpft
      if (proxy) {
        const t = target.t || [target.x, target.y, target.z], sh = (0.01 + 0.035 * pr) * Math.min(1.5, target.rad);
        toLocal({ x: t[0], y: t[1], z: t[2] }, proxy.position);
        proxy.position.x += (Math.random() - 0.5) * sh; proxy.position.y += (Math.random() - 0.5) * sh; proxy.position.z += (Math.random() - 0.5) * sh;
        proxy.scale.setScalar(target.s * (1 - 0.18 * pr));
      }
      // Strahl vom Laser zur Oberfläche des Ziels
      tool.tip.getWorldPosition(tipL);
      toLocal(C, v2);
      const dir = v1.copy(v2).sub(tipL), dl = dir.length();
      dir.divideScalar(dl || 1);
      const reachIn = target.type !== 'plant' ? Math.max(0.1, Math.min(dl - 0.3, target.rad * 0.75)) : Math.min(dl * 0.5, 0.35);
      hitL.copy(v2).addScaledVector(dir, -reachIn);
      const len = tipL.distanceTo(hitL);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const flick = 0.75 + Math.random() * 0.5;
      beam.position.copy(tipL); beam.quaternion.copy(q); beam.scale.set(0.045 * flick, len, 0.045 * flick);
      core.position.copy(tipL); core.quaternion.copy(q); core.scale.set(0.014, len, 0.014);
      flare.position.copy(hitL); flare.scale.setScalar(0.45 + Math.random() * 0.35);
      beam.visible = core.visible = flare.visible = true;
      // Funken und Brocken an der Trefferstelle
      hitW.x = hitL.x + origin.x; hitW.y = hitL.y + origin.y; hitW.z = hitL.z + origin.z;
      const col = target.type === 'rock' ? dustColor(target.v) : target.type === 'cyber' ? CYBER_DUST : [0.1, 0.22, 0.05];
      for (let i = 0; i < 3; i++) {
        const s = 2 + Math.random() * 3.5;
        sparks.spawn(hitW.x, hitW.y, hitW.z, (-dir.x + (Math.random() - 0.5) * 1.6) * s + up.x * 1.5, (-dir.y + (Math.random() - 0.5) * 1.6) * s + up.y * 1.5, (-dir.z + (Math.random() - 0.5) * 1.6) * s + up.z * 1.5,
          0.25 + Math.random() * 0.35, 6, 2.6 + Math.random() * 1.5, 0.6);
      }
      if (Math.random() < 0.55) {
        const s = 1 + Math.random() * 2, k = target.type !== 'plant' ? 2.5 : 1;
        chips.spawn(hitW.x, hitW.y, hitW.z, (-dir.x + (Math.random() - 0.5)) * s + up.x * 2, (-dir.y + (Math.random() - 0.5)) * s + up.y * 2, (-dir.z + (Math.random() - 0.5)) * s + up.z * 2,
          0.6 + Math.random() * 0.6, col[0] * k, col[1] * k, col[2] * k);
      }
      setMining(1, info.bright, dt);
      if (pr >= 1) {
        const done = target;
        stop();
        finish(done, info);
        target = null; scanT = 0.25;
      }
      hint = '';
      return '';
    },
    /* Teilchen bewegen (immer, auch wenn gerade nicht abgebaut wird) */
    tick(dt, origin) {
      const g = -9.8;
      sparks.update(dt, origin, up.x * g, up.y * g, up.z * g, 1.5);
      chips.update(dt, origin, up.x * g, up.y * g, up.z * g, 0.8);
    },
    /* Name und Fortschritt fürs HUD (null = nichts anzeigen) */
    status: () => (mining && target ? { name: describe(target).name, p: bar } : null),
    stop,
  };
}
