/* Basis-Ausbau (Prompt 16): Basen, Gebäude, Bau-Modus, Ausbau des Hauptgebäudes.
   - Heimatbasis auf dem Startplaneten rund um die Hütte (Hütte → Haus → Basis-Zentrale, js/models/house.js).
   - Auf anderen Planeten gründet eine Basis-Bake eine neue Basis (Bau-Radius um die Bake).
   - Bau-Modus (Spielzustand 'build'): Gebäude aus dem Bau-Menü wählen, Vorschau grün/rot vor sich aufs Gelände
     setzen, Raster (0,5 m, 15°) oder frei drehen, bauen mit Animation. Ohne Auswahl: auf ein Gebäude schauen und
     ausbauen oder abreissen.
   Kosten aus Münzen und Rohstoffen, Mindest-Level, manche Ausbauten brauchen andere Gebäude (Werkstatt, Energie).
   Gehört zur Welt: base = { main: Stufe des Hauptgebäudes, next: nächste Nummer,
     bases: { 'System:Planet': { list: [{ u, t, tier, x, z, r }] } }, at: letzte gerechnete Uhrzeit (ms), v: Fassung }.
   Abbau, Energie, Lager (Prompt 17a): Bohrer und Pumpen stehen auf Erzvorkommen (js/world/deposits.js), der
   Pflanzensammler irgendwo in der Basis. Je Basis ein Stromnetz (Erzeuger gegen Verbraucher): reicht der Strom
   nicht, steht alles. Gefördert wird ins Lager der Basis (Summe aller Lager-Gebäude), sonst in den Behälter
   an der Maschine. Simuliert wird jede Basis: die hier im Sekundentakt, die auf anderen Planeten alle 5 Sekunden.
   Zusätzlich je Basis: store { rohstoff: anzahl }, je Maschine: res, d (Vorkommen), y { rohstoff: je Minute },
   on (eingeschaltet), buf (Behälter), acc (angefangene Stücke).
   Fabriken, Handel, Transport (Prompt 17b): gerechnet in factory.js, sichtbar in js/world/transport.js. Alle Maschinen
   hängen über ihr Lager zusammen: Bohrer → Lager → Schmelze → Lager → Montage → Lager → Terminal → Münzen.
   Kosten werden aus Inventar und Lager der Basis hier bezahlt (zuerst Inventar).
   Anbau, Ausbau, Abwesenheit (Prompt 17c): Felder, Gewächshäuser und Erntemaschinen rechnet farm.js, Module je Maschine
   (mod) upgrades.js. Die Basen arbeiten in echter Zeit weiter, auch in der Pause und wenn das Spiel zu ist: catchUp()
   rechnet die Zeit seit „at“ in groben Schritten nach (höchstens AWAY_HOURS) und gibt den Bericht für das
   Rückkehr-Fenster (js/ui/away.js) zurück.
   Meldet Taten über den Bus: 'base' mit { kind: 'build' | 'upgrade' | 'module' | 'main' | 'remove' | 'harvest' | 'take' | 'sale', t }. */
import * as THREE from 'three';
import { bus } from '../core/bus.js';
import { origin } from '../core/origin.js';
import { count, takeItems, addItem } from './inventory.js';
import { level, coinCount, spendCoins, addCoins, addXp } from './progress.js';
import { BUILDINGS, MAIN_TIERS, BEACON_RADIUS, CATEGORIES, tierOf, maxTier } from './buildings.js';
import { isFactory, isTrade, isMiner, everyOf, factorySetup, factoryRestore, factoryState, tradeState, runFactory, runTrade, cancelJob, sharesOf, saleList } from './factory.js';
import { isCrop, isHarvester, farmSetup, farmRestore, growTime, cropAmount, sow, runCrop, cropState, harvestPlan, rangeOf, fieldsOf, runHarvester, harvesterState } from './farm.js';
import { CROPS, FEED, cropsFor } from './crops.js';
import { MODS, MOD_MAX, modOf, modCost, speedMod, gainMod, powerOf, modRestore } from './upgrades.js';
import { RECIPES, recipesOf, sellsByDefault, SELL_KEEP, KEEP_STEPS, FLIGHT } from './recipes.js';
import { RESOURCES, GROUPS, PRICE, PLANT_YIELD } from '../world/resources.js';
import { createBaseScene, createGhost, siteOf, obb, overlap, frameOf } from '../world/base.js';
import { planLinks, planSteps } from '../world/route.js';
import { createTransport } from '../world/transport.js';
import { DEPOSIT_TYPES, DEPOSIT_R, depositsNear, depositById, createDepositScene, richName } from '../world/deposits.js';

const GRID = 0.5, STEP_ROT = Math.PI / 12, REACH = 24;
const XP = { build: 20, perLevel: 8, upgrade: 40, module: 15, deco: 4, main: [0, 150, 400], harvest: 1, takePer: 5, away: 0.25 };
const HUT_GEN = 6, CAMP_USE = 1;                 // Generator an der Hütte (kW) und Verbrauch der Sammelmaschine am Hof
const WATER_RATE = 8, PLANT_R = 20;              // Wasser je Minute an der Pumpe, Reichweite des Pflanzensammlers (m)
const EMPTY_EVERY = 12;                          // so oft (s) wird der Behälter einer Maschine ins Lager geleert
const SAND_RATE = 1.6;                           // Bohrklein: so viel Sand je Minute fällt am Bohrer nebenbei an
const EARN_WINDOW = 300;                         // Einnahmen je Minute: Schnitt der letzten 5 Minuten
const FAR_STEP = 5;                              // Basen auf anderen Planeten: so viele Sekunden je Rechenschritt
export const AWAY_HOURS = [4, 8, 12];            // so lange arbeitet die Basis in Abwesenheit weiter (Hütte, Haus, Zentrale)
const AWAY_MIN = 4;                              // kürzere Lücken (s) gehören noch zum laufenden Spiel
const sumOf = (o) => { let n = 0; for (const k in o) n += o[k]; return n; };
const fmtRate = (r) => (r >= 10 ? Math.round(r) : r.toFixed(1).replace('.', ','));
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/* Vorrat zum Bezahlen: Inventar und Lager der Basis hier (setzt createBase) */
let stockHere = () => null;
const have = (id) => count(id) + (stockHere()?.[id] || 0);
/* Kosten-Zeile für Hinweise: „120 Münzen · Holz 8/14 · Stein 6/6“ */
function costLine(t) {
  const parts = [];
  if (t.coins) parts.push(`${Math.min(coinCount(), t.coins)}/${t.coins} Münzen`);
  for (const [id, n] of Object.entries(t.items || {})) parts.push(`${RESOURCES[id].name} ${Math.min(have(id), n)}/${n}`);
  return parts.join(' · ');
}
const affordable = (t) => coinCount() >= (t.coins || 0) && Object.entries(t.items || {}).every(([id, n]) => have(id) >= n);
function missing(t) {
  const out = [];
  if (coinCount() < (t.coins || 0)) out.push(`${t.coins - coinCount()} Münzen`);
  for (const [id, n] of Object.entries(t.items || {})) if (have(id) < n) out.push(`${n - have(id)} ${RESOURCES[id].name}`);
  return out.join(', ');
}
function pay(t) {
  if (!affordable(t) || (t.coins && !spendCoins(t.coins))) return false;
  const own = {}, store = stockHere();
  for (const [id, n] of Object.entries(t.items || {})) {
    const k = Math.min(n, count(id));
    if (k) own[id] = k;
    if (n > k) { store[id] -= n - k; if (!store[id]) delete store[id]; }
  }
  takeItems(own);
  return true;
}

/* deps: { scene, terrain(), hut(), veg(), rocks(), grass(), camera, foot, hud, K(aktion), label(aktion),
           effects: { puff(spots), hammer(n), harvest(), place(), dust(p, farbe), steam(p), hum(stärke), powerFail(netz) },
           saved(grund), here() → { key, start, ok, why }, hutPower() → Generator an der Hütte läuft?,
           campUse() → Sammelmaschine am Hof gebaut?, campAdvance(s) → Hof s Sekunden weiter, Bericht dazu,
           openStorage(ansicht), openFactory(ansicht), openTerminal(ansicht), openCrop(ansicht), openUpgrade(ansicht),
           away(bericht) → es wurde Abwesenheit nachgerechnet (nach einer Pause im laufenden Spiel) } */
