/* Ruinen alter Bauten: Säulenhallen, Turmstümpfe und Mauerecken aus einzelnen, leicht verschobenen
   Steinblöcken, bemoost und dem Gelände folgend. Ob und wo eine Zelle des Kugel-Rasters (~256 m) eine
   Ruine hat, kommt aus dem Seed der Welt (selten, nur auf flachem Boden). Jede Ruine ist ein
   zusammengefügtes Mesh, gebaut im Tangentenrahmen ihres Platzes und senkrecht zur Planetenmitte gestellt.
   Prompt 07b: Auf Welten mit Moos klettern Ranken (Efeu) an Säulen und Mauern hoch (js/world/exoflora.js). */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, mixSeed } from '../core/rng.js';
import { anchor, release } from '../core/origin.js';
import { cellsPerFace, cellDir, cellsAround, tangentBasis } from './sphere.js';
import { makeGroundTextures } from '../render/textures.js';
import { mossify } from '../render/moss.js';
import { vineGeometry, ivyColors, ivyMaterial } from './exoflora.js';

const CHANCE = 0.07;          // Anteil der Kacheln mit Ruine
const RANGE = 1400;           // bis zu dieser Entfernung werden Ruinen gezeigt (m)
export const CELL = 256;      // Zellgrösse des Rasters für Ruinen und Bäume (m)
export const cellN = (terrain) => cellsPerFace(terrain.radius, CELL);

/* Ein Stein: abgerundeter Block, leicht gedreht */
function block(parts, r, x, y, z, w, h, d, rotY = 0) {
  const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.12);
  g.rotateZ(r.range(-0.03, 0.03)); g.rotateX(r.range(-0.03, 0.03)); g.rotateY(rotY + r.range(-0.05, 0.05));
  g.translate(x, y + h / 2, z);
  parts.push(g.index ? g.toNonIndexed() : g);
}
/* Säulentrommel */
function drum(parts, r, x, y, z, rad, h, axis = null) {
  const g = new THREE.CylinderGeometry(rad * r.range(0.96, 1.02), rad, h, 14, 1);
  if (axis) { g.rotateZ(Math.PI / 2); g.rotateY(axis); g.translate(x, y + rad, z); }
  else g.translate(x + r.range(-0.03, 0.03), y + h / 2, z + r.range(-0.03, 0.03));
  parts.push(g.index ? g.toNonIndexed() : g);
}

/* UVs als Würfelprojektion aus der Lage (Steintextur läuft über die Blöcke, ohne Verzerrung) */
function boxUV(g) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const [u, v] = ay > ax && ay > az ? [x, z] : ax > az ? [z, y] : [x, y];
    uv[i * 2] = u * 0.45; uv[i * 2 + 1] = v * 0.45;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/* Säulenhalle: Bodenplatten, zwei Säulenreihen (meist abgebrochen), eine umgestürzte Säule */
/* rec sammelt Säulen und Mauerstücke für die Ranken (ohne den Zufall der Ruine selbst zu verändern) */
function hall(parts, r, gy, rec) {
  const L = r.int(4, 5), sp = 3.6, W = 7.4;
  for (let i = -1; i <= L * 2; i++) for (let j = -2; j <= 2; j++) {
    if (r() < 0.22) continue;                       // fehlende Platten
    const x = (i - L + 0.5) * sp / 2, z = j * 1.75;
    block(parts, r, x, gy(x, z) - 0.12, z, 1.7, 0.3, 1.65);
  }
  for (const side of [-1, 1]) for (let i = 0; i < L; i++) {
    const x = (i - (L - 1) / 2) * sp, z = side * W / 2, y0 = gy(x, z);
    const intact = r() < 0.3, H = intact ? 5.6 : r.range(0.6, 4.4);
    block(parts, r, x, y0 - 0.1, z, 1.45, 0.42, 1.45);                   // Sockel
    let y = y0 + 0.25, rad = 0.55;
    while (y < y0 + H) { const h = Math.min(r.range(0.7, 1.0), y0 + H - y + 0.1); drum(parts, r, x, y, z, rad, h); y += h; rad *= 0.985; }
    rec.cols.push({ x, z, base: y0, top: y });
    if (intact) block(parts, r, x, y, z, 1.5, 0.45, 1.5);                  // Kapitell
  }
  // umgestürzte Säule neben der Halle
  const a = r() * 6.283, fx = Math.cos(a) * 6, fz = W / 2 + 2.5;
  for (let k = 0; k < 4; k++) drum(parts, r, fx + Math.cos(a) * k * 0.95 + r.range(-0.1, 0.1), gy(fx, fz) - 0.2, fz + Math.sin(a) * k * 0.95, 0.55, 0.9, -a);
}

