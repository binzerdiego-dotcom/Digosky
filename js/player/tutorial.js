/* Tutorial (Prompt 15): freundliche Hinweise am Rand und Markierungen in der Welt, Schritt für Schritt vom ersten
   Umsehen bis zur ersten verdienten Münze. Endet mit der Mission „Schiff finden“.
   Jeder Schritt prüft selbst, ob er geschafft ist (Bewegung messen, Zustand des Hofs, Level, Münzen). Beim Neustart
   werden Schritte, die schon erfüllt sind (Hütte repariert …), ohne Anzeige übersprungen.
   Belohnungen kommen aus den Taten selbst (EP fürs Sammeln, Bauen …); am Ende gibt es Startgeld.
   Überspringen schaltet alles frei, was das Tutorial gegeben hätte: Werkzeug, Level 2, Startgeld, Mission.
   Gespeichert in der Welt als tut: { step, done, rewarded, mission }. */
import { bus } from '../core/bus.js';
import { HUT_STEPS } from '../world/hut.js';
import { TOOLS_COST, BED_COST, COLLECTOR_COST, GROW_TIME } from './camp.js';
import { level, xpTotal, xpFor, ensureXp, addCoins } from './progress.js';

export const START_COINS = 50;               // Startgeld am Ende des Tutorials
const MISSION = { id: 'schiff', title: 'Schiff finden',
  text: 'Ohne Raumschiff kommst du nicht von diesem Planeten weg. Sieh dich in der Gegend um – irgendwo muss eins zu finden sein.' };

