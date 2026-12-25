/* Eine NPC-Figur aus ihrer Beschreibung bauen (Prompt 19a). buildNpc(dna) setzt Kopf, Frisur, Körper, Kleidung und Zubehör
   in ein gemeinsames Netz mit Gelenken: EIN Zeichenaufruf je Figur, ein Material für alle.
   dna = { species, fem, face, look, hair, muscle, fat, size (m), job, hat, seed } – wird in js/npc/cast.js ausgewürfelt.
   npcSteps  → volles Modell: { g (Gruppe, steht mit den Füssen auf 0), mesh, skeleton (Gelenke), fit (Masse), height, … }
   modelSteps → vereinfachte Netze { mid, far, skeleton, fit, … } für die Detailstufen (detail.js, js/npc/batch.js).
   Bewegt werden alle Stufen vom Mischer in js/npc/motion.js über dasselbe Skelett. */
import * as THREE from 'three';
import { rng, mixSeed } from '../../core/rng.js';
import { joints, weights, Mold, M, rgb, blend, ss, clamp } from './rig.js';
import { NpcSkeleton } from './skeleton.js';
import { front } from './sculpt.js';
import { SPECIES, tendril } from './species.js';
import { makeBody, hand, bareArm, neckSkin } from './body.js';
import { Tailor } from './clothes.js';
import { Gear } from './gear.js';
import { growHair } from './hair.js';
import { JOBS } from './jobs.js';
import { npcMaterial } from './material.js';
import { simplify, MID, FAR } from './detail.js';

/* Kopfbedeckungen: Name in der dna → Zubehör */
const HATS = {
  peaked: (g) => g.peaked({ col: 0x1b2b4d, band: 0x0d1424, trim: 0x58c8ff }),
  peakedP: (g) => g.peaked({ col: 0xe8e4d8, band: 0x2a2430, badge: 'wings', trim: 0xe0ac48 }),
  helmetP: (g) => g.helmet({ col: 0x16233f, trim: 0x3f8fd0, open: true }),
  helmet: (g, c) => g.helmet({ col: c.main([0x8a8478, 0xa88a50, 0x5a626c]), trim: 0xc8a050, glow: 0x6fe0ff }),
  headset: (g) => g.headset({ col: 0x2a2c30 }), headset2: (g, c) => g.headset({ col: c.pick([0xd8483a, 0xe8e4dc, 0x2a2c30]), mic: false }),
  pillbox: (g, c) => g.pillbox({ col: c.main([0x1f6f86, 0x28567c, 0x7a2f4c]), trim: 0xe8b25a }),
  hard: (g, c) => g.hard({ col: c.pick([0xf2b81e, 0xf0eee6, 0xe8622a]), lamp: c.r < 0.5 }),
  turban: (g, c) => { const [a, b] = c.main([[0xb0742c, 0xe6c06a], [0x2e4a6a, 0xd8c8a0], [0xc07a34, 0x7a2f3c], [0x274a4c, 0xe0b060]]); g.turban({ col: a, col2: b, gem: c.pick([0x2ad0a0, 0xd0304a]) }); },
  brimHat: (g, c) => g.brimHat({ col: c.pick([0x5a3c24, 0x3a3432, 0x7a6244]), band: 0x1f1610 }),
  beanie: (g, c) => g.beanie({ col: c.pick([0xb0483a, 0x3a6a8a, 0xd09a3a, 0x4a5a44]) }),
  diadem: (g, c) => { const [a, b] = c.main([[0xe03a7a, 0xffc04a], [0x2ab0c8, 0xf05aa8], [0x7a3ad8, 0x4ae0d0], [0xe8a02a, 0xe0403a], [0x2a8a5a, 0xf0d050]]); g.diadem({ col: a, feather: b, gem: b }); },
  earpiece: (g) => g.earpiece(),
};
/* Berufe mit weiter Kleidung: So weit stehen die Arme ab (rad) */
const WIDE = { haendler: 0.1, tanz: 0.05, wache: 0.09, barkeeper: 0.02 };
/* Gerät in der Hand → Haltung */
const HOLD = { phone: 'read', tablet: 'tablet', clipboard: 'tablet', staff: 'staff', glass: 'serve' };
/* Frisuren, die unter keine Kopfbedeckung passen → flache Fassung */
const FLAT = { afro: 'stoppeln', locken: 'stoppeln', tolle: 'kurz', iro: 'stoppeln', dutt: 'zopf', flechten: 'zopf', pony: 'bob' };
/* Kopfbedeckungen, unter denen Haare, Kämme und Ranken flach liegen müssen */
const COVERS = new Set(['peaked', 'peakedP', 'helmetP', 'helmet', 'pillbox', 'hard', 'turban', 'brimHat', 'beanie']);

