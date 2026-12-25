/* Material-Baukasten: lackiertes und gebürstetes Metall, Gummi, Glas, Stoff, Keramik, Holz, Stein, Beton,
   Moos, Pflanze, Leuchtflächen. Alle Materialien bekommen den Oberflächen-Baustein surface():
   - feine Farb- und Rauheits-Unterschiede aus 3D-Rauschen im Objektraum (kein Kachelmuster, keine Naht),
   - abgenutzte, hellere Kanten (über die Krümmung der Oberfläche, unabhängig vom Abstand),
   - leichter Schmutz zum Boden hin.
   Materialien werden zwischengespeichert: gleiche Anfrage → dasselbe Material (spart Shader und Speicher). */
import * as THREE from 'three';
import { mossify } from './moss.js';
import { makeGroundTextures } from './textures.js';
import { rng } from '../core/rng.js';

/* ---------- Oberflächen-Baustein ---------- */
const SURFACE_PARS = `
  varying vec3 vSdP;
  uniform float uSdScale, uSdVar, uSdRough, uSdWear, uSdEdgeMetal, uSdGrime;
  uniform vec3 uSdEdge;
  float sdHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float sdNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(sdHash(i), sdHash(i + vec3(1,0,0)), f.x), mix(sdHash(i + vec3(0,1,0)), sdHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(sdHash(i + vec3(0,0,1)), sdHash(i + vec3(1,0,1)), f.x), mix(sdHash(i + vec3(0,1,1)), sdHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }`;