/* Turmstumpf: runde Mauer aus Steinlagen, oben unregelmässig abgebrochen, mit Durchgang */
function tower(parts, r, gy, rec) {
  const R = r.range(3, 3.8), n = Math.round(R * 6.283 / 0.95), door = r() * n | 0, base = r.range(1.5, 4.5);
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283, x = Math.cos(a) * R, z = Math.sin(a) * R;
    const top = base + Math.sin(a * 2 + base) * 1.4 + r.range(-0.6, 0.6);
    const dd = Math.abs(((i - door + n / 2) % n + n) % n - n / 2);
    for (let c = 0, y = gy(x, z) - 0.2; y < gy(x, z) + top; c++) {
      if (dd < 1.5 && c < 5) { y += 0.45; continue; }                       // Durchgang
      const h = r.range(0.38, 0.5);
      block(parts, r, x, y, z, 1.0 * r.range(0.9, 1.05), h, 0.75, -a + Math.PI / 2 + (c % 2) * 0.08);
      y += h;
    }
    if (dd >= 1.5) rec.walls.push({ x: Math.cos(a) * (R + 0.4), z: Math.sin(a) * (R + 0.4), nx: Math.cos(a), nz: Math.sin(a), tx: -Math.sin(a), tz: Math.cos(a), base: gy(x, z) - 0.2, top: gy(x, z) + top });
  }
  for (let k = 0; k < 7; k++) { const a = r() * 6.283, d = R + r.range(1, 4); const x = Math.cos(a) * d, z = Math.sin(a) * d; block(parts, r, x, gy(x, z) - 0.15, z, r.range(0.6, 1), r.range(0.35, 0.5), r.range(0.5, 0.8), r() * 3); }
}

/* Mauerecke: zwei Mauern im Winkel, zum Ende hin abgebrochen, mit Fensteröffnung, Schutt davor */
function corner(parts, r, gy, rec) {
  const walls = [[r.range(6, 8), 0], [r.range(4, 6), Math.PI / 2]];
  for (const [len, rot] of walls) {
    const n = Math.round(len / 0.9), cx = Math.cos(rot), cz = Math.sin(rot);
    const win = r.int(2, n - 2);
    for (let i = 0; i < n; i++) {
      const t = i * 0.9, x = cx * t, z = cz * t;
      const top = 3.6 * (1 - Math.pow(i / n, 1.6)) + r.range(-0.4, 0.3) + 0.5;
      for (let c = 0, y = gy(x, z) - 0.2; y < gy(x, z) + top; c++) {
        if (Math.abs(i - win) < 1 && c >= 3 && c <= 5) { y += 0.45; continue; }     // Fenster
        const h = r.range(0.4, 0.5);
        block(parts, r, x + (c % 2) * 0.2 * cx, y, z + (c % 2) * 0.2 * cz, 0.95, h, 0.7, -rot);
        y += h;
      }
      if (Math.abs(i - win) > 1) for (const sd of [-1, 1]) rec.walls.push({ x: x + 0.1 * cx - cz * 0.4 * sd, z: z + 0.1 * cz + cx * 0.4 * sd, nx: -cz * sd, nz: cx * sd, tx: cx, tz: cz, base: gy(x, z) - 0.2, top: gy(x, z) + top });
    }
  }
  for (let k = 0; k < 10; k++) { const x = r.range(-1, 6), z = r.range(-3, -0.8); block(parts, r, x, gy(x, z) - 0.15, z, r.range(0.5, 0.95), r.range(0.3, 0.48), r.range(0.45, 0.7), r() * 3); }
}

/* Ranken an der Ruine: an Säulen in Windungen hoch, an Mauern mit leichtem Schlängeln die Wand hinauf.
   Eigener Zufall aus dem Seed der Ruine, damit die Steine selbst gleich bleiben. */