export function createBase(deps) {
  const st = { main: 0, next: 1, bases: {}, at: 0 };
  let key = null, world = null, start = false;
  const ghost = createGhost(deps.scene);
  const sel = { t: null, rot: 0, grid: true, armed: null, armT: 0, rotHeld: 0 };
  const camW = new THREE.Vector3(), dirW = new THREE.Vector3(), up = new THREE.Vector3();

  const baseHere = () => (key ? st.bases[key] || null : null);
  stockHere = () => baseHere()?.store || null;
  const recs = () => baseHere()?.list || [];
  const beacon = () => recs().find((r) => r.t === 'bake') || null;
  /* Mitte, Drehung und Radius der Basis hier (null = noch keine Basis auf diesem Planeten) */
  function frame() {
    const h = start ? deps.hut() : null;
    if (h) return { x: h.site.x, z: h.site.z, rot: h.site.rot, radius: MAIN_TIERS[st.main].radius, home: true };
    const b = beacon();
    return b ? { x: b.x, z: b.z, rot: b.r, radius: BEACON_RADIUS, home: false } : null;
  }
  const countOf = (t, minTier = 0) => recs().filter((r) => r.t === t && r.tier >= minTier).length;
  function needsText(needs) {
    for (const [t, tier] of Object.entries(needs || {})) if (!countOf(t, tier - 1)) return `Braucht zuerst: ${tierOf(t, tier - 1).name}`;
    return '';
  }

  /* ---------- Abbau, Energie, Lager (Prompt 17a) ---------- */
  let depo = null, lastOk = null, simT = 0, farT = 0, fxT = 0;
  const T_ = (r) => tierOf(r.t, r.tier);
  function syncDeposits() { depo?.setOccupied(recs().filter((r) => r.d).map((r) => r.d)); }
  /* Stromnetz einer Basis: Erzeugung und Verbrauch in kW (ausgeschaltete Maschinen brauchen nichts) */
  function grid(k, b) {
    let supply = 0, use = 0;
    if (k === deps.startKey()) {
      if (deps.hutPower?.()) supply += HUT_GEN;
      use += Math.max(0, -(MAIN_TIERS[st.main].power || 0));
      if (deps.campUse?.()) use += CAMP_USE;
    }
    for (const r of b?.list || []) {
      const pw = powerOf(r);
      if (pw > 0) supply += pw;
      else if (pw < 0 && r.on !== false) use -= pw;
    }
    return { supply, use, ok: use <= supply + 1e-6 };
  }
  const capOf = (b) => (b?.list || []).reduce((a, r) => a + (T_(r).store || 0), 0);
  /* Vorkommen für eine Maschine bei (x, z): frei (keine andere Maschine darauf) und von der passenden Art */
  const wantOf = (t) => (BUILDINGS[t].machine === 'drill' ? 'bohrer' : 'pumpe');
  function freeDeposits(t, x, z, radius, except = null) {
    const terrain = deps.terrain(), want = wantOf(t), busy = new Set(recs().filter((r) => r.d && r !== except).map((r) => r.d));
    return depositsNear(terrain, x, z, radius).filter((d) => DEPOSIT_TYPES[d.type].machine === want && !busy.has(d.id))
      .sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  }
  /* Wasser in der Nähe (Ufer) für die Pumpe */
  function shoreAt(x, z) {
    const terrain = deps.terrain();
    for (const r of [3.5, 5.5, 7.5]) for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (terrain.waterDepth({ x: px, y: terrain.heightAt(px, pz), z: pz }) > 0.3) return true;
    }
    return false;
  }
  /* Was der Pflanzensammler hier sammelt: Anteile aus den Pflanzen im Umkreis, Menge aus ihrer Zahl */
  function plantYield(x, z) {
    const terrain = deps.terrain(), w = { fasern: 1.2, moos: 0.25 };        // Gras und Moos gibt es fast überall
    let n = 0;
    for (const it of deps.veg()?.findNear({ x, y: terrain.heightAt(x, z), z }, PLANT_R) || []) {
      const list = PLANT_YIELD[it.key];
      if (!list) continue;
      n++;
      for (const [id, k, p] of list) w[id] = (w[id] || 0) + k * p;
    }
    const total = Math.max(1, Math.min(5, 0.8 + n * 0.08)), sum = sumOf(w), y = {};
    for (const [id, v] of Object.entries(w)) if (v / sum > 0.04) y[id] = +(total * v / sum).toFixed(3);
    return y;
  }
  /* Bohrer bringen nebenbei Sand herauf (für Glas), damit die Fabriken ohne Handarbeit laufen */
  const withSand = (t, res, rate) => (BUILDINGS[t].machine === 'drill' && res !== 'sand' ? { [res]: rate, sand: SAND_RATE } : { [res]: rate });
  /* Förderung einer neuen Maschine festlegen (Vorkommen, Rohstoff, Menge je Minute) bzw. Felder einer Fabrik */
  function machineSetup(t, x, z) {
    const m = BUILDINGS[t].machine;
    if (m === 'plants') { const y = plantYield(x, z); return { res: Object.entries(y).sort((a, b) => b[1] - a[1])[0][0], y, buf: {}, acc: {} }; }
    if (m === 'factory' || m === 'trade') return factorySetup(t);
    if (m === 'crop' || m === 'harvest') return farmSetup(t);
    const dep = freeDeposits(t, x, z, 1)[0];
    if (dep) { const D = DEPOSIT_TYPES[dep.type]; return { d: dep.id, res: D.res, y: withSand(t, D.res, +(D.rate * dep.rich).toFixed(3)), buf: {}, acc: {} }; }
    return { res: 'wasser', y: { wasser: WATER_RATE }, buf: {}, acc: {} };
  }
  /* Was eine Förder-Maschine gerade fördert: Sand als Beiwerk nur, wenn ein Lager ihn aufnimmt */
  const yieldIds = (r, cap) => Object.keys(r.y || {}).filter((id) => cap || id === r.res || BUILDINGS[r.t].machine !== 'drill');
  /* Anteil am Behälter je Rohstoff, damit ein voller Rohstoff die anderen nicht aufhält */
  const bufShare = (T, ids) => Math.max(1, Math.floor(T.hopper / ids.length));
  /* Stück je Minute einer Förder-Maschine: Faktor aus Stufe und Modulen */
  const rateOf = (r) => (T_(r).rate || 1) * speedMod(r) * gainMod(r);
  /* Zustand einer Maschine: läuft sie, Farbe der Lampe, Füllstand des Behälters, Grund */
  function machineState(r, b, g, share = sharesOf(b, capOf(b))) {
    const T = T_(r), store = b.store || {}, cap = capOf(b), buf = sumOf(r.buf || {}), fill = T.hopper ? buf / T.hopper : 0;
    const on = r.on === false ? { ok: false, lamp: 'off', why: 'Ausgeschaltet' } : !g.ok ? { ok: false, lamp: 'err', why: 'Kein Strom' } : { ok: true };
    if (isCrop(r)) return cropState(r, on);
    if (!cap && on.ok && !isMiner(r)) return { run: false, lamp: 'full', fill: 0, why: 'Braucht ein Lager in dieser Basis' };
    if (isFactory(r)) return factoryState(r, on);
    if (isTrade(r)) return tradeState(r, b, share, on);
    if (isHarvester(r)) {
      const m = harvesterState(r, b, on), full = on.ok && r.job === null && buf > 0 && Object.keys(r.buf).find((id) => (store[id] || 0) >= share(id));
      return full ? { run: false, lamp: 'full', fill, why: `Genug ${RESOURCES[full].name} im Lager` } : m;
    }
    if (!on.ok) return { run: false, lamp: on.lamp, fill, why: on.why };
    const ids = yieldIds(r, cap), part = bufShare(T, ids), noRoom = sumOf(store) >= cap;
    if (ids.every((id) => (r.buf?.[id] || 0) >= part && (noRoom || (store[id] || 0) >= share(id)))) {
      return { run: false, lamp: 'full', fill, why: !cap ? 'Behälter voll · baue ein Lager' : noRoom ? 'Lager und Behälter voll' : `Genug ${RESOURCES[r.res].name} im Lager` };
    }
    return { run: true, lamp: 'ok', fill, why: 'Läuft' };
  }
  /* Was zuletzt aus dem Behälter einer Erntemaschine ins Lager ging (nur für die Waren auf dem Band) */
  const sent = new WeakMap();
  /* Eine Basis step Sekunden arbeiten lassen: Förderung, Felder, Ernte, Fabriken, Handel.
     log = nur beim Nachrechnen der Abwesenheit: Bericht zum Mitzählen, dann ohne Meldungen und Münzen */
  function simBase(k, b, step, log = null) {
    const g = grid(k, b), cap = capOf(b), store = b.store || (b.store = {}), share = sharesOf(b, cap);
    let total = sumOf(store);
    for (const r of b.list) {
      const harvest = isHarvester(r);
      if (!harvest && !isMiner(r)) continue;
      // Gefördert wird in den Behälter an der Maschine; alle 12 s (oder wenn er voll ist) geht er ins Lager
      const T = T_(r), buf = r.buf || (r.buf = {});
      r.tx = (r.tx || 0) + step;
      if ((r.tx >= EMPTY_EVERY || sumOf(buf) >= T.hopper) && total < cap) {
        r.tx = 0;
        for (const id in buf) {
          const n = Math.min(buf[id], cap - total, Math.max(0, share(id) - (store[id] || 0)));
          if (n > 0) { store[id] = (store[id] || 0) + n; buf[id] -= n; total += n; if (harvest) sent.set(r, { id, t: 14 }); }
          if (!buf[id]) delete buf[id];
        }
      }
      if (harvest) { const q = sent.get(r); if (q && (q.t -= step) <= 0) sent.delete(r); }
      if (harvest || r.on === false || !g.ok) continue;
      const ids = yieldIds(r, cap), part = bufShare(T, ids), acc = r.acc || (r.acc = {}), rate = rateOf(r) * step / 60;
      for (const id of ids) {
        acc[id] = (acc[id] || 0) + r.y[id] * rate;
        if (acc[id] < 1) continue;
        const n = Math.min(Math.floor(acc[id]), Math.max(0, part - (buf[id] || 0)));
        if (n) { buf[id] = (buf[id] || 0) + n; acc[id] -= n; if (log) log.made[id] = (log.made[id] || 0) + n; }
        if (acc[id] > 1) acc[id] = 1;                                     // voll: wartet, bis das Lager wieder Platz hat
      }
    }
    for (const r of b.list) if (isCrop(r)) runCrop(r, step, g.ok && r.on !== false);
    let coins = 0;
    for (const r of b.list) {
      if (!BUILDINGS[r.t].machine) continue;
      const ok = g.ok && r.on !== false;
      if (isFactory(r)) { if (cap && ok) runFactory(r, b, share, step, log); }
      else if (isTrade(r)) coins += runTrade(r, b, share, step, !ok, log);
      else if (isHarvester(r)) runHarvester(r, b, step, ok && cap > 0, log);
    }
    const e = earned.get(k) || { t: 0, list: [] };
    e.t += step;
    if (coins) {
      e.list.push([e.t, coins]);
      if (!log) {
        addCoins(coins); addXp(Math.max(1, Math.round(coins / 10)));
        bus.emit('base', { kind: 'sale', coins, here: k === key });
      }
    }
    while (e.list.length && e.list[0][0] < e.t - EARN_WINDOW) e.list.shift();
    earned.set(k, e);
  }
  /* ---------- Abwesenheit (Prompt 17c) ----------
     Alle Basen und den Hof an der Hütte sec Sekunden weiterrechnen, höchstens so lange, wie das Hauptgebäude es
     erlaubt. Gerechnet wird in groben Schritten, sonst gleich wie im Spiel. Gibt den Bericht zurück. */
  function catchUp(away) {
    const hours = AWAY_HOURS[st.main], sec = Math.min(away, hours * 3600), step = sec > 1800 ? 5 : sec > 120 ? 2 : 1;
    const rep = { away, sec, hours, capped: away > hours * 3600, nextHours: AWAY_HOURS[st.main + 1] || 0, bases: [], coins: 0, level: [level(), 0], camp: null };
    for (const [k, b] of Object.entries(st.bases)) {
      const before = { ...(b.store || {}) }, log = { made: {}, used: {}, sold: {}, coins: 0, harvests: 0 }, cap = capOf(b), ok = grid(k, b).ok;
      let full = -1;
      for (let t = 0; t < sec - 1e-6; t += step) {
        simBase(k, b, Math.min(step, sec - t), log);
        if (full < 0 && cap && sumOf(b.store) >= cap) full = t;
      }
      const machines = b.list.filter((r) => BUILDINGS[r.t].machine).length;
      rep.coins += log.coins;
      rep.bases.push({ key: k, home: k === deps.startKey(), ...log, machines, ok, full, cap, total: sumOf(b.store || {}), before, after: { ...b.store }, ripe: b.list.filter((r) => isCrop(r) && r.g >= 1).length });
    }
    rep.camp = deps.campAdvance?.(sec) || null;
    if (rep.coins) { addCoins(rep.coins); addXp(Math.max(1, Math.round(rep.coins / 10 * XP.away))); }   // weniger Erfahrung als beim Spielen
    rep.level[1] = level();
    rep.busy = rep.bases.some((q) => q.coins || q.harvests || Object.keys(q.made).length || (q.machines && !q.ok)) || !!rep.camp;
    return rep;
  }
  /* Zeit seit dem letzten Rechenschritt nachholen (Laden, Ende der Pause, Rückkehr zum Browser-Tab) */
  function resume() {
    const now = Date.now(), gap = st.at ? (now - st.at) / 1000 : 0;
    st.at = now;
    return gap > AWAY_MIN ? catchUp(gap) : null;
  }
  /* Einnahmen einer Basis in Münzen je Minute (Schnitt der letzten Minuten, nicht gespeichert) */
  const earned = new Map();
  function earnRate(k) {
    const e = earned.get(k);
    return e && e.list.length && grid(k, st.bases[k]).ok ? Math.round(e.list.reduce((a, [, c]) => a + c, 0) / Math.max(60, Math.min(EARN_WINDOW, e.t)) * 60) : 0;
  }

  /* ---------- Transport (Prompt 17b): Bänder, Rohre und Drohnen zwischen Maschinen und Lager ---------- */
  let transport = null, allSolids = [];
  /* Hindernisse für die Wege: Gebäude, Hof, freie Vorkommen, grössere Pflanzen und Felsen */
  function routeEnv(list) {
    const terrain = deps.terrain(), fr = frame(), c = { x: fr.x, y: terrain.heightAt(fr.x, fr.z), z: fr.z }, rad = fr.radius + 8, plants = [];
    for (const it of deps.veg()?.findNear(c, rad) || []) if (it.h > 0.45) plants.push({ x: it.t[0], z: it.t[2], rad: it.rad });
    for (const it of deps.rocks()?.findNear(c, rad) || []) if (it.rad > 0.15) plants.push({ x: it.t[0], z: it.t[2], rad: it.rad * 0.85 + 0.05 });
    const busy = new Set(list.map((r) => r.d));
    for (const d of depo?.list() || []) if (!busy.has(d.id)) plants.push({ x: d.x, z: d.z, rad: DEPOSIT_R * 0.8 });
    return { terrain, recs: list, reserved: start && deps.hut() ? deps.hut().reserved() : [], plants };
  }
  /* Nach jeder Änderung an der Basis neu verlegen: höchstens ROUTE_MS je Bild, bis dahin laufen die alten Bänder weiter */
  const ROUTE_MS = 3.5;
  let routing = null;
  function* reroute(list) {
    const plan = yield* planSteps(routeEnv(list));
    yield* transport.build(plan, list);
  }
  function routeStep(ms) {
    if (!routing) return;
    const end = performance.now() + ms;
    do { if (routing.next().done) { routing = null; syncSolids(); refreshStatus(); return; } } while (performance.now() < end);
  }
  function syncTransport() {
    const list = recs(), need = frame() && list.some((r) => BUILDINGS[r.t].machine) && list.some((r) => T_(r).store);
    routing = null;
    if (need) { transport = transport || createTransport(deps.scene, deps.terrain()); routing = reroute([...list]); }
    else if (transport) { transport.dispose(); transport = null; }
    syncSolids();
  }
  function syncSolids() { allSolids = [...(world?.solids || []), ...(transport?.solids || [])]; }
  /* Was gerade auf Band oder Rohr einer Maschine unterwegs ist (nur für die Anzeige) */
  const repeat = (o, k = 1) => Object.entries(o).flatMap(([id, n]) => Array(Math.max(1, Math.round(n * k))).fill(id));
  function flowOf(r, b, m) {
    if (isFactory(r)) return { run: m.run, in: r.job ? repeat(RECIPES[r.job].in) : [], out: r.job ? [r.job] : [], gap: Math.max(1.1, 3 / Math.sqrt((T_(r).speed || 1) * speedMod(r))) };
    if (isTrade(r)) return { run: m.run && !!m.goods, in: saleList(r, b, sharesOf(b, capOf(b))).map(([id]) => id), out: [], gap: 1.7 };
    if (isHarvester(r)) { const q = sent.get(r); return { run: !!q, in: [], out: q ? [q.id] : [], gap: 1.1 }; }
    const rate = sumOf(r.y || {}) * rateOf(r), top = Math.max(...Object.values(r.y || { x: 1 }));
    return { run: m.run, in: [], out: repeat(r.y || {}, 4 / top), gap: Math.max(1.1, Math.min(4, 24 / Math.max(1, rate))) };
  }
  /* Lampen, Bewegung und Füllstände der Gebäude hier nachführen; Stromausfall einmal melden */
  function refreshStatus() {
    if (!key) return;
    const b = baseHere(), g = grid(key, b);
    if (world && b) {
      const cap = capOf(b), total = sumOf(b.store || {}), share = sharesOf(b, cap);
      for (const r of b.list) {
        if (BUILDINGS[r.t].machine) {
          const m = machineState(r, b, g, share);
          world.setStatus(r.u, m.run, m.lamp, m.fill);
          if (isFactory(r)) { const R = RECIPES[r.job]; world.setWork(r.u, { res: r.job || (r.rcp !== 'auto' ? r.rcp : null), prog: R ? r.k / R.time : 0, dProg: m.run ? (T_(r).speed || 1) * speedMod(r) / R.time : 0 }); }
          if (isTrade(r)) { const every = everyOf(r), ph = r.tx / every; world.setWork(r.u, { phase: ph, dPhase: m.hold || (!m.run && (ph >= 0.95 || (ph >= FLIGHT.land && ph < FLIGHT.load))) ? 0 : 1 / every, loaded: !!m.goods || ph >= FLIGHT.load }); }
          if (isCrop(r)) { world.farm.setCrop(r.u, { crop: r.crop, g: r.g, dg: m.run ? 1 / growTime(r) : 0, fed: r.fed }); continue; }
          if (isHarvester(r)) { const f = r.job !== null && b.list.find((q) => q.u === r.job); world.farm.setJob(r.u, f ? { to: f.u, crop: f.crop, k: r.k, load: Object.keys(r.load)[0] || null, ...harvestPlan(r, Math.hypot(f.x - r.x, f.z - r.z)) } : null); }
          transport?.setFlow(r.u, flowOf(r, b, m));
        }
        else if (T_(r).store) world.setStatus(r.u, true, 'ok', cap ? Math.min(1, total / cap) : 0);
      }
    }
    if (frame() && lastOk === true && !g.ok) deps.effects.powerFail?.(g);
    lastOk = frame() ? g.ok : null;
  }
  /* Staub an laufenden Bohrern, Dampf an Gasquellen und Pumpen, Brummen der nächsten Maschine */
  const TINT = { eisen: [0.55, 0.4, 0.32], kupfer: [0.5, 0.55, 0.48], gold: [0.66, 0.6, 0.48], titan: [0.55, 0.57, 0.6], kristall: [0.62, 0.66, 0.78], edelstein: [0.68, 0.58, 0.62] };
  function machineFx(dt, focus) {
    fxT += dt;
    const puff = fxT > 0.14;
    if (puff) fxT = 0;
    let hum = 0;
    if (world) for (const r of recs()) {
      const m = BUILDINGS[r.t].machine;
      if (!m || m === 'crop') continue;
      const k = world.runK(r.u), d = Math.hypot(focus.x - r.x, focus.z - r.z);
      if (k <= 0.05 || d > 90) continue;
      hum = Math.max(hum, k * Math.max(0, 1 - d / 60) * (m === 'drill' ? 1 : m === 'trade' || m === 'harvest' ? 0.15 : 0.6));
      if (!puff) continue;
      if (m === 'factory') {
        const s = world.spotOf(r.u, 'smoke'), w = world.spotOf(r.u, 'steam');
        if (s && Math.random() < 0.5 * k) deps.effects.smoke?.(s, r.t === 'schmelze' ? 1 : 0.6);
        if (w && Math.random() < 0.25 * k) deps.effects.steam?.(w, 0.35);
      }
      if (m === 'drill' && d < 70) { const p = world.spotOf(r.u, 'dust'); if (p) deps.effects.dust?.(p, TINT[r.res] || [0.6, 0.55, 0.5], k); }
      if (m === 'pump' && r.res === 'gas' && d < 70 && Math.random() < 0.35) { const p = world.spotOf(r.u, 'top'); if (p) deps.effects.steam?.(p, 0.5); }
    }
    if (puff && depo) for (const v of depo.vents()) {
      if (depo.isOccupied(v.id) || Math.hypot(focus.x - v.x, focus.z - v.z) > 80) continue;
      deps.effects.steam?.({ x: v.x, y: deps.terrain().heightAt(v.x, v.z) + 0.15, z: v.z }, 1);
    }
    deps.effects.hum?.(hum, dt);
  }

  /* ---------- Welt aufbauen ---------- */
  function syncGrass() {
    const g = deps.grass?.();
    if (!g?.setHoles) return;
    const dh = depo ? depo.list().map((d) => obb(d.x, d.z, 0, DEPOSIT_R * 0.8, DEPOSIT_R * 0.8, deps.terrain().heightAt(d.x, d.z))) : [];
    g.setHoles([...(world ? world.holes() : []), ...(start && deps.hut() ? deps.hut().holes() : []), ...(start && deps.crash() ? deps.crash().holes() : []), ...dh]);
  }
  /* Planet betreten (oder Spielstand geladen): Gebäude dieses Planeten aufstellen */
  function attach(k, isStart) {
    world?.dispose(); world = null;
    transport?.dispose(); transport = null; routing = null; allSolids = [];
    depo?.dispose(); depo = null; lastOk = null;
    key = k; start = isStart;
    const t = deps.terrain();
    if (!t) return;
    if (k && !t.profile.noGround) depo = createDepositScene(deps.scene, t, deps.rocks());
    deps.hut()?.setTier(st.main);
    const list = recs();
    if (list.length) {
      world = createBaseScene(deps.scene, t, deps.camera);
      for (const r of list) world.add(r, false);
    }
    syncDeposits();
    syncTransport();
    refreshStatus();
    syncGrass();
  }
  function ensureWorld() { if (!world) world = createBaseScene(deps.scene, deps.terrain(), deps.camera); return world; }

  /* ---------- Gültigkeit einer Lage ---------- */
  function check(t, x, z, r) {
    const B = BUILDINGS[t], T = B.tiers[0], terrain = deps.terrain(), [w, d] = B.size;
    const site = siteOf(terrain, t, x, z, r);
    const res = (why) => ({ ok: !why, why, site });
    if (T.level > level()) return res(`Ab Level ${T.level}`);
    const fr = frame();
    if (B.beacon) {
      const h = deps.here();
      if (start) return res('Hier ist deine Heimatbasis – die Bake gründet Basen auf anderen Planeten');
      if (fr) return res('Auf diesem Planeten gibt es schon eine Basis');
      if (!h.ok) return res(h.why);
    } else if (!fr) return res('Hier gibt es noch keine Basis · zuerst eine Basis-Bake setzen');
    else {
      const F = frameOf(x, z, r);
      for (const [a, b] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) {
        const p = F.toW(a, b);
        if (Math.hypot(p.x - fr.x, p.z - fr.z) > fr.radius) return res(fr.home ? `Ausserhalb des Baugebiets · ${MAIN_TIERS[st.main].name}: ${fr.radius} m` : `Ausserhalb des Baugebiets der Bake (${fr.radius} m)`);
      }
    }
    if (B.needsStore && fr && !recs().some((o) => T_(o).store)) return res('Braucht zuerst ein Lager in dieser Basis');
    // Bohrer und Pumpen brauchen ein Vorkommen (die Pumpe auch Wasser in der Nähe)
    if (B.machine === 'drill' || B.machine === 'pump') {
      if (!freeDeposits(t, x, z, 1).length && !(B.machine === 'pump' && shoreAt(x, z))) {
        const f = deps.foot.p.wp, near = freeDeposits(t, f.x, f.z, 150)[0];
        const where = near ? ` · nächstes: ${DEPOSIT_TYPES[near.type].name} ${Math.round(Math.hypot(near.x - f.x, near.z - f.z))} m` : ' · keins in der Nähe';
        return res((B.machine === 'drill' ? 'Muss auf einem Erzvorkommen stehen' : 'Braucht eine Gasquelle oder Wasser in der Nähe') + where);
      }
    }
    // Überlappung mit Hof, Ausbau-Flächen und anderen Gebäuden
    const me = obb(x, z, r, w / 2 - 0.02, d / 2 - 0.02);
    if (start && deps.hut()) for (const q of deps.hut().reserved()) if (overlap(me, q)) return res('Zu nah an der Hütte oder ihrem Hof');
    for (const o of recs()) {
      if (B.flat && BUILDINGS[o.t].flat) continue;           // Platten dürfen aneinander liegen
      const [ow, od] = BUILDINGS[o.t].size;
      if (overlap(me, obb(o.x, o.z, o.r, ow / 2, od / 2))) return res(`Steht im Weg: ${tierOf(o.t, o.tier).name}`);
    }
    // Gelände: nicht zu steil, nicht im Wasser
    const maxSpan = B.deco ? 0.9 : t === 'landeplatz' ? 1.8 : 1.5;
    if (site.span > maxSpan) return res('Der Boden ist hier zu steil');
    if (terrain.waterDepth({ x, y: site.floor, z }) > 0.05) return res('Nicht im Wasser');
    // Bäume und Felsen auf der Grundfläche
    const rad = Math.hypot(w, d) / 2 + 1.5, c = { x, y: site.floor, z };
    for (const it of deps.veg()?.findNear(c, rad) || []) {
      if (it.h < 1.2) continue;
      const lx = (it.t[0] - x) * Math.cos(r) - (it.t[2] - z) * Math.sin(r), lz = (it.t[0] - x) * Math.sin(r) + (it.t[2] - z) * Math.cos(r);
      if (Math.abs(lx) < w / 2 + it.rad && Math.abs(lz) < d / 2 + it.rad) return res(`${it.h > 3 ? 'Ein Baum' : 'Eine grosse Pflanze'} steht im Weg · mit dem Laser abbauen`);
    }
    for (const it of deps.rocks()?.findNear(c, rad) || []) {
      if (it.rad < 0.35) continue;
      const lx = (it.t[0] - x) * Math.cos(r) - (it.t[2] - z) * Math.sin(r), lz = (it.t[0] - x) * Math.sin(r) + (it.t[2] - z) * Math.cos(r);
      if (Math.abs(lx) < w / 2 + it.rad * 0.7 && Math.abs(lz) < d / 2 + it.rad * 0.7) return res(`${it.name} liegt im Weg${it.mine ? ' · mit dem Laser abbauen' : ''}`);
    }
    // nicht auf der Figur bauen
    const f = deps.foot.p.wp, fl = (f.x - x) * Math.cos(r) - (f.z - z) * Math.sin(r), fz = (f.x - x) * Math.sin(r) + (f.z - z) * Math.cos(r);
    if (!B.flat && Math.abs(fl) < w / 2 + 0.4 && Math.abs(fz) < d / 2 + 0.4) return res('Du stehst auf dem Bauplatz');
    if (!affordable(T)) return res('Es fehlen ' + missing(T));
    return res('');
  }

  /* ---------- Taten ---------- */
  /* Kleine Pflanzen auf der Grundfläche verschwinden beim Bauen (gespeichert wie abgeerntete) */
  function clearFlora(t, x, z, r) {
    const veg = deps.veg(); if (!veg) return;
    const B = BUILDINGS[t], w = B.size[0], d = B.size[1], y = deps.terrain().heightAt(x, z);
    const ids = [];
    for (const it of veg.findNear({ x, y, z }, Math.hypot(w, d) / 2 + 1)) {
      const lx = (it.t[0] - x) * Math.cos(r) - (it.t[2] - z) * Math.sin(r), lz = (it.t[0] - x) * Math.sin(r) + (it.t[2] - z) * Math.cos(r);
      if (Math.abs(lx) < w / 2 + 0.3 && Math.abs(lz) < d / 2 + 0.3) ids.push(it.id);
    }
    if (ids.length) veg.setRemoved([...veg.removedList(), ...ids]);
  }
  function placeBuilding(t, x, z, r, site) {
    const T = tierOf(t, 0);
    if (!pay(T)) return false;
    clearFlora(t, x, z, r);
    const base = st.bases[key] || (st.bases[key] = { list: [] });
    const rec = { u: st.next++, t, tier: 0, x, z, r };
    if (BUILDINGS[t].machine) Object.assign(rec, { on: true }, machineSetup(t, x, z));
    base.list.push(rec);
    ensureWorld().add(rec, true);
    syncDeposits(); syncTransport(); refreshStatus();
    const c = { x, y: site.floor + 0.3, z }, [w, d] = BUILDINGS[t].size;
    const F = frameOf(x, z, r), spots = [c, ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => { const p = F.toW(a * w * 0.4, b * d * 0.4); return { x: p.x, y: site.floor + 0.2, z: p.z }; })];
    deps.effects.puff(BUILDINGS[t].deco ? [c] : spots);
    deps.effects.hammer(BUILDINGS[t].deco ? 2 : 6);
    addXp(BUILDINGS[t].deco ? XP.deco : XP.build + T.level * XP.perLevel);
    syncGrass();
    bus.emit('base', { kind: 'build', t });
    deps.hud.toast(BUILDINGS[t].beacon ? 'Basis-Bake gesetzt · hier entsteht eine neue Basis' : `${T.name} gebaut`, 2.4);
    deps.saved('bauen');
    return true;
  }
  function upgradeInfo(rec) {
    if (rec.tier >= maxTier(rec.t)) return { done: true };
    const T = tierOf(rec.t, rec.tier + 1);
    let why = '';
    if (T.level > level()) why = `ab Level ${T.level}`;
    else if (!countOf('werkstatt')) why = 'braucht eine Werkstatt';
    else if (!affordable(T)) why = 'es fehlen ' + missing(T);
    return { T, why };
  }
  /* Modell nach einem Ausbau neu aufstellen, mit Staub und Hämmern */
  function rebuilt(rec, hits) {
    world.update(rec);
    syncSolids(); refreshStatus();
    const c = world.centerOf(rec.u, 0.6);
    deps.effects.puff([c, { ...c, y: c.y + 1.5 }]);
    deps.effects.hammer(hits);
  }
  /* Modul „Tempo“ oder „Ausbeute“ einbauen */
  function moduleInfo(rec, kind) {
    const C = modCost(rec, kind);
    if (!C) return { done: true };
    const why = C.level > level() ? `ab Level ${C.level}` : !countOf('werkstatt') ? 'braucht eine Werkstatt' : affordable(C) ? '' : 'es fehlen ' + missing(C);
    return { C, why };
  }
  function addModule(rec, kind) {
    const { C, why, done } = moduleInfo(rec, kind);
    if (done) return false;
    if (why) { deps.hud.toast(`${MODS[kind].name}: ${why}`, 2.6); return false; }
    if (!pay(C)) return false;
    rec.mod = { tempo: modOf(rec, 'tempo'), ertrag: modOf(rec, 'ertrag'), [kind]: C.lvl };
    rebuilt(rec, 3);
    addXp(XP.module * C.lvl);
    bus.emit('base', { kind: 'module', t: rec.t });
    deps.saved('ausbau');
    return true;
  }
  function upgrade(rec) {
    const { T, why, done } = upgradeInfo(rec);
    if (done) return;
    if (why) { deps.hud.toast(`${T.name}: ${why}`, 2.6); return; }
    if (!pay(T)) return;
    rec.tier++;
    rebuilt(rec, 5);
    addXp(XP.upgrade + T.level * XP.perLevel);
    bus.emit('base', { kind: 'upgrade', t: rec.t });
    deps.hud.toast(`Ausgebaut: ${T.name}`, 2.4);
    deps.saved('ausbau');
  }
  function removeRec(rec) {
    if (rec.t === 'bake' && recs().length > 1) { deps.hud.toast('Erst alle anderen Gebäude dieser Basis abreissen', 2.6); return; }
    if (isFactory(rec)) cancelJob(rec, baseHere());
    // die Hälfte der Rohstoffe aller Stufen kommt zurück (keine Münzen)
    for (let i = 0; i <= rec.tier; i++) for (const [id, n] of Object.entries(tierOf(rec.t, i).items || {})) addItem(id, Math.floor(n / 2));
    for (const kind of Object.keys(MODS)) for (let i = 0; i < modOf(rec, kind); i++) for (const [id, n] of Object.entries(modCost({ t: rec.t, mod: { [kind]: i } }, kind).items)) addItem(id, Math.floor(n / 2));
    // Inhalt des Behälters zurück ins Inventar; was nach dem Abriss eines Lagers nicht mehr hineinpasst, auch
    for (const o of [rec.buf, rec.load]) for (const [id, n] of Object.entries(o || {})) addItem(id, n);
    const c = world.centerOf(rec.u, 0.5);
    world.remove(rec.u);
    const b = baseHere();
    b.list = b.list.filter((r) => r !== rec);
    if (b.store) {
      let over = sumOf(b.store) - capOf(b);
      for (const id of Object.keys(b.store)) { if (over <= 0) break; const n = Math.min(over, b.store[id]); addItem(id, n); b.store[id] -= n; over -= n; if (!b.store[id]) delete b.store[id]; }
    }
    if (!b.list.length) delete st.bases[key];
    syncDeposits(); syncTransport(); refreshStatus();
    deps.effects.puff([c]);
    syncGrass();
    bus.emit('base', { kind: 'remove', t: rec.t });
    deps.hud.toast(`${tierOf(rec.t, rec.tier).name} abgerissen · die Hälfte der Rohstoffe zurück`, 2.6);
    deps.saved('abriss');
  }
  /* Hauptgebäude ausbauen (Hütte → Haus → Basis-Zentrale) */
  function mainInfo() {
    if (!start || !deps.hut()) return null;
    const n = st.main + 1, T = MAIN_TIERS[n];
    if (!T) return { done: true, name: MAIN_TIERS[st.main].name };
    let why = '';
    if (deps.hut().stage < 3) why = 'Zuerst die Hütte ganz reparieren';
    else if (T.level > level()) why = `Ab Level ${T.level}`;
    else why = needsText(T.needs) || (affordable(T) ? '' : 'Es fehlen ' + missing(T));
    return { T, why, from: MAIN_TIERS[st.main].name };
  }
  function upgradeMain() {
    const m = mainInfo();
    if (!m || m.done || m.why || !pay(m.T)) return false;
    st.main++;
    deps.hut().setTier(st.main);
    deps.effects.puff(deps.hut().wingSpots(st.main));
    deps.effects.hammer(8);
    addXp(XP.main[st.main]);
    syncGrass();
    bus.emit('base', { kind: 'main', tier: st.main });
    deps.saved('hauptgebaeude');
    return true;
  }

  /* ---------- Bau-Modus ---------- */
  /* Zielpunkt: Blick der Kamera aufs Gelände, höchstens REACH Meter von der Figur */
  function aimPoint() {
    const cam = deps.camera, terrain = deps.terrain(), f = deps.foot.p.wp;
    cam.getWorldPosition(camW); camW.x += origin.x; camW.y += origin.y; camW.z += origin.z;
    cam.getWorldDirection(dirW);
    let hit = null, prev = 0;
    const p = { x: 0, y: 0, z: 0 };
    for (let t = 1; t < 60; t += 0.5) {
      p.x = camW.x + dirW.x * t; p.y = camW.y + dirW.y * t; p.z = camW.z + dirW.z * t;
      if (terrain.altitude(p) < 0) {
        let a = prev, b = t;
        for (let i = 0; i < 8; i++) { const m = (a + b) / 2; p.x = camW.x + dirW.x * m; p.y = camW.y + dirW.y * m; p.z = camW.z + dirW.z * m; if (terrain.altitude(p) < 0) b = m; else a = m; }
        hit = { x: p.x, z: p.z };
        break;
      }
      prev = t;
    }
    if (!hit) hit = { x: f.x + dirW.x * REACH, z: f.z + dirW.z * REACH };
    const dx = hit.x - f.x, dz = hit.z - f.z, dd = Math.hypot(dx, dz), B = BUILDINGS[sel.t];
    const min = B ? Math.hypot(...B.size) / 2 + 1.2 : 0;
    const k = dd > REACH ? REACH / dd : dd < min && dd > 1e-3 ? min / dd : 1;
    return { x: f.x + dx * k, z: f.z + dz * k };
  }
  function snapped(p) {
    const fr = frame();
    if (!sel.grid || !fr) return p;
    const c = Math.cos(fr.rot), s = Math.sin(fr.rot), dx = p.x - fr.x, dz = p.z - fr.z;
    const lx = Math.round((dx * c - dz * s) / GRID) * GRID, lz = Math.round((dx * s + dz * c) / GRID) * GRID;
    return { x: fr.x + lx * c + lz * s, z: fr.z - lx * s + lz * c };
  }

  /* Anschluss, den ein neues Gebäude hier bekäme („Förderband 9 m“), nur neu gerechnet, wenn sich die Lage ändert */
  let linkKey = '', linkTxt = '', linkAt = 0;
  function linkText(t, x, z, r) {
    const k = [t, x.toFixed(2), z.toFixed(2), r.toFixed(2), recs().length].join(), now = performance.now();
    if (k !== linkKey) { linkKey = k; linkAt = now + 220; linkTxt = ''; }
    if (now < linkAt || !linkAt) return linkTxt;         // erst suchen, wenn der Umriss kurz stillsteht
    linkAt = 0;
    if (!recs().some((o) => T_(o).store)) return (linkTxt = 'ohne Lager');
    const l = planLinks({ ...routeEnv([...recs(), { u: 1e9, t, tier: 0, x, z, r, d: freeDeposits(t, x, z, 1)[0]?.id }]), tries: 1 }).find((q) => q.u === 1e9);
    return (linkTxt = !l ? '' : l.kind === 'drone' ? 'Fracht-Drohne zum Lager' : `${l.kind === 'pipe' ? 'Rohr' : 'Förderband'} ${Math.round(l.len)} m`);
  }

  /* Ein Bild im Bau-Modus. input: { hit(id), held(id) }. Gibt die Anzeige für die Bau-Leiste zurück. */
  function buildFrame(dt, input) {
    const { hit, held } = input, K = deps.K;
    if (sel.armT > 0 && (sel.armT -= dt) <= 0) sel.armed = null;
    if (hit('buildGrid')) { sel.grid = !sel.grid; if (sel.grid) { const fr = frame(); if (fr) sel.rot = fr.rot + Math.round((sel.rot - fr.rot) / STEP_ROT) * STEP_ROT; } }
    if (sel.t) {
      // Drehen: Raster in 15°-Schritten, frei stufenlos
      const dir = (held('buildRotR') ? 1 : 0) - (held('buildRotL') ? 1 : 0);
      if (sel.grid) { if (hit('buildRotR')) sel.rot -= STEP_ROT; if (hit('buildRotL')) sel.rot += STEP_ROT; }
      else sel.rot -= dir * dt * 1.6;
      sel.rot = wrapA(sel.rot);
      let p = snapped(aimPoint());
      // Bohrer und Pumpen rasten auf das nächste freie Vorkommen in der Nähe des Zielpunkts ein
      const mach = BUILDINGS[sel.t].machine;
      if (mach === 'drill' || mach === 'pump') { const dep = freeDeposits(sel.t, p.x, p.z, 7)[0]; if (dep) p = { x: dep.x, z: dep.z }; }
      const c = check(sel.t, p.x, p.z, sel.rot);
      ghost.show(sel.t, 0, p.x, p.z, sel.rot, c.site.floor, c.site.P, c.ok);
      if (hit('buildPlace')) {
        if (c.ok) {
          const t = sel.t;
          placeBuilding(t, p.x, p.z, sel.rot, c.site);
          if (BUILDINGS[t].beacon || !affordable(tierOf(t, 0))) sel.t = null;     // weiter bauen, solange es reicht
        } else deps.effects.deny?.();
      }
      if (hit('buildCancel')) sel.t = null;
      const T = tierOf(sel.t || 'laterne', 0);
      if (!sel.t) { ghost.hide(); return buildFrame(0, { hit: () => false, held: () => false }); }
      let title = T.name;
      const way = c.ok && BUILDINGS[sel.t].machine ? linkText(sel.t, p.x, p.z, sel.rot) : '';
      if (way) title += ' · ' + way;
      if (c.ok && isMiner({ t: sel.t })) {
        const y = machineSetup(sel.t, p.x, p.z), dep = y.d ? depositById(deps.terrain(), y.d) : null;
        title += ' · ' + Object.entries(y.y).map(([id, v]) => `${RESOURCES[id].name} ${fmtRate(v * (T.rate || 1))}/min`).join(', ') + (dep ? ` (${richName(dep.rich)})` : '');
      }
      return {
        title, cost: costLine(T), ok: c.ok, why: c.why, grid: sel.grid,
        keys: `${K('buildPlace')} Bauen · ${K('buildRotL')}${K('buildRotR')} Drehen · ${K('buildGrid')} Raster ${sel.grid ? 'an' : 'aus'} · ${K('buildCancel')} Zurück`,
      };
    }
    ghost.hide();
    // keine Auswahl: Gebäude im Blick ausbauen oder abreissen
    const cam = deps.camera;
    cam.getWorldPosition(camW); camW.x += origin.x; camW.y += origin.y; camW.z += origin.z;
    cam.getWorldDirection(dirW);
    const it = world?.pick(camW, dirW, 40) || null;
    const menu = `${K('build')} Bau-Menü · ${K('buildCancel')} Fertig`;
    if (!it) { sel.armed = null; return { title: 'Bauen', cost: '', ok: true, why: '', keys: menu, info: frame() ? 'Schau auf ein Gebäude, um es auszubauen oder abzureissen' : 'Hier gibt es noch keine Basis' }; }
    const rec = it.rec, cur = tierOf(rec.t, rec.tier), u = upgradeInfo(rec);
    const machine = !!BUILDINGS[rec.t].machine;
    if (hit('buildUpgrade')) { if (machine) openUpgrade(rec); else if (!u.done) upgrade(rec); }
    if (hit('buildRemove')) {
      if (sel.armed === rec.u) { sel.armed = null; removeRec(rec); return buildFrame(0, { hit: () => false, held: () => false }); }
      sel.armed = rec.u; sel.armT = 2.5;
    }
    if (hit('buildCancel')) return { exit: true };
    let tierTxt = BUILDINGS[rec.t].tiers.length > 1 ? ` · Stufe ${rec.tier + 1}/${BUILDINGS[rec.t].tiers.length}` : '';
    if (rec.y) tierTxt += ' · ' + Object.entries(rec.y).map(([id, v]) => `${RESOURCES[id].name} ${fmtRate(v * rateOf(rec))}/min`).join(', ');
    const mods = modOf(rec, 'tempo') + modOf(rec, 'ertrag'), full = u.done && (!machine || mods >= 2 * MOD_MAX);
    if (machine) tierTxt += ` · Module ${mods}/${2 * MOD_MAX}`;
    return {
      title: cur.name + tierTxt, target: true,
      cost: u.done ? '' : `Ausbau → ${u.T.name}: ${costLine(u.T)}`, ok: u.done || !u.why, why: full ? 'Alles ausgebaut' : u.done ? (machine ? '' : 'Höchste Stufe erreicht') : u.why,
      keys: (machine ? `${K('buildUpgrade')} Ausbau und Module · ` : u.done ? '' : `${K('buildUpgrade')} Ausbauen · `) + `${K('buildRemove')} ${sel.armed === rec.u ? 'Nochmal: wirklich abreissen' : 'Abreissen'} · ${menu}`,
      armed: sel.armed === rec.u,
    };
  }

  /* ---------- Bau-Menü: Karten für die Anzeige ---------- */
  function catalog() {
    const fr = frame(), lv = level(), cards = [];
    for (const [t, B] of Object.entries(BUILDINGS)) {
      if (B.beacon ? start : !fr) continue;
      const T = B.tiers[0];
      const lock = T.level > lv ? `Ab Level ${T.level}` : '';
      const n = countOf(t);
      let note = '';
      if (B.machine === 'drill' || B.machine === 'pump') {
        const f = deps.foot.p.wp, free = fr ? freeDeposits(t, fr.x, fr.z, fr.radius) : [];
        note = free.length ? `${free.length} freie${free.length > 1 ? '' : 's'} Vorkommen im Baugebiet: ${[...new Set(free.map((d) => RESOURCES[DEPOSIT_TYPES[d.type].res].name))].join(', ')}`
          : B.machine === 'pump' ? 'Keine Gasquelle im Baugebiet · am Ufer fördert sie Wasser' : 'Kein freies Erzvorkommen im Baugebiet';
        void f;
      } else if (B.needsStore && fr && !recs().some((r) => T_(r).store)) note = 'Braucht zuerst ein Lager in dieser Basis';
      else if (B.machine === 'crop') note = cropsFor(B.house).map((id) => CROPS[id].name).join(', ');
      else if (B.machine === 'harvest') { const c = fr ? recs().filter(isCrop).length : 0; note = c ? `${c} ${c > 1 ? 'Felder und Gewächshäuser' : 'Feld'} in dieser Basis` : 'Lohnt sich, sobald ein Feld oder Gewächshaus steht'; }
      else if (B.machine === 'factory') note = recipesOf(t).map((id) => RESOURCES[id].name).join(', ');
      cards.push({ t, cat: B.cat, icon: B.icon, name: T.name, desc: T.desc, level: T.level, lock, coins: T.coins || 0, items: T.items, ok: !lock && affordable(T), have,
        built: n, tiers: B.tiers.map((x) => x.name), power: T.power, size: B.size, note });
    }
    const m = mainInfo();
    return { cards, cats: CATEGORIES, main: m && !m.done ? { name: m.T.name, from: m.from, desc: m.T.desc, coins: m.T.coins, items: m.T.items, why: m.why, level: m.T.level, have }
      : m?.done ? { done: true, name: m.name } : null, beaconOnly: !fr && !start, home: start, coins: coinCount(), level: lv };
  }

  /* ---------- Hinweis und [E] in der Nähe ---------- */
  /* Reifes Feld von Hand ernten: alles geht ins Inventar, danach wird neu gesät */
  function harvestByHand(r) {
    const n = cropAmount(r), id = r.crop;
    addItem(id, n); addXp(n * XP.harvest); deps.effects.harvest();
    const c = world.centerOf(r.u, 0.7);
    if (c) deps.effects.puff([c]);
    sow(r, baseHere().store);
    bus.emit('base', { kind: 'harvest', t: r.t, n });
    refreshStatus(); deps.saved('ernte');
    return n;
  }
  function interact(pos, use) {
    if (!world) return '';
    const b = baseHere(), K = deps.K('interact');
    let best = null, bestD = 1e9;
    for (const r of recs()) {
      const B = BUILDINGS[r.t], T = T_(r);
      if (!B.machine && !T.store) continue;
      const [w, d] = B.size, dd = Math.hypot(pos.x - r.x, pos.z - r.z);
      if (dd < Math.max(w, d) / 2 + 1.5 && dd < bestD) { best = r; bestD = dd; }
    }
    if (best && isCrop(best)) {
      const C = CROPS[best.crop], m = machineState(best, b, grid(key, b));
      if (best.g >= 1) { if (use) { harvestByHand(best); return ''; } return `${K} ${RESOURCES[best.crop].name} ernten · ${cropAmount(best)} Stück`; }
      if (use) { openCrop(best); return ''; }
      return `${K} ${T_(best).name} · ${C.name} · ${m.why}`;
    }
    if (best && (isFactory(best) || isTrade(best) || isHarvester(best))) {
      const m = machineState(best, b, grid(key, b));
      if (use) { (isFactory(best) ? openFactory : isTrade(best) ? openTerminal : openUpgrade)(best); return ''; }
      return `${K} ${T_(best).name} · ${m.why}`;
    }
    if (best && BUILDINGS[best.t].machine) {
      const r = best, T = T_(r), m = machineState(r, b, grid(key, b)), buf = sumOf(r.buf || {});
      const what = Object.entries(r.y || {}).map(([id, v]) => `${RESOURCES[id].name} ${fmtRate(v * rateOf(r))}/min`).join(', ');
      if (use) { openUpgrade(r); return ''; }
      return `${K} ${T.name} · ${what} · ${m.why} · Behälter ${buf}/${T.hopper}`;
    }
    if (best) {
      const cap = capOf(b), total = sumOf(b.store || {});
      if (use) { openStorage(); return ''; }
      return `${K} Lager öffnen · ${total}/${cap}`;
    }
    // freies Vorkommen in der Nähe
    if (depo) {
      const busy = new Set(recs().filter((r) => r.d).map((r) => r.d));
      for (const d of depo.list()) {
        if (busy.has(d.id) || Math.hypot(pos.x - d.x, pos.z - d.z) > DEPOSIT_R + 1.2) continue;
        const D = DEPOSIT_TYPES[d.type];
        return `${D.name} (${richName(d.rich)}) · ${fmtRate(D.rate * d.rich)} ${RESOURCES[D.res].name}/min · mit ${deps.K('build')} ${D.machine === 'pumpe' ? 'eine Pumpe' : 'einen Bohrer'} daraufsetzen`;
      }
    }
    return '';
  }
  /* Lager-Fenster: Inhalt anzeigen, Rohstoffe ins Inventar nehmen oder einlagern */
  function openStorage() {
    const b = baseHere();
    if (!b) return;
    if (!b.store) b.store = {};
    const done = () => { refreshStatus(); deps.saved('lager'); };
    deps.openStorage?.({
      view: () => ({ cap: capOf(b), total: sumOf(b.store), items: { ...b.store } }),
      take(id, n) {
        const k = Math.min(b.store[id] || 0, n);
        if (k <= 0) return;
        addItem(id, k); b.store[id] -= k; if (!b.store[id]) delete b.store[id];
        addXp(Math.ceil(k / XP.takePer));
        bus.emit('base', { kind: 'take', t: 'lager', n: k });
        done();
      },
      put(id, n) {
        const k = Math.min(count(id), n, capOf(b) - sumOf(b.store));
        if (k <= 0 || !takeItems({ [id]: k })) return;
        b.store[id] = (b.store[id] || 0) + k;
        done();
      },
    });
  }
  const toggleOn = (r) => { r.on = r.on === false; refreshStatus(); deps.saved('maschine'); };
  /* Fenster einer Fabrik: Rezept wählen, ein- und ausschalten */
  function openFactory(r) {
    const b = baseHere();
    deps.openFactory?.({
      view() {
        const T = T_(r), g = grid(key, b), m = machineState(r, b, g), store = b.store || {};
        return { name: T.name, icon: BUILDINGS[r.t].icon, on: r.on !== false, why: m.why, lamp: m.lamp, power: T.power, use: g.use, supply: g.supply, rcp: r.rcp, job: r.job, prog: r.job ? r.k / RECIPES[r.job].time : 0,
          speed: (T.speed || 1) * speedMod(r), gain: gainMod(r),
          cards: recipesOf(r.t).map((id) => ({ id, n: RECIPES[id].n, in: Object.entries(RECIPES[id].in).map(([k, n]) => ({ id: k, n, have: store[k] || 0 })), time: RECIPES[id].time / ((T.speed || 1) * speedMod(r)), have: store[id] || 0, manual: !!RECIPES[id].manual, price: PRICE[id] })) };
      },
      setRecipe(id) { if (r.rcp === id) return; r.rcp = id; if (r.job && id !== 'auto' && r.job !== id) cancelJob(r, b); refreshStatus(); deps.saved('maschine'); },
      toggle: () => toggleOn(r),
      upgrade: () => openUpgrade(r),
    });
  }
  /* Fenster des Terminals: was verkauft wird und wie viel im Lager bleibt */
  function openTerminal(r) {
    const b = baseHere();
    deps.openTerminal?.({
      view() {
        const T = T_(r), g = grid(key, b), m = machineState(r, b, g), store = b.store || {}, seen = new Set([...Object.keys(store), ...Object.keys(r.sell)]);
        for (const q of b.list) { if (isMiner(q)) Object.keys(q.y || {}).forEach((id) => seen.add(id)); if (isFactory(q)) recipesOf(q.t).forEach((id) => seen.add(id)); }
        const made = new Set(b.list.filter(isFactory).flatMap((q) => recipesOf(q.t)));
        return { name: T.name, on: r.on !== false, why: m.why, lamp: m.lamp, every: Math.round(everyOf(r)), load: T.load, gain: gainMod(r), rate: earnRate(key), got: r.got || 0,
          rows: GROUPS.flatMap((grp) => Object.keys(RESOURCES).filter((id) => RESOURCES[id].group === grp && PRICE[id] && seen.has(id) && (store[id] || made.has(id) || !(id in r.sell))))
            .map((id) => ({ id, n: store[id] || 0, price: PRICE[id], sell: id in r.sell, keep: r.sell[id] ?? SELL_KEEP })) };
      },
      toggleSell(id) { if (id in r.sell) delete r.sell[id]; else r.sell[id] = SELL_KEEP; refreshStatus(); deps.saved('handel'); },
      stepKeep(id) { if (!(id in r.sell)) return; r.sell[id] = KEEP_STEPS[(KEEP_STEPS.indexOf(r.sell[id]) + 1) % KEEP_STEPS.length]; refreshStatus(); deps.saved('handel'); },
      toggle: () => toggleOn(r),
      upgrade: () => openUpgrade(r),
    });
  }
  /* Fenster eines Felds oder Gewächshauses: Pflanze wählen, Dünger, ernten */
  function openCrop(r) {
    const b = baseHere();
    deps.openCrop?.({
      view() {
        const T = T_(r), g = grid(key, b), m = machineState(r, b, g), store = b.store || {}, lv = level();
        const reach = b.list.filter((h) => isHarvester(h) && fieldsOf(h, [r]).length).length;
        return { name: T.name, icon: BUILDINGS[r.t].icon, on: r.on !== false, needsPower: powerOf(r) < 0, why: m.why, lamp: m.lamp, crop: r.crop, g: r.g, ripe: r.g >= 1, amount: cropAmount(r), fed: r.fed, feed: r.feed, feedHave: store[FEED.id] || 0, feedGain: FEED.gain, reach,
          cards: cropsFor(BUILDINGS[r.t].house).map((id) => ({ id, name: CROPS[id].name, desc: CROPS[id].desc, level: CROPS[id].level, lock: CROPS[id].level > lv, time: growTime(r, id), n: cropAmount(r, id, r.feed && store[FEED.id] > 0), price: PRICE[id], have: (store[id] || 0) + count(id) })) };
      },
      setCrop(id) {
        if (r.crop === id || CROPS[id].level > level()) return;
        if (r.g >= 1) harvestByHand(r);                       // Reifes nicht verlieren
        r.crop = id; sow(r, b.store); refreshStatus(); deps.saved('feld');
      },
      toggleFeed() { r.feed = !r.feed; if (r.feed && !r.fed && r.g < 0.05) sow(r, b.store); refreshStatus(); deps.saved('feld'); },
      harvest: () => harvestByHand(r),
      toggle: () => toggleOn(r),
      upgrade: () => openUpgrade(r),
    });
  }
  /* Kennzahlen einer Maschine für das Ausbau-Fenster (q = Eintrag mit gedachter Stufe oder gedachten Modulen) */
  function figures(q) {
    const T = T_(q), out = [];
    if (isMiner(q)) for (const [id, v] of Object.entries(q.y || {}).slice(0, 3)) out.push([RESOURCES[id].name, `${fmtRate(v * rateOf(q))}/min`]);
    if (isFactory(q)) out.push(['Tempo', `× ${fmtRate((T.speed || 1) * speedMod(q))}`], ['Ausbeute', `${Math.round(gainMod(q) * 100)} %`]);
    if (isTrade(q)) out.push(['Flug alle', `${Math.round(everyOf(q))} s`], ['Fracht', `${T.load} Stück`], ['Preise', `${Math.round(gainMod(q) * 100)} %`]);
    if (isCrop(q)) out.push(['Reif in', leftText(growTime(q))], ['Ernte', `${cropAmount(q, q.crop, false)} Stück`]);
    if (isHarvester(q)) out.push(['Reichweite', `${T.range} m`], ['Je Feld', `${Math.round(harvestPlan(q, 10).all)} s`], ['Ernte', `${Math.round(gainMod(q) * 100)} %`]);
    if (T.hopper) out.push(['Behälter', `${T.hopper}`]);
    if (T.power) out.push(['Strom', `${-powerOf(q)} kW`]);
    return out;
  }
  const leftText = (s) => (s >= 90 ? `${(s / 60).toFixed(1).replace('.0', '').replace('.', ',')} min` : `${Math.round(s)} s`);
  /* Ausbau-Fenster einer Maschine: nächste Stufe, Module, Ein/Aus, Behälter von Hand leeren */
  function openUpgrade(r) {
    const b = baseHere();
    const pair = (q) => {
      const now = Object.fromEntries(figures(r)), next = Object.fromEntries(figures(q));
      return Object.keys({ ...now, ...next }).map((name) => ({ name, now: now[name] ?? '–', next: (next[name] ?? '–') !== (now[name] ?? '–') ? next[name] ?? '–' : '', cost: name === 'Strom' }));
    };
    deps.openUpgrade?.({
      view() {
        const T = T_(r), B = BUILDINGS[r.t], m = machineState(r, b, grid(key, b)), u = upgradeInfo(r), buf = sumOf(r.buf || {});
        return { name: T.name, icon: B.icon, tier: r.tier + 1, tiers: B.tiers.map((x) => x.name), on: r.on !== false, needsPower: (T.power || 0) < 0, why: m.why, lamp: m.lamp, figures: pair(r), coins: coinCount(), level: level(), have,
          next: u.done ? null : { name: u.T.name, desc: u.T.desc, coins: u.T.coins, items: u.T.items, why: u.why, figures: pair({ ...r, tier: r.tier + 1 }).filter((f) => f.next) },
          mods: Object.entries(MODS).map(([kind, M]) => {
            const n = modOf(r, kind), i = moduleInfo(r, kind);
            return { kind, name: M.name, desc: isTrade(r) && kind === 'ertrag' ? 'Bessere Preise für jede Ware.' : M.desc, n, max: MOD_MAX, coins: i.C?.coins, items: i.C?.items, why: i.why || '', figures: i.done ? [] : pair({ ...r, mod: { ...r.mod, [kind]: n + 1 } }).filter((f) => f.next) };
          }),
          buf, bufText: Object.entries(r.buf || {}).map(([id, n]) => `${n} ${RESOURCES[id].name}`).join(', ') };
      },
      upgrade: () => { const t = r.tier; upgrade(r); return r.tier > t; },
      module: (kind) => addModule(r, kind),
      toggle: () => toggleOn(r),
      /* Behälter von Hand leeren */
      take() {
        const n = sumOf(r.buf || {});
        if (!n) return;
        for (const [id, k] of Object.entries(r.buf)) addItem(id, k);
        addXp(Math.ceil(n / XP.takePer)); deps.effects.harvest();
        bus.emit('base', { kind: 'take', t: r.t, n });
        r.buf = {}; refreshStatus(); deps.saved('maschine');
      },
    });
  }

  /* ---------- Übersicht (Pausenmenü) ---------- */
  function overview(nameOf) {
    const out = [];
    for (const [k, b] of Object.entries(st.bases)) {
      const home = k === deps.startKey();
      out.push(summary(k, b.list, home, nameOf(k)));
    }
    if (!st.bases[deps.startKey()]) out.unshift(summary(deps.startKey(), [], true, nameOf(deps.startKey())));
    return out;
  }
  function summary(k, list, home, name) {
    const b = st.bases[k], g = grid(k, b), types = {};
    let run = 0, machines = 0;
    for (const r of list) {
      const T = tierOf(r.t, r.tier);
      const nm = T.name; types[nm] = (types[nm] || 0) + 1;
      if (BUILDINGS[r.t].machine && !isCrop(r)) { machines++; if (machineState(r, b, g).run) run++; }
    }
    const goods = Object.entries(b?.store || {}).sort((a, c) => c[1] - a[1]).slice(0, 6).map(([id, n]) => ({ id, n }));
    return { key: k, name, home, here: k === key, main: home ? MAIN_TIERS[st.main].name : 'Basis-Bake', count: list.length, power: g.supply, use: g.use, ok: g.ok,
      store: capOf(b), stored: sumOf(b?.store || {}), goods, machines, run,
      types: Object.entries(types).map(([n, c]) => ({ n, c })), earn: earnRate(k), fields: list.filter(isCrop).length, harvest: list.reduce((a, r) => a + (isCrop(r) && r.g >= 1 ? cropAmount(r) : 0), 0) };
  }

  return {
    attach, interact, catalog, overview, resume,
    /* Bänder sofort fertig verlegen (beim Laden, solange noch nichts zu sehen ist) */
    finishRoutes: () => routeStep(1e6),
    buildFrame,
    /* Jedes Bild im Spiel (alle Zustände): Förderung aller Basen im Sekundentakt, Vorkommen, Staub und Klang hier */
    sim(dt, focus, night = 0) {
      if (!key) return;
      // Pause, Fenster oder Tab im Hintergrund: die Zeit dazwischen nachholen
      const rep = resume();
      if (rep) { refreshStatus(); deps.away?.(rep); }
      if (depo?.update(focus)) syncGrass();
      if ((simT += dt) >= 1) {
        const step = Math.min(simT, 5); simT = 0; farT += step;
        const far = farT >= FAR_STEP ? farT : 0;
        for (const k in st.bases) if (k === key) simBase(k, st.bases[k], step); else if (far) simBase(k, st.bases[k], far);
        if (far) farT = 0;
        refreshStatus();
      }
      const fr = world && frame();
      if (fr && Math.hypot(focus.x - fr.x, focus.z - fr.z) < 600) { routeStep(ROUTE_MS); world.tick(dt, focus, night); transport?.tick(dt, focus); }
      machineFx(dt, focus);
    },
    /* Anzeige im HUD: Strom und Lager der Basis hier (null = keine Basis) */
    hudInfo() {
      if (!key || !frame()) return null;
      const b = baseHere(), g = grid(key, b);
      if (!b?.list.length && !g.supply && !g.use) return null;      // noch keine Basis: nichts anzuzeigen
      let run = 0, machines = 0;
      const share = b && sharesOf(b, capOf(b));
      for (const r of b?.list || []) if (BUILDINGS[r.t].machine && !isCrop(r)) { machines++; if (machineState(r, b, g, share).run) run++; }
      return { supply: g.supply, use: g.use, ok: g.ok, cap: capOf(b), total: sumOf(b?.store || {}), run, machines, earn: earnRate(key) };
    },
    /* Strom am Hof reicht? (Sammelmaschine an der Hütte) */
    homePowerOk: () => grid(deps.startKey(), st.bases[deps.startKey()]).ok,
    deposits: () => depo?.list() || [],
    /* Vorrat (Inventar und Lager hier), damit bezahlen, Gebäude einer Art in allen Basen (Prompt 18) */
    have, pay: (items) => pay({ items }),
    buildings: (t) => Object.values(st.bases).reduce((n, b) => n + b.list.filter((r) => r.t === t).length, 0),
    get selected() { return sel.t; },
    select(t) { sel.t = t; sel.armed = null; const fr = frame(); if (fr && sel.grid) sel.rot = fr.rot + Math.round(wrapA(deps.foot.p.yaw - fr.rot + Math.PI) / STEP_ROT) * STEP_ROT; else sel.rot = deps.foot.p.yaw + Math.PI; },
    clear() { sel.t = null; sel.armed = null; ghost.hide(); },
    upgradeMain,
    get main() { return st.main; },
    /* Boden für das Schiff: Landeplatz-Platten (sonst -Infinity) */
    floorBelow(p) {
      if (!world) return -Infinity;
      for (const it of world.list()) {
        if (!BUILDINGS[it.rec.t].flat && it.rec.t !== 'landeplatz') continue;
        const [w, d] = BUILDINGS[it.rec.t].size, c = Math.cos(it.rec.r), s = Math.sin(it.rec.r), dx = p.x - it.rec.x, dz = p.z - it.rec.z;
        if (Math.abs(dx * c - dz * s) < w / 2 && Math.abs(dx * s + dz * c) < d / 2) return it.site.floor;
      }
      return -Infinity;
    },
    /* feste Körper der Gebäude und Förderbänder in der Nähe (Kästen wie bei der Hütte) */
    solidsNear(p) {
      if (!allSolids.length) return null;
      const fr = frame();
      if (fr && Math.hypot(p.x - fr.x, p.z - fr.z) > fr.radius + 20) return null;
      return allSolids;
    },
    near(p) { const fr = frame(); return !!fr && Math.hypot(p.x - fr.x, p.z - fr.z) < fr.radius + 10; },
    hasBase: () => !!frame(),
    serialize: () => ({ v: 2, main: st.main, next: st.next, at: st.at || Date.now(), bases: JSON.parse(JSON.stringify(st.bases)) }),
    /* d = Daten der Welt (null = neue Welt), saved = Uhrzeit des Spielstands (ms) */
    restore(d, saved = 0) {
      const b = d?.base, at = +(b?.at || saved || 0);
      st.at = d && Number.isFinite(at) && at > 0 && at <= Date.now() ? at : Date.now();
      st.main = Math.max(0, Math.min(MAIN_TIERS.length - 1, Math.floor(b?.main || 0)));
      st.next = Math.max(1, Math.floor(b?.next || 1));
      st.bases = {}; earned.clear();
      if (b?.bases && typeof b.bases === 'object') {
        for (const [k, v] of Object.entries(b.bases)) {
          const nums = (o) => { const out = {}; if (o && typeof o === 'object') for (const [id, n] of Object.entries(o)) if (RESOURCES[id] && Number.isFinite(+n) && +n > 0) out[id] = +n; return out; };
          const ints = (o) => { const out = nums(o); for (const id in out) out[id] = Math.floor(out[id]); for (const id in out) if (!out[id]) delete out[id]; return out; };
          const list = (v?.list || []).filter((r) => BUILDINGS[r?.t] && [r.x, r.z, r.r].every(Number.isFinite))
            .map((r) => {
              const rec = { u: Math.floor(r.u) || st.next++, t: r.t, tier: Math.max(0, Math.min(maxTier(r.t), Math.floor(r.tier || 0))), x: r.x, z: r.z, r: r.r, ...(BUILDINGS[r.t].machine ? modRestore(r.mod) : {}) };
              if (isCrop(r) || isHarvester(r)) Object.assign(rec, { on: r.on !== false }, farmRestore(r));
              else if (!isMiner(r) && BUILDINGS[r.t].machine) Object.assign(rec, { on: r.on !== false }, factoryRestore(r));
              else if (BUILDINGS[r.t].machine) Object.assign(rec, { res: RESOURCES[r.res] ? r.res : 'eisen', y: nums(r.y), on: r.on !== false, buf: ints(r.buf), acc: nums(r.acc), tx: +r.tx || 0, ...(typeof r.d === 'string' ? { d: r.d } : {}) });
              // Terminals aus Spielständen vor 4.33 kennen die Ernte und die neuen Waren noch nicht
              if (isTrade(r) && !(b.v >= 2)) for (const id of ['proviant', 'delikatessen', 'korn', 'melone', 'safran', 'beeren']) if (sellsByDefault(id) && !(id in rec.sell)) rec.sell[id] = SELL_KEEP;
              if (rec.y && BUILDINGS[r.t].machine === 'drill') rec.y = withSand(r.t, rec.res, rec.y[rec.res] || 1);       // Bohrer aus Spielständen vor 4.32
              return rec;
            });
          if (list.length) st.bases[k] = { list, store: ints(v.store) };
        }
      }
      for (const v of Object.values(st.bases)) for (const r of v.list) st.next = Math.max(st.next, r.u + 1);
      sel.t = null; ghost.hide();
    },
    /* nur zum Testen (?dev): Gebäude ohne Kosten und Prüfung aufstellen, Prüfung einer Lage abfragen */
    debug: () => ({ st, key, start, world, depo, transport, routing }),
    devRoute() { const t0 = performance.now(), long = []; let n = 0; syncTransport(); while (routing) { const t = performance.now(); routeStep(0); const d = performance.now() - t; if (d > 14) long.push([n, Math.round(d)]); n++; } return { ms: Math.round(performance.now() - t0), n, long }; },
    devSim: (sec, step = 1) => { for (let s = 0; s < sec; s += step) for (const [k, b] of Object.entries(st.bases)) simBase(k, b, step); refreshStatus(); },
    devOpen(rec, up = false) { if (up || isHarvester(rec) || isMiner(rec)) openUpgrade(rec); else if (isFactory(rec)) openFactory(rec); else if (isTrade(rec)) openTerminal(rec); else if (isCrop(rec)) openCrop(rec); else openStorage(); },
    devAway: (sec) => { st.at = Date.now() - sec * 1000; },
    devPlace(t, x, z, r = 0, tier = 0) {
      const base = st.bases[key] || (st.bases[key] = { list: [] });
      const rec = { u: st.next++, t, tier, x, z, r };
      if (BUILDINGS[t].machine) Object.assign(rec, { on: true }, machineSetup(t, x, z));
      base.list.push(rec); clearFlora(t, x, z, r); ensureWorld().add(rec, false); syncDeposits(); syncTransport(); refreshStatus(); syncGrass();
      return rec;
    },
    devCheck: (t, x, z, r) => check(t, x, z, r),
  };
}
