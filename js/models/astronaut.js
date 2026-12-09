/* Spielfigur (Prompt 13): Astronautin / Astronaut im Raumanzug, eigenes Design, realistische Proportionen (1,8 m).
   Aufbau als Gelenk-Baum aus Gruppen (Becken → Rumpf → Brust → Hals → Kopf, Schultern → Ellbogen → Hand → Finger,
   Hüften → Knie → Knöchel). Jedes Gelenk trägt seine eigenen Teile, gebacken pro Material (wenige Zeichenaufrufe).
   Der Helm hat ein Fenster mit Glasvisier, dahinter ein Gesicht (Augen mit Lidern zum Blinzeln, Brauen, Nase,
   Mund, Haare). Aussehen kommt aus einem „look“ (Anzug, Akzentfarbe, Hautton, Frisur, Haarfarbe, Visier), den der
   Charakter-Editor beim Anlegen einer Welt wählt. Vorn ist +Z, Füsse bei y = 0, links ist +X.
   Gelenk-Regeln (für anim.js): Arme und Beine hängen entlang -Y. Schulter/Hüfte x < 0 = nach vorn,
   Ellbogen x < 0 = beugen, Knie x > 0 = beugen, Schulter z > 0 = linken Arm seitlich heben (rechts z < 0). */
import * as THREE from 'three';
import { roundedBox, capsule, lathe, softCylinder, tube, bake } from '../render/shapes.js';
import { MAT, surface } from '../render/materials.js';

/* ---------- Auswahl für den Editor ---------- */
export const SUITS = [
  { name: 'Pionier', shell: 0xe2e4e1, fabric: 0xc3c6c2, trim: 0x3a434d },
  { name: 'Ranger', shell: 0xc9bb9a, fabric: 0x5d6a4c, trim: 0x3a3a32 },
  { name: 'Nova', shell: 0x535c66, fabric: 0x2c3542, trim: 0x1e242b },
  { name: 'Glut', shell: 0x8a3a2b, fabric: 0x3b3735, trim: 0x25211f },
];
export const ACCENTS = [0xff7a2f, 0x3fb2dc, 0x86b83a, 0xeec03a, 0x9a72dc, 0xd9443a];
export const SKINS = [0xf1d0bb, 0xe2b393, 0xc7926e, 0xa36d49, 0x7a4c31, 0x553322];
export const HAIRS = ['Kurz', 'Lang', 'Dutt', 'Glatze'];
export const HAIR_COLORS = [0x231812, 0x56361f, 0x94663a, 0xd6b278, 0x8a3320, 0xb7b4ae];
export const VISORS = [
  { name: 'Klar', tint: 0xd6ecff, opacity: 0.12 },
  { name: 'Gold', tint: 0xffc56e, opacity: 0.3 },
  { name: 'Blau', tint: 0x74b8ff, opacity: 0.26 },
];
export const DEFAULT_LOOK = { suit: 0, accent: 0, skin: 1, hair: 0, hairColor: 1, visor: 0 };

/* Gültigen look aus gespeicherten Daten machen (fehlende oder falsche Werte → Standard) */
export function normLook(l) {
  const lim = { suit: SUITS.length, accent: ACCENTS.length, skin: SKINS.length, hair: HAIRS.length, hairColor: HAIR_COLORS.length, visor: VISORS.length };
  const out = {};
  for (const k in lim) { const v = l?.[k]; out[k] = Number.isInteger(v) && v >= 0 && v < lim[k] ? v : DEFAULT_LOOK[k]; }
  return out;
}

/* ---------- Masse (m) ---------- */
export const HIP_Y = 1.0;            // Becken über dem Boden
const SPINE_Y = 0.08, CHEST_Y = 0.22, NECK_Y = 0.24, HEAD_Y = 0.07;
const SHOULDER = [0.205, 0.19], UPPER = 0.29, FORE = 0.265;
const HIP = [0.095, -0.06], THIGH = 0.44, SHIN = 0.42;
const HC = [0, 0.062, 0.015], HR = 0.165;          // Helm: Mitte (im Kopf-Gelenk) und Radius
const WIN = 0.95, T0 = 0.3 * Math.PI, T1 = 0.7 * Math.PI;   // Helmfenster: halbe Breite (rad), oben/unten (Polwinkel)
export const NOZZLES = [[-0.1, -0.265, -0.2], [0.1, -0.265, -0.2]];   // Düsen-Austritte im Brust-Gelenk
export const EYE = [0, 0.095, 0.11];                // Augenpunkt im Kopf-Gelenk (Ich-Sicht)

