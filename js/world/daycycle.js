/* Tag und Nacht (Prompt 06a): Uhrzeit der Welt, Richtung der Sonne und Drehung des Himmels.
   Mond, Nachbarplaneten, Kometen und Gürtel stehen seit Prompt 08 dort, wo ihre Bahnen sie hinführen
   (js/world/skybodies.js setzt moonDir, moonPhase und moonLight).
   Die Welt-Koordinaten bleiben fest (der Planet dreht sich nicht wirklich). Stattdessen dreht sich der ganze
   Himmel einmal am Tag um die Planetenachse – für alle auf dem Boden sieht das genau gleich aus.
   „Himmelsrahmen“ = fest zu den Sternen. Welt-Richtung = Drehung(Tageszeit) × Himmelsrichtung.
   Zeit-Zahl `day`: Tage seit Beginn, der Bruchteil ist die Sonnenzeit am Startpunkt (0,5 = Mittag). */
import * as THREE from 'three';
import { PLANET_AXIS } from './planetshape.js';

export const DAY_SECONDS = 24 * 60;     // ein Tag dauert 24 Minuten (eine Spielstunde = eine Minute)
const NIGHT_SPEED = 2.2;                // nachts läuft die Zeit schneller (Nächte sind schön, aber kürzer)
const DECLINATION = THREE.MathUtils.degToRad(14);   // Sonne steht etwas nördlich vom Äquator (Sommer)

const A = new THREE.Vector3(...PLANET_AXIS);
// Mittagslinie des Startpunkts (dort ist „oben“ +Y) und Osten
const M = new THREE.Vector3(0, 1, 0).addScaledVector(A, -A.y).normalize();
const E = new THREE.Vector3().crossVectors(A, M).normalize();
const tmpQ = new THREE.Quaternion();

/* Richtung im Himmelsrahmen: Winkel nach Osten (Grad oder Bogenmass) und Höhe über dem Äquator */
function celestial(angle, lat, out) {
  out.copy(M).multiplyScalar(Math.cos(angle) * Math.cos(lat)).addScaledVector(E, Math.sin(angle) * Math.cos(lat)).addScaledVector(A, Math.sin(lat));
  return out;
}
/* Sonne im Himmelsrahmen und Nordpol der Bahnebene (Ekliptik): die Sonne steht DECLINATION über dem Äquator */
export const SUN_SKY = celestial(0, DECLINATION, new THREE.Vector3());
export const ECLIPTIC_N = new THREE.Vector3().copy(M).multiplyScalar(-Math.sin(DECLINATION)).addScaledVector(A, Math.cos(DECLINATION));

export function createDayCycle() {
  const c = {
    day: 0.36,                          // Morgen (ca. 8:40)
    rot: new THREE.Quaternion(),        // Himmelsrahmen → Welt
    toSky: new THREE.Matrix3(),         // Welt → Himmelsrahmen (für die Sterne im Shader)
    sunDir: new THREE.Vector3(),
    moonDir: new THREE.Vector3(),
    moonPhase: 0,                       // beleuchteter Anteil des hellsten Begleiters am Himmel 0..1 (skybodies.js)
    moonLight: 1,                       // wie hell er die Nacht macht (Luna von der Erde = 1)
  };
  const sun0 = SUN_SKY;
  const m4 = new THREE.Matrix4();

  c.update = () => {
    // Himmel dreht sich nach Westen: morgens steht die Sonne im Osten
    c.rot.setFromAxisAngle(A, -2 * Math.PI * (c.day - 0.5));
    c.toSky.setFromMatrix4(m4.makeRotationFromQuaternion(tmpQ.copy(c.rot).invert()));
    c.sunDir.copy(sun0).applyQuaternion(c.rot);
  };

  /* Zeit weiterlaufen lassen; nachts (Sonne am Ort unter dem Horizont) schneller */
  c.advance = (dt, up) => {
    const mu = up ? up.dot(c.sunDir) : 1;
    const speed = 1 + (NIGHT_SPEED - 1) * THREE.MathUtils.smoothstep(-mu, 0.02, 0.2);
    c.day += dt * speed / DAY_SECONDS;
    c.update();
  };
  c.set = (day) => { c.day = Number.isFinite(day) ? day : 0.36; c.update(); };

  /* Ortszeit in Stunden (0–24) an einer Stelle des Planeten (up = „oben“ dort) */
  c.hourAt = (up) => {
    const u = new THREE.Vector3().copy(up).addScaledVector(A, -A.dot(up));
    const s = new THREE.Vector3().copy(c.sunDir).addScaledVector(A, -A.dot(c.sunDir));
    const h = Math.atan2(A.dot(new THREE.Vector3().crossVectors(u, s)), u.dot(s));   // > 0: Sonne noch im Osten
    return (((12 - h / (2 * Math.PI) * 24) % 24) + 24) % 24;
  };
  c.clockAt = (up) => {
    const h = c.hourAt(up), m = Math.floor((h % 1) * 60);
    return String(Math.floor(h)).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  };
  /* Bruchteil des Tages so setzen, dass am Ort `up` die Uhr `hour` zeigt (für das Hauptmenü und Tests) */
  c.setHourAt = (up, hour) => {
    c.update();
    let diff = (hour - c.hourAt(up)) / 24;
    diff -= Math.round(diff);
    c.day += diff;
    c.update();
  };
  c.update();
  return c;
}
