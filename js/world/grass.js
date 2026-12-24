/* Bodenpflanzen rund um die Kamera (Prompt 07a): dichtes Gras, Schilf, Blumen in Gruppen (Körbchen und Ähren),
   Farne, Bodendecker und Moospolster – je nach Biom am Ort (js/world/planetshape.js, biome()).
   Gezeichnet als Instanzen, mit Wind im Vertex-Shader, Farbverlauf von der Wurzel zur Spitze und weichem
   Ausblenden am Rand. Die Lage kommt pro 8-m-Zelle des Kugel-Rasters (js/world/sphere.js) aus dem Seed und
   wird im Web Worker gerechnet (js/world/floraworker.js → florabuild.js); hier werden die fertigen
   Matrizen nur noch in die Instanz-Puffer kopiert. */
import * as THREE from 'three';
import { outpostSite } from './outpost.js';
import { HUT } from '../models/hut.js';
import { anchor } from '../core/origin.js';
import { rng } from '../core/rng.js';
import { cellsPerFace, cellsAround, cellOf, tangentBasis } from './sphere.js';
import { buildFloraCell, FLORA_KINDS } from './florabuild.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { matteFoliage } from '../render/foliage.js';
import { createSectored } from '../render/sectors.js';

const CELL = 8, BATCH = 10, MAX_JOBS = 2;
const time = { value: 0 };
export function grassTime(t) { time.value = t; }

/* ---------- Formen ---------- */
/* Geometrie aus Listen bauen; Farbe je Ecke (Verlauf), aHead = 1, wo die Farbe der Instanz wirkt (Blüte) */
function geo(pos, col, idx, head) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (head) g.setAttribute('aHead', new THREE.Float32BufferAttribute(head, 1));
  const n = new Float32Array(pos.length); for (let i = 1; i < n.length; i += 3) n[i] = 1;   // Licht wie eine Wiese von oben
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.setIndex(idx);
  return g;
}
/* Verlauf Wurzel → Spitze: unten dunkel und kühl, oben hell und warm (Spitzen leicht gelblich) */
const ROOT = [0.58, 0.64, 0.55], TIP = [1.12, 1.07, 0.82];
const grad = (t) => [ROOT[0] + (TIP[0] - ROOT[0]) * t, ROOT[1] + (TIP[1] - ROOT[1]) * t, ROOT[2] + (TIP[2] - ROOT[2]) * t];

