/* Zeichnen des Schiffsverkehrs (Prompt 21) in wenigen Zeichenaufrufen, egal wie viele Schiffe unterwegs sind:
     nah und mittel → je Typ und Detailstufe eine Sammelfigur (InstancedMesh, js/models/ships/)
     fern           → nur noch Lichtpunkte; ein Punkte-Objekt für alle, dazu die Lichthöfe der nahen Lampen und Düsen
     Abgasstrahlen und Kondensstreifen → je ein Aufruf für alle (Streifen, die sich zur Kamera drehen)
   Jedes Bild: begin(kamera) → add(schiff) für jedes sichtbare Schiff → end(). */
import * as THREE from 'three';
import { SHIPS, SHIP_IDS, shipGeometry } from '../models/ships/index.js';
import { shipMaterial, shipDepth, shipTime, shipGain } from '../models/ships/material.js';

const MAX = { hoch: 14, fern: 40 }, POINTS = 900, JETS = 160, TRAILS = 40;

/* Eine Sammelfigur: teilt sich die Form, hat eigene Instanz-Werte (Lackfarben, Schub, Fahrwerk, Blaulicht) */
class ShipBatch {
  constructor(type, level, mats) {
    const src = shipGeometry(type, level), n = MAX[level], g = new THREE.BufferGeometry(), dyn = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
    for (const k in src.geo.attributes) g.setAttribute(k, src.geo.attributes[k]);
    g.setIndex(src.geo.index); g.boundingSphere = src.geo.boundingSphere;
    g.setAttribute('iHull', this.hull = dyn(3)); g.setAttribute('iTrim', this.trim = dyn(3)); g.setAttribute('iState', this.state = dyn(4));
    this.src = src; this.max = n; this.n = 0;
    const m = this.mesh = new THREE.InstancedMesh(g, mats.ship, n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.visible = false; m.count = 0;
    m.castShadow = level === 'hoch'; m.receiveShadow = level === 'hoch'; m.customDepthMaterial = mats.depth; m.name = 'verkehr-' + type + '-' + level;
  }
  add(s) {
    if (this.n >= this.max) return false;
    const i = this.n++;
    this.mesh.setMatrixAt(i, s.m); this.hull.setXYZ(i, s.hull.r, s.hull.g, s.hull.b); this.trim.setXYZ(i, s.trim.r, s.trim.g, s.trim.b); this.state.setXYZW(i, s.thrust, s.gear, s.tone, s.siren + 2 * Math.round(9 * (s.spot || 0)));
    return true;
  }
  end() {
    const m = this.mesh, n = m.count = this.n; m.visible = n > 0;
    if (n) for (const a of [m.instanceMatrix, this.hull, this.trim, this.state]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    this.n = 0;
  }
}

const POINT_VERT = `
  attribute vec3 aColor; attribute vec4 aKind; varying vec4 vCol;
  uniform float uPx, uTime, uAir;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = max(0.5, -mv.z), px = aKind.x * uPx / d, small = max(1.7, aKind.y);
    // kleiner als ein paar Bildpunkte: Grösse bleibt, dafür schwächer (nie ganz weg)
    float k = px < small ? mix(max(0.34, px / small), 1.0, step(5.5, aKind.w)) : 1.0; int kind = int(aKind.z + 0.5);
    float blink = 1.0;
    if (kind == 4) blink = step(fract(uTime * 0.8 + aKind.w), 0.07) * 2.0;                                   // Blitzlicht
    else if (kind == 5) { float t = fract(uTime * 1.5 + fract(aKind.w)); blink = (step(0.5, t) == step(aColor.b, aColor.r) ? 1.0 : 0.0) * step(fract(t * 6.0), 0.6) * 2.0; }
    vCol = vec4(aColor * k * blink * exp(-d * uAir), 1.0);
    gl_Position = projectionMatrix * mv; gl_PointSize = blink > 0.0 ? clamp(px, small, 240.0) : 0.0;
  }`;
const POINT_FRAG = `
  varying vec4 vCol; uniform float uGain;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard;
    float a = exp(-r * r * 7.0) * 0.75 + 0.5 * smoothstep(0.34, 0.0, r) + 0.12 * (1.0 - r) * (1.0 - r);
    gl_FragColor = vec4(vCol.rgb * a * uGain, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
/* Streifen entlang einer Achse, dreht sich um diese zur Kamera. aAxis = Richtung × Länge, aParam: Radius, Stärke, Zufall */
const STREAK_VERT = `
  attribute vec3 aFrom, aAxis, aTint; attribute vec4 aParam; varying vec2 vUv; varying vec4 vPar; varying vec3 vTint; varying float vDist;
  void main() {
    vec3 a = (modelViewMatrix * vec4(aFrom, 1.0)).xyz, d = mat3(modelViewMatrix) * aAxis, c = a + d * uv.y, s = cross(normalize(d), normalize(c));
    s = length(s) < 1e-3 ? vec3(1.0, 0.0, 0.0) : normalize(s);
    vUv = uv; vPar = aParam; vTint = aTint; vDist = -c.z;
    gl_Position = projectionMatrix * vec4(c + s * (uv.x - 0.5) * 2.0 * aParam.x * (1.0 + aParam.w * uv.y), 1.0);
  }`;
const JET_FRAG = `
  varying vec2 vUv; varying vec4 vPar; varying vec3 vTint; uniform float uTime, uGain;
  void main() {
    float t = vUv.y, x = abs(vUv.x - 0.5) * 2.0, w = mix(1.0, 0.22, pow(t, 0.7)), q = x / w;
    float core = exp(-q * q * 9.0) * exp(-t * 4.5), coat = exp(-q * q * 3.2) * pow(1.0 - t, 1.7);
    float flick = 0.88 + 0.12 * sin(uTime * 57.0 + vPar.z * 40.0) * sin(uTime * 33.0 + t * 11.0), rings = 1.0 + 0.5 * core * sin(t * 42.0 - 1.0);   // Schockrauten stehen im Strahl
    vec3 c = (vTint * coat * 0.75 + mix(vTint, vec3(1.0), 0.7) * core * 2.1 * rings) * flick * vPar.y * smoothstep(0.0, 0.03, t);
    gl_FragColor = vec4(c * uGain, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const TRAIL_FRAG = `
  varying vec2 vUv; varying vec4 vPar; varying vec3 vTint; varying float vDist; uniform float uTime;
  float h1(float n) { return fract(sin(n) * 43758.5453); }
  float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
  void main() {
    float t = vUv.y, x = (vUv.x - 0.5) * 2.0, puff = n1(t * 90.0 + vPar.z * 77.0) * 0.5 + n1(t * 23.0 + x * 1.6 + vPar.z * 31.0) * 0.5;
    float a = exp(-x * x * (3.5 + 2.5 * puff)) * smoothstep(0.0, 0.03, t) * pow(1.0 - t, 1.4) * (0.45 + 0.75 * puff) * vPar.y * (1.0 - smoothstep(0.9, 1.0, abs(x)));
    gl_FragColor = vec4(vTint, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

class Streaks {
  constructor(max, frag, blending, order, uniforms) {
    const q = new THREE.PlaneGeometry(1, 1, 1, 10), g = new THREE.InstancedBufferGeometry(), dyn = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    g.setAttribute('aFrom', this.from = dyn(3)); g.setAttribute('aAxis', this.axis = dyn(3)); g.setAttribute('aTint', this.tint = dyn(3)); g.setAttribute('aParam', this.par = dyn(4));
    this.max = max; this.n = 0; this.geo = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: STREAK_VERT, fragmentShader: frag, uniforms, transparent: true, depthWrite: false, blending, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.userData.noAO = true;
  }
  add(p, ax, ay, az, col, r, k, seed, grow = 0) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.from.setXYZ(i, p.x, p.y, p.z); this.axis.setXYZ(i, ax, ay, az); this.tint.setXYZ(i, col.r, col.g, col.b); this.par.setXYZW(i, r, k, seed, grow);
  }
  end() {
    const n = this.geo.instanceCount = this.n; this.mesh.visible = n > 0; this.n = 0;
    if (n) for (const a of [this.from, this.axis, this.tint, this.par]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
}

export function createShipDraw(scene, renderer) {
  const group = new THREE.Group(); group.name = 'verkehr'; scene.add(group);
  const batches = new Map(), depth = shipDepth(), U = { uTime: { value: 0 }, uGain: { value: 1 }, uPx: { value: 600 }, uAir: { value: 0 } };
  const jets = new Streaks(JETS, JET_FRAG, THREE.AdditiveBlending, 5, U), trails = new Streaks(TRAILS, TRAIL_FRAG, THREE.NormalBlending, 3, U);
  const pg = new THREE.BufferGeometry(), dyn = (k) => { const a = new THREE.BufferAttribute(new Float32Array(POINTS * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const P = dyn(3), C = dyn(3), K = dyn(4); pg.setAttribute('position', P); pg.setAttribute('aColor', C); pg.setAttribute('aKind', K);
  const points = new THREE.Points(pg, new THREE.ShaderMaterial({ vertexShader: POINT_VERT, fragmentShader: POINT_FRAG, uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  points.frustumCulled = false; points.renderOrder = 6; points.userData.noAO = true;
  group.add(trails.mesh, jets.mesh, points);
  const v = new THREE.Vector3(), ax = new THREE.Vector3(), cols = new Map(), col = (c) => { let q = cols.get(c); if (!q) cols.set(c, q = new THREE.Color(c)); return q; }, WHITE = new THREE.Color(1, 0.96, 0.9);
  let np = 0, shown = { hoch: 0, fern: 0, punkte: 0 };
  const mats = new Map();
  const matOf = (type) => { let m = mats.get(type); if (!m) { const S = SHIPS[type]; mats.set(type, m = { ship: shipMaterial(S), depth }); } return m; };

  function point(p, c, k, size, min, kind, seed) {
    if (np >= POINTS) return;
    const i = np++;
    P.setXYZ(i, p.x, p.y, p.z); C.setXYZ(i, c.r * k, c.g * k, c.b * k); K.setXYZW(i, size, min, kind, seed);
  }
  /* Sammelfiguren im Voraus bauen (eine je Aufruf), damit nichts ruckelt, wenn das erste Schiff eines Typs auftaucht */
  const queue = []; for (const l of ['fern', 'hoch']) for (const t of SHIP_IDS) queue.push([t, l]);
  function batch(type, level) {
    const key = type + level; let b = batches.get(key);
    if (!b) { b = new ShipBatch(type, level, matOf(type)); batches.set(key, b); group.add(b.mesh); }
    return b;
  }

  return {
    group, batches,
    warm() { while (queue.length) { const [t, l] = queue.shift(); if (!batches.has(t + l)) { batch(t, l); return true; } } return false; },
    begin(time, camera, air) {
      const e = Math.max(0.2, renderer.toneMappingExposure);
      U.uTime.value = shipTime.value = time % 3600; U.uGain.value = 1 / e; shipGain.value = Math.min(1.5, 0.52 / e);
      U.uPx.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360)); U.uAir.value = air;
      shown = { hoch: 0, fern: 0, punkte: 0 };
    },
    /* s = { type, m (Matrix, lokal), pos (lokal), hull, trim, thrust 0..1.5, gear 0..1, tone (0..1 je Schiff), siren 0/1, spot 0..1 (vom Suchscheinwerfer der Libelle angestrahlt), d (Abstand) },
       level: 'hoch' | 'fern' | 'punkt', seen = im Bild (sonst nur Schatten) */
    add(s, level, seen = true) {
      const T = SHIPS[s.type], G = shipGeometry(s.type, 'fern');
      if (level !== 'punkt') { if (batch(s.type, level).add(s)) shown[level]++; else if (level === 'hoch') { batch(s.type, 'fern').add(s); shown.fern++; } }
      if (!seen) return;
      const fire = col(T.fire), th = s.thrust;
      if (level === 'punkt') {
        // Fernes Schiff: Triebwerksglühen als heller Punkt, dazu das Blitzlicht
        shown.punkte++;
        point(s.pos, WHITE, 0.55 + 0.5 * th, T.r * 0.28, 1.9, 0, s.tone + 6);
        point(s.pos, fire, 0.35 + 0.9 * th, T.r * 0.4, 2.4, 0, s.tone + 6);
        const L = G.lights.find((l) => l.kind === (s.siren ? 5 : 4)); if (L) point(s.pos, col(L.color), 1, T.r * 0.12, 2.6, L.kind, s.tone + 6);
        return;
      }
      for (const l of G.lights) {
        if (l.kind === 5 && !s.siren) continue;
        const k = l.kind === 6 ? 0.25 + 0.55 * s.gear : l.kind === 5 ? 1.5 : 0.9;
        point(v.set(l.x, l.y, l.z).applyMatrix4(s.m), col(l.color), k, l.size * (l.kind === 5 ? 9 : 7), 1.8, l.kind, s.tone);
      }
      if (th > 0.02) {
        const L = T.plume * (0.18 + 0.82 * th) * (0.94 + 0.06 * Math.sin(U.uTime.value * 37 + s.tone * 50));
        for (const e of G.engines) {
          v.set(e.x, e.y, e.z - e.r * 0.3).applyMatrix4(s.m); ax.set(0, 0, 1).transformDirection(s.m);
          jets.add(v, ax.x * L, ax.y * L, ax.z * L, fire, e.r * 1.5, Math.min(1.2, 0.35 + 0.8 * th), s.tone);
          point(v, fire, 0.25 + 0.5 * th, e.r * (3 + 2.4 * th), 1.8, 0, s.tone);
        }
      }
    },
    /* Kondensstreifen: von p nach hinten (Richtung × Länge) */
    trail(p, x, y, z, r, k, seed, tint) { trails.add(p, x, y, z, tint, r, k, seed, 2.2); },
    /* einzelner Lichtblitz (Sprung) */
    flash(p, c, k, size, min = 3) { point(p, c, k, size, min, 0, 6); },
    jet(p, x, y, z, c, r, k, seed) { jets.add(p, x, y, z, c, r, k, seed); },
    end() {
      for (const b of batches.values()) b.end();
      jets.end(); trails.end(); points.visible = np > 0; pg.setDrawRange(0, np);
      if (np) for (const a of [P, C, K]) { a.clearUpdateRanges(); a.addUpdateRange(0, np * a.itemSize); a.needsUpdate = true; }
      np = 0;
    },
    shown: () => shown,
  };
}