const run = (s) => { for (;;) { const r = s.next(); if (r.done) return r.value; } };
export const buildNpc = (dna) => run(npcSteps(dna)), buildModel = (dna) => run(modelSteps(dna));

/* Volles Modell für die Nähe (eigenes Netz). skeleton: vorhandenes Skelett weiterbenutzen */
export function* npcSteps(dna, skeleton = null) {
  const o = yield* moldSteps(dna), geo = o.m.geometry(), sk = skeleton || new NpcSkeleton(o.R), mesh = new THREE.SkinnedMesh(geo, npcMaterial()), root = new THREE.Group();
  mesh.bindMode = THREE.DetachedBindMode; mesh.bind(sk, new THREE.Matrix4()); mesh.castShadow = mesh.receiveShadow = true;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.85, 0), 1.45); mesh.boundingSphere = geo.boundingSphere.clone();     // feste Hülle für jede Haltung
  root.add(mesh); root.scale.setScalar(o.info.scale); root.name = 'npc-' + dna.species + '-' + dna.job;
  return { ...o.info, g: root, mesh, skeleton: sk, stats: { ecken: o.m.count, dreiecke: o.m.idx.length / 3 }, dispose() { geo.dispose(); if (!skeleton) sk.dispose(); } };
}
/* Einfachere Netze für mittlere und weite Entfernung, dazu Skelett und Masse. Damit beginnt jede Figur. */
export function* modelSteps(dna) {
  const o = yield* moldSteps(dna); yield;
  const mid = yield* simplify(o.m, MID); yield;
  const far = yield* simplify(o.m, FAR);
  return { ...o.info, skeleton: new NpcSkeleton(o.R), mid, far };
}