/* Halme als spitz zulaufende, gebogene Streifen. h: [min, max] Höhe, w: [min, max] Breite */
function bladesGeometry(seed, count, h, w, spread, bendMax, segs = 4) {
  const r = rng(seed), pos = [], col = [], idx = [];
  for (let b = 0; b < count; b++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * spread, bx = Math.cos(a) * d, bz = Math.sin(a) * d;
    const H = r.range(h[0], h[1]), W = r.range(w[0], w[1]), rot = r() * 6.283, bend = r.range(0.05, bendMax);
    const cx = Math.cos(rot), sz = Math.sin(rot), fx = Math.cos(rot + 1.57), fz = Math.sin(rot + 1.57);
    // äussere Halme neigen sich nach aussen
    const ox = bx / Math.max(spread, 1e-3) * 0.08 * H, oz = bz / Math.max(spread, 1e-3) * 0.08 * H;
    const base = pos.length / 3, shade = r.range(0.85, 1.12);
    for (let s = 0; s <= segs; s++) {
      const t = s / segs, y = t * H, ww = W * (1 - t * 0.92), off = bend * t * t;
      const c = grad(t);
      for (const side of [-1, 1]) {
        pos.push(bx + cx * ww * side + fx * off + ox * t, y, bz + sz * ww * side + fz * off + oz * t);
        col.push(c[0] * shade, c[1] * shade, c[2] * shade);
      }
    }
    for (let s = 0; s < segs; s++) { const a0 = base + s * 2; idx.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
  }
  return geo(pos, col, idx);
}

/* Teile mit Farbe je Ecke und aHead (0 Stängel/Blatt, 1 Blüte) zusammenführen */
function part(g, color, head) {
  const ng = g.index ? g.toNonIndexed() : g;
  ng.deleteAttribute('uv');
  const n = ng.attributes.position.count, c = [], hd = [];
  for (let i = 0; i < n; i++) { c.push(color[0], color[1], color[2]); hd.push(head); }
  ng.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  ng.setAttribute('aHead', new THREE.Float32BufferAttribute(hd, 1));
  return ng;
}
const STEM = [0.07, 0.16, 0.035], LEAF = [0.06, 0.15, 0.03];

/* Körbchenblumen (Margerite, Hahnenfuss …): 3 Stängel, Blütenblätter im Kranz, Mitte gelblich */
function daisyGeometry() {
  const r = rng(91), parts = [];
  for (let k = 0; k < 3; k++) {
    const a = k / 3 * 6.283 + r() * 0.8, d = 0.05 + r() * 0.1, x = Math.cos(a) * d, z = Math.sin(a) * d, H = r.range(0.26, 0.46);
    parts.push(part(new THREE.CylinderGeometry(0.005, 0.008, H, 3, 1, true).translate(x, H / 2, z), STEM, 0));
    const tilt = r.range(0.2, 0.5);
    for (let p = 0; p < 8; p++) {
      const pa = p / 8 * 6.283;
      const petal = new THREE.PlaneGeometry(0.024, 0.062).translate(0, 0.034, 0).rotateX(-Math.PI / 2 + 0.25).rotateY(pa)
        .rotateX(tilt).translate(x, H, z);
      parts.push(part(petal, [1, 1, 1], 1));
    }
    parts.push(part(new THREE.IcosahedronGeometry(0.018, 0).scale(1, 0.6, 1).rotateX(tilt).translate(x, H + 0.004, z), [1, 0.78, 0.22], 1));
    // zwei Blätter am Grund
    for (let l = 0; l < 2; l++) parts.push(part(new THREE.PlaneGeometry(0.03, 0.12).translate(0, 0.06, 0).rotateX(0.7).rotateY(r() * 6.283).translate(x, 0, z), LEAF, 0));
  }
  return mergeGeometries(parts);
}

/* Ährenblumen (Lupine, Heide, Iris-Ähre): 2 Stängel, oben viele kleine Blüten übereinander */
function spikeGeometry() {
  const r = rng(117), parts = [];
  for (let k = 0; k < 2; k++) {
    const a = k * 3.1 + r(), d = 0.04 + r() * 0.06, x = Math.cos(a) * d, z = Math.sin(a) * d, H = r.range(0.34, 0.55);
    parts.push(part(new THREE.CylinderGeometry(0.005, 0.009, H, 3, 1, true).translate(x, H / 2, z), STEM, 0));
    const n = 11;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), y = H * (0.58 + t * 0.44), rad = 0.019 * (1 - t * 0.5), ang = i * 2.4;
      const bud = new THREE.OctahedronGeometry(rad, 0).translate(x + Math.cos(ang) * rad * 0.8, y, z + Math.sin(ang) * rad * 0.8);
      parts.push(part(bud, [1 - t * 0.15, 1 - t * 0.1, 1], 1));
    }
    for (let l = 0; l < 3; l++) parts.push(part(new THREE.PlaneGeometry(0.035, 0.16).translate(0, 0.08, 0).rotateX(0.55).rotateY(l * 2.1 + r()).translate(x, 0, z), LEAF, 0));
  }
  return mergeGeometries(parts);
}

