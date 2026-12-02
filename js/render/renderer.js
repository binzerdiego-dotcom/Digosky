/* Renderer, Szene, Kamera, Grundlicht und einfacher Himmel.
   Der richtige Look im Stil der Vorlage (Wrap-Licht, farbige Schatten, Bloom, Dunst …) kommt in Prompt 03a. */
import * as THREE from 'three';

export const canvas = document.getElementById('game');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 9000);

export const SKY = {
  top: new THREE.Color(0x3f8fe8),
  horizon: new THREE.Color(0xcfe6f5),
  ground: new THREE.Color(0x9cc79a),
};
scene.background = SKY.horizon.clone();
scene.fog = new THREE.Fog(SKY.horizon.clone(), 260, 2600);

/* Licht: warme Sonne, kühles Himmelslicht von oben, grünlich-warmes Licht vom Boden */
export const hemi = new THREE.HemisphereLight(0xbfdcff, 0x6f8a4a, 1.25);
scene.add(hemi);
export const sun = new THREE.DirectionalLight(0xfff0d6, 2.6);
export const SUN_DIR = new THREE.Vector3(0.55, 0.75, 0.35).normalize();
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 400;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);

/* Himmelskuppel mit Farbverlauf und weicher Sonnenscheibe – folgt immer der Kamera */
const skyMat = new THREE.ShaderMaterial({
  uniforms: {
    top: { value: SKY.top }, horizon: { value: SKY.horizon }, ground: { value: SKY.ground },
    sunDir: { value: SUN_DIR },
  },
  vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
  fragmentShader: `uniform vec3 top, horizon, ground, sunDir; varying vec3 vDir;
    void main(){
      float h = vDir.y;
      vec3 c = h > 0.0 ? mix(horizon, top, pow(smoothstep(0.0, 0.65, h), 0.8)) : mix(horizon, ground, smoothstep(0.0, -0.25, h));
      float s = max(dot(normalize(vDir), sunDir), 0.0);
      c += vec3(1.0, 0.86, 0.6) * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.22);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
});
export const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat);
sky.renderOrder = -1;
sky.frustumCulled = false;
scene.add(sky);

/* Pro Bild: Himmel und Schattenkamera an die Kamera hängen (alles in Zeichen-Koordinaten) */
export function followCamera(focusLocal) {
  sky.position.copy(camera.position);
  sun.target.position.copy(focusLocal);
  sun.position.copy(focusLocal).addScaledVector(SUN_DIR, 200);
}

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

export function render() { renderer.render(scene, camera); }
