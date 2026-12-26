/* Atmosphäre (Prompt 06a): Lichtstreuung in der Lufthülle des Planeten, gleiche Rechnung vom Boden bis ins All.
   - Himmel: Kugel um die Kamera, der Shader verfolgt für jedes Pixel den Blickstrahl durch die Luft
     (Rayleigh-Streuung = blauer Himmel und rote Abende, Mie-Streuung = heller Dunst um die Sonne).
     Darüber Sonne, Mond mit Phasen, Sterne, Milchstrasse, Nachbarplaneten und auf Wunsch Planetenringe.
     Die Wolken zeichnet js/render/clouds.js (06b), mit derselben Dichte-Rechnung wie die Wolkenschatten hier.
   - Luftperspektive: Für alle Materialien ersetzt dieser Baustein den Nebel von three.js. Jede Ecke rechnet
     Streulicht und Durchlässigkeit auf dem Weg zur Kamera – ferne Berge werden blau, Abends orange,
     und aus dem All leuchtet der Rand des Planeten.
   - Umgebungslicht: Orte auf der Nachtseite bekommen kein Himmelslicht vom Tag (vApAmb).
   Alle Längen in Metern. Die Planetenmitte steht in Zeichen-Koordinaten (Floating Origin), die Kamera wird
   aus 64-Bit-Zahlen relativ zur Mitte übergeben (camRel), damit es auch am Boden genau bleibt. */
import * as THREE from 'three';
import { makeNoise3D } from './textures.js';

/* Werte der Atmosphäre, gemeinsam für alle Shader. Ein normales Objekt (kein THREE-Typ): three.js kopiert es beim
   Übersetzen der Shader nicht, sondern übernimmt den Verweis – Änderungen gelten sofort überall. */
export const ATMO = {
  center: new THREE.Vector3(),         // Planetenmitte (Zeichen-Koordinaten)
  camRel: new THREE.Vector3(),         // Kamera relativ zur Planetenmitte
  radius: 2600000,                     // Meereshöhe
  top: 2680000,                        // Oberkante der Lufthülle
  betaR: new THREE.Vector3(5.8e-6, 13.6e-6, 33.1e-6),   // Rayleigh je Farbe (1/m) – macht den Himmel blau
  betaM: 2.1e-5,                       // Mie (Dunst)
  hR: 8000, hM: 1300,                  // Skalenhöhen
  mieG: 0.8,
  sunDir: new THREE.Vector3(0, 1, 0),
  sunE: new THREE.Vector3(18, 18, 18), // Sonnenlicht oberhalb der Luft
  moonDir: new THREE.Vector3(0, -1, 0),
  moonE: new THREE.Vector3(0, 0, 0),   // Mondlicht (Stärke nach Phase)
  night: new THREE.Vector3(0.0016, 0.0026, 0.0055),     // Grundleuchten des Nachthimmels (bläulich)
  camDay: 1,                           // Tageslicht am Ort der Kamera (für vApAmb)
  toSky: new THREE.Matrix3(),          // Welt → Himmelsrahmen (Sterne)
  moonPhase: 1,
  ring: new THREE.Vector4(0, 0, 0, 0), // innen, aussen (m), Deckkraft, an/aus
  axis: new THREE.Vector3(0, 1, 0),    // Planetenachse (Ringebene)
  // Wolken (06b): Unter- und Oberkante über dem Meer (m), Bedeckung 0..1, Dunkelheit (Gewitter) 0..1
  cloudP: new THREE.Vector4(2600, 5000, 0.45, 0),
  cloudW: new THREE.Vector4(0, 0, 0, 0),     // Verschiebung durch den Wind (Rauschen-Einheiten), Blitz-Helligkeit
  keyDir: new THREE.Vector3(0, 1, 0),        // Richtung zum Hauptlicht (für Wolkenschatten)
  // Bodennebel / Sandsturm (06b): Dichte (1/m), Skalenhöhe (m), Bezugshöhe über dem Meer (m), –
  fog: new THREE.Vector4(0, 200, 0, 0),
  fogCol: new THREE.Vector3(1, 1, 1),        // Farbe des Nebels (Rückstrahlung je Farbe)
  cloudCol: new THREE.Vector3(1, 1, 1),      // Farbe der Wolken je Planet (05c: gelbe Schwefelwolken, graue Asche …)
};

/* 3D-Rauschen für Wolken: eine Textur für alle Shader. clone() gibt dieselbe Textur zurück, weil three.js
   Uniforms der eingebauten Materialien kopiert (sonst läge die Textur einmal je Material im Speicher). */
export const NOISE3 = makeNoise3D(9137);
NOISE3.clone = function () { return this; };

/* Himmelskörper am Himmel (Prompt 08), gefüllt von js/world/skybodies.js. Bis zu 8 Scheiben (Planeten, Monde)
   als echte Kugeln, 8 Lichtpunkte (ferne Planeten), 2 Kometen mit Schweifen, das Gürtelband, die Sonne
   (Grösse und Farbe je Abstand und Sterntyp) und – auf einer Gasriesen-Plattform – die Wolkenbänder unten. */
const v3 = () => new THREE.Vector3(), v4 = () => new THREE.Vector4();
const arr = (n, f) => Array.from({ length: n }, f);
export const MAX_DISCS = 8, MAX_POINTS = 8, MAX_COMETS = 2;
export const SKYB = {
  soil: { value: new THREE.Vector3(0.045, 0.06, 0.07) },      // Farbe hinter Ritzen im Gelände (setAir in renderer.js)
  n: { value: 0 },
  dir: { value: arr(MAX_DISCS, v3) },      // Richtung (Welt)
  geo: { value: arr(MAX_DISCS, v4) },      // Winkel-Radius, Art, Seed, Drehung
  c1: { value: arr(MAX_DISCS, v3) }, c2: { value: arr(MAX_DISCS, v3) }, c3: { value: arr(MAX_DISCS, v3) },
  atm: { value: arr(MAX_DISCS, v3) },      // Farbe des Atmosphären-Rands
  par: { value: arr(MAX_DISCS, v4) },      // je Art (Wasser, Wolken, Rand-Stärke, Glut)
  axis: { value: arr(MAX_DISCS, v3) },     // Drehachse (Welt)
  ring: { value: arr(MAX_DISCS, v4) },     // Ringe innen, aussen (× Radius), Deckkraft, an
  ringC: { value: arr(MAX_DISCS, v3) },
  ptDir: { value: arr(MAX_POINTS, v3) }, ptCol: { value: arr(MAX_POINTS, v3) },
  cHead: { value: arr(MAX_COMETS, v3) }, cIon: { value: arr(MAX_COMETS, v3) }, cDust: { value: arr(MAX_COMETS, v3) },
  cPar: { value: arr(MAX_COMETS, v4) },    // Helligkeit, Koma-Radius, Schweifbreite, an
  here: { value: v4() },                   // auf einem Kometen: Aktivität, –, –, an
  hereIon: { value: v3() }, hereDust: { value: v3() },
  belt: { value: v4() },                   // Gürtelband: Normale (Welt), Stärke
  sun: { value: new THREE.Vector4(0.0055, 1, 1, 1) },   // Winkel-Radius, Farbe (r, g, b)
  gas: { value: v4() },                    // Gasriese unten: an, Seed, Bänder, Sturm
  gasC1: { value: v3() }, gasC2: { value: v3() }, gasC3: { value: v3() },
  time: { value: 0 },
  px: { value: 0.001 },                    // Winkel eines Bildpunkts (für weiche Ränder)
  gain: { value: 1 },                      // Helligkeit der Körper (bei Tag angehoben: sie sind immer voll von der Sonne beschienen)
};

