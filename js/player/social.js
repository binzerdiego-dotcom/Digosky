/* Umgang mit Leuten (Prompt 20b): ansprechen, Gesprächsrad, Wirkung jeder Wahl, Handel, Bitten, Diebstahl am Marktstand und
   Treffer durch andere. Verbindet Leute (js/npc), Rad (js/ui/wheel.js) und Spielfigur. Zustand 'dialog': das Spiel läuft
   weiter, die Figur steht still und schaut die Person an.
   Grüssen macht freundlicher, Entschuldigen beruhigt (Erfolg je nach Stimmung), Beleidigen macht sauer – bis zur Prügelei. */
import * as THREE from 'three';
import { bus } from '../core/bus.js';
import { rng, mixSeed } from '../core/rng.js';
import { RESOURCES, PRICE } from '../world/resources.js';
import { act, done, TOUGH } from '../npc/act.js';
import { MOODS, moodOf, feel } from '../npc/mind.js';
import { escalate } from '../npc/react.js';
import { sayLine, speak, personName, pickLine, speaking } from '../npc/speech.js';
import { LINES, TIPS, RUMOURS, MINE } from '../npc/lines.js';
import { FOLK, titleOf } from '../npc/names.js';
import { openWheel, closeWheel, setHead, setItems, setSaid, setCard, wheelFrame, esc } from '../ui/wheel.js';
import { headHeight } from '../ui/bubbles.js';
import { folkRow } from '../ui/logbook.js';
import { addItem } from './inventory.js';
import { spendCoins } from './progress.js';

const REACH = 2.6,          // so nah muss man stehen, um jemanden anzusprechen (m)
  PATIENCE = 7,             // so lange hört einem jemand mitten im Streit zu (s)
  BORED = 45,               // nach so langer Stille geht die Person weiter (s)
  STALL = 2.1, STEAL_PAUSE = 90;   // Marktstand: Reichweite (m), Pause bis zum nächsten Griff (s)
const DEAF = new Set(['fall', 'flee', 'shove', 'hit', 'startle']);     // dabei hört niemand zu
const GIVERS = new Set(['zivil', 'haendler', 'barkeeper', 'arbeiter', 'pilot', 'kabine', 'tanz']);
/* So gern lässt sich jemand beruhigen */
const CALM = { freundlich: 1, neutral: 1, genervt: 0.88, aengstlich: 0.8, sauer: 0.6, panisch: 0.4 };
const WARES = { obst: ['beeren', 'korn', 'melone', 'proviant', 'safran', 'naehrloesung', 'delikatessen'], technik: ['eisenbarren', 'kupferbarren', 'glas', 'bauteile', 'elektronik', 'linse', 'energiezelle', 'kunststoff'] };
const DRINKS = [
  { drink: 'limo', name: 'Kometenlimo', about: 'Prickelt. Füllt Leben und Ausdauer ganz', price: 18, color: '#4ad0ff', hp: 200, say: 'Prost! Du fühlst dich wie neu.' },
  { drink: 'tee', name: 'Nebeltee', about: 'Warm und sanft. +80 Leben', price: 8, color: '#8fe0a8', hp: 80, say: 'Der Tee wärmt dich von innen.' },
  { drink: 'saft', name: 'Sternfrucht-Saft', about: 'Süss. +40 Leben, volle Ausdauer', price: 6, color: '#ffb23c', hp: 40, say: 'Fruchtig und eiskalt.' },
];

/* deps: { crowd, foot, K(aktion), missions, toast(t, s), enter() / leave() (Zustand wechseln), trade(laden, zurück), sell(id, n, münzen), day(), now(),
           rumours() → Sätze über die Umgebung, sounds: { hit(), coins(n), step() } } */
