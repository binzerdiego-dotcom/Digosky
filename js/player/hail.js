/* Schiffe anfunken (Prompt 21): Ziel vor der Nase mit [E] rufen. Beide Schiffe bremsen ab, die Libelle legt sich von selbst
   daneben, und man redet über das Gesprächsrad (js/ui/wheel.js): grüssen, fragen, handeln, provozieren, beruhigen.
   Jeder Pilot hat Stimmung und Gedächtnis wie die Leute zu Fuss (js/npc/mind.js) – wer oft provoziert, bekommt Ärger:
   Mutige fliegen Scheinangriffe, Ängstliche springen davon, die Space Police kassiert ein Ordnungsgeld und fliegt mit Blaulicht
   hinterher. Fahndungssterne kommen mit Prompt 31 (Ereignis traffic:offence).
   Dazu Funksprüche ohne Zutun: der Leitstand beim Anflug, Schimpfen nach Beinahe-Unfällen. */
import * as THREE from 'three';
import { bus } from '../core/bus.js';
import { rng, mixSeed } from '../core/rng.js';
import { PRICE } from '../world/resources.js';
import { MOODS, moodOf, feel, cool } from '../npc/mind.js';
import { pickLine } from '../npc/speech.js';
import { FOLK, voiceOf } from '../npc/names.js';
import { CALLS, TOWER, MINE_SHIP } from '../traffic/lines.js';
import { P, add, sub, mul, dot, norm, len, dist, cross, lookQuat } from '../traffic/path.js';
import { openWheel, closeWheel, setHead, setItems, setSaid, setCard, wheelFrame } from '../ui/wheel.js';
import { shipMark, hideShipMark } from '../ui/shipmark.js';
import { addItem } from './inventory.js';
import { spendCoins } from './progress.js';

const RANGE = 1500, LOSE = 2600, BORED = 40, FINE = 25;        // Reichweite zum Rufen und Halten (m), Stille (s), Ordnungsgeld
const SHOP = {
  frachter: { title: 'Frachtluke', goods: ['waren', 'bauteile', 'eisenbarren', 'kupferbarren', 'glas', 'kunststoff', 'treibstoff', 'elektronik'] },
  bergbau: { title: 'Erzluke', goods: ['eisen', 'kupfer', 'titan', 'gold', 'quarz', 'schwefel', 'eis'] },
  shuttle: { title: 'Bordküche und Post', goods: ['proviant', 'naehrloesung', 'korn', 'melone', 'energiezelle', 'waren'] },
  jacht: { title: 'Bordboutique', goods: ['delikatessen', 'schmuck', 'safran', 'brillant', 'linse', 'edelstein'] },
};
const CALM = { freundlich: 1, neutral: 1, genervt: 0.88, aengstlich: 0.82, sauer: 0.6, panisch: 0.4 };
const toneOf = (m) => (m === 'sauer' || m === 'genervt' ? 'sauer' : m === 'freundlich' ? 'froh' : m === 'neutral' ? 'ruhig' : 'angst');

/* deps: { traffic, ship, terrain(), camera, K, view (pilotview), radio: { say, now, face, busy, resume }, voice(v, o), trade(laden, zurück), toast, day(), now(),
           enter(), leave(), sounds: { coins(n), step() }, station() → Name der Station in der Nähe oder null } */
