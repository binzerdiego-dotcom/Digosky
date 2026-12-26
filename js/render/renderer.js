/* Renderer, Szene, Kamera, realistisches Licht, Himmel und Atmosphäre (js/render/atmosphere.js), Tag und Nacht,
   Umgebungslicht, Nachbearbeitung (Umgebungsverdeckung, Kantenglättung) und Qualitätsstufen.
   Grafikstil: realistisch (Entscheidung Diego, 02.12.2026). */
import * as THREE from 'three';
import { bus } from '../core/bus.js';
import { origin } from '../core/origin.js';
import { ATMO, SKYB, createSky, lightTransmittance, dayLight, cloudShade } from './atmosphere.js';
import { createClouds } from './clouds.js';
import { createFlare } from './flare.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const canvas = document.getElementById('game');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.33;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

export const scene = new THREE.Scene();
// Nahebene 0,2 m statt 0,1 m: doppelte Tiefengenauigkeit in der Ferne (weniger Flimmern, wo sich Flächen schneiden)
export const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 12000);
// Springt der Ursprung, springt die Kamera sofort mit (sonst rechnet z. B. das Gelände ein Bild lang mit
// einer um 512 m falschen Kamera und zeigt kurz gröbere Kacheln – sichtbares Flackern)
bus.on('originShift', (s) => { camera.position.x -= s.dx; camera.position.y -= s.dy; camera.position.z -= s.dz; });

/* ---------- Himmel, Sonne, Mond ----------
   Der Himmel ist eine Kugel um die Kamera mit dem Atmosphären-Shader. Die Luftperspektive für alle anderen
   Materialien hängt am Nebel von three.js (USE_FOG): scene.fog muss gesetzt bleiben, seine Werte zählen nicht. */
const skyObj = createSky();
export const sky = skyObj.mesh;
scene.add(sky);
scene.fog = new THREE.FogExp2(0xffffff, 0);
const clouds = createClouds(scene);
/* Sonne: Blendung und Lens Flare (Prompt 08). Die Sichtbarkeit (Gelände vor der Sonne) prüft das Spiel (setSunVisible). */
const flare = createFlare();
let sunVisTarget = 1, sunVis = 0;
export function setSunVisible(v) { sunVisTarget = v; }
const flareTint = new THREE.Color(), camDir = new THREE.Vector3(), sunScreen = new THREE.Vector3();
/* Blitz (Gewitter): kurzes, helles Füllicht über allem, 0..1 (setzt js/world/weather.js) */
let flash = 0;
export function setFlash(v) { flash = v; ATMO.cloudW.w = v * 2.2; }

/* Hauptlicht: tagsüber die Sonne, nachts der Mond (gleiche Lampe, damit es nur eine Schattenkarte gibt) */
/* Stärke passt zur Sonne im Atmosphären-Shader: Boden und Luft sind gleich hell beleuchtet (sonst wirkt das Land aus dem All
   blass unter einem zu hellen Dunst). Belichtung entsprechend niedriger. */
const SUN_LIGHT = 6.5;
export const sun = new THREE.DirectionalLight(0xfff1dc, SUN_LIGHT);
sun.castShadow = true;
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.05;
sun.shadow.radius = 3;
scene.add(sun, sun.target);
export const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5a6b3a, 0.35);   // leichtes Füllicht vom Boden
scene.add(hemi);
const SUN_TINT = new THREE.Color(1.0, 0.95, 0.88), MOON_TINT = new THREE.Color(0.6, 0.72, 1.0);
const tmpC = new THREE.Color();
const HEMI_NIGHT = new THREE.Color(0x40598f);      // Tagesfarbe: hemiDay (setAir)

/* Umgebungslicht aus dem Himmel berechnen (nur neu, wenn sich der Himmel merklich ändert) */
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.add(skyObj.envMesh);
let envRT = null;
function updateEnvironment() {
  const old = envRT;
  envRT = pmrem.fromScene(envScene, 0, 0.1, 2000);
  scene.environment = envRT.texture;
  // Stärke setzt updateSky (0,75 bei klarem Himmel: sonst bleicht das blaue Himmelslicht warme Farben zu Grau aus)
  old?.dispose();
}

