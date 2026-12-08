/* Gasfontänen auf einem Kometen (Prompt 08): Nahe an der Sonne verdampft Eis unter der Kruste und schiesst in
   schmalen Fontänen aus dem Boden – Gas und Staub, von der Sonne beleuchtet, die sich nach oben auffächern und
   verblassen. Wie stark, sagt die Aktivität des Kometen (0 = weit draussen, ruhig; 1 = nahe der Sonne).
   Die Quellen liegen fest (aus dem Seed des Kometen) in 0,3–3 km Umkreis um den Startpunkt.
   Ein Points-Objekt für alle Fontänen, am Feld verankert (Floating Origin), additiv gezeichnet. */
import * as THREE from 'three';
import { anchor, release } from '../core/origin.js';
import { rng, mixSeed } from '../core/rng.js';

const JETS = 7, PER_JET = 420;

function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createCometJets(scene) {
  const N = JETS * PER_JET;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const mat = new THREE.PointsMaterial({
    size: 170, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: true,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  scene.add(points);

  // je Fontäne: Fusspunkt (relativ zum Anker), Achse, Geschwindigkeit, Breite; je Teilchen: Alter, Lebensdauer, Querrichtung
  let jets = [];
  const age = new Float32Array(N), life = new Float32Array(N), side = new Float32Array(N * 3), speedK = new Float32Array(N);
  let level = 0;

  return {
    /* terrain: aktuelles Gelände; on: steht man auf einem Kometen? seed: Seed des Geländes */
    setHost(terrain, on, seed) {
      release(points);
      points.visible = false;
      jets = [];
      if (!on || !terrain) return;
      const R = terrain.radius, shape = terrain.shape, r = rng(mixSeed(seed, 880));
      const h0 = shape.ground(0, 1, 0);
      const ax = 0, ay = h0, az = 0;           // Anker: Boden am Startpunkt (Welt: Mittelpunkt liegt bei (0, −R, 0))
      anchor(points, ax, ay, az);
      for (let j = 0; j < JETS; j++) {
        const a = r() * Math.PI * 2, dist = (350 + r() * 2600) / R;
        const d = new THREE.Vector3(Math.sin(dist) * Math.cos(a), Math.cos(dist), Math.sin(dist) * Math.sin(a)).normalize();
        const h = shape.ground(d.x, d.y, d.z);
        const base = d.clone().multiplyScalar(R + h - 3).sub(new THREE.Vector3(0, R, 0)).sub(new THREE.Vector3(ax, ay, az));
        const axis = d.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.5)).normalize();
        // zwei Querrichtungen zur Achse
        const t1 = new THREE.Vector3(1, 0, 0).cross(axis).normalize(), t2 = new THREE.Vector3().crossVectors(axis, t1);
        jets.push({ base, axis, t1, t2, speed: 45 + r() * 70, width: 0.07 + r() * 0.14, strength: 0.5 + r() * 0.5 });
      }
      for (let i = 0; i < N; i++) {
        life[i] = 10 + r() * 12; age[i] = r() * life[i]; speedK[i] = 0.7 + r() * 0.6;
        const s = r() * Math.PI * 2, w = Math.sqrt(r());
        side[i * 3] = Math.cos(s) * w; side[i * 3 + 1] = Math.sin(s) * w; side[i * 3 + 2] = r();
      }
      points.visible = true;
    },
    /* activity: 0…1 aus der Bahn; dt: Spielzeit (0 in der Pause) */
    update(dt, activity) {
      if (!jets.length) return;
      level += (activity - level) * Math.min(1, dt * 0.5 + (level === 0 ? 1 : 0));
      points.visible = level > 0.02;
      if (!points.visible) return;
      for (let j = 0; j < JETS; j++) {
        const J = jets[j], k = J.strength * level;
        for (let p = 0; p < PER_JET; p++) {
          const i = j * PER_JET + p;
          age[i] += dt;
          if (age[i] > life[i]) age[i] -= life[i];
          const t = age[i], u = t / life[i];
          const along = J.speed * speedK[i] * t;
          const spread = along * J.width * (0.3 + u) ;
          const sx = side[i * 3] * spread, sy = side[i * 3 + 1] * spread;
          pos[i * 3] = J.base.x + J.axis.x * along + J.t1.x * sx + J.t2.x * sy;
          pos[i * 3 + 1] = J.base.y + J.axis.y * along + J.t1.y * sx + J.t2.y * sy;
          pos[i * 3 + 2] = J.base.z + J.axis.z * along + J.t1.z * sx + J.t2.z * sy;
          // hell am Austritt, dann verblassend; Gas bläulich, Staub (side z) wärmer
          const f = k * (1 - u) * (1 - u) * Math.min(1, t * 2) * 0.6, warm = side[i * 3 + 2] * 0.25;
          col[i * 3] = f * (0.78 + warm); col[i * 3 + 1] = f * (0.86 + warm * 0.6); col[i * 3 + 2] = f;
        }
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
  };
}
