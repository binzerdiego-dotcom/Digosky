/* Planeten-Gelände (Prompt 05a): Würfel-Kugel mit Quadtree-Detailstufen pro Würfelseite.
   Nahe der Kamera teilen sich die Kacheln in vier feinere, in der Ferne fassen sie sich wieder zusammen.
   Die Kacheln rechnen zwei Web Worker (js/world/tileworker.js), das Spiel ruckelt beim Nachladen nicht.
   Gegen Risse und Aufploppen: Jede Ecke blendet mit der Entfernung weich in die Lage der gröberen Stufe
   über (Morph im Shader), dazu Schürzen am Kachelrand. Eine Kachel wird erst ersetzt, wenn ihre Nachfolger
   fertig sind – es entstehen keine Löcher.
   Der Planet „Erde“ liegt mit seinem Mittelpunkt RADIUS Meter unter dem Ursprung der Welt (0, -RADIUS, 0).
   „Oben“ ist überall die Richtung von der Planetenmitte weg (upAt). Abfragen für Physik und Pflanzen gehen
   über Richtungen (groundDir, heightDir, slopeDir, weightsDir); heightAt(x, z) gilt nur rund um den
   Startpunkt, wo „oben“ +Y ist (Aussenposten, Hauptmenü).
   Über dem Meer zeigt die Kachel die Wasseroberfläche (Höhe 0) mit Wellen und Schaum (06b); zu Fuss schwimmt man darin.
   Alles kommt aus dem Seed der Welt (js/world/planetshape.js).
   Prompt 05c: Jeder Planet hat seinen Radius und sein Profil (js/world/planettypes.js): Bodenfarben je
   Schicht, Flüssigkeit (Wasser, Säure oder glühende Lava), glatter Fels auf Kristallwelten. */
import * as THREE from 'three';
import { anchor, release, origin } from '../core/origin.js';
import { makeGroundTextures } from '../render/textures.js';
import { camera, quality } from '../render/renderer.js';
import { createShape, cubeToSphere, MAX_RELIEF } from './planetshape.js';
import { terrainProfile } from './planettypes.js';
import { buildTile } from './tilebuild.js';
import { tangentBasis } from './sphere.js';

export const RADIUS = 2600000;      // Radius der „Erde“ (m), wie im Steckbrief des Heimatsystems (andere Planeten: eigener Radius)
const SEGS = 32;                    // Felder je Kachelseite

/* ---------- Boden-Material: Gras, Erde, Fels mit Detail-Texturen, in der Ferne weich gemittelt ---------- */
let groundTex = null;
const texOrigin = { value: new THREE.Vector3() };
const planetCenter = { value: new THREE.Vector3() };     // Planetenmitte in Zeichen-Koordinaten
const TEX_PERIOD = 1050;
/* Wasser und Wetter (06b): Zeit für die Wellen, Wellenhöhe, Farbe flach/tief, Nässe des Bodens bei Regen */
export const waterU = {
  uWaterTime: { value: 0 }, uWaves: { value: 1 },
  uWaterShallow: { value: new THREE.Color(0.045, 0.2, 0.22) }, uWaterDeep: { value: new THREE.Color(0.01, 0.045, 0.1) },
  uWet: { value: 0 },
};
/* Farben des Bodens je Planet (05c): Faktoren auf die Textur-Farben von Bewuchs, Erde und Fels, dazu Sand und
   Schnee/Eis als feste Farbe, Glätte des Felsens, Lava statt Wasser */
const groundU = {
  uMulG: { value: new THREE.Vector3(1, 1, 1) }, uMulD: { value: new THREE.Vector3(1, 1, 1) }, uMulR: { value: new THREE.Vector3(1, 1, 1) },
  uSand: { value: new THREE.Vector3(0.46, 0.34, 0.19) }, uSnow: { value: new THREE.Vector3(0.84, 0.87, 0.92) },
  uRoughR: { value: 1 }, uLava: { value: 0 }, uLavaCol: { value: new THREE.Vector3(1, 0.3, 0.05) },
};
/* Mittlere Farbe einer Textur (linear), für die Umrechnung Ziel-Farbe → Faktor */
function textureAverage(tex) {
  const c = tex.image, g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height).data;
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const sum = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < d.length; i += 4 * 37) { sum[0] += lin(d[i]); sum[1] += lin(d[i + 1]); sum[2] += lin(d[i + 2]); n++; }
  return sum.map((v) => v / n);
}
let texAvg = null;
/* Wasser- oder Lavafarbe und Bodenfarben aus dem Profil des Planeten */
export function setGroundLook(profile) {
  groundTex ??= makeGroundTextures();
  texAvg ??= { g: textureAverage(groundTex.grass.map), d: textureAverage(groundTex.dirt.map), r: textureAverage(groundTex.rock.map) };
  const C = profile.colors;
  const f = (target, avg, out) => (target ? out.set(target[0] / avg[0], target[1] / avg[1], target[2] / avg[2]) : out.set(1, 1, 1));
  f(C?.cover, texAvg.g, groundU.uMulG.value); f(C?.dirt, texAvg.d, groundU.uMulD.value); f(C?.rock, texAvg.r, groundU.uMulR.value);
  groundU.uSand.value.set(...(C?.sand || [0.46, 0.34, 0.19]));
  groundU.uSnow.value.set(...(C?.snow || [0.84, 0.87, 0.92]));
  groundU.uRoughR.value = profile.roughRock;
  groundU.uLava.value = profile.liquid === 'lava' ? 1 : 0;
  waterU.uWaves.value = profile.liquid === 'lava' ? 0 : 1;
  setWaterColor(profile.liquidCol);
}
/* Felstextur und Fels-Farbe des Planeten (für die Gesteinsarten in js/world/rocks.js):
   tex = { map, normal }, avg = mittlere Farbe der Textur (linear), color = Albedo des Felsens am Boden (linear) */
