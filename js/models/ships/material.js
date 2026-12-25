/* Das eine Material aller Schiffe im Verkehr (Prompt 21). Farbe, Lack-Anteil, Metall, Leuchten und Muster stehen in den Ecken
   (js/models/ships/kit.js), Lackfarben, Schub, Fahrwerk und Lichter kommen je Schiff als Instanz-Werte. So zeichnen sich alle
   Schiffe eines Typs mit einem Aufruf.
   Feines rechnet der Shader aus der Lage am Schiff: Blechfugen, Nieten, Russfahnen, Fensterreihen, Containerrippen, Karo und
   Warnstreifen. In der Ferne blenden die feinen Muster aus. */
import * as THREE from 'three';

export const shipTime = { value: 0 };
/* Nachts leuchten Fenster und Lampen kräftiger (gegen die Belichtung ausgeglichen), 0 = Tag, 1 = Nacht */
export const shipGain = { value: 1 };

const VARY = `
  varying vec3 vShP, vShN, vShC, vShA, vShB; varying vec4 vShK, vShS, vShI;`;
const PARS = VARY + `
  uniform float uShTime, uShGain, uShPanel, uShWin; uniform vec3 uShFire;
  float shHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float shNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    #define SHH(o) shHash((i + o).xy + (i + o).z * 37.0)
    return mix(mix(mix(SHH(vec3(0.0)), SHH(vec3(1,0,0)), f.x), mix(SHH(vec3(0,1,0)), SHH(vec3(1,1,0)), f.x), f.y),
               mix(mix(SHH(vec3(0,0,1)), SHH(vec3(1,0,1)), f.x), mix(SHH(vec3(0,1,1)), SHH(vec3(1,1,1)), f.x), f.y), f.z);
  }
  vec3 shBump(vec3 N, float h, float face) {
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, N), r2 = cross(N, sx);
    float det = dot(sx, r1) * face; vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
    return normalize(abs(det) * N - g);
  }`;
