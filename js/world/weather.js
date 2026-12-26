/* Wetter (Prompt 06b): je Planet ein eigener Wetterplan aus dem Seed der Welt, weich ein- und ausgeblendet.
   - Wetterplan: alle 3 Spielstunden ein neues Wetter aus der Liste des Planeten (Steckbrief, js/world/planets.js),
     Übergang über 20 Spielminuten. Gleicher Seed und gleiche Uhrzeit → gleiches Wetter.
   - Jedes Wetter setzt Wolken (Bedeckung, Dunkelheit), Wind, Bodennebel/Dunst, Niederschlag und Gewitter.
   - Niederschlag: Teilchen in einem Würfel um die Kamera (eine Instanz-Geometrie je Art): Regen-Striche, Schneeflocken,
     Sand-Schlieren, leuchtende Sporen, Asche. Regen wird in grosser Höhe oder auf Schnee zu Schnee.
   - Gewitter: Blitze mit Leuchten in Wolken und Himmel, gezackter Blitzstrahl, Donner mit Verzögerung nach Entfernung.
   - Nasser Boden und höhere Wellen bei Regen und Sturm (Werte im Gelände-Material).
   Klänge spielt js/audio/audio.js nach den Werten von `mix`. */
import * as THREE from 'three';
import { ATMO } from '../render/atmosphere.js';
import { setFlash, camera, sun, hemi } from '../render/renderer.js';
import { origin } from '../core/origin.js';
import { bus } from '../core/bus.js';
import { rng, mixSeed } from '../core/rng.js';
import { waterU } from './terrain.js';
import { TYPES } from './planets.js';

/* Grundwerte je Wetter. cover = Wolkenbedeckung, dark = Gewitterdunkel, wind 0..1.6, fog = Bodennebel,
   rain/snow/sand/spores/ash = Niederschlag, storm = Blitze */
export const PRESETS = {
  klar: { label: 'Klar', cover: 0.2, wind: 0.2 },
  wolkig: { label: 'Bewölkt', cover: 0.62, wind: 0.4 },
  wind: { label: 'Windig', cover: 0.38, wind: 1.0 },
  regen: { label: 'Regen', cover: 0.88, dark: 0.35, wind: 0.5, rain: 0.65, fog: 0.12 },
  gewitter: { label: 'Gewitter', cover: 0.97, dark: 0.85, wind: 0.85, rain: 1, storm: 1, fog: 0.18 },
  nebel: { label: 'Nebel', cover: 0.5, wind: 0.05, fog: 1 },
  schnee: { label: 'Schneefall', cover: 0.9, dark: 0.2, wind: 0.3, snow: 1, fog: 0.22 },
  sand: { label: 'Sandsturm', cover: 0.08, wind: 1.6, sand: 1, haze: 1, hazeCol: [1.0, 0.62, 0.34] },
  sporen: { label: 'Sporen', cover: 0.45, wind: 0.15, spores: 1, haze: 0.35, hazeCol: [0.7, 1.0, 0.75] },
  asche: { label: 'Ascheregen', cover: 0.92, dark: 0.6, wind: 0.35, ash: 1, haze: 0.5, hazeCol: [0.55, 0.5, 0.47] },
};
const KEYS = Object.keys(PRESETS);
const FIELDS = ['cover', 'dark', 'wind', 'fog', 'rain', 'snow', 'sand', 'spores', 'ash', 'storm', 'haze'];

/* Namen aus den Steckbriefen → Wetter */
const BY_NAME = {
  klar: ['Sonnig', 'Gleissende Sonne', 'Klarer Himmel', 'Kein Wetter', 'Klirrende Kälte', 'Hitzeflimmern', 'Kalte Nächte', 'Schwüle Hitze', 'Erdbeben', 'Meteoritenschauer'],
  regen: ['Leichter Regen', 'Tropenregen', 'Monsunregen', 'Säureregen', 'Farbige Regen'],
  gewitter: ['Gewitter', 'Sturm', 'Lichtgewitter', 'Orkane', 'Ewige Stürme'],
  nebel: ['Morgennebel', 'Nebelbänke', 'Dampfnebel', 'Eisnebel', 'Giftnebel', 'Schwebende Nebel', 'Rauchschwaden', 'Warmer Dunst'],
  wind: ['Wind', 'Meeresbrise', 'Schwefelwind', 'Klingender Wind'],
  schnee: ['Schneefall', 'Blizzard'],
  sand: ['Sandsturm', 'Staubstürme', 'Glutstürme', 'Kristallstaub'],
  sporen: ['Sporenregen', 'Leuchtnebel'],
  asche: ['Ascheregen'],
};
export function presetFor(name) {
  for (const k in BY_NAME) if (BY_NAME[k].includes(name)) return k;
  return 'wolkig';
}

