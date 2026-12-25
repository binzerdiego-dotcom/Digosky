/* Missionen (Prompt 18): Hauptgeschichte „Libelle“, Nebenaufträge, Terminal-Aufträge und Funksprüche.
   Die Inhalte stehen in js/player/story.js. Hier wird geprüft, was geschafft ist, belohnt und gesagt, was als
   Nächstes zu tun ist: Karte am linken Rand (card), Markierung in der Welt (goal), Logbuch (view).
   - Hauptmission: eine Kette von Schritten. Was geschehen ist, steht in f (Merker), darum darf man Dinge auch in
     anderer Reihenfolge finden: Schritte, die schon erfüllt sind, werden übersprungen.
   - Nebenaufträge schalten sich mit Level oder Ereignissen frei, höchstens vier gleichzeitig.
   - Aufträge von Leuten (20b): wen man anspricht, hat manchmal eine Bitte – Ware bringen oder ein Päckchen zu jemand
     anderem tragen (folkOffer, folkTake, folkDue, folkDone). Höchstens drei gleichzeitig.
   - Terminal-Aufträge: drei Lieferungen aus dem Seed der Welt, geliefert an Handelskiste oder Handelsterminal.
   Gespeichert in der Welt als mis (Merker, Schritt, Aufträge, Funkverlauf). */
import { bus } from '../core/bus.js';
import { rng, mixSeed } from '../core/rng.js';
import { RESOURCES, PRICE } from '../world/resources.js';
import { RECIPES } from './recipes.js';
import { BUILDINGS } from './buildings.js';
import { addItem } from './inventory.js';
import { level, addXp, addCoins } from './progress.js';
import { INTRO, INTRO_FLY, MAIN, REPAIR, REPAIR_DONE, TRACE_NAME, POD_LOOT, TIPS, NARA_ABOUT, SIDE, JOB_ITEMS, JOB_FROM, JOB_WHY, PARCELS, WANTS } from './story.js';

const STEPS = MAIN.flatMap((m, mi) => m.steps.map((s, si) => ({ ...s, m: mi, i: si, last: si === m.steps.length - 1 })));
const OPEN_MAX = 4;                         // so viele Nebenaufträge sind gleichzeitig offen
const JOBS = 3, JOB_PAUSE = 240, SWAP_PAUSE = 120;      // offene Lieferungen, Pause bis zur nächsten (s Spielzeit)
const FOLK_MAX = 3;                         // so viele Aufträge von Leuten gleichzeitig
const REACH = 3.4, LOG_MAX = 24;
const FLIGHT_UP = 60;                       // Höhe, ab der „Heb ab“ geschafft ist (m)

/* Woher eine Ware kommt: { text, level, at (Gebäude) } – aus den Rezepten, sonst von Hand */
export function sourceOf(id) {
  const r = RECIPES[id];
  if (r) { const B = BUILDINGS[r.at].tiers[0]; return { text: B.name, level: B.level, at: r.at }; }
  if (id === 'cyber') return { text: 'Kristallfeld und Höhle beim Wrack', level: 1 };
  return { text: 'Abbauen mit dem Laser', level: 1 };
}

/* deps: { K(aktion), padUsed(), crash(), home() (auf dem Startplaneten?), shipOwned(), giveShip(), ship() → { p, alt, zone, grounded, flying },
           pos() (Figur oder Schiff), atStation(), hutPos(), cratePos(), have(id), pay(kosten), buildings(typ), main(), deposits(), found(art), day(), now(), person(seed, name) → Ziel oder null (Leute, 20b),
           radio(texte), banner(…), cardDone(), toast(…), sounds, repairFx(stufe), openTalk(gespräch), saved(grund), seed() } */
