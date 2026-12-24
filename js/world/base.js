/* Gebäude einer Basis in der Welt (Prompt 16): setzt die Modelle aus js/models/base.js aufs Gelände, passt sie an
   (Fundament bis unter den tiefsten Bodenpunkt, Boden knapp über dem höchsten), spielt die Bau-Animation, dreht
   bewegte Teile, liefert feste Körper für die Figur und Freiflächen fürs Gras. Dazu die Bau-Vorschau
   (durchsichtig grün oder rot, mit Umriss der Grundfläche).

   Wie Hütte und Aussenposten arbeitet die Basis in der Nähe des Ankunftsorts eines Planeten, wo „oben“ +Y ist:
   Lage (x, z) in Welt-Metern, Höhe aus terrain.heightAt(x, z), Drehung r wie Object3D.rotation.y.
   Ein Gebäude-Eintrag (rec) ist { u: Nummer, t: Art, tier: Stufe, x, z, r }.
   Maschinen und Lager (Prompt 17a) bekommen mit setStatus() ihren Zustand: läuft, Statuslampe, Füllstand.
   Fabriken und Terminal (17b) dazu mit setWork(): Ware in Arbeit, Fortschritt, Flug-Takt der Fracht-Drohne.
   Pflanzen und Ernte-Gleiter (17c) zeichnet farm.js, erreichbar als .farm der Szene. Feststehende Teile fasst
   batch.js zusammen; bewegte Teile laufen nur, wenn sie im Bild und nicht zu weit weg sind. */
import * as THREE from 'three';
import { anchor, release, toLocal } from '../core/origin.js';
import { bake } from '../render/shapes.js';
import { buildBuilding, baseMats } from '../models/base.js';
import { BUILDINGS } from '../player/buildings.js';
import { createFarmScene } from './farm.js';
import { createBatcher } from './batch.js';

/* Lage lokal → Welt für ein Gebäude */
export function frameOf(x, z, r) {
  const c = Math.cos(r), s = Math.sin(r);
  return { c, s, toW: (lx, lz) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c }) };
}

/* Gelände unter der Grundfläche: höchster und tiefster Punkt, daraus Boden und Fundament */
export function siteOf(terrain, t, x, z, r) {
  const B = BUILDINGS[t], [w, d] = B.size, F = frameOf(x, z, r), n = Math.max(w, d) > 6 ? 6 : 4;
  let hi = -1e9, lo = 1e9;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const p = F.toW((i / n - 0.5) * w, (j / n - 0.5) * d), h = terrain.heightAt(p.x, p.z);
    hi = Math.max(hi, h); lo = Math.min(lo, h);
  }
  const floor = B.flat ? hi + 0.03 : hi + 0.12;
  return { floor, P: floor - lo + 0.35, span: hi - lo, F };
}

/* gedrehtes Rechteck in der Welt (für Überlappung und Gras): Mitte, cos/sin, halbe Breite/Tiefe */
export const obb = (x, z, r, hw, hd, y = 0) => ({ x, y, z, c: Math.cos(r), s: Math.sin(r), hw, hd });
/* Überlappen sich zwei gedrehte Rechtecke? (Trennachsen-Test) */
export function overlap(a, b) {
  const axes = [[a.c, -a.s], [a.s, a.c], [b.c, -b.s], [b.s, b.c]];
  const dx = b.x - a.x, dz = b.z - a.z;
  for (const [ax, az] of axes) {
    const ra = a.hw * Math.abs(a.c * ax - a.s * az) + a.hd * Math.abs(a.s * ax + a.c * az);
    const rb = b.hw * Math.abs(b.c * ax - b.s * az) + b.hd * Math.abs(b.s * ax + b.c * az);
    if (Math.abs(dx * ax + dz * az) > ra + rb) return false;
  }
  return true;
}