/* ---------- Eigene Materialien (zwischengespeichert) ---------- */
const cache = new Map();
const get = (k, f) => cache.get(k) || (cache.set(k, f()), cache.get(k));
const skinMat = (c) => get('skin' + c, () => surface(new THREE.MeshPhysicalMaterial({
  color: c, roughness: 0.58, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(c).lerp(new THREE.Color(0xff9a8a), 0.5),
}), { wear: 0, variation: 0.05, roughVar: 0.08, grime: 0, scale: 40 }));
const lipMat = (c) => get('lip' + c, () => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(c).lerp(new THREE.Color(0x9a3c3c), 0.45), roughness: 0.45 }));
const hairMat = (c) => get('hair' + c, () => surface(new THREE.MeshPhysicalMaterial({
  color: c, roughness: 0.62, sheen: 0.8, sheenRoughness: 0.35, sheenColor: new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.35),
}), { wear: 0, variation: 0.22, roughVar: 0.2, grime: 0, scale: 90 }));
const eyeMat = () => get('eye', () => new THREE.MeshPhysicalMaterial({ color: 0xeeebe4, roughness: 0.15, clearcoat: 1 }));
const irisMat = () => get('iris', () => new THREE.MeshPhysicalMaterial({ color: 0x3a2a1e, roughness: 0.1, clearcoat: 1 }));
/* Helmschale: beidseitig (man sieht durchs Fenster auch die Innenseite) */
const helmetMat = (c) => get('helmet' + c, () => surface(new THREE.MeshPhysicalMaterial({
  color: c, roughness: 0.32, metalness: 0.1, clearcoat: 0.6, clearcoatRoughness: 0.2, side: THREE.DoubleSide,
}), { wear: 0.3, edgeColor: 0xb9bcc0, edgeMetal: 0.8, variation: 0.04 }));
/* Anzugstoff: weich glänzend, feine Flecken statt Gewebe-Textur (die wirkt auf der Figur wie ein Schachbrett) */
const suitFabric = (c) => get('suitfab' + c, () => surface(new THREE.MeshPhysicalMaterial({
  color: c, roughness: 0.82, sheen: 0.7, sheenRoughness: 0.45, sheenColor: new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.35),
}), { wear: 0.12, edgeColor: new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.2).getHex(), edgeMetal: 0, variation: 0.07, roughVar: 0.14, scale: 14, grime: 0.12 }));
const visorMat = (v) => get('visor' + v.name, () => new THREE.MeshPhysicalMaterial({
  color: v.tint, metalness: 0.2, roughness: 0.03, transparent: true, opacity: v.opacity, clearcoat: 1, clearcoatRoughness: 0.02,
  envMapIntensity: 2, depthWrite: false,
}));

/* Punkt auf der Helmkugel (Polwinkel t von oben, Winkel f um Y; vorn = f = π/2) */
const onHelmet = (t, f, r = HR) => new THREE.Vector3(HC[0] - r * Math.cos(f) * Math.sin(t), HC[1] + r * Math.cos(t), HC[2] + r * Math.sin(f) * Math.sin(t));

