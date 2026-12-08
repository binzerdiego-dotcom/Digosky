/* Bild-Effekte für den Hyperraum-Sprung (Prompt 10), alles im Shader, keine Texturen.
   - Lichtlinien: ein flaches Bild über der Szene (additiv, ohne Tiefentest). Sterne werden zu Linien, die vom
     Fluchtpunkt (dort, wohin die Nase zeigt) nach aussen ziehen; Länge und Helligkeit steuert der Ablauf.
     Dazu ein Glühen am Fluchtpunkt und der weisse Blitz beim Sprung und beim Austritt.
   - Tunnel: eigene kleine Szene mit dem wirbelnden, blau-weissen Hyperraum (Rauschen in Tunnel-Koordinaten,
     Lichtfäden, helles Ende in der Tiefe) und dem Schiff davor. Solange man im Tunnel ist, wird die Welt nicht
     gezeichnet – in dieser Zeit entsteht das Zielsystem (Gelände, Pflanzen) im Hintergrund.
   Ein Bloom gibt es im Spiel bewusst nicht (Entscheidung 4.01); das Leuchten ist hier Teil der Shader. */
import * as THREE from 'three';

const VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/* Lichtlinien, Glühen am Fluchtpunkt, Blitz */
const STREAK_FRAG = /* glsl */`
precision highp float;
uniform float uTime, uStreak, uLen, uFlash, uAspect, uGlow;
uniform vec2 uCenter;
varying vec2 vUv;
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * vec2(uAspect, 1.0) - uCenter;
  float r = length(p), a = atan(p.y, p.x);
  vec3 col = vec3(0.0);
  if (uStreak > 0.001) {
    // zwei Lagen Linien: jede Winkel-Zelle hat eine Linie, die nach aussen wandert
    for (int L = 0; L < 2; L++) {
      float cells = L == 0 ? 170.0 : 290.0;
      float ca = (a / 6.2831853 + 0.5) * cells;
      float id = floor(ca), fa = fract(ca) - 0.5;
      float h = hash(id + float(L) * 91.7), h2 = hash(id * 1.7 + 3.1 + float(L) * 13.0);
      float sp = 0.22 + h2 * 0.55;
      float head = 0.04 + fract(h + uTime * sp * (0.6 + uLen)) * 2.6;
      float len = uLen * head * (0.35 + 0.65 * h) + 0.004;
      float along = smoothstep(head - len, head - len * 0.6, r) * (1.0 - smoothstep(head, head + 0.006, r));
      float tail = clamp((r - (head - len)) / len, 0.0, 1.0);
      float arc = abs(fa) * 6.2831853 / cells * r;                 // Abstand quer zur Linie
      float w = 0.0011 + 0.0016 * h2 + uLen * 0.0012;
      float line = exp(-arc * arc / (w * w));
      float b = along * line * (0.25 + 0.75 * tail * tail) * (0.35 + 0.65 * h) * smoothstep(0.015, 0.2, r);
      col += mix(vec3(0.5, 0.72, 1.0), vec3(1.0, 0.98, 0.95), h2) * b * (L == 0 ? 1.0 : 0.6);
    }
    col *= uStreak * 1.7;
  }
  col += vec3(0.55, 0.78, 1.0) * uGlow * (exp(-r * r * 22.0) + 0.25 * exp(-r * 4.0));
  col += vec3(uFlash) * vec3(0.92, 0.96, 1.0);
  gl_FragColor = vec4(col, 1.0);
}`;

/* Tunnel: Tiefe z = 0,5 / Abstand zur Mitte; Rauschen läuft mit der Zeit auf einen zu, Wirbel dreht sich */
const TUNNEL_FRAG = /* glsl */`
precision highp float;
uniform float uTime, uAspect, uFade, uSpeed;
uniform vec2 uCenter;
varying vec2 vUv;
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * n3(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s; }
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * vec2(uAspect, 1.0) - uCenter;
  float r = max(length(p), 1e-3), a = atan(p.y, p.x);
  float z = 0.5 / r;
  float t = uTime;
  float tw = a + z * 0.32 + t * 0.55;                     // Wirbel: dreht mit der Tiefe und der Zeit
  float depth = z * 1.1 + t * uSpeed;                     // Muster kommt aus der Tiefe auf einen zu
  vec3 q = vec3(cos(tw) * 1.7, sin(tw) * 1.7, depth);
  float n = fbm(q);
  float n2 = fbm(q * 2.2 + vec3(4.0, 1.0, t * 1.5));
  vec3 deep = vec3(0.012, 0.03, 0.12), blue = vec3(0.07, 0.28, 0.9), cyan = vec3(0.55, 0.85, 1.0);
  vec3 col = mix(deep, blue, smoothstep(0.32, 0.78, n));
  col = mix(col, cyan, smoothstep(0.42, 0.75, n * n2 * 1.9));
  // Lichtfäden entlang des Tunnels (ganze Wellenzahlen um den Kreis: keine Naht)
  float f1 = pow(max(0.0, 1.0 - abs(sin(tw * 5.0 + n * 3.5))), 26.0) * smoothstep(0.35, 0.7, n2);
  float f2 = pow(max(0.0, 1.0 - abs(sin(tw * 13.0 - n2 * 5.0 + t))), 40.0) * smoothstep(0.45, 0.75, n);
  col += vec3(0.75, 0.9, 1.0) * (f1 * 1.6 + f2 * 0.9);
  // Funken, die an einem vorbeiziehen
  float cells = 64.0, ca = (a / 6.2831853 + 0.5) * cells, id = floor(ca);
  float sd = fract(sin(id * 78.233) * 43758.5453);
  float sz = fract(sd * 7.0 + depth * 0.25);
  float spark = exp(-pow((fract(ca) - 0.5) * 6.2831853 / cells * r / 0.004, 2.0)) * smoothstep(0.96, 1.0, sz) * smoothstep(0.1, 0.5, r);
  col += vec3(0.9, 0.95, 1.0) * spark * 2.0;
  // helles Ende in der Tiefe, nahe Wände dunkler (wirkt wie Bewegungsunschärfe)
  col = mix(col, vec3(0.86, 0.94, 1.0), smoothstep(2.2, 9.0, z));
  col += vec3(0.45, 0.68, 1.0) * exp(-r * 3.0) * 0.55;
  col *= 0.6 + 0.4 * smoothstep(1.7, 0.35, r);
  gl_FragColor = vec4(col * uFade, 1.0);
}`;

