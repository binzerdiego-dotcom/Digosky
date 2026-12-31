/* Wolken (Prompt 06b): eine Schicht zwischen Unter- und Oberkante (ATMO.cloudP) rund um den ganzen Planeten.
   Gezeichnet wird eine Kugel um die Kamera; für jedes Pixel läuft der Blickstrahl in Schritten durch die Schicht
   (Strahl-Marsch) und sammelt Dichte, Licht und Durchlässigkeit. Dichte und Bedeckung kommen aus derselben
   Rechnung wie die Wolkenschatten am Boden (apCloud in atmosphere.js) – Schatten und Wolken passen zusammen.
   Schritte (seit 4.42): grobe Schritte durch klare Luft, und sobald einer in einer Wolke landet, zurück und mit einem
   Viertel der Schrittweite weiter. Vorher waren alle Schritte gleich grob (200 m bis über 1 km): Der Versatz je
   Pixel wurde als Strichmuster auf den Wolken sichtbar.
   Leistung: Der Strahl-Marsch läuft in kleinerer Auflösung (je nach Qualitätsstufe ½ bis ¼) in eine eigene Textur.
   Der Versatz je Pixel wiederholt sich alle 4 × 4 Pixel mit 16 gleichmässig verteilten Werten; ein kurzer zweiter
   Durchgang (RESOLVE) mittelt genau über 4 × 4 Pixel, darum bleibt vom Muster nichts übrig.
   Danach setzt eine zweite Kugel das Ergebnis weich vergrössert ins Bild ein:
   - Kamera unter den Wolken: nur auf Himmels-Pixeln (Kugel auf der Fernebene, wie der Himmel) – Berge davor
     schneiden die Wolken scharf ab.
   - Kamera in oder über den Wolken / im All: mit der Tiefe der Wolken-Oberkante, damit Gelände unter den Wolken
     verdeckt wird und Gipfel darüber hinausragen.
   Licht: Sonne mit Schatten in der Wolke (eine Probe Richtung Sonne), Silberrand im Gegenlicht, Himmelslicht von oben,
   Mondlicht, Blitze. Davor liegt die Luftperspektive bis zur Wolke (ferne Wolken werden blau-dunstig). */
import * as THREE from 'three';
import { ATMO, ATMO_GLSL, NOISE3 } from './atmosphere.js';

const MARCH_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.z = gl_Position.w * 0.5;
}`;

// Abschnitt des Strahls in der Wolkenschicht (der erste, von der Kamera aus); false = keiner
const SLAB = /* glsl */`
bool cloudSlab(vec3 o, vec3 d, out float tA, out float tB) {
  float rb = uAtmo.radius + uAtmo.cloudP.x, rt = uAtmo.radius + uAtmo.cloudP.y;
  float r0 = length(o);
  vec2 hb = apSphere(o, d, rb), ht = apSphere(o, d, rt), hg0 = apSphere(o, d, uAtmo.radius);
  tA = 0.0; tB = 0.0;
  if (r0 < rb) { tA = hb.y; tB = ht.y; }
  else if (r0 < rt) { tA = 0.0; tB = (hb.x > 0.0 && hb.x < hb.y) ? hb.x : ht.y; }
  else {
    if (ht.x > ht.y) return false;
    tA = ht.x; tB = (hb.x > 0.0 && hb.x < hb.y) ? hb.x : ht.y;
  }
  if (hg0.x > 0.0 && hg0.x < hg0.y && hg0.x < tA) return false;     // Boden davor
  tB = min(tB, tA + 90000.0);
  return tB > tA && tA >= 0.0;
}`;

const MARCH_FRAG = /* glsl */`
${ATMO_GLSL}
${SLAB}
varying vec3 vDir;
const float BAYER[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);

float hg(float mu, float g) { float g2 = g * g; return 0.0795775 * (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * mu, 1e-4), 1.5); }

