/* Das eine Material aller NPCs (Prompt 19a, Detailstufen 19b): Haut, Augen, Haare, Stoffe, Leder, Metall, Fell, Federn … in einem Shader.
   Welche Oberfläche ein Punkt hat, steht in der Ecke (aMat: Rauheit, Metall, Leuchten, Muster-Nummer), die Farbe
   ebenso. So ist jede Figur ein einziger Zeichenaufruf, und alle teilen sich einen Shader.
   Feine Muster (Gewebe, Poren, Strähnen, Pailletten) rechnet der Shader aus der Lage in Ruhehaltung – sie kleben am
   Körper, wenn er sich bewegt – und blendet sie in der Ferne aus. Haut lässt Licht durchscheinen (rötliche Schatten-
   grenze), Haare glänzen quer zur Strähne, Stoffe haben einen weichen Rand. */
import * as THREE from 'three';
import { atlas } from './atlas.js';
import { BONES } from './rig.js';

const PARS = `
  varying vec4 vNpM; varying vec3 vNpP; varying vec2 vNpUv; varying vec3 vNpT;
  uniform sampler2D uNpAtlas; uniform float uNpFace;
  float npSkin = 0.0, npHair = 0.0, npSheen = 0.0; vec3 npT = vec3(0.0, 1.0, 0.0);
  float npHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float npNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(npHash(i), npHash(i + vec3(1,0,0)), f.x), mix(npHash(i + vec3(0,1,0)), npHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(npHash(i + vec3(0,0,1)), npHash(i + vec3(1,0,1)), f.x), mix(npHash(i + vec3(0,1,1)), npHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  /* Höhe (in Metern) auf die Normale anwenden */
  vec3 npBump(vec3 N, float h, float face) {
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, N), r2 = cross(N, sx);
    float det = dot(sx, r1) * face;
    vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
    return normalize(abs(det) * N - g);
  }`;