/* Planet, um den die Luft liegt (Welt-Koordinaten der Mitte, Radius in m, Drehachse = Ebene der Ringe) */
const planetW = { x: 0, y: 0, z: 0 };
export function setPlanet(center, radius, axis) {
  if (axis) ATMO.axis.set(axis[0], axis[1], axis[2]).normalize();
  planetW.x = center.x; planetW.y = center.y; planetW.z = center.z;
  ATMO.radius = radius;
  ATMO.top = radius + 80000;
  shade = -1;                    // Wolkenschatten am neuen Ort sofort messen, nicht langsam nachführen
}
/* Luft des Planeten (05c, Profil aus js/world/planettypes.js): Farbe der Streuung (Himmelsfarbe), Dunst, Dichte,
   Wolkenfarbe; ohne Luft schwarzer Himmel und kaum Füllicht. Das Füllicht vom Boden nimmt die Bodenfarbe an. */
let airDensity = 1;
const hemiDay = new THREE.Color(0xcfe3ff);
export function setAir(profile) {
  // Ritzen zwischen Gelände-Kacheln: auf trockenen Welten Erde statt Meer
  SKYB.soil.value.set(...(profile.colors && profile.liquid !== 'water' ? profile.colors.dirt.map((c) => c * 0.42) : [0.045, 0.06, 0.07]));
  const a = profile.air;
  ATMO.betaR.set(a.betaR[0], a.betaR[1], a.betaR[2]);
  ATMO.betaM = a.betaM;
  airDensity = a.density;
  ATMO.cloudCol.set(...profile.cloudCol);
  if (profile.earth || !a.density) hemiDay.set(0xcfe3ff);
  else { const m = Math.max(...a.betaR); hemiDay.setRGB(0.5 + 0.5 * a.betaR[0] / m, 0.5 + 0.5 * a.betaR[1] / m, 0.5 + 0.5 * a.betaR[2] / m); }
  const cov = profile.colors?.cover;
  if (cov) hemi.groundColor.setRGB(cov[0] * 2.4, cov[1] * 2.4, cov[2] * 2.4); else hemi.groundColor.set(0x5a6b3a);
  envFirst = true;
}
/* Ringe des Planeten (Radien in m); 0 = keine */
export function setRings(inner, outer, opacity = 0.8) { ATMO.ring.set(inner, outer, opacity, inner > 0 ? 1 : 0); }

/* ---------- Qualitätsstufen ----------
   npc: [volle Figuren, Figuren mit vollem oder mittlerem Modell], der Rest ist fern (js/npc/crowd.js) */
export const QUALITY = {
  niedrig: { clouds: 0.25, label: 'Niedrig', pr: 1, shadow: 1024, shadowArea: 70, post: false, ao: false, grass: 0.35, terrainK: 1.6, terrainLevels: 14, terrainTiles: 150, npc: [3, 14] },
  mittel: { clouds: 0.33, label: 'Mittel', pr: 1, shadow: 2048, shadowArea: 90, post: false, ao: false, grass: 0.6, terrainK: 1.8, terrainLevels: 15, terrainTiles: 200, npc: [6, 22] },
  hoch: { clouds: 0.42, label: 'Hoch', pr: 1, shadow: 2048, shadowArea: 110, post: false, ao: false, grass: 0.85, terrainK: 2.0, terrainLevels: 16, terrainTiles: 260, npc: [9, 34] },
  ultra: { clouds: 0.5, label: 'Ultra', pr: 2, shadow: 4096, shadowArea: 130, post: true, ao: true, grass: 1, terrainK: 2.4, terrainLevels: 16, terrainTiles: 380, npc: [14, 52] },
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
  clouds.setScale(quality.clouds);
  sun.shadow.mapSize.set(quality.shadow, quality.shadow);
  sun.shadow.map?.dispose(); sun.shadow.map = null;
  const c = sun.shadow.camera, a = quality.shadowArea;
  c.left = -a; c.right = a; c.top = a; c.bottom = -a; c.near = 1; c.far = 900; c.updateProjectionMatrix();
  resize();
}