function ruinVines(rec, seed, cols, moss) {
  const r = rng(mixSeed(seed, 91)), paths = [], chance = Math.min(0.6, 0.32 * moss);
  for (const c of rec.cols) {
    if (r() > chance * 1.4) continue;
    const turns = r.range(1, 2.6), ph = r() * 6.283, top = c.base + (c.top - c.base) * r.range(0.45, 1), pts = [], nrm = [];
    const n = Math.max(4, Math.round((top - c.base) / 0.25));
    for (let k = 0; k <= n; k++) {
      const t = k / n, a = ph + t * turns * 6.283, nx = Math.cos(a), nz = Math.sin(a);
      pts.push(new THREE.Vector3(c.x + nx * 0.6, c.base + 0.1 + (top - c.base) * t, c.z + nz * 0.6));
      nrm.push(new THREE.Vector3(nx, 0, nz));
    }
    paths.push({ pts, nrm });
  }
  for (const w of rec.walls) {
    if (r() > chance) continue;
    const top = w.base + (w.top - w.base) * r.range(0.5, 1), n = Math.max(3, Math.round((top - w.base) / 0.35)), ph = r() * 6.283, pts = [], nrm = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n, off = Math.sin(t * 5 + ph) * 0.18;
      pts.push(new THREE.Vector3(w.x + w.tx * off, w.base + 0.1 + (top - w.base) * t, w.z + w.tz * off));
      nrm.push(new THREE.Vector3(w.nx, 0, w.nz));
    }
    paths.push({ pts, nrm });
  }
  return paths.length ? vineGeometry(paths, mixSeed(seed, 92), cols, 1.1) : null;
}

/* Ruinen-Platz einer Zelle (oder null). Rein aus Seed und Gelände → überall gleich, auch für die Vegetation.
   Ergebnis: p (Welt-Position auf dem Boden), dir (Richtung von der Mitte), e1/e2 (Bodenebene), Art, Drehung. */
const siteCache = new WeakMap();
export function ruinSite(terrain, face, i, j) {
  let cache = siteCache.get(terrain);
  if (!cache) siteCache.set(terrain, cache = new Map());
  const key = face * 1e12 + i * 1e6 + j;
  if (cache.has(key)) return cache.get(key);
  if (cache.size > 4000) cache.clear();
  const r = rng(mixSeed(terrain.seed, face, i, j, 77)), N = cellN(terrain), d = [0, 0, 0], q = [0, 0, 0];
  let site = null;
  if (r() < CHANCE) {
    const e1 = [0, 0, 0], e2 = [0, 0, 0], R = terrain.radius;
    for (let t = 0; t < 8 && !site; t++) {
      cellDir(face, i, j, N, r.range(0.15, 0.85), r.range(0.15, 0.85), d);
      const h = terrain.heightDir(d[0], d[1], d[2]);
      const tree = terrain.shape.snowLine(d[0], d[1], d[2]) - 900;
      if (h < 4 || h > tree) continue;
      tangentBasis(d[0], d[1], d[2], e1, e2);
      let rough = 0;
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * 6.283, ox = Math.cos(a) * 9 / R, oz = Math.sin(a) * 9 / R;
        q[0] = d[0] + e1[0] * ox + e2[0] * oz; q[1] = d[1] + e1[1] * ox + e2[1] * oz; q[2] = d[2] + e1[2] * ox + e2[2] * oz;
        const l = Math.hypot(q[0], q[1], q[2]);
        rough = Math.max(rough, Math.abs(terrain.groundDir(q[0] / l, q[1] / l, q[2] / l) - h));
      }
      if (rough < 2.2) site = { p: terrain.surfacePoint(d[0], d[1], d[2], {}), dir: [...d], e1, e2, kind: r.int(0, 2), seed: r.int(0, 1e9), rot: r() * 6.283, mesh: null };
    }
  }
  cache.set(key, site);
  return site;
}
export const RUIN_RADIUS = 13;      // in diesem Umkreis wachsen keine Bäume