const BODY = `
  {
    int pat = int(floor(vNpM.w + 0.01)); float var = fract(vNpM.w + 0.01) - 0.01;
    float rough = vNpM.x, metal = vNpM.y, glow = vNpM.z, h = 0.0;
    vec3 P = vNpP, col = diffuseColor.rgb;
    float px = max(length(fwidth(vNpP)), 1e-6);                          // Grösse eines Bildpunkts auf der Figur (m)
    #define NEAR(s) (1.0 - smoothstep((s) * 0.35, (s) * 0.9, px))
    float big = npNoise(P * 9.0), mid = npNoise(P * 34.0);
    if (pat == 1) {                                                       // Stoff: Gewebe und weiche Knitter
      float k = NEAR(0.0016), w = sin(P.x * 4200.0 + P.z * 1500.0) * sin(P.y * 4000.0);
      col *= 0.93 + 0.1 * big + 0.05 * mid + 0.06 * k * w;
      float cr = smoothstep(0.1, 0.9, npNoise(P * vec3(17.0, 12.0, 17.0) + 0.8 * mid));                 // weiche Knitter
      col *= 0.9 + 0.12 * cr; h = 0.0034 * cr * NEAR(0.05) + 0.001 * mid * NEAR(0.03) + 0.00006 * k * w;
      rough = clamp(rough + 0.1 * (mid - 0.5), 0.05, 1.0); npSheen = 0.35 * smoothstep(0.5, 0.9, rough);
    } else if (pat == 2) {                                                // Strick: senkrechte Rippen, Maschen
      float k = NEAR(0.006), a = abs(sin(vNpUv.x * 560.0)), m = 0.5 + 0.5 * sin(vNpUv.y * 1500.0 + step(0.0, sin(vNpUv.x * 560.0)) * 1.6);
      col *= mix(0.86, 0.72 + 0.36 * a * (0.7 + 0.3 * m), k) * (0.95 + 0.1 * big);
      h = k * (0.0012 * a + 0.0004 * m) + 0.0012 * npNoise(P * 20.0) * NEAR(0.03); npSheen = 0.6;
    } else if (pat == 3 || pat == 10) {                                   // Haut (10: feuchte Haut)
      float pore = npNoise(P * 1400.0), k = NEAR(0.0012);
      col *= 0.96 + 0.06 * mid + 0.05 * (npNoise(P * 160.0) - 0.5);
      col.r *= 1.0 + 0.05 * (big - 0.5);
      if (pat == 3) { h = 0.00005 * pore * k; rough = clamp(rough + 0.16 * (npNoise(P * 60.0) - 0.45), 0.2, 1.0); }
      else { h = 0.0002 * npNoise(P * 420.0) * NEAR(0.002); rough = clamp(rough + 0.12 * (mid - 0.5), 0.12, 1.0); }
      npSkin = 1.0;
    } else if (pat == 4) {                                                // Haar: Strähnen entlang uv.y
      float s1 = npNoise(vec3(vNpUv.x * 620.0, vNpUv.y * 5.0, 3.0)), s2 = npNoise(vec3(vNpUv.x * 2300.0, vNpUv.y * 9.0, 9.0));
      float k = NEAR(0.0018);
      col *= 0.62 + 0.42 * mix(0.5, s1, NEAR(0.006)) + 0.34 * mix(0.5, s2, k);
      h = 0.0004 * s1 * NEAR(0.004) + 0.00015 * s2 * k;
      rough = clamp(rough + 0.15 * (s1 - 0.5), 0.2, 1.0); npHair = 1.0;
      npT = normalize(vNpT + 0.0001);
    } else if (pat == 5) {                                                // Leder: Narbung, abgewetzt
      float g = npNoise(P * 520.0), k = NEAR(0.003);
      col *= 0.86 + 0.22 * big + 0.12 * (mid - 0.5) + 0.1 * k * (g - 0.5);
      h = 0.00022 * g * k + 0.0008 * npNoise(P * 24.0) * NEAR(0.03); rough = clamp(rough + 0.2 * (mid - 0.5), 0.12, 1.0);
    } else if (pat == 6) {                                                // Fell: kurze, liegende Haare
      float s = npNoise(vec3(P.x * 900.0, P.y * 190.0, P.z * 900.0)), s2 = npNoise(vec3(P.x * 260.0, P.y * 60.0, P.z * 260.0));
      col *= 0.62 + 0.45 * mix(0.5, s, NEAR(0.002)) + 0.35 * mix(0.5, s2, NEAR(0.007));
      h = 0.0007 * s * NEAR(0.0016) + 0.0016 * s2 * NEAR(0.006); npSheen = 0.9;
    } else if (pat == 7) {                                                // Pailletten: jede kippt anders, funkelt
      vec2 q = vNpUv * 210.0; q.x += 0.5 * mod(floor(q.y), 2.0); vec2 c = floor(q), f = fract(q) - 0.5;
      float k = NEAR(0.009), r1 = npHash(vec3(c, 1.0)), r2 = npHash(vec3(c, 5.0));
      col *= mix(1.0, (0.55 + 0.75 * r1) * (1.0 - 0.55 * smoothstep(0.38, 0.5, length(f))), k);
      vec3 sx = normalize(dFdx(-vViewPosition)), sy = normalize(dFdy(-vViewPosition));
      normal = normalize(normal + k * 0.42 * ((r1 - 0.5) * sx + (r2 - 0.5) * sy)); rough = mix(rough + 0.12, rough, k);
    } else if (pat == 8) {                                                // Auge: uv = Lage in Augenradien, x = Irisgrösse, y = dunkle Lederhaut
      vec2 q = vNpUv; float r = length(q), R = vNpM.x, a = atan(q.y, q.x);
      float fib = npNoise(vec3(a * 9.0, r * 5.0, 2.0)) * 0.6 + npNoise(vec3(a * 26.0, r * 9.0, 7.0)) * 0.4;
      float e = max(fwidth(r), 0.012), iris = 1.0 - smoothstep(R - e, R + e, r);
      float slit = var > 0.2 ? length(q * vec2(2.6, 0.62)) : var > 0.05 ? length(q * vec2(0.62, 1.9)) : r;
      float pr = R * mix(0.42, 0.6, vNpM.y), pup = 1.0 - smoothstep(pr - e, pr + e, slit);
      vec3 sc = mix(vec3(0.6, 0.57, 0.54) * (1.0 - 0.25 * smoothstep(0.55, 1.0, r)), col * 0.12, vNpM.y);
      vec3 ic = col * (0.42 + 0.9 * fib) * (0.75 + 0.9 * smoothstep(R * 0.95, R * 0.45, r)) * (1.0 - 0.75 * smoothstep(R * 0.78, R, r));
      col = mix(mix(sc, ic, iris), vec3(0.004), pup);
      col *= 1.0 - 0.45 * smoothstep(0.12, 0.72, q.y);                    // Schatten vom Oberlid
      rough = 0.09; metal = 0.0; glow *= iris * (1.0 - pup) * (0.4 + fib);
    } else if (pat == 9) {                                                // Abzeichen aus der gemeinsamen Bildtafel
      vec4 t = texture2D(uNpAtlas, vNpUv); col = mix(col, t.rgb, t.a); glow *= t.a;
    } else if (pat == 11) {                                               // Jeans: Köper-Diagonale, ausgewaschen
      float k = NEAR(0.0022), w = sin((P.x + P.z) * 2600.0 + P.y * 2600.0);
      float cr = smoothstep(0.1, 0.9, npNoise(P * vec3(19.0, 13.0, 19.0) + 0.8 * mid));
      col *= 0.72 + 0.5 * big * mid + 0.12 * mid + 0.2 * cr + 0.09 * k * w;
      h = 0.0045 * cr * NEAR(0.05) + 0.00006 * k * w; npSheen = 0.2;
    } else if (pat == 12) {                                               // Panzerhaut: grobe Platten mit Rissen
      float a = npNoise(P * 62.0 + mid), b = npNoise(P * 210.0 + 4.0), cr = smoothstep(0.0, 0.05, abs(a - 0.5));
      float k = NEAR(0.012);
      col *= mix(0.9, 0.62 + 0.32 * cr + 0.12 * b, k) * (0.8 + 0.4 * mid); h = k * (0.0006 * cr + 0.0007 * b) + 0.0016 * mid * NEAR(0.02); npSkin = 0.25;
    } else if (pat == 13) {                                               // Federn: überlappende Reihen mit Kiel
      vec2 q = vNpUv * vec2(1.0, 1.0); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = fract(q); f.x -= 0.5;
      float k = 1.0 - smoothstep(0.25, 0.8, max(fwidth(vNpUv.x), fwidth(vNpUv.y))), tip = smoothstep(0.0, 0.5, f.y - 1.6 * f.x * f.x);
      float barb = sin((f.y * 26.0 + abs(f.x) * 34.0)), kiel = 1.0 - smoothstep(0.0, 0.06, abs(f.x));
      col *= mix(0.85, (0.62 + 0.45 * tip) * (0.95 + 0.07 * barb) + 0.1 * kiel, k) * (0.85 + 0.3 * npHash(vec3(floor(q), 2.0)));
      h = k * (0.0012 * tip + 0.0004 * kiel); npSheen = 0.5;
    } else {                                                              // glatt: Lack, Kunststoff, Metall
      col *= 0.95 + 0.07 * big + 0.04 * (mid - 0.5); rough = clamp(rough + 0.1 * (mid - 0.5) + 0.06 * (big - 0.5), 0.04, 1.0);
    }
    if (h != 0.0) normal = npBump(normal, h, faceDirection);
    diffuseColor.rgb = col; roughnessFactor = rough; metalnessFactor = metal;
    totalEmissiveRadiance += col * glow;
    // Gesprächslicht: hellt die Person gegenüber sanft auf, wenn sie im Schatten steht (nur auf wenige Meter)
    if (uNpFace > 0.0) totalEmissiveRadiance += col * (1.0 - metal) * vec3(1.0, 0.94, 0.86) * uNpFace * (0.3 + 0.7 * saturate(dot(normal, normalize(vViewPosition)))) * exp(-0.09 * dot(vViewPosition, vViewPosition));
  }`;