export function createSocial(deps) {
  const { crowd, foot, missions } = deps;
  const S = { n: null, page: 'main', heat: 0, call: null, quiet: 0, over: 0, offer: undefined, key: '' };
  const fw = new THREE.Vector3(), stolen = new Map(), stock = new Map();
  let mark = null, aimT = 0, luck = Math.random;
  const facing = () => fw.set(Math.sin(foot.p.yaw), 0, Math.cos(foot.p.yaw)).applyQuaternion(foot.p.frame);
  const subOf = (n) => (n.dna.species === 'mensch' ? '' : FOLK[n.dna.species] + ' · ') + titleOf(n.s.job, n.dna.fem);
  const whoOf = (n) => ({ seed: n.s.seed, name: personName(n), title: titleOf(n.s.job, n.dna.fem), place: n.G.label || n.G.place || 'Aussenposten', giver: GIVERS.has(n.s.job) && !!n.who });
  const p = () => foot.p.wp;

  /* ---------- Ansprechen und Stehlen: Hinweis [E] ---------- */
  function target() {
    const hears = (n) => n.mind && n.s.do !== 'schlafen' && n.s.do !== 'kampf' && !DEAF.has(n.act?.k);
    // wer gerade zuschlägt oder die Polizei ruft, geht vor
    const best = crowd.ahead(p(), facing(), REACH, 0.2, (n) => hears(n) && (n.act?.k === 'attack' || n.act?.k === 'call')) || crowd.ahead(p(), facing(), REACH, 0.42, hears);
    return best && Math.abs(best.n.pos.y - p().y) < 2 ? best.n : null;
  }
  function stallHere() {
    if (!foot.p.crouch) return null;
    for (const G of crowd.groups.values()) for (const s of G.stalls) {
      const d = Math.hypot(s.p.x - p().x, s.p.z - p().z);
      if (d < STALL && Math.abs(s.p.y - p().y) < 1.5) return { ...s, G };
    }
    return null;
  }
  function steal(s) {
    const key = s.G.name + s.kind, now = deps.now();
    if (now - (stolen.get(key) ?? -999) < STEAL_PAUSE) { deps.toast('Hier liegt gerade nichts in Reichweite', 1.8); return; }
    stolen.set(key, now);
    const list = WARES[s.kind] || WARES.obst, id = list[Math.floor(Math.random() * 4)];
    addItem(id, 1);
    const seen = crowd.notice('diebstahl', p());
    deps.toast(seen ? `${RESOURCES[id].name} eingesteckt – und jemand hat es gesehen!` : `${RESOURCES[id].name} heimlich eingesteckt`, 2.4);
  }
  function interact(use) {
    const E = deps.K('interact'), stall = stallHere();
    if (stall) { if (use) steal(stall); return `${E} Ware einstecken (Diebstahl)`; }
    if (!foot.p.grounded) return '';
    const n = target();
    if (!n) return '';
    if (use) { begin(n); return ''; }
    const name = personName(n);
    if (n.act?.k === 'attack') return `${E} ${name} beschwichtigen`;
    if (n.act?.k === 'call') return `${E} ${name} vom Anruf abhalten`;
    const due = missions.folkDue(n.s.seed);
    return `${E} Mit ${name} sprechen · ${due ? (due.ready ? 'wartet auf dich' : 'wartet auf Ware') : wish(n) ? 'hat eine Bitte' : titleOf(n.s.job, n.dna.fem)}`;
  }

  /* ---------- Gespräch ---------- */
  /* Für die Kamera: steht oder sitzt noch jemand zwischen n und ihr? o = Kopf von n, dir und far = Weg zur Kamera */
  const nobody = (n) => (o, dir, far) => !n.G.list.some((m) => {
    if (m === n || m.away || !m.pos) return false;
    const x = m.pos.x - o.x, z = m.pos.z - o.z, flat = Math.hypot(dir.x, dir.z) || 1, t = (x * dir.x + z * dir.z) / flat;
    return t > 0.2 && t < far + 0.3 && Math.abs(x * dir.z - z * dir.x) / flat < 0.34 && Math.abs(m.pos.y - n.pos.y) < 1;
  });
  function begin(n) {
    const a = n.act, heat = a?.k === 'attack';
    S.call = a?.k === 'call' && (a.ph === 1 || a.ph === 2) ? a.deed : null;
    S.heat = heat ? PATIENCE : 0; S.n = n; S.quiet = S.over = 0; S.offer = undefined;
    act(n, 'talk', p(), null, { heat });
    n.words = null;
    foot.p.talk = { ...n.pos, h: 1.5, clear: nobody(n) };
    foot.p.phone = foot.p.dance = false;
    deps.enter();
    openWheel();
    const mood = moodOf(n);
    if (missions.folkDue(n.s.seed)?.kind === 'paket') speak(n, 'Hallo! Hast du etwas für mich?', 'froh');
    else if (heat) sayLine(n, 'beleidigt', 'sauer', 'sauer');
    else sayLine(n, 'hallo', mood, toneOf(mood));
    page('main');
  }
  const toneOf = (mood) => (mood === 'sauer' || mood === 'genervt' ? 'sauer' : mood === 'freundlich' ? 'froh' : mood === 'neutral' ? 'ruhig' : 'angst');
  /* Ende: bye = die Person verabschiedet sich, sonst hat sie etwas anderes vor (Streit, Flucht) */
  function end(bye = true) {
    const n = S.n;
    if (!n) return;
    S.n = null;
    closeWheel();
    foot.p.talk = null;
    if (n.act?.k === 'talk') {
      const mood = moodOf(n);
      if (S.call) { n.report = S.call; act(n, 'call', p(), null, { deed: S.call, again: true }); }
      else if (S.heat > 0) act(n, 'attack', p());
      else { if (bye && !speaking(n)) sayLine(n, 'tschuess', mood, toneOf(mood)); done(n); }
    }
    deps.leave();
  }
  const refuses = (n) => { const m = moodOf(n); return m === 'sauer' || m === 'panisch' || m === 'aengstlich' || (m === 'genervt' && n.h(95 + (n.mind.told % 5)) < 0.55) ? m : null; };

  /* Bitte einer Person; das Ergebnis gilt, bis sich an den eigenen Aufträgen etwas ändert (für den Hinweis jedes Bild gebraucht) */
  const offers = new Map();
  let offerKey = '';
  function wish(n) {
    const key = Math.floor(deps.day()) + ':' + missions.folkCount();
    if (key !== offerKey) { offerKey = key; offers.clear(); }
    if (!offers.has(n.s.seed)) {
      const others = n.G.list.filter((q) => q !== n && q.who && !TOUGH.has(q.s.job)).map(whoOf);
      offers.set(n.s.seed, missions.folkOffer(whoOf(n), others));
    }
    return offers.get(n.s.seed);
  }
  function offerOf(n) {
    if (S.offer === undefined) {
      S.offer = wish(n);
    }
    return S.offer;
  }
  const chance = (n) => {
    const m = n.mind, mood = moodOf(n);
    if (mood === 'freundlich' || mood === 'neutral') return 1;
    const k = CALM[mood] - (S.heat > 0 ? 0.18 : 0) - 0.07 * m.insults - 0.06 * m.tries + m.like / 260 + (foot.p.hands ? 0.25 : 0);
    return Math.max(0.15, Math.min(0.97, k));
  };
  const chanceText = (c) => (c > 0.8 ? 'Erfolg: sehr wahrscheinlich' : c > 0.6 ? 'Erfolg: gute Chancen' : c > 0.38 ? 'Erfolg: ungewiss' : 'Erfolg: schwierig');

  function page(name, keep = false) {
    const n = S.n, mood = moodOf(n), calm = mood === 'freundlich' || mood === 'neutral', angry = mood === 'sauer' || S.heat > 0, name1 = personName(n);
    S.page = name;
    const due = missions.folkDue(n.s.seed);
    if (name === 'main') {
      setCard('');
      const c = chance(n), shop = n.s.job === 'haendler' || n.s.job === 'barkeeper', offer = S.heat > 0 ? null : offerOf(n);
      const busy = S.heat > 0 ? 'Dafür ist jetzt keine Zeit' : angry ? `${name1} ist zu wütend` : '';
      setItems([
        { id: 'gruss', icon: 'wink', label: 'Grüssen', note: 'Freundlich sein schadet nie', off: S.heat > 0 ? busy : '' },
        { id: 'fragen', icon: 'frage', label: 'Fragen', note: 'Tipps, Gerüchte, Wege', off: busy },
        { id: 'handel', icon: 'muenze', label: 'Handeln', note: n.s.job === 'barkeeper' ? 'Getränke kaufen' : 'Kaufen und verkaufen', off: !shop ? 'Hat nichts zu verkaufen' : busy || (mood === 'aengstlich' || mood === 'panisch' ? `${name1} hat Angst` : '') },
        due ? { id: 'geben', icon: 'paket', label: 'Abgeben', note: due.ready ? `${due.kind === 'paket' ? due.what : RESOURCES[due.id].name} überreichen` : '', off: due.ready ? busy : `Es fehlen noch ${due.n - due.have} ${RESOURCES[due.id].name}`, tone: 'gut' }
          : { id: 'auftrag', icon: 'auftrag', label: 'Auftrag', note: offer ? `${name1} hat eine Bitte` : '', off: offer ? busy || (missions.folkFull() ? 'Du hast schon drei Bitten offen' : '') : 'Gerade keine Bitte' },
        { id: 'schimpfen', icon: 'schimpf', label: 'Beleidigen', note: angry ? 'Das gibt Ärger!' : 'Macht sauer', tone: 'warn' },
        { id: 'friede', icon: 'friede', label: calm ? 'Entschuldigen' : 'Beruhigen', note: calm ? 'Nicht nötig, aber nett' : chanceText(c), tone: 'gut' },
      ], keep);
    } else if (name === 'fragen') {
      setItems([
        { id: 'tipp', icon: 'idee', label: 'Tipp', note: 'Ein Rat fürs Leben im All' },
        { id: 'geruecht', icon: 'ohr', label: 'Gerücht', note: 'Was erzählt man sich?' },
        { id: 'back', icon: 'back', label: 'Zurück', note: '' },
        { id: 'weg', icon: 'schild', label: 'Weg', note: 'Wo finde ich …?', off: n.G.signs.length ? '' : 'Hier gibt es nichts zu suchen' },
      ], keep);
    } else if (name === 'weg') {
      setItems([...n.G.signs.map((s, i) => ({ id: 'ort' + i, icon: 'pin', label: s.name, note: `${Math.round(Math.hypot(s.p.x - n.pos.x, s.p.z - n.pos.z))} m von hier` })), { id: 'back', icon: 'back', label: 'Zurück', note: '' }], keep);
    } else if (name === 'auftrag') {
      const q = S.offer;
      setCard(folkRow({ ...q, have: q.kind === 'bring' ? deps.have(q.id) : 1 }) + `<p>${esc(q.text)}</p>`);
      setItems([
        { id: 'ja', icon: 'check', label: 'Annehmen', note: `+${q.coins} Münzen`, tone: 'gut' },
        { id: 'nein', icon: 'nein', label: 'Ablehnen', note: 'Vielleicht später' },
      ], keep);
    }
    S.key = name + mood + (S.heat > 0) + (due?.ready ?? '') + n.mind.insults + n.mind.tries;
  }
  const mine = (key, vars = {}) => setSaid(pickLine(S.n, MINE[key], 'du:' + key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? ''));

  const DO = {
    gruss(n) {
      const mood = moodOf(n), again = deps.now() - n.mind.greeted < 60;
      mine('gruss');
      if (!again) { n.mind.greeted = deps.now(); feel(n, { like: 10, anger: -7, fear: -12 }); }
      if (again && (mood === 'freundlich' || mood === 'neutral')) sayLine(n, 'nochmal', null, 'ruhig');
      else sayLine(n, 'gruss', mood, toneOf(mood));
      if (mood === 'freundlich') n.mo.hit('wave', 1.4);
    },
    fragen: () => page('fragen'),
    back: () => page(S.page === 'weg' ? 'fragen' : 'main'),
    weg: () => page('weg'),
    tipp(n) { ask(n, 'tipp', () => TIPS[(Math.floor(n.h(96) * TIPS.length) + n.mind.told++) % TIPS.length]); },
    geruecht(n) {
      ask(n, 'geruecht', () => {
        const near = deps.rumours(), k = n.mind.told++, all = k % 2 === 0 && near.length ? near : RUMOURS;
        return all[(Math.floor(n.h(97) * all.length) + k) % all.length];
      });
    },
    handel(n) { deps.trade(shopOf(n), () => {}); S.quiet = 0; },
    auftrag(n) { page('auftrag'); speak(n, S.offer.text, 'ruhig'); },
    ja(n) {
      const q = S.offer;
      if (missions.folkTake(q)) { sayLine(n, 'auftrag_ja', null, 'froh'); feel(n, { like: 10 }); deps.toast(`Neue Bitte: ${q.kind === 'paket' ? `${q.what} für ${q.toName}` : `${q.n} ${RESOURCES[q.id].name} für ${q.who}`}`, 2.6); deps.sounds.step(); }
      S.offer = null; page('main');
    },
    nein(n) { sayLine(n, 'auftrag_nein', null, 'ruhig'); page('main'); },
    geben(n) {
      const due = missions.folkDue(n.s.seed), q = due && missions.folkDone(due.key);
      if (!q) return;
      feel(n, { like: 26, anger: -30 });
      sayLine(n, q.kind === 'paket' ? 'paket' : 'geschafft', null, 'froh');
      deps.toast(`+${q.coins} Münzen · +${q.xp} EP`, 2.4);
      page('main');
    },
    schimpfen(n) {
      mine('beleidigen');
      const m = n.mind;
      feel(n, { anger: 32 + 9 * m.insults, like: -20 });
      m.insults++;
      if (m.nerve < 0.3) feel(n, { fear: 16 });
      crowd.notice('beleidigung', n.pos, n);
      if (S.heat > 0) { S.heat = 0; sayLine(n, 'beleidigt', 'angriff', 'sauer'); act(n, 'attack', p()); end(false); return; }
      const what = escalate(n), mood = moodOf(n);
      if (what === 'scold') { sayLine(n, 'beleidigt', mood, toneOf(mood) === 'froh' ? 'ruhig' : toneOf(mood)); return; }
      // ein Wort zu viel: kurz sacken lassen, dann geht es los
      sayLine(n, 'beleidigt', what === 'attack' ? 'angriff' : what === 'flee' ? 'aengstlich' : 'sauer', what === 'flee' ? 'angst' : 'sauer');
      S.over = 0.75; S.then = what;
    },
    friede(n) {
      mine('beruhigen');
      const mood = moodOf(n), m = n.mind;
      if (luck() < chance(n)) {
        sayLine(n, 'beruhigt', mood, mood === 'aengstlich' || mood === 'panisch' ? 'angst' : 'ruhig');
        feel(n, { anger: -100, fear: -100, like: mood === 'freundlich' ? 0 : 8 });
        m.like = Math.max(m.like, -12);
        m.tries = m.insults = m.bumps = 0;
        n.report = n.fight = null;
        S.heat = 0; n.act.heat = false;
        if (S.call) { bus.emit('npc:call', { phase: 'break', deed: S.call, n }); S.call = null; deps.toast('Der Anruf ist abgesagt', 1.8); }
        if (mood !== 'freundlich' && mood !== 'neutral') deps.sounds.step();
      } else {
        m.tries++;
        feel(n, { anger: 5 });
        sayLine(n, 'stur', mood, toneOf(mood));
        if (S.heat > 0) S.heat = Math.max(0.6, S.heat - 2.4);
      }
    },
  };
  /* Frage stellen: wer schlecht gelaunt ist, antwortet nicht */
  function ask(n, key, answer) {
    mine(key);
    const no = refuses(n);
    if (no) { sayLine(n, 'verweigert', no, toneOf(no)); n.mind.told++; return; }
    speak(n, answer(), 'ruhig');
    feel(n, { like: 2 });
  }
  function showWay(n, s) {
    mine('weg', { ziel: s.name });
    const no = refuses(n);
    if (no) { sayLine(n, 'verweigert', no, toneOf(no)); return; }
    n.act.point = s.p;
    sayLine(n, 'weg', null, 'ruhig', { vars: { ziel: s.name } });
    mark = { p: s.p, name: s.name, up: 1.6, t: 70 };
  }

  /* ---------- Handel ---------- */
  function shopOf(n) {
    const mood = moodOf(n), like = n.mind.like, bar = n.s.job === 'barkeeper', k = mood === 'genervt' ? 1.2 : like >= 24 ? 0.88 : 1;
    const eye = `${personName(n)} · ${titleOf(n.s.job, n.dna.fem)}`, sub = mood === 'genervt' ? 'Schlechte Laune, schlechte Preise. Eine Entschuldigung hilft.' : like >= 24 ? 'Für Freunde gibt es bessere Preise.' : 'Wer freundlich ist, zahlt weniger.';
    sayLine(n, 'handel', mood, toneOf(mood) === 'sauer' ? 'sauer' : 'froh');
    if (bar) return { eye, title: 'An der Bar', sub, rate: 0.9 / k, goods: DRINKS.map((d) => ({ ...d, price: Math.max(1, Math.round(d.price * k)) })), buy: drink };
    // Ware des Tages: aus dem Seed der Person, Vorrat für diesen Tag
    const key = n.s.seed + ':' + Math.floor(deps.day());
    if (!stock.has(key)) {
      const r = rng(mixSeed(n.s.seed, 2040, Math.floor(deps.day()))), list = [...(WARES[n.s.spot === 1 ? 'technik' : 'obst'])];
      stock.set(key, Array.from({ length: 5 }, () => { const id = list.splice(r.int(0, list.length - 1), 1)[0]; return { id, left: Math.max(2, Math.round((4 + r() * 8) * Math.min(1.5, 14 / PRICE[id]))) }; }));
    }
    return { eye, title: 'Am Marktstand', sub, rate: Math.min(1.1, 1 / k), goods: stock.get(key).map((g) => ({ ...g, ref: g, price: Math.max(2, Math.ceil(PRICE[g.id] * 1.6 * k)) })), buy };
  }
  function buy(g, n) {
    if (g.left < n || !spendCoins(g.price * n)) return false;
    g.left -= n; g.ref.left = g.left;
    addItem(g.id, n); deps.sounds.coins(3);
    return true;
  }
  function drink(g) {
    if (!spendCoins(g.price)) return false;
    const v = foot.vitals.v;
    v.health = Math.min(200, v.health + g.hp);
    if (g.drink !== 'tee') { v.stamina = 1; v.exhausted = false; }
    deps.sounds.coins(1); deps.toast(g.say, 2);
    return true;
  }

  /* ---------- Treffer durch andere ---------- */
  bus.on('npc:hit', ({ n, kind, dmg, dir, force }) => {
    if (!foot.p.wp || foot.vitals.v.down) return;
    foot.vitals.damage(dmg, kind === 'schubs' ? 'Schubser' : 'Schlägerei');
    foot.shove(dir, force);
    deps.sounds.hit(kind);
    if (S.n && S.n !== n) end(false);
  });

  return {
    interact, target, begin, end,
    get partner() { return S.n; },
    get state() { return S; },
    set luck(f) { luck = f; },
    /* Zustand des Spielers für die Leute (crowd.update) */
    me: () => ({ hands: foot.p.hands, down: foot.vitals.v.down, health: foot.vitals.v.health, speed: foot.p.speed }),
    /* Jedes Bild im Gespräch */
    frame(dt) {
      const n = S.n;
      if (!n) { deps.leave(); return; }
      const d = Math.hypot(n.pos.x - p().x, n.pos.y - p().y, n.pos.z - p().z);
      if (!crowd.all.includes(n) || foot.vitals.v.down || d > 5 || n.act?.k !== 'talk') { end(false); return; }
      Object.assign(foot.p.talk, n.pos, { h: headHeight(n) });
      const m = n.mind, mood = MOODS[moodOf(n)];
      setHead({ name: personName(n), sub: subOf(n), mood, level: Math.max(m.anger, m.fear) / 100, patience: S.heat > 0 ? S.heat / PATIENCE : null });
      if (dt <= 0) return;
      if (S.over > 0) {
        if ((S.over -= dt) <= 0) { act(n, S.then, p()); end(false); }
        return;
      }
      if (S.heat > 0 && (S.heat -= dt) <= 0) { S.heat = 0; sayLine(n, 'angriff', null, 'sauer'); act(n, 'attack', p()); end(false); return; }
      S.quiet = speaking(n) ? 0 : S.quiet + dt;
      if (S.quiet > BORED) { sayLine(n, 'warten', null, 'ruhig'); end(false); return; }
      const got = wheelFrame(dt);
      if (got === 'back') { if (S.page === 'main') end(); else DO.back(); return; }
      if (got) {
        S.quiet = 0; n.act.point = null;
        if (got.startsWith('ort')) showWay(n, n.G.signs[+got.slice(3)]); else DO[got](n);
      }
      // Stimmung oder Vorrat haben sich geändert: Texte der Felder nachführen
      if (S.n === n && S.over <= 0) {
        const due = missions.folkDue(n.s.seed), key = S.page + moodOf(n) + (S.heat > 0) + (due?.ready ?? '') + m.insults + m.tries;
        if (key !== S.key) page(S.page, true);
      }
    },
    /* Jedes Bild zu Fuss: gezogener Laser vor Leuten (dir = Zielrichtung oder null), Markierung zum gezeigten Ort */
    tick(dt, dir) {
      if (mark && ((mark.t -= dt) <= 0 || Math.hypot(mark.p.x - p().x, mark.p.z - p().z) < 3 || Math.abs(mark.p.y - p().y) > 60)) mark = null;
      if (!dir) { aimT = 0.35; return; }
      if ((aimT -= dt) <= 0) { aimT = 0.9; crowd.aim(p(), dir); }
    },
    mark: () => mark,
    /* neue Welt oder anderer Ort */
    reset() { if (S.n) { S.n = null; closeWheel(); foot.p.talk = null; } mark = null; },
    forget() { stolen.clear(); stock.clear(); },
  };
}
