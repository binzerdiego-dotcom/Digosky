/* Atmosphäreneintritt (Prompt 09a): glühende Plasma-Hülle um das Schiff.
   Eine nach hinten weit aufgehende Schale (Drehkörper) zeigt mit der Spitze in die Flugrichtung.
   Vorn weiss-gelb glühend (Stossfront), nach hinten orange, rot und violett auslaufend, mit flackernden
   Längsstreifen, die nach hinten wegziehen. Leuchtet additiv (kein Licht, keine Schatten). heat 0..1. */
import * as THREE from 'three';

const VERT = /* glsl */`
  varying float vAlong;
  varying float vAng;
  varying float vRim;
  uniform float uFront, uLen;
  void main() {
    vAlong = clamp((uFront - position.y) / uLen, 0.0, 1.0);
    vAng = atan(position.x, position.z);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * normal);
    vRim = 1.0 - abs(dot(n, normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
  }`;

const FRAG = /* glsl */`
  varying float vAlong;
  varying float vAng;
  varying float vRim;
  uniform float uHeat, uTime;
  float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
  float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
  void main() {
    float a = vAlong;
    // Längsstreifen, die nach hinten wegziehen und flackern
    float k = vAng * 6.0 / 3.14159;
    float stripes = n1(k * 2.0 + 7.0) * 0.6 + n1(k * 5.3 - uTime * 0.7) * 0.4;
    float flow = n1(a * 9.0 - uTime * 14.0 + stripes * 5.0);
    float streak = mix(0.55, 1.35, stripes) * mix(0.7, 1.25, flow);
    // Farbe: Stossfront weiss-gelb, dann orange, rot, am Ende violett
    vec3 c = mix(vec3(1.0, 0.95, 0.8), vec3(1.0, 0.62, 0.22), smoothstep(0.0, 0.18, a));
    c = mix(c, vec3(1.0, 0.28, 0.12), smoothstep(0.15, 0.45, a));
    c = mix(c, vec3(0.75, 0.2, 0.55), smoothstep(0.5, 0.95, a));
    float front = exp(-a * 9.0) * 2.2;
    float body = (1.0 - smoothstep(0.25, 1.0, a)) * (0.35 + 0.65 * vRim);
    float glow = (front + body * streak) * uHeat;
    // Bei wenig Hitze bleibt nur die Front
    glow *= mix(smoothstep(0.35, 0.0, a), 1.0, smoothstep(0.15, 0.6, uHeat));
    gl_FragColor = vec4(c * glow * 1.6, 1.0);
  }`;

export function createReentry(scene) {
  // Umriss (Radius, Höhe): Spitze vorn bei y = 6, weit nach hinten offen
  const pts = [[0, 6.0], [1.3, 5.7], [2.4, 4.8], [3.2, 3.3], [3.9, 1.0], [4.6, -2.5], [5.4, -7.5], [6.1, -13.5], [6.6, -19]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, 48);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uHeat: { value: 0 }, uTime: { value: 0 }, uFront: { value: 6.0 }, uLen: { value: 25.0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 5;
  scene.add(mesh);
  const Y = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();

  return {
    /* pos: lokale Position des Schiffs, vel: Geschwindigkeit (Welt-Richtung), heat 0..1 */
    update(dt, pos, vel, heat) {
      mesh.visible = heat > 0.01 && vel.lengthSq() > 1;
      if (!mesh.visible) return;
      mat.uniforms.uHeat.value = heat;
      mat.uniforms.uTime.value += dt;
      mesh.position.copy(pos);
      mesh.quaternion.setFromUnitVectors(Y, dir.copy(vel).normalize());
      // Etwas pulsierend grösser bei viel Hitze
      const s = 0.9 + heat * 0.25 + Math.sin(mat.uniforms.uTime.value * 23) * 0.015 * heat;
      mesh.scale.set(s, 1, s);
    },
    hide() { mesh.visible = false; },
  };
}