/* Direktes Licht: wie three.js, dazu durchscheinende Haut, Haarglanz und weicher Stoffrand */
const LIGHT = `
  void RE_Direct_Npc(const in IncidentLight L, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial material, inout ReflectedLight r) {
    RE_Direct_Physical(L, gp, gn, gv, gc, material, r);
    float nl = dot(gn, L.direction), nv = saturate(dot(gn, gv));
    if (npSkin > 0.0) {
      float wrap = saturate((nl + 0.35) / 1.35) - saturate(nl);
      r.directDiffuse += npSkin * L.color * BRDF_Lambert(material.diffuseContribution) * vec3(0.72, 0.29, 0.19) * max(wrap, 0.0);
    }
    if (npSheen > 0.0) r.directDiffuse += npSheen * L.color * BRDF_Lambert(material.diffuseContribution + 0.03) * pow(1.0 - nv, 3.0) * saturate(nl + 0.2) * 1.6;
    if (npHair > 0.0) {
      vec3 H = normalize(L.direction + gv), T = normalize(npT + gn * 0.12), T2 = normalize(npT - gn * 0.1);
      float a = dot(T, H), b = dot(T2, H), vis = saturate(nl * 1.6 + 0.25);
      r.directSpecular += L.color * vis * (0.018 * pow(sqrt(max(0.0, 1.0 - a * a)), 90.0) + material.diffuseContribution * 0.5 * pow(sqrt(max(0.0, 1.0 - b * b)), 24.0));
    }
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Npc`;