const SLOT_DAYS = 3 / 24;                 // alle 3 Spielstunden neues Wetter
const BLEND = 20 / 60 / 3;                // Übergang: 20 Spielminuten (Anteil eines Abschnitts)
/* Der erste Tag einer Welt beginnt freundlich: Bis 18 Uhr am Startplatz (Tag 0,75) bleibt es klar. Neue Welten
   starten um 10 Uhr (Tag 0,42); der erste Eindruck ist so immer sonnig. Danach kommt das Wetter aus dem Seed. */
const CLEAR_SLOTS = 0.75 / SLOT_DAYS;

/* ---------- Teilchen (Niederschlag) ---------- */
const P_VERT = /* glsl */`
attribute vec4 aSeed;
uniform vec3 uOff; uniform float uBox; uniform mat3 uFrame; uniform float uAmount; uniform float uTime;
uniform vec3 uVel; uniform float uLen; uniform float uWidth; uniform float uKind;
varying float vFade; varying vec2 vUv; varying float vGlow;
void main() {
  vUv = position.xy + vec2(0.5, 0.0);
  if (aSeed.w > uAmount) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vFade = 0.0; return; }
  vec3 p = mod(aSeed.xyz * uBox - uOff, uBox) - 0.5 * uBox;
  // Flocken und Sporen taumeln
  if (uKind > 0.5) p += vec3(sin(uTime * 1.3 + aSeed.w * 40.0), sin(uTime * 0.9 + aSeed.x * 30.0) * 0.5, cos(uTime * 1.1 + aSeed.z * 35.0)) * 0.35;
  vec3 rel = uFrame * p;
  vec3 c = cameraPosition + rel;
  float dist = length(rel);
  vFade = (1.0 - smoothstep(0.32 * uBox, 0.5 * uBox, length(p))) * smoothstep(0.25, 1.2, dist);
  vGlow = 0.6 + 0.4 * sin(uTime * 2.0 + aSeed.w * 60.0);
  vec3 wp;
  if (uKind < 0.5) {
    // Striche (Regen, Sand): entlang der Bewegung, quer zur Blickrichtung
    vec3 v = normalize(uFrame * uVel);
    vec3 side = normalize(cross(v, normalize(cameraPosition - c)));
    wp = c + side * position.x * uWidth + v * (position.y - 0.5) * uLen;
  } else {
    // Flocken: kleine Scheiben zur Kamera
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    wp = c + (right * position.x + up * (position.y - 0.5)) * uWidth * (0.6 + 0.8 * fract(aSeed.w * 7.3));
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const P_FRAG = /* glsl */`
uniform vec3 uColor; uniform float uAlpha; uniform float uKind;
varying float vFade; varying vec2 vUv; varying float vGlow;
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float a;
  if (uKind < 0.5) a = (1.0 - q.x * q.x) * smoothstep(0.0, 0.35, vUv.y) * smoothstep(0.0, 0.35, 1.0 - vUv.y);   // Strich, Enden weich
  else a = max(0.0, 1.0 - dot(q, q));                                                                         // runde Flocke
  a *= vFade * uAlpha;
  if (a < 0.003) discard;
  vec3 col = uColor * (uKind > 1.5 ? vGlow : 1.0);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* Arten: Kasten (m), Teilchen, Geschwindigkeit (m/s, nach unten), Länge/Breite (m), Deckkraft, Form (0 Strich, 1 Flocke, 2 leuchtend) */
const KINDS = {
  rain: { box: 34, count: 7000, fall: 9, len: 0.42, width: 0.007, alpha: 0.3, kind: 0 },
  snow: { box: 24, count: 9000, fall: 1.1, len: 0, width: 0.07, alpha: 1, kind: 1 },
  sand: { box: 30, count: 6000, fall: 0.6, len: 0.9, width: 0.012, alpha: 0.45, kind: 0 },
  spores: { box: 40, count: 1800, fall: -0.15, len: 0, width: 0.11, alpha: 1, kind: 2 },
  ash: { box: 26, count: 5000, fall: 0.8, len: 0, width: 0.035, alpha: 0.85, kind: 1 },
};