/* Gemeinsamer GLSL-Teil: Daten der Atmosphäre und die Streuungs-Rechnung */
const COMMON = /* glsl */`
struct AtmoP {
  vec3 center; vec3 camRel; float radius; float top;
  vec3 betaR; float betaM; float hR; float hM; float mieG;
  vec3 sunDir; vec3 sunE; vec3 moonDir; vec3 moonE; vec3 night; float camDay;
  vec4 cloudP; vec4 cloudW; vec3 keyDir; vec4 fog; vec3 fogCol; vec3 cloudCol;
};
uniform AtmoP uAtmo;
uniform highp sampler3D uNoise3;

// 3D-Rauschen aus der Textur: 16 Gitterzellen je Wiederholung, Mittel 0,5, Streuung 0,15
float apNoise(vec3 p) { return textureLod(uNoise3, p * 0.0625, 0.0).r; }

// Bedeckung je Gegend: Grundwert des Wetters, dazu grosse Flecken (Wetterfronten, Lücken)
float apCover(vec3 p) {
  float c = uAtmo.cloudP.z;
  float reg = apNoise(p * (1.0 / 60000.0) + vec3(3.7, 1.1, 8.3)) * 0.6 + apNoise(p * (1.0 / 21000.0) + vec3(9.1, 4.4, 2.2)) * 0.4;
  return clamp(c + (reg - 0.5) * 4.0 * sqrt(c * (1.0 - c)), 0.0, 1.0);
}

// Wolkendichte am Punkt p (relativ zur Planetenmitte), 0 = klare Luft. oct = Feinheit (in der Ferne weniger Oktaven).
// Das Rauschen wird auf seine Streuung bezogen: so bleibt die Bedeckung gleich, egal wie viele Oktaven gerechnet werden.
// Aus grosser Ferne (All): Wolkenfelder und Wirbel aus grossen Rauschen, ohne die kleinen Formen
float apCloudFar(vec3 p, float h) {
  float n = apNoise(p * (1.0 / 150000.0) + vec3(2.1, 5.3, 0.7)) * 0.5 + apNoise(p * (1.0 / 55000.0) + vec3(3.7, 1.1, 8.3)) * 0.3
    + apNoise(p * (1.0 / 24000.0) + vec3(6.2, 2.9, 4.4)) * 0.2;
  float cf = uAtmo.cloudP.z + (n - 0.5) * 2.4;
  return (smoothstep(0.42, 0.78, cf) * 1.3 + smoothstep(0.3, 0.5, cf) * 0.08) * smoothstep(0.0, 0.1, h) * (1.0 - smoothstep(0.5, 1.0, h));
}

// cov: Bedeckung am Ort (apCover), kann für einen ganzen Strahl einmal gerechnet werden
// far: 0 = nah (einzelne Wolken), 1 = aus grosser Ferne (nur noch Wolkenfelder, sonst flimmern die kleinen Formen)
float apCloudC(vec3 p, float oct, float cov, float far) {
  float h = (length(p) - uAtmo.radius - uAtmo.cloudP.x) / (uAtmo.cloudP.y - uAtmo.cloudP.x);
  if (h <= 0.0 || h >= 1.0 || cov < 0.01) return 0.0;
  if (far > 0.999) return apCloudFar(p, h);
  vec3 q = p * (1.0 / 4200.0) + uAtmo.cloudW.xyz;
  float n = 0.0, s = 0.0, v = 0.0, a = 1.0;
  for (int i = 0; i < 5; i++) {
    float w = clamp(oct - float(i), 0.0, 1.0);
    if (w <= 0.0) break;
    n += a * w * apNoise(q); s += a * w; v += a * a * w;
    q = q * 2.13 + vec3(5.3, 1.7, 9.2); a *= 0.5;
  }
  float sd = 0.15 * sqrt(v) / s;
  float z = (n / s - 0.5) / sd;                 // Abweichung in Streuungen
  float th = (0.5 - cov) * 3.2;                 // Schwelle: Bedeckung 0,5 → halber Himmel
  // Flache Unterseite, nach oben runde, schmaler werdende Kuppen
  float e = z - th - h * h * 2.2;
  float dn = max(e, 0.0) * 3.0 * smoothstep(0.0, 0.05, h) * (1.0 + uAtmo.cloudP.w * 1.5);
  if (far > 0.001) dn = mix(dn, apCloudFar(p, h), far);
  return dn;
}
float apCloud(vec3 p, float oct) { return apCloudC(p, oct, apCover(p), 0.0); }

// Schnitt Strahl/Kugel um die Planetenmitte. Über den Lotfusspunkt gerechnet (genauer mit 32 Bit bei 2600 km).
vec2 apSphere(vec3 o, vec3 d, float r) {
  float b = dot(o, d);
  vec3 q = o - d * b;
  float pq = length(q);
  if (pq > r) return vec2(1e20, -1e20);
  float h = sqrt((r - pq) * (r + pq));
  return vec2(-b - h, -b + h);
}
// Liegt die Kugel vor der Kamera? (vorbei: x = 1e20 > y)
bool apHit(vec2 t) { return t.x > 0.0 && t.x < t.y; }

// Chapman-Näherung (C. Schüler): optische Tiefe bis ins All, in Vielfachen von Skalenhöhe × Dichte am Punkt
float apChap(float x, float mu) {
  float c = sqrt(1.5707963 * x);
  if (mu >= 0.0) return c / ((c - 1.0) * mu + 1.0);
  float s = sqrt(max(0.0, 1.0 - mu * mu));
  float x0 = x * s;
  return 2.0 * sqrt(1.5707963 * x0) * exp(min(x - x0, 40.0)) - c / ((c - 1.0) * (-mu) + 1.0);
}

// Durchlässigkeit vom Punkt (Abstand r zur Mitte) bis zur Lichtquelle (mu = cos Winkel zu „oben“), mit Planetenschatten
vec3 apLightT(float r, float mu) {
  r = max(r, uAtmo.radius - 800.0);
  float h = r - uAtmo.radius;
  float oR = uAtmo.hR * exp(-h / uAtmo.hR) * apChap(r / uAtmo.hR, mu);
  float oM = uAtmo.hM * exp(-h / uAtmo.hM) * apChap(r / uAtmo.hM, mu);
  float k = uAtmo.radius / r;
  float muH = -sqrt(max(0.0, 1.0 - k * k));
  return exp(-(uAtmo.betaR * oR + uAtmo.betaM * 1.11 * oM)) * smoothstep(muH - 0.012, muH + 0.006, mu);
}

float apPhaseR(float mu) { return 0.0596831 * (1.0 + mu * mu); }
float apPhaseM(float mu, float g) {
  float g2 = g * g;
  return 0.1193662 * (1.0 - g2) * (1.0 + mu * mu) / ((2.0 + g2) * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-4), 1.5));
}

// Tageslicht an einem Ort (für das Umgebungslicht): 0 tiefe Nacht … 1 Tag
float apDay(float mu) { return smoothstep(-0.16, 0.12, mu); }

// Streulicht L und Durchlässigkeit T auf dem Strahl o + d·t von t0 bis t1, n Abschnitte.
// Ist die Kamera in der Luft, liegen die Abschnitte nahe der Kamera dichter (dort ist die Luft am dichtesten).
// cutT: bis zu dieser Strecke wird zusätzlich ein Zwischenstand gemerkt.
// Dazu Bodennebel / Sandsturm (06b): eigene Dichte mit Skalenhöhe über einer Bezugshöhe, eigene Farbe.
void apMarch(vec3 o, vec3 d, float t0, float t1, int n, float cutT, out vec3 L, out vec3 T, out vec3 Lc, out vec3 Tc) {
  float len = max(t1 - t0, 0.0);
  bool inside = length(o) < uAtmo.top;
  float odR = 0.0, odM = 0.0, odF = 0.0;
  vec3 sR = vec3(0.0), sM = vec3(0.0), mR = vec3(0.0), mM = vec3(0.0), sF = vec3(0.0);
  bool moonOn = uAtmo.moonE.b > 1e-5;
  bool fogOn = uAtmo.fog.x > 0.0;
  Lc = vec3(0.0); Tc = vec3(1.0);
  bool cut = false;
  float muS = dot(d, uAtmo.sunDir), muM = dot(d, uAtmo.moonDir);
  vec3 phS = uAtmo.betaR * apPhaseR(muS), phM = uAtmo.betaR * apPhaseR(muM);
  float pmS = uAtmo.betaM * apPhaseM(muS, uAtmo.mieG), pmM = uAtmo.betaM * apPhaseM(muM, uAtmo.mieG);
  // Nebel: vorwärts streuend, dazu Licht von überall (Himmel, Mond) – sonst wäre er im Schatten schwarz
  // Unter dichten, dunklen Wolken ist auch der Nebel grauer
  float fogGloom = 1.0 - 0.5 * uAtmo.cloudP.z * uAtmo.cloudP.z - 0.3 * uAtmo.cloudP.w;
  vec3 fogS = uAtmo.fogCol * uAtmo.fog.x * (apPhaseM(muS, 0.5) * 0.5 + 0.05) * fogGloom;
  vec3 fogA = uAtmo.fogCol * (uAtmo.sunE * 0.03 * uAtmo.camDay + uAtmo.moonE * 0.08 + uAtmo.night * 3.0) * fogGloom;
  for (int i = 0; i < 24; i++) {
    if (i >= n) break;
    float s0 = float(i) / float(n), s1 = float(i + 1) / float(n);
    if (inside) { s0 *= s0; s1 *= s1; }
    float ta = t0 + len * s0, tb = t0 + len * s1, ds = tb - ta, t = 0.5 * (ta + tb);
    if (!cut && t > cutT) {
      cut = true;
      Tc = exp(-(uAtmo.betaR * odR + uAtmo.betaM * 1.11 * odM + uAtmo.fog.x * odF));
      Lc = uAtmo.sunE * (phS * sR + pmS * sM + (uAtmo.betaR * sR + uAtmo.betaM * sM) * 0.035 + fogS * sF) + uAtmo.moonE * (phM * mR + pmM * mM)
        + fogA * (1.0 - exp(-uAtmo.fog.x * odF));
    }
    vec3 p = o + d * t;
    // Höhe nach unten begrenzt: Schürzen der Gelände-Kacheln hängen bis viele km unter den Boden, dort wäre die Luft sonst extrem dicht
    float r = length(p), h = max(r - uAtmo.radius, -800.0);
    float dR = exp(-h / uAtmo.hR) * ds, dM = exp(-h / uAtmo.hM) * ds;
    float dF = fogOn ? exp(-max(h - uAtmo.fog.z, 0.0) / uAtmo.fog.y) * ds : 0.0;
    odR += dR * 0.5; odM += dM * 0.5; odF += dF * 0.5;
    vec3 vt = exp(-(uAtmo.betaR * odR + uAtmo.betaM * 1.11 * odM + uAtmo.fog.x * odF));
    vec3 up = p / r;
    vec3 ls = apLightT(r, dot(up, uAtmo.sunDir)) * vt;
    sR += ls * dR; sM += ls * dM; sF += ls * dF;
    if (moonOn) { vec3 lm = apLightT(r, dot(up, uAtmo.moonDir)) * vt; mR += lm * dR; mM += lm * dM; }
    odR += dR * 0.5; odM += dM * 0.5; odF += dF * 0.5;
  }
  T = exp(-(uAtmo.betaR * odR + uAtmo.betaM * 1.11 * odM + uAtmo.fog.x * odF));
  // Einfachstreuung + grobe Näherung für Mehrfachstreuung (Licht von überall her, hellt den Himmel in der Dämmerung auf)
  L = uAtmo.sunE * (phS * sR + pmS * sM + (uAtmo.betaR * sR + uAtmo.betaM * sM) * 0.035 + fogS * sF)
    + uAtmo.moonE * (phM * mR + pmM * mM);
  L += uAtmo.night * (1.0 - T) + fogA * (1.0 - exp(-uAtmo.fog.x * odF));
  if (!cut) { Lc = L; Tc = T; }
}
`;

