/* Partikel fürs Schiff (Prompt 09b): Staub und Gischt unter den Düsen beim Schweben in Bodennähe,
   Rauch aus dem Heck bei schwerem Schaden, Funken und Staubwolke bei harten Landungen.
   Zwei Punkt-Wolken mit je einem Zeichenaufruf: weich (Staub, Rauch, Gischt; normal gemischt) und
   leuchtend (Funken; additiv). Positionen liegen in Welt-Koordinaten und werden jedes Bild relativ zum
   Floating Origin geschrieben. Licht: Staub und Rauch werden nachts dunkler (ATMO.camDay). */
import * as THREE from 'three';
import { origin } from '../core/origin.js';
import { ATMO } from './atmosphere.js';

const VERT = /* glsl */`
  attribute float aSize;
  attribute vec4 aCol;
  varying vec4 vCol;
  uniform float uScale;
  void main() {
    vCol = aCol;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uScale / max(0.1, -mv.z);
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = /* glsl */`
  varying vec4 vCol;
  uniform float uLight, uGlow;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    float r = dot(q, q);
    if (r > 1.0) discard;
    // weicher Rand; Funken mit hellem Kern
    float a = mix((1.0 - r) * (1.0 - r), exp(-r * 5.0), uGlow);
    vec3 c = vCol.rgb * mix(uLight, 1.0, uGlow);
    gl_FragColor = vec4(c, vCol.a * a);
  }`;

function makeCloud(scene, max, additive) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(max * 3), size = new Float32Array(max), col = new Float32Array(max * 4);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aCol', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uScale: { value: 600 }, uLight: { value: 1 }, uGlow: { value: additive ? 1 : 0 } },
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false; pts.renderOrder = 5;
  scene.add(pts);
  // Teilchen: Welt-Position, Tempo, Alter, Lebensdauer, Grösse Anfang/Ende, Farbe, Deckkraft, Auftrieb, Bremsen
  const list = [];
  return { geo, mat, pts, pos, size, col, list, max };
}

export function createParticles(scene) {
  const soft = makeCloud(scene, 420, false), glow = makeCloud(scene, 160, true);

  /* p = { x,y,z, vx,vy,vz, life, s0, s1, r,g,b, a, up:[x,y,z] Auftrieb m/s², drag } */
  function emit(cloud, p) {
    if (cloud.list.length >= cloud.max) cloud.list.shift();
    p.age = 0;
    cloud.list.push(p);
  }

  function step(cloud, dt) {
    const L = cloud.list;
    let n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      const k = Math.exp(-(p.drag ?? 1.5) * dt);
      p.vx = p.vx * k + (p.ux || 0) * dt; p.vy = p.vy * k + (p.uy || 0) * dt; p.vz = p.vz * k + (p.uz || 0) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      L[n++] = p;
    }
    L.length = n;
  }

  function write(cloud) {
    const L = cloud.list;
    for (let i = 0; i < L.length; i++) {
      const p = L[i], t = p.age / p.life;
      cloud.pos[i * 3] = p.x - origin.x; cloud.pos[i * 3 + 1] = p.y - origin.y; cloud.pos[i * 3 + 2] = p.z - origin.z;
      cloud.size[i] = p.s0 + (p.s1 - p.s0) * Math.sqrt(t);
      // einblenden, dann langsam ausblenden
      const a = p.a * Math.min(1, t * 8) * (1 - t) * (1 - t);
      cloud.col[i * 4] = p.r; cloud.col[i * 4 + 1] = p.g; cloud.col[i * 4 + 2] = p.b; cloud.col[i * 4 + 3] = a;
    }
    cloud.geo.setDrawRange(0, L.length);
    cloud.pts.visible = L.length > 0;
    if (!L.length) return;
    for (const k of ['position', 'aSize', 'aCol']) {
      const at = cloud.geo.attributes[k];
      at.clearUpdateRanges(); at.addUpdateRange(0, L.length * at.itemSize); at.needsUpdate = true;
    }
  }

  return {
    /* Staub (oder Gischt auf Wasser) unter dem Schiff: Ring am Boden, der nach aussen wegrollt.
       g = Bodenpunkt (Welt), up = „oben“, k = Stärke 0..1, water = Gischt statt Staub, tint = Bodenfarbe */
    dust(dt, g, up, k, water, tint) {
      const n = Math.min(14, Math.floor(k * (water ? 220 : 150) * dt + Math.random()));
      for (let i = 0; i < n; i++) {
        // Richtung waagrecht: beliebiger Vektor senkrecht zu up
        const a = Math.random() * Math.PI * 2;
        const ax = Math.abs(up.y) < 0.9 ? [0, 1, 0] : [1, 0, 0];
        let ex = up.y * ax[2] - up.z * ax[1], ey = up.z * ax[0] - up.x * ax[2], ez = up.x * ax[1] - up.y * ax[0];
        const el = Math.hypot(ex, ey, ez); ex /= el; ey /= el; ez /= el;
        const fx = up.y * ez - up.z * ey, fy = up.z * ex - up.x * ez, fz = up.x * ey - up.y * ex;
        const dx = ex * Math.cos(a) + fx * Math.sin(a), dy = ey * Math.cos(a) + fy * Math.sin(a), dz = ez * Math.cos(a) + fz * Math.sin(a);
        const r0 = 1.5 + Math.random() * 2, sp = (water ? 9 : 7) + Math.random() * 8 * k;
        const lift = water ? 2.5 : 0.8;
        const c = water ? [0.92, 0.95, 0.97] : tint;
        const sh = 0.85 + Math.random() * 0.25;
        emit(soft, {
          x: g.x + dx * r0 + up.x * 0.3, y: g.y + dy * r0 + up.y * 0.3, z: g.z + dz * r0 + up.z * 0.3,
          vx: dx * sp + up.x * lift, vy: dy * sp + up.y * lift, vz: dz * sp + up.z * lift,
          ux: up.x * 0.6, uy: up.y * 0.6, uz: up.z * 0.6, drag: 1.1,
          life: 1.3 + Math.random() * 1.3, s0: water ? 0.6 : 1, s1: water ? 2.2 + Math.random() : 4 + Math.random() * 2,
          r: c[0] * sh, g: c[1] * sh, b: c[2] * sh, a: (water ? 0.8 : 0.7) * Math.min(1, 0.35 + k),
        });
      }
    },
    /* Kleine Staubwolke beim Bauen und Reparieren (Prompt 14): n langsame, kleine Wölkchen um g */
    puff(g, up, n, tint) {
      for (let i = 0; i < n; i++) {
        const rx = Math.random() - 0.5, ry = Math.random() - 0.5, rz = Math.random() - 0.5, sp = 0.6 + Math.random() * 1.2;
        const sh = 0.85 + Math.random() * 0.25;
        emit(soft, {
          x: g.x + rx * 1.2, y: g.y + ry * 0.8, z: g.z + rz * 1.2,
          vx: rx * sp * 2 + up.x * 0.4, vy: ry * sp * 2 + up.y * 0.4, vz: rz * sp * 2 + up.z * 0.4,
          ux: up.x * 0.15, uy: up.y * 0.15, uz: up.z * 0.15, drag: 1.4,
          life: 1.0 + Math.random() * 1.2, s0: 0.35, s1: 1.1 + Math.random() * 0.6,
          r: tint[0] * sh, g: tint[1] * sh, b: tint[2] * sh, a: 0.45,
        });
      }
    },
    /* Aufsteigende Schwaden (Prompt 17a): Bohrstaub (wenig Auftrieb, bleibt tief) oder Dampf einer Gasquelle
       (steigt, wird gross und blass). g = Welt-Punkt, rise = Auftrieb m/s, a = Deckkraft */
    plume(g, up, n, tint, rise = 0.6, a = 0.4) {
      for (let i = 0; i < n; i++) {
        const rx = Math.random() - 0.5, rz = Math.random() - 0.5, sh = 0.88 + Math.random() * 0.2, sp = 0.5 + Math.random();
        emit(soft, {
          x: g.x + rx * 0.5, y: g.y + Math.random() * 0.2, z: g.z + rz * 0.5,
          vx: rx * sp * 1.6 + up.x * rise, vy: up.y * rise + (Math.random() - 0.5) * 0.3, vz: rz * sp * 1.6 + up.z * rise,
          ux: up.x * rise * 0.4, uy: up.y * rise * 0.4, uz: up.z * rise * 0.4, drag: 0.8,
          life: 1.6 + Math.random() * 1.6 + rise, s0: 0.3, s1: 1.2 + rise * 1.4 + Math.random() * 0.8,
          r: tint[0] * sh, g: tint[1] * sh, b: tint[2] * sh, a,
        });
      }
    },
    /* Rauch aus dem Heck (p = Welt-Position, v = Tempo des Schiffs, k = Stärke 0..1) */
    smoke(dt, p, v, up, k) {
      const n = Math.min(6, Math.floor(k * 22 * dt + Math.random()));
      for (let i = 0; i < n; i++) {
        const j = () => (Math.random() - 0.5) * 1.4;
        const d = 0.12 + Math.random() * 0.1;
        emit(soft, {
          x: p.x + j() * 0.4, y: p.y + j() * 0.4, z: p.z + j() * 0.4,
          vx: v.x * 0.3 + j() + up.x * 1.2, vy: v.y * 0.3 + j() + up.y * 1.2, vz: v.z * 0.3 + j() + up.z * 1.2,
          ux: up.x * 1.4, uy: up.y * 1.4, uz: up.z * 1.4, drag: 0.9,
          life: 2.5 + Math.random() * 2, s0: 0.8, s1: 4.5 + Math.random() * 2,
          r: d, g: d, b: d * 1.05, a: 0.55 * k,
        });
      }
    },
    /* Rauchsäule über dem Wrack (Prompt 18): ein Ballen je Aufruf, steigt hoch, treibt ab und wird gross und blass */
    column(p, k) {
      const j = () => Math.random() - 0.5, d = 0.07 + Math.random() * 0.08;
      emit(soft, {
        x: p.x + j() * 0.6, y: p.y + j() * 0.3, z: p.z + j() * 0.6, vx: j() * 0.5, vy: 1.9 + Math.random() * 0.8, vz: j() * 0.5,
        ux: 0.5, uy: 1.1, uz: 0.28, drag: 0.42, life: 6 + 8 * k + Math.random() * 3, s0: 0.7, s1: 3 + 8 * k + Math.random() * 3, r: d, g: d, b: d * 1.06, a: 0.3 + 0.35 * k,
      });
    },
    /* Kurzer Funkenregen aus einem Kabelbruch oder beim Schweissen */
    sparks(g, up, n) {
      for (let i = 0; i < n; i++) {
        const v = 1.2 + Math.random() * 3.6, j = () => (Math.random() - 0.5) * v;
        emit(glow, { x: g.x, y: g.y, z: g.z, vx: j() + up.x * v * 0.5, vy: j() + up.y * v * 0.5, vz: j() + up.z * v * 0.5, ux: -up.x * 9.8, uy: -up.y * 9.8, uz: -up.z * 9.8, drag: 0.5,
          life: 0.35 + Math.random() * 0.6, s0: 0.09, s1: 0.03, r: 1, g: 0.72 + Math.random() * 0.25, b: 0.4, a: 1 });
      }
    },
    /* Harte Landung: Funken an den Aufsetzpunkten und eine Staubwolke (k = Stärke 0..1) */
    impact(g, up, k, water, tint) {
      const sparks = water ? 0 : Math.floor(10 + k * 50);
      for (let i = 0; i < sparks; i++) {
        const v = 4 + Math.random() * 12;
        const rx = Math.random() - 0.5, ry = Math.random() - 0.5, rz = Math.random() - 0.5;
        emit(glow, {
          x: g.x, y: g.y, z: g.z,
          vx: rx * v + up.x * v * 0.6, vy: ry * v + up.y * v * 0.6, vz: rz * v + up.z * v * 0.6,
          ux: -up.x * 9.8, uy: -up.y * 9.8, uz: -up.z * 9.8, drag: 0.6,
          life: 0.4 + Math.random() * 0.6, s0: 0.22, s1: 0.08, r: 1, g: 0.62 + Math.random() * 0.3, b: 0.25, a: 1,
        });
      }
      for (let i = 0; i < 18 + k * 30; i++) this.dust(1 / 60, g, up, 1, water, tint);
    },
    /* Jetpack (Prompt 11): Funken und heisser Dunst aus den Düsen, Staub am Boden, wenn man tief schwebt.
       exits = Welt-Positionen der Düsen, dir = Richtung der Flamme (Welt), v = Tempo der Figur (Welt),
       k = Stärke 0..1, ground = Bodenpunkt (Welt) oder null, up = „oben“, tint = Bodenfarbe */
    jet(dt, exits, dir, v, k, ground, up, tint) {
      if (k < 0.05) return;
      for (const e of exits) {
        const sparks = Math.floor(k * k * 26 * dt + Math.random());
        for (let i = 0; i < sparks; i++) {
          const sp = 6 + Math.random() * 6, j = () => (Math.random() - 0.5) * 2.2;
          emit(glow, {
            x: e.x, y: e.y, z: e.z,
            vx: v.x + dir.x * sp + j(), vy: v.y + dir.y * sp + j(), vz: v.z + dir.z * sp + j(),
            drag: 2.2, life: 0.18 + Math.random() * 0.22, s0: 0.07, s1: 0.02,
            r: 1, g: 0.7 + Math.random() * 0.25, b: 0.35, a: 0.9,
          });
        }
        const puffs = Math.floor(k * 12 * dt + Math.random() * 0.6);
        for (let i = 0; i < puffs; i++) {
          const sp = 2.5 + Math.random() * 2.5 * k, j = () => (Math.random() - 0.5) * 0.8;
          const d = 0.78 + Math.random() * 0.12;
          emit(soft, {
            x: e.x + dir.x * 0.5, y: e.y + dir.y * 0.5, z: e.z + dir.z * 0.5,
            vx: v.x * 0.4 + dir.x * sp + j(), vy: v.y * 0.4 + dir.y * sp + j(), vz: v.z * 0.4 + dir.z * sp + j(),
            ux: up.x * 0.8, uy: up.y * 0.8, uz: up.z * 0.8, drag: 2,
            life: 0.7 + Math.random() * 0.6, s0: 0.15, s1: 0.9 + Math.random() * 0.5,
            r: d, g: d, b: d * 1.02, a: 0.16 * k,
          });
        }
      }
      if (!ground) return;
      // Staubring unter der Figur (klein, nur bei kräftigem Schub)
      const n = Math.min(6, Math.floor(k * 40 * dt + Math.random() * 0.5));
      const ax = Math.abs(up.y) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      let ex = up.y * ax[2] - up.z * ax[1], ey = up.z * ax[0] - up.x * ax[2], ez = up.x * ax[1] - up.y * ax[0];
      const el = Math.hypot(ex, ey, ez); ex /= el; ey /= el; ez /= el;
      const fx = up.y * ez - up.z * ey, fy = up.z * ex - up.x * ez, fz = up.x * ey - up.y * ex;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        const dx = ex * c + fx * s, dy = ey * c + fy * s, dz = ez * c + fz * s;
        const sp = 2.5 + Math.random() * 3 * k, sh = 0.85 + Math.random() * 0.25;
        emit(soft, {
          x: ground.x + dx * 0.4 + up.x * 0.1, y: ground.y + dy * 0.4 + up.y * 0.1, z: ground.z + dz * 0.4 + up.z * 0.1,
          vx: dx * sp + up.x * 0.6, vy: dy * sp + up.y * 0.6, vz: dz * sp + up.z * 0.6,
          ux: up.x * 0.4, uy: up.y * 0.4, uz: up.z * 0.4, drag: 1.6,
          life: 0.8 + Math.random() * 0.7, s0: 0.3, s1: 1.3 + Math.random() * 0.6,
          r: tint[0] * sh, g: tint[1] * sh, b: tint[2] * sh, a: 0.45 * k,
        });
      }
    },
    /* cam = Kamera, h = Höhe der Zeichenfläche in Pixeln */
    update(dt, cam, h) {
      step(soft, dt); step(glow, dt);
      write(soft); write(glow);
      // Punktgrösse: Bildhöhe / (2 tan(fov/2)), damit „Grösse“ in Metern gilt
      const scale = h / (2 * Math.tan(cam.fov * Math.PI / 360));
      soft.mat.uniforms.uScale.value = glow.mat.uniforms.uScale.value = scale;
      soft.mat.uniforms.uLight.value = 0.12 + 0.88 * Math.min(1, ATMO.camDay ?? 1);
    },
    clear() { soft.list.length = 0; glow.list.length = 0; write(soft); write(glow); },
  };
}