export function createMissions(deps) {
  let st = fresh(), startT = 0, sideT = 0;
  function fresh() {
    return { on: false, i: 0, f: {}, side: {}, sideDone: [], jobs: [], jobNo: 0, jobsDone: 0, track: null, log: [], taken: {}, folk: [], folkDone: [] };
  }
  const f = () => st.f, step = () => STEPS[st.i] || null, mission = () => MAIN[step()?.m] || null;
  const text = (s) => s.replace(/\{(\w+)\}/g, (_, k) => deps.K(k === 'E' ? 'interact' : k));
  const missing = (cost) => Object.entries(cost).filter(([id, n]) => deps.have(id) < n).map(([id, n]) => [id, n - deps.have(id)]);
  const repaired = () => ['r1', 'r2', 'r3', 'r4'].filter((k) => f()[k]).length;

  /* Funkspruch: anzeigen und im Verlauf merken */
  function say(lines, who = 'nara') {
    const list = Array.isArray(lines) ? lines : [lines];
    for (const t of list) st.log.push({ w: who, t, d: Math.floor(deps.day()) + 1 });
    if (st.log.length > LOG_MAX) st.log.splice(0, st.log.length - LOG_MAX);
    deps.radio(list.map((t) => ({ who, text: t })));
  }

  /* ---------- Hauptmission ---------- */
  const DONE = {
    t0: () => f().t0 || f().talk, t1: () => f().t1 || f().talk, t2: () => f().t2 || f().talk,
    wreck: () => f().wreck || f().talk, talk: () => f().talk,
    r1: () => f().r1, r2: () => f().r2, r3: () => f().r3, r4: () => f().r4,
    board: () => f().board, up: () => f().up, land: () => f().land, space: () => f().space, away: () => f().away,
  };
  function begin() {
    st.on = true;
    if (step()) say(step().m === 0 ? INTRO : INTRO_FLY);
    if (step()) announce();
    deps.saved('mission');
  }
  const announce = () => { const m = mission(); deps.banner('Neue Mission', m.title, m.about, 'mission'); deps.sounds.mission(); };
  function advance() {
    let line = null, moved = false;
    while (step() && DONE[step().id]()) {
      const s = step();
      addXp(s.xp || 0);
      line = s.say || line; moved = true;
      st.i++;
      if (s.last) {
        const m = MAIN[s.m];
        addXp(m.xp); addCoins(m.coins);
        deps.banner('Mission geschafft', m.title, `+${m.coins} Münzen · +${m.xp} EP`, 'mission');
        deps.sounds.mission();
        if (step()) announce();
      } else deps.sounds.step();
    }
    if (!moved) return;
    if (!st.track) deps.cardDone();
    if (line) say(line);
    deps.saved('mission');
  }

  /* Wohin zeigt die Markierung? { p, name } oder null. Orte der Absturzstelle gibt es nur auf dem Startplaneten. */
  function mainGoal() {
    const s = step(), c = deps.crash();
    if (!s || !st.on) return null;
    if (s.goal === 'ship') return { p: deps.ship().p, name: 'Libelle', up: 2.4 };
    if (!deps.home() || !c) return null;
    if (s.goal === 't0' || s.goal === 't1' || s.goal === 't2') { const i = +s.goal[1]; return { p: c.spots[i], name: TRACE_NAME[i], up: 0.9 }; }
    if (s.goal === 'wreck') return { p: c.wreck, name: 'Rauchsäule', up: 3 };
    if (s.goal === 'talk') return { p: c.talk, name: 'Bordcomputer', up: 1.8 };
    if (s.repair != null) return repairGoal(REPAIR[s.repair].cost);
    return null;
  }
  function repairGoal(cost) {
    const m = missing(cost), c = deps.crash();
    if (!m.length) return { p: c.talk, name: 'Libelle reparieren', up: 1.8 };
    if (m.some(([id]) => id === 'cyber')) return cyberGoal();
    const h = deps.hutPos();
    return h ? { p: h, name: 'Basis', up: 4, far: 60 } : null;
  }
  function cyberGoal() {
    const c = deps.crash();
    if (!deps.home() || !c) return null;
    return c.leftIn('field') > 0 || !c.leftIn('cave') ? { p: c.field, name: 'Kristallfeld', up: 2.2, far: 12 } : { p: c.cave, name: 'Kristallhöhle', up: 2, far: 10 };
  }

  /* Text des Reparatur-Schritts: was fehlt und woher es kommt */
  function repairText(r) {
    const m = missing(r.cost);
    if (!m.length) return `Alles beisammen! Geh zur Libelle und sprich mit dem Bordcomputer.`;
    const [id, n] = m.find(([k]) => k === 'cyber') || m[0], src = sourceOf(id), lv = level();
    if (id === 'cyber') return `Bau mit ${deps.K('mine')} noch ${n} Cyberkristalle ab: im Kristallfeld und in der Höhle beim Wrack.`;
    if (src.level > lv) return `Es fehlen ${n} ${RESOURCES[id].name} aus der ${src.text}. Die gibt es ab Level ${src.level} – Aufträge im Logbuch bringen dich schneller dorthin.`;
    const how = !src.at ? 'Bau sie mit dem Laser ab.' : deps.buildings(src.at) ? `Die macht deine ${src.text}.` : `Stell dafür eine ${src.text} auf: ${deps.K('build')} Bau-Menü.`;
    return `Es fehlen ${n} ${RESOURCES[id].name}. ${how} Dein Lager zählt mit.`;
  }
  const stepText = (s) => (s.repair != null ? repairText(REPAIR[s.repair]) : !deps.home() && s.goal && s.goal !== 'ship' ? 'Kehr zu deinem Startplaneten zurück.' : text(s.text));

  /* ---------- Nebenaufträge ---------- */
  const sideOf = (id) => SIDE.find((s) => s.id === id);
  /* erreichter Wert eines Auftrags (0 .. n) */
  function sideHave(s) {
    if (s.build) return Math.min(s.n, deps.buildings(s.build));
    if (s.main) return deps.main() >= s.main ? 1 : 0;
    if (s.find) return Math.min(s.n, deps.found(s.find));
    return Math.min(s.n, Math.floor(st.side[s.id]?.n || 0));
  }
  function countSide(test, n) { for (const id in st.side) { const s = sideOf(id); if (s && test(s)) st.side[id].n = (st.side[id].n || 0) + n; } }
  bus.on('inventory', (d) => { if (d && d.n > 0) countSide((s) => s.gather === d.id, d.n); });
  bus.on('base', (e) => {
    if (e.kind === 'harvest') countSide((s) => s.harvest, e.n || 0);
    if (e.kind === 'sale') countSide((s) => s.sale, e.coins || 0);
  });
  function sideTick() {
    const lv = level(), neu = [];
    for (const s of SIDE) {
      if (st.side[s.id]) {
        if (sideHave(s) < s.n) continue;
        delete st.side[s.id]; st.sideDone.push(s.id);
        if (st.track === 'side:' + s.id) st.track = null;
        addCoins(s.coins); addXp(s.xp);
        deps.banner('Auftrag geschafft', s.title, `+${s.coins} Münzen · +${s.xp} EP`, 'mission');
        deps.sounds.step(); deps.saved('auftrag');
      } else if (!st.sideDone.includes(s.id) && Object.keys(st.side).length < OPEN_MAX && (s.flag ? f()[s.flag] : lv >= s.level)) {
        st.side[s.id] = { n: 0 };
        if (sideHave(s) >= s.n) continue;         // schon erfüllt: gleich beim nächsten Mal belohnen
        neu.push(s.title);
      }
    }
    if (neu.length) deps.toast(neu.length > 1 ? `${neu.length} neue Aufträge im Logbuch` : `Neuer Auftrag im Logbuch: ${neu[0]}`, 3);
  }
  function sideGoal(s) {
    if (s.goal === 'cyber') return cyberGoal();
    if (s.goal === 'ader') {
      const h = deps.hutPos(); if (!h || !deps.home()) return null;
      let best = null, bd = 1e9;
      for (const d of deps.deposits()) { const q = Math.hypot(d.x - h.x, d.z - h.z); if (d.type !== 'gas' && q < bd) { bd = q; best = d; } }
      return best && { p: { x: best.x, y: h.y, z: best.z }, name: best.name, up: 1.6, ground: true };
    }
    return null;
  }

  /* ---------- Terminal-Aufträge ---------- */
  function newJob() {
    const r = rng(mixSeed(deps.seed(), 1830, st.jobNo++)), lv = level(), used = new Set(st.jobs.map((j) => j.id));
    const from = JOB_FROM.filter((n) => !st.jobs.some((j) => j.who === n));
    const pool = JOB_ITEMS.filter(([id, l]) => l <= lv && !used.has(id)), top = pool.filter(([, l]) => l >= lv - 3), choice = top.length > 3 ? top : pool;
    const [id] = choice[r.int(0, choice.length - 1)], price = PRICE[id], value = (45 + 32 * Math.pow(lv, 1.25)) * (0.75 + r() * 0.6);
    let n = Math.max(2, Math.min(90, Math.round(value / price))); if (n > 12) n = Math.round(n / 5) * 5;
    return { no: st.jobNo - 1, id, n, coins: Math.max(10, Math.round(n * price * 1.6 / 5) * 5), xp: 15 + lv * 8, who: from[r.int(0, from.length - 1)], why: JOB_WHY[id] || '' };
  }
  function jobTick() {
    const now = deps.now();
    while (st.jobs.length < JOBS) st.jobs.push(newJob());
    st.jobs.forEach((j, i) => { if (j.wait && now >= j.wait) st.jobs[i] = newJob(); else if (j.wait && j.wait - now > JOB_PAUSE) j.wait = now + JOB_PAUSE; });
  }
  function deliver(i) {
    const j = st.jobs[i];
    if (!j || j.wait || !deps.pay({ [j.id]: j.n })) return false;
    st.jobsDone++;
    addCoins(j.coins); addXp(j.xp); deps.sounds.coins(j.coins);
    if (st.track === 'job:' + j.no) st.track = null;
    st.jobs[i] = { wait: deps.now() + JOB_PAUSE };
    deps.saved('auftrag');
    return true;
  }
  function swap(i) {
    const j = st.jobs[i];
    if (!j || j.wait) return;
    if (st.track === 'job:' + j.no) st.track = null;
    st.jobs[i] = { wait: deps.now() + SWAP_PAUSE };
  }
  const jobView = () => st.jobs.map((j, i) => (j.wait ? { i, wait: Math.max(0, j.wait - deps.now()) }
    : { i, id: j.id, n: j.n, have: deps.have(j.id), coins: j.coins, xp: j.xp, who: j.who, why: j.why, track: st.track === 'job:' + j.no }));

  /* ---------- Aufträge von Leuten (20b) ---------- */
  /* Hat diese Person gerade eine Bitte? who = { seed, name, title, place, giver (Beruf gibt Aufträge) }, others = mögliche
     Empfänger für ein Päckchen [{ seed, name, title }]. Je Person und Tag aus dem Seed, darum immer dieselbe Bitte. */
  function folkOffer(who, others) {
    const day = Math.floor(deps.day()), key = who.seed + ':' + day, r = rng(mixSeed(who.seed, 2038, day)), lv = level();
    if (!who.giver || r() > 0.34 || st.folk.some((q) => q.from === who.seed) || st.folkDone.includes(key)) return null;
    const base = { key, from: who.seed, who: who.name, title: who.title, place: who.place, xp: 20 + lv * 6 };
    if (r() < 0.5 && others.length) {
      const to = others[r.int(0, others.length - 1)], [what, text] = PARCELS[r.int(0, PARCELS.length - 1)];
      return { ...base, kind: 'paket', to: to.seed, toName: to.name, toTitle: to.title, what, coins: Math.round((14 + 9 * lv) * (0.8 + r() * 0.5) / 5) * 5, text: text.replace('{name}', to.name) };
    }
    const pool = JOB_ITEMS.filter(([, l]) => l <= lv), top = pool.filter(([, l]) => l >= lv - 3), choice = top.length > 3 ? top : pool, [id] = choice[r.int(0, choice.length - 1)];
    const n = Math.max(1, Math.min(20, Math.round((26 + 15 * Math.pow(lv, 1.2)) * (0.7 + r() * 0.6) / PRICE[id]))), why = JOB_WHY[id] ? ' ' + JOB_WHY[id] : '';
    return { ...base, kind: 'bring', id, n, coins: Math.max(10, Math.round(n * PRICE[id] * 1.9 / 5) * 5), text: WANTS[r.int(0, WANTS.length - 1)].replace('{ware}', RESOURCES[id].name).replace('{n}', n).replace('{why}', why) };
  }
  function folkTake(q) {
    if (!q || st.folk.length >= FOLK_MAX || st.folk.some((x) => x.key === q.key)) return false;
    st.folk.push({ ...q });
    st.track = 'folk:' + q.key;
    deps.saved('auftrag');
    return true;
  }
  /* Offener Auftrag, der bei dieser Person endet (oder null); ready = kann jetzt abgegeben werden */
  function folkDue(seed) {
    const q = st.folk.find((x) => (x.kind === 'paket' ? x.to : x.from) === seed);
    return q ? { ...q, have: q.kind === 'paket' ? 1 : deps.have(q.id), ready: q.kind === 'paket' || deps.have(q.id) >= q.n } : null;
  }
  function folkDone(key) {
    const i = st.folk.findIndex((x) => x.key === key), q = st.folk[i];
    if (!q || (q.kind === 'bring' && !deps.pay({ [q.id]: q.n }))) return null;
    st.folk.splice(i, 1);
    st.folkDone.push(key); if (st.folkDone.length > 40) st.folkDone.shift();
    if (st.track === 'folk:' + key) st.track = null;
    addCoins(q.coins); addXp(q.xp); deps.sounds.coins(q.coins);
    deps.saved('auftrag');
    return q;
  }
  function folkDrop(key) {
    st.folk = st.folk.filter((x) => x.key !== key); st.folkDone.push(key);
    if (st.track === 'folk:' + key) st.track = null;
  }
  const folkView = () => st.folk.map((q) => ({ ...q, have: q.kind === 'paket' ? 1 : deps.have(q.id), track: st.track === 'folk:' + q.key }));

  /* ---------- Reparieren und Gespräche ---------- */
  function repair() {
    const n = repaired(), r = REPAIR[n];
    if (!r || !deps.pay(r.cost)) return false;
    f()['r' + (n + 1)] = true;
    deps.repairFx(n);
    if (n === 3) deps.giveShip();
    deps.toast(REPAIR_DONE[n], 2.6);
    advance();
    deps.saved('reparatur');
    return true;
  }
  /* Bordcomputer der Libelle: Knoten { text, cost?, choices: [{ label, sub, to | act | end, primary, off }] } */
  function computer() {
    const nodes = {
      hello: { text: 'Notstrom aktiv. Hier spricht der Bordcomputer der Libelle. Du bist nicht Nara.', choices: [
        { label: 'Nara schickt mich. Ich bring dich wieder in die Luft.', to: 'plan', primary: true, act: () => { f().talk = f().wreck = true; } },
        { label: 'Was ist passiert?', to: 'story' }] },
      story: { text: 'Meteoritenschauer. Erst die linke Gondel, dann der Flügel, dann der Boden. Nara kam raus. Ich blieb.', choices: [
        { label: 'Dann wird es Zeit, dass du wieder fliegst.', to: 'plan', primary: true, act: () => { f().talk = f().wreck = true; } }] },
      plan: { text: 'Das höre ich gern. Vier Schäden: Rumpf, Elektrik, Antrieb, Energiekern. Ich sage dir jeweils, was ich brauche.', choices: [
        { label: 'Fangen wir an.', to: 'repair', primary: true }] },
      repair: () => {
        const n = repaired(), r = REPAIR[n];
        if (!r) return { text: 'Alle Systeme bereit. Steig ein!', choices: [{ label: 'Los geht’s', end: true, primary: true }] };
        const m = missing(r.cost);
        return { text: r.say, stage: n, cost: r.cost, choices: [
          { label: r.verb, sub: m.length ? 'Es fehlt noch Material' : 'Material aus Inventar und Lager', off: !!m.length, primary: true, end: true, act: repair },
          ...(r.cost.cyber ? [{ label: 'Wo finde ich Cyberkristalle?', to: 'where' }] : []),
          { label: 'Bis später', end: true }] };
      },
      where: { text: 'Der Aufprall hat ein Feld davon freigelegt, keine hundert Meter von hier. Und meine Sensoren melden eine Höhle voller Kristalle. Ich markiere dir beides.', choices: [{ label: 'Danke', to: 'repair', primary: true }] },
    };
    return { who: 'libelle', name: 'Bordcomputer', sub: 'Kurierschiff Libelle', start: f().talk ? 'repair' : 'hello', nodes, parts: REPAIR.map((r) => r.name), done: advance };
  }
  /* Nara über Funk */
  function nara() {
    const s = step(), tip = !s ? TIPS.end : s.repair != null ? TIPS.repair : TIPS[s.id];
    return { who: 'nara', name: 'Nara', sub: 'Funkverbindung', start: 'hello', nodes: {
      hello: { text: 'Nara hier. Schön, von dir zu hören! Was gibt’s?', choices: [
        { label: 'Was soll ich als Nächstes tun?', to: 'tip', primary: true }, { label: 'Wer bist du eigentlich?', to: 'about' }, { label: 'Ende und aus', end: true }] },
      tip: { text: tip, choices: [{ label: 'Alles klar', end: true, primary: true }, { label: 'Noch etwas …', to: 'hello' }] },
      about: { text: NARA_ABOUT, choices: [{ label: 'Gut zu wissen', to: 'hello', primary: true }] },
    } };
  }

  /* ---------- Untersuchen und Sprechen an der Absturzstelle ([E]) ---------- */
  function interact(p, use) {
    const c = deps.crash();
    if (!c || !deps.home()) return '';
    const E = deps.K('interact');
    for (let i = 0; i < 3; i++) {
      if (f()['t' + i]) continue;
      const q = c.spots[i];
      if (Math.hypot(p.x - q.x, p.z - q.z) > REACH || Math.abs(p.y - q.y) > 3) continue;
      if (use) examine(i, c);
      return `${E} ${TRACE_NAME[i]} ${i === 1 ? 'öffnen' : 'untersuchen'}`;
    }
    if (!deps.shipOwned() && Math.hypot(p.x - c.talk.x, p.z - c.talk.z) < REACH && Math.abs(p.y - c.talk.y) < 3) {
      if (use) deps.openTalk(computer());
      const n = repaired(), r = REPAIR[n];
      if (!r) return '';
      return !f().talk ? `${E} Mit dem Bordcomputer sprechen` : missing(r.cost).length ? `${E} Bordcomputer · ${r.name}: es fehlt noch Material` : `${E} ${r.verb}`;
    }
    return '';
  }
  function examine(i, c) {
    f()['t' + i] = true;
    if (i === 1) {
      c.setPod(true);
      for (const [id, n] of Object.entries(POD_LOOT)) addItem(id, n);
    }
    deps.sounds.find();
    if (st.on) advance(); else { deps.toast('Von einem abgestürzten Schiff. Das merkst du dir.', 3); deps.saved('spur'); }
  }

  return {
    get state() { return st; },
    interact,
    /* Zustand für die Absturzstelle (js/world/crash.js) */
    crashState: () => ({ stage: Math.min(3, repaired()), pod: !!f().t1, gone: deps.shipOwned(), taken: st.taken }),
    /* Jedes Bild im Spiel (nicht in der Pause). busy = Tutorial läuft noch */
    tick(dt, busy) {
      if (busy) { startT = 2.5; return; }
      if (!st.on) { if ((startT -= dt) <= 0) begin(); return; }
      const c = deps.crash(), s = deps.ship(), F = f();
      if (c && deps.home() && !F.wreck) { const p = deps.pos(); if (Math.hypot(p.x - c.wreck.x, p.z - c.wreck.z) < 17) F.wreck = true; }
      if (deps.shipOwned()) {
        if (s.flying) {
          F.board = true;
          if (F.r4 || F.old) { if (s.alt > FLIGHT_UP) F.up = true; if (F.up && s.grounded) F.land = true; }
          if (s.zone === 'orbit' || s.zone === 'all' || s.zone === 'tief') F.space = true;
        }
        if (!deps.home() && (s.grounded || !s.flying)) F.space = F.away = true;
        if (deps.atStation()) F.space = F.away = true;
      }
      advance();
      if ((sideT -= dt) <= 0) { sideT = 0.7; sideTick(); jobTick(); if (c) { c.regrow(deps.now()); st.taken = c.serialize(); } }
    },
    /* Karte am linken Rand: verfolgter Auftrag, sonst die Hauptmission */
    card() {
      if (!st.on) return null;
      const foot = deps.padUsed() ? 'Logbuch: im Pausenmenü' : `${deps.K('log')} Logbuch`, tr = st.track || '';
      if (tr.startsWith('side:') && st.side[tr.slice(5)]) {
        const s = sideOf(tr.slice(5)), have = sideHave(s);
        return { key: tr, eye: 'Nebenauftrag', title: s.title, text: s.text, k: s.n > 1 ? have / s.n : null, count: s.n > 1 ? `${have} / ${s.n}` : '', foot };
      }
      if (tr.startsWith('job:')) {
        const j = st.jobs.find((q) => 'job:' + q.no === tr);
        if (j) return { key: tr, eye: 'Lieferung', title: j.who, text: `Liefere die Ware an der Handelskiste oder am Handelsterminal ab. Lohn: ${j.coins} Münzen.`, cost: { [j.id]: j.n }, have: deps.have, foot };
      }
      if (tr.startsWith('folk:')) {
        const q = st.folk.find((x) => 'folk:' + x.key === tr);
        if (q) return { key: tr, eye: 'Bitte von ' + q.who, title: q.kind === 'paket' ? `${q.what} für ${q.toName}` : `${RESOURCES[q.id].name} für ${q.who}`,
          text: q.kind === 'paket' ? `Bring es zu ${q.toName} (${q.toTitle}), ${q.place}. Lohn: ${q.coins} Münzen.` : `Bring die Ware zu ${q.who} (${q.title}), ${q.place}. Lohn: ${q.coins} Münzen.`,
          cost: q.kind === 'bring' ? { [q.id]: q.n } : null, have: deps.have, foot };
      }
      const s = step();
      if (!s) return null;
      const m = MAIN[s.m];
      return { key: 'm:' + s.id, eye: 'Hauptmission', n: s.i + 1, total: m.steps.length, title: s.title, text: stepText(s), cost: s.repair != null ? REPAIR[s.repair].cost : null, have: deps.have, foot, main: true };
    },
    /* Markierung in der Welt: { p, name, up } oder null */
    goal() {
      if (!st.on) return null;
      const tr = st.track || '';
      if (tr.startsWith('side:') && st.side[tr.slice(5)]) return sideGoal(sideOf(tr.slice(5)));
      if (tr.startsWith('job:')) { const h = deps.home() && deps.cratePos(); return h ? { p: h, name: 'Handelskiste', up: 1.4 } : null; }
      if (tr.startsWith('folk:')) {
        const q = st.folk.find((x) => 'folk:' + x.key === tr);
        return q ? deps.person(q.kind === 'paket' ? q.to : q.from, q.kind === 'paket' ? q.toName : q.who) : null;
      }
      return mainGoal();
    },
    folkOffer, folkTake, folkDue, folkDone, folkDrop, folkFull: () => st.folk.length >= FOLK_MAX, folkCount: () => st.folk.length + ':' + st.folkDone.length,
    track(key) { st.track = key === 'main' || st.track === key ? null : key; },
    jobs: jobView, deliver, swap,
    trackJob(i) { const j = st.jobs[i]; if (j && !j.wait) this.track('job:' + j.no); },
    nara,
    /* Alles fürs Logbuch */
    view() {
      const s = step(), cur = s ? s.m : MAIN.length;
      const stepView = (q, mi, qi) => {
        const now = mi === cur && qi === s.i, done = mi < cur || (mi === cur && qi < s.i);
        const cost = now && q.repair != null ? Object.entries(REPAIR[q.repair].cost).map(([id, n]) => ({ id, n, have: deps.have(id), src: sourceOf(id) })) : null;
        return { title: q.title, state: done ? 'done' : now ? 'now' : 'next', text: now ? stepText(q) : '', cost };
      };
      const missionView = (m, mi) => ({
        id: m.id, title: m.title, about: m.about, coins: m.coins, xp: m.xp + m.steps.reduce((a, q) => a + (q.xp || 0), 0),
        state: mi < cur ? 'done' : mi === cur && st.on ? 'now' : 'next', steps: m.steps.map((q, qi) => stepView(q, mi, qi)),
      });
      const sideView = (q) => ({ id: q.id, title: q.title, text: q.text, n: q.n, have: sideHave(q), coins: q.coins, xp: q.xp, track: st.track === 'side:' + q.id });
      return {
        on: st.on, track: st.track, main: MAIN.map(missionView),
        side: SIDE.filter((q) => st.side[q.id]).map(sideView), sideDone: st.sideDone.map((id) => sideOf(id)?.title).filter(Boolean),
        jobs: jobView(), jobsDone: st.jobsDone, folk: folkView(), log: [...st.log].reverse(),
      };
    },
    serialize: () => ({
      on: st.on, i: st.i, f: { ...st.f }, side: st.side, sideDone: st.sideDone, jobs: st.jobs, jobNo: st.jobNo, jobsDone: st.jobsDone,
      track: st.track, folk: st.folk, folkDone: st.folkDone, log: st.log, taken: deps.crash()?.serialize() || st.taken,
    }),
    /* d = Daten der Welt (null = neue Welt). Spielstände vor 4.34 haben kein mis: Welten mit Schiff beginnen bei
       „Zu den Sternen“, Welten ohne Schiff beim ersten Funkspruch. */
    restore(d) {
      st = fresh(); startT = 1.5; sideT = 1;
      const m = d?.mis;
      if (m && typeof m === 'object') {
        const obj = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
        st.on = !!m.on; st.f = { ...obj(m.f) }; st.i = Math.max(0, Math.min(STEPS.length, Math.floor(+m.i || 0)));
        for (const [id, v] of Object.entries(obj(m.side))) if (sideOf(id)) st.side[id] = { n: Math.max(0, +v?.n || 0) };
        st.sideDone = (Array.isArray(m.sideDone) ? m.sideDone : []).filter(sideOf);
        st.jobs = (Array.isArray(m.jobs) ? m.jobs : []).slice(0, JOBS).filter((j) => j && (Number.isFinite(j.wait) || (RESOURCES[j.id] && j.n > 0 && j.coins >= 0)));
        st.jobNo = Math.max(0, Math.floor(+m.jobNo || 0)); st.jobsDone = Math.max(0, Math.floor(+m.jobsDone || 0));
        st.folk = (Array.isArray(m.folk) ? m.folk : []).slice(0, FOLK_MAX).filter((q) => q && typeof q.key === 'string' && q.coins >= 0 && (q.kind === 'paket' ? q.to != null : RESOURCES[q.id] && q.n > 0));
        st.folkDone = (Array.isArray(m.folkDone) ? m.folkDone : []).filter((k) => typeof k === 'string').slice(-40);
        st.track = typeof m.track === 'string' ? m.track : null;
        st.log = (Array.isArray(m.log) ? m.log : []).filter((l) => typeof l?.t === 'string').slice(-LOG_MAX);
        for (const [k, v] of Object.entries(obj(m.taken))) if (Number.isFinite(+v)) st.taken[k] = +v;
      } else if (d) {
        if (d.shipOwned !== false) {
          st.i = STEPS.findIndex((s) => s.id === 'space'); st.f.old = true;
          for (const s of STEPS.slice(0, st.i)) st.f[s.id] = true;
        }
        st.fresh = true;
      }
    },
    /* nach dem Laden eines alten Spielstands: was schon gebaut ist, gilt als erledigt (ohne Belohnung) */
    settle() {
      if (!st.fresh) return;
      delete st.fresh;
      for (const s of SIDE) if ((s.build || s.main) && sideHave(s) >= s.n) st.sideDone.push(s.id);
    },
  };
}
