/* Renderer, Szene, Kamera, realistisches Licht, physikalischer Himmel mit Wolken, Umgebungslicht,
   Dunst, Nachbearbeitung (Umgebungsverdeckung, Kantenglättung) und Qualitätsstufen.
   Grafikstil: realistisch (Entscheidung Diego, 02.12.2026). */
import * as THREE from 'three';
import { bus } from '../core/bus.js';
import { origin } from '../core/origin.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const canvas = document.getElementById('game');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.55;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

export const scene = new THREE.Scene();
// Nahebene 0,2 m statt 0,1 m: doppelte Tiefengenauigkeit in der Ferne (weniger Flimmern, wo sich Flächen schneiden)
export const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 12000);
// Springt der Ursprung, springt die Kamera sofort mit (sonst rechnet z. B. das Gelände ein Bild lang mit
// einer um 512 m falschen Kamera und zeigt kurz gröbere Kacheln – sichtbares Flackern)
bus.on('originShift', (s) => { camera.position.x -= s.dx; camera.position.y -= s.dy; camera.position.z -= s.dz; });

/* ---------- Sonne und Himmel ---------- */
export const SUN_DIR = new THREE.Vector3();
const SUN = { elevation: 28, azimuth: 205 };       // Grad
SUN_DIR.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - SUN.elevation), THREE.MathUtils.degToRad(SUN.azimuth));

export const sky = new Sky();
sky.scale.setScalar(5000);
sky.frustumCulled = false;
sky.material.depthTest = false;
sky.material.depthWrite = false;
sky.renderOrder = -1000;
const su = sky.material.uniforms;
su.turbidity.value = 2.2;
su.rayleigh.value = 1.6;
su.mieCoefficient.value = 0.0025;
su.mieDirectionalG.value = 0.82;
su.cloudCoverage.value = 0.42;
su.cloudDensity.value = 0.55;
su.cloudScale.value = 0.00018;
su.cloudElevation.value = 0.55;
su.sunPosition.value.copy(SUN_DIR);
scene.add(sky);

/* Weltall: der Himmel wird mit der Flughöhe dunkel (Luft wird dünner). Eingriff in den fertigen Himmels-
   Shader von three.js über onBeforeCompile, die Datei selbst bleibt unverändert.
   Das richtige Atmosphären-Leuchten von aussen kommt mit dem Planeten-Prompt 05b. */
const spaceMix = { value: 0 };
sky.material.onBeforeCompile = (sh) => {
  sh.uniforms.uSpace = spaceMix;
  sh.fragmentShader = sh.fragmentShader
    .replace('void main() {', 'uniform float uSpace; void main() {')
    .replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( mix( texColor, vec3( 0.004, 0.006, 0.014 ), uSpace ), 1.0 );');
};

/* Dunst in der Ferne (Luftperspektive): Farbe des Himmels am Horizont */
export const FOG_COLOR = new THREE.Color(0xa9bfd6);
scene.fog = new THREE.FogExp2(FOG_COLOR, 0.00022);

/* Licht: Sonne (warm, Schatten), Umgebungslicht kommt aus dem Himmel (IBL) */
export const sun = new THREE.DirectionalLight(0xfff1dc, 3.4);
sun.castShadow = true;
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.05;
sun.shadow.radius = 3;
scene.add(sun, sun.target);
export const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5a6b3a, 0.35);   // leichtes Füllicht vom Boden
scene.add(hemi);

/* Umgebungslicht aus dem Himmel berechnen (nur neu, wenn sich der Himmel ändert) */
const pmrem = new THREE.PMREMGenerator(renderer);
let envRT = null;
export function updateEnvironment() {
  const s = new THREE.Scene();
  const sk = new Sky();
  sk.scale.setScalar(1000);
  for (const k in su) if (sk.material.uniforms[k]) sk.material.uniforms[k].value = su[k].value?.clone ? su[k].value.clone() : su[k].value;
  sk.material.uniforms.showSunDisc.value = 0;
  s.add(sk);
  const old = envRT;
  envRT = pmrem.fromScene(s, 0, 0.1, 2000);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.6;
  old?.dispose();
  sk.geometry.dispose(); sk.material.dispose();
}
updateEnvironment();

/* ---------- Qualitätsstufen ---------- */
export const QUALITY = {
  niedrig: { label: 'Niedrig', pr: 1, shadow: 1024, shadowArea: 70, post: false, ao: false, grass: 0.35, terrainK: 1.6, terrainLevels: 14, terrainTiles: 150 },
  mittel: { label: 'Mittel', pr: 1, shadow: 2048, shadowArea: 90, post: false, ao: false, grass: 0.6, terrainK: 1.8, terrainLevels: 15, terrainTiles: 200 },
  hoch: { label: 'Hoch', pr: 1, shadow: 2048, shadowArea: 110, post: false, ao: false, grass: 0.85, terrainK: 2.0, terrainLevels: 16, terrainTiles: 260 },
  ultra: { label: 'Ultra', pr: 2, shadow: 4096, shadowArea: 130, post: true, ao: true, grass: 1, terrainK: 2.4, terrainLevels: 16, terrainTiles: 380 },
};
export const QUALITY_ORDER = ['niedrig', 'mittel', 'hoch', 'ultra'];
export let quality = QUALITY.hoch;
export let qualityName = 'hoch';

