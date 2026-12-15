/* Erzvorkommen (Prompt 17a): Stellen im Gelände, an denen Bohrer und Pumpen Rohstoffe fördern.
   - Arten: Eisen, Kupfer, Gold, Titan, Energiekristall, Edelstein (Bohrer) und Gasquellen (Pumpe).
   - Verteilung aus dem Seed: ein Raster von 50-m-Zellen rund um den Ankunftsort (dort ist „oben“ +Y wie bei den
     Basen), je Zelle höchstens ein Vorkommen. Welche Arten vorkommen und wie oft, hängt vom Planetentyp ab.
   - Auf dem Startplaneten liegen neben der Hütte immer ein Gold-, ein Eisen- und ein Kupfervorkommen sowie etwas
     weiter draussen eine Gasquelle, damit die erste Mine gleich gebaut werden kann.
   - Bäume und Felsen wachsen nicht auf Vorkommen (inDeposit, gefragt von vegetation.js und rocks.js).
   - Gezeichnet werden die Vorkommen in der Nähe: Erzfelsen mit Adern und Nuggets aus dem Fels-System des Planeten
     (rocks.preview), Kristallspitzen, Schwefelkruste mit Dampf. Teile in der Mitte verschwinden, wenn eine
     Maschine darauf steht.
   Ein Vorkommen ist { id, type, x, z, rich, home }. */
import * as THREE from 'three';
import { rng, mixSeed } from '../core/rng.js';
import { anchor, release } from '../core/origin.js';
import { outpostSite, inOutpost } from './outpost.js';
import { RESERVED } from './hut.js';

/* res: geförderter Rohstoff, rate: Stück je Minute (Grundstufe, mittlere Ader), rock: Fels-Art fürs Aussehen */
export const DEPOSIT_TYPES = {
  eisen: { name: 'Eisenvorkommen', res: 'eisen', rate: 6, rock: 'erz_eisen', machine: 'bohrer' },
  kupfer: { name: 'Kupfervorkommen', res: 'kupfer', rate: 5, rock: 'erz_kupfer', machine: 'bohrer' },
  gold: { name: 'Goldvorkommen', res: 'gold', rate: 2.4, rock: 'erz_gold', machine: 'bohrer' },
  titan: { name: 'Titanvorkommen', res: 'titan', rate: 2.4, rock: 'erz_titan', machine: 'bohrer' },
  kristall: { name: 'Kristallader', res: 'kristall', rate: 1.6, rock: 'quarz', machine: 'bohrer', crystal: [0x5b8cff, 0x2a5ad8] },
  edelstein: { name: 'Edelsteinader', res: 'edelstein', rate: 1, rock: 'granit', machine: 'bohrer', crystal: [0xe0508c, 0x9a1c50] },
  gas: { name: 'Gasquelle', res: 'gas', rate: 5, rock: 'schicht', machine: 'pumpe', vent: true },
};
/* Häufigkeit je Planetentyp (Gewichte) und Anteil der Zellen mit Vorkommen */
const SETS = {
  gemaessigt: { eisen: 1, kupfer: 0.8, gold: 0.45, titan: 0.2, kristall: 0.12, edelstein: 0.08, gas: 0.3 },
  ozean: { kupfer: 1, eisen: 0.6, gold: 0.25, gas: 0.5, edelstein: 0.1 },
  dschungel: { gold: 0.9, eisen: 0.6, kupfer: 0.5, edelstein: 0.3, gas: 0.3 },
  wueste: { kupfer: 1, gold: 0.7, eisen: 0.6, edelstein: 0.25, gas: 0.6 },
  eis: { titan: 0.9, eisen: 0.6, kristall: 0.4, gas: 0.5 },
  vulkan: { eisen: 1, titan: 0.7, gold: 0.4, gas: 1.1, edelstein: 0.2 },
  giftig: { kupfer: 1, eisen: 0.5, gas: 1.2 },
  kristall: { kristall: 1.3, edelstein: 0.8, titan: 0.5, quarz: 0 },
  pilz: { kupfer: 0.8, eisen: 0.5, gas: 0.6, edelstein: 0.2 },
  tot: { eisen: 1, titan: 0.8, gold: 0.4, kristall: 0.2 },
  exotisch: { gold: 0.7, titan: 0.6, kristall: 0.7, edelstein: 0.5, gas: 0.3 },
  komet: { eisen: 0.4, gas: 1.2, kristall: 0.3 },
  asteroid: { eisen: 1, titan: 0.8, kupfer: 0.6, gold: 0.5, kristall: 0.3 },
};
const CELL = 50, CHANCE = 0.34, LIMIT = 20000;      // Raster (m), Anteil der Zellen, nur so weit vom Ankunftsort (m)
export const DEPOSIT_R = 2.6;                        // Radius eines Vorkommens (m); Bäume und Felsen bleiben weg
const HOME_KEEP = 40;                                 // um die Hütte keine zufälligen Vorkommen (m)