void main() {
  vec3 d = normalize(vDir);
  vec3 o = uAtmo.camRel;
  float tA, tB;
  if (!cloudSlab(o, d, tA, tB)) { gl_FragColor = vec4(0.0); return; }
  float rb = uAtmo.radius + uAtmo.cloudP.x, rt = uAtmo.radius + uAtmo.cloudP.y;

  // Feinheit nach Entfernung: nah 5 Oktaven, aus dem All 1–2 (sonst flimmert es)
  float oct = clamp(5.6 - log2(max(tA, 1.0) / 5000.0), 1.4, 5.0);
  float len = tB - tA;
  float farF = smoothstep(60000.0, 350000.0, tA);
  // Versatz je Pixel gegen Streifen: 4 × 4 Bayer-Muster (16 verschiedene Werte, fest je Pixel → kein Flimmern)
  ivec2 bp = ivec2(gl_FragCoord.xy) & 3;
  float jit = (BAYER[bp.y * 4 + bp.x] + 0.5) / 16.0;

  float muS = dot(d, uAtmo.sunDir), muM = dot(d, uAtmo.moonDir);
  float phS = mix(hg(muS, 0.7), hg(muS, -0.2), 0.4), phM = mix(hg(muM, 0.7), hg(muM, -0.2), 0.4);
  float dark = uAtmo.cloudP.w;
  bool moonOn = uAtmo.moonE.b > 1e-5;
  // Himmelslicht auf der Oberseite (ungefähr wie im Himmel-Shader)
  vec3 pm = o + d * (tA + 0.5 * len);
  float rm = length(pm); vec3 upm = pm / rm;
  float muUp = dot(upm, uAtmo.sunDir);
  vec3 skyAmb = uAtmo.sunE * apLightT(rm, max(muUp, 0.0) * 0.5 + 0.5) * 0.035 * apDay(muUp) + uAtmo.night * 2.0 + uAtmo.moonE * 0.03;
  vec3 flash = vec3(0.75, 0.8, 1.0) * uAtmo.cloudW.w;
  // Sonnen- und Mondlicht oben auf der Schicht: ändert sich über die Wolke kaum → einmal je Strahl
  vec3 sunL = uAtmo.sunE * apLightT(rm, dot(upm, uAtmo.sunDir)) * (1.0 - 0.75 * dark);
  vec3 moonL = moonOn ? uAtmo.moonE * apLightT(rm, dot(upm, uAtmo.moonDir)) : vec3(0.0);
  // Bedeckung: bei kurzen Strecken einmal, bei langen (zum Horizont) je Schritt
  bool longRay = len > 20000.0;
  float cov = apCover(pm);

  vec3 S = vec3(0.0);
  float T = 1.0, tW = 0.0, wS = 0.0;
  // Schritte in u = 0..1 entlang des Strahls. Lange Strahlen (zum Horizont) bekommen doppelt so viele grobe Schritte,
  // nahe der Kamera dichter, weiter weg länger (x = u²)
  float cu = 1.0 / float(longRay ? 2 * STEPS : STEPS), fu = cu * 0.25;
  float u = jit * cu;
  bool fine = false;
  int empty = 0, lit = 0;                          // leere Schritte hintereinander; Schritte seit der letzten Licht-Probe
  float dl = 0.0;
  for (int i = 0; i < 5 * STEPS; i++) {
    if (u >= 1.0) break;
    float t = tA + len * (longRay ? u * u : u);
    vec3 p = o + d * t;
    if (longRay) cov = apCover(p);
    float dens = apCloudC(p, oct, cov, farF);
    if (!fine) {
      // Grober Schritt: klare Luft → weiter; Wolke getroffen → zurück und fein weiter
      if (dens > 0.002) { fine = true; empty = 0; lit = 0; u -= cu - fu; if (u < 0.0) u = mod(u, fu); } else u += cu;
      continue;
    }
    float ds = len * fu * (longRay ? 2.0 * u : 1.0);
    if (dens > 0.002) {
      float sigma = dens * 0.0042;
      float r = length(p);
      float h01 = clamp((r - rb) / (rt - rb), 0.0, 1.0);
      // Schatten innerhalb der Wolke: Dichte 300 m Richtung Hauptlicht. Ändert sich langsam → nur jeden zweiten Schritt
      if ((lit++ & 1) == 0) dl = apCloudC(p + uAtmo.keyDir * (300.0 + 2000.0 * farF), clamp(oct - 1.8, 1.0, 2.8), cov, farF);
      float beer = exp(-dl * 0.0042 * 650.0);
      float beerL = max(beer, exp(-dl * 0.0042 * 160.0) * 0.25);    // etwas Licht kommt immer durch (Mehrfachstreuung)
      float powder = 1.0 - exp(-sigma * 300.0);                        // dünne Ränder dunkler gegen die Sonne
      vec3 J = sunL * (beerL * (phS * mix(1.0, 1.6, powder) + 0.11) + 0.045 * (0.3 + 0.7 * h01));
      if (moonOn) J += moonL * (beerL * (phM + 0.07) + 0.04 * h01);
      J += skyAmb * (0.3 + 0.7 * h01) * (1.0 - 0.6 * dark) + flash * (0.4 + 0.6 * h01);
      float a = exp(-sigma * ds);
      S += T * J * (1.0 - a);
      tW += t * T * (1.0 - a); wS += T * (1.0 - a);
      T *= a;
      if (T < 0.03) break;
      empty = 0;
    } else if (++empty > 4) { fine = false; u += cu; continue; }     // wieder in klarer Luft
    u += fu;
  }
  S *= uAtmo.cloudCol;
  float alpha = 1.0 - T;
  if (alpha < 0.003) { gl_FragColor = vec4(0.0); return; }
  float tm = tW / max(wS, 1e-5);
  // Luftperspektive von der Kamera bis zur Wolke
  vec2 ta = apSphere(o, d, uAtmo.top);
  float t0 = max(ta.x, 0.0);
  vec3 Lc, Tc, l2, t2;
  apMarch(o, d, t0, max(tm, t0), 6, 1e20, Lc, Tc, l2, t2);
  // Vormultipliziert und linear (die Tonwert-Abbildung macht das Einsetzen). Die Luft vor der Wolke steckt schon im Himmel
  // dahinter: Die Wolke deckt ihn nur so weit ab, wie Licht von ihr durch die Luft kommt (im Dunst verschwindet sie weich).
  float tAvg = dot(Tc, vec3(0.3333));
  float vis = mix(tAvg * tAvg, 1.0, 0.1);
  gl_FragColor = vec4((S * Tc + Lc * alpha * 0.15) * vis / max(tAvg, 0.05), alpha * vis);
}`;

const COMP_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #ifndef CLOUD_DEPTH
  gl_Position.z = gl_Position.w;     // Fernebene: Pixel mit Gelände fallen durch den Tiefentest
  #endif
}`;

