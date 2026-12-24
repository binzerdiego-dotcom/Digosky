/* Entdeckungen (Prompt 18): Welten, Stationen, Ruinen, Vorkommen und besondere Orte. Wer nahe genug herankommt,
   bekommt Erfahrung und einen Eintrag im Logbuch. Gehört zur Welt (gespeichert als disc: { schlüssel: { k, n, w, d } }).
   Meldet Neues über den Ereignis-Bus: 'discovery' mit { kind, name, xp }. */
import { bus } from '../core/bus.js';
import { addXp } from './progress.js';

/* Arten: Name in der Mehrzahl, EP, Entfernung (m) */
export const KINDS = {
  welt: { name: 'Welten', one: 'Neue Welt', xp: 100 },
  station: { name: 'Stationen', one: 'Neue Station', xp: 100 },
  ort: { name: 'Besondere Orte', one: 'Besonderer Ort', xp: 50 },
  ruine: { name: 'Ruinen', one: 'Ruine', xp: 40, r: 26 },
  ader: { name: 'Vorkommen', one: 'Vorkommen', xp: 15, r: 9 },
};

/* deps: { world() → { key, name, type }, pos(), altitude(p), station(p) → Name, ruin(p) → { id, d } | null,
           deposits(), places() → [{ id, name, x, z, r }], day() } */
export function createDiscoveries(deps) {
  let found = {}, t = 0;
  function add(key, kind, name, where, quiet = false) {
    if (found[key]) return false;
    found[key] = { k: kind, n: name, w: where, d: Math.floor(deps.day()) + 1 };
    if (!quiet) { addXp(KINDS[kind].xp); bus.emit('discovery', { kind, name, xp: KINDS[kind].xp }); }
    return true;
  }
  function look() {
    const w = deps.world(), p = deps.pos();
    if (!w || !p) return;
    const st = deps.station(p);
    if (st) { add('station:' + st, 'station', st, 'über ' + w.name); return; }
    if (deps.altitude(p) > 2500) return;
    add('welt:' + w.key, 'welt', w.name, w.type);
    for (const o of deps.places()) if (Math.hypot(p.x - o.x, p.z - o.z) < o.r) add('ort:' + o.id, 'ort', o.name, w.name);
    const r = deps.ruin(p);
    if (r && r.d < KINDS.ruine.r) add(`ruine:${w.key}:${r.id}`, 'ruine', r.name, w.name);
    for (const d of deps.deposits()) if (Math.hypot(p.x - d.x, p.z - d.z) < KINDS.ader.r) add(`ader:${w.key}:${d.type}`, 'ader', d.name, w.name);
  }
  return {
    /* jedes Bild (nicht in der Pause) */
    tick(dt) { if ((t -= dt) > 0) return; t = 0.6; look(); },
    count: (kind) => { let n = 0; for (const k in found) if (found[k].k === kind) n++; return n; },
    /* [{ kind, name, items: [{ name, where, day }] }] in fester Reihenfolge */
    list: () => Object.entries(KINDS).map(([kind, K]) => ({ kind, name: K.name, xp: K.xp, items: Object.values(found).filter((f) => f.k === kind).map((f) => ({ name: f.n, where: f.w, day: f.d })) })),
    total: () => Object.keys(found).length,
    /* Startwelt kennt man schon (kein Fund, keine EP) */
    know(key, name, type) { add('welt:' + key, 'welt', name, type, true); },
    serialize: () => found,
    restore(d) {
      found = {}; t = 1;
      if (d && typeof d === 'object') for (const [k, v] of Object.entries(d)) if (KINDS[v?.k] && typeof v.n === 'string') found[k] = { k: v.k, n: v.n, w: String(v.w || ''), d: Math.max(1, Math.floor(+v.d || 1)) };
    },
  };
}