const ease = (k) => 1 - Math.pow(1 - k, 3);
const MOVE_FAR = 110;                 // weiter weg stehen kleine bewegte Teile still und werden nicht gezeichnet

/* camera (freiwillig): bewegte Teile ausserhalb des Bildes ruhen */
export function createBaseScene(scene, terrain, camera = null) {
  const items = new Map();          // u → { rec, mesh, mov, site, anim, solids }
  const batch = createBatcher(scene, items);
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere();
  /* Ist das Gebäude (mit etwas Rand für Arme, Drohnen und Gleiter) im Bild? */
  function inView(it) {
    if (!camera) return true;
    const [w, d] = BUILDINGS[it.rec.t].size;
    ball.center.copy(it.mesh.position); ball.center.y += 2.5; ball.radius = Math.max(w, d) * 0.75 + 5;
    return frustum.intersectsSphere(ball);
  }
  const solids = [];
  let holesCache = null, time = 0;

  const disposeObj = (o) => { if (!o) return; scene.remove(o); release(o); o.traverse((m) => { if (m.geometry && !m.userData.shared) m.geometry.dispose(); if (m.isInstancedMesh) m.dispose(); }); };

  function rebuildSolids() {
    solids.length = 0;
    for (const it of items.values()) solids.push(...it.solids);
    holesCache = null;
  }

  /* Modell für rec bauen und aufstellen */
  function make(rec) {
    const site = siteOf(terrain, rec.t, rec.x, rec.z, rec.r), B = BUILDINGS[rec.t], [w, d] = B.size;
    const m = buildBuilding(rec.t, rec.tier, site.P, { res: rec.res, mod: rec.mod });
    const wrap = new THREE.Group(); wrap.add(m.group);
    const mesh = bake(wrap);
    mesh.rotation.y = rec.r;
    scene.add(mesh); anchor(mesh, rec.x, site.floor, rec.z);
    let mov = null;
    if (m.moving.length) {
      mov = new THREE.Group(); mov.rotation.y = rec.r;
      for (const mv of m.moving) if (!mv.seen) mov.add(mv.obj);
      mov.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      scene.add(mov); anchor(mov, rec.x, site.floor, rec.z);
    }
    // feste Körper: Fundamentplatte (begehbar) und die Kästen des Modells
    const out = [], a0 = rec.r;
    const box = (lx, lz, hw, hd, bottom, top, rot = 0) => {
      const p = site.F.toW(lx, lz), a = a0 + rot;
      out.push({ x: p.x, z: p.z, c: Math.cos(a), s: Math.sin(a), hw, hd, bottom: site.floor + bottom, top: site.floor + top });
    };
    if (!B.deco || B.flat) box(0, 0, w / 2, d / 2, -site.P, 0);
    for (const s of m.solids) box(s.x, s.z, s.hw, s.hd, s.bottom, s.top, s.rot || 0);
    for (const mv of m.moving) mv.y0 = mv.obj.position.y;
    return { rec, mesh, mov, moving: m.moving, spots: m.spots, plots: m.plots, site, solids: out, anim: null, run: 1, runK: 1, lamp: 'ok', fill: 0, applied: '',
      res: null, prog: 0, phase: 0.5, loaded: true, work: { prog: 0, dProg: 0, phase: 0.5, dPhase: 0, t: 0 } };
  }
  /* Zustand auf die bewegten Teile übertragen (nur wenn er sich ändert) */
  const LAMPS = () => { const M = baseMats(); return { ok: M.okGlow, full: M.amber, err: M.redGlow, off: M.dark }; };
  function applyStatus(it) {
    const key = it.lamp + ':' + Math.round(it.fill * 40);
    if (key === it.applied) return;
    it.applied = key;
    const L = LAMPS(), M = baseMats();
    for (const mv of it.moving) {
      if (mv.lamp) mv.obj.material = L[it.lamp] || L.ok;
      if (mv.fill) { mv.obj.visible = it.fill > 0.01; mv.obj.scale.y = Math.max(0.04, Math.min(1, it.fill)); }
      if (mv.stock) { const n = Math.ceil(it.fill * mv.stock.length - 0.001); mv.stock.forEach((m, i) => { m.visible = i < n; }); }
      if (mv.gauge) {
        const n = Math.round(it.fill * mv.gauge.length), col = it.fill > 0.95 ? M.redGlow : it.fill > 0.75 ? M.amber : M.okGlow;
        mv.gauge.forEach((m, i) => { m.material = i < n ? col : M.dark; });
      }
    }
  }

  const api = {
    solids,
    /* rec aufstellen; anim = mit Bau-Animation */
    add(rec, anim = false) {
      const it = make(rec);
      applyStatus(it);
      if (anim) { it.anim = { k: 0, dur: BUILDINGS[rec.t].deco ? 0.7 : 1.6 }; it.mesh.scale.set(0.96, 0.02, 0.96); if (it.mov) it.mov.visible = false; }
      items.set(rec.u, it); batch.change(rec.u);
      rebuildSolids();
      return it;
    },
    /* neue Stufe: neu bauen, kurz einfedern */
    update(rec) {
      const old = items.get(rec.u);
      if (old) { disposeObj(old.mesh); disposeObj(old.mov); }
      const it = make(rec);
      if (old) { it.run = old.run; it.runK = old.runK; it.lamp = old.lamp; it.fill = old.fill; it.res = old.res; it.loaded = old.loaded; it.work = old.work; }
      applyStatus(it);
      it.anim = { k: 0, dur: 0.6, bounce: true };
      items.set(rec.u, it); batch.change(rec.u);
      rebuildSolids();
      return it;
    },
    remove(u) {
      const it = items.get(u);
      if (!it) return;
      disposeObj(it.mesh); disposeObj(it.mov);
      api.farm.remove(u);
      items.delete(u); batch.change(u);
      rebuildSolids();
    },
    get: (u) => items.get(u) || null,
    /* Zustand einer Maschine bzw. eines Lagers: run = läuft (0/1), lamp = 'ok' | 'full' | 'err' | 'off', fill = 0..1 */
    setStatus(u, run, lamp, fill) {
      const it = items.get(u);
      if (!it) return;
      it.run = run ? 1 : 0; it.lamp = lamp; it.fill = fill;
      applyStatus(it);
    },
    /* Arbeit einer Fabrik (res, prog 0..1, dProg je s) oder Flug-Takt des Terminals (phase 0..1, dPhase je s, loaded);
       zwischen zwei Meldungen läuft beides sanft weiter */
    setWork(u, w) {
      const it = items.get(u);
      if (!it) return;
      if ('res' in w) it.res = w.res || it.res;
      if ('loaded' in w) it.loaded = w.loaded;
      Object.assign(it.work, w, { t: 0 });
    },
    /* Welt-Punkt einer Stelle am Gebäude (spots aus dem Modell), z. B. 'dust' */
    spotOf(u, name) {
      const it = items.get(u), sp = it?.spots?.[name];
      if (!sp) return null;
      const p = it.site.F.toW(sp[0], sp[2]);
      return { x: p.x, y: it.site.floor + sp[1], z: p.z };
    },
    runK: (u) => items.get(u)?.runK ?? 0,
    list: () => [...items.values()],
    /* Mitte eines Gebäudes in der Welt (für Staub, Markierungen) */
    centerOf(u, lift = 0) { const it = items.get(u); return it ? { x: it.rec.x, y: it.site.floor + lift, z: it.rec.z } : null; },
    /* Animationen: Bau (wächst aus dem Boden), Ausbau (federt), bewegte Teile (nur in der Nähe von focus) */
    tick(dt, focus, night = 0) {
      time += dt;
      api.farm.tick(dt, focus, night);
      batch.tick(dt);
      if (camera) frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const it of items.values()) {
        const far = Math.hypot(it.rec.x - focus.x, it.rec.z - focus.z) > MOVE_FAR;
        const seen = !far && inView(it);
        if (it.mov) it.mov.visible = seen && !(it.anim && !it.anim.bounce);
        if (it.anim) {
          const a = it.anim; a.k = Math.min(1, a.k + dt / a.dur);
          if (a.bounce) { const s = 1 + Math.sin(a.k * Math.PI) * 0.04 * (1 - a.k); it.mesh.scale.set(s, 2 - s, s); }
          else { const k = ease(a.k), o = Math.sin(a.k * Math.PI) * 0.03; it.mesh.scale.set(0.96 + 0.04 * k + o, Math.max(0.02, k), 0.96 + 0.04 * k + o); }
          if (a.k >= 1) { it.mesh.scale.set(1, 1, 1); it.anim = null; }
        }
        if (far) { it.runK = it.run; continue; }
        const wk = it.work; wk.t += dt;
        it.prog = Math.min(1, wk.prog + wk.dProg * wk.t);
        it.phase = (wk.phase + wk.dPhase * wk.t) % 1;
        // Maschinen laufen sanft an und aus (etwa 1,5 s)
        it.runK += Math.max(-dt / 1.5, Math.min(dt / 1.5, it.run - it.runK));
        if (!seen) continue;
        for (const mv of it.moving) {
          if (mv.tick) { mv.tick(time, it.runK, dt, it); continue; }
          // Rundumleuchte: gelb im Betrieb, rot bei Stromausfall
          if (mv.beacon) {
            const err = it.lamp === 'err';
            mv.obj.visible = it.runK > 0.5 || err;
            if (mv.obj.visible) {
              mv.obj.rotation.y += dt * mv.spin;
              const mat = err ? baseMats().redGlow : baseMats().amber;
              mv.obj.traverse((o) => { if (o.isMesh && o.material !== mat) o.material = mat; });
            }
            continue;
          }
          if (mv.spin) mv.obj.rotation[mv.axis || 'y'] += dt * mv.spin * (mv.run ? it.runK : 1);
          if (mv.blink) mv.obj.visible = (time % mv.blink) < 0.25;
          if (mv.runLit) mv.obj.visible = it.runK > 0.5;
          if (mv.bob) mv.obj.position.y = mv.y0 + Math.sin(time * 1.7 + (mv.phase || 0)) * mv.bob * (0.3 + 0.7 * it.runK) - (1 - it.runK) * 1.2;
          if (mv.lamp && it.lamp === 'err') mv.obj.visible = (time % 0.8) < 0.5;
          else if (mv.lamp) mv.obj.visible = true;
        }
      }
    },
    /* Freiflächen fürs Gras (gedrehte Rechtecke, etwas grösser als die Grundfläche) */
    holes() {
      if (holesCache) return holesCache;
      holesCache = [];
      for (const it of items.values()) {
        const [w, d] = BUILDINGS[it.rec.t].size, B = BUILDINGS[it.rec.t];
        if (B.deco && !B.flat && Math.max(w, d) < 1.5) continue;           // kleine Deko steht im Gras
        holesCache.push(obb(it.rec.x, it.rec.z, it.rec.r, w / 2 + 0.2, d / 2 + 0.2, it.site.floor));
      }
      return holesCache;
    },
    /* Gebäude im Blick: Strahl von o in Richtung d (Welt), höchstens maxD Meter. Gibt den Eintrag zurück. */
    pick(o, d, maxD = 30) {
      let best = null, bestT = maxD;
      for (const it of items.values()) {
        const [w, h] = BUILDINGS[it.rec.t].size, c = Math.cos(it.rec.r), s = Math.sin(it.rec.r);
        const dx = o.x - it.rec.x, dz = o.z - it.rec.z;
        const ox = dx * c - dz * s, oz = dx * s + dz * c, oy = o.y - it.site.floor;
        const vx = d.x * c - d.z * s, vz = d.x * s + d.z * c, vy = d.y;
        const top = Math.max(1.2, ...it.solids.map((b) => b.top - it.site.floor));
        let t0 = 0, t1 = bestT, ok = true;
        for (const [os, vs, lo, hi] of [[ox, vx, -w / 2, w / 2], [oy, vy, -0.5, top], [oz, vz, -h / 2, h / 2]]) {
          if (Math.abs(vs) < 1e-6) { if (os < lo || os > hi) { ok = false; break; } continue; }
          let a = (lo - os) / vs, b = (hi - os) / vs;
          if (a > b) [a, b] = [b, a];
          t0 = Math.max(t0, a); t1 = Math.min(t1, b);
          if (t0 > t1) { ok = false; break; }
        }
        if (ok && t0 < bestT) { bestT = t0; best = it; }
      }
      return best;
    },
    dispose() {
      api.farm.dispose(); batch.dispose();
      for (const it of items.values()) { disposeObj(it.mesh); disposeObj(it.mov); }
      items.clear(); solids.length = 0; holesCache = null;
    },
  };
  api.farm = createFarmScene(scene, api);           // Pflanzen und Gleiter
  api.batch = batch;
  return api;
}