/* deps: { foot, camp, K(aktion), padUsed(), view (js/ui/tutorial.js), sounds: { step(), mission() } } */
export function createTutorial(deps) {
  const { foot, camp, K } = deps;
  const t = { step: 0, done: true, rewarded: true, mission: null };
  const acc = { v: 0, yaw: null, pos: null, items: 0, earned: 0 };
  const resetAcc = () => { acc.v = 0; acc.yaw = null; acc.pos = null; acc.items = 0; acc.earned = 0; };

  bus.on('inventory', (d) => { if (d && d.n > 0) acc.items += d.n; });
  bus.on('camp', (e) => { if (e.kind === 'sell') acc.earned += e.coins; });

  /* Schritte: title, text, target (Stelle am Hof für die Markierung), cost (Chips), check(dt) → 0..1 */
  const STEPS = [
    { title: 'Sieh dich um', text: () => (deps.padUsed() ? 'Schau dich mit dem rechten Stick um.' : 'Bewege die Maus, um dich umzusehen.'),
      check() {
        const y = foot.p.camYaw;
        if (acc.yaw !== null) { let d = y - acc.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); acc.v += Math.abs(d); }
        acc.yaw = y;
        return acc.v / 2.6;
      } },
    { title: 'Lauf los', text: () => `Geh mit ${K('moveF')} ${K('moveL')} ${K('moveB')} ${K('moveR')} ein paar Schritte.`,
      check() {
        const p = foot.p.wp;
        if (acc.pos && foot.p.grounded) acc.v += Math.min(1, Math.hypot(p.x - acc.pos.x, p.y - acc.pos.y, p.z - acc.pos.z));
        acc.pos = { x: p.x, y: p.y, z: p.z };
        return acc.v / 10;
      } },
    { title: 'Sprinte', text: () => `Halte ${K('sprint')} beim Laufen, um zu rennen. Rennen kostet Ausdauer.`,
      check(dt) { if (foot.p.sprinting && foot.p.speed > 3) acc.v += dt; return acc.v / 1.6; } },
    { title: 'Jetpack', text: () => `Drück zweimal ${K('jump')} und halte die Taste: dein Jetpack trägt dich nach oben. Loslassen = gleiten.`,
      check(dt) { if (foot.p.jetOn) acc.v += dt; return acc.v / 1.0; } },
    { title: 'Rohstoffe sammeln', text: () => `Halte ${K('mine')} auf einen Baum, Busch oder Felsen, um mit dem Laser Holz, Fasern und Stein abzubauen.`,
      check() { return acc.items / 10; } },
    { title: 'Werkbank', target: 'bench', cost: TOOLS_COST, text: () => `Geh zur Werkbank neben der Hütte und bau mit ${K('interact')} dein Werkzeug.`,
      check: () => +camp.tools },
    { title: 'Dach reparieren', target: 'roof', cost: HUT_STEPS[0].cost, text: () => `Das Dach hat ein Loch. Stell dich vor die Hütte und flick es mit ${K('interact')}.`,
      check: () => +(camp.stage >= 1) },
    { title: 'Fenster und Tür', target: 'door', cost: HUT_STEPS[1].cost, text: () => `Jetzt sind die kaputten Fenster und die schiefe Tür dran. ${K('interact')} an der Hütte.`,
      check: () => +(camp.stage >= 2) },
    { title: 'Generator starten', target: 'generator', cost: HUT_STEPS[2].cost, text: () => `Reparier den alten Generator hinter der Werkbank – dann gibt es Strom und Licht.`,
      check: () => +(camp.stage >= 3) },
    { title: 'Das erste Beet', target: 'bed', cost: BED_COST, text: () => `Im Garten wartet ein verwildertes Beet. Grab es mit ${K('interact')} um und säe Beeren.`,
      check: () => +camp.st.bed.planted },
    { title: 'Erste Sammelmaschine', target: 'collector', cost: COLLECTOR_COST, text: () => `Bau auf dem Bauplatz neben der Hütte eine Sammelmaschine. Sie sammelt mit Strom von selbst Pflanzen.`,
      check: () => +camp.st.col.built },
    { title: 'Level aufsteigen', text: () => (camp.st.bed.grow >= GROW_TIME ? `Deine Beeren sind reif! Ernte sie mit ${K('interact')}. ` : camp.bufCount() > 0 ? `Leere die Sammelmaschine mit ${K('interact')}. ` : '')
        + 'Erfahrung gibt es fürs Sammeln, Bauen und Ernten. Erreiche Level 2.',
      target: () => (camp.st.bed.grow >= GROW_TIME ? 'bed' : camp.bufCount() > 0 ? 'collector' : null),
      check: () => (level() >= 2 ? 1 : Math.min(0.99, xpTotal() / xpFor(2))) },
    { title: 'Münzen verdienen', target: 'crate', text: () => `Bring Rohstoffe zur Handelskiste und verkaufe sie mit ${K('interact')}. Verdiene 20 Münzen.`,
      check: () => acc.earned / 20 },
  ];
  const TOTAL = STEPS.length;

  function finish() {
    t.done = true; t.step = TOTAL;
    deps.view.cardDone();
    if (!t.rewarded) { t.rewarded = true; addCoins(START_COINS); }
    if (!t.mission) {
      t.mission = MISSION.id;
      deps.view.banner('Neue Mission', MISSION.title, 'Tutorial geschafft · +' + START_COINS + ' Münzen Startgeld', 'mission');
      deps.sounds.mission();
    }
    bus.emit('tutorial', { kind: 'done' });
  }
  /* zum nächsten Schritt; schon erfüllte Zustands-Schritte werden still übersprungen */
  function advance() {
    t.step++;
    resetAcc();
    while (t.step < TOTAL && STEPS[t.step].target && STEPS[t.step].check(0) >= 1) t.step++;
    if (t.step >= TOTAL) finish();
  }

  let lastK = 0;
  return {
    get state() { return t; },
    active: () => !t.done,
    /* Jedes Bild zu Fuss (playing = nicht pausiert) */
    tick(dt, playing) {
      if (t.done) {
        // nach dem Tutorial: Mission als ruhige Karte (ohne Schritte)
        deps.view.setCard(t.mission === MISSION.id ? { key: 'm-' + MISSION.id, eye: 'Mission', title: MISSION.title, text: MISSION.text } : null);
        return;
      }
      const s = STEPS[t.step];
      const k = playing ? Math.max(0, Math.min(1, s.check(dt))) : lastK;
      lastK = k;
      deps.view.setCard({ key: 's' + t.step, eye: 'Tutorial', n: t.step + 1, total: TOTAL, title: s.title, text: s.text(), cost: s.cost,
        k: s.cost && k < 1 ? null : k, foot: 'Überspringen im Pausenmenü' });
      if (playing && k >= 1) { deps.view.cardDone(); deps.sounds.step(); advance(); }
    },
    /* Stelle am Hof, die markiert wird (oder null) */
    target() {
      if (t.done) return null;
      const tg = STEPS[t.step].target;
      return typeof tg === 'function' ? tg() : tg || null;
    },
    skip() {
      if (t.done) return;
      camp.giveTools();
      ensureXp(xpFor(2));
      t.step = TOTAL - 1;
      finish();
    },
    restart() { t.done = false; t.step = -1; advance(); bus.emit('tutorial', { kind: 'restart' }); },
    serialize: () => ({ ...t }),
    /* d = Daten der Welt; null = neue Welt (Tutorial beginnt). Ältere Welten (vor 4.29) haben es schon hinter sich. */
    restore(d) {
      const s = d?.tut;
      if (s) {
        t.step = Math.max(0, Math.min(TOTAL, Math.floor(+s.step || 0)));
        t.done = !!s.done || t.step >= TOTAL; t.rewarded = !!s.rewarded; t.mission = typeof s.mission === 'string' ? s.mission : null;
      } else if (d) { t.step = TOTAL; t.done = true; t.rewarded = true; t.mission = null; }
      else { t.step = 0; t.done = false; t.rewarded = false; t.mission = null; }
      resetAcc(); lastK = 0;
    },
  };
}
