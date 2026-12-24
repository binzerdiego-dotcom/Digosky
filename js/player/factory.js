/* Fabriken und Handel (Prompt 17b): rechnet Schmelze, Raffinerie, Montagehalle, Kristall-Veredler und das
   Handelsterminal. Aufgerufen im Sekundentakt aus js/player/base.js (simBase), für jede Basis, auch auf anderen Planeten.

   Fabrik-Eintrag: rcp ('auto' oder Ware), job (Ware, an der gearbeitet wird, oder null), k (Sekunden daran).
   Zutaten gehen beim Start eines Durchgangs aus dem Lager, die Ware kommt am Ende hinein.
   „Automatisch“ nimmt die Ware, von der am wenigsten im Lager liegt und für die alles da ist.
   Terminal-Eintrag: tx (Sekunden im Flug-Takt der Fracht-Drohne), sell { ware: bleibt im Lager }, got (Münzen bisher).

   Damit kein Rohstoff das Lager verstopft, darf in einer Basis mit Fabriken oder Terminal jede Ware nur einen Teil
   des Lagers füllen: Lager geteilt durch (Anzahl Arten + 1), höchstens die Hälfte (shareOf). So bleibt immer Platz
   für die nächste Art, und die Kette kommt nie zum Stehen. */
import { RESOURCES, PRICE } from '../world/resources.js';
import { BUILDINGS, tierOf } from './buildings.js';
import { RECIPES, recipesOf, sellsByDefault, SELL_KEEP, FLIGHT } from './recipes.js';

const nameOf = (id) => RESOURCES[id].name;
export const isFactory = (r) => BUILDINGS[r.t].machine === 'factory';
export const isTrade = (r) => BUILDINGS[r.t].machine === 'trade';
/* Förder-Maschine aus 17a (Bohrer, Pumpe, Sammler)? */
export const isMiner = (r) => !!BUILDINGS[r.t].machine && !isFactory(r) && !isTrade(r);

/* Felder einer neuen Fabrik bzw. eines neuen Terminals */
export function factorySetup(t) {
  if (BUILDINGS[t].machine === 'factory') return { rcp: 'auto', job: null, k: 0 };
  const sell = {};
  for (const id of Object.keys(PRICE)) if (sellsByDefault(id)) sell[id] = SELL_KEEP;
  return { tx: 0, sell, got: 0 };
}
/* gespeicherte Felder prüfen */
export function factoryRestore(r) {
  if (BUILDINGS[r.t].machine === 'factory') {
    const own = recipesOf(r.t);
    return { rcp: own.includes(r.rcp) ? r.rcp : 'auto', job: own.includes(r.job) ? r.job : null, k: Math.max(0, +r.k || 0) };
  }
  const sell = {};
  for (const [id, n] of Object.entries(r.sell || {})) if (PRICE[id] && Number.isFinite(+n)) sell[id] = Math.max(0, Math.floor(+n));
  return { tx: Math.max(0, +r.tx || 0), sell, got: Math.max(0, Math.floor(+r.got || 0)) };
}

const SPARE = 8;          // so viel Platz über der behaltenen Menge, damit immer etwas zum Verkaufen nachkommt
/* So viel darf von einer Ware ins Lager (cap = Platz im Lager). Soll das Terminal von einer Ware mehr behalten,
   als ihr Anteil gross ist, bekommt sie mehr Platz (zusammen höchstens das halbe Lager), die anderen teilen sich den Rest. */
export function shareOf(b, cap, id) {
  if (!cap || !b.list.some((r) => isFactory(r) || isTrade(r))) return cap;
  const kinds = Object.keys(b.store || {}), part = (room, n) => Math.max(12, Math.floor(room / Math.max(2, n + 1)));
  const even = part(cap, kinds.length), wish = {};
  let sum = 0;
  for (const r of b.list) {
    if (!isTrade(r)) continue;
    for (const [k, keep] of Object.entries(r.sell || {})) if (keep + SPARE > even && b.store?.[k]) wish[k] = Math.max(wish[k] || 0, keep + SPARE);
  }
  for (const k in wish) sum += wish[k];
  if (!sum) return even;
  const fit = Math.min(1, cap / 2 / sum);
  if (id in wish) return Math.max(even, Math.floor(wish[id] * fit));
  return part(cap - sum * fit, kinds.length - Object.keys(wish).length);
}
const lacking = (id, store) => Object.entries(RECIPES[id].in).filter(([k, n]) => (store[k] || 0) < n).map(([k]) => k);

/* Nächste Ware einer Fabrik: { id } oder { why } */
function nextJob(r, store, share) {
  if (r.rcp !== 'auto') {
    if ((store[r.rcp] || 0) >= share(r.rcp)) return { why: `Genug ${nameOf(r.rcp)} im Lager` };
    const miss = lacking(r.rcp, store);
    return miss.length ? { why: 'Wartet auf ' + miss.map(nameOf).join(' und ') } : { id: r.rcp };
  }
  let best = null, ready = false;
  for (const id of recipesOf(r.t)) {
    if (RECIPES[id].manual || lacking(id, store).length) continue;
    ready = true;
    const n = store[id] || 0;
    if (n < share(id) && (!best || n < best.n)) best = { id, n };
  }
  return best || { why: ready ? 'Genug im Lager' : 'Wartet auf Zutaten' };
}

