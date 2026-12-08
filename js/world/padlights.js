/* Leitlichter an Landeplätzen (Prompt 09b): Lampen rund ums Landefeld, eine Anflug-Linie mit Lauflicht
   und ein schwacher Leitstrahl nach oben, den man aus der Ferne sieht.
   Liefert eine Gruppe mit Mitte des Feldes bei (0, 0, 0), „oben“ = +Y; wer sie benutzt, stellt sie hin
   (Station: Kind der Station, Aussenposten: am Floating Origin verankert).
   Zustände: ruhig (niemand fliegt), Anflug (Spieler fliegt in der Nähe: Ring pulsiert grün, Lauflicht
   zum Feld), belegt (Schiff steht auf dem Feld: Ring ruhig grün). Ein Zeichenaufruf je Teil (Instanzen). */
import * as THREE from 'three';
import { MAT } from '../render/materials.js';
import { softCylinder } from '../render/shapes.js';
import { ATMO } from '../render/atmosphere.js';

const BEAM_H = 260;

const BEAM_VERT = /* glsl */`
  varying float vY;
  varying float vRim;
  void main() {
    vY = position.y / ${BEAM_H.toFixed(1)};
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * normal);
    vRim = abs(dot(n, normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
  }`;
const BEAM_FRAG = /* glsl */`
  varying float vY;
  varying float vRim;
  uniform float uOn, uTime;
  uniform vec3 uCol;
  void main() {
    // unten kräftig, nach oben auslaufend; Mitte heller als der Rand; langsames Pulsieren nach oben
    float fall = pow(1.0 - vY, 2.2);
    float pulse = 0.75 + 0.25 * sin(vY * 18.0 - uTime * 3.0);
    float a = fall * vRim * vRim * pulse * uOn * 0.32;
    gl_FragColor = vec4(uCol * a, a);
  }`;