export function buildAstronaut(look) {
  const L = normLook(look);
  const S = SUITS[L.suit];
  const shell = MAT.paint(S.shell, { wear: 0.4 }), fabric = suitFabric(S.fabric), trim = MAT.dark(S.trim);
  const metal = MAT.metal(), rubber = MAT.rubber(), accent = MAT.paint(ACCENTS[L.accent], { rough: 0.35, wear: 0.3 });
  const skin = skinMat(SKINS[L.skin]), hair = hairMat(HAIR_COLORS[L.hairColor]);
  const glove = MAT.dark(new THREE.Color(S.trim).lerp(new THREE.Color(0x202020), 0.3).getHex());

  const root = new THREE.Group();
  const J = {};
  const bone = (name, parent, x, y, z) => { const b = new THREE.Group(); b.position.set(x, y, z); parent.add(b); J[name] = b; return b; };
  /* Teile eines Gelenks: in einer Hilfsgruppe sammeln, pro Material backen, ins Gelenk hängen */
  function parts(b, fill) {
    const tmp = new THREE.Group();
    const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, shadow = true) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = shadow; tmp.add(m); return m;
    };
    fill(add);
    const baked = bake(tmp);
    for (const m of [...baked.children]) b.add(m);
    return b;
  }
  const sphere = (r, ws = 24, hs = 16, ...a) => new THREE.SphereGeometry(r, ws, hs, ...a);
  const torus = (r, t, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 8, 32, arc);

  /* --- Becken --- */
  const hips = bone('hips', root, 0, HIP_Y, 0);
  parts(hips, (add) => {
    add(lathe([[0, -0.13], [0.11, -0.12], [0.158, -0.05], [0.168, 0.04], [0.155, 0.12], [0, 0.13]], 28).scale(1, 1, 0.72), fabric);
    add(torus(0.163, 0.022).rotateX(Math.PI / 2).scale(1, 0.72, 1), trim, 0, 0.075, 0);           // Gürtel
    add(roundedBox(0.075, 0.05, 0.022, 0.01), accent, 0, 0.075, 0.12);                              // Schnalle
    for (const s of [-1, 1]) add(roundedBox(0.05, 0.075, 0.045, 0.014), trim, s * 0.14, 0.035, 0.055, 0, s * 0.55, 0);   // Taschen
  });
  /* --- Bauch und Brust --- */
  const spine = bone('spine', hips, 0, SPINE_Y, 0);
  parts(spine, (add) => {
    add(lathe([[0, -0.02], [0.148, -0.02], [0.142, 0.08], [0.155, 0.2], [0, 0.24]], 28).scale(1, 1, 0.7), fabric);
  });
  const chest = bone('chest', spine, 0, CHEST_Y, 0);
  parts(chest, (add) => {
    add(lathe([[0, -0.06], [0.158, -0.06], [0.178, 0.05], [0.19, 0.14], [0.18, 0.2], [0.13, 0.26], [0, 0.27]], 32).scale(1, 1, 0.7), fabric);
    // Brustpanzer: gewölbte Schale, die der Brust folgt, mit Akzentstreifen und Anzeige
    const plate = (r, t0, t1, w) => sphere(r, 36, 10, Math.PI / 2 - w, 2 * w, t0, t1 - t0).scale(1, 1.25, 0.74);
    add(plate(0.2, 0.3 * Math.PI, 0.56 * Math.PI, 1.0), helmetMat(S.shell), 0, 0.05, 0.0);
    add(plate(0.202, 0.535 * Math.PI, 0.555 * Math.PI, 1.02), accent, 0, 0.05, 0.0);
    add(roundedBox(0.07, 0.045, 0.02, 0.008), trim, 0.065, 0.13, 0.14, -0.25);
    add(sphere(0.0065, 8, 6), MAT.glow(0x7fd4ff, 2), 0.05, 0.132, 0.151, 0, 0, 0, false);
    add(sphere(0.0065, 8, 6), MAT.glow(0x6aff9a, 2), 0.075, 0.132, 0.151, 0, 0, 0, false);
    // Schulterjoch und Kragen
    add(lathe([[0.185, 0.17], [0.186, 0.21], [0.16, 0.25], [0.13, 0.275]], 32).scale(1, 1, 0.78), shell);
    add(torus(0.128, 0.022).rotateX(Math.PI / 2), shell, 0, 0.265, 0.005);
    add(torus(0.13, 0.008).rotateX(Math.PI / 2), accent, 0, 0.283, 0.005);
    // Rucksack mit Rahmen, Seitentanks, Akzentstreifen, Lämpchen und zwei Düsen unten
    add(roundedBox(0.34, 0.42, 0.17, 0.05), shell, 0, 0.06, -0.2);
    for (const y of [-0.1, 0.2]) add(roundedBox(0.355, 0.035, 0.18, 0.012), trim, 0, y, -0.2);
    for (const s of [-1, 1]) add(capsule(0.045, 0.36), metal, s * 0.19, 0.06, -0.2);
    add(roundedBox(0.05, 0.26, 0.012, 0.005), accent, 0, 0.06, -0.287);
    add(sphere(0.009, 8, 6), MAT.glow(0xffb060, 2.5), 0.11, 0.22, -0.288, 0, 0, 0, false);
    for (const [x, y, z] of NOZZLES) {
      add(lathe([[0.062, -0.002], [0.058, 0.01], [0.042, 0.05], [0.034, 0.085], [0.04, 0.1]], 20), metal, x, y, z);
      add(torus(0.062, 0.01).rotateX(Math.PI / 2), trim, x, y + 0.002, z);
    }
  });
  /* --- Hals mit Faltenbalg, Kopf mit Helm --- */
  const neck = bone('neck', chest, 0, NECK_Y, 0);
  parts(neck, (add) => add(lathe([[0.122, -0.02], [0.13, 0.01], [0.118, 0.035], [0.128, 0.06], [0.122, 0.085]], 28), trim));
  const head = bone('head', neck, 0, HEAD_Y, 0);
  const headVis = new THREE.Group(); head.add(headVis);       // alles Sichtbare am Kopf (in der Ich-Sicht aus)
  parts(headVis, (add) => {
    // Gesicht
    add(sphere(0.1, 32, 24).scale(0.86, 1.13, 0.98), skin, 0, 0.085, 0.01);
    for (const s of [-1, 1]) add(sphere(0.022, 12, 10).scale(0.45, 1, 0.72), skin, s * 0.085, 0.082, 0.004);
    add(sphere(0.013, 14, 10).scale(0.7, 1.6, 0.8), skin, 0, 0.075, 0.1, -0.3);                   // Nasenrücken
    add(sphere(0.0105, 14, 10).scale(1.15, 0.9, 1), skin, 0, 0.06, 0.106);                        // Nasenspitze
    for (const s of [-1, 1]) {
      add(sphere(0.0145, 16, 12), eyeMat(), s * 0.033, 0.095, 0.087);
      add(sphere(0.0082, 12, 8), irisMat(), s * 0.033, 0.095, 0.0985);
      add(capsule(0.0055, 0.034), hair, s * 0.035, 0.119, 0.097, 0, 0, Math.PI / 2 + s * 0.12);   // Brauen
      add(sphere(0.022, 12, 8).scale(1, 0.7, 0.5), skin, s * 0.044, 0.062, 0.08);                  // Wangen
    }
    add(torus(0.019, 0.0045, Math.PI * 0.62).rotateZ(-Math.PI / 2 - Math.PI * 0.31).scale(1, 0.55, 1), lipMat(SKINS[L.skin]), 0, 0.044, 0.098);
    add(sphere(0.03, 14, 10).scale(1, 0.75, 0.8), skin, 0, 0.012, 0.074);                          // Kinn
    // Haare
    if (L.hair !== 3) {
      // Haarkappe, hinten tiefer als vorn (Haaransatz über der Stirn)
      add(sphere(0.104, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.45).scale(0.9, 1.12, 1.02), hair, 0, 0.09, -0.004, -0.55);
      if (L.hair === 1) {
        add(capsule(0.075, 0.2).scale(1.1, 1, 0.62), hair, 0, 0.04, -0.06);
        for (const s of [-1, 1]) add(capsule(0.03, 0.14).scale(1, 1, 0.8), hair, s * 0.075, 0.05, -0.02, 0.1, 0, -s * 0.12);
      }
      if (L.hair === 2) add(sphere(0.043, 16, 12), hair, 0, 0.15, -0.095);
    }
    // Helmschale: Kappe oben, Band rundherum mit Fenster vorn
    const hm = helmetMat(S.shell);
    add(sphere(HR, 44, 12, 0, Math.PI * 2, 0, T0), hm, ...HC);
    add(sphere(HR, 44, 14, Math.PI / 2 + WIN, Math.PI * 2 - 2 * WIN, T0, T1 - T0), hm, ...HC);
    // Fensterrahmen (Röhre entlang der Kante) und Glasvisier
    const edge = [];
    for (let i = 0; i <= 6; i++) edge.push(onHelmet(T1 - (T1 - T0) * i / 6, Math.PI / 2 + WIN, HR + 0.004));
    for (let i = 1; i < 12; i++) edge.push(onHelmet(T0 - 0.015 * Math.sin(i / 12 * Math.PI), Math.PI / 2 + WIN - 2 * WIN * i / 12, HR + 0.004));
    for (let i = 0; i <= 6; i++) edge.push(onHelmet(T0 + (T1 - T0) * i / 6, Math.PI / 2 - WIN, HR + 0.004));
    add(tube(edge, 0.0085, 10), trim);
    // Naht zwischen Kappe und Band hinten mit einer feinen Leiste verdecken
    add(torus(HR * Math.sin(T0) + 0.001, 0.0045, Math.PI * 2 - 2 * WIN).rotateX(Math.PI / 2).rotateY(-(Math.PI / 2 + WIN)), trim, HC[0], HC[1] + HR * Math.cos(T0), HC[2]);
    add(sphere(HR + 0.003, 36, 14, Math.PI / 2 - WIN - 0.04, 2 * WIN + 0.08, T0 - 0.03, T1 - T0 + 0.03), visorMat(VISORS[L.visor]), ...HC, 0, 0, 0, false);
    // Ring unten am Helm, Ohrstücke mit Lampe, Akzentstreifen über den Scheitel
    const yb = HC[1] + HR * Math.cos(T1), rb = HR * Math.sin(T1);
    add(torus(rb, 0.017).rotateX(Math.PI / 2), trim, 0, yb, HC[2]);
    for (const s of [-1, 1]) {
      add(softCylinder(0.042, 0.035, 0.01, 24).rotateZ(Math.PI / 2), trim, s * (HR - 0.004), HC[1], HC[2] - 0.035);
      add(torus(0.042, 0.006).rotateZ(Math.PI / 2), accent, s * (HR + 0.012), HC[1], HC[2] - 0.035);
      add(sphere(0.012, 10, 8), MAT.glow(0xfff2d0, 3), s * (HR + 0.016), HC[1] + 0.035, HC[2] + 0.02, 0, 0, 0, false);
    }
    const ridge = [];
    for (let i = 0; i <= 10; i++) ridge.push(onHelmet(T0 - 0.02 - (T0 - 0.02) * i / 10, Math.PI / 2, HR + 0.003));
    for (let i = 1; i <= 10; i++) ridge.push(onHelmet(0.6 * Math.PI * i / 10, -Math.PI / 2, HR + 0.003));
    add(tube(ridge, 0.007, 8), accent);
  });
  // Augenlider (einzeln, zum Blinzeln): Kugel um das Auge, flach = offen, rund = zu
  const lids = [-1, 1].map((s) => {
    const m = new THREE.Mesh(sphere(0.0158, 16, 10), skin);
    m.position.set(s * 0.033, 0.095, 0.087);
    headVis.add(m);
    return m;
  });

  /* --- Arme --- */
  const fingers = {}, hands = {};
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const sh = bone('sh' + side, chest, s * SHOULDER[0], SHOULDER[1], 0);
    parts(sh, (add) => {
      add(sphere(0.085, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1.15, 0.9, 1.08), helmetMat(S.shell), -s * 0.005, 0.012, 0, 0, 0, -s * 0.3);
      add(torus(0.085, 0.009).rotateX(Math.PI / 2).scale(1.15, 1, 1.08).rotateZ(-s * 0.3), accent, -s * 0.005, 0.004, 0);
      add(sphere(0.066, 18, 12), fabric, 0, -0.02, 0);
      add(lathe([[0, -UPPER - 0.01], [0.05, -UPPER], [0.055, -0.24], [0.063, -0.09], [0.06, 0], [0, 0.03]], 24), fabric);
      add(torus(0.059, 0.008).rotateX(Math.PI / 2), accent, 0, -0.13, 0);
    });
    const el = bone('el' + side, sh, 0, -UPPER, 0);
    parts(el, (add) => {
      add(torus(0.05, 0.012).rotateX(Math.PI / 2), metal, 0, 0.005, 0);
      add(lathe([[0, -FORE - 0.01], [0.044, -FORE], [0.047, -0.2], [0.054, -0.06], [0.052, 0], [0, 0.035]], 24), fabric);
      add(lathe([[0.049, -FORE + 0.01], [0.057, -0.215], [0.058, -0.15], [0.052, -0.12]], 24), shell);   // Handschuh-Stulpe
      if (s > 0) {
        // Armcomputer am linken Unterarm
        add(roundedBox(0.035, 0.085, 0.062, 0.012), trim, 0.04, -0.15, 0.01);
        add(roundedBox(0.006, 0.065, 0.046, 0.003), MAT.glow(0x7fd4ff, 1.2), 0.059, -0.15, 0.01, 0, 0, 0, false);
      }
    });
    const ha = bone('ha' + side, el, 0, -FORE, 0);
    hands[side] = ha;
    parts(ha, (add) => {
      add(torus(0.045, 0.01).rotateX(Math.PI / 2), metal, 0, -0.003, 0);
      add(roundedBox(0.034, 0.085, 0.078, 0.015), glove, 0, -0.05, 0.004);
      add(capsule(0.0145, 0.06), glove, -s * 0.01, -0.045, 0.045, -0.75, 0, -s * 0.25);   // Daumen
    });
    const fi = bone('fi' + side, ha, 0, -0.09, 0);
    fingers[side] = fi;
    parts(fi, (add) => {
      for (let i = 0; i < 4; i++) add(capsule(0.0118, 0.072 - Math.abs(i - 1.3) * 0.008), glove, 0, -0.032, 0.03 - i * 0.02);
    });
  }
  // Telefon (D-Phone) in der rechten Hand, nur beim Telefonieren sichtbar
  const phone = new THREE.Group();
  parts(phone, (add) => {
    add(roundedBox(0.012, 0.1, 0.055, 0.005), trim);
    add(roundedBox(0.002, 0.085, 0.045, 0.001), MAT.glow(0x8fe0ff, 1.6), -0.007, 0, 0, 0, 0, 0, false);
  });
  phone.position.set(0.02, -0.07, 0.03);
  phone.visible = false;
  hands.R.add(phone);

  /* --- Beine --- */
  for (const [side, s] of [['L', 1], ['R', -1]]) {
    const hp = bone('hip' + side, hips, s * HIP[0], HIP[1], 0);
    parts(hp, (add) => {
      add(lathe([[0, -THIGH - 0.01], [0.066, -THIGH], [0.07, -0.35], [0.088, -0.12], [0.09, -0.02], [0, 0.05]], 24), fabric);
      add(roundedBox(0.035, 0.11, 0.085, 0.015), trim, s * 0.088, -0.2, 0.005);                     // Beintasche
      add(torus(0.081, 0.008).rotateX(Math.PI / 2), accent, 0, -0.3, 0);
    });
    const kn = bone('kn' + side, hp, 0, -THIGH, 0);
    parts(kn, (add) => {
      add(sphere(0.062, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.6).rotateX(Math.PI / 2).scale(1, 1.2, 0.75), shell, 0, 0, 0.032);
      add(lathe([[0, -SHIN - 0.01], [0.058, -SHIN], [0.058, -0.3], [0.066, -0.12], [0.068, -0.02], [0, 0.03]], 24), fabric);
      add(roundedBox(0.092, 0.2, 0.04, 0.018), shell, 0, -0.22, 0.045);
    });
    const an = bone('an' + side, kn, 0, -SHIN, 0);
    parts(an, (add) => {
      add(softCylinder(0.071, 0.17, 0.02, 24), shell, 0, 0.04, 0);
      add(torus(0.072, 0.008).rotateX(Math.PI / 2), accent, 0, 0.1, 0);
      add(roundedBox(0.108, 0.075, 0.25, 0.032), shell, 0, -0.035, 0.05);
      add(roundedBox(0.1, 0.045, 0.06, 0.018), trim, 0, -0.032, 0.163);                               // Kappe
      add(roundedBox(0.114, 0.026, 0.262, 0.011), rubber, 0, -0.068, 0.05);                          // Sohle
    });
  }
  root.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
  return { g: root, J, headVis, lids, fingers, hands, phone, look: L };
}

/* Geometrien einer alten Figur freigeben (Materialien sind geteilt und bleiben) */
export function disposeAstronaut(fig) { fig.g.traverse((o) => o.geometry?.dispose()); }