/* ---------- Luftperspektive für alle Materialien (ersetzt den Nebel von three.js) ---------- */
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
varying vec3 vApL; varying vec3 vApT; varying float vApAmb; varying float vApCloud;
${COMMON}
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
{
  // Zeichen-Position der Ecke (aus der Kamerasicht zurückgerechnet, gilt auch für Instanzen und Wind)
  vec3 apW = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);
  vec3 dv = apW - cameraPosition;
  float len = length(dv);
  vec3 d = dv / max(len, 1e-3);
  vec3 o = uAtmo.camRel;
  vec2 ta = apSphere(o, d, uAtmo.top);
  float t0 = max(ta.x, 0.0), t1 = min(ta.y, len);
  // Nicht unter den Boden weiterrechnen (Schürzen der Kacheln hängen tief hinunter, sonst helle Linien aus dem All)
  vec2 tg = apSphere(o, d, uAtmo.radius - 300.0);
  if (tg.x > 0.0) t1 = min(t1, tg.x);
  vec3 lc, tc;
  if (t1 > t0) apMarch(o, d, t0, t1, 4, 1e20, vApL, vApT, lc, tc);
  else { vApL = vec3(0.0); vApT = vec3(1.0); }
  vec3 up = normalize(apW - uAtmo.center);
  vApAmb = clamp((apDay(dot(up, uAtmo.sunDir)) + 0.03) / (uAtmo.camDay + 0.03), 0.0, 1.0);
  // Wolkenschatten (06b): vom Punkt zum Hauptlicht bis in die Wolkenschicht, dort die Dichte nachsehen
  vApCloud = 1.0;
  if (uAtmo.cloudP.z > 0.01) {
    vec3 pr = apW - uAtmo.center;
    float mid = uAtmo.radius + mix(uAtmo.cloudP.x, uAtmo.cloudP.y, 0.3);
    if (dot(pr, pr) < mid * mid) {
      vec3 pc = pr + uAtmo.keyDir * apSphere(pr, uAtmo.keyDir, mid).y;
      float dc = apCloudC(pc, 2.0, apCover(pc), smoothstep(60000.0, 350000.0, len));
      vApCloud = mix(1.0, 0.16, 1.0 - exp(-dc * 1.8));
    }
  }
}
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
varying vec3 vApL; varying vec3 vApT; varying float vApAmb; varying float vApCloud;
#endif`;
THREE.ShaderChunk.fog_fragment = '';
// Vor der Tonwert-Abbildung anwenden (der three.js-Nebel käme erst danach)
THREE.ShaderChunk.opaque_fragment = `#ifdef USE_FOG
outgoingLight = outgoingLight * vApT + vApL;
#endif
` + THREE.ShaderChunk.opaque_fragment;
THREE.ShaderChunk.lights_fragment_maps += `
#ifdef USE_FOG
  #if defined( RE_IndirectDiffuse )
    irradiance *= vApAmb;
    #if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG )
      iblIrradiance *= vApAmb;
    #endif
  #endif
  #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
    radiance *= vApAmb;
  #endif
#endif`;
// Wolkenschatten: nur das Hauptlicht (Sonne bzw. Mond) wird abgedunkelt
for (const fn of ['getDirectionalLightInfo( directionalLight, directLight );', 'getSunLightInfo( sunLight, directLight );']) {
  THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(fn, fn + `
		#ifdef USE_FOG
		directLight.color *= vApCloud;
		#endif`);
}
// Alle eingebauten Materialien mit Nebel bekommen die Atmosphäre und das Wolken-Rauschen als Uniform
for (const k in THREE.ShaderLib) {
  const u = THREE.ShaderLib[k].uniforms;
  if (u && u.fogDensity) { u.uAtmo = { value: ATMO }; u.uNoise3 = { value: NOISE3 }; }
}
/* GLSL-Teil für andere Shader (Wolken, Wetter) */
export const ATMO_GLSL = COMMON;