export function surface(mat, o = {}) {
  const u = {
    uSdScale: { value: o.scale ?? 2.5 },           // Grösse der Flecken (1/m)
    uSdVar: { value: o.variation ?? 0.1 },         // Farbschwankung
    uSdRough: { value: o.roughVar ?? 0.12 },       // Rauheits-Schwankung
    uSdWear: { value: o.wear ?? 0.5 },             // Kanten-Abnutzung 0..1
    uSdEdge: { value: new THREE.Color(o.edgeColor ?? 0xc9ccd0) },
    uSdEdgeMetal: { value: o.edgeMetal ?? 0.8 },   // freigelegtes Metall an Kanten
    uSdGrime: { value: o.grime ?? 0.18 },          // Schmutz unten
  };
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.(sh, r);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSdP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSdP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + SURFACE_PARS)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float n1 = sdNoise(vSdP * uSdScale), n2 = sdNoise(vSdP * uSdScale * 4.3);
          float n = n1 * 0.65 + n2 * 0.35;
          // Krümmung: Änderung der Normale pro Meter → runde Kanten haben viel davon
          float curv = length(fwidth(nonPerturbedNormal)) / max(length(fwidth(vViewPosition)), 1e-4);
          float edge = clamp(smoothstep(4.0, 16.0, curv) * uSdWear * (0.4 + 1.2 * sdNoise(vSdP * 9.0)), 0.0, 1.0);
          diffuseColor.rgb *= 1.0 - uSdVar + 2.0 * uSdVar * n;
          diffuseColor.rgb = mix(diffuseColor.rgb, uSdEdge, edge * 0.8);
          float grime = uSdGrime * smoothstep(0.5, -0.1, vSdP.y + (n1 - 0.5) * 0.5);
          diffuseColor.rgb *= 1.0 - grime;
          roughnessFactor = clamp(roughnessFactor + (n2 - 0.5) * uSdRough * 2.0 - edge * 0.15 + grime * 0.3, 0.04, 1.0);
          metalnessFactor = mix(metalnessFactor, uSdEdgeMetal, edge);
        }`);
  };
  mat.userData.surface = u;
  return mat;
}

/* ---------- Prozedurale Texturen (einmal erzeugt) ---------- */
function canvasTex(size, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}
const tex = {};
const lazy = (k, f) => tex[k] || (tex[k] = f());

/* Gebürstetes Metall: feine Längsstriche (Rauheit) */
const brushedRough = () => lazy('brushed', () => canvasTex(256, (g, S) => {
  const r = rng(5); g.fillStyle = 'rgb(120,120,120)'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 1400; i++) { const y = r() * S, v = 90 + r() * 80 | 0; g.strokeStyle = `rgba(${v},${v},${v},.35)`; g.lineWidth = r() * 1.2 + 0.3; g.beginPath(); g.moveTo(0, y); g.lineTo(S, y + r() * 2 - 1); g.stroke(); }
}, false));
/* Holz: Maserung mit Jahresringen, Brettfugen */
const woodMap = () => lazy('wood', () => canvasTex(512, (g, S) => {
  const r = rng(9);
  for (let y = 0; y < S; y++) { const v = 0.5 + Math.sin(y * 0.11 + Math.sin(y * 0.013) * 6) * 0.25 + r() * 0.1; g.fillStyle = `rgb(${150 + v * 60 | 0},${105 + v * 45 | 0},${68 + v * 30 | 0})`; g.fillRect(0, y, S, 1); }
  g.globalAlpha = 0.25;
  for (let i = 0; i < 260; i++) { const x = r() * S, y = r() * S; g.fillStyle = 'rgb(90,60,38)'; g.fillRect(x, y, 30 + r() * 120, 1); }
  g.globalAlpha = 1; g.fillStyle = 'rgba(40,26,16,.8)';
  for (let k = 0; k < 4; k++) g.fillRect(0, k * S / 4, S, 2);
}));
/* Stoff: feines Gewebe (Normal-Textur) */
const fabricNormal = () => lazy('fabric', () => canvasTex(128, (g, S) => {
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const a = Math.sin(x * Math.PI / 2) * (((y >> 1) & 1) ? 1 : -1), b = Math.sin(y * Math.PI / 2) * (((x >> 1) & 1) ? -1 : 1);
    const k = (y * S + x) * 4; img.data[k] = 128 + a * 40; img.data[k + 1] = 128 + b * 40; img.data[k + 2] = 230; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}, false));
/* Beton: Körnung und Poren */
const concreteMap = () => lazy('concrete', () => canvasTex(256, (g, S) => {
  const r = rng(13); g.fillStyle = 'rgb(168,166,160)'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) { const v = 120 + r() * 90 | 0; g.fillStyle = `rgba(${v},${v},${v - 4},.35)`; g.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 2); }
  for (let i = 0; i < 220; i++) { g.fillStyle = 'rgba(70,70,70,.45)'; g.beginPath(); g.arc(r() * S, r() * S, r() * 1.6 + 0.4, 0, 7); g.fill(); }
}));

/* ---------- Materialien ---------- */
const cache = new Map();
const get = (key, make) => cache.get(key) || (cache.set(key, make()), cache.get(key));
const hex = (c) => new THREE.Color(c).getHexString();

export const MAT = {
  /* Lackiertes Metall (Rumpf, Wände, Kisten) – Kanten zeigen blankes Metall */
  paint: (color, o = {}) => get(`paint${hex(color)}${o.rough ?? ''}${o.wear ?? ''}`, () =>
    surface(new THREE.MeshPhysicalMaterial({ color, roughness: o.rough ?? 0.4, metalness: 0.15, clearcoat: o.clearcoat ?? 0.35, clearcoatRoughness: 0.35 }),
      { wear: o.wear ?? 0.55, edgeColor: 0xb9bcc0, edgeMetal: 0.9, variation: 0.05 })),
  /* Gebürstetes Metall (Düsen, Beschläge, Griffe) */
  metal: (color = 0xb4b8be) => get(`metal${hex(color)}`, () =>
    surface(new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: 0.42, roughnessMap: brushedRough() }),
      { wear: 0.35, edgeColor: 0xe4e6ea, edgeMetal: 1, variation: 0.06, grime: 0.1 })),
  /* Dunkles, mattes Metall/Kunststoff (Fahrwerk, Rahmen, Technik) */
  dark: (color = 0x2c333b) => get(`dark${hex(color)}`, () =>
    surface(new THREE.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.55 }), { wear: 0.6, edgeColor: 0x8a929a, edgeMetal: 0.9, variation: 0.08 })),
  rubber: () => get('rubber', () => surface(new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.9, metalness: 0 }), { wear: 0.15, edgeColor: 0x3a3d42, edgeMetal: 0 })),
  /* Glas: leicht getönt, spiegelt den Himmel */
  glass: (tint = 0x9fd8ff, opacity = 0.38) => get(`glass${hex(tint)}${opacity}`, () => new THREE.MeshPhysicalMaterial({
    color: tint, metalness: 0, roughness: 0.04, transparent: true, opacity, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6, depthWrite: false,
  })),
  fabric: (color) => get(`fabric${hex(color)}`, () =>
    surface(new THREE.MeshPhysicalMaterial({ color, roughness: 0.95, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.4), normalMap: fabricNormal(), normalScale: new THREE.Vector2(0.4, 0.4) }),
      { wear: 0.2, edgeColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.25).getHex(), edgeMetal: 0, variation: 0.06 })),
  ceramic: (color) => get(`ceramic${hex(color)}`, () =>
    surface(new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.12 }), { wear: 0.25, edgeColor: 0xffffff, edgeMetal: 0, variation: 0.03 })),
  wood: (color = 0xffffff) => get(`wood${hex(color)}`, () =>
    surface(new THREE.MeshStandardMaterial({ color, map: woodMap(), roughness: 0.75 }), { wear: 0.4, edgeColor: 0xc8a273, edgeMetal: 0, variation: 0.08 })),
  stone: (color = 0xe6dfd2, moss = 0) => get(`stone${hex(color)}${moss}`, () => {
    const t = makeGroundTextures().rock;
    const m = surface(new THREE.MeshStandardMaterial({ color, map: t.map, normalMap: t.normal, roughness: 0.9 }), { wear: 0.3, edgeColor: 0xf0ebe0, edgeMetal: 0, variation: 0.1 });
    if (moss) mossify(m, moss);
    return m;
  }),
  concrete: () => get('concrete', () =>
    surface(new THREE.MeshStandardMaterial({ map: concreteMap(), roughness: 0.92 }), { wear: 0.35, edgeColor: 0xd8d6d0, edgeMetal: 0, variation: 0.12, grime: 0.3 })),
  moss: () => get('moss', () => new THREE.MeshPhysicalMaterial({ color: 0x3f5a1e, roughness: 1, sheen: 1, sheenColor: new THREE.Color(0x9fbf5a), sheenRoughness: 0.8 })),
  plant: (color = 0x4b7a2a) => get(`plant${hex(color)}`, () =>
    surface(new THREE.MeshStandardMaterial({ color, roughness: 0.75, side: THREE.DoubleSide }), { wear: 0, variation: 0.15, grime: 0 })),
  /* Lack mit Ecken-Farben für bewegte Teile aus einem Stück (shapes.js, fuse) */
  vertex: () => get('vertex', () =>
    surface(new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.42, metalness: 0.3, clearcoat: 0.3, clearcoatRoughness: 0.35 }),
      { wear: 0.5, edgeColor: 0xb9bcc0, edgeMetal: 0.9, variation: 0.05, grime: 0 })),
  /* Stoff und Keramik mit Ecken-Farben: viele kleine Dinge in vielen Farben brauchen so nur einen Zeichenaufruf */
  cloth: () => get('cloth', () =>
    surface(new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95, sheen: 0.4, sheenRoughness: 0.6, sheenColor: 0x8a8a90, normalMap: fabricNormal(), normalScale: new THREE.Vector2(0.4, 0.4) }),
      { wear: 0, variation: 0.06 })),
  glaze: () => get('glaze', () =>
    surface(new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.12 }), { wear: 0, variation: 0.03 })),
  /* Leuchtfläche (Lampen, Düsen, Anzeigen) – strahlt selbst */
  glow: (color, strength = 2.5) => get(`glow${hex(color)}${strength}`, () => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: strength, roughness: 0.4 })),
};

/* Material, das nur zu einem Gebäude gehört (z. B. ein Schild mit eigenem Text): kommt nicht aus dem Vorrat MAT und wird mit
   dem Gebäude weggeräumt. MAT-Materialien teilen sich alle, sie bleiben. */
export const own = (material) => { material.userData.own = true; return material; };
/* Ein Gebäude wegräumen: Formen, eigene Materialien und deren Bilder aus dem Speicher der Grafikkarte nehmen */
export function disposeTree(root) {
  root.traverse((o) => {
    o.geometry?.dispose();
    if (o.isInstancedMesh) o.dispose();
    for (const m of [].concat(o.material || [])) if (m.userData.own) { m.map?.dispose(); m.emissiveMap?.dispose(); m.dispose(); }
  });
}
