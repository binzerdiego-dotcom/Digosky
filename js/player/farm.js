/* Felder, Gewächshäuser und Erntemaschinen (Prompt 17c): rechnet Wachstum und Ernte. Aufgerufen im Takt aus
   js/player/base.js (simBase), für jede Basis, auch in Abwesenheit.

   Feld und Gewächshaus: crop (Pflanze aus js/player/crops.js), g (Wachstum 0..1, 1 = reif), feed (Dünger benutzen),
   fed (diese Saat ist gedüngt). Nach der Ernte wird von selbst neu gesät. Reifes wartet, bis geerntet wird.
   Erntemaschine: job (Nummer des Felds, zu dem der Gleiter unterwegs ist, oder null), k (Sekunden seit dem Start),
   load (was der Gleiter trägt), buf (Behälter an der Station, geht wie bei den Bohrern ins Lager). */
import { bus } from '../core/bus.js';
import { RESOURCES } from '../world/resources.js';
import { BUILDINGS, tierOf } from './buildings.js';
import { CROPS, FEED, cropsFor } from './crops.js';
import { speedMod, gainMod, powerOf } from './upgrades.js';

export const isCrop = (r) => BUILDINGS[r.t].machine === 'crop';
export const isHarvester = (r) => BUILDINGS[r.t].machine === 'harvest';
const sum = (o) => { let n = 0; for (const k in o) n += o[k]; return n; };

export function farmSetup(t) {
  return BUILDINGS[t].machine === 'crop' ? { crop: 'beeren', g: 0, feed: true, fed: false } : { job: null, k: 0, load: {}, buf: {} };
}
/* gespeicherte Felder prüfen; p = Ernte im Gewächshaus aus Spielständen vor 4.33 */
export function farmRestore(r) {
  if (BUILDINGS[r.t].machine === 'crop') {
    const crop = cropsFor(BUILDINGS[r.t].house).includes(r.crop) ? r.crop : 'beeren';
    const old = r.p ? Math.min(1, (+r.p.n || 0) / 12) : 0;
    return { crop, g: Math.max(0, Math.min(1, Number.isFinite(+r.g) ? +r.g : old)), feed: r.feed !== false, fed: !!r.fed };
  }
  const ints = (o) => { const out = {}; for (const [id, n] of Object.entries(o || {})) if (RESOURCES[id] && +n >= 1) out[id] = Math.floor(+n); return out; };
  return { job: Number.isInteger(r.job) ? r.job : null, k: Math.max(0, +r.k || 0), load: ints(r.load), buf: ints(r.buf), tx: Math.max(0, Math.min(60, +r.tx || 0)) };
}

/* Sekunden bis zur Reife und Stück je Ernte (mit Stufe, Modulen und Dünger) */
export const growTime = (r, crop = r.crop) => CROPS[crop].time / ((tierOf(r.t, r.tier).speed || 1) * speedMod(r));
export const cropAmount = (r, crop = r.crop, fed = r.fed) => Math.max(1, Math.round(CROPS[crop].n * (tierOf(r.t, r.tier).gain || 1) * gainMod(r) * (fed ? FEED.gain : 1)));
export const isRipe = (r) => r.g >= 1;
/* Neu säen; nimmt Dünger aus dem Lager, wenn welcher da ist */
export function sow(r, store, log) {
  r.g = 0; r.fed = false;
  if (r.feed && store?.[FEED.id] > 0) { r.fed = true; if (!--store[FEED.id]) delete store[FEED.id]; if (log) log.used[FEED.id] = (log.used[FEED.id] || 0) + 1; }
}
/* Ein Feld step Sekunden wachsen lassen (ok = Strom da und eingeschaltet) */
export function runCrop(r, step, ok) {
  if (r.g < 1 && (ok || !powerOf(r))) r.g = Math.min(1, r.g + step / growTime(r));
}
export function cropState(r, on) {
  const need = powerOf(r) < 0;
  if (r.g >= 1) return { run: false, lamp: 'full', fill: 1, why: 'Reif zur Ernte' };
  if (need && !on.ok) return { run: false, lamp: on.lamp, fill: r.g, why: on.why };
  return { run: true, lamp: 'ok', fill: r.g, why: `Wächst · noch ${left((1 - r.g) * growTime(r))}` };
}
export const left = (s) => (s >= 90 ? `${Math.round(s / 60)} min` : `${Math.max(1, Math.ceil(s))} s`);