/* ---------- Wolkenschatten am Ort der Kamera (für die Belichtung) ----------
   Dieselbe Rechnung wie der Wolkenschatten im Shader (apNoise, apCover, apCloudC mit zwei Oktaven), nur hier im
   Hauptprogramm für eine einzige Stelle: Wie viel Hauptlicht (Sonne oder Mond) schlucken die Wolken über der Kamera?
   0 = freie Sicht zum Licht, 1 = dichte Wolke davor. Der Renderer stellt damit Belichtung und Streulicht ein. */
const N3 = NOISE3.image.data, N3S = NOISE3.image.width;
const wrap3 = (i) => ((i % N3S) + N3S) % N3S;
function noise3(x, y, z) {
  // wie textureLod im Shader: 16 Gitterzellen je Wiederholung, weich zwischen den Bildpunkten, endlos wiederholt
  const fx = x * 0.0625 * N3S - 0.5, fy = y * 0.0625 * N3S - 0.5, fz = z * 0.0625 * N3S - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), z0 = Math.floor(fz);
  const tx = fx - x0, ty = fy - y0, tz = fz - z0;
  const xa = wrap3(x0), xb = wrap3(x0 + 1), ya = wrap3(y0) * N3S, yb = wrap3(y0 + 1) * N3S;
  const za = wrap3(z0) * N3S * N3S, zb = wrap3(z0 + 1) * N3S * N3S;
  const lo = (N3[za + ya + xa] * (1 - tx) + N3[za + ya + xb] * tx) * (1 - ty) + (N3[za + yb + xa] * (1 - tx) + N3[za + yb + xb] * tx) * ty;
  const hi = (N3[zb + ya + xa] * (1 - tx) + N3[zb + ya + xb] * tx) * (1 - ty) + (N3[zb + yb + xa] * (1 - tx) + N3[zb + yb + xb] * tx) * ty;
  return (lo * (1 - tz) + hi * tz) / 255;
}
/* Schatten an einer Stelle (x, y, z relativ zur Planetenmitte) in Richtung des Hauptlichts */
function cloudShadePoint(x, y, z) {
  const A = ATMO, k = A.keyDir, mid = A.radius + A.cloudP.x + (A.cloudP.y - A.cloudP.x) * 0.3;
  const rr = x * x + y * y + z * z;
  if (rr >= mid * mid) return 0;                              // über den Wolken
  // Strahl zum Licht bis in die Wolkenschicht (ferner Schnittpunkt mit der Kugel „mid“)
  const b = x * k.x + y * k.y + z * k.z, t = -b + Math.sqrt(Math.max(0, b * b - (rr - mid * mid)));
  const px = x + k.x * t, py = y + k.y * t, pz = z + k.z * t;
  // Bedeckung der Gegend (apCover)
  const c = A.cloudP.z;
  const reg = noise3(px / 60000 + 3.7, py / 60000 + 1.1, pz / 60000 + 8.3) * 0.6 + noise3(px / 21000 + 9.1, py / 21000 + 4.4, pz / 21000 + 2.2) * 0.4;
  const cov = Math.min(1, Math.max(0, c + (reg - 0.5) * 4 * Math.sqrt(c * (1 - c))));
  if (cov < 0.01) return 0;
  // Dichte der Wolke (apCloudC, zwei Oktaven, nah)
  const h = (Math.sqrt(px * px + py * py + pz * pz) - A.radius - A.cloudP.x) / (A.cloudP.y - A.cloudP.x);
  if (h <= 0 || h >= 1) return 0;
  const qx = px / 4200 + A.cloudW.x, qy = py / 4200 + A.cloudW.y, qz = pz / 4200 + A.cloudW.z;
  const n = noise3(qx, qy, qz) + 0.5 * noise3(qx * 2.13 + 5.3, qy * 2.13 + 1.7, qz * 2.13 + 9.2);
  const zs = (n / 1.5 - 0.5) / (0.15 * Math.sqrt(1.25) / 1.5);   // Abweichung in Streuungen
  const e = zs - (0.5 - cov) * 3.2 - h * h * 2.2;
  const dn = Math.max(e, 0) * 3 * THREE.MathUtils.smoothstep(h, 0, 0.05) * (1 + A.cloudP.w * 1.5);
  return 1 - Math.exp(-dn * 1.8);
}
/* Mittel über die Stelle selbst und vier Punkte 60 m daneben: so zuckt der Wert am Wolkenrand nicht */
export function cloudShade(rel) {
  if (ATMO.cloudP.z <= 0.01) return 0;
  let s = cloudShadePoint(rel.x, rel.y, rel.z) * 2;
  s += cloudShadePoint(rel.x + 60, rel.y, rel.z) + cloudShadePoint(rel.x - 60, rel.y, rel.z);
  s += cloudShadePoint(rel.x, rel.y, rel.z + 60) + cloudShadePoint(rel.x, rel.y, rel.z - 60);
  return s / 6;
}

