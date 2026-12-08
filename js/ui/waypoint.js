/* Wegpunkt auf dem Bildschirm (Prompt 09a): rechnet ein Ziel (Punkt in Zeichen-Koordinaten oder Welt-Richtung)
   in eine Bildschirm-Position um. Liegt das Ziel ausserhalb des Bildes oder hinter der Kamera, sitzt die
   Markierung am Rand (Ellipse) und zeigt als Pfeil in die Richtung, in die man drehen muss. */
import * as THREE from 'three';

const pc = new THREE.Vector3();
const EDGE = 70;          // Abstand zum Bildrand seitlich (px)
const TOP = 100, BOTTOM = 120;    // oben und unten mehr Platz (Anzeigen, Hinweis-Leiste)

/* target: { local } (Vector3, Zeichen-Koordinaten) oder { dir } (Welt-Richtung) → { x, y, off, angle } */
export function projectWaypoint(camera, target) {
  camera.updateMatrixWorld();
  if (target.local) pc.copy(target.local).applyMatrix4(camera.matrixWorldInverse);
  else pc.copy(target.dir).transformDirection(camera.matrixWorldInverse);
  const W = innerWidth, H = innerHeight;
  const ty = Math.tan(camera.fov * Math.PI / 360), tx = ty * camera.aspect;
  if (pc.z < 0) {
    const nx = pc.x / -pc.z / tx, ny = pc.y / -pc.z / ty;
    const x = (nx * 0.5 + 0.5) * W, y = (0.5 - ny * 0.5) * H;
    if (x > EDGE * 0.5 && x < W - EDGE * 0.5 && y > TOP * 0.6 && y < H - BOTTOM * 0.8) return { x, y, off: false, angle: 0 };
  }
  // Am Rand: Richtung im Kamerabild (y nach unten), auf eine Ellipse gelegt
  let dx = pc.x, dy = -pc.y;
  if (Math.hypot(dx, dy) < 1e-6) dy = 1;          // genau hinter der Kamera: unten anzeigen
  const a = Math.atan2(dy, dx);
  const rx = W / 2 - EDGE, ry = (H - TOP - BOTTOM) / 2, cy = TOP + ry;
  const c = Math.cos(a), s = Math.sin(a);
  const k = 1 / Math.sqrt((c * c) / (rx * rx) + (s * s) / (ry * ry));
  return { x: W / 2 + c * k, y: cy + s * k, off: true, angle: a * 180 / Math.PI };
}