/* Bauen in Schritten (Generator): jedes `yield` ist eine gute Stelle für eine Pause */
function* moldSteps(dna) {
  const sp = SPECIES[dna.species], job = JOBS[dna.job] || JOBS.zivil, rand = rng(mixSeed(dna.seed, 23)), human = dna.species === 'mensch', fem = dna.fem ?? 0;
  const pick = (l, q = rand()) => l[Math.min(l.length - 1, Math.floor(q * l.length))];
  const S = sp.shape({ ...dna.face, fem }), k = sp.rig.headScale || 1, covers = COVERS.has(dna.hat);
  const B = makeBody({ ...sp.body, fem, muscle: Math.max(sp.body.muscle || 0, dna.muscle || 0), fat: (sp.body.fat || 0) + (dna.fat || 0), sw: sp.body.sw ?? undefined });
  const R = joints({ ...sp.rig, shoulder: B.sw, headScale: k, face: S }), W = weights(R), m = new Mold(); m.fine = dna.fine ?? 1; m.todo = [];
  const at = R.head, put = (p) => [p[0] * k + at[0], p[1] * k + at[1], p[2] * k + at[2]], hs = rng((dna.seed ^ 0x5bd1) >>> 0);
  const look = { ...dna.look, hat: covers, helm: dna.hat === 'helmet' || dna.hat === 'helmetP', seed: (dna.seed % 97) * 0.37 };
  sp.head(m, S, W, at, k, look); yield* m.drain();
  if (human && dna.hair) { growHair(m, S, W, at, k, { ...dna.hair, style: covers ? (fem < 0.5 && FLAT[dna.hair.style] ? 'stoppeln' : FLAT[dna.hair.style] || dna.hair.style) : dna.hair.style, fem, hat: covers }, hs); yield* m.drain(); }
  // Haut der Arme und Hände: Menschen einfarbig, Völker mit Verlauf
  const base = human ? rgb(look.skin) : rgb(look.skin[0]), light = human ? base : rgb(look.skin[1]), skinM = sp.skinM || M.skin, armCol = human ? base : (p) => blend(base, light, 0.5 * ss(0.02, -0.03, p[2]) * ss(0.92, 1.12, p[1]));
  const gloved = dna.job === 'arbeiter' ? 0xb8842c : dna.job === 'wache' ? 0x2a1a10 : dna.job === 'kabine' && dna.seed % 3 === 0 ? 0xf0ece4 : null;
  m.both(() => hand(m, B, W, { ...sp.hand, web: sp.hand.web && gloved == null ? blend(base, light, 0.6) : 0, claw: gloved == null ? sp.hand.claw : 0, col: gloved ?? sp.handCol ?? (sp.handSkin != null ? look.skin[sp.handSkin] : base), m: gloved != null ? M.leather : sp.handM || skinM, glove: gloved != null ? 0.0022 : 0 }));
  const T = new Tailor(m, B, W, R), H = sp.hat, g = new Gear({ m, S, H, put, k, B, R, W, T }); T.small = !S.ear;
  const c = { r: rand(), r2: rand(), r3: rand(), pick, fem, sp, dna, neck: () => neckSkin(m, B, W, { col: human ? base : (p) => blend(base, light, ss(0.0, 0.06, p[2]) * 0.85), m: skinM, y0: 1.38 }), skin: () => m.both(() => bareArm(m, B, W, { y1: 1.32, col: armCol, m: skinM })), main: (l) => l[dna.seed % l.length] };
  /* Aufrufe an Schneiderei, Zubehör und Netz erst sammeln, dann einzeln ausführen: So verteilt sich der Bau einer Figur
     auf mehrere Bilder, ohne dass das Spiel ruckelt. Während der Ausführung gehen Aufrufe direkt durch. */
  const hatRand = rng((dna.seed ^ 0x1f3d) >>> 0); const q = []; q.run = false; const wrap = (o) => { const h = { get(t, n) { const f = t[n]; if (n === 'm' && !q.run) return mq; if (typeof f !== 'function' || q.run || n === 'onBelt' || n === 'grip') return f; return (...a) => { q.push(() => f.apply(t, a)); return p; }; } }, p = new Proxy(o, h); return p; }, mq = wrap(m);
  job.wear(wrap(g), wrap(T), c); q.run = true; for (const f of q) { f(); yield* m.drain(); }
  if (dna.hat && HATS[dna.hat]) HATS[dna.hat](g, { ...c, r: hatRand(), pick: (l) => pick(l, hatRand()) });
  // Geräte für den Tagesablauf (20a): erst sichtbar, wenn sie gebraucht werden
  for (const x of dna.extra || []) if (!g.held.gear[x]) { if (x === 'glass') g.glass('R', { extra: true, col: pick([0xff8a3a, 0x4ad0ff, 0xc86aff, 0x8aff6a], hatRand()) }); else if (x === 'phone') g.phone('R', { extra: true }); else if (x === 'box') g.cargo(pick([0x4f6b5a, 0x5a6470, 0x8a5a34], hatRand())); }
  if (sp.tail && dna.job !== 'wache') tendril(m, [[0, 0.99, -0.1], [0, 0.93, -0.2], [0, 0.78, -0.3], [0, 0.66, -0.42], [0.02, 0.7, -0.54], [0.05, 0.8, -0.58]], (v) => 0.02 + 0.062 * Math.sin(Math.min(1, v * 0.9 + 0.12) * Math.PI) ** 0.8 * (v > 0.98 ? 0.2 : 1), { w: 'hips', m: M.fur, col: (p, u, v) => (v > 0.8 ? light : v > 0.7 ? rgb(look.skin[2]) : base), seg: 14, k: 4 });
  yield* m.drain();

  const top = at[1] + (S.top + 0.004) * k, scale = (dna.size || 1.75) / top;
  return { m, R, info: {
    dna, scale, height: dna.size, eyeY: (at[1] + S.eye[1] * k) * scale, name: sp.name, job: job.name, item: g.held.item || null, gear: g.held.gear,
    /* Haltung der Arme (Teil-Bewegung in js/npc/moves.js), passend zum Gerät in der Hand */
    pose: HOLD[g.held.item] || job.pose || (!g.held.item && c.r3 > 0.6 && dna.job !== 'wache' ? (c.r3 > 0.8 ? 'crossed' : 'akimbo') : null),
    /* Masse für die Bewegungen: Schultern, Bauch, wo Ohr und Mund sind, wie weit die Arme abstehen */
    fit: {
      fem, sw: B.sw, heavy: clamp(B.fat + 0.4 * B.muscle, 0, 1.2), age: dna.face.age || 0, belly: 0.075 * B.fat + (WIDE[dna.job] ? 0.02 : 0), armOut: 0.09 * B.fat + 0.05 * B.muscle + (WIDE[dna.job] || 0),
      ear: H.w * k + 0.028, earY: at[1] + (S.ear ? S.ear[1] : S.eye[1] - 0.005) * k, mouthY: at[1] + S.mouthY * k, mouthZ: at[2] + front(S.f, 0, S.mouthY) * k, lid: (S.E.up + S.E.low) * 0.92,
    },
  } };
}