/* Farn: Wedel im Kreis, jeder ein gebogener Mittelstrang mit Fiederblättchen, die zur Spitze kleiner werden */
function fernGeometry() {
  const r = rng(133), pos = [], col = [], idx = [];
  const fronds = 7;
  for (let f = 0; f < fronds; f++) {
    const a = f / fronds * 6.283 + r() * 0.4, len = r.range(0.45, 0.75), lift = r.range(0.7, 1.05);
    const ca = Math.cos(a), sa = Math.sin(a), px = -sa, pz = ca;           // Richtung des Wedels und quer dazu
    const S = 13;
    const spine = (t) => {
      const out = t * len, y = Math.sin(t * 1.9) * len * 0.55 * lift - t * t * len * 0.25;
      return [ca * out, Math.max(0.01, y), sa * out];
    };
    // Fiederblättchen: schmale, abgerundete Blätter (Raute aus zwei Dreiecken), leicht nach vorn gerichtet
    for (let s = 1; s < S; s++) {
      const t0 = s / S, p0 = spine(t0), p1 = spine(Math.min(1, t0 + 0.6 / S));
      const lw = 0.13 * Math.sin(Math.PI * Math.min(1, t0 * 1.15)) + 0.015, c = grad(0.3 + t0 * 0.55);
      for (const side of [-1, 1]) {
        const tip = [p0[0] + px * lw * side + ca * lw * 0.35, p0[1] - lw * 0.25, p0[2] + pz * lw * side + sa * lw * 0.35];
        const mid = [(p0[0] + tip[0]) / 2 + ca * 0.014, (p0[1] + tip[1]) / 2 + 0.006, (p0[2] + tip[2]) / 2 + sa * 0.014];
        const back = [(p0[0] + tip[0]) / 2 - ca * 0.012, (p0[1] + tip[1]) / 2 + 0.004, (p0[2] + tip[2]) / 2 - sa * 0.012];
        const b = pos.length / 3;
        pos.push(...p0, ...mid, ...tip, ...back);
        col.push(...c, ...c, c[0] * 1.1, c[1] * 1.1, c[2] * 1.02, ...c);
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      }
      // Mittelrippe als schmaler Streifen
      const b = pos.length / 3, w = 0.004;
      pos.push(p0[0] - px * w, p0[1], p0[2] - pz * w, p0[0] + px * w, p0[1], p0[2] + pz * w, p1[0] - px * w, p1[1], p1[2] - pz * w, p1[0] + px * w, p1[1], p1[2] + pz * w);
      col.push(...c, ...c, ...c, ...c);
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  return geo(pos, col, idx);
}

/* Bodendecker: flache Rosette aus runden Blättern in zwei Lagen (Klee, Wegerich, Frauenmantel) */
function coverGeometry() {
  const r = rng(151), pos = [], col = [], idx = [];
  for (const [n, len, lift, sh] of [[7, 0.13, 0.03, 0.8], [5, 0.08, 0.05, 1.05]]) {
    for (let l = 0; l < n; l++) {
      const a = l / n * 6.283 + r() * 0.5, ca = Math.cos(a), sa = Math.sin(a), wd = len * 0.45;
      const b = pos.length / 3, c = grad(0.35 + sh * 0.4);
      pos.push(0, 0.01, 0);
      col.push(c[0] * 0.8, c[1] * 0.8, c[2] * 0.8);
      const seg = 6;
      for (let s = 0; s <= seg; s++) {
        const t = s / seg * Math.PI, u = (1 - Math.cos(t)) / 2, w = Math.sin(t) * wd;
        const along = u * len;
        pos.push(ca * along - sa * w, lift * Math.sin(u * 3.0) + 0.01, sa * along + ca * w);
        col.push(c[0] * sh, c[1] * sh, c[2] * sh);
      }
      for (let s = 0; s < seg; s++) idx.push(b, b + 1 + s, b + 2 + s);
    }
  }
  return geo(pos, col, idx);
}

/* Moospolster: weiche, flache Kuppe mit Buckeln */
function mossGeometry() {
  let g = new THREE.IcosahedronGeometry(0.32, 3);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g);                    // gemeinsame Ecken: weiche Kuppe statt sichtbarer Dreiecke
  const p = g.attributes.position, v = new THREE.Vector3(), col = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const bump = 1 + Math.sin(v.x * 21) * Math.sin(v.z * 19) * 0.1 + Math.sin(v.y * 30 + v.x * 9) * 0.05;
    v.multiplyScalar(bump);
    if (v.y < 0) v.y *= 0.2;
    p.setXYZ(i, v.x, v.y, v.z);
    const t = Math.max(0, v.y / 0.32);
    col.push(0.6 + t * 0.5, 0.65 + t * 0.45, 0.6 + t * 0.3);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/* ---------- Shader: Wind und Ausblenden ---------- */
function windShader(mat, fade, strength, flowers) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time; sh.uniforms.uFade = fade;
    matteFoliage(sh, 0.3);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uFade;' + (flowers ? '\nattribute float aHead;' : ''))
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 ip = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float dist = distance(ip, cameraPosition);
          float f = smoothstep(uFade, uFade * 0.72, dist);
          transformed.y *= f;
          float h = position.y * position.y * f;
          vec3 wp = ip + position;
          // Böen ziehen als breite Wellen über die Wiese, dazu schnelles Zittern
          float gust = sin(uTime * 0.7 + wp.x * 0.05 + wp.z * 0.035) * 0.5 + 0.5;
          float wind = (sin(uTime * 1.6 + wp.x * 0.32 + wp.z * 0.21) * 0.6 + sin(uTime * 3.7 + wp.x * 1.3 - wp.z * 0.9) * 0.25 + 0.35) * (0.6 + gust * 0.7);
          transformed.x += wind * h * ${strength.toFixed(3)}; transformed.z += wind * h * ${(strength * 0.45).toFixed(3)}; }`);
    // am Rand der Gras-Fläche etwas dunkler: geht weicher in den Boden dahinter über
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
        { float fd = distance((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, cameraPosition);
          vColor.rgb *= mix(0.82, 1.0, smoothstep(uFade, uFade * 0.55, fd)); }`);
    if (flowers) sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = mix(color.rgb, vColor.rgb, aHead);   // Stängel und Blätter bleiben grün
        #endif`);
  };
}

