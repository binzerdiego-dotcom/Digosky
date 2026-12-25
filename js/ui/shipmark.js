/* Markierung am Schiff, das man anfunken kann (Prompt 21): vier Ecken um das Schiff, daneben Name, Art, Entfernung und Taste.
   Im Gespräch bleibt nur der feine Rahmen. */
import { toLocal } from '../core/origin.js';
import * as THREE from 'three';

const el = document.getElementById('hud-hail'), $ = (id) => document.getElementById(id), p = new THREE.Vector3(), q = new THREE.Vector3();
let shown = '', size = 60, alpha = 0, cur = null;

/* a = Schiff aus js/traffic/traffic.js oder null, o = { key (Taste), talk (im Gespräch) } */
export function shipMark(a, camera, dt, o = {}) {
  if (a) cur = a;
  alpha += ((a ? 1 : 0) - alpha) * Math.min(1, dt * 9 + (dt ? 0 : 1));
  if (alpha < 0.02 || !cur) { if (!el.hidden) el.hidden = true; cur = null; return; }
  toLocal(cur.p, p); camera.updateMatrixWorld(); q.copy(p).applyMatrix4(camera.matrixWorldInverse);
  if (q.z > -1) { el.hidden = true; return; }
  const d = -q.z, H = innerHeight, k = H / 2 / Math.tan(camera.fov * Math.PI / 360) / d, x = innerWidth / 2 + q.x * k, y = H / 2 - q.y * k;
  size += (Math.max(34, Math.min(H * 0.62, cur.S.r * 2.1 * k)) - size) * Math.min(1, dt * 12 + (el.hidden ? 1 : 0));
  el.hidden = false; el.style.opacity = alpha.toFixed(2);
  el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  el.style.setProperty('--s', size.toFixed(1) + 'px'); el.classList.toggle('talk', !!o.talk); el.classList.toggle('left', x > innerWidth * (el.classList.contains('left') ? 0.5 : 0.56));       // Schild links, wenn rechts der Funk steht
  const D = cur.d < 1000 ? Math.round(cur.d / 5) * 5 + ' m' : (cur.d / 1000).toFixed(1).replace('.', ',') + ' km', key = [cur.ship.name, cur.S.name, D, o.key].join('|');
  if (key === shown) return;
  shown = key;
  $('ha-name').textContent = cur.S.low ? cur.S.name : `„${cur.ship.name}“`; $('ha-sub').textContent = (cur.S.low ? '' : cur.S.name + ' · ') + D; $('ha-key').textContent = o.key || '';
}
export function hideShipMark() { alpha = 0; cur = null; el.hidden = true; }
