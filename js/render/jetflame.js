/* Düsenflammen des Jetpacks (Prompt 11). Je Düse drei Schichten, alle additiv und ohne Tiefe schreiben:
   - Kern: kurz und schmal, fast weiss mit einem Hauch Blau (heissester Teil direkt an der Düse)
   - Mantel: länger und breiter, von Gelb über Orange nach Rot, am Ende ausgefranst
   - Glühen: weicher Lichtfleck am Austritt (Sprite)
   Die Flamme ist ein offener Kegel; die Helligkeit kommt aus dem Blickwinkel (Mitte hell, Rand weich) und läuft
   zur Spitze aus. Ein schnelles Flackern und „Schockringe“ wandern die Flamme hinunter.
   Die Farbe wird gegen die Belichtung ausgeglichen (tagsüber ist die Belichtung niedrig), damit die Flamme bei
   Tag wie bei Nacht kräftig leuchtet. k = Stärke 0..1 (0 = aus, ~0,3 = Gleiten, 1 = voller Schub). */
import * as THREE from 'three';
import { renderer } from './renderer.js';

const VERT = /* glsl */`
  varying vec2 vUv;
  varying vec3 vN, vV;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vN = normalize(normalMatrix * normal);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = /* glsl */`
  varying vec2 vUv;
  varying vec3 vN, vV;
  uniform float uK, uTime, uGain, uCore, uSeed;
  void main() {
    float t = 1.0 - vUv.y;                                  // 0 an der Düse, 1 an der Spitze
    float face = abs(dot(normalize(vN), normalize(vV)));   // Mitte der Flamme hell, Rand weich
    float body = pow(face, uCore > 0.5 ? 2.2 : 1.4);
    // Flackern und wandernde Schockringe
    float flick = 0.82 + 0.18 * sin(uTime * 53.0 + uSeed * 7.0) * sin(uTime * 31.0 + t * 9.0);
    float rings = uCore > 0.5 ? 1.0 : 0.8 + 0.2 * sin(t * 26.0 - uTime * 48.0);
    // ausgefranstes Ende: Länge schwankt je Seite ein wenig
    float edge = 1.0 - smoothstep(0.55 + 0.25 * sin(vUv.x * 18.0 + uTime * 23.0 + uSeed), 1.0, t);
    float fall = (1.0 - t) * edge * smoothstep(0.0, 0.08, t + 0.02);
    vec3 c;
    if (uCore > 0.5) c = mix(vec3(0.82, 0.92, 1.0), vec3(1.0, 0.86, 0.6), smoothstep(0.0, 0.8, t));
    else {
      c = mix(vec3(1.0, 0.85, 0.5), vec3(1.0, 0.5, 0.16), smoothstep(0.05, 0.45, t));
      c = mix(c, vec3(0.75, 0.18, 0.06), smoothstep(0.5, 1.0, t));
    }
    float a = body * fall * flick * rings * uK;
    gl_FragColor = vec4(c * a * uGain, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/* Weiches rundes Licht als Textur (einmal für alle Glüh-Sprites) */
let glowTex = null;
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,240,215,1)');
  r.addColorStop(0.25, 'rgba(255,190,110,0.55)');
  r.addColorStop(0.6, 'rgba(255,120,50,0.14)');
  r.addColorStop(1, 'rgba(255,90,30,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

function flameMaterial(core, seed) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uK: { value: 0 }, uTime: { value: 0 }, uGain: { value: 3 }, uCore: { value: core ? 1 : 0 }, uSeed: { value: seed } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

/* Offener Kegel: oben (Düse) breit, unten spitz; Ursprung an der Düse, Länge 1 nach unten (wird skaliert) */
function cone(rTop, rBottom) {
  return new THREE.CylinderGeometry(rTop, rBottom, 1, 20, 8, true).translate(0, -0.5, 0);
}

/* exits = Liste von [x, y, z] (Düsen-Austritte im Modell der Figur) */
export function createJetFlames(exits) {
  const group = new THREE.Group();
  const coreGeo = cone(0.05, 0.012), mantleGeo = cone(0.085, 0.03);
  const parts = [];
  exits.forEach(([x, y, z], i) => {
    const core = new THREE.Mesh(coreGeo, flameMaterial(true, i * 1.7));
    const mantle = new THREE.Mesh(mantleGeo, flameMaterial(false, i * 2.9 + 0.5));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    for (const m of [core, mantle, glow]) { m.position.set(x, y, z); m.renderOrder = 6; m.frustumCulled = false; group.add(m); }
    glow.position.y -= 0.06;
    parts.push({ core, mantle, glow });
  });
  group.visible = false;
  let time = 0, warm = 3;

  function update(dt, k) {
    // Die ersten Bilder unsichtbar mitzeichnen (Stärke 0), damit die Shader nicht erst beim Zünden übersetzt werden
    if (warm > 0) { warm--; k = Math.max(k, 0.001); }
    group.visible = k > 0.01 || warm > 0;
    if (!group.visible) return;
    time += dt;
    // gegen die Belichtung ausgleichen: tagsüber ~0,33, nachts bis 1,5
    const gain = 1.1 / Math.max(0.2, renderer.toneMappingExposure);
    for (const { core, mantle, glow } of parts) {
      const jitter = 0.92 + 0.08 * Math.sin(time * 41 + core.material.uniforms.uSeed.value);
      core.scale.set(0.8 + k * 0.2, (0.16 + k * 0.22) * jitter, 0.8 + k * 0.2);
      mantle.scale.set(0.75 + k * 0.35, (0.22 + k * 0.62) * jitter, 0.75 + k * 0.35);
      for (const m of [core, mantle]) {
        const u = m.material.uniforms;
        u.uK.value = k < 0.01 ? 0 : Math.min(1, 0.35 + k * 0.75); u.uTime.value = time; u.uGain.value = gain * (m === core ? 1.5 : 1.15);
      }
      const s = 0.28 + k * 0.42;
      glow.scale.set(s, s, 1);
      glow.material.color.setScalar(k < 0.01 ? 0 : gain * (0.35 + k * 0.65));
    }
  }

  return { group, update };
}
