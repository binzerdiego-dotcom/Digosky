/* Basis-Ausbau (Prompt 16): Basen, Gebäude, Bau-Modus, Ausbau des Hauptgebäudes.
   - Heimatbasis auf dem Startplaneten rund um die Hütte (Hütte → Haus → Basis-Zentrale, js/models/house.js).
   - Auf anderen Planeten gründet eine Basis-Bake eine neue Basis (Bau-Radius um die Bake).
   - Bau-Modus (Spielzustand 'build'): Gebäude aus dem Bau-Menü wählen, Vorschau grün/rot vor sich aufs Gelände
     setzen, Raster (0,5 m, 15°) oder frei drehen, bauen mit Animation. Ohne Auswahl: auf ein Gebäude schauen und
     ausbauen oder abreissen.
   Kosten aus Münzen und Rohstoffen, Mindest-Level, manche Ausbauten brauchen andere Gebäude (Werkstatt, Energie).
   Gehört zur Welt: base = { main: Stufe des Hauptgebäudes, next: nächste Nummer,
     bases: { 'System:Planet': { list: [{ u, t, tier, x, z, r, p? }] } } } – p = Ernte im Gewächshaus { n, t }.
   Abbau, Energie, Lager (Prompt 17a): Bohrer und Pumpen stehen auf Erzvorkommen (js/world/deposits.js), der
   Pflanzensammler irgendwo in der Basis. Je Basis ein Stromnetz (Erzeuger gegen Verbraucher): reicht der Strom
   nicht, steht alles. Gefördert wird ins Lager der Basis (Summe aller Lager-Gebäude), sonst in den Behälter
   an der Maschine. Simuliert wird jede Basis (auch auf anderen Planeten), solange gespielt wird, im Sekundentakt.
   Zusätzlich je Basis: store { rohstoff: anzahl }, je Maschine: res, d (Vorkommen), y { rohstoff: je Minute },
   on (eingeschaltet), buf (Behälter), acc (angefangene Stücke).
   Meldet Taten über den Bus: 'base' mit { kind: 'build' | 'upgrade' | 'main' | 'remove' | 'harvest' | 'take', t }. */
import * as THREE from 'three';
import { bus } from '../core/bus.js';
import { origin } from '../core/origin.js';
import { count, takeItems, addItem } from './inventory.js';
import { level, coinCount, spendCoins, addXp } from './progress.js';
import { BUILDINGS, MAIN_TIERS, BEACON_RADIUS, CATEGORIES, tierOf, maxTier } from './buildings.js';
import { RESOURCES, PLANT_YIELD } from '../world/resources.js';
import { createBaseScene, createGhost, siteOf, obb, overlap, frameOf } from '../world/base.js';
import { DEPOSIT_TYPES, DEPOSIT_R, depositsNear, depositById, createDepositScene, richName } from '../world/deposits.js';

const GRID = 0.5, STEP_ROT = Math.PI / 12, REACH = 24;
const XP = { build: 20, perLevel: 8, upgrade: 40, deco: 4, main: [0, 150, 400], harvest: 1, takePer: 5 };
const HUT_GEN = 6, CAMP_USE = 1;                 // Generator an der Hütte (kW) und Verbrauch der Sammelmaschine am Hof
const WATER_RATE = 8, PLANT_R = 20;              // Wasser je Minute an der Pumpe, Reichweite des Pflanzensammlers (m)
const EMPTY_EVERY = 12;                          // so oft (s) wird der Behälter einer Maschine ins Lager geleert
const sumOf = (o) => { let n = 0; for (const k in o) n += o[k]; return n; };
const fmtRate = (r) => (r >= 10 ? Math.round(r) : r.toFixed(1).replace('.', ','));
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/* Kosten-Zeile für Hinweise: „120 Münzen · Holz 8/14 · Stein 6/6“ */
export function costLine(t) {
  const parts = [];
  if (t.coins) parts.push(`${Math.min(coinCount(), t.coins)}/${t.coins} Münzen`);
  for (const [id, n] of Object.entries(t.items || {})) parts.push(`${RESOURCES[id].name} ${Math.min(count(id), n)}/${n}`);
  return parts.join(' · ');
}
const affordable = (t) => coinCount() >= (t.coins || 0) && Object.entries(t.items || {}).every(([id, n]) => count(id) >= n);
function missing(t) {
  const out = [];
  if (coinCount() < (t.coins || 0)) out.push(`${t.coins - coinCount()} Münzen`);
  for (const [id, n] of Object.entries(t.items || {})) if (count(id) < n) out.push(`${n - count(id)} ${RESOURCES[id].name}`);
  return out.join(', ');
}
function pay(t) {
  if (!affordable(t)) return false;
  if (!takeItems(t.items || {})) return false;
  if (t.coins && !spendCoins(t.coins)) { for (const [id, n] of Object.entries(t.items || {})) addItem(id, n); return false; }
  return true;
}