const COMP_FRAG = /* glsl */`
${ATMO_GLSL}
${SLAB}
uniform sampler2D tCloud; uniform vec2 uRes; uniform vec2 uLow; uniform mat4 uProj;
varying vec3 vDir;
void main() {
  // Das geglättete Bild (RESOLVE) liegt um einen halben Pixel der kleinen Textur versetzt
  vec4 c = texture2D(tCloud, gl_FragCoord.xy / uRes - 0.5 / uLow);
  if (c.a < 0.003) discard;
  gl_FragColor = vec4(c.rgb / c.a, c.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #ifdef CLOUD_DEPTH
  // Tiefe der Wolken-Oberkante (in der Wolke: wenige Meter vor der Kamera)
  vec3 d = normalize(vDir);
  float tA, tB;
  if (!cloudSlab(uAtmo.camRel, d, tA, tB)) tA = 1e6;
  vec4 clip = uProj * vec4((viewMatrix * vec4(d * max(tA, 40.0), 0.0)).xyz, 1.0);
  gl_FragDepth = clamp(clip.z / clip.w * 0.5 + 0.5, 0.0, 0.999999);
  #endif
}`;

/* Glätten: Mittel über genau 4 × 4 Pixel (vier Abfragen zwischen den Pixeln, jede mittelt 2 × 2). Weil sich der Versatz
   des Strahl-Marschs alle 4 × 4 Pixel wiederholt, sieht jeder Pixel danach alle 16 Werte und das Muster verschwindet. */
