/* Alltag auf der Raumstation (Prompt 20a): alles, was die Leute für ihren Tag brauchen – Wohntrakt mit acht Betten,
   Aufzug zum Wohnring, zwei Marktstände, Tische, Bänke, Pflanzkübel, Schaltkästen, Frachtkisten und Gehwege.
   LIFE beschreibt die Lage aller Dinge im Rahmen der Station (x, z in m, Deck bei y = 0). Dieselben Zahlen benutzen die
   festen Körper (lifeSolids) und die Plätze der Leute (js/npc/places.js).
   furnish(g, add) baut alles in die Gruppe g und gibt zurück, was sich bewegt oder mit der Uhrzeit ändert. */
import * as THREE from 'three';
import { roundedBox as softBox, softCylinder, tube, lathe, capsule } from '../render/shapes.js';
import { MAT, own } from '../render/materials.js';
import { rng } from '../core/rng.js';
import { buildCrate } from './outpost.js';

const W = Math.PI / 2,
  WHITE = 0xdfe2e0,
  ACCENT = 0xff7a2f,
  TRIM = 0x343c45;

export const LIFE = {
  /* Wohntrakt links neben der Halle: vier Kojen je Seite, Kopfende an der Wand, dazwischen der Gang */
  quarters: { x0: -20.6, x1: -12.4, z0: -20.4, z1: -10.4, h: 3.3, door: { x: -16.5, w: 1.9 } },
  beds: [-19, -16.75, -14.5, -12.25].flatMap((z) => [
    { x: -19.35, z: z - 0.5, yaw: W },
    { x: -13.65, z: z - 0.5, yaw: -W },
  ]),
  lift: { x: 16.6, z: -19, w: 3.4, d: 2.8, h: 2.95, door: 1.7 },
  stalls: [
    { x: 19.3, z: -13.4, kind: 'obst' },
    { x: 19.3, z: -7.8, kind: 'technik' },
  ],
  /* Tische mit Hockern (Winkel) */
  tables: [
    { x: 13.4, z: -13.6, seats: 4, a: 0.785 },
    { x: 13.4, z: -9.6, seats: 4, a: 0.4 },
    { x: 2.5, z: -15.6, seats: 3, a: 0.5, in: true },
    { x: 2.9, z: -11.6, seats: 3, a: 2.1, in: true },
  ],
  /* Bänke auf dem Deck: Blick zum Landefeld */
  benches: [
    { x: -20, z: 8.4, yaw: W },
    { x: -20, z: 14.2, yaw: W },
    { x: 20, z: 9.4, yaw: -W },
    { x: -6.4, z: 20.1, yaw: Math.PI },
    { x: 6.4, z: 20.1, yaw: Math.PI },
  ],
  planters: [
    [-20, 11.3, 0],
    [20, 12.4, 0],
    [0, 20.2, W],
    [-11.4, -8.9, W],
    [11.6, -16.6, 0],
  ],
  /* Schaltkästen: Rückseite an Wand oder Geländer */
  boxes: [
    { x: -6.2, z: -7.62, yaw: 0 },
    { x: 20.75, z: 5.6, yaw: -W },
  ],
  /* Kistenstapel für die Fracht */
  depots: [
    { x: 18.2, z: 17.9 },
    { x: 19, z: -10.6 },
  ],
  /* Gehwege (Mittellinien) */
  lanes: [
    [
      [-16.5, -10],
      [-16.5, -5.9],
    ],
    [
      [-16.5, -5.9],
      [16.4, -5.9],
      [16.4, -17.2],
    ],
    [
      [0, -5.9],
      [0, -8.2],
    ],
    [
      [-15.2, -5.9],
      [-15.2, 12.4],
      [-9.6, 18.4],
      [9.6, 18.4],
      [15.2, 12.4],
      [15.2, -5.9],
    ],
  ],
  laneWidth: 1.9,
};

/* Feste Körper im Rahmen der Station (wie stationSolids) */
export function lifeSolids() {
  const L = LIFE,
    q = L.quarters,
    l = L.lift,
    out = [],
    box = (x, z, hw, hd, top, bottom = 0) => out.push({ x, z, hw, hd, bottom, top });
  const xm = (q.x0 + q.x1) / 2,
    zm = (q.z0 + q.z1) / 2,
    dl = q.door.x - q.door.w / 2,
    dr = q.door.x + q.door.w / 2;
  // Wohntrakt: Wände, Türsturz und Dach, Betten, Trennwände
  box(xm, q.z0, (q.x1 - q.x0) / 2, 0.14, q.h);
  for (const x of [q.x0, q.x1]) box(x, zm, 0.14, (q.z1 - q.z0) / 2, q.h);
  box((q.x0 + dl) / 2, q.z1, (dl - q.x0) / 2, 0.14, q.h);
  box((dr + q.x1) / 2, q.z1, (q.x1 - dr) / 2, 0.14, q.h);
  box(xm, zm, (q.x1 - q.x0) / 2 + 0.2, (q.z1 - q.z0) / 2 + 0.2, q.h + 0.3, q.h - 0.1);
  for (const b of L.beds) {
    box(b.x, b.z, 1.06, 0.5, 0.52);
    box(b.x, b.z + 1.62, 1.06, 0.05, 1.5);
  }
  // Aufzug: drei Wände, zwei Stücke neben der Tür, Dach
  const side = (l.w - l.door) / 2;
  box(l.x, l.z - l.d / 2, l.w / 2, 0.12, l.h);
  for (const s of [-1, 1]) {
    box(l.x + (s * l.w) / 2, l.z, 0.12, l.d / 2, l.h);
    box(l.x + (s * (l.door + side)) / 2, l.z + l.d / 2, side / 2, 0.12, l.h);
  }
  box(l.x, l.z, l.w / 2 + 0.1, l.d / 2 + 0.1, l.h + 0.5, l.h - 0.15);
  for (const s of L.stalls) box(s.x, s.z, 0.5, 1.6, 1.02);
  for (const t of L.tables) box(t.x, t.z, 0.4, 0.4, 0.76);
  for (const b of L.benches)
    box(
      b.x - Math.sin(b.yaw) * 0.1,
      b.z - Math.cos(b.yaw) * 0.1,
      Math.abs(Math.sin(b.yaw)) > 0.5 ? 0.35 : 1.05,
      Math.abs(Math.sin(b.yaw)) > 0.5 ? 1.05 : 0.35,
      0.9,
    );
  for (const [x, z, a] of L.planters) box(x, z, a ? 1.0 : 0.42, a ? 0.42 : 1.0, 1.0);
  for (const b of L.boxes) box(b.x, b.z, Math.abs(Math.sin(b.yaw)) > 0.5 ? 0.22 : 0.5, Math.abs(Math.sin(b.yaw)) > 0.5 ? 0.5 : 0.22, 1.55);
  box(L.depots[0].x, L.depots[0].z, 0.95, 1.15, 1.7);
  box(L.depots[1].x, L.depots[1].z, 0.45, 0.65, 0.85);
  return out;
}
/* Hocker rund um einen Tisch: [x, z, Blickrichtung zur Mitte] */
export const stoolsOf = (t) =>
  Array.from({ length: t.seats }, (_, i) => {
    const a = t.a + (i / t.seats) * Math.PI * 2;
    return [t.x + Math.sin(a) * 0.86, t.z + Math.cos(a) * 0.86, a + Math.PI];
  });