/* ---------- Himmel ---------- */
const SKY_FRAG = /* glsl */`
${COMMON}
uniform mat3 uToSky; uniform vec4 uRing; uniform vec3 uAxis;
uniform int uBN; uniform vec3 uBDir[8]; uniform vec4 uBGeo[8]; uniform vec3 uBC1[8]; uniform vec3 uBC2[8]; uniform vec3 uBC3[8];
uniform vec3 uBAtm[8]; uniform vec4 uBPar[8]; uniform vec3 uBAxis[8]; uniform vec4 uBRing[8]; uniform vec3 uBRingC[8];
uniform vec3 uPtDir[8]; uniform vec3 uPtCol[8];
uniform vec3 uCHead[2]; uniform vec3 uCIon[2]; uniform vec3 uCDust[2]; uniform vec4 uCPar[2];
uniform vec4 uCHere; uniform vec3 uCHereIon; uniform vec3 uCHereDust;
uniform vec3 uSoil; uniform vec4 uBelt; uniform vec4 uSun; uniform vec4 uGas; uniform vec3 uGasC1; uniform vec3 uGasC2; uniform vec3 uGasC3;
uniform float uTime; uniform float uPx; uniform float uBodyGain;
varying vec3 vDir;

float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 hash33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p, int oct) { float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { if (i >= oct) break; s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }

// Sterne: ein Stern je Zelle eines Gitters auf der Himmelskugel, Helligkeit stark gestreut
vec3 starLayer(vec3 sd, float scale, float thresh) {
  vec3 g = sd * scale, c = floor(g);
  vec3 h = hash33(c);
  if (h.z < thresh) return vec3(0.0);
  vec3 sp = c + 0.25 + 0.5 * h;
  float dist = length(cross(normalize(sp), sd)) * scale;
  float b = pow((h.z - thresh) / (1.0 - thresh), 4.0);
  vec3 col = mix(vec3(1.0, 0.78, 0.6), vec3(0.72, 0.84, 1.0), h.x);
  return col * b * exp(-dist * dist * 55.0);
}


// Drehung um eine Achse (Rodrigues)
vec3 rotAx(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
// Basis um eine Achse (für Breite/Länge auf Kugeln)
void axBasis(vec3 ax, out vec3 b1, out vec3 b2) {
  b1 = normalize(cross(ax, abs(ax.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  b2 = cross(ax, b1);
}

// Gasriese: Wolkenbänder mit Verwirbelung, feine Streifen, ein grosser Sturm und kleine Wirbel.
// q = Richtung auf der Kugel, ax = Drehachse, par.x = Zahl der Bänder, par.y = Sturmgrösse, seed = Zufall
vec3 gasSurface(vec3 q, vec3 ax, vec3 c1, vec3 c2, vec3 c3, vec4 par, float seed) {
  vec3 b1, b2; axBasis(ax, b1, b2);
  float y = dot(q, ax), lon = atan(dot(q, b2), dot(q, b1));
  vec3 sp = q * 2.6 + seed;
  float warp = fbm(sp, 4) - 0.5;
  float jet = fbm(vec3(y * 9.0, lon * 1.3, seed), 3) - 0.5;          // Strahlströme: Verwirbelung entlang der Bänder
  float yy = y + warp * 0.09 + jet * 0.05 * sin(lon * 3.0 + seed);
  float band = sin(yy * par.x + seed) * 0.5 + 0.5;
  float fine = sin(yy * par.x * 2.9 + 1.3 + warp * 5.0) * 0.5 + 0.5;
  vec3 col = mix(c2, c1, smoothstep(0.2, 0.8, band));
  col = mix(col, mix(c1, c2, 0.35) * 1.08, fine * 0.28);
  col *= 0.9 + 0.2 * fbm(q * 14.0 + seed * 3.1, 3);
  // Grosser Sturm: ovales Auge mit Spiralen auf der Südhalbkugel
  float lat0 = -0.33, lon0 = seed * 1.7;
  float dl = atan(sin(lon - lon0), cos(lon - lon0));
  vec2 sv = vec2(dl * 0.55, (y - lat0) * 2.0) / max(par.y, 0.02);
  float sd = length(sv);
  if (sd < 2.2) {
    float sw = atan(sv.y, sv.x) + sd * 3.2;
    float spiral = 0.5 + 0.5 * sin(sw * 2.0 + fbm(vec3(sv * 3.0, seed), 2) * 3.0);
    float eye = 1.0 - smoothstep(0.55, 1.0, sd);
    col = mix(col, mix(c3, c3 * 0.75 + c1 * 0.25, spiral), eye * 0.85);
    col = mix(col, c1 * 1.1, (1.0 - smoothstep(0.9, 1.5, sd)) * smoothstep(0.85, 1.0, sd) * 0.5);    // heller Saum
  }
  // kleine weisse Wirbel entlang einiger Bänder
  float ov = fbm(vec3(lon * 6.0, y * 40.0, seed + 5.0), 2);
  col = mix(col, c1 * 1.15, smoothstep(0.72, 0.8, ov) * smoothstep(0.6, 0.9, fine) * 0.6);
  return col;
}

// Farbe einer Himmels-Scheibe (rgb) und Deckung (a) für den Blickstrahl d
vec4 bodyColor(int i, vec3 d) {
  vec3 C = uBDir[i];
  vec4 G = uBGeo[i];
  float s = sin(G.x);
  vec3 o = -C;                                  // Kamera relativ zur Kugel (Abstand 1)
  float a = length(cross(d, C));
  float px = uPx;                               // Winkel eines Bildpunkts
  vec2 hs = apSphere(o, d, s);
  bool ball = apHit(hs);
  vec3 ax = uBAxis[i];
  vec3 n = ball ? (o + d * hs.x) / s : normalize(d - C * dot(d, C));
  float cover = clamp((s - a) / px + 0.5, 0.0, 1.0);    // weicher Rand (Kantenglättung)
  vec4 res = vec4(0.0);
  float kind = G.y, seed = G.z;
  vec3 sunD = uAtmo.sunDir;
  if (cover > 0.0) {
    vec3 q = rotAx(n, ax, G.w);                 // Oberfläche dreht sich mit dem Körper
    float lit = dot(n, sunD);
    float mu = max(dot(n, -d), 0.0);
    vec3 alb, em = vec3(0.0);
    vec4 P = uBPar[i];
    if (kind < 0.5) {                           // Gestein: Maria, Krater, helle Strahlen
      float m = smoothstep(0.42, 0.62, fbm(q * 2.2 + seed, 4)) * P.x;
      float cr = fbm(q * 9.0 + seed * 1.3, 3);
      float pits = smoothstep(0.62, 0.7, fbm(q * 22.0 + seed, 2));
      alb = mix(uBC1[i], uBC2[i], m) * (0.8 + 0.34 * cr) * (1.0 - 0.25 * pits);
      alb = mix(alb, uBC3[i], P.y * smoothstep(0.6, 0.9, fbm(q * 5.0 - seed, 3)));      // Eis/Reif (Kometen)
    } else if (kind < 1.5) {                    // belebte Welt: Meere, Land, Pole, Wolken
      float h = fbm(q * 1.7 + seed, 5) + 0.12 * fbm(q * 6.0 + seed, 3);
      float thr = 0.53 + (P.x - 0.5) * 0.34;
      float land = smoothstep(thr - 0.006, thr + 0.006, h);
      vec3 ground = mix(uBC2[i], uBC2[i] * vec3(0.72, 0.78, 0.7), smoothstep(0.4, 0.7, fbm(q * 5.0 - seed, 3)));
      ground = mix(ground, vec3(0.42, 0.34, 0.24), smoothstep(0.2, 0.5, h - thr) * 0.5);
      vec3 sea = mix(uBC1[i], uBC1[i] * 0.55, smoothstep(0.0, 0.12, thr - h));
      alb = mix(sea, ground, land);
      float lat = abs(dot(q, ax));
      alb = mix(alb, vec3(0.85, 0.88, 0.92), smoothstep(0.86, 0.92, lat + 0.06 * fbm(q * 8.0, 2)) * P.w);
      // Glanz der Sonne auf dem Wasser
      float sp = pow(max(dot(reflect(d, n), sunD), 0.0), 60.0) * (1.0 - land) * 0.9;
      em += vec3(1.0, 0.95, 0.85) * sp * max(lit, 0.0);
      // Wolken: in die Länge gezogen, ziehen langsam
      vec3 qc = rotAx(q, ax, uTime * 0.004);
      vec3 b1, b2; axBasis(ax, b1, b2);
      vec3 qs = vec3(dot(qc, b1) * 2.0, dot(qc, ax) * 5.0, dot(qc, b2) * 2.0);
      float cl = smoothstep(0.58 - P.y * 0.3, 0.74 - P.y * 0.3, fbm(qs + seed * 2.0 + fbm(qc * 3.0, 2) * 1.5, 5));
      alb = mix(alb, uBC3[i], cl * 0.92);
      em *= 1.0 - cl;
    } else if (kind < 2.5) {                    // Gasriese
      alb = gasSurface(q, ax, uBC1[i], uBC2[i], uBC3[i], P, seed);
      alb *= 0.72 + 0.28 * mu;                  // Randverdunkelung
    } else if (kind < 3.5) {                    // Eis: hell, Risse
      float crack = 1.0 - smoothstep(0.0, 0.04, abs(fbm(q * 6.0 + seed, 4) - 0.5));
      alb = mix(uBC1[i] * (0.88 + 0.2 * fbm(q * 3.0, 3)), uBC2[i], crack * 0.6);
    } else {                                    // Lava: dunkle Kruste, glühende Adern
      float v = 1.0 - abs(fbm(q * 4.0 + seed, 5) * 2.0 - 1.0);
      alb = uBC1[i] * (0.6 + 0.5 * fbm(q * 10.0, 3));
      em = uBC2[i] * smoothstep(0.86, 0.97, v) * P.w;
    }
    // Ringschatten auf der Kugel
    vec4 R = uBRing[i];
    if (R.w > 0.5 && ball) {
      vec3 ph = o + d * hs.x;
      float t2 = -dot(ph, ax) / dot(sunD, ax);
      if (t2 > 0.0) { float rr = length(ph + sunD * t2) / s; if (rr > R.x && rr < R.y) alb *= 1.0 - R.z * 0.6; }
    }
    float wrap = smoothstep(-0.06, 0.3, lit) * max(lit, 0.0) + 0.012 * smoothstep(-0.3, 0.1, lit);
    vec3 col = alb * wrap * 1.05 + em;
    // Atmosphären-Rand: zur Sonne hin hell, auf der Nachtseite ein feiner Saum
    float rim = pow(1.0 - mu, 3.0) * uBPar[i].z;
    col += uBAtm[i] * rim * (smoothstep(-0.25, 0.35, lit) * 0.7 + 0.02);
    res = vec4(col * uBodyGain, cover);
  }
  // Lichtsaum ausserhalb der Scheibe (Atmosphäre)
  if (uBPar[i].z > 0.01 && a > s) {
    float x = (a - s) / (s * 0.06 + px * 1.5);
    float sideLit = smoothstep(-0.05, 0.5, dot(normalize(d - C * dot(d, C)), sunD));
    res.rgb += uBAtm[i] * exp(-x * x) * 0.5 * uBPar[i].z * sideLit;
    res.a = max(res.a, exp(-x * x) * 0.6 * uBPar[i].z * sideLit);
  }
  // Ringe
  vec4 R = uBRing[i];
  if (R.w > 0.5) {
    float dn = dot(d, ax);
    float tr = -dot(o, ax) / dn;
    if (tr > 0.0 && (!ball || tr < hs.x)) {
      vec3 pr = o + d * tr;
      float rr = length(pr) / s;
      if (rr > R.x && rr < R.y) {
        float f = (rr - R.x) / (R.y - R.x);
        float bands = 0.55 + 0.45 * sin(f * 61.0 + seed) * sin(f * 23.0 + 1.0) + 0.3 * vnoise(vec3(f * 180.0, seed, 0.0));
        float al = R.z * clamp(bands, 0.0, 1.0) * smoothstep(0.0, 0.05, f) * (1.0 - smoothstep(0.9, 1.0, f));
        float shadow = apHit(apSphere(pr, sunD, s)) ? 0.04 : 1.0;
        float side = abs(dot(sunD, ax));       // flach beleuchtete Ringe sind dunkler
        vec3 rc = uBRingC[i] * shadow * (0.25 + 0.75 * sqrt(side));
        res.rgb = mix(res.rgb, rc, al);
        res.a = max(res.a, al);
      }
    }
  }
  return res;
}

// Schweif als weiches Band entlang eines Grosskreises von A (Kopf) nach B (Ende)
float tailGlow(vec3 d, vec3 A, vec3 B, float w, float seed) {
  vec3 nr = cross(A, B);
  float ln = length(nr);
  if (ln < 1e-5) return 0.0;
  nr /= ln;
  float total = atan(ln, dot(A, B));
  float perp = dot(d, nr);
  vec3 dp = normalize(d - nr * perp);
  float along = atan(dot(cross(A, dp), nr), dot(A, dp));
  float t = along / total;
  if (t < -0.05 || t > 1.05) return 0.0;
  float width = w * (0.18 + 1.3 * clamp(t, 0.0, 1.0));
  float g = exp(-perp * perp / (width * width));
  float streak = 0.65 + 0.7 * vnoise(vec3(perp / width * 2.5, t * 3.0 - uTime * 0.01, seed));
  return g * streak * smoothstep(-0.05, 0.03, t) * pow(1.0 - clamp(t, 0.0, 1.0), 1.4);
}

void main() {
  vec3 d = normalize(vDir);
  vec3 o = uAtmo.camRel;
  vec3 L = vec3(0.0), T = vec3(1.0), Lc = vec3(0.0), Tc = vec3(1.0);
  vec2 ta = apSphere(o, d, uAtmo.top);
  vec2 tg = apSphere(o, d, uAtmo.radius);
  bool ground = apHit(tg);
  float r0 = length(o);
  float camAlt = r0 - uAtmo.radius;

  if (ta.y > 0.0) {
    float t0 = max(ta.x, 0.0), t1 = ta.y;
    if (ground) t1 = min(t1, tg.x);
    apMarch(o, d, t0, t1, 12, 1e20, L, T, Lc, Tc);
  }

  // Hinter der Luft: Weltall mit Sternen, Milchstrasse, Mond, Planeten, Sonne
  vec3 bg = vec3(0.0);
  // Trifft der Strahl den Boden (nur in Ritzen zwischen Gelände-Kacheln sichtbar): ungefähre Bodenfarbe statt Schwarz
  if (ground) {
    vec3 ph = o + d * tg.x, nh = normalize(ph);
    float mu = dot(nh, uAtmo.sunDir);
    vec3 alb = uSoil;
    // Auf einer Gasriesen-Plattform: unten liegen die Wolkenbänder des Riesen (Prompt 08)
    if (uGas.x > 0.5) alb = gasSurface(nh, uAxis, uGasC1, uGasC2, uGasC3, vec4(uGas.z, uGas.w, 0.0, 0.0), uGas.y) * 0.9;
    bg = alb * uAtmo.sunE * 0.318 * max(mu, 0.0) * apLightT(uAtmo.radius + 10.0, mu) + uAtmo.night * 0.5;
  }
  if (!ground) {
    vec3 sd = uToSky * d;
    #ifndef ENV_PASS
    // Sterne gehen im hellen Himmel unter (wie echt): je heller das Streulicht, desto weniger sichtbar
    float skyLum = dot(L, vec3(0.3, 0.55, 0.15));
    float starVis = exp(-skyLum * 60.0);
    bg += (starLayer(sd, 170.0, 0.78) * 0.22 + starLayer(sd, 70.0, 0.955) * 0.9) * starVis;
    // Milchstrasse: ein breites, fleckiges Band
    float band = dot(sd, normalize(vec3(0.35, 0.62, -0.7)));
    float mw = exp(-band * band * 14.0) * (0.45 + 0.8 * fbm(sd * 9.0, 4)) * smoothstep(0.25, 0.6, fbm(sd * 3.0 + 7.0, 3) + 0.2);
    bg += vec3(0.010, 0.010, 0.014) * mw * starVis;
    // Ferne Planeten als helle Punkte
    for (int i = 0; i < 8; i++) {
      if (dot(uPtCol[i], uPtCol[i]) < 1e-8) continue;
      float a = length(cross(d, uPtDir[i]));
      if (dot(d, uPtDir[i]) > 0.0) bg += uPtCol[i] * (exp(-a * a * 2.2e6) * 2.5 + exp(-a * a * 1.5e5) * 0.04);
    }
    // Gürtel (auf einem Asteroiden): ein Band aus Staub und unzähligen Lichtpünktchen entlang der Bahnebene
    if (uBelt.w > 0.001) {
      float x = dot(d, uBelt.xyz);
      float band = exp(-x * x / 0.0022) * 0.7 + exp(-x * x / 0.02) * 0.3;
      bg += (vec3(0.0075, 0.0068, 0.006) * band + starLayer(sd, 320.0, 0.82) * 0.5 * exp(-x * x / 0.004)) * uBelt.w * starVis;
    }
    // Sonne: Scheibe mit Randverdunkelung, Korona mit Strahlen (aus dem All deutlich, in dichter Luft verdeckt)
    float cs = dot(d, uAtmo.sunDir);
    float sunR = uSun.x;
    vec3 sunTint = uSun.yzw;
    float aSun = length(cross(d, uAtmo.sunDir));
    if (cs > 0.0 && aSun < sunR * 14.0) {
      float x = aSun / sunR;
      vec3 b1, b2; axBasis(uAtmo.sunDir, b1, b2);
      float ang = atan(dot(d, b2), dot(d, b1));
      float streamer = 0.55 + 0.6 * vnoise(vec3(cos(ang) * 3.0, sin(ang) * 3.0, x * 0.25 + uTime * 0.003));
      float cor = (exp(-(x - 1.0) * 2.6) * 0.55 + exp(-(x - 1.0) * 0.45) * 0.07 * streamer) * step(1.0, x);
      bg += uAtmo.sunE * sunTint * cor * 0.06;
    }
    if (cs > cos(sunR)) {
      float x = aSun / sunR;
      bg += uAtmo.sunE * sunTint * 2200.0 * (0.0055 * 0.0055) / (sunR * sunR) * (1.0 - 0.6 * (1.0 - sqrt(max(0.0, 1.0 - x * x))));
    }
    // Lichthof um den hellsten Begleiter (Streuung in dünnem Dunst), stärker bei voller Phase
    float am = length(cross(d, uAtmo.moonDir));
    if (dot(d, uAtmo.moonDir) > 0.0) bg += uAtmo.moonE * (exp(-am * am * 1400.0) * 0.35 + exp(-am * am * 60.0) * 0.03);
    // Kometen in der Ferne: Koma, Gas- und Staubschweif (bei Tag kaum zu sehen)
    float cVis = exp(-skyLum * 18.0);
    for (int i = 0; i < 2; i++) {
      vec4 cp = uCPar[i];
      if (cp.w < 0.5) continue;
      float ion = tailGlow(d, uCHead[i], uCIon[i], cp.z, 1.0 + float(i));
      float dust = tailGlow(d, uCHead[i], uCDust[i], cp.z * 1.8, 7.0 + float(i));
      float ac = length(cross(d, uCHead[i]));
      float coma = dot(d, uCHead[i]) > 0.0 ? exp(-ac * ac / (cp.y * cp.y)) : 0.0;
      bg += (vec3(0.5, 0.72, 1.0) * ion * 0.07 + vec3(1.0, 0.9, 0.72) * dust * 0.05 + vec3(0.85, 1.0, 0.92) * coma * 0.35) * cp.x * cVis;
    }
    // Auf einem Kometen: der eigene Schweif zieht quer über den Himmel, weg von der Sonne; Gas- und Staubschimmer überall
    if (uCHere.w > 0.5) {
      float k = uCHere.x;
      float ai = acos(clamp(dot(d, uCHereIon), -1.0, 1.0)), ad = acos(clamp(dot(d, uCHereDust), -1.0, 1.0));
      vec3 b1, b2; axBasis(uCHereIon, b1, b2);
      float ang = atan(dot(d, b2), dot(d, b1));
      float rays = max(0.15, 0.55 + 0.75 * vnoise(vec3(cos(ang) * 9.0, sin(ang) * 9.0, ai * 2.0 - uTime * 0.02)));
      bg += vec3(0.45, 0.68, 1.0) * (exp(-ai * ai / 0.12) * 0.22 + exp(-ai * ai / 0.6) * 0.05) * rays * k;
      bg += vec3(1.0, 0.88, 0.7) * (exp(-ad * ad / 0.35) * 0.13 + exp(-ad * ad / 1.4) * 0.03) * k;
      bg += vec3(0.7, 0.85, 0.95) * 0.008 * k * (1.2 + dot(d, uAtmo.sunDir));
    }
    // Planeten und Monde als Kugeln (von fern nach nah)
    for (int i = 0; i < 8; i++) {
      if (i >= uBN) break;
      float ext = uBGeo[i].x * max(1.06, uBRing[i].w > 0.5 ? uBRing[i].y : 1.06) + 0.002;
      if (dot(d, uBDir[i]) < cos(ext)) continue;
      vec4 bc = bodyColor(i, d);
      bg = mix(bg, bc.rgb, bc.a);
    }
    #endif
  }

  // Ringe (falls der Planet welche hat): Ebene durch die Mitte, senkrecht zur Achse
  if (uRing.w > 0.5) {
    float dn = dot(d, uAxis);
    float tr = -dot(o, uAxis) / dn;
    if (tr > 0.0 && (!ground || tr < tg.x)) {
      vec3 pr = o + d * tr;
      float rr = length(pr);
      if (rr > uRing.x && rr < uRing.y) {
        float f = (rr - uRing.x) / (uRing.y - uRing.x);
        float bands = 0.55 + 0.45 * sin(f * 61.0) * sin(f * 23.0 + 1.0) + 0.3 * vnoise(vec3(f * 180.0));
        float alpha = uRing.z * clamp(bands, 0.0, 1.0) * smoothstep(0.0, 0.05, f) * (1.0 - smoothstep(0.9, 1.0, f));
        // Schatten des Planeten auf den Ringen
        vec2 sh = apSphere(pr, uAtmo.sunDir, uAtmo.radius);
        float lit = apHit(sh) ? 0.03 : 1.0;
        vec3 rc = vec3(0.86, 0.8, 0.7) * uAtmo.sunE * 0.16 * lit;
        bg = mix(bg, rc, alpha);
      }
    }
  }

  vec3 col = L + T * bg;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.z = gl_Position.w;     // genau auf der Fernebene: nur Pixel ohne Gelände werden gerechnet
}`;

