/* Zusammenfassen der feststehenden Teile einer Basis (Prompt 17c): Jedes Gebäude besteht aus gut einem Dutzend
   Formen, eine je Material. Bei 30 Gebäuden wären das über 400 Zeichenaufrufe und im Schatten nochmals so viele.
   Hier werden alle Formen mit gleichem Material zu einer einzigen verschmolzen.

   Das läuft häppchenweise im Hintergrund (höchstens SLICE ms je Bild), sobald eine Weile nichts mehr gebaut wurde.
   Bis dahin zeichnet jedes Gebäude sich selbst. Wird eines entfernt oder ausgebaut, verschwindet nur sein Abschnitt
   aus den grossen Formen; der Rest bleibt stehen, bis neu zusammengefasst ist. */
import * as THREE from 'three';
import { anchor, release } from '../core/origin.js';

const SLICE = 2.5, CALM = 1.2;                         // ms je Bild · s Ruhe nach dem letzten Umbau
const MIN = 2;                                         // lohnt sich erst ab zwei Formen mit gleichem Material
const keyOf = (m) => m.material.uuid + (m.castShadow ? 's' : '');

/* items = Map u → { rec, mesh (Gruppe mit den Formen), site, anim } aus js/world/base.js */
export function createBatcher(scene, items) {
  const parts = new Map();                             // Material → { mesh, ranges: Map(u → [Anfang, Anzahl]) }
  let dirty = false, calm = 0, job = null;

  function dropPart(key) {
    const p = parts.get(key);
    if (!p) return;
    scene.remove(p.mesh); release(p.mesh); p.mesh.geometry.dispose(); parts.delete(key);
  }

  /* Eine Runde: je Material sammeln, umrechnen, tauschen. yield gibt die Zeit ans Spiel zurück. */
  function* rebuild() {
    const groups = new Map();
    let ox = 0, oy = 0, oz = 0, n = 0;
    for (const it of items.values()) {
      ox += it.rec.x; oy += it.site.floor; oz += it.rec.z; n++;
      for (const m of it.mesh.children) { const k = keyOf(m); if (!groups.has(k)) groups.set(k, []); groups.get(k).push([it, m]); }
    }
    for (const key of [...parts.keys()]) if (!(groups.get(key)?.length >= MIN)) { groups.get(key)?.forEach(([, m]) => { m.visible = true; }); dropPart(key); }
    if (!n) return;
    ox /= n; oy /= n; oz /= n;
    for (const [key, list] of groups) {
      const old = parts.get(key);
      if (list.length < MIN) continue;
      if (old && !old.holes && old.ranges.size === list.length && list.every(([it]) => old.ranges.has(it.rec.u))) continue;   // unverändert
      let nv = 0, ni = 0;
      for (const [, m] of list) { const g = m.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), I = new Uint32Array(ni), K = list[0][1].geometry.attributes.color ? new Float32Array(nv * 3) : null, ranges = new Map();
      let v = 0, i = 0;
      for (const [it, m] of list) {
        const g = m.geometry, p = g.attributes.position.array, q = g.attributes.normal.array, count = g.attributes.position.count;
        const c = Math.cos(it.rec.r), s = Math.sin(it.rec.r), dx = it.rec.x - ox, dy = it.site.floor - oy, dz = it.rec.z - oz;
        for (let a = 0, b = v * 3; a < count * 3; a += 3, b += 3) {
          P[b] = p[a] * c + p[a + 2] * s + dx; P[b + 1] = p[a + 1] + dy; P[b + 2] = -p[a] * s + p[a + 2] * c + dz;
          N[b] = q[a] * c + q[a + 2] * s; N[b + 1] = q[a + 1]; N[b + 2] = -q[a] * s + q[a + 2] * c;
        }
        U.set(g.attributes.uv.array, v * 2);
        if (K) K.set(g.attributes.color.array, v * 3);
        const ix = g.index?.array, len = ix ? ix.length : count;
        for (let a = 0; a < len; a++) I[i + a] = (ix ? ix[a] : a) + v;
        ranges.set(it.rec.u, [i, len]);
        v += count; i += len;
        yield;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      if (K) geo.setAttribute('color', new THREE.BufferAttribute(K, 3));
      geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, list[0][1].material);
      mesh.castShadow = list[0][1].castShadow; mesh.receiveShadow = true; mesh.name = 'Basis zusammengefasst';
      dropPart(key);
      scene.add(mesh); anchor(mesh, ox, oy, oz); mesh.updateMatrixWorld();
      parts.set(key, { mesh, ranges, holes: false });
      for (const [, m] of list) { m.visible = false; m.geometry.dispose(); }      // nur den Platz auf der Grafikkarte freigeben
      yield true;                                                                 // höchstens ein Material je Bild hochladen
    }
  }

  return {
    /* Ein Gebäude kam dazu, wurde neu gebaut oder entfernt: seinen Abschnitt ausblenden, später neu zusammenfassen */
    change(u) {
      for (const p of parts.values()) {
        const r = p.ranges.get(u);
        if (!r) continue;
        const ix = p.mesh.geometry.index;
        ix.array.fill(ix.array[r[0]], r[0], r[0] + r[1]); ix.addUpdateRange(r[0], r[1]); ix.needsUpdate = true;
        p.ranges.delete(u); p.holes = true;
      }
      dirty = true; calm = 0; job = null;
    },
    tick(dt) {
      if (!dirty && !job) return;
      if (!job) {
        calm += dt;
        if (calm < CALM) return;
        for (const it of items.values()) if (it.anim) return;
        job = rebuild(); dirty = false;
      }
      const end = performance.now() + SLICE;
      do { const s = job.next(); if (s.done) { job = null; return; } if (s.value) return; } while (performance.now() < end);
    },
    stats: () => ({ parts: parts.size, dirty, busy: !!job }),
    dispose() { for (const k of [...parts.keys()]) dropPart(k); job = null; dirty = false; },
  };
}