/* ---------- Worker (für alle Planeten gemeinsam) ---------- */
let worker = null, jobNo = 0;
const jobs = new Map();
function floraWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./floraworker.js', import.meta.url), { type: 'module' });
  worker.onmessage = (e) => { const cb = jobs.get(e.data.id); jobs.delete(e.data.id); cb?.(e.data.cells); };
  worker.onerror = (e) => console.error('Pflanzen-Worker:', e.message);
  return worker;
}

/* Arten: Form, Material-Eigenschaften, Wind, Puffergrössen (je Sektor / Kern) */
const SPECS = {
  grass: { geo: () => bladesGeometry(77, 12, [0.22, 0.55], [0.022, 0.042], 0.26, 0.3, 3), wind: 0.55, per: 15000, core: 9000, rough: 1 },
  reed: { geo: () => bladesGeometry(83, 9, [1.0, 1.65], [0.012, 0.022], 0.16, 0.25, 5), wind: 0.16, per: 2500, core: 1200, rough: 1 },
  daisy: { geo: daisyGeometry, wind: 0.5, per: 2500, core: 900, rough: 0.9, flowers: true },
  spike: { geo: spikeGeometry, wind: 0.45, per: 2500, core: 900, rough: 0.9, flowers: true },
  fern: { geo: fernGeometry, wind: 0.22, per: 1600, core: 600, rough: 1 },
  cover: { geo: coverGeometry, wind: 0.1, per: 2200, core: 900, rough: 0.95 },
  moss: { geo: mossGeometry, wind: 0, per: 1200, core: 500, rough: 1, single: true },
};