/* ---------- Detailstufen (Prompt 19b) ----------
   Nahe Figuren sind einzelne SkinnedMesh, mittlere und ferne stehen zu Dutzenden in einem BatchedMesh (js/npc/batch.js).
   Dort liest der Shader die Gelenke aus einer gemeinsamen Textur: eine Zeile je Person, drei Bildpunkte je Gelenk.
   Überblendet wird mit einem Punktmuster: Jede Stufe zeichnet nur die Punkte zwischen vNpFade.x und vNpFade.y, zusammen
   ergeben sie immer genau eine ganze Figur. */
const N_BONES = BONES.length, FADE_V = 'varying vec2 vNpFade;\n';
const FADE_F = `
  { float npD = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (npD < vNpFade.x || npD >= vNpFade.y) discard; }`;
const BATCH_PARS = `
  uniform highp sampler2D uNpBones; attribute vec4 skinIndex; attribute vec4 skinWeight;
  mat4 npBone(int row, float i) {
    int x = int(i + 0.5) * 3;
    vec4 a = texelFetch(uNpBones, ivec2(x, row), 0), b = texelFetch(uNpBones, ivec2(x + 1, row), 0), c = texelFetch(uNpBones, ivec2(x + 2, row), 0);
    return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0);
  }`;
const BATCH_MAIN = `#include <batching_vertex>
  int npRow = int(getIndirectIndex(gl_DrawID) + 0.5);
  mat4 npSkinM = skinWeight.x * npBone(npRow, skinIndex.x);
  if (skinWeight.y > 0.0) npSkinM += skinWeight.y * npBone(npRow, skinIndex.y);
  if (skinWeight.z > 0.0) npSkinM += skinWeight.z * npBone(npRow, skinIndex.z);
  if (skinWeight.w > 0.0) npSkinM += skinWeight.w * npBone(npRow, skinIndex.w);`;