const BODY = `
  {
    vec3 P = vShP, an = abs(normalize(vShN));
    float px = max(length(fwidth(P)), 1e-5), h = 0.0, wear = 0.0;
    int pat = int(vShK.w * 16.0 + 0.5), kind = int(vShS.z * 16.0 + 0.5);
    float ph = smoothstep(0.42, 0.58, vShK.x), pt = smoothstep(0.42, 0.58, vShK.y), strength = vShS.w * 8.0;
    vec3 col = mix(mix(vShC, vShA, ph), vShB, pt);
    float rough = vShS.y, metal = vShS.x;
    // Fläche von oben/unten oder von der Seite gesehen: danach richten sich die Fugen
    vec2 uv = an.y > max(an.x, an.z) ? P.xz : an.x > an.z ? P.yz : P.xy;
    float big = shNoise(P * 0.9 / uShPanel + vShI.z), mid = shNoise(P * 5.0 / uShPanel);
    if (pat == 1 || pat == 5) {                                          // Bleche: versetzte Platten, feine Fugen, Nieten, Wartungsklappen
      vec2 S = uShPanel * (pat == 5 ? vec2(0.32, 0.45) : vec2(0.62, 1.15)), g = uv / S; g.y += 0.5 * mod(floor(g.x), 2.0);
      vec2 id = floor(g), f = fract(g); float r0 = shHash(id + 1.3);
      if (r0 > 0.72) { g = f * vec2(1.0, 2.0); id += floor(g) * 0.37 + 11.0; f = fract(g); S.y *= 0.5; }          // manche Platten sind geteilt
      f *= S; vec2 d2 = min(f, S - f);
      float r1 = shHash(id + 3.7), r2 = shHash(id + 9.1), w = 0.0045 * uShPanel, d = min(d2.x, d2.y), vis = 1.0 - smoothstep(w * 2.0, w * 14.0, px);
      float line = 1.0 - smoothstep(w * 0.6, w * 1.3 + px * 0.75, d);
      col *= 1.0 - 0.62 * line * vis; h = -0.9 * w * line * vis;
      col *= (pat == 5 ? 0.75 + 0.5 * r1 : 0.93 + 0.12 * r1) * (0.9 + 0.17 * big);
      rough = clamp(rough + (r2 - 0.45) * 0.2 + (mid - 0.5) * 0.14, 0.05, 1.0);
      if (pat == 5) { h += 0.02 * uShPanel * step(0.55, r2) * smoothstep(w, w * 6.0, d) * (1.0 - smoothstep(0.05, 0.2, px / uShPanel)); }
      else {
        // Russ und Fahrtspuren ziehen nach hinten, Kanten sind blank gescheuert, unten sammelt sich Schmutz
        float streak = shNoise(vec3(uv.x * 11.0 / uShPanel, uv.y * 0.5 / uShPanel, 2.0 + vShI.z)), fine = shNoise(vec3(uv.x * 38.0 / uShPanel, uv.y * 1.4 / uShPanel, 5.0));
        wear = 0.5 * smoothstep(0.5, 0.95, streak) + 0.35 * smoothstep(0.45, 1.0, fine) * (0.4 + big);
        col = mix(col, col * vec3(0.62, 0.58, 0.54), wear); rough += 0.18 * wear;
        float chip = smoothstep(0.7, 0.78, shNoise(P * 21.0 / uShPanel)) * (1.0 - smoothstep(w * 2.0, w * 16.0, d)) * (1.0 - smoothstep(0.004, 0.02, px / uShPanel));
        col = mix(col, vec3(0.42, 0.43, 0.44), 0.7 * chip); metal = mix(metal, 0.9, chip);
        // Wartungsklappe auf einzelnen Platten
        if (r1 > 0.86) { vec2 q = abs(f / S - 0.5) - vec2(0.2, 0.16); float e = abs(max(q.x, q.y)) * uShPanel; float k = (1.0 - smoothstep(w * 0.5, w * 1.2 + px, e)) * vis; col *= 1.0 - 0.5 * k; h -= 0.7 * w * k; }
        // Nieten entlang der Fugen (nur ganz nah)
        vec2 rv = fract(uv / (0.055 * uShPanel)) - 0.5; float rn = (1.0 - smoothstep(0.12, 0.2, length(rv))) * step(w * 3.0, d) * (1.0 - step(w * 15.0, d)) * (1.0 - smoothstep(0.003, 0.011, px / uShPanel));
        h += 0.35 * w * rn; col *= 1.0 - 0.16 * rn;
      }
    } else if (pat == 2) {                                               // Karo der Space Police
      vec2 c = floor(vec2(P.z / 0.62, P.y / 0.21)); float s = mod(c.x + c.y, 2.0); col = mix(vec3(0.015, 0.075, 0.3), vec3(0.4, 0.6, 0.06), s) * (0.85 + 0.2 * mid);
    } else if (pat == 3) {                                               // Container: jeder eine andere Farbe, senkrechte Rippen
      vec3 cell = floor(vec3(P.x / 3.9 + 8.0, P.y / 3.5 + 8.0, P.z / 6.9 + 16.0)); float r = shHash(cell.xy * 3.1 + cell.z * 7.7 + floor(vShI.z * 91.0)), r3 = shHash(cell.yz + cell.x * 5.3 + 2.0);
      col = r < 0.2 ? vec3(0.42, 0.09, 0.035) : r < 0.36 ? vec3(0.03, 0.12, 0.24) : r < 0.52 ? vec3(0.05, 0.17, 0.12) : r < 0.68 ? vec3(0.5, 0.26, 0.04) : r < 0.84 ? vec3(0.36, 0.37, 0.37) : vec3(0.13, 0.14, 0.16);
      float rib = 0.5 + 0.5 * sin(P.z * 14.0), k = an.z > 0.7 ? 0.0 : 1.0 - smoothstep(0.08, 0.3, px);
      h = 0.03 * rib * k; col *= (0.82 + 0.3 * r3) * (1.0 - 0.18 * k * (1.0 - rib)) * (0.8 + 0.3 * big);
      col = mix(col, vec3(0.1, 0.06, 0.04), 0.5 * smoothstep(0.66, 0.9, shNoise(P * vec3(1.2, 0.5, 1.2))));
    } else if (pat == 4) {                                               // Warnstreifen, abgewetzt
      float s = step(0.5, fract((P.x + P.y + P.z * 0.4) / 0.62)); col = mix(vShC, vec3(0.02), s); col = mix(col, vec3(0.3), 0.5 * smoothstep(0.55, 0.85, mid));
    } else { col *= 0.95 + 0.08 * big; rough = clamp(rough + 0.08 * (mid - 0.5), 0.03, 1.0); }
    if (h != 0.0) normal = shBump(normal, h, faceDirection);
    diffuseColor.rgb = col; roughnessFactor = rough; metalnessFactor = metal;
    if (kind == 1) { float f = 0.94 + 0.06 * sin(uShTime * 61.0 + vShI.z * 40.0); totalEmissiveRadiance += mix(vShC, uShFire, 0.6) * strength * (0.12 + 0.95 * vShI.x) * f * uShGain; }
    else if (kind == 2) {                                                // Fensterreihe: warm beleuchtet, manche dunkel
      vec2 w = vec2(P.z / uShWin, P.y / (uShWin * 0.9)); float fz = abs(fract(w.x) - 0.5), lit = shHash(vec2(floor(w.x), floor(w.y * 0.5) + floor(vShI.z * 57.0) + step(0.0, P.x) * 9.0));
      float open = 1.0 - smoothstep(0.34, 0.34 + 0.04 + px / uShWin, fz), k = mix(0.55, open, 1.0 - smoothstep(0.25, 0.8, px / uShWin));
      totalEmissiveRadiance += k * strength * mix(vec3(1.0, 0.72, 0.42), vec3(0.75, 0.88, 1.0), step(0.8, lit)) * (0.1 + 0.9 * step(0.35, lit)) * uShGain * mix(0.2, 1.0, smoothstep(1.1, 0.35, uShGain));
      diffuseColor.rgb *= 0.4 + 0.6 * k;
    } else if (kind == 3) totalEmissiveRadiance += vShC * strength * uShGain;
    else if (kind == 4) totalEmissiveRadiance += vShC * strength * uShGain * step(fract(uShTime * 0.8 + vShI.z), 0.07) * 2.0;
    else if (kind == 5) { float t = fract(uShTime * 1.5 + vShI.z), on = step(0.5, t) == step(0.0, P.x) ? 1.0 : 0.0; totalEmissiveRadiance += (P.x > 0.0 ? vec3(0.03, 0.14, 1.0) : vec3(1.0, 0.03, 0.02)) * strength * on * step(fract(t * 6.0), 0.6) * mod(floor(vShI.w + 0.5), 2.0) * uShGain * 1.6; }
    else if (kind == 6) totalEmissiveRadiance += vShC * strength * (0.25 + 0.75 * vShI.y) * uShGain;
    else if (kind == 7) totalEmissiveRadiance += vShC * strength * (0.75 + 0.25 * sin(uShTime * 7.0 + P.z * 3.0)) * uShGain * 0.7;
    // Funkgespräch: Scheinwerfer der Libelle auf dem Rumpf (iState.w = Blaulicht + 2 × Stufe 0..9)
    float spot = floor((vShI.w + 0.5) * 0.5) / 9.0;
    if (kind < 3 && spot > 0.0) totalEmissiveRadiance += diffuseColor.rgb * (1.0 - 0.4 * metal) * vec3(0.86, 0.94, 1.0) * (0.12 + 0.75 * max(normal.z, 0.0)) * spot * uShGain * 0.75;
    // Nachts: am Boden strahlen die Feldlampen das Schiff an (Fahrwerk draussen), im Flug nur ein Hauch von den eigenen Lampen.
    // Als Eigenlicht gerechnet, denn echte Lampen für jedes Schiff wären zu teuer.
    float shNi = smoothstep(0.9, 0.36, uShGain);
    if (kind < 3 && shNi > 0.0) { float u = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); totalEmissiveRadiance += diffuseColor.rgb * (1.0 - 0.5 * metal) * mix(vec3(0.11, 0.12, 0.15), vec3(1.0, 0.86, 0.68) * (0.42 + 0.34 * max(u, 0.0) + 0.3 * (1.0 - abs(u))), vShI.y) * uShGain * shNi * 0.9; }
  }`;