/* ---------- Bauteile ---------- */
/* Abgerundete Box. Schmale Kanten kommen mit weniger Dreiecken aus: Hier stehen Hunderte Teile, von denen man die Rundung kaum sieht. */
const roundedBox = (w, h, d, r = 0.06, seg = r > 0.04 ? 2 : 1) => softBox(w, h, d, r, seg);
/* Farbige Kleinteile teilen sich ein Material; die Farbe steht in den Ecken der Form (siehe adder) */
const cloth = (color) => ({ shared: MAT.cloth(), color }),
  glaze = (color) => ({ shared: MAT.glaze(), color }),
  lacquer = (color) => ({ shared: MAT.vertex(), color });
/* Dünner Stiel oder Haken */
const twig = (r, len) => new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 2, 6);
/* Schild mit Text */
function sign(text, w, h, color = '#ffb066') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const g = c.getContext('2d');
  g.fillStyle = '#12171d';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = color;
  g.font = `bold ${Math.round(c.height * 0.56)}px sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, c.height * 0.53);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    own(new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.3, roughness: 0.3 })),
  );
  return m;
}
/* Band auf dem Boden entlang einer Mittellinie, mit sauberen Ecken */
function ribbon(pts, half, y, off = 0) {
  const pos = [],
    idx = [],
    n = pts.length,
    dir = (a, b) => {
      const x = b[0] - a[0],
        z = b[1] - a[1],
        l = Math.hypot(x, z);
      return [x / l, z / l];
    };
  for (let i = 0; i < n; i++) {
    const a = i ? dir(pts[i - 1], pts[i]) : dir(pts[0], pts[1]),
      b = i < n - 1 ? dir(pts[i], pts[i + 1]) : a,
      m = [a[0] + b[0], a[1] + b[1]],
      l = Math.hypot(...m),
      nx = -m[1] / l,
      nz = m[0] / l,
      k = 1 / Math.max(0.5, nx * -a[1] + nz * a[0]);
    for (const s of [off - half, off + half]) pos.push(pts[i][0] + nx * s * k, y, pts[i][1] + nz * s * k);
    if (i) {
      const q = i * 2;
      idx.push(q - 2, q - 1, q, q - 1, q + 1, q);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      pos.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  g.setAttribute(
    'uv',
    new THREE.Float32BufferAttribute(
      pos.filter((_, i) => i % 3 !== 1).map((v) => v * 0.5),
      2,
    ),
  );
  // Dreiecke nach oben drehen
  const [ax, , az] = pos,
    c = (pos[3] - ax) * (pos[8] - az) - (pos[5] - az) * (pos[6] - ax);
  if (c > 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  g.setIndex(idx);
  return g;
}

function buildLanes(add) {
  const base = MAT.paint(0xa9b0b4, { rough: 0.72, wear: 1.1 }),
    edge = MAT.paint(0xe9dcb8, { rough: 0.6, wear: 1.2 });
  for (const m of [base, edge]) {
    m.polygonOffset = true;
    m.polygonOffsetFactor = m === edge ? -2 : -4;
  }
  const h = LIFE.laneWidth / 2;
  // erst alle Ränder, darüber die etwas schmaleren Flächen: So laufen die Linien an Kreuzungen sauber ineinander
  LIFE.lanes.forEach((l, i) => {
    add(ribbon(l, h, 0.011 + i * 0.0004), edge).castShadow = false;
    add(ribbon(l, h - 0.08, 0.0145 + i * 0.0004), base).castShadow = false;
  });
}

function buildQuarters(add) {
  const q = LIFE.quarters,
    hull = MAT.paint(WHITE, { wear: 0.8 }),
    trim = MAT.dark(TRIM),
    accent = MAT.paint(ACCENT, { rough: 0.4 }),
    glass = MAT.glass(0xbfe4ff, 0.28),
    wood = MAT.wood(0xb98a5c),
    w = q.x1 - q.x0,
    d = q.z1 - q.z0,
    xm = (q.x0 + q.x1) / 2,
    zm = (q.z0 + q.z1) / 2;
  const wall = (ww, dd, x, z, h, y = 0) => add(roundedBox(ww, h, dd, 0.05), hull, x, y + h / 2, z);
  // Rückwand geschlossen, Seiten mit Fensterband über den Kopfenden
  wall(w, 0.24, xm, q.z0, q.h);
  for (const x of [q.x0, q.x1]) {
    wall(0.24, d, x, zm, 1.85);
    wall(0.24, d, x, zm, q.h - 2.55, 2.55);
    add(roundedBox(0.05, 0.75, d - 0.4, 0.02), glass, x, 2.2, zm).castShadow = false;
    for (let i = 0; i <= 4; i++) wall(0.26, 0.16, x, q.z0 + 0.2 + (i * (d - 0.4)) / 4, 0.8, 1.8);
    add(roundedBox(0.05, 0.14, d - 0.5, 0.02), accent, x + Math.sign(x - xm) * 0.13, 0.95, zm);
  }
  // Vorderwand: Tür in der Mitte, grosse Fenster links und rechts
  const dl = q.door.x - q.door.w / 2,
    dr = q.door.x + q.door.w / 2;
  for (const [a, b] of [
    [q.x0, dl],
    [dr, q.x1],
  ]) {
    wall(b - a, 0.24, (a + b) / 2, q.z1, 1.0);
    wall(b - a, 0.24, (a + b) / 2, q.z1, q.h - 2.55, 2.55);
    for (const x of [a + 0.15, b - 0.15]) wall(0.3, 0.25, x, q.z1, 1.7, 0.95);
    add(roundedBox(b - a - 0.4, 1.6, 0.05, 0.02), glass, (a + b) / 2, 1.78, q.z1).castShadow = false;
    add(roundedBox(b - a - 0.5, 0.12, 0.05, 0.02), accent, (a + b) / 2, 0.62, q.z1 + 0.13);
  }
  wall(q.door.w, 0.24, q.door.x, q.z1, q.h - 2.35, 2.35);
  for (const s of [-1, 1]) add(roundedBox(0.16, 2.4, 0.36, 0.05), trim, q.door.x + (s * q.door.w) / 2 + s * 0.02, 1.2, q.z1);
  add(roundedBox(q.door.w + 0.3, 0.16, 0.36, 0.05), trim, q.door.x, 2.4, q.z1);
  add(roundedBox(q.door.w - 0.1, 0.04, 0.05, 0.015), MAT.glow(0xffd9a0, 2.2), q.door.x, 2.29, q.z1 + 0.05).castShadow = false;
  const s = sign('WOHNTRAKT', 2.6, 0.42);
  add(s.geometry, s.material, q.door.x, 2.88, q.z1 + 0.14).castShadow = false;
  // Dach mit Überstand und Oberlicht, Eckpfosten
  add(roundedBox(w + 0.5, 0.32, d + 0.5, 0.14), hull, xm, q.h + 0.12, zm);
  add(roundedBox(1.5, 0.1, d - 2.4, 0.04), MAT.glass(0xcfe8ff, 0.4), xm, q.h + 0.32, zm);
  add(roundedBox(1.8, 0.14, d - 2.1, 0.05), trim, xm, q.h + 0.26, zm);
  for (const x of [q.x0, q.x1]) for (const z of [q.z0, q.z1]) add(roundedBox(0.42, q.h + 0.06, 0.42, 0.09), trim, x, (q.h + 0.06) / 2, z);
  add(roundedBox(0.9, 0.55, 1.5, 0.1), trim, q.x0 + 1.6, q.h + 0.5, q.z0 + 1.6);
  for (let i = 0; i < 3; i++) add(softCylinder(0.17, 0.06, 0.02, 20), MAT.metal(), q.x0 + 1.6, q.h + 0.79, q.z0 + 1.15 + i * 0.45);
  // Boden, Läufer im Gang, Deckenlicht
  add(roundedBox(w - 0.3, 0.04, d - 0.3, 0.02), MAT.wood(0xc4c0b8), xm, 0.02, zm).castShadow = false;
  add(roundedBox(1.5, 0.02, d - 1.6, 0.008), cloth(0x5a3a34), xm, 0.045, zm - 0.1).castShadow = false;
  add(roundedBox(1.2, 0.02, d - 1.9, 0.008), cloth(0x7d5a48), xm, 0.05, zm - 0.1).castShadow = false;
  for (const x of [-0.85, 0.85]) add(roundedBox(0.07, 0.04, d - 1.2, 0.015), MAT.glow(0xffc98a, 1.5), xm + x, q.h - 0.06, zm).castShadow = false;

  // Kojen: Rahmen, Matratze, Kissen, Kopfteil mit Leselicht, Bord mit Kleinkram, Trennwand mit Haken und Spind
  const r = rng(77),
    linen = cloth(0xe6e2d8),
    pillow = cloth(0xf1efe9);
  // steht alles im Schatten des Dachs und wirft darum keinen eigenen
  const put = (...a) => {
    const m = add(...a);
    m.castShadow = false;
    return m;
  };
  for (const [i, b] of LIFE.beds.entries()) {
    const k = Math.sin(b.yaw), // +1: Füsse nach +x
      head = b.x - k * 1.0;
    put(roundedBox(2.12, 0.26, 0.98, 0.05), wood, b.x, 0.2, b.z);
    put(roundedBox(2.0, 0.2, 0.92, 0.08), linen, b.x + k * 0.03, 0.42, b.z);
    put(roundedBox(0.36, 0.13, 0.66, 0.06, 4), pillow, head + k * 0.24, 0.57, b.z).rotation.z = k * 0.16;
    // Kopfteil: gerundete Schale mit warmem Lichtband
    put(roundedBox(0.1, 1.15, 1.12, 0.045), lacquer(0xc9c2b4), head - k * 0.02, 0.62, b.z);
    put(roundedBox(0.36, 0.05, 1.12, 0.02), wood, head + k * 0.13, 1.2, b.z);
    put(roundedBox(0.03, 0.025, 0.9, 0.01), MAT.glow(0xffb870, 1.8), head + k * 0.05, 1.15, b.z).castShadow = false;
    // Bord: Becher, Buch, kleine Pflanze oder Lampe
    const x = head + k * 0.14;
    if (r() < 0.7)
      put(
        lathe(
          [
            [0, 0],
            [0.034, 0],
            [0.038, 0.09],
            [0.033, 0.09],
            [0.03, 0.012],
            [0, 0.012],
          ],
          16,
        ),
        glaze([0xc8502a, 0x3a6a8a, 0xe8e2d4][i % 3]),
        x,
        1.225,
        b.z - 0.36,
      );
    for (let j = 0, n = 2 + Math.floor(r() * 3); j < n; j++)
      put(
        roundedBox(0.13, 0.17 + r() * 0.05, 0.03, 0.005),
        cloth([0x7a2f3c, 0x2f4a6a, 0x4a5f3a, 0xb0803a][(i + j) % 4]),
        x,
        1.32,
        b.z + 0.2 + j * 0.036,
      );
    if (r() < 0.6) {
      put(softCylinder(0.045, 0.07, 0.015, 14), glaze(0xd8cbb4), x, 1.26, b.z + 0.46);
      for (let j = 0; j < 6; j++)
        put(
          twig(0.012, 0.09)
            .rotateZ(0.5)
            .rotateY(j * 1.05),
          MAT.plant(0x5a8a3a),
          x + Math.cos(j * 1.05) * 0.028,
          1.35,
          b.z + 0.46 - Math.sin(j * 1.05) * 0.028,
        );
    }
    // Trennwand zur nächsten Koje, daran Haken mit Jacke oder Tasche; am Fussende ein Spind
    const tz = b.z + 1.62;
    put(roundedBox(2.12, 1.5, 0.07, 0.03), lacquer(0xb9c0c2), b.x, 0.77, tz);
    put(roundedBox(2.16, 0.06, 0.1, 0.02), wood, b.x, 1.53, tz);
    for (let j = 0; j < 3; j++) put(twig(0.012, 0.05).rotateX(W), MAT.metal(), b.x - 0.5 + j * 0.35, 1.32, tz - 0.06);
    const c = [0x35506a, 0x7a4a2a, 0x4a5a44, 0x6a3440][Math.floor(r() * 4)];
    put(roundedBox(0.34, 0.62, 0.12, 0.055, 4), cloth(c), b.x - 0.5 + 0.35 * Math.floor(r() * 3), 1.0, tz - 0.1);
    put(roundedBox(0.5, 0.36, 0.34, 0.03), lacquer([0x8a4a30, 0x4f6b5a, 0x5a6470][i % 3]), b.x - k * 0.74, 0.22, tz - 0.24);
    put(roundedBox(0.52, 0.03, 0.36, 0.01), MAT.metal(), b.x - k * 0.74, 0.41, tz - 0.24);
  }
}

/* Decke über dem Körper (lift 1) oder glatt auf dem gemachten Bett (lift 0). Rahmen wie bei der schlafenden Person: Ursprung unter dem Becken auf der Matratze, Füsse nach +z */
function blanketGeometry(lift = 1) {
  const nu = 26,
    nv = 34,
    pos = [],
    uv = [],
    idx = [],
    ss = (a, b, x) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
  // Höhe über der Matratze entlang des Körpers (Brust, Hände, Oberschenkel, Waden, Zehen; an den Schlafenden gemessen) und halbe Breite
  const line = [
      [-0.4, 0.32],
      [-0.28, 0.35],
      [-0.12, 0.385],
      [0.1, 0.35],
      [0.38, 0.345],
      [0.56, 0.25],
      [0.8, 0.22],
      [1.02, 0.27],
      [1.11, 0.24],
      [1.19, 0.01],
    ],
    top = (z) => {
      const i = Math.max(
          1,
          line.findIndex((l) => l[0] >= z),
        ),
        [a, ya] = line[i - 1],
        [b, yb] = line[i];
      return ya + (yb - ya) * ss(a, b, z);
    },
    wide = (z) => 0.29 - 0.08 * ss(0.1, 0.6, z);
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = i / nu,
        v = j / nv,
        z = -0.4 + v * 1.58,
        s = (u - 0.5) * 2, // −1..1 quer
        x = s * 0.62,
        a = Math.abs(x),
        w = wide(z),
        body = 1 - ss(w * 0.8, w + 0.17, a),
        fold = 0.012 * Math.sin(z * 17 + x * 9) + 0.009 * Math.sin(z * 31 - x * 23);
      let y = 0.035 + top(z) * body * lift + fold * (0.4 + body * (1 - body) * 3 * lift);
      let px = x;
      if (a > 0.47) {
        // hängt über die Bettkante
        const o = a - 0.47;
        y = Math.min(y, 0.035) - o * 1.5;
        px = Math.sign(x) * (0.47 + o * 0.22 + 0.012 * Math.sin(z * 14));
      }
      if (v < 0.06) y += 0.012 * Math.sin((v / 0.06) * Math.PI); // umgeschlagener Saum
      pos.push(px, y, z);
      uv.push(x * 2, z * 2);
      if (i && j) {
        const q = j * (nu + 1) + i;
        idx.push(q - nu - 2, q - 1, q - nu - 1, q - nu - 1, q - 1, q);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function buildLift(g, add) {
  const l = LIFE.lift,
    hull = MAT.paint(WHITE, { wear: 0.8 }),
    trim = MAT.dark(TRIM),
    accent = MAT.paint(ACCENT, { rough: 0.4 }),
    side = (l.w - l.door) / 2,
    zf = l.z + l.d / 2,
    high = 2.25;
  add(roundedBox(l.w, l.h, 0.22, 0.05), hull, l.x, l.h / 2, l.z - l.d / 2);
  for (const s of [-1, 1]) {
    add(roundedBox(0.22, l.h, l.d, 0.05), hull, l.x + (s * l.w) / 2, l.h / 2, l.z);
    add(roundedBox(side, l.h, 0.24, 0.05), hull, l.x + (s * (l.door + side)) / 2, l.h / 2, zf);
    add(roundedBox(0.1, high, 0.3, 0.04), accent, l.x + s * (l.door / 2 + 0.03), high / 2, zf);
    add(roundedBox(0.34, l.h + 0.1, 0.34, 0.08), trim, l.x + (s * l.w) / 2, (l.h + 0.1) / 2, l.z - l.d / 2);
    add(roundedBox(0.34, l.h + 0.1, 0.34, 0.08), trim, l.x + (s * l.w) / 2, (l.h + 0.1) / 2, zf);
    // innen: Handlauf und Lichtstreifen
    add(
      tube(
        [
          [l.x + s * (l.w / 2 - 0.2), 1, l.z - 0.9],
          [l.x + s * (l.w / 2 - 0.2), 1, l.z + 0.9],
        ],
        0.025,
        8,
      ),
      MAT.metal(),
    );
    add(roundedBox(0.04, 1.6, 0.05, 0.015), MAT.glow(0xffe2b8, 2.2), l.x + s * (l.w / 2 - 0.15), 1.35, l.z - 1.1).castShadow = false;
  }
  add(roundedBox(l.door + 0.2, l.h - high, 0.24, 0.05), hull, l.x, (l.h + high) / 2, zf);
  // Maschinenraum auf dem Dach mit Leitungen nach unten
  add(roundedBox(l.w + 0.4, 0.34, l.d + 0.4, 0.13), hull, l.x, l.h + 0.12, l.z);
  add(roundedBox(2.2, 0.75, 1.7, 0.16), trim, l.x, l.h + 0.6, l.z - 0.2);
  for (const s of [-1, 1]) add(softCylinder(0.26, 0.12, 0.03, 24), MAT.metal(), l.x + s * 0.55, l.h + 1.0, l.z - 0.2);
  for (const s of [-1, 1])
    add(
      tube(
        [
          [l.x + s * 1.2, l.h + 0.7, l.z - 1.1],
          [l.x + s * 1.5, l.h + 0.5, l.z - 1.65],
          [l.x + s * 1.5, 0.05, l.z - 1.65],
        ],
        0.07,
        10,
      ),
      MAT.metal(),
    );
  // innen: Boden, Rückwand mit Paneel, Decke
  add(roundedBox(l.w - 0.3, 0.05, l.d - 0.2, 0.02), MAT.dark(0x4a525a), l.x, 0.02, l.z);
  add(roundedBox(l.w - 0.6, 1.9, 0.05, 0.03), MAT.wood(0x9a7650), l.x, 1.25, l.z - l.d / 2 + 0.14);
  add(roundedBox(1.7, 0.05, 1.3, 0.02), MAT.glow(0xfff1dc, 2.6), l.x, l.h - 0.12, l.z).castShadow = false;
  const s = sign('AUFZUG · WOHNRING', 2.5, 0.36, '#9fd8ff');
  add(s.geometry, s.material, l.x, 2.62, zf + 0.14).castShadow = false;
  // Rufknopf
  add(roundedBox(0.16, 0.34, 0.05, 0.03), trim, l.x + l.door / 2 + 0.36, 1.2, zf + 0.13);
  add(new THREE.SphereGeometry(0.03, 12, 8), MAT.glow(0x5dff9a, 2.4), l.x + l.door / 2 + 0.36, 1.26, zf + 0.16).castShadow = false;
  // Türblätter (beweglich)
  const door = new THREE.Group(),
    leaves = [-1, 1].map((k) => {
      const leaf = new THREE.Group(),
        put = (geo, mat, x, y, z) => {
          const m = new THREE.Mesh(geo, mat);
          m.position.set(x, y, z);
          m.castShadow = m.receiveShadow = true;
          leaf.add(m);
          return m;
        };
      put(roundedBox(l.door / 2 - 0.01, high - 0.02, 0.07, 0.025), MAT.paint(0x8a96a2, { wear: 0.6 }), (k * l.door) / 4, high / 2 + 0.01, 0);
      put(roundedBox(0.34, 0.9, 0.08, 0.05), MAT.glass(0xbfe4ff, 0.45), (k * l.door) / 4, 1.5, 0);
      put(roundedBox(0.05, 0.6, 0.11, 0.02), MAT.metal(), k * 0.09, 1.1, 0);
      put(roundedBox(l.door / 2 - 0.08, 0.1, 0.085, 0.02), accent, (k * l.door) / 4, 0.42, 0);
      door.add(leaf);
      return leaf;
    });
  door.position.set(l.x, 0.02, zf);
  g.add(door);
  /* k: 0 = zu, 1 = offen */
  const open = (k) => leaves.forEach((leaf, i) => (leaf.position.x = (i ? 1 : -1) * k * (l.door / 2 - 0.05)));
  return { door, open };
}

/* Marktstand: Theke, vier Pfosten, gewölbtes Stoffdach, Auslage. Nachts zieht ein Rollladen herunter. */
function buildStall(g, add, s) {
  const wood = MAT.wood(0xa87a4e),
    dark = MAT.dark(TRIM),
    metal = MAT.metal(),
    fruit = s.kind === 'obst',
    cols = fruit ? [0xc9502e, 0xf0e4cc] : [0x2f6a80, 0xe6ddc8],
    len = 3.2,
    r = rng(fruit ? 5 : 9),
    x = s.x,
    z = s.z;
  add(roundedBox(0.92, 0.9, len, 0.05), wood, x, 0.47, z);
  for (let i = 0; i < 6; i++) add(roundedBox(0.04, 0.72, len / 6 - 0.08, 0.02), MAT.wood(0x7d5836), x - 0.47, 0.47, z + (i - 2.5) * (len / 6));
  add(roundedBox(1.06, 0.06, len + 0.14, 0.025), MAT.wood(0xc89a68), x, 0.95, z);
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      add(softCylinder(0.035, 2.5 - (a < 0 ? 0.32 : 0), 0.01, 10), metal, x + a * 0.55, 1.25 - (a < 0 ? 0.16 : 0), z + b * (len / 2 + 0.02));
  // Stoffdach: Streifen, nach vorn geneigt, durchhängend, mit Zackenrand
  const n = 10;
  for (let i = 0; i < n; i++) {
    const nu = 4,
      nv = 14,
      pos = [],
      uv = [],
      idx = [],
      z0 = z - len / 2 - 0.12 + (i * (len + 0.24)) / n,
      dz = (len + 0.24) / n;
    for (let v = 0; v <= nv; v++)
      for (let u = 0; u <= nu; u++) {
        const t = v / nv,
          q = Math.max(0, (t - 0.86) / 0.14),
          px = x + 0.62 - 1.75 * Math.min(1, t / 0.86),
          sag = 0.07 * Math.sin(Math.PI * Math.min(1, t / 0.86)) + 0.02 * Math.sin((u / nu) * Math.PI);
        pos.push(px - q * 0.02, 2.5 - 0.42 * Math.min(1, t / 0.86) - sag - q * (0.13 + 0.05 * Math.sin((u / nu) * Math.PI)), z0 + (dz * u) / nu);
        uv.push(u / nu, t * 3);
        if (u && v) {
          const k = v * (nu + 1) + u;
          idx.push(k - nu - 2, k - nu - 1, k - 1, k - nu - 1, k, k - 1);
        }
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = MAT.fabric(cols[i % 2]);
    m.side = THREE.DoubleSide;
    add(geo, m);
  }
  // Lichterkette unter dem Dach und Schild
  add(roundedBox(0.03, 0.03, len - 0.1, 0.01), MAT.glow(0xffd29a, 2.6), x - 0.6, 2.0, z).castShadow = false;
  const t = sign(fruit ? 'GARTENMARKT' : 'TECHNIK & FUNDSTÜCKE', 2.4, 0.3, fruit ? '#ffd27a' : '#8fe0ff');
  t.rotation.y = -W;
  t.position.set(x - 0.5, 0.62, z);
  t.updateMatrix();
  add(t.geometry.applyMatrix4(t.matrix), t.material).castShadow = false;

  // Auslage (tagsüber): flache Kisten mit Ware
  const goods = new THREE.Group(),
    put = adder(goods);
  for (let i = 0; i < 4; i++) {
    const cz = z + (i - 1.5) * 0.76,
      tilt = 0.24;
    const tray = new THREE.Group(),
      tp = adder(tray);
    tray.position.set(x - 0.12, 1.06, cz);
    tray.rotation.z = tilt;
    tp(roundedBox(0.66, 0.03, 0.68, 0.01), wood, 0, 0, 0);
    for (const a of [-1, 1]) {
      tp(roundedBox(0.66, 0.11, 0.025, 0.008), wood, 0, 0.05, a * 0.34);
      tp(roundedBox(0.025, 0.11, 0.68, 0.008), wood, a * 0.33, 0.05, 0);
    }
    if (fruit) {
      const kind = [
          [0xd8402a, 0.052],
          [0xf0a030, 0.058],
          [0x6a9a34, 0.047],
          [0x8a4ab0, 0.04],
        ][i],
        geo = new THREE.SphereGeometry(kind[1], 10, 7);
      const step = kind[1] * 2.02;
      for (let a = -0.26; a <= 0.26; a += step)
        for (let b = -0.28; b <= 0.28; b += step)
          tp(geo.clone().scale(1, 0.92, 1), glaze(kind[0]), a + r() * 0.012, 0.05 + r() * 0.014, b + r() * 0.012);
      for (let j = 0; j < 9; j++)
        tp(
          geo.clone().scale(1, 0.92, 1),
          glaze(kind[0]),
          -0.18 + (j % 3) * step + r() * 0.02,
          0.05 + kind[1] * 1.6,
          -0.16 + Math.floor(j / 3) * step + r() * 0.02,
        );
    } else {
      for (let j = 0; j < 7; j++) {
        const a = -0.2 + (j % 3) * 0.2,
          b = -0.22 + Math.floor(j / 3) * 0.22,
          q = r();
        if (q < 0.35) tp(roundedBox(0.13, 0.07, 0.1, 0.02), lacquer([0xd8602a, 0x3a6a8a, 0xe8e2d4][j % 3]), a, 0.05, b);
        else if (q < 0.6) {
          tp(softCylinder(0.045, 0.09, 0.012, 16), metal, a, 0.06, b);
          tp(new THREE.SphereGeometry(0.026, 12, 8), MAT.glow([0x6fe0ff, 0xffb060, 0x9aff8a][j % 3], 2.2), a, 0.12, b).castShadow = false;
        } else if (q < 0.8)
          tp(
            lathe(
              [
                [0, 0],
                [0.05, 0],
                [0.055, 0.02],
                [0.02, 0.07],
                [0.03, 0.12],
                [0, 0.13],
              ],
              18,
            ),
            MAT.metal(0xc8a050),
            a,
            0.015,
            b,
          );
        else tp(new THREE.TorusGeometry(0.05, 0.016, 10, 24).rotateX(W), glaze(0x3a4a5a), a, 0.035, b);
      }
    }
    goods.add(tray);
  }
  if (fruit)
    for (const b of [-1, 1])
      for (let j = 0; j < 9; j++)
        put(
          twig(0.02, 0.24)
            .rotateZ(0.6)
            .rotateY(j * 0.7),
          MAT.plant(0x5f9a3a),
          x - 0.5 + Math.cos(j * 0.7) * 0.07,
          1.98,
          z + b * 1.1 - Math.sin(j * 0.7) * 0.07,
        );
  // Rollladen (nachts)
  const shut = new THREE.Group(),
    slat = adder(shut);
  for (let i = 0; i < 11; i++) slat(roundedBox(0.035, 0.105, len - 0.02, 0.015), MAT.metal(0x8b9298), x - 0.52 + i * 0.004, 1.03 + i * 0.1, z);
  slat(roundedBox(0.07, 0.06, len, 0.02), dark, x - 0.52, 1.0, z);
  g.add(goods, shut);
  return { goods, shut };
}

function buildTable(add, t) {
  const top = MAT.wood(0xc09468),
    metal = MAT.metal(),
    seat = cloth(t.in ? 0x7a3a2c : 0x3f6070),
    y0 = t.in ? 0.04 : 0;
  add(softCylinder(0.44, 0.045, 0.018, 36), top, t.x, y0 + 0.735, t.z);
  add(softCylinder(0.035, 0.7, 0.01, 12), metal, t.x, y0 + 0.36, t.z);
  add(
    lathe(
      [
        [0, 0],
        [0.27, 0],
        [0.27, 0.012],
        [0.06, 0.05],
        [0, 0.05],
      ],
      28,
    ),
    metal,
    t.x,
    y0,
    t.z,
  );
  // Windlicht und Becher
  add(
    lathe(
      [
        [0.045, 0],
        [0.052, 0.02],
        [0.048, 0.1],
        [0.044, 0.1],
        [0.046, 0.02],
        [0, 0.012],
      ],
      18,
    ),
    MAT.glass(0xffe2b8, 0.5),
    t.x,
    y0 + 0.76,
    t.z,
  ).castShadow = false;
  add(capsule(0.014, 0.03, 10), MAT.glow(0xffb050, 3.5), t.x, y0 + 0.8, t.z).castShadow = false;
  stoolsOf(t).forEach(([x, z], i) => {
    add(softCylinder(0.185, 0.07, 0.03, 24), seat, x, y0 + 0.455, z);
    add(softCylinder(0.19, 0.022, 0.008, 24), metal, x, y0 + 0.412, z);
    for (let k = 0; k < 4; k++) {
      const a = k * W + 0.785;
      add(
        tube(
          [
            [x + Math.cos(a) * 0.13, y0 + 0.41, z + Math.sin(a) * 0.13],
            [x + Math.cos(a) * 0.19, y0 + 0.01, z + Math.sin(a) * 0.19],
          ],
          0.012,
          8,
        ),
        metal,
      );
    }
    if (i % 2)
      add(
        lathe(
          [
            [0, 0],
            [0.03, 0],
            [0.036, 0.085],
            [0.031, 0.085],
            [0.028, 0.012],
            [0, 0.012],
          ],
          16,
        ),
        glaze(i % 4 === 1 ? 0xe8e2d4 : 0x3a6a8a),
        t.x + (x - t.x) * 0.33,
        y0 + 0.758,
        t.z + (z - t.z) * 0.33,
      );
  });
}

/* Holzbank: b = { x, z, yaw } im Rahmen von g, Lehne hinten */
export function buildBench(g, b) {
  const q = new THREE.Group(),
    add = adder(q),
    wood = MAT.wood(0xb98a5c),
    metal = MAT.dark(TRIM);
  for (let i = 0; i < 4; i++) add(roundedBox(2, 0.045, 0.105, 0.015), wood, 0, 0.455, -0.17 + i * 0.12);
  for (let i = 0; i < 3; i++) add(roundedBox(2, 0.1, 0.035, 0.012), wood, 0, 0.6 + i * 0.125, -0.265 - i * 0.03).rotation.x = -0.2;
  for (const x of [-0.8, 0.8]) {
    add(roundedBox(0.06, 0.42, 0.46, 0.02), metal, x, 0.215, -0.02);
    add(roundedBox(0.06, 0.48, 0.05, 0.02), metal, x, 0.65, -0.3).rotation.x = -0.2;
  }
  q.position.set(b.x, 0, b.z);
  q.rotation.y = b.yaw;
  g.add(q);
}

function buildPlanter(add, [x, z, a], i) {
  const r = rng(300 + i),
    along = (t, s) => (a ? [x + t, z + s] : [x + s, z + t]);
  add(roundedBox(a ? 1.95 : 0.78, 0.52, a ? 0.78 : 1.95, 0.08), MAT.paint(0xc9c6bd, { wear: 0.7 }), x, 0.27, z);
  add(roundedBox(a ? 1.97 : 0.8, 0.07, a ? 0.8 : 1.97, 0.03), MAT.wood(0xa87a4e), x, 0.53, z);
  add(roundedBox(a ? 1.76 : 0.6, 0.06, a ? 0.6 : 1.76, 0.02), cloth(0x3a2a1e), x, 0.54, z);
  // Büsche aus vielen Blättern, dazwischen Blüten
  const leaf = new THREE.SphereGeometry(1, 6, 4).scale(0.034, 0.012, 0.085).translate(0, 0, 0.07);
  for (let j = 0; j < 5; j++) {
    const [cx, cz] = along(-0.68 + j * 0.34, (r() - 0.5) * 0.16),
      h = 0.24 + r() * 0.16,
      mat = MAT.plant([0x4f7a30, 0x6a8f3a, 0x3f6b3a][j % 3]);
    for (let k = 0; k < 46; k++) {
      const u = r() * Math.PI * 2,
        v = Math.acos(1 - r() * 1.15),
        geo = leaf
          .clone()
          .rotateX(-0.9 + v * 0.9)
          .rotateY(u);
      add(geo, mat, cx + Math.sin(u) * Math.sin(v) * 0.17, 0.6 + Math.max(0, Math.cos(v)) * h, cz + Math.cos(u) * Math.sin(v) * 0.17);
    }
    if (j % 2 === i % 2)
      for (let k = 0; k < 7; k++) {
        const u = r() * 6.28,
          d = r() * 0.15;
        add(
          new THREE.SphereGeometry(0.024, 7, 5),
          glaze([0xf0b030, 0xd8506a, 0xe8e0f0][(j + i) % 3]),
          cx + Math.sin(u) * d,
          0.62 + h * (1 - d * 2.2) + 0.03,
          cz + Math.cos(u) * d,
        );
      }
  }
}

function buildBox(g, b) {
  const q = new THREE.Group(),
    add = adder(q),
    trim = MAT.dark(TRIM);
  add(roundedBox(0.95, 1.5, 0.36, 0.05), MAT.paint(0xb4babd, { wear: 1 }), 0, 0.77, 0);
  add(roundedBox(0.4, 1.2, 0.04, 0.02), MAT.paint(0x8e979d, { wear: 0.9 }), -0.23, 0.8, 0.18);
  add(roundedBox(0.36, 1.16, 0.03, 0.02), trim, 0.22, 0.8, 0.175); // offenes Fach mit Kabeln und Anzeigen
  for (let i = 0; i < 5; i++)
    add(
      tube(
        [
          [0.1 + i * 0.05, 0.3, 0.2],
          [0.08 + i * 0.06, 0.6 + (i % 2) * 0.1, 0.235],
          [0.12 + i * 0.045, 1.0, 0.2],
        ],
        0.011,
        8,
      ),
      glaze([0xd8402a, 0xf0b030, 0x3a7ab0, 0x2a2c32, 0x5a9a4a][i]),
    );
  for (let i = 0; i < 3; i++)
    add(roundedBox(0.05, 0.035, 0.02, 0.008), MAT.glow([0x5dff9a, 0xffb060, 0x5dff9a][i], 2.2), 0.12 + i * 0.09, 1.22, 0.195).castShadow = false;
  add(roundedBox(0.97, 0.06, 0.4, 0.02), MAT.paint(ACCENT, { rough: 0.4 }), 0, 1.5, 0);
  add(
    tube(
      [
        [-0.3, 1.5, -0.05],
        [-0.3, 1.8, -0.1],
        [-0.3, 2.0, -0.18],
      ],
      0.045,
      10,
    ),
    MAT.metal(),
  );
  q.position.set(b.x, 0, b.z);
  q.rotation.y = b.yaw;
  g.add(q);
}

function adder(g) {
  return (geo, mat, x = 0, y = 0, z = 0) => {
    if (mat.shared) {
      const c = new THREE.Color(mat.color),
        n = geo.attributes.position.count,
        col = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) c.toArray(col, k * 3);
      if (geo.userData.toned) geo = geo.clone(); // dieselbe Form in zwei Farben
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.userData.toned = true;
      mat = mat.shared;
    }
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    m.castShadow = geo.boundingSphere.radius > 0.2; // Kleinkram wirft keinen eigenen Schatten
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
}

/* Alles aufbauen. Rückgabe: moving = Gruppen, die nicht zusammengefasst werden dürfen, lift(k), blankets, stalls, lamps */
export function furnish(g) {
  const add = adder(g),
    L = LIFE;
  buildLanes(add);
  buildQuarters(add);
  const lift = buildLift(g, add),
    stalls = L.stalls.map((s) => buildStall(g, add, s));
  for (const t of L.tables) buildTable(add, t);
  for (const b of L.benches) buildBench(g, b);
  L.planters.forEach((p, i) => buildPlanter(add, p, i));
  for (const b of L.boxes) buildBox(g, b);
  // Frachtkisten
  const crate = (c, w, h, d, x, y, z, a) => {
    const q = buildCrate(c, w, h, d);
    q.position.set(x, y, z);
    q.rotation.y = a;
    g.add(q);
  };
  const [a, b] = L.depots;
  crate(0x5a6470, 1.5, 0.9, 1.0, a.x + 0.05, 0.02, a.z - 0.55, 0.04);
  crate(0x4f6b5a, 1.4, 0.9, 1.0, a.x, 0.02, a.z + 0.55, -0.06);
  crate(0xb8572a, 1.1, 0.7, 0.9, a.x + 0.1, 0.92, a.z - 0.1, 0.2);
  crate(0x4f6b5a, 0.8, 0.5, 0.6, b.x, 0.02, b.z - 0.28, 0.05);
  crate(0x8a5a34, 0.7, 0.42, 0.5, b.x + 0.02, 0.02, b.z + 0.34, -0.12);

  // Lichterketten über den Tischen im Freien
  const bulbs = own(new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffc27a, emissiveIntensity: 0.2, roughness: 0.4 }));
  const posts = [
    [11.4, -16.6],
    [15.1, -11.6],
    [11.4, -7.4],
  ];
  for (const [x, z] of posts) add(softCylinder(0.045, 3.4, 0.015, 12), MAT.dark(TRIM), x, 1.7, z);
  for (const [p, q] of [
    [posts[0], posts[1]],
    [posts[1], posts[2]],
  ]) {
    const at = (t) => [p[0] + (q[0] - p[0]) * t, 3.35 - 0.5 * Math.sin(Math.PI * t), p[1] + (q[1] - p[1]) * t];
    add(
      tube(
        Array.from({ length: 9 }, (_, i) => at(i / 8)),
        0.008,
        6,
      ),
      MAT.rubber(),
    );
    for (let i = 1; i < 10; i++) {
      const [x, y, z] = at(i / 10);
      add(new THREE.SphereGeometry(0.045, 12, 9), bulbs, x, y - 0.06, z).castShadow = false;
    }
  }

  // Bettdecken: eine je Bett, flach auf dem gemachten Bett, gewölbt, wenn jemand schläft
  const mat = own(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.95,
        sheen: 0.5,
        sheenRoughness: 0.6,
        sheenColor: new THREE.Color(0x8a8a90),
        side: THREE.DoubleSide,
      }),
    ),
    blankets = new THREE.Group(),
    [flat, domed] = [0, 1].map((lift) => new THREE.InstancedMesh(blanketGeometry(lift), mat, L.beds.length)),
    m = new THREE.Matrix4(),
    p = new THREE.Vector3(),
    rot = new THREE.Quaternion(),
    sc = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0);
  blankets.add(flat, domed);
  const tone = [0x35506a, 0x7a4a34, 0x55663f, 0x6a3440, 0x3f5f5a, 0x8a6a3a, 0x4a4a68, 0x70503a];
  const cover = (i, k) => {
    const b = L.beds[i];
    p.set(b.x, 0.528, b.z);
    rot.setFromAxisAngle(up, b.yaw);
    flat.setMatrixAt(i, m.compose(p, rot, sc.setScalar(k > 0.02 ? 0 : 1)));
    domed.setMatrixAt(i, m.compose(p, rot, k > 0.02 ? sc.set(1, 0.15 + 0.85 * k, 1) : sc.setScalar(0)));
    flat.instanceMatrix.needsUpdate = domed.instanceMatrix.needsUpdate = true;
  };
  L.beds.forEach((_, i) => {
    cover(i, 0);
    for (const q of [flat, domed]) q.setColorAt(i, new THREE.Color(tone[i % tone.length]));
  });
  for (const q of [flat, domed]) {
    q.receiveShadow = true;
    q.frustumCulled = false; // die Grenzen ändern sich mit jeder Decke
  }
  return { door: lift.door, open: lift.open, stalls, bulbs, blankets, cover };
}
