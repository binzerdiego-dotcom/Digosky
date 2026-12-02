/* Floating Origin – damit in grosser Entfernung nichts zittert.
   Alle Welt-Positionen werden als normale JS-Zahlen (doppelte Genauigkeit, 64 Bit) gespeichert.
   Die Grafikkarte rechnet nur mit 32 Bit; darum zeichnen wir alles relativ zu einem Ursprung,
   der der Kamera folgt. Entfernt sich die Kamera mehr als REBASE Meter, springt der Ursprung mit
   und alle verankerten Objekte werden neu gesetzt. Die Kamera ist dadurch immer nahe bei 0. */
import { bus } from './bus.js';

export const REBASE = 512;
export const origin = { x: 0, y: 0, z: 0 };
const anchored = new Map();   // Object3D → {x,y,z} Welt-Position

export function wpos(x = 0, y = 0, z = 0) { return { x, y, z }; }

/* Welt-Position → Zeichen-Position (in ein THREE.Vector3 oder ähnliches schreiben) */
export function toLocal(w, out) { out.x = w.x - origin.x; out.y = w.y - origin.y; out.z = w.z - origin.z; return out; }

/* Ruhendes Objekt an einer Welt-Position festmachen (Gelände, Felsen, Häuser …) */
export function anchor(obj, x, y, z) {
  const w = { x, y, z };
  anchored.set(obj, w);
  obj.position.set(x - origin.x, y - origin.y, z - origin.z);
  return w;
}
export function release(obj) { anchored.delete(obj); }

/* Einmal pro Bild mit der Welt-Position der Kamera aufrufen */
export function updateOrigin(focus) {
  const dx = focus.x - origin.x, dy = focus.y - origin.y, dz = focus.z - origin.z;
  if (dx * dx + dy * dy + dz * dz < REBASE * REBASE) return false;
  setOrigin(focus);
  return true;
}

export function setOrigin(p) {
  const nx = Math.round(p.x), ny = Math.round(p.y), nz = Math.round(p.z);
  const shift = { x: nx, y: ny, z: nz, dx: nx - origin.x, dy: ny - origin.y, dz: nz - origin.z };
  origin.x = nx; origin.y = ny; origin.z = nz;
  for (const [o, w] of anchored) o.position.set(w.x - origin.x, w.y - origin.y, w.z - origin.z);
  // Zuhörer (z. B. die Kamera) verschieben sich um dx/dy/dz, damit im selben Bild alles zusammenpasst
  bus.emit('originShift', shift);
}
