/* Fabriken und Handel (Prompt 17b): rechnet Schmelze, Raffinerie, Montagehalle, Kristall-Veredler und das
   Handelsterminal. Aufgerufen im Sekundentakt aus js/player/base.js (simBase), für jede Basis, auch auf anderen Planeten.

   Fabrik-Eintrag: rcp ('auto' oder Ware), job (Ware, an der gearbeitet wird, oder null), k (Sekunden daran).
   Zutaten gehen beim Start eines Durchgangs aus dem Lager, die Ware kommt am Ende hinein.
   „Automatisch“ nimmt die Ware, von der am wenigsten im Lager liegt und für die alles da ist.
   Terminal-Eintrag: tx (Sekunden im Flug-Takt der Fracht-Drohne), sell { ware: bleibt im Lager }, got (Münzen bisher).

   Damit kein Rohstoff das Lager verstopft, darf in einer Basis mit Fabriken oder Terminal jede Ware nur einen Teil
   des Lagers füllen: Lager geteilt durch (Anzahl Arten + 1), höchstens die Hälfte (shareOf). So bleibt immer Platz
   für die nächste Art, und die Kette kommt nie zum Stehen.

   Stufen und Module (Prompt 17c, js/player/upgrades.js): Tempo macht Durchgänge und Flüge kürzer, Ausbeute gibt ab und
   zu ein Stück mehr (bon = angesparter Anteil) bzw. bessere Preise am Terminal. log (nur beim Nachrechnen der
   Abwesenheit) zählt mit: made, used { ware: anzahl }, sold, coins. */
import { RESOURCES, PRICE } from '../world/resources.js';
import { BUILDINGS, tierOf } from './buildings.js';
import { RECIPES, recipesOf, sellsByDefault, SELL_KEEP, FLIGHT } from './recipes.js';
import { speedMod, gainMod } from './upgrades.js';

const nameOf = (id) => RESOURCES[id].name;
export const isFactory = (r) => BUILDINGS[r.t].machine === 'factory';
export const isTrade = (r) => BUILDINGS[r.t].machine === 'trade';
/* Förder-Maschine aus 17a (Bohrer, Pumpe, Sammler)? */
const MINERS = { drill: 1, pump: 1, plants: 1 };
export const isMiner = (r) => !!MINERS[BUILDINGS[r.t].machine];
/* Sekunden je Flug der Fracht-Drohne, mit Modulen */
export const everyOf = (r) => tierOf(r.t, r.tier).every / speedMod(r);
const add = (o, id, n) => { o[id] = (o[id] || 0) + n; };

/* Felder einer neuen Fabrik bzw. eines neuen Terminals */
export function factorySetup(t) {
  if (BUILDINGS[t].machine === 'factory') return { rcp: 'auto', job: null, k: 0, bon: 0 };
  const sell = {};
  for (const id of Object.keys(PRICE)) if (sellsByDefault(id)) sell[id] = SELL_KEEP;
  return { tx: 0, sell, got: 0 };
}
/* gespeicherte Felder prüfen */
export function factoryRestore(r) {
  if (BUILDINGS[r.t].machine === 'factory') {
    const own = recipesOf(r.t);
    return { rcp: own.includes(r.rcp) ? r.rcp : 'auto', job: own.includes(r.job) ? r.job : null, k: Math.max(0, +r.k || 0), bon: Math.max(0, Math.min(1, +r.bon || 0)) };
  }
  const sell = {};
  for (const [id, n] of Object.entries(r.sell || {})) if (PRICE[id] && Number.isFinite(+n)) sell[id] = Math.max(0, Math.floor(+n));
  return { tx: Math.max(0, +r.tx || 0), sell, got: Math.max(0, Math.floor(+r.got || 0)) };
}

const SPARE = 8;          // so viel Platz über der behaltenen Menge, damit immer etwas zum Verkaufen nachkommt
/* So viel darf von einer Ware ins Lager (cap = Platz im Lager). Soll das Terminal von einer Ware mehr behalten,
   als ihr Anteil gross ist, bekommt sie mehr Platz (zusammen höchstens das halbe Lager), die anderen teilen sich den Rest.
   Gibt eine Funktion (ware) → Stück zurück; einmal je Takt gerechnet, danach nur noch nachgeschlagen. */
export function sharesOf(b, cap) {
  let shared = false;
  for (const r of b.list) if (isFactory(r) || isTrade(r)) { shared = true; break; }
  if (!cap || !shared) return () => cap;
  const store = b.store || {}, part = (room, n) => Math.max(12, Math.floor(room / Math.max(2, n + 1)));
  let kinds = 0; for (const k in store) if (k) kinds++;
  const even = part(cap, kinds), wish = {};
  let sum = 0, n = 0;
  for (const r of b.list) if (isTrade(r)) for (const k in r.sell) if (r.sell[k] + SPARE > even && store[k]) wish[k] = Math.max(wish[k] || 0, r.sell[k] + SPARE);
  for (const k in wish) { sum += wish[k]; n++; }
  if (!sum) return () => even;
  const fit = Math.min(1, cap / 2 / sum), rest = part(cap - sum * fit, kinds - n);
  return (id) => (id in wish ? Math.max(even, Math.floor(wish[id] * fit)) : rest);
}
const lacking = (id, store) => Object.entries(RECIPES[id].in).filter(([k, n]) => (store[k] || 0) < n).map(([k]) => k);
const ready = (id, store) => { const q = RECIPES[id].in; for (const k in q) if ((store[k] || 0) < q[k]) return false; return true; };