function skyMaterial(defines) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAtmo: { value: ATMO },
      uToSky: { value: ATMO.toSky },
      uRing: { value: ATMO.ring },
      uAxis: { value: ATMO.axis },
      uNoise3: { value: NOISE3 },
      uBN: SKYB.n, uBDir: SKYB.dir, uBGeo: SKYB.geo, uBC1: SKYB.c1, uBC2: SKYB.c2, uBC3: SKYB.c3, uBAtm: SKYB.atm,
      uBPar: SKYB.par, uBAxis: SKYB.axis, uBRing: SKYB.ring, uBRingC: SKYB.ringC,
      uPtDir: SKYB.ptDir, uPtCol: SKYB.ptCol,
      uCHead: SKYB.cHead, uCIon: SKYB.cIon, uCDust: SKYB.cDust, uCPar: SKYB.cPar,
      uCHere: SKYB.here, uCHereIon: SKYB.hereIon, uCHereDust: SKYB.hereDust,
      uSoil: SKYB.soil, uBelt: SKYB.belt, uSun: SKYB.sun, uGas: SKYB.gas, uGasC1: SKYB.gasC1, uGasC2: SKYB.gasC2, uGasC3: SKYB.gasC3,
      uTime: SKYB.time, uPx: SKYB.px, uBodyGain: SKYB.gain,
    },
    defines,
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
  });
}