/* deps: { scene, terrain(), hut(), veg(), rocks(), grass(), camera, foot, hud, K(aktion), label(aktion),
           effects: { puff(spots), hammer(n), harvest(), place(), dust(p, farbe), steam(p), hum(stärke), powerFail(netz) },
           saved(grund), here() → { key, start, ok, why }, hutPower() → Generator an der Hütte läuft?,
           campUse() → Sammelmaschine am Hof gebaut?, openStorage(ansicht) } */
export function createBase(deps) {
  const st = { main: 0, next: 1, bases: {} };
  let key = null, world = null, start = false;
  const ghost = createGhost(deps.scene);
  const sel = { t: null, rot: 0, grid: true, armed: null, armT: 0, rotHeld: 0 };
  const camW = new THREE.Vector3(), dirW = new THREE.Vector3(), up = new THREE.Vector3();

  const baseHere = () => (key ? st.bases[key] || null : null);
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
  let depo = null, lastOk = null, simT = 0, fxT = 0;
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
      const pw = T_(r).power || 0;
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
  /* Förderung einer neuen Maschine festlegen (Vorkommen, Rohstoff, Menge je Minute) */
  function machineSetup(t, x, z) {
    const m = BUILDINGS[t].machine;
    if (m === 'plants') { const y = plantYield(x, z); return { res: Object.entries(y).sort((a, b) => b[1] - a[1])[0][0], y }; }
    const dep = freeDeposits(t, x, z, 1)[0];
    if (dep) { const D = DEPOSIT_TYPES[dep.type]; return { d: dep.id, res: D.res, y: { [D.res]: +(D.rate * dep.rich).toFixed(3) } }; }
    return { res: 'wasser', y: { wasser: WATER_RATE } };
  }
  /* Zustand einer Maschine: läuft sie, Farbe der Lampe, Füllstand des Behälters, Grund */
  function machineState(r, b, g) {
    const T = T_(r), buf = sumOf(r.buf || {}), fill = buf / (T.hopper || 1), cap = capOf(b), full = buf >= T.hopper && sumOf(b.store || {}) >= cap;
    if (r.on === false) return { run: false, lamp: 'off', fill, why: 'Ausgeschaltet' };
    if (!g.ok) return { run: false, lamp: 'err', fill, why: 'Kein Strom' };
    if (full) return { run: false, lamp: 'full', fill, why: cap ? 'Lager und Behälter voll' : 'Behälter voll · baue ein Lager' };
    return { run: true, lamp: 'ok', fill, why: 'Läuft' };
  }
  /* Eine Basis eine Zeit lang arbeiten lassen (step Sekunden) */
  function simBase(k, b, step) {
    const g = grid(k, b), cap = capOf(b), store = b.store || (b.store = {});
    let total = sumOf(store);
    for (const r of b.list) {
      const T = T_(r);
      if (!BUILDINGS[r.t].machine) continue;
      // Gefördert wird in den Behälter an der Maschine; alle 12 s (oder wenn er voll ist) geht er ins Lager
      const buf = r.buf || (r.buf = {});
      r.tx = (r.tx || 0) + step;
      if ((r.tx >= EMPTY_EVERY || sumOf(buf) >= T.hopper) && total < cap) {
        r.tx = 0;
        for (const id of Object.keys(buf)) {
          const n = Math.min(buf[id], cap - total);
          if (n > 0) { store[id] = (store[id] || 0) + n; buf[id] -= n; total += n; }
          if (!buf[id]) delete buf[id];
        }
      }
      if (!r.y || r.on === false || !g.ok) continue;
      const acc = r.acc || (r.acc = {});
      for (const [id, perMin] of Object.entries(r.y)) {
        acc[id] = (acc[id] || 0) + perMin * (T.rate || 1) * step / 60;
        while (acc[id] >= 1) {
          if (sumOf(buf) < T.hopper) buf[id] = (buf[id] || 0) + 1;
          else if (total < cap) { store[id] = (store[id] || 0) + 1; total++; }
          else { acc[id] = 1; break; }                     // alles voll: die Maschine wartet
          acc[id] -= 1;
        }
      }
    }
  }
  /* Lampen, Bewegung und Füllstände der Gebäude hier nachführen; Stromausfall einmal melden */
  function refreshStatus() {
    if (!key) return;
    const b = baseHere(), g = grid(key, b);
    if (world && b) {
      const cap = capOf(b), total = sumOf(b.store || {});
      for (const r of b.list) {
        if (BUILDINGS[r.t].machine) { const m = machineState(r, b, g); world.setStatus(r.u, m.run, m.lamp, m.fill); }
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
      if (!m) continue;
      const k = world.runK(r.u), d = Math.hypot(focus.x - r.x, focus.z - r.z);
      if (k <= 0.05 || d > 90) continue;
      hum = Math.max(hum, k * Math.max(0, 1 - d / 60) * (m === 'drill' ? 1 : 0.6));
      if (!puff) continue;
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
    g.setHoles([...(world ? world.holes() : []), ...(start && deps.hut() ? deps.hut().holes() : []), ...dh]);
  }
  /* Planet betreten (oder Spielstand geladen): Gebäude dieses Planeten aufstellen */
  function attach(k, isStart) {
    world?.dispose(); world = null;
    depo?.dispose(); depo = null; lastOk = null;
    key = k; start = isStart;
    const t = deps.terrain();
    if (!t) return;
    if (k && !t.profile.noGround) depo = createDepositScene(deps.scene, t, deps.rocks());
    deps.hut()?.setTier(st.main);
    const list = recs();
    if (list.length) {
      world = createBaseScene(deps.scene, t);
      for (const r of list) world.add(r, false);
    }
    syncDeposits();
    refreshStatus();
    syncGrass();
  }
  function ensureWorld() { if (!world) world = createBaseScene(deps.scene, deps.terrain()); return world; }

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
    if (BUILDINGS[t].machine) Object.assign(rec, machineSetup(t, x, z), { on: true, buf: {}, acc: {} });
    base.list.push(rec);
    ensureWorld().add(rec, true);
    syncDeposits(); refreshStatus();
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
  function upgrade(rec) {
    const { T, why, done } = upgradeInfo(rec);
    if (done) return;
    if (why) { deps.hud.toast(`${T.name}: ${why}`, 2.6); return; }
    if (!pay(T)) return;
    rec.tier++;
    world.update(rec);
    refreshStatus();
    const c = world.centerOf(rec.u, 0.6);
    deps.effects.puff([c, { ...c, y: c.y + 1.5 }]);
    deps.effects.hammer(5);
    addXp(XP.upgrade + T.level * XP.perLevel);
    bus.emit('base', { kind: 'upgrade', t: rec.t });
    deps.hud.toast(`Ausgebaut: ${T.name}`, 2.4);
    deps.saved('ausbau');
  }
  function removeRec(rec) {
    if (rec.t === 'bake' && recs().length > 1) { deps.hud.toast('Erst alle anderen Gebäude dieser Basis abreissen', 2.6); return; }
    // die Hälfte der Rohstoffe aller Stufen kommt zurück (keine Münzen)
    for (let i = 0; i <= rec.tier; i++) for (const [id, n] of Object.entries(tierOf(rec.t, i).items || {})) addItem(id, Math.floor(n / 2));
    // Inhalt des Behälters zurück ins Inventar; was nach dem Abriss eines Lagers nicht mehr hineinpasst, auch
    for (const [id, n] of Object.entries(rec.buf || {})) addItem(id, n);
    const c = world.centerOf(rec.u, 0.5);
    world.remove(rec.u);
    const b = baseHere();
    b.list = b.list.filter((r) => r !== rec);
    if (b.store) {
      let over = sumOf(b.store) - capOf(b);
      for (const id of Object.keys(b.store)) { if (over <= 0) break; const n = Math.min(over, b.store[id]); addItem(id, n); b.store[id] -= n; over -= n; if (!b.store[id]) delete b.store[id]; }
    }
    if (!b.list.length) delete st.bases[key];
    syncDeposits(); refreshStatus();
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
      if (c.ok && BUILDINGS[sel.t].machine) {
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
    if (hit('buildUpgrade') && !u.done) upgrade(rec);
    if (hit('buildRemove')) {
      if (sel.armed === rec.u) { sel.armed = null; removeRec(rec); return buildFrame(0, { hit: () => false, held: () => false }); }
      sel.armed = rec.u; sel.armT = 2.5;
    }
    if (hit('buildCancel')) return { exit: true };
    let tierTxt = BUILDINGS[rec.t].tiers.length > 1 ? ` · Stufe ${rec.tier + 1}/${BUILDINGS[rec.t].tiers.length}` : '';
    if (rec.y) tierTxt += ' · ' + Object.entries(rec.y).map(([id, v]) => `${RESOURCES[id].name} ${fmtRate(v * (cur.rate || 1))}/min`).join(', ');
    return {
      title: cur.name + tierTxt, target: true,
      cost: u.done ? '' : `Ausbau → ${u.T.name}: ${costLine(u.T)}`, ok: u.done || !u.why, why: u.done ? 'Höchste Stufe erreicht' : u.why,
      keys: (u.done ? '' : `${K('buildUpgrade')} Ausbauen · `) + `${K('buildRemove')} ${sel.armed === rec.u ? 'Nochmal: wirklich abreissen' : 'Abreissen'} · ${menu}`,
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
      }
      cards.push({ t, cat: B.cat, icon: B.icon, name: T.name, desc: T.desc, level: T.level, lock, coins: T.coins || 0, items: T.items, ok: !lock && affordable(T),
        built: n, tiers: B.tiers.map((x) => x.name), power: T.power, size: B.size, note });
    }
    const m = mainInfo();
    return { cards, cats: CATEGORIES, main: m && !m.done ? { name: m.T.name, from: m.from, desc: m.T.desc, coins: m.T.coins, items: m.T.items, why: m.why, level: m.T.level }
      : m?.done ? { done: true, name: m.name } : null, beaconOnly: !fr && !start, home: start, coins: coinCount(), level: lv };
  }

  /* ---------- Gewächshaus: wächst beim Spielen, mit [E] ernten ---------- */
  function tick(dt) {
    world?.tick(dt);
    if (key && !grid(key, baseHere()).ok) return;            // ohne Strom wächst nichts
    for (const r of recs()) {
      const prod = tierOf(r.t, r.tier).prod;
      if (!prod) continue;
      const p = r.p || (r.p = { n: 0, t: 0 });
      if (p.n >= prod.max) continue;
      if ((p.t += dt) >= prod.every) { p.t -= prod.every; p.n++; }
    }
  }
  function interact(pos, use) {
    if (!world) return '';
    for (const r of recs()) {
      const prod = tierOf(r.t, r.tier).prod;
      if (!prod || !r.p?.n) continue;
      const [w, d] = BUILDINGS[r.t].size;
      if (Math.hypot(pos.x - r.x, pos.z - r.z) > Math.max(w, d) / 2 + 1.6) continue;
      if (use) {
        addItem(prod.id, r.p.n); addXp(r.p.n * XP.harvest); deps.effects.harvest();
        bus.emit('base', { kind: 'harvest', t: r.t, n: r.p.n });
        r.p.n = 0; deps.saved('ernte');
        return '';
      }
      return `${deps.K('interact')} ${RESOURCES[prod.id].name} ernten · ${r.p.n} Stück${r.p.n >= prod.max ? ' (voll)' : ''}`;
    }
    const b = baseHere(), K = deps.K('interact');
    let best = null, bestD = 1e9;
    for (const r of recs()) {
      const B = BUILDINGS[r.t], T = T_(r);
      if (!B.machine && !T.store) continue;
      const [w, d] = B.size, dd = Math.hypot(pos.x - r.x, pos.z - r.z);
      if (dd < Math.max(w, d) / 2 + 1.5 && dd < bestD) { best = r; bestD = dd; }
    }
    if (best && BUILDINGS[best.t].machine) {
      const r = best, T = T_(r), m = machineState(r, b, grid(key, b)), buf = sumOf(r.buf || {});
      // Behälter von Hand leeren nur, wenn das Lager fehlt oder voll ist; sonst schaltet [E] die Maschine
      const takeIt = buf > 0 && sumOf(b.store || {}) >= capOf(b);
      const what = Object.entries(r.y || {}).map(([id, v]) => `${RESOURCES[id].name} ${fmtRate(v * (T.rate || 1))}/min`).join(', ');
      if (use) {
        if (takeIt) {
          for (const [id, n] of Object.entries(r.buf)) addItem(id, n);
          addXp(Math.ceil(buf / XP.takePer)); deps.effects.harvest();
          bus.emit('base', { kind: 'take', t: r.t, n: buf });
          r.buf = {};
        } else {
          r.on = r.on === false;
          deps.hud.toast(`${T.name} ${r.on ? 'eingeschaltet' : 'ausgeschaltet'}`, 1.8);
        }
        refreshStatus(); deps.saved('maschine');
        return '';
      }
      const act = takeIt ? `${K} ${buf} ${RESOURCES[Object.keys(r.buf)[0]].name}${Object.keys(r.buf).length > 1 ? ' u. a.' : ''} nehmen` : `${K} ${r.on === false ? 'Einschalten' : 'Ausschalten'}`;
      return `${T.name} · ${what} · ${m.why} · Behälter ${buf}/${T.hopper} · ${act}`;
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
  /* Lager-Fenster: Inhalt anzeigen, Rohstoffe ins Inventar nehmen */
  function openStorage() {
    const b = baseHere();
    if (!b) return;
    const view = () => ({ cap: capOf(b), total: sumOf(b.store || {}), items: { ...(b.store || {}) } });
    deps.openStorage?.({
      view,
      take(id, n) {
        const have = b.store?.[id] || 0, k = Math.min(have, n);
        if (k <= 0) return;
        addItem(id, k); b.store[id] -= k; if (!b.store[id]) delete b.store[id];
        addXp(Math.ceil(k / XP.takePer));
        bus.emit('base', { kind: 'take', t: 'lager', n: k });
        refreshStatus(); deps.saved('lager');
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
      if (BUILDINGS[r.t].machine) { machines++; if (machineState(r, b, g).run) run++; }
    }
    const goods = Object.entries(b?.store || {}).sort((a, c) => c[1] - a[1]).slice(0, 6).map(([id, n]) => ({ id, n }));
    return { key: k, name, home, here: k === key, main: home ? MAIN_TIERS[st.main].name : 'Basis-Bake', count: list.length, power: g.supply, use: g.use, ok: g.ok,
      store: capOf(b), stored: sumOf(b?.store || {}), goods, machines, run,
      types: Object.entries(types).map(([n, c]) => ({ n, c })), harvest: list.reduce((a, r) => a + (r.p?.n || 0), 0) };
  }

  return {
    attach, tick, interact, catalog, overview,
    buildFrame,
    /* Jedes Bild im Spiel (alle Zustände): Förderung aller Basen im Sekundentakt, Vorkommen, Staub und Klang hier */
    sim(dt, focus) {
      if (!key) return;
      if (depo?.update(focus)) syncGrass();
      if ((simT += dt) >= 1) {
        const step = Math.min(simT, 5); simT = 0;
        for (const [k, b] of Object.entries(st.bases)) simBase(k, b, step);
        refreshStatus();
      }
      machineFx(dt, focus);
    },
    /* Anzeige im HUD: Strom und Lager der Basis hier (null = keine Basis) */
    hudInfo() {
      if (!key || !frame()) return null;
      const b = baseHere(), g = grid(key, b);
      let run = 0, machines = 0;
      for (const r of b?.list || []) if (BUILDINGS[r.t].machine) { machines++; if (machineState(r, b, g).run) run++; }
      return { supply: g.supply, use: g.use, ok: g.ok, cap: capOf(b), total: sumOf(b?.store || {}), run, machines };
    },
    /* Strom am Hof reicht? (Sammelmaschine an der Hütte) */
    homePowerOk: () => grid(deps.startKey(), st.bases[deps.startKey()]).ok,
    deposits: () => depo?.list() || [],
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
    /* feste Körper der Gebäude in der Nähe (Kästen wie bei der Hütte) */
    solidsNear(p) {
      if (!world || !world.solids.length) return null;
      const fr = frame();
      if (fr && Math.hypot(p.x - fr.x, p.z - fr.z) > fr.radius + 20) return null;
      return world.solids;
    },
    near(p) { const fr = frame(); return !!fr && Math.hypot(p.x - fr.x, p.z - fr.z) < fr.radius + 10; },
    hasBase: () => !!frame(),
    serialize: () => ({ main: st.main, next: st.next, bases: JSON.parse(JSON.stringify(st.bases)) }),
    /* d = Daten der Welt (null = neue Welt) */
    restore(d) {
      const b = d?.base;
      st.main = Math.max(0, Math.min(MAIN_TIERS.length - 1, Math.floor(b?.main || 0)));
      st.next = Math.max(1, Math.floor(b?.next || 1));
      st.bases = {};
      if (b?.bases && typeof b.bases === 'object') {
        for (const [k, v] of Object.entries(b.bases)) {
          const nums = (o) => { const out = {}; if (o && typeof o === 'object') for (const [id, n] of Object.entries(o)) if (RESOURCES[id] && Number.isFinite(+n) && +n > 0) out[id] = +n; return out; };
          const ints = (o) => { const out = nums(o); for (const id in out) out[id] = Math.floor(out[id]); for (const id in out) if (!out[id]) delete out[id]; return out; };
          const list = (v?.list || []).filter((r) => BUILDINGS[r?.t] && [r.x, r.z, r.r].every(Number.isFinite))
            .map((r) => {
              const rec = { u: Math.floor(r.u) || st.next++, t: r.t, tier: Math.max(0, Math.min(maxTier(r.t), Math.floor(r.tier || 0))), x: r.x, z: r.z, r: r.r, ...(r.p ? { p: { n: Math.max(0, Math.floor(r.p.n || 0)), t: +r.p.t || 0 } } : {}) };
              if (BUILDINGS[r.t].machine) Object.assign(rec, { res: RESOURCES[r.res] ? r.res : 'eisen', y: nums(r.y), on: r.on !== false, buf: ints(r.buf), acc: nums(r.acc), tx: +r.tx || 0, ...(typeof r.d === 'string' ? { d: r.d } : {}) });
              return rec;
            });
          if (list.length) st.bases[k] = { list, store: ints(v.store) };
        }
      }
      for (const v of Object.values(st.bases)) for (const r of v.list) st.next = Math.max(st.next, r.u + 1);
      sel.t = null; ghost.hide();
    },
    /* nur zum Testen (?dev): Gebäude ohne Kosten und Prüfung aufstellen, Prüfung einer Lage abfragen */
    debug: () => ({ st, key, start, world, depo }),
    devSim: (sec) => { for (const [k, b] of Object.entries(st.bases)) simBase(k, b, sec); refreshStatus(); },
    devPlace(t, x, z, r = 0, tier = 0) {
      const base = st.bases[key] || (st.bases[key] = { list: [] });
      const rec = { u: st.next++, t, tier, x, z, r };
      if (BUILDINGS[t].machine) Object.assign(rec, machineSetup(t, x, z), { on: true, buf: {}, acc: {} });
      base.list.push(rec); clearFlora(t, x, z, r); ensureWorld().add(rec, false); syncDeposits(); refreshStatus(); syncGrass();
      return rec;
    },
    devCheck: (t, x, z, r) => check(t, x, z, r),
  };
}