/* ---------- Erntemaschine ---------- */
/* Zeitplan eines Einsatzes zu einem Feld in d Metern: hin (fly), über dem Feld ernten (cut), zurück */
export function harvestPlan(r, d) {
  const T = tierOf(r.t, r.tier), v = speedMod(r), fly = (d / T.fly + 1.6) / v, cut = T.cut / v;
  return { fly, cut, all: 2 * fly + cut };
}
export const rangeOf = (r) => tierOf(r.t, r.tier).range;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const room = (r) => (tierOf(r.t, r.tier).hopper || 0) - sum(r.buf);
const harvestOf = (r, f) => Math.max(1, Math.round(cropAmount(f) * gainMod(r)));
/* Felder in Reichweite einer Erntemaschine */
export const fieldsOf = (r, list) => list.filter((f) => isCrop(f) && dist(r, f) <= rangeOf(r));
function nextField(r, list) {
  let best = null, bd = 1e9;
  for (const f of list) {
    if (!isCrop(f) || f.g < 1) continue;
    const d = dist(r, f);
    if (d > rangeOf(r) || d >= bd || harvestOf(r, f) > Math.max(room(r), sum(r.buf) ? 0 : 1e9)) continue;
    if (list.some((o) => o !== r && isHarvester(o) && o.job === f.u && !sum(o.load))) continue;
    best = f; bd = d;
  }
  return best;
}
/* Eine Erntemaschine step Sekunden arbeiten lassen. ok = false: ein begonnener Einsatz geht zu Ende. */
export function runHarvester(r, b, step, ok, log) {
  let t = step;
  for (let guard = 0; t > 1e-6 && guard < 12; guard++) {
    if (r.job === null) {
      const f = ok ? nextField(r, b.list) : null;
      if (!f) return;
      r.job = f.u; r.k = 0;
    }
    const f = b.list.find((q) => q.u === r.job), P = harvestPlan(r, f ? dist(r, f) : 0), done = P.fly + P.cut;
    const before = r.k;
    r.k = Math.min(P.all, r.k + t); t -= r.k - before;
    if (before < done && r.k >= done && f && isCrop(f) && f.g >= 1) {
      const n = harvestOf(r, f);
      r.load = { [f.crop]: n };
      if (log) { log.made[f.crop] = (log.made[f.crop] || 0) + n; log.harvests++; } else bus.emit('base', { kind: 'harvest', t: f.t, n, auto: true });
      sow(f, b.store, log);
    }
    if (r.k >= P.all - 1e-6) {
      for (const [id, n] of Object.entries(r.load)) r.buf[id] = (r.buf[id] || 0) + n;
      r.load = {}; r.job = null; r.k = 0;
    }
  }
}
export function harvesterState(r, b, on) {
  const T = tierOf(r.t, r.tier), fill = sum(r.buf) / T.hopper;
  if (r.job !== null) {
    const f = b.list.find((q) => q.u === r.job), P = harvestPlan(r, f ? dist(r, f) : 0);
    return { run: true, lamp: 'ok', fill, why: r.k < P.fly ? 'Fliegt zum Feld' : r.k < P.fly + P.cut ? `Erntet ${f ? RESOURCES[f.crop].name : ''}` : 'Bringt die Ernte' };
  }
  if (!on.ok) return { run: false, lamp: on.lamp, fill, why: on.why };
  const near = fieldsOf(r, b.list);
  if (!near.length) return { run: false, lamp: 'full', fill, why: `Kein Feld in Reichweite (${T.range} m)` };
  if (near.some((f) => f.g >= 1) && fill > 0.5) return { run: false, lamp: 'full', fill, why: 'Behälter voll · Lager voll?' };
  return { run: true, lamp: 'ok', fill, why: `Wartet auf reife Pflanzen · ${near.length} ${near.length > 1 ? 'Felder' : 'Feld'} in Reichweite` };
}