function makeParticles(scene, def, seed) {
  const r = rng(seed);
  const base = new THREE.PlaneGeometry(1, 1);
  base.translate(0, 0.5, 0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.getAttribute('position'));
  const s = new Float32Array(def.count * 4);
  for (let i = 0; i < s.length; i++) s[i] = r();
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4));
  geo.instanceCount = def.count;
  const u = {
    uOff: { value: new THREE.Vector3() }, uBox: { value: def.box }, uFrame: { value: new THREE.Matrix3() },
    uAmount: { value: 0 }, uTime: { value: 0 }, uVel: { value: new THREE.Vector3(0, -1, 0) },
    uLen: { value: def.len }, uWidth: { value: def.width }, uKind: { value: def.kind },
    uColor: { value: new THREE.Color(1, 1, 1) }, uAlpha: { value: def.alpha },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, vertexShader: P_VERT, fragmentShader: P_FRAG,
    transparent: true, depthWrite: false, fog: false,
    blending: def.kind === 2 ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1002;
  mesh.visible = false;
  scene.add(mesh);
  return { def, mesh, u, motion: new THREE.Vector3() };
}

/* ---------- Blitz ---------- */
function makeBolt(scene) {
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.4, 4.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 1003;
  scene.add(mesh);
  bus.on('originShift', (s) => { mesh.position.x -= s.dx; mesh.position.y -= s.dy; mesh.position.z -= s.dz; });
  return mesh;
}
/* Gezackter Blitz als Band zur Kamera: von top (Wolke) nach bottom (Boden), lokale Koordinaten relativ zu mesh.position */
function buildBolt(geo, r, top, bottom, toCam) {
  const pts = [];
  const seg = 26, dir = new THREE.Vector3().subVectors(bottom, top);
  const len = dir.length();
  const side = new THREE.Vector3().crossVectors(dir, toCam).normalize();
  const side2 = new THREE.Vector3().crossVectors(dir, side).normalize();
  let off = 0, off2 = 0;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    off += (r() - 0.5) * len * 0.05; off2 += (r() - 0.5) * len * 0.04;
    pts.push(new THREE.Vector3().copy(top).addScaledVector(dir, t).addScaledVector(side, off * (i < seg ? 1 : 0.6)).addScaledVector(side2, off2));
  }
  const pos = [], w = Math.max(4, len * 0.0016);
  const addStrip = (list, width) => {
    for (let i = 0; i < list.length - 1; i++) {
      const a = list[i], b = list[i + 1];
      const d = new THREE.Vector3().subVectors(b, a);
      const s = new THREE.Vector3().crossVectors(d, toCam).normalize().multiplyScalar(width);
      const a1 = a.clone().add(s), a2 = a.clone().sub(s), b1 = b.clone().add(s), b2 = b.clone().sub(s);
      pos.push(a1.x, a1.y, a1.z, a2.x, a2.y, a2.z, b1.x, b1.y, b1.z, a2.x, a2.y, a2.z, b2.x, b2.y, b2.z, b1.x, b1.y, b1.z);
    }
  };
  addStrip(pts, w);
  // zwei Seitenäste
  for (let k = 0; k < 2; k++) {
    const i0 = 4 + Math.floor(r() * 12), br = [pts[i0]];
    const bd = new THREE.Vector3().subVectors(pts[i0 + 3], pts[i0]).addScaledVector(side, len * (r() - 0.5) * 0.25);
    for (let j = 1; j < 7; j++) br.push(br[j - 1].clone().addScaledVector(bd, 0.45).addScaledVector(side, (r() - 0.5) * len * 0.03));
    addStrip(br, w * 0.5);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeBoundingSphere();
}