/* ---------- Pro Bild: Himmel, Licht und Schattenkamera ----------
   Die Schattenkamera blickt in Richtung des Hauptlichts und rastet auf Texel-Schritte ein, damit Schattenkanten
   beim Laufen nicht flimmern. Die Lichtrichtung wird nur in kleinen Stufen nachgeführt (die Sonne wandert ständig). */
const tmp = new THREE.Vector3(), lightRot = new THREE.Matrix4(), lightInv = new THREE.Matrix4();
export const KEY_DIR = new THREE.Vector3();               // Richtung zum Hauptlicht (Sonne oder Mond), wird im ersten Bild gesetzt
const localUp = new THREE.Vector3(0, 1, 0), camUp = new THREE.Vector3(), sunT = new THREE.Vector3(), moonT = new THREE.Vector3();
const envSun = new THREE.Vector3(), envMoon = new THREE.Vector3(), envUp = new THREE.Vector3();
let envAlt = -1, envTimer = 0, envFirst = true;

/* „Oben“ am Ort des Spielers (für das Füllicht vom Boden) */
export function setLocalUp(up) { localUp.copy(up).normalize(); hemi.position.copy(localUp); }

function setKeyDir(dir) {
  if (KEY_DIR.dot(dir) > 0.9999988) return;          // ~0,09°
  KEY_DIR.copy(dir);
  lightRot.lookAt(new THREE.Vector3(), tmp.copy(KEY_DIR).negate(), Math.abs(KEY_DIR.dot(localUp)) > 0.999 ? new THREE.Vector3(1, 0, 0) : localUp);
  lightInv.copy(lightRot).invert();
}

/* Himmel und Licht für das aktuelle Bild: Tageszeit (Sonne, Mond, Sterne) aus dem Tageszyklus, Kamera in Welt-Koordinaten */
/* Wie tief steht die Kamera im Dunkeln (0 = draussen, 1 = in der Höhle)? */
let indoor = 0, indoorWant = 0;
export function setIndoor(k) { indoorWant = k; }
/* Wie stark steht die Kamera im Schatten einer Wolke (0..1, weich nachgeführt)? -1 = noch nie gemessen */
let shade = -1;
export const cloudShadeNow = () => Math.max(0, shade);      // für die Testanzeige (F3)

