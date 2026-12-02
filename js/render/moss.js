/* Moos-Shader für Stein (Felsen, Ruinen): Moos auf flachen Oberseiten, fleckig nach Welt-Position. */

/* Moos auf Oberseiten von Steinen (Felsen, Ruinen): je flacher und je nach Fleck mehr Moos.
   Die Lage kommt aus der Welt-Position, nicht aus Zufall → überall gleich, auch nach Neuladen. */
export function mossify(mat, amount = 1) {
  const prev = mat.onBeforeCompile;
  const uMoss = { value: amount };
  mat.userData.moss = uMoss;
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    sh.uniforms.uMossAmount = uMoss;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMossN; varying vec3 vMossP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { mat4 mm = modelMatrix;
          #ifdef USE_INSTANCING
            mm = modelMatrix * instanceMatrix;
          #endif
          vMossN = normalize(mat3(mm) * objectNormal);
          vMossP = (mm * vec4(transformed, 1.0)).xyz; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vMossN; varying vec3 vMossP;
        float mossHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float mossNoise(vec3 p) {
          vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(mossHash(i), mossHash(i + vec3(1,0,0)), f.x), mix(mossHash(i + vec3(0,1,0)), mossHash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(mossHash(i + vec3(0,0,1)), mossHash(i + vec3(1,0,1)), f.x), mix(mossHash(i + vec3(0,1,1)), mossHash(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        uniform float uMossAmount;
        float mossMask = 0.0;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        { float n = mossNoise(vMossP * 0.9) * 0.6 + mossNoise(vMossP * 4.0) * 0.4;
          mossMask = smoothstep(0.25, 0.7, vMossN.y * 0.85 + (n - 0.5) * 0.9) * uMossAmount;
          vec3 moss = mix(vec3(0.075, 0.11, 0.03), vec3(0.16, 0.2, 0.05), mossNoise(vMossP * 9.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, moss, mossMask); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 1.0, mossMask);`);
  };
}