const GEAR = `
  // Fahrwerk: aShift.y sagt, wie weit es ausgefahren ist; eingefahren gleitet es in den Rumpf
  transformed.y = mix(transformed.y, max(transformed.y, -0.1) * 0.4, aPaint.z * (1.0 - iState.y));`;

/* panel = Grösse der Bleche (m), win = Abstand der Fenster (m), fire = Farbe der Triebwerke */
export function shipMaterial({ panel = 1, win = 0.7, fire = 0xffa050 } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 1, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3 });
  m.emissive.set(0x000000);
  const own = { uShTime: shipTime, uShGain: shipGain, uShPanel: { value: panel }, uShWin: { value: win }, uShFire: { value: new THREE.Color(fire) } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, own);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 aCol, iHull, iTrim; attribute vec4 aPaint, aSurf, iState;` + VARY)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vShP = position; vShN = normal; vShC = aCol * aCol; vShK = aPaint; vShS = aSurf; vShA = iHull; vShB = iTrim; vShI = iState;` + GEAR);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + BODY);
  };
  m.customProgramCacheKey = () => 'schiff1';
  return m;
}
/* Schatten: gleiche Form, eingefahrenes Fahrwerk wirft keinen */
export function shipDepth() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aPaint, iState;').replace('#include <begin_vertex>', '#include <begin_vertex>' + GEAR); };
  m.customProgramCacheKey = () => 'schiff1schatten';
  return m;
}