export function updateSky(day, dt) {
  const A = ATMO;
  A.center.set(planetW.x - origin.x, planetW.y - origin.y, planetW.z - origin.z);
  A.camRel.set(camera.position.x + origin.x - planetW.x, camera.position.y + origin.y - planetW.y, camera.position.z + origin.z - planetW.z);
  A.sunDir.copy(day.sunDir); A.moonDir.copy(day.moonDir); A.toSky.copy(day.toSky);
  SKYB.px.value = camera.fov * Math.PI / 180 / Math.max(200, renderer.domElement.height) * (camera.view ? camera.view.height / camera.view.fullHeight : 1);
  // Nachtlicht nach Phase (voll hell, neu dunkel), deutlich stärker als echt: Nächte sollen spielbar sein.
  // Seit Prompt 08 der hellste Begleiter am Himmel (Luna, die Erde von Luna aus, Jovaris von seinen Monden …)
  const phase = day.moonPhase * Math.min(1.5, day.moonLight);

  // Licht am Ort der Kamera
  const r = A.camRel.length(), alt = r - A.radius;
  camUp.copy(A.camRel).divideScalar(r);
  clouds.update(camera.position, alt);
  const muS = camUp.dot(A.sunDir), muM = camUp.dot(A.moonDir);
  const k = A.radius / r, muH = -Math.sqrt(Math.max(0, 1 - k * k));
  lightTransmittance(r, muS, sunT); lightTransmittance(r, muM, moonT);
  A.camDay = dayLight(muS - muH);
  const dayness = THREE.MathUtils.smoothstep(muS - muH, -0.12, 0.06);
  // Tagsüber trägt der Mond nichts zum Himmel bei: dann gar nicht rechnen (spart die Hälfte der Streuungs-Rechnung)
  A.moonE.copy(A.sunE).multiplyScalar(0.014 * phase * phase * (1 - THREE.MathUtils.smoothstep(dayness, 0.5, 0.95))).multiply(tmp.set(0.75, 0.85, 1.0));
  const night = THREE.MathUtils.smoothstep(-(muS - muH), 0.03, 0.12);   // Sonne sicher unter dem Horizont: Mond übernimmt
  if (night <= 0) {
    setKeyDir(A.sunDir);
    sun.color.copy(SUN_TINT).multiply(tmpC.setRGB(sunT.x, sunT.y, sunT.z));
    sun.intensity = SUN_LIGHT;
  } else {
    setKeyDir(A.moonDir);
    sun.color.copy(MOON_TINT).multiply(tmpC.setRGB(moonT.x, moonT.y, moonT.z));
    sun.intensity = 1.05 * day.moonPhase * Math.min(2, day.moonLight) * night;
  }
  A.keyDir.copy(KEY_DIR);
  // Bei dichten, dunklen Wolken weniger Himmelslicht; Blitze hellen kurz alles auf
  const overcast = THREE.MathUtils.smoothstep(A.cloudP.z, 0.6, 1.0) * (1 - THREE.MathUtils.smoothstep(alt, A.cloudP.x, A.cloudP.y));
  const gloom = 1 - 0.3 * overcast - 0.35 * A.cloudP.w;
  // Im Schatten einer Wolke fehlt fast das ganze Hauptlicht. Das Auge gewöhnt sich daran (Belichtung heller), und die
  // helle Wolkendecke streut mehr Licht nach unten. Ohne das ist ein bewölkter Vormittag fast schwarz (bis 4.39).
  // Bei dunklem Wetter (Regen, Gewitter, Asche) wirkt es schwächer, nachts halb so stark: beides soll düster bleiben.
  const shadeWant = cloudShade(A.camRel);
  shade = shade < 0 ? shadeWant : shade + (shadeWant - shade) * Math.min(1, dt * 0.7);
  const lift = shade * (1 - 0.6 * A.cloudP.w) * (0.5 + 0.5 * dayness);
  hemi.color.copy(HEMI_NIGHT).lerp(hemiDay, dayness);
  const airFill = 0.25 + 0.75 * airDensity;          // ohne Luft kommt kaum Licht vom Himmel
  hemi.intensity = ((0.2 + 0.38 * dayness) * gloom * (1 + 0.6 * lift) + flash * 2.5) * airFill;
  scene.environmentIntensity = 0.75 * gloom * airFill * (1 + 0.6 * lift);
  // Belichtung: nachts heller stellen (wie ein Auge, das sich an die Dunkelheit gewöhnt), unter dunklen Wolken etwas,
  // im Wolkenschatten deutlich
  renderer.toneMappingExposure = THREE.MathUtils.lerp(1.5, 0.33, dayness) * (1 + 0.35 * overcast + 0.25 * A.cloudP.w) * (1 + 0.7 * lift);
  // In einer Höhle gewöhnt sich das Auge langsam an die Dunkelheit (draussen vor dem Eingang wird es dann gleissend hell)
  indoor += (indoorWant - indoor) * Math.min(1, dt * 1.6);
  if (indoor > 0.003) renderer.toneMappingExposure += Math.max(0, 0.95 - renderer.toneMappingExposure) * indoor;
  // Himmelskörper sind immer voll von der Sonne beschienen: bei Tag (kleine Belichtung) heller zeichnen
  SKYB.gain.value = THREE.MathUtils.clamp(0.62 / renderer.toneMappingExposure, 1, 2.2);

  // Lens Flare: Sonne vor der Kamera und nicht verdeckt; unter dichten Wolken verschwindet sie
  camera.getWorldDirection(camDir);
  sunScreen.copy(camera.position).addScaledVector(A.sunDir, 1000).project(camera);
  const below = 1 - THREE.MathUtils.smoothstep(alt, A.cloudP.x, A.cloudP.y);
  const target = camDir.dot(A.sunDir) > 0.05 ? sunVisTarget * (1 - below * THREE.MathUtils.smoothstep(A.cloudP.z, 0.25, 0.85)) : 0;
  sunVis += (target - sunVis) * Math.min(1, Math.max(dt, 0.016) * 9);
  const tl = sunT.x * 0.3 + sunT.y * 0.55 + sunT.z * 0.15;
  const sv = SKYB.sun.value;
  flareTint.setRGB(sunT.x / Math.max(tl, 1e-3) * sv.y, sunT.y / Math.max(tl, 1e-3) * sv.z, sunT.z / Math.max(tl, 1e-3) * sv.w);
  const m = Math.max(flareTint.r, flareTint.g, flareTint.b, 1e-3); flareTint.multiplyScalar(1 / m);
  flare.update(sunScreen.x, sunScreen.y, sunVis * Math.min(1, tl * 1.3), flareTint, camera.aspect);

  // Umgebungslicht neu, wenn Sonne/Mond merklich gewandert sind, man weit gereist oder viel gestiegen ist
  envTimer -= dt;
  const altBucket = Math.round(Math.log2(Math.max(alt, 50)) * 2);
  if (envFirst || (envTimer <= 0 && (envSun.dot(A.sunDir) < 0.99985 || envMoon.dot(A.moonDir) < 0.9994 || envUp.dot(camUp) < 0.99999 || altBucket !== envAlt))) {
    envFirst = false; envTimer = 0.4;
    envSun.copy(A.sunDir); envMoon.copy(A.moonDir); envUp.copy(camUp); envAlt = altBucket;
    updateEnvironment();
  }
}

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
  sun.position.copy(tmp).addScaledVector(KEY_DIR, 400);
}