export function rockLook() {
  groundTex ??= makeGroundTextures();
  texAvg ??= { g: textureAverage(groundTex.grass.map), d: textureAverage(groundTex.dirt.map), r: textureAverage(groundTex.rock.map) };
  const t = groundU.uMulR.value, a = texAvg.r;
  return { tex: groundTex.rock, avg: a, color: [a[0] * t.x, a[1] * t.y, a[2] * t.z] };
}
/* Wasserfarbe des Planeten (Farbe aus dem Steckbrief, z. B. '#2a7fb0'); flach heller und grünlicher, tief dunkel */
export function setWaterColor(hex) {
  const c = new THREE.Color(hex || '#2f86a8');
  waterU.uWaterShallow.value.copy(c).multiplyScalar(0.42).add(new THREE.Color(0.0, 0.05, 0.035));
  waterU.uWaterDeep.value.copy(c).multiplyScalar(0.1);
}
function groundMaterial() {
  groundTex ??= makeGroundTextures();
  const T = groundTex;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      tGrass: { value: T.grass.map }, tDirt: { value: T.dirt.map }, tRock: { value: T.rock.map },
      nGrass: { value: T.grass.normal }, nDirt: { value: T.dirt.normal }, nRock: { value: T.rock.normal },
      uTexOrigin: texOrigin, uCenter: planetCenter, ...waterU, ...groundU,
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aW; attribute vec4 aW2; attribute vec4 aBio; attribute vec3 aMorph; attribute vec3 aMorphN; attribute vec2 aRange;
        uniform vec3 uTexOrigin; uniform vec3 uCenter; varying vec3 vW; varying vec4 vW2; varying vec4 vBio; varying vec3 vTP; varying vec3 vTN; varying vec3 vUp;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        // Morph: mit der Entfernung weich in die Lage der gröberen Stufe übergehen
        float mk = smoothstep(aRange.x, aRange.y, distance((modelMatrix * vec4(position, 1.0)).xyz, cameraPosition));
        objectNormal = normalize(objectNormal + aMorphN * mk);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed += aMorph * mk;
        vW = aW; vW2 = aW2; vBio = aBio; vTN = objectNormal;
        vec3 wpos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vTP = wpos + uTexOrigin;
        vUp = normalize(wpos - uCenter);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D tGrass, tDirt, tRock, nGrass, nDirt, nRock;
        uniform float uWaterTime, uWaves, uWet; uniform vec3 uWaterShallow, uWaterDeep;
        uniform vec3 uMulG, uMulD, uMulR, uSand, uSnow, uLavaCol; uniform float uRoughR, uLava;
        float lavaGlow = 0.0;
        varying vec3 vW; varying vec4 vW2; varying vec4 vBio; varying vec3 vTP; varying vec3 vTN; varying vec3 vUp;
        vec3 TW; vec3 detN; float wSand; float wSnow; float wWater; vec3 waterN; float foam; vec2 wDet;
        // Wellen: Summe gerichteter Wellen (Tiefwasser: Geschwindigkeit nach Wellenlänge). Die Wellenzahlen sind
        // ganze Vielfache von 2π/1050 m → nahtlos, wenn der Ursprung springt. Liefert die Steigung (dh/dx, dh/dy).
        const vec2 WK[9] = vec2[9](vec2(37.0, 21.0), vec2(-29.0, 44.0), vec2(61.0, -18.0), vec2(-83.0, -57.0), vec2(120.0, 95.0),
          vec2(-171.0, 140.0), vec2(260.0, -205.0), vec2(-380.0, -330.0), vec2(520.0, 410.0));
        vec2 waveSlope(vec2 p, float dist) {
          vec2 g = vec2(0.0);
          for (int i = 0; i < 9; i++) {
            vec2 k = WK[i] * (6.2831853 / 1050.0);
            float kl = length(k);
            float fade = 1.0 - smoothstep(12.0, 60.0, dist * kl * 0.25);     // kurze Wellen in der Ferne weglassen (Flimmern)
            float amp = 0.055 / kl * fade;                                  // Steilheit je Welle
            float ph = dot(k, p) - sqrt(9.81 * kl) * uWaterTime + float(i) * 1.7;
            g += k * (amp * cos(ph));
          }
          return g * uWaves;
        }
        // zwei Massstäbe mischen, damit man keine Wiederholung sieht
        vec4 two(sampler2D t, vec2 p, float s) { return mix(texture2D(t, p / s), texture2D(t, mat2(0.8, -0.6, 0.6, 0.8) * p / (s * 5.0)), 0.38); }
        // Projektion auf die drei Achsen-Ebenen; Ebenen ohne Gewicht werden gar nicht abgetastet
        vec4 tri(sampler2D t, vec3 p, vec3 w, float s) {
          vec4 c = vec4(0.0);
          if (w.x > 0.002) c += two(t, p.zy, s) * w.x;
          if (w.y > 0.002) c += two(t, p.xz, s) * w.y;
          if (w.z > 0.002) c += two(t, p.xy, s) * w.z;
          return c; }
        // ein Massstab, drei Achsen-Ebenen (für grosse Flecken; s muss 1050 m teilen, sonst springt das Muster mit dem Ursprung)
        vec4 tri1(sampler2D t, vec3 p, vec3 w, float s) {
          vec4 c = vec4(0.0);
          if (w.x > 0.002) c += texture2D(t, p.zy / s) * w.x;
          if (w.y > 0.002) c += texture2D(t, p.xz / s) * w.y;
          if (w.z > 0.002) c += texture2D(t, p.xy / s) * w.z;
          return c; }
        vec3 avgOf(sampler2D t) { return textureLod(t, vec2(0.5), 12.0).rgb; }`)
      .replace('#include <map_fragment>', `
        float wsum = max(vW.x + vW.y + vW.z + vW2.x + vW2.y, 1e-3);
        vec3 wgt = vW / wsum; wSand = vW2.x / wsum; wSnow = vW2.y / wsum;
        wWater = 1.0 - smoothstep(-0.6, 0.6, vW2.z);     // Küste = Null-Linie der (gemittelten) Höhe
        // Gras und Erde liegen flach: Projektion nach „oben“ am Ort (auf der Kugel überall anders)
        vec3 pw = pow(abs(normalize(vUp)), vec3(8.0)); pw /= pw.x + pw.y + pw.z;
        // Detail-Texturen nur in der Nähe; in der Ferne ihr Mittelwert (sonst flimmern sie aus der Höhe)
        float fd = 1.0 - smoothstep(350.0, 3500.0, length(vViewPosition));
        vec3 cG = avgOf(tGrass), cD = avgOf(tDirt), cR = avgOf(tRock);
        detN = vec3(0.0); TW = wgt;
        if (fd > 0.0) {
          vec3 bn = abs(normalize(vTN)); bn = pow(bn, vec3(4.0)); bn /= bn.x + bn.y + bn.z;
          // Bewuchs mit verstärktem Kontrast: aus der Nähe sieht man einzelne Horste statt einer glatten Fläche
          cG = max(mix(cG, cG + (tri(tGrass, vTP, pw, 3.0).rgb - cG) * 1.6, fd), vec3(0.0)); cD = mix(cD, tri(tDirt, vTP, pw, 3.5).rgb, fd); cR = mix(cR, tri(tRock, vTP, bn, 6.0).rgb, fd);
          vec3 nG = tri(nGrass, vTP, pw, 3.0).xyz * 2.0 - 1.0, nD = tri(nDirt, vTP, pw, 3.5).xyz * 2.0 - 1.0, nRk = tri(nRock, vTP, bn, 6.0).xyz * 2.0 - 1.0;
          // Übergänge nach Textur-Helligkeit statt weich verwaschen
          float hR = dot(cR, vec3(0.33)), hD = dot(cD, vec3(0.33));
          vec3 w2 = wgt; w2.z = clamp(wgt.z * 1.6 + (hR - 0.35) * 0.8 * wgt.z, 0.0, 1.0); w2.y = clamp(wgt.y + (hD - 0.3) * 0.6 * wgt.y, 0.0, 1.0);
          w2 = max(w2, 0.0); w2 /= max(w2.x + w2.y + w2.z, 1e-3);
          w2 *= dot(wgt, vec3(1.0)) / max(dot(w2, vec3(1.0)), 1e-3);     // Anteil von Sand und Schnee bleibt
          TW = mix(wgt, w2, fd);
          detN = (nG * TW.x * 0.6 + nD * (TW.y + wSand * 0.5) + nRk * (TW.z * 1.3 + wSnow * 0.35)) * fd;
        }
        // Bewuchs ist nie gleichmässig: Tupfen in zwei Massstäben (einzelne Horste und Flecken von einigen Metern,
        // dazu grosse Flecken). Das hält die Wiese auch hinter dem Rand der Grashalme und auf fernen Hängen lebendig –
        // vorher lag dort ein glatter, einfarbiger Rasen.
        if (wgt.x > 0.02) {
          float dv = length(vViewPosition);
          float m1 = dot(tri1(tGrass, vTP, pw, 21.0).rgb, vec3(0.333)) / max(dot(avgOf(tGrass), vec3(0.333)), 1e-3);
          float m2 = dot(tri1(tDirt, vTP, pw, 150.0).rgb, vec3(0.333)) / max(dot(avgOf(tDirt), vec3(0.333)), 1e-3);
          cG *= mix(1.0, min(m1 * m1, 1.3), 0.6 * (1.0 - smoothstep(500.0, 2000.0, dv))) * mix(1.0, m2, 0.55 * (1.0 - smoothstep(5000.0, 14000.0, dv)));
        }
        cG *= uMulG * vBio.rgb; cD *= uMulD; cR *= uMulR;          // Farben des Planeten (Erde: 1), Bewuchs je Biom und Wiesen-Ton (07a, 4.41)
        // Sumpf und Waldboden: dunkle, nasse Erde
        cD *= 1.0 - vBio.a * 0.35;
        // Sand und Schnee: Farbe aus der Erd- bzw. Fels-Textur abgeleitet (Helligkeit), damit sie nicht flach wirken
        float lD = dot(cD, vec3(0.333)) / max(dot(avgOf(tDirt), vec3(0.333)), 1e-3);
        float lR = dot(cR, vec3(0.333)) / max(dot(avgOf(tRock), vec3(0.333)), 1e-3);
        // Sand eher dunkel und satt: helle Farben bleicht die Tonwert-Abbildung (ACES) in der Sonne zu Grau aus
        vec3 cSand = uSand * (0.8 + 0.2 * lD);
        // Felswände: grosse Flecken und waagrechte Gesteinsschichten, damit sie auch von weitem nicht grau und flach wirken.
        // Schichtabstand 35 m teilt 1050 m (Periode der Textur-Koordinaten) → kein Sprung beim Verschieben des Ursprungs.
        // Die Schichten blenden in der Ferne aus (sonst feine Streifen / Moiré).
        if (TW.z > 0.03 || (wSnow > 0.02 && wSnow < 0.98)) {
          float macro = dot(tri(tRock, vTP, pw, 70.0).rgb, vec3(0.333)) / max(dot(avgOf(tRock), vec3(0.333)), 1e-3);
          float sFade = 1.0 - smoothstep(600.0, 2200.0, length(vViewPosition));
          float strata = sin(dot(vTP, normalize(vUp)) * 6.2832 / 35.0 + macro * 4.0) * sFade;
          cR *= (0.72 + 0.32 * macro) * (0.9 + 0.12 * strata) * vec3(1.04, 1.0, 0.94);
          // Schneerand: nicht weich verlaufend, sondern in Flecken, die den Felsen folgen (bricht auch die Dreiecksform auf)
          if (wSnow > 0.02 && wSnow < 0.98) {
            float ws = smoothstep(0.2, 0.8, wSnow + (macro - 1.0) * 0.9 + (lR - 1.0) * 0.35 * fd);
            float k = (1.0 - ws) / max(1.0 - wSnow, 1e-3);
            TW *= k; wSand *= k; wSnow = ws;
          }
        }
        vec3 cSnow = uSnow * (0.9 + 0.1 * lR);
        diffuseColor.rgb *= cG * TW.x + cD * TW.y + cR * TW.z + cSand * wSand + cSnow * wSnow;
        // Nasser Boden bei Regen: dunkler und glänzender (Fels und Erde mehr als Gras)
        diffuseColor.rgb *= 1.0 - uWet * (0.18 + 0.2 * (TW.y + TW.z + wSand));
        float wetSoil = max(uWet, vBio.a * 0.6 * TW.y);      // Sumpf: Schlamm glänzt
        // Wasser (Meer, Flüsse in der Ebene): Farbe nach Tiefe (Küste hell, Tiefsee dunkel), Wellen, Schaum an der Küste
        waterN = normalize(vUp); foam = 0.0; wDet = vec2(0.0);
        if (wWater > 0.0 && uLava > 0.5) {
          // Lava: dunkle Krusten-Schollen auf glühender Schmelze, die langsam weiterzieht; in der Ferne ein gleichmässiges Glühen
          float dist = length(vViewPosition);
          float near = 1.0 - smoothstep(600.0, 3000.0, dist);
          vec3 o1 = vec3(uWaterTime * 0.25, 0.0, uWaterTime * 0.17);
          float n1 = dot(tri(tDirt, vTP * 0.35 + o1, pw, 9.0).rgb, vec3(0.333)) / max(dot(avgOf(tDirt), vec3(0.333)), 1e-3);
          float n2 = dot(tri(tRock, vTP * 0.2 - o1 * 0.4, pw, 13.0).rgb, vec3(0.333)) / max(dot(avgOf(tRock), vec3(0.333)), 1e-3);
          float crust = mix(0.55, smoothstep(0.9, 1.25, n1 * 0.55 + n2 * 0.6), near);
          float pulse = 0.85 + 0.15 * sin(uWaterTime * 0.9 + n2 * 5.0);
          lavaGlow = (1.0 - crust) * wWater * pulse * (0.6 + 0.4 * (1.0 - smoothstep(0.0, 0.3, vW2.w)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.025, 0.02, 0.02), wWater);
          detN *= 1.0 - wWater * 0.6;
        } else if (wWater > 0.0) {
          float depth = vW2.w * 600.0;
          vec3 wc = mix(uWaterShallow, uWaterDeep, smoothstep(0.0, 0.45, vW2.w));
          float dist = length(vViewPosition);
          // Steigung der Wellen auf den drei Achsen-Ebenen, gewichtet wie die Boden-Texturen, als Welt-Vektor
          vec3 sl = vec3(0.0);
          if (pw.y > 0.002) { vec2 g = waveSlope(vTP.xz, dist); sl += vec3(g.x, 0.0, g.y) * pw.y; }
          if (pw.x > 0.002) { vec2 g = waveSlope(vTP.zy, dist); sl += vec3(0.0, g.y, g.x) * pw.x; }
          if (pw.z > 0.002) { vec2 g = waveSlope(vTP.xy, dist); sl += vec3(g.x, g.y, 0.0) * pw.z; }
          vec3 up = normalize(vUp);
          sl -= up * dot(sl, up);
          waterN = normalize(up - sl);
          // Feine Kräuselung aus zwei gegeneinander ziehenden Rausch-Texturen (bricht das regelmässige Wellenmuster auf)
          if (dist < 900.0) {
            vec3 o1 = vec3(uWaterTime * 0.35, 0.0, uWaterTime * 0.22), o2 = vec3(-uWaterTime * 0.27, uWaterTime * 0.1, uWaterTime * 0.31);
            wDet = ((tri(nDirt, vTP + o1, pw, 6.0).xy + tri(nDirt, vTP * 0.7 + o2, pw, 9.0).xy) - 1.0) * (1.0 - smoothstep(250.0, 900.0, dist)) * uWaves;
          }
          // Schaum: Brandung in Streifen, die zum Ufer laufen, aufgerissen von Rauschen; direkt an der Küstenlinie dichter
          if (depth < 3.0 && dist < 2500.0) {
            float brk = dot(tri(tDirt, vTP, pw, 9.0).rgb, vec3(0.333)) / max(dot(avgOf(tDirt), vec3(0.333)), 1e-3);
            float shore = 1.0 - smoothstep(0.0, 2.5, depth);
            float band = sin(depth * 3.0 - uWaterTime * 1.2 + brk * 3.0) * 0.5 + 0.5;
            foam = shore * smoothstep(0.78, 1.0, band + (brk - 1.0) * 0.8);
            foam = max(foam, (1.0 - smoothstep(0.05, 0.45, depth)) * smoothstep(0.75, 1.15, brk + 0.2));
            foam *= 1.0 - smoothstep(1200.0, 2500.0, dist);
          }
          wc = mix(wc, vec3(0.72, 0.75, 0.74), foam * 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, wc, wWater);
          detN *= 1.0 - wWater;
        }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(roughness * (0.98 * TW.x + 0.93 * TW.y + 0.78 * TW.z * uRoughR + 0.97 * wSand + 0.6 * wSnow) * (1.0 - wetSoil * 0.45),
          uLava > 0.5 ? 0.8 : mix(0.05 + 0.05 * smoothstep(400.0, 4000.0, length(vViewPosition)), 0.7, foam), wWater);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += uLavaCol * lavaGlow * 6.0;`)
      .replace('#include <normal_fragment_maps>', `
        { vec3 n0 = normalize(vTN); vec3 ta = normalize(vec3(pw.y + pw.z, 0.0, pw.x));
          vec3 t0 = normalize(ta - n0 * dot(n0, ta)); vec3 b0 = cross(t0, n0);
          vec3 nw = normalize(n0 + (t0 * detN.x - b0 * detN.y) * 0.9);
          nw = normalize(mix(nw, waterN + (t0 * wDet.x - b0 * wDet.y) * 0.22, wWater));
          normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz); }`);
  };
  return mat;
}

/* ---------- Worker (für alle Planeten gemeinsam) ---------- */
let workers = null;
const jobs = new Map();          // id → Rückruf
let jobId = 0;
function startWorkers() {
  if (workers) return workers;
  const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2));
  workers = Array.from({ length: n }, () => {
    const w = new Worker(new URL('./tileworker.js', import.meta.url), { type: 'module' });
    w.busy = 0;
    w.onmessage = (e) => { w.busy--; const cb = jobs.get(e.data.id); jobs.delete(e.data.id); cb?.(e.data); };
    w.onerror = (e) => console.error('Gelände-Worker:', e.message);
    return w;
  });
  return workers;
}
const PER_WORKER = 2;

/* ---------- Gelände ---------- */
/* opts: { radius (m), profile (aus terrainProfile), gravity (1 = Erde), home (Startplatz mit Freifläche),
   camp ('outpost' Aussenposten mit Landefeld oder 'hut' die Hütte, Prompt 14) } */
export function createTerrain(scene, seed, opts = {}) {
  const R = opts.radius || RADIUS;
  const profile = opts.profile || terrainProfile(null);
  const FACE_SIZE = R * Math.PI / 2;   // Bogenlänge einer Würfelseite (m)
  const sizeAt = (level) => FACE_SIZE / 2 ** level;
  const shape = createShape(seed, R, profile);
  setGroundLook(profile);
  const mat = groundMaterial();
  const group = new THREE.Group();
  scene.add(group);
  startWorkers();
  const gen = ++jobId;
  const d = [0, 0, 0], W = [0, 0, 0];

  /* ---------- Abfragen auf der Kugel ----------
     Welt-Position p = {x, y, z}; Planetenmitte bei (0, -R, 0). Richtungen sind Arrays [x, y, z] mit Länge 1. */
  /* Richtung von der Planetenmitte zu p (in out), Rückgabe: Abstand zur Mitte */
  function dirOf(p, out = d) {
    const x = p.x, y = p.y + R, z = p.z, l = Math.hypot(x, y, z);
    out[0] = x / l; out[1] = y / l; out[2] = z / l;
    return l;
  }
  /* „Oben“ an einer Welt-Position (in einen THREE.Vector3 oder {x,y,z}) */
  function upAt(p, out) {
    const x = p.x, y = p.y + R, z = p.z, l = Math.hypot(x, y, z);
    out.x = x / l; out.y = y / l; out.z = z / l;
    return out;
  }
  const heightDir = (dx, dy, dz) => shape.height(dx, dy, dz);          // echte Höhe (unter 0 = Meeresboden)
  const groundDir = (dx, dy, dz) => shape.ground(dx, dy, dz);          // begehbarer Boden (Wasser = 0)
  /* Höhe der Füsse über dem Boden (m) */
  /* Wassertiefe unter einem Punkt (m), 0 = kein Wasser (Land oder Eis) */
  function waterDepth(p) {
    dirOf(p, d);
    const h = shape.height(d[0], d[1], d[2]);
    if (profile.liquid !== 'water' && profile.liquid !== 'acid') return 0;     // auf Lava läuft man (noch) über die Kruste
    return h < 0 && shape.water(d[0], d[1], d[2], h) > 0.5 ? -h : 0;
  }
  function altitude(p) { const l = dirOf(p, d); return l - R - shape.ground(d[0], d[1], d[2]); }
  /* Punkt auf dem Boden in Richtung (dx, dy, dz), optional angehoben; schreibt Welt-Koordinaten in out */
  function surfacePoint(dx, dy, dz, out = {}, lift = 0) {
    const r = R + shape.ground(dx, dy, dz) + lift;
    out.x = dx * r; out.y = dy * r - R; out.z = dz * r;
    return out;
  }
  /* Neigung (0 flach, 1 senkrecht) aus Höhen-Unterschieden über 1,5 m in der Bodenebene */
  const e1 = [0, 0, 0], e2 = [0, 0, 0];
  function slopeDir(dx, dy, dz, h0 = shape.ground(dx, dy, dz)) {
    tangentBasis(dx, dy, dz, e1, e2);
    const s = 1.5 / R;
    let x = dx + e1[0] * s, y = dy + e1[1] * s, z = dz + e1[2] * s, l = Math.hypot(x, y, z);
    const ha = shape.ground(x / l, y / l, z / l);
    x = dx + e2[0] * s; y = dy + e2[1] * s; z = dz + e2[2] * s; l = Math.hypot(x, y, z);
    const hb = shape.ground(x / l, y / l, z / l);
    return 1 - 1 / Math.hypot(1, (ha - h0) / 1.5, (hb - h0) / 1.5);
  }
  const weightsDir = (dx, dy, dz, slope, h, out = [0, 0, 0, 0, 0]) => shape.weights(dx, dy, dz, slope, h, out);

  /* Höhe (m) an (x, z) rund um den Startpunkt, wo „oben“ +Y ist (Aussenposten, Hauptmenü).
     Gesucht ist der Punkt der Kugeloberfläche senkrecht unter (x, z). */
  function heightAt(x, z) {
    let l = Math.hypot(x, R, z), h = shape.ground(x / l, R / l, z / l);
    let y = Math.sqrt(Math.max(0, (R + h) ** 2 - x * x - z * z)) - R;
    l = Math.hypot(x, y + R, z); h = shape.ground(x / l, (y + R) / l, z / l);       // ein Schritt genauer
    return Math.sqrt(Math.max(0, (R + h) ** 2 - x * x - z * z)) - R;
  }

  /* ---------- Quadtree ---------- */
  const roots = [0, 1, 2, 3, 4, 5].map((f) => makeNode(f, 0, -1, -1, 2));
  function makeNode(face, level, u0, v0, s) {
    // Mittelpunkt auf der echten Geländehöhe; der Radius reicht bis zur weitesten Ecke. Für die Wahl der
    // Detailstufe zählt die Lage der Fläche – die volle Höhenreserve (MAX_RELIEF) würde kleine Kacheln
    // viel zu früh teilen. Nur grobe Kacheln (Höhen ungewiss) bekommen sie dazu.
    cubeToSphere(face, u0 + s / 2, v0 + s / 2, d);
    const r0 = R + shape.ground(d[0], d[1], d[2], 0);
    const c = [d[0] * r0, d[1] * r0, d[2] * r0];
    let br = 0;
    for (const [cu, cv] of [[u0, v0], [u0 + s, v0], [u0, v0 + s], [u0 + s, v0 + s]]) {
      cubeToSphere(face, cu, cv, d);
      br = Math.max(br, Math.hypot(d[0] * R - c[0], d[1] * R - c[1], d[2] * R - c[2]));
    }
    const size = sizeAt(level);
    br += Math.min(MAX_RELIEF, size * 0.1) + (s >= 1 ? R * 0.3 * s : 0);
    return { face, level, u0, v0, s, c, br, size, children: null, mesh: null, pending: false, touched: 0, dist: 0 };
  }
  function split(n) {
    const h = n.s / 2;
    n.children = [[0, 0], [h, 0], [0, h], [h, h]].map(([a, b]) => makeNode(n.face, n.level + 1, n.u0 + a, n.v0 + b, h));
  }

  /* Auftrag für eine Kachel: Morph-Bereich passend zur Teilungs-Entfernung der Elternstufe */
  function jobFor(n) {
    const K = quality.terrainK ?? 2.4;
    const sp = n.level ? K * sizeAt(n.level - 1) : 1e12;
    return {
      seed, radius: R, profile, face: n.face, u0: n.u0, v0: n.v0, s: n.s, segs: SEGS,
      range: [sp * 0.62, sp * 0.94], skirt: Math.max(3, n.size / SEGS * 0.8),
      detail: n.size / SEGS < 60 ? 1 : 0,
    };
  }
  function makeMesh(n, t) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(t.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(t.nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(t.col, 3));
    g.setAttribute('aW', new THREE.BufferAttribute(t.aw, 3));
    g.setAttribute('aW2', new THREE.BufferAttribute(t.aw2, 4));
    g.setAttribute('aBio', new THREE.BufferAttribute(t.bio, 4));
    g.setAttribute('aMorph', new THREE.BufferAttribute(t.mph, 3));
    g.setAttribute('aMorphN', new THREE.BufferAttribute(t.mphN, 3));
    g.setAttribute('aRange', new THREE.BufferAttribute(t.rng, 2));
    g.setIndex(new THREE.BufferAttribute(t.index, 1));
    g.computeBoundingSphere();
    g.boundingSphere.radius += n.size / SEGS * 2;      // Morph verschiebt Ecken ein wenig
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.castShadow = n.size < 1100;          // alle Stufen, die unter der Schattenkarte (~100 m) liegen können – sonst gehen Hügelschatten beim Stufenwechsel an und aus
    m.visible = false;
    group.add(m);
    anchor(m, t.center[0], t.center[1] - R, t.center[2]);    // Planetenmitte liegt bei (0, -R, 0)
    n.mesh = m;
    tiles++;
    tris += t.index.length / 3;
  }
  function dropMesh(n) {
    if (!n.mesh) return;
    tris -= n.mesh.geometry.index.count / 3; tiles--;
    group.remove(n.mesh); release(n.mesh); n.mesh.geometry.dispose(); n.mesh = null;
  }
  function dropTree(n) { dropMesh(n); n.pending = false; if (n.children) n.children.forEach(dropTree); n.children = null; }

  let frameNo = 0, tiles = 0, tris = 0, shown = [], want = [];
  const cam = [0, 0, 0];
  const distTo = (n) => Math.hypot(cam[0] - n.c[0], cam[1] - n.c[1], cam[2] - n.c[2]) - n.br;

  /* Welche Kacheln werden gezeichnet? Von den 6 Würfelseiten aus wird immer die dringendste Kachel
     (kleinster Abstand im Verhältnis zur Grösse) zuerst geteilt – über den ganzen Planeten hinweg, damit das
     Kachel-Budget zuerst in der Nähe der Kamera ausgegeben wird. Geteilt wird, solange die Kamera näher als
     K × Kachelgrösse ist und die Höchststufe es erlaubt. Sind die vier feineren Kacheln noch nicht fertig,
     bleibt die gröbere stehen – es entstehen keine Löcher. */
  const heap = [];
  const prio = (n) => n.dist / n.size;
  function heapPush(n) {
    heap.push(n);
    let i = heap.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (prio(heap[p]) <= prio(n)) break; heap[i] = heap[p]; i = p; }
    heap[i] = n;
  }
  function heapPop() {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      let i = 0;
      for (;;) {
        const a = 2 * i + 1, b = a + 1;
        let m = i, pm = prio(last);
        if (a < heap.length && prio(heap[a]) < pm) { m = a; pm = prio(heap[a]); }
        if (b < heap.length && prio(heap[b]) < pm) m = b;
        if (m === i) break;
        heap[i] = heap[m]; i = m;
      }
      heap[i] = last;
    }
    return top;
  }
  function selectAll(out) {
    const K = quality.terrainK ?? 2.4, maxLevel = quality.terrainLevels ?? 16, budget = quality.terrainTiles ?? 320;
    let count = 0;
    for (const r of roots) {
      r.touched = frameNo; r.dist = distTo(r);
      if (r.mesh) { heapPush(r); count++; } else need(r);
    }
    while (heap.length) {
      const n = heapPop();
      let expand = false;
      if (n.dist < K * n.size && n.level < maxLevel) {
        if (!n.children) split(n);
        const ready = n.children.every((c) => c.mesh);
        if (ready) expand = count + 3 <= budget;
        // Nur bauen, was im Rahmen der erlaubten Kacheln auch gezeigt werden kann (sonst baut und verwirft er endlos)
        else if (count + 3 <= budget) for (const c of n.children) { c.touched = frameNo; if (!c.mesh) { c.dist = distTo(c); need(c); } }
      }
      if (!expand) { out.push(n); continue; }
      count += 3;
      for (const c of n.children) { c.touched = frameNo; c.dist = distTo(c); heapPush(c); }
    }
  }
  function need(n) { if (!n.pending && !n.mesh) want.push([prio(n), n]); }

  let lastWant = 0;
  function dispatch() {
    lastWant = want.length;
    want.sort((a, b) => a[0] - b[0]);
    for (const [, n] of want) {
      const w = workers.find((x) => x.busy < PER_WORKER);
      if (!w) break;
      const job = jobFor(n);
      job.id = ++jobId; job.gen = gen;
      n.pending = true; w.busy++;
      jobs.set(job.id, (t) => { n.pending = false; if (alive && !n.mesh && n.touched > frameNo - 600) makeMesh(n, t); });
      w.postMessage(job);
    }
    want = [];
  }

  /* Pro Bild: Auswahl neu, Sichtbarkeit setzen, Aufträge verteilen, Altes aufräumen */
  let alive = true;
  function refresh(focus) {
    frameNo++;
    if (focus) { cam[0] = focus.x; cam[1] = focus.y + R; cam[2] = focus.z; }
    else { const cw = camera.position; cam[0] = cw.x + origin.x; cam[1] = cw.y + origin.y + R; cam[2] = cw.z + origin.z; }
    // Textur-Koordinaten = Zeichen-Position + (Ursprung modulo 1050 m). 1050 m ist ein Vielfaches aller
    // Textur-Wiederholungen (3, 3,5 und 6 m, gedreht ×5), darum springt beim Verschieben des Ursprungs nichts.
    texOrigin.value.set(origin.x % TEX_PERIOD, origin.y % TEX_PERIOD, origin.z % TEX_PERIOD);
    planetCenter.value.set(-origin.x, -R - origin.y, -origin.z);
    for (const n of shown) n.mesh && (n.mesh.visible = false);
    const out = [];
    selectAll(out);
    for (const n of out) n.mesh.visible = true;
    shown = out;
    if (frameNo % 90 === 0) for (const r of roots) prune(r);
  }
  /* Teilbäume, die lange nicht gebraucht wurden, freigeben */
  function prune(n) {
    if (!n.children) return;
    if (n.children.every((c) => c.touched < frameNo - 300)) { n.children.forEach(dropTree); n.children = null; return; }
    n.children.forEach(prune);
  }

  // Gasriesen (Prompt 08): kein fester Boden, keine Kacheln – die Wolkendecke zeichnet der Himmel
  const noGround = !!profile.noGround;
  function update() {
    if (noGround) return;
    refresh();
    dispatch();
  }

  /* Beim Start: die nötigen Kacheln sofort hier rechnen (höchstens ~0,7 s), der Rest kommt aus den Workern */
  function prime(focus) {
    if (noGround) return;
    const t0 = performance.now();
    for (let pass = 0; pass < 40 && performance.now() - t0 < 700; pass++) {
      refresh(focus);
      if (!want.length) break;
      want.sort((a, b) => a[0] - b[0]);
      for (const [, n] of want.slice(0, 6)) if (!n.mesh) makeMesh(n, buildTile(shape, jobFor(n)));
      want = [];
    }
    refresh(focus);
    dispatch();
  }
  function clear() { alive = false; roots.forEach(dropTree); scene.remove(group); }

  return {
    seed, radius: R, profile, gravity: opts.gravity ?? 1, home: opts.home ?? true, camp: opts.camp ?? 'outpost', heightAt, update, prime, clear, shape,
    dirOf, upAt, heightDir, groundDir, altitude, waterDepth, surfacePoint, slopeDir, weightsDir,
    chunkCount: () => shown.length, tileTris: () => tris, tileTotal: () => tiles,
    workerInfo: () => { let pend = 0, nodes = 0, maxL = 0; const walk = (n) => { nodes++; if (n.pending) pend++; if (n.mesh && n.mesh.visible) maxL = Math.max(maxL, n.level); n.children?.forEach(walk); }; roots.forEach(walk); return { busy: workers.map((w) => w.busy), open: jobs.size, pend, nodes, maxL, lastWant, cam: [...cam] }; },
    nz: shape.nz, nz2: shape.nz2, nz3: shape.nz3,
  };
}
