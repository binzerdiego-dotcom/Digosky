/* Der Hof an der Hütte (Prompt 14/15): was man dort tun kann und was dabei passiert.
   - Werkbank: Werkzeug bauen (braucht man zum Reparieren)
   - Hütte reparieren in drei Schritten (Dach, Fenster und Tür, Generator)
   - Beerenbeet: umgraben und säen, wächst von selbst, reif ernten (dann wächst es neu)
   - Sammelmaschine: auf dem Bauplatz bauen, sammelt mit Strom vom Generator Pflanzen aus der Umgebung, leeren
   - Handelskiste: Rohstoffe gegen Münzen verkaufen (Fenster in js/ui/trade.js)
   Zustand gehört zur Welt (hut: Reparatur-Stufe, camp: { tools, bed, col }). Meldet Taten über den Bus:
   'camp' mit { kind: 'tools' | 'repair' | 'plant' | 'harvest' | 'build' | 'collect' | 'sell', … }. */
import { bus } from '../core/bus.js';
import { count, takeItems, addItem } from './inventory.js';
import { addXp } from './progress.js';
import { RESOURCES } from '../world/resources.js';
import { HUT_STEPS, HUT_LAST } from '../world/hut.js';

export const TOOLS_COST = { holz: 3, stein: 2 };
export const BED_COST = { fasern: 2 };
export const COLLECTOR_COST = { holz: 6, stein: 6, fasern: 3 };
export const GROW_TIME = 150;           // s bis das Beet reif ist
const HARVEST = 6;                      // Beeren je Ernte
const COLLECT_EVERY = 10;               // s je Stück in der Sammelmaschine
const COLLECT_MAX = 16;                 // so viel passt in den Behälter
const COLLECT_CYCLE = ['fasern', 'holz', 'fasern', 'moos'];
const XP = { tools: 10, repair: 30, plant: 10, harvest: 15, build: 30, collectEach: 2 };

export const costText = (cost) => Object.entries(cost).map(([id, n]) => `${RESOURCES[id].name} ${Math.min(count(id), n)}/${n}`).join(' · ');
export const missingText = (cost) => Object.entries(cost).filter(([id, n]) => count(id) < n).map(([id, n]) => `${n - count(id)} ${RESOURCES[id].name}`).join(', ');

/* deps: { hut: () => hut|null, hud, K(aktion), effects: { puff(spots), hammer(), harvest() }, openTrade(), saved(grund),
           gridOk() → Stromnetz der Basis reicht (Prompt 17a) } */