/* Eine Fabrik step Sekunden arbeiten lassen */
export function runFactory(r, b, cap, step) {
  const store = b.store, T = tierOf(r.t, r.tier);
  let left = step * (T.speed || 1);
  for (let guard = 0; left > 0 && guard < 20; guard++) {
    if (!r.job) {
      const next = nextJob(r, store, (id) => shareOf(b, cap, id));
      if (!next.id) { r.wait = next.why; return; }
      r.wait = ''; r.job = next.id; r.k = 0;
      for (const [k, n] of Object.entries(RECIPES[next.id].in)) { store[k] -= n; if (!store[k]) delete store[k]; }
    }
    const R = RECIPES[r.job], use = Math.min(left, R.time - r.k);
    r.k += use; left -= use;
    if (r.k >= R.time - 1e-6) { store[r.job] = (store[r.job] || 0) + R.n; r.job = null; r.k = 0; }
  }
}
/* Zustand einer Fabrik für Lampe, Bewegung und Text */
export function factoryState(r, on) {
  if (!on.ok) return { run: false, lamp: on.lamp, fill: 0, why: on.why };
  if (r.job) return { run: true, lamp: 'ok', fill: 0, why: `Stellt her: ${nameOf(r.job)}` };
  return { run: false, lamp: 'full', fill: 0, why: r.wait || 'Wartet auf Zutaten' };
}
/* Arbeit einer Fabrik abbrechen: die Zutaten gehen zurück ins Lager */
export function cancelJob(r, b) {
  if (!r.job) return;
  for (const [k, n] of Object.entries(RECIPES[r.job].in)) b.store[k] = (b.store[k] || 0) + n;
  r.job = null; r.k = 0;
}

/* Was das Terminal jetzt verkaufen könnte: teuerste Ware zuerst, höchstens load Stück. Ist das Lager zu klein für die
   Menge, die liegen bleiben soll, bleibt so viel liegen, wie hineinpasst. */
export function saleList(r, b, cap) {
  const store = b.store || {};
  let room = tierOf(r.t, r.tier).load;
  const out = [];
  for (const id of Object.keys(r.sell || {}).sort((a, c) => PRICE[c] - PRICE[a])) {
    if (!store[id]) continue;
    const n = Math.min(room, store[id] - Math.min(r.sell[id], Math.max(0, shareOf(b, cap, id) - SPARE / 2)));
    if (n > 0) { out.push([id, n]); room -= n; }
  }
  return out;
}
/* Terminal step Sekunden arbeiten lassen. Die Drohne wartet auf dem Landefeld, bis Ware da ist. Gibt die Münzen
   zurück. off = ohne Strom oder ausgeschaltet: ein begonnener Flug geht zu Ende, ein neuer beginnt nicht. */
export function runTrade(r, b, cap, step, off) {
  const every = tierOf(r.t, r.tier).every, land = FLIGHT.land * every, load = FLIGHT.load * every, stay = 0.95 * every;
  let coins = 0, left = step;
  for (let guard = 0; left > 1e-6 && guard < 20; guard++) {
    const at = r.tx % every;
    if (off && (at >= stay || (at >= land && at < load))) { r.tx = at; break; }
    if (at < load) {
      const go = Math.min(left, load - at);
      r.tx = at + go; left -= go;
      if (r.tx < load - 1e-6) break;
      const list = off ? [] : saleList(r, b, cap);
      if (!list.length) { r.tx = load - 1e-3; break; }
      for (const [id, n] of list) { coins += n * PRICE[id]; b.store[id] -= n; if (!b.store[id]) delete b.store[id]; }
      r.tx = load + 1e-3;
    } else { const go = Math.min(left, every - at + 1e-3); r.tx = at + go; left -= go; if (r.tx >= every) r.tx -= every; }
  }
  r.got = (r.got || 0) + coins;
  return coins;
}
export function tradeState(r, b, cap, on) {
  if (!on.ok) return { run: false, lamp: on.lamp, fill: 0, why: on.why };
  const every = tierOf(r.t, r.tier).every, ph = r.tx / every, list = saleList(r, b, cap);
  const why = ph < FLIGHT.land ? 'Fracht-Drohne landet' : ph >= FLIGHT.start ? 'Fracht-Drohne ist unterwegs' : ph >= FLIGHT.load ? 'Fracht-Drohne startet'
    : list.length ? `Lädt ${list.reduce((a, [, n]) => a + n, 0)} Stück` : 'Wartet auf Ware';
  return { run: true, lamp: list.length || ph >= FLIGHT.load ? 'ok' : 'full', fill: 0, why, phase: ph, hold: ph >= FLIGHT.load - 0.001 && ph < FLIGHT.load && !list.length, goods: list.length > 0 };
}