function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  applyView();
  buildComposer();
}

/* Sichtfeld (Grad, senkrecht) aus den Einstellungen */
let baseFov = 62, fovKick = 0;
export function setFov(deg) { baseFov = deg; camera.fov = baseFov + fovKick; applyView(); }
/* Zusätzlicher Blickwinkel (Grad), z. B. bei hohem Tempo im Schiff (09a) */
export function setFovKick(deg) {
  if (deg === fovKick || (deg !== 0 && Math.abs(deg - fovKick) < 0.05)) return;
  fovKick = deg; camera.fov = baseFov + fovKick; camera.updateProjectionMatrix();
}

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
   Nah am Boden: Nahebene 0,2 m. Weit oben: Fernebene bis über den Horizont des Planeten, Nahebene etwas weiter weg
   (genauere Tiefe). Dunst und Weltall-Himmel kommen seit 06a aus der Atmosphäre selbst. */
let viewKey = '';
export function setAltitude(alt, horizon, nearAlt = alt) {
  const a = Math.max(0, nearAlt);
  const near = Math.min(3, Math.max(0.2, a * 0.002));
  const far = Math.max(12000, horizon * 1.1 + 15000);
  const key = near.toPrecision(2) + '/' + far.toPrecision(2);
  if (key === viewKey) return;
  viewKey = key;
  camera.near = near; camera.far = far;
  camera.updateProjectionMatrix();
}

/* Zeichenaufrufe und Dreiecke des letzten Bildes über alle Durchgänge (Wolken, Szene, Lens Flare) – für die
   Testanzeige (F3). renderer.info allein zeigt nur den letzten Durchgang: bei sichtbarer Sonne war das der
   Lens Flare mit 11 Aufrufen und 22 Dreiecken. */
export const drawn = { calls: 0, triangles: 0 };
export function render() {
  renderer.info.autoReset = false;
  renderer.info.reset();
  clouds.render(renderer, camera);
  if (composer) composer.render(); else renderer.render(scene, camera);
  flare.render(renderer);
  drawn.calls = renderer.info.render.calls; drawn.triangles = renderer.info.render.triangles;
  renderer.info.autoReset = true;
}