/* Sichere Prüfungen für Gelände ohne Startplatz / ohne Wasser */
function okGround(terrain, x, z) {
  let hi = -1e9, lo = 1e9;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const h = terrain.heightAt(x + i * 2, z + j * 2); hi = Math.max(hi, h); lo = Math.min(lo, h);
  }
  if (hi - lo > 1.3) return false;
  return terrain.waterDepth({ x, y: hi, z }) <= 0.02;
}

/* ---------- Heimatvorkommen neben der Hütte ---------- */
const homeCache = new WeakMap();
const HOME_PLAN = [['gold', 18], ['eisen', 19.5], ['kupfer', 20.5], ['gas', 30]];
export function homeDeposits(terrain) {
  if (terrain.camp !== 'hut' || !terrain.home) return [];
  if (homeCache.has(terrain)) return homeCache.get(terrain);
  const s = outpostSite(terrain), c = Math.cos(s.rot), sn = Math.sin(s.rot);
  const toW = (lx, lz) => ({ x: s.x + lx * c + lz * sn, z: s.z - lx * sn + lz * c });
  const R = rng(mixSeed(terrain.seed, 1717, 3));
  const out = [], a0 = R() * Math.PI * 2;
  const free = (lx, lz) => RESERVED.every((q) => Math.abs(lx - q.x) > q.hw + DEPOSIT_R + 1.2 || Math.abs(lz - q.z) > q.hd + DEPOSIT_R + 1.2)
    && Math.abs(lx - 1.2) + Math.abs(lz - 11.5) > 6                               // nicht auf den Startplatz
    && out.every((o) => Math.hypot(lx - o.lx, lz - o.lz) > 7.5);
  HOME_PLAN.forEach(([type, dist], k) => {
    for (let i = 0; i < 48; i++) {
      const a = a0 + k * 1.7 + i * 0.41, d = dist + (i % 3) * 0.8 * (k === 3 ? 2 : 1);
      const lx = Math.sin(a) * d, lz = Math.cos(a) * d;
      if (lz > 6 && Math.abs(lx) < 7) continue;                                      // vor der Veranda frei lassen
      if (!free(lx, lz)) continue;
      const w = toW(lx, lz);
      if (!okGround(terrain, w.x, w.z)) continue;
      out.push({ id: 'h' + k, type, x: w.x, z: w.z, rich: k === 0 ? 1.1 : 1, home: true, lx, lz });
      break;
    }
  });
  homeCache.set(terrain, out);
  return out;
}