const skinned = (v) => v.replace('#include <skinnormal_vertex>', 'objectNormal = mat3(npSkinM) * objectNormal;').replace('#include <skinning_vertex>', 'transformed = (npSkinM * vec4(transformed, 1.0)).xyz;');
/* Oberfläche in der Ferne: Muster sind kleiner als ein Bildpunkt, es bleiben Farbe, Glanz und Leuchten */
const BODY_FAR = `
  {
    int pat = int(floor(vNpM.w + 0.01)); vec3 col = diffuseColor.rgb;
    roughnessFactor = clamp(vNpM.x, 0.05, 1.0); metalnessFactor = vNpM.y; float glow = vNpM.z;
    if (pat == 1) { col *= 0.99; npSheen = 0.2; } else if (pat == 2 || pat == 13) { col *= 0.86; npSheen = 0.5; } else if (pat == 3 || pat == 10) npSkin = 1.0;
    else if (pat == 4) { col *= 1.0; npHair = 1.0; npT = normalize(vNpT + 0.0001); } else if (pat == 6) { col *= 1.02; npSheen = 0.9; }
    else if (pat == 7) { col *= 0.85; roughnessFactor += 0.12; } else if (pat == 8) { col = vec3(0.12); roughnessFactor = 0.12; metalnessFactor = 0.0; glow *= 0.2; }
    else if (pat == 9) { vec4 t = texture2D(uNpAtlas, vNpUv); col = mix(col, t.rgb, t.a); glow *= t.a; } else if (pat == 11) col *= 0.98;
    diffuseColor.rgb = col; totalEmissiveRadiance += col * glow;
  }`;

/* Gesprächslicht (Prompt 20b): 0 = aus */
const FACE = { value: 0 };
export function setFaceLight(k) { FACE.value = k; }
let near = null;
function surface(kind, bones) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 1, metalness: 0 }), batch = kind !== 'nah';
  mat.emissive.set(0x000000);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNpAtlas = { value: atlas() }; sh.uniforms.uNpFace = FACE; if (batch) sh.uniforms.uNpBones = { value: bones };
    let v = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aMat; attribute vec4 aTan; varying vec4 vNpM; varying vec3 vNpP; varying vec2 vNpUv; varying vec3 vNpT;' + FADE_V)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vNpM = aMat; vNpP = position; vNpUv = uv; vec4 npTan = vec4(aTan.xyz, 0.0);
        ${batch ? `npTan = batchingMatrix * npSkinM * npTan; vec4 npF = texelFetch(uNpBones, ivec2(${N_BONES * 3}, npRow), 0); vNpFade = ${kind === 'mittel' ? 'npF.xy' : 'vec2(npF.y, 2.0)'};` : `
        #ifdef USE_SKINNING
          npTan = skinMatrix * npTan; vNpFade = vec2(-1.0, getBoneMatrix(${N_BONES}.0)[0].x);
        #else
          vNpFade = vec2(-1.0, 2.0);
        #endif`}
        vNpT = normalMatrix * npTan.xyz;`);
    if (batch) v = skinned(v.replace('#include <batching_pars_vertex>', '#include <batching_pars_vertex>' + BATCH_PARS).replace('#include <batching_vertex>', BATCH_MAIN));
    sh.vertexShader = v;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', PARS + '\n#include <lights_physical_pars_fragment>\n' + LIGHT)
      .replace('#include <common>', '#include <common>\n' + FADE_V)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + FADE_F)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (kind === 'fern' ? BODY_FAR : BODY));
  };
  mat.customProgramCacheKey = () => 'npc8' + kind;
  return mat;
}
/* Das Material der nahen Figuren (für alle dasselbe) */
export const npcMaterial = () => (near ??= surface('nah'));
/* Material für eine Sammelfigur: kind 'mittel' oder 'fern', bones = gemeinsame Gelenk-Textur */
export const batchMaterial = (kind, bones) => surface(kind, bones);
/* Schatten der Sammelfiguren */
export function batchDepth(bones) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNpBones = { value: bones };
    sh.vertexShader = skinned(sh.vertexShader.replace('#include <batching_pars_vertex>', '#include <batching_pars_vertex>' + BATCH_PARS).replace('#include <batching_vertex>', BATCH_MAIN));
  };
  m.customProgramCacheKey = () => 'npc7schatten';
  return m;
}