const RESOLVE_FRAG = /* glsl */`
uniform sampler2D tCloud; uniform vec2 uLow;
void main() {
  vec2 uv = (gl_FragCoord.xy + 0.5) / uLow, px = 1.0 / uLow;
  gl_FragColor = (texture2D(tCloud, uv + vec2(-px.x, -px.y)) + texture2D(tCloud, uv + vec2(px.x, -px.y))
    + texture2D(tCloud, uv + vec2(-px.x, px.y)) + texture2D(tCloud, uv + vec2(px.x, px.y))) * 0.25;
}`;

function marchMaterial(steps) {
  return new THREE.ShaderMaterial({
    uniforms: { uAtmo: { value: ATMO }, uNoise3: { value: NOISE3 } },
    defines: { STEPS: steps },
    vertexShader: MARCH_VERT, fragmentShader: MARCH_FRAG,
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
  });
}
function compMaterial(depth, tex, res, low) {
  return new THREE.ShaderMaterial({
    uniforms: { uAtmo: { value: ATMO }, uNoise3: { value: NOISE3 }, tCloud: { value: tex }, uRes: { value: res }, uLow: { value: low }, uProj: { value: new THREE.Matrix4() } },
    defines: depth ? { CLOUD_DEPTH: 1 } : {},
    vertexShader: COMP_VERT, fragmentShader: COMP_FRAG,
    side: THREE.BackSide, transparent: true, depthWrite: false, depthTest: true, fog: false,
  });
}

/* Wolken: eigene kleine Szene für den Strahl-Marsch, eine Kugel in der Hauptszene zum Einsetzen */
export function createClouds(scene) {
  const geo = new THREE.SphereGeometry(1, 32, 16);
  const target = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  const rt = target(), smooth = target();           // Strahl-Marsch und geglättetes Ergebnis
  const res = new THREE.Vector2(1, 1);
  const marchBelow = marchMaterial(12), marchAbove = marchMaterial(12);
  const march = new THREE.Mesh(geo, marchBelow);
  march.scale.setScalar(100);
  march.frustumCulled = false;
  const cloudScene = new THREE.Scene();
  cloudScene.add(march);
  const low = new THREE.Vector2(1, 1);
  const resolve = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { tCloud: { value: rt.texture }, uLow: { value: low } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: RESOLVE_FRAG,
    depthWrite: false, depthTest: false, fog: false, toneMapped: false,
  }));
  resolve.frustumCulled = false;
  const resolveScene = new THREE.Scene();
  resolveScene.add(resolve);
  const compBelow = compMaterial(false, smooth.texture, res, low), compAbove = compMaterial(true, smooth.texture, res, low);
  const comp = new THREE.Mesh(geo, compBelow);
  comp.scale.setScalar(4500);
  comp.frustumCulled = false;
  comp.renderOrder = 1001;          // nach dem Himmel
  scene.add(comp);
  let scale = 0.5, on = true;
  const clear = new THREE.Color();
  return {
    /* Anteil der Auflösung für den Strahl-Marsch (Qualitätsstufe) */
    setScale(s) { scale = s; },
    /* Pro Bild: der Kamera folgen; altSea = Höhe der Kamera über dem Meer */
    update(camPos, altSea) {
      march.position.copy(camPos); comp.position.copy(camPos);
      on = ATMO.cloudP.z > 0.005;
      comp.visible = on;
      const above = altSea > ATMO.cloudP.x - 60;
      march.material = above ? marchAbove : marchBelow;
      comp.material = above ? compAbove : compBelow;
    },
    /* Vor dem Hauptbild: Wolken in die kleine Textur rechnen */
    render(renderer, camera) {
      if (!on) return;
      compAbove.uniforms.uProj.value.copy(camera.projectionMatrix);
      const size = renderer.getDrawingBufferSize(res);
      const w = Math.max(1, Math.round(size.x * scale)), h = Math.max(1, Math.round(size.y * scale));
      if (rt.width !== w || rt.height !== h) { rt.setSize(w, h); smooth.setSize(w, h); low.set(w, h); }
      const old = renderer.getRenderTarget(), oldA = renderer.getClearAlpha();
      renderer.getClearColor(clear);
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, false, false);
      renderer.render(cloudScene, camera);
      renderer.setRenderTarget(smooth);
      renderer.render(resolveScene, camera);
      renderer.setRenderTarget(old);
      renderer.setClearColor(clear, oldA);
    },
  };
}