/* Nächste Ware einer Fabrik: { id } oder { why } */
function nextJob(r, store, share) {
  if (r.rcp !== 'auto') {
    if ((store[r.rcp] || 0) >= share(r.rcp)) return { why: `Genug ${nameOf(r.rcp)} im Lager` };
    const miss = lacking(r.rcp, store);
    return miss.length ? { why: 'Wartet auf ' + miss.map(nameOf).join(' und ') } : { id: r.rcp };
  }
  let best = null, bn = 1e9, some = false;
  for (const id of recipesOf(r.t)) {
    if (RECIPES[id].manual || !ready(id, store)) continue;
    some = true;
    const n = store[id] || 0;
    if (n < share(id) && n < bn) { best = id; bn = n; }
  }
  return best ? { id: best } : { why: some ? 'Genug im Lager' : 'Wartet auf Zutaten' };
}

/* Eine Fabrik step Sekunden arbeiten lassen */
export function runFactory(r, b, share, step, log) {
  const store = b.store, T = tierOf(r.t, r.tier);
  let left = step * (T.speed || 1) * speedMod(r);
  for (let guard = 0; left > 1e-9 && guard < 40; guard++) {
    if (!r.job) {
      const next = nextJob(r, store, share);
      if (!next.id) { r.wait = next.why; return; }
      r.wait = ''; r.job = next.id; r.k = 0;
      const q = RECIPES[next.id].in;
      for (const k in q) { store[k] -= q[k]; if (!store[k]) delete store[k]; if (log) add(log.used, k, q[k]); }
    }
    const R = RECIPES[r.job], use = Math.min(left, R.time - r.k);
    r.k += use; left -= use;
    if (r.k >= R.time - 1e-6) {
      r.bon = (r.bon || 0) + (gainMod(r) - 1) * R.n;
      const n = R.n + Math.floor(r.bon + 1e-9);
      r.bon = Math.max(0, r.bon - (n - R.n));
      add(store, r.job, n); if (log) add(log.made, r.job, n);
      r.job = null; r.k = 0;
    }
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

const BY_PRICE = Object.keys(PRICE).sort((a, c) => PRICE[c] - PRICE[a]);
/* Was das Terminal jetzt verkaufen könnte: teuerste Ware zuerst, höchstens load Stück. Ist das Lager zu klein für die
   Menge, die liegen bleiben soll, bleibt so viel liegen, wie hineinpasst. */
export function saleList(r, b, share) {
  const store = b.store || {};
  let room = tierOf(r.t, r.tier).load;
  const out = [];
  for (const id of BY_PRICE) {
    if (!store[id] || !(id in r.sell)) continue;
    const n = Math.min(room, store[id] - Math.min(r.sell[id], Math.max(0, share(id) - SPARE / 2)));
    if (n > 0) { out.push([id, n]); room -= n; }
  }
  return out;
}
/* Terminal step Sekunden arbeiten lassen. Die Drohne wartet auf dem Landefeld, bis Ware da ist. Gibt die Münzen
   zurück. off = ohne Strom oder ausgeschaltet: ein begonnener Flug geht zu Ende, ein neuer beginnt nicht. */
export function runTrade(r, b, share, step, off, log) {
  const every = everyOf(r), gain = gainMod(r), land = FLIGHT.land * every, load = FLIGHT.load * every, stay = 0.95 * every;
  let coins = 0, left = step;
  for (let guard = 0; left > 1e-6 && guard < 20; guard++) {
    const at = r.tx % every;
    if (off && (at >= stay || (at >= land && at < load))) { r.tx = at; break; }
    if (at < load) {
      const go = Math.min(left, load - at);
      r.tx = at + go; left -= go;
      if (r.tx < load - 1e-6) break;
      const list = off ? [] : saleList(r, b, share);
      if (!list.length) { r.tx = load - 1e-3; break; }
      for (const [id, n] of list) { coins += n * PRICE[id] * gain; b.store[id] -= n; if (!b.store[id]) delete b.store[id]; if (log) add(log.sold, id, n); }
      r.tx = load + 1e-3;
    } else { const go = Math.min(left, every - at + 1e-3); r.tx = at + go; left -= go; if (r.tx >= every) r.tx -= every; }
  }
  coins = Math.round(coins);
  r.got = (r.got || 0) + coins;
  if (log) log.coins += coins;
  return coins;
}
export function tradeState(r, b, share, on) {
  if (!on.ok) return { run: false, lamp: on.lamp, fill: 0, why: on.why };
  const ph = Math.min(0.999, r.tx / everyOf(r)), list = saleList(r, b, share);
  const why = ph < FLIGHT.land ? 'Fracht-Drohne landet' : ph >= FLIGHT.start ? 'Fracht-Drohne ist unterwegs' : ph >= FLIGHT.load ? 'Fracht-Drohne startet'
    : list.length ? `Lädt ${list.reduce((a, [, n]) => a + n, 0)} Stück` : 'Wartet auf Ware';
  return { run: true, lamp: list.length || ph >= FLIGHT.load ? 'ok' : 'full', fill: 0, why, phase: ph, hold: ph >= FLIGHT.load - 0.001 && ph < FLIGHT.load && !list.length, goods: list.length > 0 };
}