/* ---------- Bau-Vorschau ----------
   Durchsichtiges Modell (grün = passt, rot = geht nicht) mit Umriss der Grundfläche und Fundament-Andeutung. */
export function createGhost(scene) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x6be3a0, emissive: 0x2a8a5a, emissiveIntensity: 0.6, transparent: true, opacity: 0.42, depthWrite: false, roughness: 0.6 });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x8affc0, transparent: true, opacity: 0.9, depthWrite: false, fog: false });
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const body = new THREE.Group(); root.add(body);
  const edge = new THREE.Group(); root.add(edge);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, -0.5, 0), mat); root.add(slab);
  let key = '';
  const pos = new THREE.Vector3();
  const GOOD = { c: 0x6be3a0, e: 0x2a8a5a, l: 0x8affc0 }, BAD = { c: 0xff6a5a, e: 0x8a2a20, l: 0xff9a8a };

  function setShape(t, tier) {
    const k = t + ':' + tier;
    if (k === key) return;
    key = k;
    body.children.slice().forEach((c) => { body.remove(c); c.traverse((m) => m.geometry?.dispose()); });
    edge.children.slice().forEach((c) => { edge.remove(c); c.geometry.dispose(); });
    const m = buildBuilding(t, tier, 0.15), wrap = new THREE.Group(); wrap.add(m.group);
    for (const mv of m.moving) if (!mv.fx) wrap.add(mv.obj);
    const baked = bake(wrap);
    baked.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; o.receiveShadow = false; o.renderOrder = 3; } });
    body.add(baked);
    const [w, d] = BUILDINGS[t].size, th = 0.06;
    for (const [x, z, sx, sz] of [[0, d / 2, w + th, th], [0, -d / 2, w + th, th], [w / 2, 0, th, d], [-w / 2, 0, th, d]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.04, sz), lineMat); b.position.set(x, 0.03, z); b.renderOrder = 4; edge.add(b);
    }
    slab.scale.set(w, 1, d);
  }

  return {
    /* zeigen: Art, Stufe, Welt-Lage, Boden, Fundament-Tiefe, passt? */
    show(t, tier, x, z, r, floor, P, ok) {
      setShape(t, tier);
      root.visible = true;
      toLocal({ x, y: floor, z }, pos);
      root.position.copy(pos);
      root.rotation.y = r;
      slab.scale.y = Math.max(0.1, P);
      const C = ok ? GOOD : BAD;
      mat.color.setHex(C.c); mat.emissive.setHex(C.e); lineMat.color.setHex(C.l);
    },
    hide() { root.visible = false; },
    dispose() { scene.remove(root); },
  };
}