/* Nachbearbeitung nur, wenn es einen Effekt gibt (Umgebungsverdeckung auf Ultra). Ohne Effekt zeichnet der
   Renderer direkt mit Kantenglättung – ein leerer Composer kostet auf Laptop-Grafik sonst viele Millisekunden. */
let composer = null, gtao = null;
function buildComposer() {
  composer?.dispose();
  composer = null; gtao = null;
  if (!quality.post) return;
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  if (quality.ao) {
    gtao = new GTAOPass(scene, camera, size.x, size.y);
    gtao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.4, thickness: 1.5, scale: 1.1, samples: 12 });
    gtao.blendIntensity = 0.85;
    // Blatt-Karten (Alpha-Test) würde GTAO als volle Rechtecke sehen → Objekte mit userData.noAO auslassen
    const baseHide = gtao._overrideVisibility.bind(gtao);
    gtao._overrideVisibility = () => {
      baseHide();
      scene.traverse((o) => { if (o.userData.noAO && o.visible) { o.visible = false; gtao._visibilityCache.push(o); } });
    };
    composer.addPass(gtao);
  }
  // Kein Bloom: der helle Himmel würde sonst als Schleier über die ganze Landschaft streuen
  composer.addPass(new OutputPass());
}

export function setQuality(name) {
  if (!QUALITY[name]) name = 'hoch';
  quality = QUALITY[name]; qualityName = name;
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality.pr));
  sun.shadow.mapSize.set(quality.shadow, quality.shadow);
  sun.shadow.map?.dispose(); sun.shadow.map = null;
  const c = sun.shadow.camera, a = quality.shadowArea;
  c.left = -a; c.right = a; c.top = a; c.bottom = -a; c.near = 1; c.far = 900; c.updateProjectionMatrix();
  resize();
}

/* Pro Bild: Himmel und Schattenkamera an die Kamera hängen (alles in Zeichen-Koordinaten).
   Die Schattenkamera rastet auf Texel-Schritte ein, damit Schattenkanten beim Laufen nicht flimmern. */
const tmp = new THREE.Vector3(), lightRot = new THREE.Matrix4(), lightInv = new THREE.Matrix4();
lightRot.lookAt(new THREE.Vector3(), SUN_DIR.clone().negate(), new THREE.Vector3(0, 1, 0));
lightInv.copy(lightRot).invert();
export function followCamera(focusLocal) {
  sky.position.copy(camera.position);
  // Einrasten in WELT-Koordinaten: sonst verschiebt jeder Sprung des Ursprungs das Schatten-Raster um einen
  // Bruchteil eines Texels und alle Schattenkanten zucken kurz (JS rechnet hier mit 64 Bit, das reicht)
  const texel = (quality.shadowArea * 2) / quality.shadow;
  tmp.set(focusLocal.x + origin.x, focusLocal.y + origin.y, focusLocal.z + origin.z).applyMatrix4(lightInv);
  tmp.x = Math.round(tmp.x / texel) * texel; tmp.y = Math.round(tmp.y / texel) * texel;
  tmp.applyMatrix4(lightRot);
  tmp.x -= origin.x; tmp.y -= origin.y; tmp.z -= origin.z;
  sun.target.position.copy(tmp);
  sun.position.copy(tmp).addScaledVector(SUN_DIR, 400);
}

export function setCloudTime(t) { su.time.value = t; }

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  applyView();
  buildComposer();
}

/* Sichtfeld (Grad, senkrecht) aus den Einstellungen */
export function setFov(deg) { camera.fov = deg; applyView(); }

/* Bildausschnitt seitlich verschieben (Anteil der Breite): im Hauptmenü steht die Szene rechts neben den Knöpfen */
let viewShift = 0;
export function setViewShift(f) { if (f !== viewShift) { viewShift = f; applyView(); } }
function applyView() {
  const w = innerWidth, h = innerHeight;
  if (viewShift) camera.setViewOffset(w, h, -w * viewShift, 0, w, h);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
setQuality('hoch');

/* Sichtweite an die Flughöhe anpassen (Prompt 05a: vom Orbit bis zum Boden ohne Ladebild).
   Nah am Boden: Nahebene 0,2 m, Dunst wie gewohnt. Weit oben: Fernebene bis über den Horizont des Planeten,
   Nahebene etwas weiter weg (genauere Tiefe), Dunst dünner (man schaut durch weniger Luft). */
let viewKey = '';
export function setAltitude(alt, horizon) {
  const a = Math.max(0, alt);
  const near = Math.min(3, Math.max(0.2, a * 0.002));
  const far = Math.max(12000, horizon * 1.1 + 15000);
  scene.fog.density = 0.00022 / (1 + a / 800);
  const t = Math.min(1, Math.max(0, (a - 15000) / 85000));     // ab 15 km dunkler, ab 100 km Weltall
  spaceMix.value = t * t * (3 - 2 * t);
  const key = near.toPrecision(2) + '/' + far.toPrecision(2);
  if (key === viewKey) return;
  viewKey = key;
  camera.near = near; camera.far = far;
  camera.updateProjectionMatrix();
}

export function render() {
  if (composer) composer.render(); else renderer.render(scene, camera);
}