/* ---------- Raster-Vorkommen ---------- */
const cellCache = new WeakMap();
function cellDeposit(terrain, ix, iz) {
  let m = cellCache.get(terrain);
  if (!m) { m = new Map(); cellCache.set(terrain, m); }
  const key = ix + ':' + iz;
  if (m.has(key)) return m.get(key);
  let dep = null;
  const R = rng(mixSeed(terrain.seed, 1717, ix, iz));
  if (R() < CHANCE && !terrain.profile.noGround) {
    const x = (ix + 0.15 + R() * 0.7) * CELL, z = (iz + 0.15 + R() * 0.7) * CELL;
    const set = SETS[terrain.profile.type] || SETS.gemaessigt;
    let sum = 0;
    for (const [, w] of Object.entries(set)) sum += w;
    let pick = R() * sum, type = 'eisen';
    for (const [t, w] of Object.entries(set)) { pick -= w; if (pick <= 0 && DEPOSIT_TYPES[t]) { type = t; break; } }
    const rich = 0.75 + R() * 0.6;
    let ok = Math.hypot(x, z) < LIMIT && okGround(terrain, x, z);
    if (ok && terrain.home) {
      const site = outpostSite(terrain);
      if (terrain.camp === 'hut' ? Math.hypot(x - site.x, z - site.z) < HOME_KEEP : inOutpost(terrain, { x, y: terrain.heightAt(x, z), z }, 8)) ok = false;
    }
    if (ok) dep = { id: key, type, x, z, rich };
  }
  m.set(key, dep);
  return dep;
}

/* Alle Vorkommen im Umkreis radius um (x, z) */
export function depositsNear(terrain, x, z, radius) {
  const out = homeDeposits(terrain).filter((d) => Math.hypot(d.x - x, d.z - z) < radius);
  if (Math.hypot(x, z) > LIMIT + radius) return out;
  const i0 = Math.floor((x - radius) / CELL), i1 = Math.floor((x + radius) / CELL);
  const j0 = Math.floor((z - radius) / CELL), j1 = Math.floor((z + radius) / CELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const d = cellDeposit(terrain, i, j);
    if (d && Math.hypot(d.x - x, d.z - z) < radius) out.push(d);
  }
  return out;
}
export const depositById = (terrain, id) => {
  if (id?.[0] === 'h') return homeDeposits(terrain).find((d) => d.id === id) || null;
  const [i, j] = String(id).split(':').map(Number);
  return Number.isFinite(i) && Number.isFinite(j) ? cellDeposit(terrain, i, j) : null;
};

/* Liegt die Welt-Position p auf einem Vorkommen? (für Bäume und Felsen; nur nahe dem Ankunftsort) */
export function inDeposit(terrain, p, margin = 0) {
  if (Math.abs(p.y) > 3000 || Math.hypot(p.x, p.z) > LIMIT + CELL) return false;
  for (const d of depositsNear(terrain, p.x, p.z, DEPOSIT_R + margin + 1)) if (Math.hypot(d.x - p.x, d.z - p.z) < DEPOSIT_R + margin) return true;
  return false;
}
export const richName = (k) => (k < 0.92 ? 'arm' : k < 1.15 ? 'mittel' : 'reich');

/* ---------- Darstellung ----------
   Je Vorkommen ein paar Felsen der passenden Erz-Art mit Planetenfarben, je Teil (Stein, Metall, Glanz) eine
   Instanz-Gruppe über alle Vorkommen in der Nähe. Kristalle und Schwefelkruste sind eigene Formen. */
const SHOW_R = 170, STEP = 35;
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3(), tmpE = new THREE.Euler();

function crystalGeo(seed) {
  // Kristallspitze: sechseckiges Prisma mit Spitze, leicht unregelmässig
  const R = rng(seed), g = new THREE.CylinderGeometry(0.11, 0.14, 1, 6, 1);
  g.translate(0, 0.5, 0);
  const tip = new THREE.ConeGeometry(0.11, 0.32, 6, 1); tip.translate(0, 1.16, 0);
  const p = tip.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (0.9 + R() * 0.2));
  const merged = new THREE.BufferGeometry();
  const a = g.toNonIndexed(), b = tip.toNonIndexed();
  const pos = new Float32Array(a.attributes.position.count * 3 + b.attributes.position.count * 3);
  pos.set(a.attributes.position.array, 0); pos.set(b.attributes.position.array, a.attributes.position.array.length);
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.computeVertexNormals();
  g.dispose(); tip.dispose(); a.dispose(); b.dispose();
  return merged;
}