export function createCamp(deps) {
  const st = { stage: 0, tools: false, bed: { planted: false, grow: 0 }, col: { built: false, buf: {}, t: 0, n: 0 } };
  const bufCount = () => Object.values(st.col.buf).reduce((a, b) => a + b, 0);
  const powered = () => st.stage >= HUT_LAST;
  const gridOk = () => deps.gridOk?.() ?? true;          // Stromnetz der Basis nicht überlastet (Prompt 17a)

  function apply() {
    const h = deps.hut();
    if (!h) return;
    h.setStage(st.stage);
    h.setBed(st.bed.planted, st.bed.grow / GROW_TIME);
    h.setCollector(st.col.built);
  }
  function done(kind, extra = {}) { bus.emit('camp', { kind, ...extra }); deps.saved(kind); }

  /* ---------- Taten ---------- */
  function pay(cost) {
    if (takeItems(cost)) return true;
    deps.hud.toast('Dafür fehlt noch: ' + missingText(cost), 2.6);
    return false;
  }
  function buildTools() {
    if (!pay(TOOLS_COST)) return;
    st.tools = true;
    deps.effects.hammer(3);
    deps.effects.puff(deps.hut().yardSpots('bench'));
    deps.hud.toast('Werkzeug gebaut · jetzt kannst du reparieren', 2.8);
    addXp(XP.tools);
    done('tools');
  }
  function repair() {
    const step = HUT_STEPS[st.stage];
    if (!pay(step.cost)) return;
    const spots = deps.hut().workSpots(st.stage);
    st.stage++;
    apply();
    deps.effects.hammer();
    deps.effects.puff(spots);
    deps.hud.toast(step.done + (st.stage >= HUT_LAST ? ' · die Hütte ist wieder bewohnbar' : ''), 3);
    addXp(XP.repair);
    done('repair', { stage: st.stage });
  }
  function plant() {
    if (!pay(BED_COST)) return;
    st.bed.planted = true; st.bed.grow = 0;
    apply();
    deps.effects.puff(deps.hut().yardSpots('bed'));
    deps.effects.harvest();
    deps.hud.toast('Beet umgegraben und Beeren gesät', 2.4);
    addXp(XP.plant);
    done('plant');
  }
  function harvest() {
    st.bed.grow = 0;
    apply();
    addItem('beeren', HARVEST);
    deps.effects.harvest();
    addXp(XP.harvest);
    done('harvest');
  }
  function buildCollector() {
    if (!pay(COLLECTOR_COST)) return;
    st.col.built = true; st.col.buf = {}; st.col.t = 0;
    apply();
    deps.effects.hammer(6);
    deps.effects.puff(deps.hut().yardSpots('collector'));
    deps.hud.toast('Sammelmaschine gebaut · sie sammelt Pflanzen aus der Umgebung', 3);
    addXp(XP.build);
    done('build');
  }
  function emptyCollector() {
    const n = bufCount();
    for (const [id, k] of Object.entries(st.col.buf)) addItem(id, k);
    st.col.buf = {};
    deps.effects.harvest();
    addXp(n * XP.collectEach);
    done('collect', { n });
  }

  /* ---------- Hinweis und [E] in der Nähe ----------
   Gibt den Hinweis-Text zurück ('' wenn hier nichts zu tun ist). use = [E] wurde gedrückt. */
  function interact(p, use) {
    const h = deps.hut();
    if (!h) return '';
    const E = deps.K('interact');
    // nahe Dinge zuerst, die Hütte (grosser Bereich) zuletzt
    const near = ['bench', 'bed', 'collector', 'crate'].map((n) => [n, h.spotDist(n, p)]).filter(([n]) => h.canUse(n, p)).sort((a, b) => a[1] - b[1]);
    for (const [name] of near) {
      if (name === 'bench' && !st.tools) { if (use) buildTools(); return `${E} Werkzeug bauen · ${costText(TOOLS_COST)}`; }
      if (name === 'bed') {
        if (!st.bed.planted) { if (use) plant(); return `${E} Beet umgraben und Beeren säen · ${costText(BED_COST)}`; }
        if (st.bed.grow >= GROW_TIME) { if (use) harvest(); return `${E} Beeren ernten`; }
        const r = GROW_TIME - st.bed.grow;
        return `Beerenbeet · reif in ${r > 60 ? Math.ceil(r / 60) + ' min' : Math.ceil(r) + ' s'}`;
      }
      if (name === 'collector') {
        if (!st.col.built) {
          if (!powered()) return 'Bauplatz Sammelmaschine · braucht Strom: zuerst den Generator reparieren';
          if (use) buildCollector();
          return `${E} Sammelmaschine bauen · ${costText(COLLECTOR_COST)}`;
        }
        const n = bufCount();
        if (n > 0) { if (use) emptyCollector(); return `${E} Sammelmaschine leeren · ${n} Stück${n >= COLLECT_MAX ? ' (voll)' : ''}`; }
        return !powered() ? 'Sammelmaschine · kein Strom' : gridOk() ? 'Sammelmaschine · sammelt gerade' : 'Sammelmaschine · kein Strom (Netz überlastet)';
      }
      if (name === 'crate') { if (use) deps.openTrade(); return `${E} Handelskiste · Rohstoffe verkaufen`; }
    }
    if (st.stage < HUT_LAST && h.canRepair(p)) {
      const step = HUT_STEPS[st.stage];
      if (!st.tools) return `${step.name} · dafür brauchst du Werkzeug von der Werkbank`;
      if (use) repair();
      return `${E} ${step.name} · ${costText(step.cost)}`;
    }
    return '';
  }

  /* ---------- Zeit: Beet wächst, Sammelmaschine sammelt ---------- */
  let lastGrowKey = -1;
  const running = () => st.col.built && powered() && gridOk() && bufCount() < COLLECT_MAX;
  /* dt Sekunden weiter, auch in grossen Schritten (Abwesenheit). Gibt zurück, was dabei dazukam, oder null. */
  function advance(dt) {
    let ripe = false, got = 0;
    if (st.bed.planted && st.bed.grow < GROW_TIME) {
      st.bed.grow = Math.min(GROW_TIME, st.bed.grow + dt);
      ripe = st.bed.grow >= GROW_TIME;
      if (ripe) bus.emit('camp', { kind: 'ripe' });
      const k = Math.floor(st.bed.grow / GROW_TIME * 20);
      if (k !== lastGrowKey) { lastGrowKey = k; deps.hut()?.setBed(true, st.bed.grow / GROW_TIME); }
    }
    if (running()) {
      st.col.t += dt;
      while (st.col.t >= COLLECT_EVERY && bufCount() < COLLECT_MAX) {
        st.col.t -= COLLECT_EVERY; got++;
        const id = COLLECT_CYCLE[st.col.n++ % COLLECT_CYCLE.length];
        st.col.buf[id] = (st.col.buf[id] || 0) + 1;
      }
      st.col.t = Math.min(st.col.t, COLLECT_EVERY);
    }
    return ripe || got ? { ripe, got } : null;
  }
  /* Bewegung am Hof, jedes Bild in der Nähe */
  const animate = (dt) => deps.hut()?.animate(dt, running(), bufCount() / COLLECT_MAX);

  return {
    st, apply, interact, advance, animate,
    get stage() { return st.stage; },
    get tools() { return st.tools; },
    powered, bufCount,
    /* Tutorial überspringen: Werkzeug gibt es geschenkt */
    giveTools() { st.tools = true; },
    serialize: () => ({ tools: st.tools, bed: { ...st.bed }, col: { built: st.col.built, buf: { ...st.col.buf }, t: st.col.t, n: st.col.n } }),
    /* d = Daten der Welt (null = neue Welt). Ältere Welten (vor 4.29, ohne camp) haben das Werkzeug schon. */
    restore(d) {
      st.stage = d && Number.isInteger(d.hut) ? Math.max(0, Math.min(HUT_LAST, d.hut)) : 0;
      const c = d?.camp;
      st.tools = c ? !!c.tools : !!d;
      st.bed = { planted: !!c?.bed?.planted, grow: Math.max(0, Math.min(GROW_TIME, +c?.bed?.grow || 0)) };
      const buf = {};
      if (c?.col?.buf) for (const [k, v] of Object.entries(c.col.buf)) if (RESOURCES[k] && v > 0) buf[k] = Math.floor(v);
      st.col = { built: !!c?.col?.built, buf, t: +c?.col?.t || 0, n: Math.floor(+c?.col?.n || 0) };
      lastGrowKey = -1;
    },
  };
}