export function createHyperFx(mainScene) {
  const quad = new THREE.PlaneGeometry(2, 2);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // Lichtlinien und Blitz über allem
  const su = {
    uTime: { value: 0 }, uStreak: { value: 0 }, uLen: { value: 0 }, uFlash: { value: 0 }, uGlow: { value: 0 },
    uAspect: { value: 1 }, uCenter: { value: new THREE.Vector2() },
  };
  const streakMat = new THREE.ShaderMaterial({
    uniforms: su, vertexShader: VERT, fragmentShader: STREAK_FRAG,
    blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true,
  });
  const overlay = new THREE.Scene();
  const sm = new THREE.Mesh(quad, streakMat);
  sm.frustumCulled = false;
  overlay.add(sm);

  // Tunnel-Szene: Hintergrund und das Schiff. Licht wie in der Hauptszene aufgebaut (ein Richtungslicht mit
  // Schatten, ein Himmelslicht), damit die Schiffs-Materialien nicht neu übersetzt werden müssen.
  const tu = { uTime: { value: 0 }, uAspect: { value: 1 }, uFade: { value: 1 }, uSpeed: { value: 3.2 }, uCenter: su.uCenter };
  const tunnelMat = new THREE.ShaderMaterial({ uniforms: tu, vertexShader: VERT, fragmentShader: TUNNEL_FRAG, depthTest: false, depthWrite: false });
  const tunnel = new THREE.Scene();
  const bg = new THREE.Mesh(quad, tunnelMat);
  bg.frustumCulled = false; bg.renderOrder = -1000;
  tunnel.add(bg);
  const key = new THREE.DirectionalLight(0xcfe6ff, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  const sc = key.shadow.camera; sc.left = -12; sc.right = 12; sc.top = 12; sc.bottom = -12; sc.near = 1; sc.far = 120;
  const hemi = new THREE.HemisphereLight(0x8fc4ff, 0x10204a, 1.1);
  tunnel.add(key, key.target, hemi);
  tunnel.fog = mainScene.fog;

  let shipModel = null, inTunnel = false;
  const camFwd = new THREE.Vector3(), camUp = new THREE.Vector3();

  return {
    uniforms: su,
    /* Werte pro Bild: streak/len/flash/glow (0..1 bzw. Länge), time in s */
    set(o) {
      for (const k of ['streak', 'len', 'flash', 'glow']) if (o[k] !== undefined) su['u' + k[0].toUpperCase() + k.slice(1)].value = o[k];
      if (o.time !== undefined) { su.uTime.value = o.time; tu.uTime.value = o.time; }
      if (o.fade !== undefined) tu.uFade.value = o.fade;
    },
    /* Fluchtpunkt in Bild-Koordinaten (Normgerät, x und y von -1 bis 1) */
    setCenter(nx, ny, aspect) { su.uAspect.value = aspect; tu.uAspect.value = aspect; su.uCenter.value.set(nx * aspect, ny); },
    clear() { su.uStreak.value = 0; su.uFlash.value = 0; su.uGlow.value = 0; su.uLen.value = 0; },
    /* Schiff in den Tunnel holen bzw. zurück in die Welt */
    enterTunnel(model) { if (inTunnel) return; shipModel = model; tunnel.add(model); inTunnel = true; },
    leaveTunnel(model) { if (!inTunnel) return; mainScene.add(model); inTunnel = false; shipModel = null; },
    inTunnel: () => inTunnel,
    renderTunnel(renderer, camera) {
      tunnel.environment = mainScene.environment;
      tunnel.environmentIntensity = 0.5;
      // Licht kommt vom hellen Ende des Tunnels: von vorn und etwas von oben
      if (shipModel) {
        camera.getWorldDirection(camFwd);
        camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
        key.target.position.copy(shipModel.position);
        key.position.copy(shipModel.position).addScaledVector(camFwd, 40).addScaledVector(camUp, 22);
      }
      const ex = renderer.toneMappingExposure;
      renderer.toneMappingExposure = 0.55;
      renderer.render(tunnel, camera);
      renderer.toneMappingExposure = ex;
    },
    /* Lichtlinien und Blitz über das fertige Bild legen (nur, wenn etwas zu sehen ist) */
    renderOverlay(renderer) {
      if (su.uStreak.value < 0.002 && su.uFlash.value < 0.002 && su.uGlow.value < 0.002) return;
      const ac = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(overlay, cam);
      renderer.autoClear = ac;
    },
  };
}