/* rocks = Fels-System des Planeten (für preview), particles für Dampf (optional) */
export function createDepositScene(scene, terrain, rocks) {
  const group = new THREE.Group(); scene.add(group);
  const geoCache = new Map();          // 'art:variante' → [{ geo, mat }]
  const owned = [];                    // eigene Geometrien und Materialien zum Aufräumen
  const crystalMats = {};
  const crustMat = new THREE.MeshStandardMaterial({ color: 0xd8c040, roughness: 0.85, metalness: 0 });
  const ventMat = new THREE.MeshStandardMaterial({ color: 0x1c1712, roughness: 1, metalness: 0 });
  owned.push(crustMat, ventMat);
  let at = null, list = [], occupied = new Set(), meshes = [];
  const anchorPt = { x: 0, y: 0, z: 0 };

  function variant(key, v) {
    const k = key + ':' + v;
    if (geoCache.has(k)) return geoCache.get(k);
    let parts = [];
    if (rocks?.preview) {
      const g = rocks.preview(key, 40 + v);
      g.traverse((o) => { if (o.isMesh) { parts.push({ geo: o.geometry, mat: o.material }); owned.push(o.geometry); } });
    }
    geoCache.set(k, parts);
    return parts;
  }
  function crystalOf(type, v) {
    const k = 'cr:' + type + ':' + v;
    if (geoCache.has(k)) return geoCache.get(k);
    const T = DEPOSIT_TYPES[type];
    if (!crystalMats[type]) {
      crystalMats[type] = new THREE.MeshStandardMaterial({ color: T.crystal[0], emissive: T.crystal[1], emissiveIntensity: 0.9, roughness: 0.12, metalness: 0.1, envMapIntensity: 1.6 });
      owned.push(crystalMats[type]);
    }
    const geo = crystalGeo(mixSeed(terrain.seed, 1719, v, type.length)); owned.push(geo);
    const parts = [{ geo, mat: crystalMats[type] }];
    geoCache.set(k, parts);
    return parts;
  }
  let crustGeo = null, ventGeo = null;
  function crust() {
    if (!crustGeo) {
      crustGeo = new THREE.SphereGeometry(1, 14, 8); crustGeo.scale(1, 0.18, 1);
      const p = crustGeo.attributes.position, R = rng(77);
      for (let i = 0; i < p.count; i++) { const k = 0.85 + R() * 0.3; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
      crustGeo.computeVertexNormals();
      ventGeo = new THREE.CylinderGeometry(0.34, 0.5, 0.2, 14);
      owned.push(crustGeo, ventGeo);
    }
    return [{ geo: crustGeo, mat: crustMat }];
  }

  /* Teile eines Vorkommens: [{ parts, x, z (lokal zum Vorkommen), s, rot, sink, core }] */
  function layoutOf(d) {
    const T = DEPOSIT_TYPES[d.type], R = rng(mixSeed(terrain.seed, 1718, Math.round(d.x * 10), Math.round(d.z * 10)));
    const out = [];
    const n = 5 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + R() * 0.6, r = 1.7 + R() * 0.9;
      const big = i < 2;                                       // zwei grosse Erzfelsen geben der Ader Gestalt
      out.push({ parts: variant(T.rock, i % 3), x: Math.cos(a) * (r + (big ? 0.5 : 0)), z: Math.sin(a) * (r + (big ? 0.5 : 0)), s: big ? 1.0 + R() * 0.3 : 0.55 + R() * 0.5,
        rot: R() * 6.28, tilt: [R() * 0.3 - 0.15, R() * 0.3 - 0.15], sink: big ? 0.3 : 0.25, core: false });
    }
    // Mitte: flache Brocken und kleine Splitter (verschwinden unter einer Maschine)
    for (let i = 0; i < 4; i++) {
      const a = R() * 6.28, r = R() * 1.2;
      out.push({ parts: variant(T.rock, (i + 1) % 3), x: Math.cos(a) * r, z: Math.sin(a) * r, s: 0.3 + R() * 0.25, rot: R() * 6.28, sink: 0.2, core: true });
    }
    if (T.crystal) {
      for (let i = 0; i < 9; i++) {
        const a = R() * 6.28, r = 0.4 + R() * 2.2, s = 0.5 + R() * 0.9 * (r < 1.4 ? 1.3 : 0.8);
        out.push({ parts: crystalOf(d.type, i % 2), x: Math.cos(a) * r, z: Math.sin(a) * r, s, rot: R() * 6.28, tilt: [R() * 0.7 - 0.35, R() * 0.7 - 0.35], sink: 0.12, core: r < 1.6 });
      }
    }
    if (T.vent) {
      out.push({ parts: crust(), x: 0, z: 0, s: 2.1, rot: 0, sink: 0.12, core: true });
      out.push({ parts: [{ geo: ventGeo, mat: ventMat }], x: 0, z: 0, s: 1, rot: 0, sink: -0.02, core: true });
    }
    return out;
  }

  function rebuild(focus) {
    at = { x: focus.x, z: focus.z };
    for (const m of meshes) { group.remove(m); m.dispose(); }
    meshes = [];
    list = depositsNear(terrain, focus.x, focus.z, SHOW_R);
    if (!list.length) return;
    release(group);
    anchorPt.x = list[0].x; anchorPt.z = list[0].z; anchorPt.y = terrain.heightAt(anchorPt.x, anchorPt.z);
    anchor(group, anchorPt.x, anchorPt.y, anchorPt.z);
    const buckets = new Map();       // geo → { mat, mats: [] }
    for (const d of list) {
      const busy = occupied.has(d.id);
      for (const it of layoutOf(d)) {
        if (busy && it.core) continue;
        const wx = d.x + it.x, wz = d.z + it.z, h = terrain.heightAt(wx, wz);
        tmpP.set(wx - anchorPt.x, h - anchorPt.y - it.sink * it.s, wz - anchorPt.z);
        tmpE.set(it.tilt ? it.tilt[0] : 0, it.rot, it.tilt ? it.tilt[1] : 0);
        tmpQ.setFromEuler(tmpE);
        tmpS.setScalar(it.s);
        if (it.parts[0]?.geo === crustGeo) tmpS.set(it.s, 1, it.s);
        tmpM.compose(tmpP, tmpQ, tmpS);
        for (const p of it.parts) {
          if (!buckets.has(p.geo)) buckets.set(p.geo, { mat: p.mat, list: [] });
          buckets.get(p.geo).list.push(tmpM.clone());
        }
      }
    }
    for (const [geo, b] of buckets) {
      const m = new THREE.InstancedMesh(geo, b.mat, b.list.length);
      b.list.forEach((mx, i) => m.setMatrixAt(i, mx));
      m.castShadow = true; m.receiveShadow = true;
      m.computeBoundingSphere();
      group.add(m); meshes.push(m);
    }
  }

  return {
    /* gibt true zurück, wenn neu aufgebaut wurde (dann passen die Freiflächen fürs Gras nicht mehr) */
    update(focus) { if (!at || Math.hypot(focus.x - at.x, focus.z - at.z) > STEP) { rebuild(focus); return true; } return false; },
    /* Vorkommen, auf denen eine Maschine steht (Mitte ausblenden) */
    setOccupied(ids) {
      const next = new Set(ids);
      if (next.size === occupied.size && [...next].every((i) => occupied.has(i))) return;
      occupied = next;
      if (at) rebuild(at);
    },
    list: () => list,
    /* Gasquellen und Kristalle in der Nähe (für Dampf und Funkeln) */
    vents: () => list.filter((d) => DEPOSIT_TYPES[d.type].vent),
    isOccupied: (id) => occupied.has(id),
    dispose() {
      for (const m of meshes) m.dispose();
      scene.remove(group); release(group);
      owned.forEach((o) => o.dispose());
    },
  };
}