/* opts: ring = [[x, z], …] Lampen um das Feld, approach = [[x, z], …] Anflug-Linie (vom Feld weg nach aussen) */
export function createPadLights(opts) {
  const ring = opts.ring || [], approach = opts.approach || [];
  const all = [...ring, ...approach];
  const g = new THREE.Group();
  const dummy = new THREE.Object3D();

  // Gehäuse (dunkles Metall) und Glaskuppel (leuchtet in der Farbe des Zustands)
  const house = new THREE.InstancedMesh(softCylinder(0.16, 0.08, 0.03, 14), MAT.dark(), all.length);
  const lensGeo = new THREE.SphereGeometry(0.11, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const lens = new THREE.InstancedMesh(lensGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), all.length);
  all.forEach(([x, z], i) => {
    dummy.position.set(x, 0.04, z); dummy.updateMatrix(); house.setMatrixAt(i, dummy.matrix);
    dummy.position.y = 0.08; dummy.updateMatrix(); lens.setMatrixAt(i, dummy.matrix);
    lens.setColorAt(i, new THREE.Color(0, 0, 0));
  });
  house.receiveShadow = true; house.castShadow = false; lens.castShadow = false;
  g.add(house, lens);

  // Lichthof um jede Lampe (additive Punkte, Grösse in Metern)
  const hp = new Float32Array(all.length * 3), hc = new Float32Array(all.length * 3);
  all.forEach(([x, z], i) => { hp[i * 3] = x; hp[i * 3 + 1] = 0.2; hp[i * 3 + 2] = z; });
  const hgeo = new THREE.BufferGeometry();
  hgeo.setAttribute('position', new THREE.BufferAttribute(hp, 3));
  hgeo.setAttribute('color', new THREE.BufferAttribute(hc, 3));
  const halo = new THREE.Points(hgeo, new THREE.PointsMaterial({
    size: 1.1, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, map: haloTexture(), toneMapped: false,
  }));
  halo.frustumCulled = false;
  g.add(halo);

  // Leitstrahl
  const beamMat = new THREE.ShaderMaterial({
    vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uOn: { value: 0 }, uTime: { value: 0 }, uCol: { value: new THREE.Color(0.55, 1, 0.7) } },
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 1.2, BEAM_H, 24, 1, true).translate(0, BEAM_H / 2, 0), beamMat);
  beam.frustumCulled = false; beam.renderOrder = 4; beam.visible = false;
  g.add(beam);

  const col = new THREE.Color(), lensCol = new THREE.Color();
  const GREEN = new THREE.Color(0.35, 1, 0.55), AMBER = new THREE.Color(1, 0.62, 0.2), WHITE = new THREE.Color(1, 0.97, 0.9);
  const IDLE = new THREE.Color(0.45, 0.62, 0.8);
  let t = 0, beamOn = 0;

  let haloK = 1;
  function setLamp(i, c, k) {
    col.copy(c).multiplyScalar(k);
    lens.setColorAt(i, lensCol.setRGB(Math.max(0.08, col.r), Math.max(0.08, col.g), Math.max(0.08, col.b)));
    hc[i * 3] = col.r * haloK; hc[i * 3 + 1] = col.g * haloK; hc[i * 3 + 2] = col.b * haloK;
  }

  return {
    group: g,
    /* mode: 'idle' | 'approach' | 'occupied'; dist = Abstand des Schiffs (m) für den Leitstrahl */
    update(dt, mode, dist = Infinity) {
      t += dt;
      // Lichthöfe: nachts kräftig, am Tag nur ein Schimmer
      haloK = 0.3 + 0.7 * (1 - Math.min(1, ATMO.camDay ?? 1));
      const pulse = 0.65 + 0.35 * Math.sin(t * 4);
      ring.forEach((_, i) => {
        if (mode === 'approach') setLamp(i, i % 2 ? GREEN : AMBER, i % 2 ? pulse : 1 - pulse * 0.6);
        else if (mode === 'occupied') setLamp(i, GREEN, 0.75);
        else setLamp(i, IDLE, 0.45);
      });
      // Lauflicht: ein heller Blitz wandert die Linie entlang zum Feld (aussen → innen)
      const n = approach.length, run = (t * 7) % (n + 3);
      approach.forEach((_, j) => {
        const i = ring.length + j, pos = n - 1 - j;
        const k = mode === 'approach' ? Math.max(0.12, 1 - Math.abs(run - pos) * 0.9) : mode === 'occupied' ? 0.12 : 0.18;
        setLamp(i, WHITE, k);
      });
      lens.instanceColor.needsUpdate = true;
      hgeo.attributes.color.needsUpdate = true;
      // Leitstrahl nur im Anflug und nicht direkt darüber (sonst steht man im Licht)
      const want = mode === 'approach' ? Math.min(1, Math.max(0, (dist - 60) / 200)) : 0;
      beamOn += (want - beamOn) * Math.min(1, dt * 2);
      beam.visible = beamOn > 0.01;
      beamMat.uniforms.uOn.value = beamOn;
      beamMat.uniforms.uTime.value = t;
    },
    dispose() {
      house.geometry.dispose(); lensGeo.dispose(); lens.material.dispose();
      hgeo.dispose(); halo.material.dispose();       // Lichthof-Textur teilen sich alle Felder
      beam.geometry.dispose(); beamMat.dispose();
    },
  };
}

/* Weicher runder Lichtfleck für die Lichthöfe */
let haloTex = null;
function haloTexture() {
  if (haloTex) return haloTex;
  const S = 64, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), gr = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, S, S);
  haloTex = new THREE.CanvasTexture(c);
  return haloTex;
}

/* Lampen im Kreis (Radius r, n Stück) */
export function circleLamps(r, n) {
  return Array.from({ length: n }, (_, i) => [Math.cos(i / n * Math.PI * 2) * r, Math.sin(i / n * Math.PI * 2) * r]);
}
/* Lampen am Rand eines Quadrats (halbe Seite h, je Seite n Abstände) */
export function squareLamps(h, n) {
  const out = [];
  for (let s = 0; s < 4; s++) for (let i = 0; i < n; i++) {
    const u = -h + (2 * h * i) / n;
    const p = [[u, -h], [h, u], [-u, h], [-h, -u]][s];
    out.push(p);
  }
  return out;
}