/* ---------- Wetter-System ---------- */
export function createWeather(scene, terrainRef) {
  const parts = {};
  let k = 0;
  for (const name in KINDS) parts[name] = makeParticles(scene, KINDS[name], mixSeed(4711, k++));
  const bolt = makeBolt(scene);
  const fxRand = rng(mixSeed(99, 7));      // nur für Effekte (Blitz-Zeitpunkte, Formen)

  let seed = 1, pool = [{ key: 'klar', w: 1 }];
  let override = null;                     // Test (F8): festes Wetter
  const target = {}, mix = {};
  for (const f of FIELDS) { target[f] = 0; mix[f] = 0; }
  mix.cover = 0.45;
  const hazeCol = new THREE.Vector3(1, 1, 1), hazeTarget = new THREE.Vector3(1, 1, 1);
  let current = 'klar', wet = 0, first = true;
  const windDir = new THREE.Vector3(1, 0, 0.35).normalize();
  const frameUp = new THREE.Vector3(), east = new THREE.Vector3(), north = new THREE.Vector3();
  const m3 = new THREE.Matrix3(), tmp = new THREE.Vector3(), up = new THREE.Vector3();
  let flashT = 0, flashV = 0, nextStrike = 6, thunderQ = [];
  const listeners = [];

  /* Wetter des Planeten: Liste aus dem Steckbrief (sonst die Liste des Typs).
     opts.clouds: Faktor auf die Wolkenmenge (05c), opts.air: 0 = keine Luft (dann kein Wetter) */
  let cloudScale = 1, coldWorld = false;
  function setPlanet(worldSeed, planet, opts = {}) {
    seed = worldSeed >>> 0;
    cloudScale = opts.clouds ?? 1;
    coldWorld = (planet?.tempC ?? 15) < -5;          // Niederschlag fällt dort immer als Schnee
    const names = planet?.weather?.length ? planet.weather : (TYPES[planet?.type] || TYPES.gemaessigt).weather;
    const all = (TYPES[planet?.type] || TYPES.gemaessigt).weather;
    const w = new Map([['klar', 3], ['wolkig', 2.2]]);
    for (const n of all) { const key = presetFor(n); w.set(key, (w.get(key) || 0) + (names.includes(n) ? 1.6 : 0.6)); }
    if (w.has('gewitter')) w.set('gewitter', w.get('gewitter') * 0.6);    // Gewitter seltener
    pool = [...w].map(([key, weight]) => ({ key, w: weight }));
    if (opts.air === 0) pool = [{ key: 'klar', w: 1 }];      // ohne Luft kein Wetter
    first = true;
  }

  function pickSlot(slot) {
    if (slot < CLEAR_SLOTS) return 'klar';
    const r = rng(mixSeed(seed, slot, 606));
    let sum = 0;
    for (const p of pool) sum += p.w;
    let x = r() * sum;
    for (const p of pool) { x -= p.w; if (x <= 0) return p.key; }
    return pool[0].key;
  }

  /* Ziel-Werte aus Plan (oder Test-Wahl) */
  function plan(dayNum, hour) {
    let a, b, f;
    if (override) { a = b = override; f = 1; } else {
      const s = dayNum / SLOT_DAYS, slot = Math.floor(s);
      a = pickSlot(slot - 1); b = pickSlot(slot);
      f = THREE.MathUtils.smoothstep(s - slot, 0, BLEND);
      // Nebel gibt es auf gemässigten Welten am Morgen und in der Nacht, tagsüber wird er zu Wolken
      const fixFog = (key) => key === 'nebel' && pool.length && hour > 11 && hour < 20 ? 'wolkig' : key;
      a = fixFog(a); b = fixFog(b);
    }
    current = f > 0.5 ? b : a;
    const A = PRESETS[a], B = PRESETS[b];
    for (const fl of FIELDS) target[fl] = THREE.MathUtils.lerp(A[fl] || 0, B[fl] || 0, f);
    const ca = A.hazeCol || [1, 1, 1], cb = B.hazeCol || [1, 1, 1];
    const ha = A.haze || 0.001, hb = B.haze || 0.001, wa = ha * (1 - f), wb = hb * f;
    hazeTarget.set((ca[0] * wa + cb[0] * wb) / (wa + wb), (ca[1] * wa + cb[1] * wb) / (wa + wb), (ca[2] * wa + cb[2] * wb) / (wa + wb));
  }

  /* Ein Blitz irgendwo in 1,5–9 km Entfernung */
  function strike(focusW, front = false) {
    const t = terrainRef.current;
    const dist = 1500 + fxRand() * 7500, ang = fxRand() * Math.PI * 2;
    t.upAt(focusW, up);
    const ax = new THREE.Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize(), az = new THREE.Vector3().crossVectors(up, ax);
    const R = t.radius;
    const d = [0, 0, 0];
    t.dirOf(focusW, d);
    const dir = new THREE.Vector3(...d).addScaledVector(ax, Math.cos(ang) * dist / R).addScaledVector(az, Math.sin(ang) * dist / R);
    if (front) {      // Test: vor der Kamera
      const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      fw.addScaledVector(up, -fw.dot(up)).normalize();
      dir.set(...d).addScaledVector(fw, 3000 / R);
    }
    dir.normalize();
    const g = Math.max(0, t.groundDir(dir.x, dir.y, dir.z));
    const base = ATMO.cloudP.x;
    // Welt-Punkte (Planetenmitte bei 0, -R, 0) → Zeichen-Koordinaten relativ zum Blitz-Mittelpunkt
    const wB = { x: dir.x * (R + g), y: dir.y * (R + g) - R, z: dir.z * (R + g) };
    const wT = { x: dir.x * (R + base), y: dir.y * (R + base) - R, z: dir.z * (R + base) };
    bolt.position.set(wB.x - origin.x, wB.y - origin.y, wB.z - origin.z);
    const top = new THREE.Vector3(wT.x - wB.x, wT.y - wB.y, wT.z - wB.z), bottom = new THREE.Vector3();
    const toCam = new THREE.Vector3().subVectors(camera.position, bolt.position).normalize();
    buildBolt(bolt.geometry, fxRand, top, bottom, toCam);
    bolt.visible = true;
    flashT = 0;
    const camDist = camera.position.distanceTo(bolt.position);
    thunderQ.push({ at: camDist / 343, dist: camDist });
  }

  /* Pro Bild. focusW = Spieler (Welt), dayNum/hour = Uhr, time = laufende Sekunden, dt = Sekunden (0 in der Pause) */
  let lastFocus = null;
  function update(dt, focusW, dayNum, hour, time) {
    lastFocus = focusW;
    plan(dayNum, hour);
    const t = terrainRef.current;
    const d = [0, 0, 0];
    t.dirOf(focusW, d);
    const ground = t.heightDir(d[0], d[1], d[2]);
    // Weich nachführen (auch beim Wechsel per Test-Taste); beim Laden sofort
    const kf = first ? 1 : 1 - Math.exp(-dt / 5);
    first = false;
    for (const f of FIELDS) mix[f] += (target[f] - mix[f]) * kf;
    hazeCol.lerp(hazeTarget, kf);
    // Regen wird hoch oben (über 1700 m) zu Schnee
    const cold = coldWorld ? 1 : THREE.MathUtils.smoothstep(ground, 1500, 1900);
    const rain = mix.rain * (1 - cold), snow = Math.max(mix.snow, mix.rain * cold);

    // Wolken und Wind
    ATMO.cloudP.z = Math.min(1, mix.cover * cloudScale);
    ATMO.cloudP.w = mix.dark;
    const windMs = 4 + mix.wind * 14;
    ATMO.cloudW.x += windDir.x * windMs * dt / 4200;
    ATMO.cloudW.z += windDir.z * windMs * dt / 4200;
    // Bodennebel über dem Boden am Ort (Täler voller, Gipfel frei); Sandsturm und Dunst höher hinauf
    const fogD = mix.fog * 0.004 + mix.haze * 0.0035 + mix.sand * 0.004 + rain * 0.0004;
    const fogH = (mix.fog * 70 + (mix.haze + mix.sand) * 600 + rain * 400) / Math.max(1e-3, mix.fog + mix.haze + mix.sand + rain);
    ATMO.fog.set(fogD, Math.max(30, fogH), Math.max(0, ground) - 15, 0);
    const fogW = mix.fog + rain * 0.3, hz = mix.haze + mix.sand;
    ATMO.fogCol.set(1, 1, 1).lerp(hazeCol, hz / Math.max(1e-3, hz + fogW));
    // Wasser und nasser Boden
    waterU.uWaterTime.value = time;
    waterU.uWaves.value = 0.55 + mix.wind * 0.7;
    wet = rain > 0.05 ? Math.min(1, wet + dt * rain / 30) : Math.max(0, wet - dt / 150);
    waterU.uWet.value = wet * (1 - cold);

    // Niederschlag: fester Rahmen um „oben“ am Ort (nur bei grosser Wanderung neu, sonst wandern die Teilchen mit)
    t.upAt(focusW, up);
    if (frameUp.dot(up) < 0.99985) {
      frameUp.copy(up);
      east.set(1, 0, 0).addScaledVector(up, -up.x).normalize();
      north.crossVectors(east, up);
      m3.set(east.x, frameUp.x, north.x, east.y, frameUp.y, north.y, east.z, frameUp.z, north.z);
    }
    // Kamera in Rahmen-Koordinaten (64 Bit), Planetenmitte = 0
    const cx = camera.position.x + origin.x, cy = camera.position.y + origin.y + t.radius, cz = camera.position.z + origin.z;
    const camF = [cx * east.x + cy * east.y + cz * east.z, cx * frameUp.x + cy * frameUp.y + cz * frameUp.z, cx * north.x + cy * north.y + cz * north.z];
    const alt = Math.hypot(cx, cy, cz) - t.radius;      // Kamera über dem Meer
    const belowClouds = 1 - THREE.MathUtils.smoothstep(alt, ATMO.cloudP.x - 300, ATMO.cloudP.x);
    // Farbe der Teilchen: Licht des Himmels und der Sonne am Ort
    const light = new THREE.Color().copy(hemi.color).multiplyScalar(hemi.intensity * 0.55).add(tmpCol.copy(sun.color).multiplyScalar(sun.intensity * 0.04));
    const windX = mix.wind * 5;
    const amounts = { rain, snow, sand: mix.sand, spores: mix.spores, ash: mix.ash };
    for (const name in parts) {
      const P = parts[name], def = P.def, amt = amounts[name] * belowClouds;
      P.mesh.visible = amt > 0.01;
      if (!P.mesh.visible) continue;
      const vx = name === 'sand' ? 14 + mix.wind * 6 : windX * (name === 'rain' ? 0.6 : 0.4);
      P.u.uVel.value.set(vx, -def.fall, vx * 0.3);
      P.motion.addScaledVector(P.u.uVel.value, dt);
      const B = def.box, mo = P.motion;
      P.u.uOff.value.set(((camF[0] - mo.x) % B + B) % B, ((camF[1] - mo.y) % B + B) % B, ((camF[2] - mo.z) % B + B) % B);
      mo.set(mo.x % B, mo.y % B, mo.z % B);
      P.u.uFrame.value.copy(m3);
      P.u.uAmount.value = amt;
      P.u.uTime.value = time % 1000;
      if (name === 'spores') P.u.uColor.value.setRGB(0.08, 0.55, 0.3);
      else if (name === 'sand') P.u.uColor.value.copy(light).multiply(tmpCol.setRGB(1.0, 0.7, 0.42)).multiplyScalar(1.3);
      else if (name === 'ash') P.u.uColor.value.copy(light).multiplyScalar(0.35);
      else P.u.uColor.value.copy(light).multiplyScalar(name === 'rain' ? 0.9 : 1.25);
    }

    // Gewitter: Blitze in unregelmässigen Abständen
    if (dt > 0 && mix.storm > 0.5 && belowClouds > 0.5) {
      nextStrike -= dt;
      if (nextStrike <= 0) { strike(focusW); nextStrike = 4 + fxRand() * 11; }
    }
    if (bolt.visible) {
      flashT += dt;
      // Flackern: hell, kurz dunkler, nochmal hell, dann aus
      flashV = flashT < 0.07 ? 1 : flashT < 0.12 ? 0.25 : flashT < 0.2 ? 0.85 : Math.max(0, 0.85 - (flashT - 0.2) * 4);
      bolt.material.opacity = flashV;
      if (flashT > 0.45) { bolt.visible = false; flashV = 0; }
    }
    setFlash(flashV * 0.8);
    for (let i = thunderQ.length - 1; i >= 0; i--) {
      thunderQ[i].at -= dt;
      if (thunderQ[i].at <= 0) { const q = thunderQ.splice(i, 1)[0]; for (const l of listeners) l(q.dist); }
    }
  }
  const tmpCol = new THREE.Color();

  return {
    update, setPlanet,
    mix, get current() { return override || current; },
    get label() { return PRESETS[override || current].label + (override ? ' (Test)' : ''); },
    /* Test (F8): nächstes Wetter, nach dem letzten wieder automatisch */
    cycle() {
      const i = override ? KEYS.indexOf(override) + 1 : 0;
      override = i < KEYS.length ? KEYS[i] : null;
      return override ? PRESETS[override].label : 'automatisch';
    },
    onThunder(fn) { listeners.push(fn); },
    /* Test: sofort ein Blitz */
    strike() { if (lastFocus) strike(lastFocus, true); },
    /* Festes Wetter (Hauptmenü) oder null = nach Plan; der Wechsel ist sofort */
    force(key) { override = PRESETS[key] ? key : null; first = true; },      // unbekannte Namen: zurück zum normalen Wetter
  };
}