export function createGrass(scene, terrain) {
  const fade = { value: 30 };
  const group = new THREE.Group();
  scene.add(group);
  const geos = [];
  // 6 Tortenstücke + Kern um den Fokus: was hinter der Kamera liegt, wird nicht gezeichnet
  const sets = FLORA_KINDS.map((name) => {
    const S = SPECS[name], g = S.geo();
    geos.push(g);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: S.single ? THREE.FrontSide : THREE.DoubleSide, roughness: S.rough, metalness: 0, envMapIntensity: 0.6 });
    windShader(mat, fade, S.wind, S.flowers);
    return createSectored(group, [{ geo: g, mat, color: true }], { sectors: 6, perSector: S.per, core: 10, coreMax: S.core });
  });

  const R = terrain.radius, N = cellsPerFace(R, CELL);
  const cells = new Map();     // Zellen-Schlüssel → fertige Matrizen und Farben je Art
  const pending = new Set();
  let density = 6, radius = 30, gen = 0, inFlight = 0;
  const flora = terrain.profile.flora;
  const site = terrain.home ? outpostSite(terrain) : null;
  /* Mitte der Bodenplatte der Sammelmaschine neben der Hütte (Hütten-Koordinaten → Welt, wie js/world/hut.js) */
  function collectorPad() {
    const C = HUT.collector, c = Math.cos(site.rot), sn = Math.sin(site.rot);
    const x = site.x + C.x * c + C.z * sn, z = site.z - C.x * sn + C.z * c;
    return { x, y: terrain.heightAt(x, z), z, r: 1.6 };
  }
  let holes = [];
  const opt = () => ({
    cell: CELL, holes, density, flora, grassTint: terrain.profile.grassTint, bloom: terrain.profile.bloom,
    // Hütte (Prompt 14): nur unter Hütte und Veranda kein Gras – Garten und Gerümpel stehen im hohen Gras
    // Hütte (Prompt 15): dazu kein Gras auf der Bodenplatte der Sammelmaschine
    outpost: !site ? null : terrain.camp === 'hut' ? { x: site.x, y: site.y, z: site.z, r: 5.2, pad: collectorPad() }
      : { x: site.x, y: site.y, z: site.z, r: 8, pad: { x: site.pad.x, y: site.pad.y, z: site.pad.z, r: 9.5 } },
  });
  const store = (c) => cells.set(c.key, { O: { x: c.O[0], y: c.O[1], z: c.O[2] }, kinds: c.kinds });

  const A = { x: 0, y: 0, z: 0 }, FD = [0, 0, 0], e1 = [0, 0, 0], e2 = [0, 0, 0], fc = {};
  let lastCell = -1, dirty = true, want = [];

  function setQuality(f) {
    density = 3 + 7 * f; radius = 14 + 26 * f; fade.value = radius;
    cells.clear(); pending.clear(); gen++; dirty = true; lastCell = -1;
  }

  /* Fehlende Zellen beim Worker bestellen, die nächsten zuerst */
  function request() {
    if (inFlight >= MAX_JOBS) return;
    const batch = [];
    for (const c of want) {
      if (batch.length >= BATCH) break;
      if (!cells.has(c.key) && !pending.has(c.key)) { batch.push({ face: c.face, i: c.i, j: c.j, key: c.key }); pending.add(c.key); }
    }
    if (!batch.length) return;
    const id = ++jobNo, g = gen;
    inFlight++;
    jobs.set(id, (res) => {
      inFlight--;
      if (g !== gen || !alive) return;
      for (const c of res) { pending.delete(c.key); store(c); }
      dirty = true;
    });
    floraWorker().postMessage({ id, seed: terrain.seed, radius: R, profile: terrain.profile, N, opt: opt(), cells: batch });
  }

  let alive = true;
  function update(focus) {
    terrain.dirOf(focus, FD);
    cellOf(FD[0], FD[1], FD[2], N, fc);
    const key = fc.face * 1e12 + fc.i * 1e6 + fc.j;
    if (key !== lastCell) want = cellsAround(FD[0], FD[1], FD[2], R, N, radius);      // nach Entfernung sortiert
    // Ganz am Anfang (neuer Planet, andere Qualität): die nächsten Zellen sofort hier rechnen, der Rest kommt vom Worker
    if (!cells.size && want.length) {
      const o = opt();
      for (const c of want.slice(0, 4)) { store({ key: c.key, ...buildFloraCell(terrain.shape, c.face, c.i, c.j, N, o) }); pending.delete(c.key); }
      dirty = true;
    }
    request();
    if (!dirty && key === lastCell) return;
    dirty = false; lastCell = key;
    A.x = Math.round(focus.x); A.y = Math.round(focus.y); A.z = Math.round(focus.z);
    anchor(group, A.x, A.y, A.z);
    tangentBasis(FD[0], FD[1], FD[2], e1, e2);
    for (const s of sets) s.begin(0, 0);
    const r2 = (radius + CELL) ** 2, far2 = (radius + CELL * 5) ** 2;
    for (const [k, c] of cells) {
      const dx = c.O.x - focus.x, dy = c.O.y - focus.y, dz = c.O.z - focus.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > r2) { if (d2 > far2) cells.delete(k); continue; }
      // im Ausblend-Rand lichter (dort schrumpfen die Büschel ohnehin, also fällt es nicht auf);
      // die Büschel liegen zufällig gemischt, darum ist der vordere Teil einer Zelle eine gleichmässige Auswahl
      const frac = Math.min(1, Math.max(0.5, 1 - (Math.sqrt(d2) / radius - 0.7) * 1.6));
      const tx = dx * e1[0] + dy * e1[1] + dz * e1[2], tz = dx * e2[0] + dy * e2[1] + dz * e2[2];
      const ox = c.O.x - A.x, oy = c.O.y - A.y, oz = c.O.z - A.z;
      for (let i = 0; i < sets.length; i++) {
        const kd = c.kinds[i], n = kd.cols.length / 3;
        if (n) copyCell(sets[i].pick(tx, tz), kd.mats, kd.cols, i === 0 ? Math.round(n * frac) : n, ox, oy, oz);
      }
    }
    for (const s of sets) s.finish();
  }

  /* Vorberechnete Matrizen einer Zelle in einen Sektor kopieren und an die Zellecke verschieben */
  function copyCell(s, mats, cols, want, ox, oy, oz) {
    const k = Math.min(want, s.cap - s.count);
    if (k <= 0) return;
    const m = s.meshes[0], M = m.instanceMatrix.array, C = m.instanceColor.array, n = s.count;
    M.set(mats.subarray(0, k * 16), n * 16);
    C.set(cols.subarray(0, k * 3), n * 3);
    for (let i = n; i < n + k; i++) { M[i * 16 + 12] += ox; M[i * 16 + 13] += oy; M[i * 16 + 14] += oz; }
    s.count += k;
  }

  /* Freiflächen unter Gebäuden setzen (Prompt 16). Nur die Zellen in der Nähe geänderter Flächen werden sofort
     neu gerechnet (hier, ohne Worker – sonst wäre das Gras dort kurz weg). */
  function setHoles(list) {
    const key = (h) => [h.x, h.z, h.hw, h.hd, h.c].map((v) => v.toFixed(2)).join(',');
    const before = new Set(holes.map(key)), after = new Set(list.map(key));
    const changed = [...holes.filter((h) => !after.has(key(h))), ...list.filter((h) => !before.has(key(h)))];
    holes = list.map((h) => ({ x: h.x, y: h.y, z: h.z, c: h.c, s: h.s, hw: h.hw, hd: h.hd }));
    if (!changed.length) return;
    gen++; pending.clear();
    const o = opt();
    for (const [k, c] of cells) {
      if (!changed.some((h) => Math.hypot(c.O.x - h.x, c.O.z - h.z) < h.hw + h.hd + CELL * 1.5)) continue;
      const w = want.find((q) => q.key === k);
      if (w) store({ key: k, ...buildFloraCell(terrain.shape, w.face, w.i, w.j, N, o) }); else cells.delete(k);
    }
    dirty = true;
  }

  return {
    update, setQuality, setHoles, setVisible(v) { group.visible = v; },
    count: () => sets[0].total(), flowers: () => sets[2].total() + sets[3].total(),
    counts: () => Object.fromEntries(FLORA_KINDS.map((k, i) => [k, sets[i].total()])),
    dispose() { alive = false; for (const s of sets) s.dispose(); scene.remove(group); geos.forEach((g) => g.dispose()); },
  };
}