export function createSky() {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), skyMaterial({}));
  mesh.scale.setScalar(5000);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1000;      // nach allen festen Objekten: Pixel, die schon Gelände haben, fallen durch den Tiefentest
  // Für das Umgebungslicht: ohne Sonnenscheibe, Sterne und Mond (sonst helle Flecken in Spiegelungen)
  const envMesh = new THREE.Mesh(mesh.geometry, skyMaterial({ ENV_PASS: 1 }));
  envMesh.scale.setScalar(1000);
  return { mesh, envMesh, uniforms: mesh.material.uniforms, envUniforms: envMesh.material.uniforms };
}

/* ---------- Dieselbe Rechnung in JavaScript (für die Farbe des Sonnenlichts am Ort) ---------- */
function chap(x, mu) {
  const c = Math.sqrt(1.5707963 * x);
  if (mu >= 0) return c / ((c - 1) * mu + 1);
  const s = Math.sqrt(Math.max(0, 1 - mu * mu)), x0 = x * s;
  return 2 * Math.sqrt(1.5707963 * x0) * Math.exp(Math.min(x - x0, 40)) - c / ((c - 1) * -mu + 1);
}
/* Durchlässigkeit vom Punkt (Abstand r zur Mitte) zur Lichtquelle, mu = cos Winkel zwischen „oben“ und Licht */
export function lightTransmittance(r, mu, out) {
  const A = ATMO, h = r - A.radius;
  const oR = A.hR * Math.exp(-h / A.hR) * chap(r / A.hR, mu);
  const oM = A.hM * Math.exp(-h / A.hM) * chap(r / A.hM, mu);
  const k = A.radius / r, muH = -Math.sqrt(Math.max(0, 1 - k * k));
  const sh = THREE.MathUtils.smoothstep(mu, muH - 0.012, muH + 0.006);
  out.set(Math.exp(-(A.betaR.x * oR + A.betaM * 1.11 * oM)) * sh, Math.exp(-(A.betaR.y * oR + A.betaM * 1.11 * oM)) * sh, Math.exp(-(A.betaR.z * oR + A.betaM * 1.11 * oM)) * sh);
  return out;
}
export const dayLight = (mu) => THREE.MathUtils.smoothstep(mu, -0.16, 0.12);