export function createRuins(scene, terrain) {
  const tex = makeGroundTextures().rock;
  const mat = new THREE.MeshStandardMaterial({ map: tex.map, normalMap: tex.normal, color: 0xf2ebdc, roughness: 0.9, normalScale: new THREE.Vector2(1.1, 1.1) });
  mossify(mat, 1.15 * terrain.profile.flora.moss);     // Moos nur auf Welten mit Pflanzen
  const ivyOn = terrain.profile.flora.moss > 0, ivyMat = ivyOn ? ivyMaterial() : null, ivyCol = ivyColors(terrain.profile);
  const sites = new Map();          // Zelle → Platz oder null (keine Ruine)
  const R = terrain.radius, N = cellN(terrain), d = [0, 0, 0], q = [0, 0, 0], basis = new THREE.Matrix4();
  const last = { x: 1e12, y: 0, z: 0 };

  function build(s) {
    const r = rng(s.seed), parts = [];
    const cr = Math.cos(s.rot), sr = Math.sin(s.rot), [dx, dy, dz] = s.dir, P = {};
    // Höhe des Geländes an einer lokalen (gedrehten) Stelle, relativ zum Ruinen-Ursprung, entlang „oben“
    const gy = (lx, lz) => {
      const a = (lx * cr - lz * sr) / R, b = (lx * sr + lz * cr) / R;
      q[0] = dx + s.e1[0] * a + s.e2[0] * b; q[1] = dy + s.e1[1] * a + s.e2[1] * b; q[2] = dz + s.e1[2] * a + s.e2[2] * b;
      const l = Math.hypot(q[0], q[1], q[2]);
      terrain.surfacePoint(q[0] / l, q[1] / l, q[2] / l, P);
      return (P.x - s.p.x) * dx + (P.y - s.p.y) * dy + (P.z - s.p.z) * dz;
    };
    const rec = { cols: [], walls: [] };
    [hall, tower, corner][s.kind](parts, r, gy, rec);
    const g = mergeGeometries(parts.map((p) => { p.deleteAttribute('uv'); return p; }));
    parts.forEach((p) => p.dispose());
    g.rotateY(-s.rot);
    boxUV(g);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true; m.receiveShadow = true;
    // lokale Achsen: X = e1, Y = oben, Z = e2
    basis.makeBasis(new THREE.Vector3(...s.e1), new THREE.Vector3(dx, dy, dz), new THREE.Vector3(...s.e2));
    m.quaternion.setFromRotationMatrix(basis);
    if (ivyOn) {
      const vg = ruinVines(rec, s.seed, ivyCol, terrain.profile.flora.moss);
      if (vg) {
        vg.rotateY(-s.rot);
        const vm = new THREE.Mesh(vg, ivyMat);
        vm.castShadow = true; vm.receiveShadow = true; vm.userData.noAO = true;
        m.add(vm);
      }
    }
    scene.add(m);
    anchor(m, s.p.x, s.p.y, s.p.z);
    s.mesh = m;
  }
  function drop(s) { if (s?.mesh) { scene.remove(s.mesh); release(s.mesh); s.mesh.geometry.dispose(); s.mesh.children.forEach((c) => c.geometry.dispose()); s.mesh = null; } }

  function update(focus) {
    if (Math.hypot(focus.x - last.x, focus.y - last.y, focus.z - last.z) < 64) return;
    last.x = focus.x; last.y = focus.y; last.z = focus.z;
    terrain.dirOf(focus, d);
    const keep = new Set();
    for (const c of cellsAround(d[0], d[1], d[2], R, N, RANGE)) {
      keep.add(c.key);
      let s = sites.get(c.key);
      if (s === undefined) { s = ruinSite(terrain, c.face, c.i, c.j); sites.set(c.key, s); }
      if (s && !s.mesh && Math.hypot(s.p.x - focus.x, s.p.y - focus.y, s.p.z - focus.z) < RANGE) build(s);
    }
    for (const [k, s] of sites) if (!keep.has(k)) { drop(s); sites.delete(k); }
  }

  /* Nächste Ruine (für Tests und später für Orte auf der Karte) */
  function nearest(focus) {
    let best = null;
    for (const s of sites.values()) if (s) { const dd = Math.hypot(s.p.x - focus.x, s.p.y - focus.y, s.p.z - focus.z); if (!best || dd < best.d) best = { x: s.p.x, y: s.p.y, z: s.p.z, kind: s.kind, d: dd }; }
    return best;
  }

  return {
    update, nearest,
    dispose() { for (const s of sites.values()) drop(s); sites.clear(); mat.dispose(); ivyMat?.dispose(); },
  };
}
