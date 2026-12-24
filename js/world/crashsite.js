/* Absturzstelle (Prompt 18): wo auf dem Startplaneten Wrack, Spuren, Kristallfeld und Kristallhöhle liegen.
   Alles kommt aus dem Seed der Welt. Das Schiff kam über die Hütte geflogen: Drei Spuren (abgerissene Teile) liegen
   auf der Linie von der Hütte zum Wrack, das rund 390 m entfernt am Ende einer Furche steckt. Kristallfeld und Höhle
   liegen in Sichtweite des Wracks. Gesucht wird die Richtung mit dem flachsten, trockensten Boden.
   Hier steht nur die Lage und die Abfrage inCrash (dort wachsen keine Bäume und liegen keine Felsen, gefragt von
   vegetation.js und rocks.js). Gebaut wird die Szene in js/world/crash.js.
   Gilt nur für den Startplaneten (Hütte); dort ist „oben“ = +Y, darum reicht heightAt(x, z). */
import { rng, mixSeed } from '../core/rng.js';
import { outpostSite } from './outpost.js';
import { depositsNear } from './deposits.js';

export const WRECK_DIST = 390;                       // Hütte → Wrack (m)
const FURROW = 58;                                   // Länge der Furche vor dem Wrack (m)
const TRACES = [[120, 13, 5], [215, -11, 6.5], [303, 7, 6]];   // Spuren: Abstand auf der Linie, seitlich, freier Radius (m)
const FIELD_R = 13, CAVE_R = 15, WRECK_R = 11;       // freie Radien (m)

const cache = new WeakMap();

/* Lage aller Plätze oder null (kein Startplanet) */
export function crashSite(terrain) {
  if (!terrain || terrain.camp !== 'hut' || !terrain.home || terrain.profile.noGround) return null;
  if (cache.has(terrain)) return cache.get(terrain);
  const s = outpostSite(terrain), R = rng(mixSeed(terrain.seed, 1818, 1)), a0 = R() * Math.PI * 2;
  const h = (x, z) => terrain.heightAt(x, z);
  const wet = (x, z) => terrain.waterDepth({ x, y: h(x, z), z }) > 0.02;
  /* Kosten eines runden Platzes: Höhenunterschied, Wasser, Erzvorkommen im Weg */
  function cost(x, z, r, flat) {
    let hi = -1e9, lo = 1e9, c = 0;
    for (let i = 0; i < 9; i++) {
      const a = i * 0.785, k = i === 8 ? 0 : r, px = x + Math.cos(a) * k, pz = z + Math.sin(a) * k, y = h(px, pz);
      hi = Math.max(hi, y); lo = Math.min(lo, y);
      if (wet(px, pz)) c += 40;
    }
    c += Math.max(0, hi - lo - flat) * 6 + (hi - lo);
    if (depositsNear(terrain, x, z, r + 4).length) c += 30;
    return c;
  }
  const dirAt = (a) => ({ ux: Math.sin(a), uz: Math.cos(a), nx: Math.cos(a), nz: -Math.sin(a) });
  const point = (D, along, side) => ({ x: s.x + D.ux * along + D.nx * side, z: s.z + D.uz * along + D.nz * side });

  // 1. Richtung mit dem besten Boden für Wrack, Furche und Spuren
  let best = null;
  for (let k = 0; k < 30; k++) {
    const a = a0 + k / 30 * Math.PI * 2, D = dirAt(a);
    let c = k * 0.02;
    const W = point(D, WRECK_DIST, 0);
    c += cost(W.x, W.z, 9, 0.8) * 1.5;
    if (c < 60) for (const d of [20, 40]) { const f = point(D, WRECK_DIST - d, 0); c += cost(f.x, f.z, 5, 0.6) * 0.5; }
    if (c < 60) for (const [d, side, r] of TRACES) { const t = point(D, d, side); c += cost(t.x, t.z, r, 0.8) * 0.6; }
    if (!best || c < best.c) best = { c, a, D };
  }
  const { a, D } = best, wreck = point(D, WRECK_DIST, 0);

  // 2. Kristallfeld und Höhle in der Nähe des Wracks (nicht auf der Furche)
  function near(r, dMin, dMax, flat, avoid, salt) {
    let b = null;
    for (let k = 0; k < 40; k++) {
      const an = a + (k % 2 ? 1 : -1) * (0.45 + (k / 40) * 2.0) + salt, d = dMin + (dMax - dMin) * ((k * 0.618) % 1);
      const x = wreck.x + Math.sin(an) * d, z = wreck.z + Math.cos(an) * d;
      if (avoid.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + r + 6)) continue;
      const c = cost(x, z, r * 0.8, flat) + k * 0.02;
      if (!b || c < b.c) b = { x, z, c };
    }
    return b || { x: wreck.x + Math.sin(a) * dMax, z: wreck.z + Math.cos(a) * dMax, c: 99 };
  }
  const mid = point(D, WRECK_DIST - FURROW / 2, 0);
  const field = near(FIELD_R, 48, 82, 2.2, [{ ...wreck, r: WRECK_R }, { ...mid, r: FURROW / 2 }], 0);
  const cave = near(CAVE_R, 84, 128, 0.9, [{ ...wreck, r: WRECK_R }, { ...mid, r: FURROW / 2 }, { ...field, r: FIELD_R }], 0.2);

  const site = {
    a, ...D,
    wreck: { x: wreck.x, z: wreck.z, r: WRECK_R, rot: a + Math.PI + 0.12 },              // Bug zeigt in Flugrichtung
    furrow: { from: WRECK_DIST - FURROW, to: WRECK_DIST - 2, len: FURROW },
    traces: TRACES.map(([d, side, r], i) => ({ ...point(D, d, side), r, rot: a + [0.6, 2.3, -0.9][i] })),
    field: { x: field.x, z: field.z, r: FIELD_R },
    cave: { x: cave.x, z: cave.z, r: CAVE_R, rot: Math.atan2(wreck.x - cave.x, wreck.z - cave.z) },   // Eingang zum Wrack hin
    point: (along, side) => point(D, along, side),
  };
  site.spots = [site.wreck, site.field, site.cave, ...site.traces];
  site.reach = WRECK_DIST + 150;
  site.home = { x: s.x, z: s.z };
  cache.set(terrain, site);
  return site;
}

/* Liegt die Welt-Position p auf einem der Plätze oder in der Furche? */
export function inCrash(terrain, p, margin = 0) {
  if (terrain.camp !== 'hut' || !terrain.home || p.y < -3000) return false;
  const c = crashSite(terrain);
  if (!c || Math.hypot(p.x - c.home.x, p.z - c.home.z) > c.reach) return false;
  for (const q of c.spots) if (Math.hypot(p.x - q.x, p.z - q.z) < q.r + margin) return true;
  const dx = p.x - c.home.x, dz = p.z - c.home.z, along = dx * c.ux + dz * c.uz, side = dx * c.nx + dz * c.nz;
  return along > c.furrow.from - margin && along < c.furrow.to && Math.abs(side) < 4.5 + margin;
}