export function createHail(deps) {
  const { traffic, ship, radio } = deps, minds = new Map(), stock = new Map(), fw = new THREE.Vector3(), q1 = new THREE.Quaternion();
  const S = { a: null, n: null, page: 'main', key: '', quiet: 0, over: 0, then: null, side: P(1, 0, 0) };
  let aim = null, luck = Math.random, chatT = 30, towerAt = new Map();

  /* Pilot als „Person“ für Stimmung und Sätze */
  function person(a) {
    let n = minds.get(a.ship.id);
    if (!n) {
      const s = a.ship, h = (i) => rng(mixSeed(s.id, 900 + i))();
      n = { ship: s, h, name: s.pilot.name, mind: { temper: s.temper, nerve: a.type === 'polizei' ? 1 : a.type === 'jaeger' ? 0.55 + 0.45 * s.nerve : a.type === 'shuttle' || a.type === 'jacht' ? s.nerve * 0.6 : s.nerve, anger: 0, fear: 0, like: Math.round(-8 + 30 * h(1)), tries: 0, insults: 0, bumps: 0, greeted: -99, told: 0 }, t: deps.now() };
      minds.set(s.id, n);
    }
    const now = deps.now(); cool(n, Math.max(0, now - n.t)); n.t = now;
    return n;
  }
  const vars = (a) => ({ schiff: a.S.low ? a.S.name : a.ship.name, name: a.ship.pilot.name, start: a.f.from, ziel: a.f.to, ort: a.f.port?.name || a.f.from, preis: FINE });
  const fill = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  function line(a, n, key, sub = null) {
    let l = CALLS[key];
    if (!Array.isArray(l)) { l = l[sub] || l.neutral || l.genervt || Object.values(l)[0]; key += ':' + sub; }
    return fill(pickLine(n, l, key), vars(a));
  }
  /* Funkspruch mit Bild und Stimme; now = sofort (im Gespräch), sonst nur, wenn der Funk frei ist */
  function say(a, text, tone, now = true) {
    if (!now && radio.busy()) return false;
    const s = a.ship, who = a.S.low ? `${s.pilot.name} · ${a.S.name}` : `${s.pilot.name} · ${s.name}`, face = deps.view.get(s, (h) => radio.face(who, h));
    radio[now ? 'now' : 'say']([{ who, text, face, quiet: true }]);
    deps.voice(voiceOf(s.pilot.species), { dur: Math.min(3.4, 0.5 + text.length * 0.034), tone, vol: 0.8, high: s.pilot.fem, seed: s.tone, radio: true });
    return true;
  }
  const speak = (key, sub, tone) => { S.quiet = 0; say(S.a, line(S.a, S.n, key, sub), tone); };

  /* ---------- Ziel suchen (Zustand „ship“) ---------- */
  function look(dt, on) {
    aim = null;
    if (on && !ship.s.grounded) { fw.set(0, 0, -1).applyQuaternion(deps.camera.quaternion); aim = traffic.target(ship.s.wp, fw, RANGE); }
    shipMark(aim, deps.camera, dt, { key: deps.K('interact') });
    return aim;
  }

  /* ---------- Gespräch ---------- */
  function begin(a) {
    const n = S.n = person(a); S.a = a; S.quiet = S.over = 0; S.then = null; a.f.hail = true;
    const d = sub(ship.s.wp, a.p), up = a.up, flat = add(d, up, -dot(d, up)); S.side = len(flat) > 3 ? norm(flat) : cross(a.fwd, up);
    deps.enter(); openWheel();
    const mood = moodOf(n);
    if (a.type === 'polizei' && (mood === 'neutral' || mood === 'freundlich')) speak('streife', null, 'ruhig'); else speak('hallo', mood, toneOf(mood));
    page('main'); shipMark(a, deps.camera, 0.1, { talk: true });
    bus.emit('traffic:hail', a);
  }
  function end(bye = true) {
    const { a, n } = S; if (!a) return;
    if (bye) { const m = moodOf(n); say(a, line(a, n, 'tschuess', m), toneOf(m)); }
    S.a = null; a.f.hail = false; closeWheel(); hideShipMark(); radio.resume(); deps.leave();
  }
  const refuses = (n) => { const m = moodOf(n); return m === 'sauer' || m === 'panisch' || m === 'aengstlich' || (m === 'genervt' && n.h(95 + (n.mind.told % 5)) < 0.5) ? m : null; };
  const chance = (n) => { const m = n.mind, mood = moodOf(n); return mood === 'freundlich' || mood === 'neutral' ? 1 : Math.max(0.15, Math.min(0.97, CALM[mood] - 0.07 * m.insults - 0.06 * m.tries + m.like / 260)); };
  const chanceText = (c) => (c > 0.8 ? 'Erfolg: sehr wahrscheinlich' : c > 0.6 ? 'Erfolg: gute Chancen' : c > 0.38 ? 'Erfolg: ungewiss' : 'Erfolg: schwierig');

  function page(name, keep = false) {
    const { a, n } = S, mood = moodOf(n), calm = mood === 'freundlich' || mood === 'neutral', cross1 = mood === 'sauer' || mood === 'panisch', busy = mood === 'sauer' ? `${n.name} ist zu wütend` : mood === 'panisch' ? `${n.name} hat Angst` : '';
    S.page = name; setCard('');
    if (name === 'main') setItems([
      { id: 'gruss', icon: 'wink', label: 'Grüssen', note: 'Freundlich sein schadet nie' },
      { id: 'fragen', icon: 'frage', label: 'Fragen', note: 'Woher, wohin, was gibt es Neues?', off: busy },
      { id: 'handel', icon: 'muenze', label: 'Handeln', note: 'Kaufen und verkaufen', off: !SHOP[a.type] ? 'Hat nichts zu verkaufen' : busy },
      { id: 'provo', icon: 'schimpf', label: 'Provozieren', note: a.type === 'polizei' ? 'Bei der Polizei? Mutig.' : cross1 ? 'Das gibt Ärger!' : 'Macht sauer', tone: 'warn' },
      { id: 'friede', icon: 'friede', label: calm ? 'Entschuldigen' : 'Beruhigen', note: calm ? 'Nicht nötig, aber nett' : chanceText(chance(n)), tone: 'gut' },
      { id: 'ende', icon: 'back', label: 'Auflegen', note: 'Zurück ans Steuer' },
    ], keep);
    else setItems([
      { id: 'route', icon: 'schild', label: 'Kurs', note: 'Woher und wohin?' },
      { id: 'fracht', icon: 'paket', label: 'Ladung', note: 'Was habt ihr dabei?' },
      { id: 'back', icon: 'back', label: 'Zurück', note: '' },
      { id: 'lage', icon: 'ohr', label: 'Lage', note: 'Was erzählt man sich hier draussen?' },
    ], keep);
    S.key = name + mood + n.mind.insults + n.mind.tries;
  }
  const mine = (key) => setSaid(fill(pickLine(S.n, MINE_SHIP[key], 'du:' + key), vars(S.a)));
  function ask(key, sub = null) {
    mine(key); const { a, n } = S, no = refuses(n); n.mind.told++;
    if (no) { speak('verweigert', no, toneOf(no)); return; }
    feel(n, { like: 2 });
    speak(key === 'route' && a.f.from === a.f.to ? 'rundflug' : key, sub, 'ruhig');
  }
  const DO = {
    gruss(a, n) {
      const mood = moodOf(n), again = deps.now() - n.mind.greeted < 60; mine('gruss');
      if (!again) { n.mind.greeted = deps.now(); feel(n, { like: 10, anger: -7, fear: -12 }); }
      if (again && (mood === 'freundlich' || mood === 'neutral')) speak('nochmal', null, 'ruhig'); else speak('gruss', mood, toneOf(mood));
      if (!again && mood !== 'sauer' && mood !== 'panisch') a.wag = 2.2;               // wackelt zum Gruss mit den Flügeln
    },
    fragen: () => page('fragen'), back: () => page('main'), ende: () => end(),
    route: () => ask('route'), fracht: (a) => ask('fracht', a.type), lage: () => ask('lage'),
    handel(a, n) { const m = moodOf(n); speak('handel', m, toneOf(m)); deps.trade(shopOf(a, n), () => {}); },
    provo(a, n) {
      mine('provozieren'); const m = n.mind, was = moodOf(n);
      feel(n, { anger: 32 + 9 * m.insults, like: -20 }); m.insults++; if (m.nerve < 0.3) feel(n, { fear: 14 });
      const mood = moodOf(n), hot = m.insults >= 2 && (mood === 'sauer' || mood === 'panisch' || m.insults >= 4);
      bus.emit('traffic:offence', { kind: 'beleidigung', a, police: a.type === 'polizei' });
      if (!hot) { speak(a.type === 'polizei' ? 'verwarnt' : 'beleidigt', was === 'freundlich' ? was : mood, toneOf(mood) === 'froh' ? 'ruhig' : toneOf(mood)); return; }
      if (a.type === 'polizei') { const paid = spendCoins(FINE); speak(paid ? 'strafe' : 'strafeArm', null, 'sauer'); if (paid) { deps.sounds.coins(2); deps.toast(`Ordnungsgeld: −${FINE} Münzen`, 2.6); } S.then = 'folgen'; }
      else if (m.nerve > 0.5 && !a.S.low && a.type !== 'frachter') { speak('drohen', null, 'sauer'); S.then = 'angriff'; }
      else { speak('flucht', null, mood === 'panisch' ? 'angst' : 'sauer'); S.then = 'flucht'; }
      S.over = 1.5;
    },
    friede(a, n) {
      mine('beruhigen'); const mood = moodOf(n), m = n.mind;
      if (luck() < chance(n)) {
        speak('beruhigt', mood, mood === 'aengstlich' || mood === 'panisch' ? 'angst' : 'ruhig');
        feel(n, { anger: -100, fear: -100, like: mood === 'freundlich' ? 0 : 8 }); m.like = Math.max(m.like, -12); m.tries = m.insults = m.bumps = 0; n.calmed = true;                       // beendet auch Scheinangriff und Verfolgung
        if (mood !== 'freundlich' && mood !== 'neutral') deps.sounds.step();
      } else { m.tries++; feel(n, { anger: 5 }); speak('stur', mood, toneOf(mood)); }
    },
  };
  /* Ladung: aus Schiff und Tag gewürfelt, Vorrat für diesen Tag */
  function shopOf(a, n) {
    const mood = moodOf(n), like = n.mind.like, k = (mood === 'genervt' ? 1.2 : like >= 24 ? 0.88 : 1) * a.ship.greed, D = SHOP[a.type], day = Math.floor(deps.day()), key = a.ship.id + ':' + day;
    if (!stock.has(key)) { const r = rng(mixSeed(a.ship.id, 2140, day)), list = [...D.goods], big = a.type === 'frachter' ? 2.4 : 1; stock.set(key, Array.from({ length: Math.min(5, list.length) }, () => { const id = list.splice(r.int(0, list.length - 1), 1)[0]; return { id, left: Math.max(2, Math.round((4 + r() * 9) * big * Math.min(1.5, 14 / PRICE[id]))) }; })); }
    return { eye: `${n.name} · ${a.ship.name}`, where: 'an Bord', title: D.title, sub: mood === 'genervt' ? 'Schlechte Laune, schlechte Preise. Eine Entschuldigung hilft.' : like >= 24 ? 'Für Freunde gibt es bessere Preise.' : 'Eine Drohne bringt die Ware herüber.', rate: Math.min(1.1, 1.02 / k),
      goods: stock.get(key).map((g) => ({ ...g, ref: g, price: Math.max(2, Math.ceil(PRICE[g.id] * 1.5 * k)) })),
      buy(g, m) { if (g.left < m || !spendCoins(g.price * m)) return false; g.left -= m; g.ref.left = g.left; addItem(g.id, m); deps.sounds.coins(3); return true; } };
  }

  /* ---------- Eigenes Schiff im Gespräch: neben das andere legen, Nase zu ihm ---------- */
  function fly(dt) {
    const { a } = S, s = ship.s; if (!a || dt <= 0) return;
    const t = deps.terrain(), gap = a.S.r + 24, up = P(...t.upAt(s.wp, fw).toArray()), d = dist(s.wp, a.p);
    let goal = add(add(a.p, S.side, gap), a.up, -2 - a.S.r * 0.4);          // etwas tiefer: so steht das andere Schiff frei im Bild
    const low = 16 - t.altitude(goal); if (low > 0) goal = add(goal, a.up, low);
    // Nahe an einer Station oder einem Schiff am Boden nur an Ort und Stelle schweben
    if (traffic.crowded(a.p, 170) || traffic.crowded(s.wp, 130) || d < gap) goal = d < gap - 6 ? goal : { ...s.wp };
    const w = a.w, to = sub(goal, s.wp), l = len(to), v = mul(to, Math.min(1.1, 150 / Math.max(l, 1))), k = 1 - Math.exp(-dt * 1.7);
    s.vel.x += (w.x + v.x - s.vel.x) * k; s.vel.y += (w.y + v.y - s.vel.y) * k; s.vel.z += (w.z + v.z - s.vel.z) * k;
    const alt = t.altitude(s.wp); if (alt < 10) { const vu = s.vel.x * up.x + s.vel.y * up.y + s.vel.z * up.z, need = (10 - alt) * 1.5 - vu; if (need > 0) { s.vel.x += up.x * need; s.vel.y += up.y * need; s.vel.z += up.z * need; } }
    s.wp.x += s.vel.x * dt; s.wp.y += s.vel.y * dt; s.wp.z += s.vel.z * dt;
    lookQuat(norm(sub(a.p, s.wp)), up, 0, q1); s.q.slerp(q1, 1 - Math.exp(-dt * 2.2)); s.camPitch *= Math.exp(-dt * 2);
    s.thrust += (0.25 - s.thrust) * k; s.boost = false; s.heat = Math.max(0, (s.heat || 0) - dt);
  }
  function frame(dt) {
    const { a, n } = S; if (!a) { deps.leave(); return; }
    shipMark(a, deps.camera, dt, { talk: true });
    if (!traffic.list().includes(a) || dist(a.p, ship.s.wp) > LOSE) { S.a = null; a.f.hail = false; closeWheel(); hideShipMark(); radio.resume(); deps.toast('Verbindung verloren', 1.8); deps.leave(); return; }
    const m = n.mind, mood = MOODS[moodOf(n)], pl = a.ship.pilot;
    setHead({ name: n.name, sub: `${pl.species === 'mensch' ? '' : FOLK[pl.species] + ' · '}${pl.title}`, mood, level: Math.max(m.anger, m.fear) / 100, patience: null });
    if (dt <= 0) return;
    if (S.over > 0) { if ((S.over -= dt) <= 0) { const what = S.then; S.a = null; a.f.hail = false; closeWheel(); hideShipMark(); deps.leave(); radio.resume(what === 'flucht' ? 3 : 40); trouble(a, n, what); } return; }
    if ((S.quiet += dt) > BORED) { say(a, line(a, n, 'still'), 'ruhig'); end(false); return; }
    const got = wheelFrame(dt);
    if (got === 'back') { if (S.page === 'main') end(); else page('main'); return; }
    if (got) { S.quiet = 0; DO[got](a, n); }
    if (S.a === a && S.over <= 0 && S.page + moodOf(n) + m.insults + m.tries !== S.key) page(S.page, true);
  }

  /* ---------- Ärger ---------- */
  function trouble(a, n, what) {
    if (what === 'flucht') { traffic.leave(a.f, a, null, 2600); a.angry = 0; return; }
    n.calmed = false; const s = ship.s, side = P(...fw.set(1, 0, 0).applyQuaternion(s.q).toArray()), up = a.up;
    if (what === 'angriff') {
      // drei Vorbeiflüge haarscharf am Cockpit, dann ist es gut
      let k = 0, dir = norm(sub(s.wp, a.p)), told = false; a.angry = 60;
      traffic.free(a, { tag: 'weg', speed: 125, turn: 2.2, goal(me) {
        if (n.calmed) return null;
        const hit = add(add(s.wp, side, (k % 2 ? -1 : 1) * (a.S.r + 11)), up, 5), past = add(hit, dir, 230), d = sub(me, hit), on = dot(d, dir);
        if (on > -30 && !told) { told = true; bus.emit('traffic:buzz', a); say(a, line(a, n, k > 1 ? 'genug' : 'vorbei'), 'froh'); }
        if (on > 190) { if (++k > 2) return null; told = false; dir = norm(add(mul(dir, -1), side, 0.35 * (k % 2 ? 1 : -1))); }
        return on > -60 ? past : hit;
      }, done() { radio.resume(5); feel(n, { anger: -70 }); n.mind.insults = 0; } });
    } else {
      // Streife fliegt mit Blaulicht links neben der Libelle her
      let left = 34, next = 9; a.angry = 40;
      traffic.free(a, { tag: 'reise', speed: 150, turn: 1.6, goal(me, dt) {
        if (n.calmed) return null;
        if ((left -= dt) <= 0) { say(a, line(a, n, 'entlassen'), 'ruhig'); return null; }
        if ((next -= dt) <= 0) { next = 11; say(a, line(a, n, 'streng'), 'ruhig'); }
        const f = P(...fw.set(0, 0, 1).applyQuaternion(s.q).toArray()); return add(add(add(s.wp, f, -10), side, -27), up, 3);
      }, done() { radio.resume(5); feel(n, { anger: -80 }); n.mind.insults = 0; } });
    }
  }

  /* ---------- Funksprüche ohne Zutun ---------- */
  const scold = (a, key, o) => { const n = person(a); feel(n, o); if (!S.a && chatT < 12) { say(a, line(a, n, key), 'sauer', false); chatT = 25; } };
  bus.on('traffic:close', (a) => scold(a, 'knapp', { anger: 14, like: -5 }));
  bus.on('traffic:hit', ({ a, hit }) => { chatT = 0; scold(a, 'gerammt', { anger: 26 + Math.min(40, hit), like: -14 }); });
  bus.on('traffic:blocked', (a) => { if (!S.a) say(a, line(a, person(a), 'besetzt'), 'ruhig', false); });
  /* Jedes Bild im Flug (calm = kein Tutorial, keine Mission redet gerade) */
  function chatter(dt, calm) {
    if (dt <= 0 || S.a) return;
    chatT = Math.max(0, chatT - dt); if (!calm || chatT > 0 || radio.busy()) return;
    const port = traffic.ports().find((p) => p.station && dist(p.center, ship.s.wp) < 2600), now = deps.now();
    if (port && !(now - (towerAt.get(port.id) ?? -999) < 600)) { towerAt.set(port.id, now); chatT = 40; const i = Math.floor(now / 7) % TOWER.length; radio.say([{ who: 'Leitstand ' + port.name, text: fill(TOWER[i], { ort: port.name }), face: '<span class="pv tower"></span>' }]); return; }
    // Gute Bekannte und Vorbeifliegende grüssen ab und zu von selbst
    const a = traffic.list().find((x) => !x.i && !x.S.low && x.d < 420 && x.speed < 260 && x.tag !== 'steht' && !(x.f.said)); if (!a) return;
    a.f.said = true; chatT = 20; const n = person(a), m = moodOf(n); if ((m === 'freundlich' || m === 'neutral') && n.h(7 + Math.floor(now / 60)) < (m === 'freundlich' ? 0.6 : 0.18)) { say(a, line(a, n, 'zufall'), 'froh', false); a.wag = 2.2; chatT = 90; }
  }

  return {
    look, begin, end, frame, fly, chatter, person, get partner() { return S.a; }, get state() { return S; }, set luck(f) { luck = f; },
    reset() { if (S.a) { S.a.f.hail = false; S.a = null; closeWheel(); } hideShipMark(); aim = null; towerAt.clear(); },
    forget() { minds.clear(); stock.clear(); },
  };
}
