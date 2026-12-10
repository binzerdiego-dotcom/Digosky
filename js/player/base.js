/* Basis-Ausbau (Prompt 16): Basen, Gebäude, Bau-Modus, Ausbau des Hauptgebäudes.
   - Heimatbasis auf dem Startplaneten rund um die Hütte (Hütte → Haus → Basis-Zentrale, js/models/house.js).
   - Auf anderen Planeten gründet eine Basis-Bake eine neue Basis (Bau-Radius um die Bake).
   - Bau-Modus (Spielzustand 'build'): Gebäude aus dem Bau-Menü wählen, Vorschau grün/rot vor sich aufs Gelände
     setzen, Raster (0,5 m, 15°) oder frei drehen, bauen mit Animation. Ohne Auswahl: auf ein Gebäude schauen und
     ausbauen oder abreissen.
   Kosten aus Münzen und Rohstoffen, Mindest-Level, manche Ausbauten brauchen andere Gebäude (Werkstatt, Energie).
   Gehört zur Welt: base = { main: Stufe des Hauptgebäudes, next: nächste Nummer,
     bases: { 'System:Planet': { list: [{ u, t, tier, x, z, r, p? }] } } } – p = Ernte im Gewächshaus { n, t }.
   Meldet Taten über den Bus: 'base' mit { kind: 'build' | 'upgrade' | 'main' | 'remove' | 'harvest', t }. */
import * as THREE from 'three';
import { bus } from '../core/bus.js';
import { origin } from '../core/origin.js';
import { count, takeItems, addItem } from './inventory.js';
import { level, coinCount, spendCoins, addXp } from './progress.js';
import { BUILDINGS, MAIN_TIERS, BEACON_RADIUS, CATEGORIES, tierOf, maxTier } from './buildings.js';
import { RESOURCES } from '../world/resources.js';
import { createBaseScene, createGhost, siteOf, obb, overlap, frameOf } from '../world/base.js';

const GRID = 0.5, STEP_ROT = Math.PI / 12, REACH = 24;
const XP = { build: 20, perLevel: 8, upgrade: 40, deco: 4, main: [0, 150, 400], harvest: 1 };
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
           effects: { puff(spots), hammer(n), harvest(), place() }, saved(grund), here() → { key, start, ok, why } } */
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

  /* ---------- Welt aufbauen ---------- */
  function syncGrass() {
    const g = deps.grass?.();
    if (!g?.setHoles) return;
    g.setHoles([...(world ? world.holes() : []), ...(start && deps.hut() ? deps.hut().holes() : [])]);
  }
  /* Planet betreten (oder Spielstand geladen): Gebäude dieses Planeten aufstellen */
  function attach(k, isStart) {
    world?.dispose(); world = null;
    key = k; start = isStart;
    const t = deps.terrain();
    if (!t) return;
    deps.hut()?.setTier(st.main);
    const list = recs();
    if (list.length) {
      world = createBaseScene(deps.scene, t);
      for (const r of list) world.add(r, false);
    }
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
    base.list.push(rec);
    ensureWorld().add(rec, true);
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
    const c = world.centerOf(rec.u, 0.5);
    world.remove(rec.u);
    const b = baseHere();
    b.list = b.list.filter((r) => r !== rec);
    if (!b.list.length) delete st.bases[key];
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
      const p = snapped(aimPoint()), c = check(sel.t, p.x, p.z, sel.rot);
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
      return {
        title: T.name, cost: costLine(T), ok: c.ok, why: c.why, grid: sel.grid,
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
    const tierTxt = BUILDINGS[rec.t].tiers.length > 1 ? ` · Stufe ${rec.tier + 1}/${BUILDINGS[rec.t].tiers.length}` : '';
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
      cards.push({ t, cat: B.cat, icon: B.icon, name: T.name, desc: T.desc, level: T.level, lock, coins: T.coins || 0, items: T.items, ok: !lock && affordable(T),
        built: n, tiers: B.tiers.map((x) => x.name), power: T.power, size: B.size });
    }
    const m = mainInfo();
    return { cards, cats: CATEGORIES, main: m && !m.done ? { name: m.T.name, from: m.from, desc: m.T.desc, coins: m.T.coins, items: m.T.items, why: m.why, level: m.T.level }
      : m?.done ? { done: true, name: m.name } : null, beaconOnly: !fr && !start, home: start, coins: coinCount(), level: lv };
  }

  /* ---------- Gewächshaus: wächst beim Spielen, mit [E] ernten ---------- */
  function tick(dt) {
    world?.tick(dt);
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
    return '';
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
    let power = home ? 0 : 0, use = 0, store = 0;
    if (home) use += Math.max(0, -(MAIN_TIERS[st.main].power || 0));
    const types = {};
    for (const r of list) {
      const T = tierOf(r.t, r.tier);
      if (T.power > 0) power += T.power; else use -= T.power || 0;
      store += T.store || 0;
      const nm = T.name; types[nm] = (types[nm] || 0) + 1;
    }
    if (home) power += 6;               // der Generator an der Hütte
    return { key: k, name, home, here: k === key, main: home ? MAIN_TIERS[st.main].name : 'Basis-Bake', count: list.length, power, use, store,
      types: Object.entries(types).map(([n, c]) => ({ n, c })), harvest: list.reduce((a, r) => a + (r.p?.n || 0), 0) };
  }

  return {
    attach, tick, interact, catalog, overview,
    buildFrame,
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
          const list = (v?.list || []).filter((r) => BUILDINGS[r?.t] && [r.x, r.z, r.r].every(Number.isFinite))
            .map((r) => ({ u: Math.floor(r.u) || st.next++, t: r.t, tier: Math.max(0, Math.min(maxTier(r.t), Math.floor(r.tier || 0))), x: r.x, z: r.z, r: r.r, ...(r.p ? { p: { n: Math.max(0, Math.floor(r.p.n || 0)), t: +r.p.t || 0 } } : {}) }));
          if (list.length) st.bases[k] = { list };
        }
      }
      for (const v of Object.values(st.bases)) for (const r of v.list) st.next = Math.max(st.next, r.u + 1);
      sel.t = null; ghost.hide();
    },
    /* nur zum Testen (?dev): Gebäude ohne Kosten und Prüfung aufstellen, Prüfung einer Lage abfragen */
    debug: () => ({ st, key, start, world }),
    devPlace(t, x, z, r = 0, tier = 0) {
      const base = st.bases[key] || (st.bases[key] = { list: [] });
      const rec = { u: st.next++, t, tier, x, z, r };
      base.list.push(rec); clearFlora(t, x, z, r); ensureWorld().add(rec, false); syncGrass();
      return rec;
    },
    devCheck: (t, x, z, r) => check(t, x, z, r),
  };
}
