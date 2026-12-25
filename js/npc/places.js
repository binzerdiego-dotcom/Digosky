/* Orte der Leute (Prompt 20a, vorher feste Plätze aus 19a/19b): Plätze zum Sitzen, Schlafen, Arbeiten, Tanzen und Reden auf
   Stationen und am Aussenposten, dazu das Wegenetz und wer dort wohnt.
   Ein Platz: kind = Art (day.js), x, z, yaw im Rahmen des Ortes (yaw 0 = Blick nach +Z), a = [x, z] der Punkt, von dem aus man
   sich setzt (ohne: der Platz selbst), set = Gruppe (wer im selben Set ist, redet miteinander), do = was man dort tut
   (life.js), seat/prop = Höhe von Sitz und Fussstütze (m), work = { clip, layers } Handgriffe bei der Arbeit.
   stationLife() und outpostLife() liefern alles, was crowd.add() braucht: { people, places, nav, home, … }. */
import { mixSeed, rng } from '../core/rng.js';
import { DECK, HALL, PAD, FLOOR, BAR, stationSolids } from '../models/station.js';
import { LIFE, lifeSolids, stoolsOf } from '../models/stationlife.js';
import { createNav, boxesFree, lineDist } from './nav.js';

const W = Math.PI / 2;

/* ---------- Station ---------- */
function stationPlaces() {
  const out = [],
    add = (kind, x, z, yaw, o = {}) => out.push({ kind, x, z, yaw, do: 'stehen', ...o });
  // Betten: erst auf die Kante setzen (edge), dann hinlegen
  LIFE.beds.forEach((b, bed) => {
    const k = Math.sin(b.yaw);
    add('bett', b.x, b.z, b.yaw, { do: 'schlafen', seat: 0.52, bed, edge: [b.x + k * 0.25, b.z + 0.24, 0], a: [b.x + k * 0.35, b.z + 0.93] });
  });
  // Bar: zwei Plätze hinter der Theke, drei Hocker, dahinter Stehplätze
  for (const z of [-14.6, -13.2]) add('theke', 7.86, z, -W, { set: 'bar', work: { layers: ['wipe', 'serve', null, 'tidy'] } });
  for (const z of [-16.7, -14.65, -12.85]) add('hocker', 6.05, z, W, { do: 'sitzen', seat: 0.758, prop: 0.17, set: 'bar', a: [5.42, z + 0.22] });
  // Tische drinnen und draussen
  LIFE.tables.forEach((t, i) => {
    for (const [x, z, yaw] of stoolsOf(t)) {
      const a = yaw + Math.PI + 0.5;
      add(t.in ? 'halltisch' : 'tisch', x, z, yaw, {
        do: 'sitzen',
        seat: 0.49,
        set: 'tisch' + i,
        a: [t.x + Math.sin(a) * 1.12, t.z + Math.cos(a) * 1.12],
      });
    }
  });
  // Bänke: in der Halle und mit Blick aufs Landefeld
  for (const [k, l] of [
    [0, [-4.5, -3.4]],
    [1, [3.4, 4.5]],
  ])
    for (const x of l) add('bank', x, -17.86, x < -4 || x === 3.4 ? 0.1 : -0.1, { do: 'sitzen', seat: 0.525, set: 'hallbank' + k, a: [x, -17.0] });
  LIFE.benches.forEach((b, i) => {
    const s = Math.sin(b.yaw),
      c = Math.cos(b.yaw);
    for (const k of [-0.5, 0.5])
      add('bank', b.x + c * k, b.z - s * k, b.yaw - Math.sign(k) * 0.1, {
        do: 'sitzen',
        seat: 0.48,
        set: 'bank' + i,
        a: [b.x + c * k + s * 0.68, b.z - s * k + c * 0.68],
      });
  });
  // Markt: Händler hinter der Auslage, Kundschaft davor
  LIFE.stalls.forEach((s, i) => {
    add('stand', 20.28, s.z, -W, { set: 'markt' + i, work: { layers: ['tidy', null, 'wipe', null] } });
    for (const k of [-1, 0, 1]) add('markt', 18.2, s.z + k, W - k * 0.12, { set: 'markt' + i });
  });
  // Tanzfläche
  for (const [x, z, a] of [
    [-1.15, -1.1, 0.7],
    [0.2, 0.2, 0.3],
    [1.3, -1.2, -0.5],
    [-1.3, 0.9, 1.3],
    [1.25, 1.2, -1.7],
    [0.0, -1.5, 0],
    [-0.1, 1.5, 2.8],
  ])
    add('tanz', FLOOR.x + x, FLOOR.z + z, a, { do: 'tanzen' });
  // Zusammenstehen: Kreise aus drei Leuten; 'steh' = mit Glas in der Halle, 'crew' = Besprechung am Landefeld
  const ring = (kind, set, x, z, n, a0, r = 0.62) => {
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2;
      add(kind, x + Math.sin(a) * r, z + Math.cos(a) * r, a + Math.PI, { set });
    }
  };
  ring('steh', 'steh0', -1.3, -14.6, 3, 0.4);
  ring('steh', 'steh1', 5.0, -9.9, 3, 1.1);
  ring('plausch', 'plausch0', -12.0, -2.4, 3, 0.2);
  ring('plausch', 'plausch1', 5.2, -3.5, 3, 0.9);
  ring('plausch', 'plausch2', -13.2, 17.6, 3, 0.5);
  ring('plausch', 'plausch3', -3.2, -10.2, 3, 1.4);
  ring('crew', 'crew0', 12.6, -2.6, 4, 0.7, 0.75);
  ring('crew', 'crew1', 13.4, 16.6, 4, 0.2, 0.75);
  // Hinausschauen: am Panoramafenster und am Geländer
  for (const [x, z, yaw] of [
    [-1.4, -18.9, Math.PI],
    [0.2, -18.95, Math.PI],
    [1.7, -18.9, Math.PI],
    [-20.35, 4.9, -W],
    [-20.35, -4.0, -W],
    [-11.5, 20.4, 0],
    [11.6, 20.4, 0],
    [2.6, 20.4, 0.1],
    [20.3, 15.4, W],
    [20.25, -4.9, W],
  ])
    add('aussicht', x, z, yaw, { scan: 0.35 });
  add('tuer', -2.5, -7.05, 0.1, { scan: 0.4 });
  add('wache', 2.6, -7.05, -0.12, { scan: 0.4 });
  // Streife: einmal rundherum und durch die Halle
  [
    [-9.2, -5.4, 0.2],
    [-17.4, -4.0, -0.9],
    [-17.2, 6.4, 1.4],
    [-12.4, 14.4, 2.2],
    [0.2, 18.9, Math.PI],
    [12.2, 14.6, -2.2],
    [17.3, 4.2, -1.5],
    [16.2, -7.4, 0.9],
    [0.3, -10.6, Math.PI],
  ].forEach(([x, z, yaw], step) => add('runde', x, z, yaw, { step, scan: 0.75 }));
  // Fracht: vor jedem Kistenstapel ein Platz zum Aufheben und Abstellen
  [
    [16.75, 17.6, W],
    [18.05, -10.6, W],
    [-17.75, 2.1, -W],
    [-17.75, 3.4, -W],
    [6.0, -9.25, W],
  ].forEach(([x, z, yaw], store) => add('lager', x, z, yaw, { store }));
  // Reparieren: Schaltkästen, Lampen am Landefeld, Terminal
  add('technik', -6.45, -6.86, Math.PI, { work: { layers: ['fix'] } });
  add('technik', 20.0, 5.6, W, { work: { layers: ['fix'] } });
  add('technik', 12.35, 7.0, -W, { work: { clip: 'crouch' } });
  add('technik', -12.35, 7.0, W, { work: { clip: 'crouch' } });
  add('terminal', -7.85, -10.2, -W, { work: { layers: ['type'] } });
  return out;
}

/* Bewohner: [Beruf, Tagesablauf, Anzahl, Einstellungen]. gang = gehören zusammen (gleicher Tagesablauf, gehen zu zweit oder
   zu dritt), bed = schläft im Wohntrakt, sonst im Wohnring (Aufzug) */
const STATION_PEOPLE = [
  ['barkeeper', 'bar_tag'],
  ['barkeeper', 'bar_nacht'],
  ['haendler', 'handel', { spot: 0 }],
  ['haendler', 'handel', { spot: 1 }],
  ['tuersteher', 'tuersteher'],
  ['wache', 'wache_tag'],
  ['wache', 'wache_nacht'],
  ['polizei', 'streife_frueh', { step: 0 }],
  ['polizei', 'streife_spaet', { step: 4, gang: 'streife' }],
  ['polizei', 'streife_spaet', { step: 4, gang: 'streife' }],
  ['polizei', 'streife_nacht', { step: 2 }],
  ['arbeiter', 'fracht_frueh'],
  ['arbeiter', 'fracht_frueh'],
  ['arbeiter', 'fracht_spaet'],
  ['arbeiter', 'technik_tag'],
  ['arbeiter', 'technik_nacht'],
  ['pilot', 'crew', { gang: 'crew' }],
  ['kabine', 'crew', { gang: 'crew' }],
  ['pilot', 'crew', { gang: 'crew2', late: 0.8 }],
  ['kabine', 'crew', { gang: 'crew2', late: 0.8 }],
  ['tanz', 'taenzer', { fem: 1, gang: 'show' }],
  ['tanz', 'taenzer', { gang: 'show' }],
  ['tanz', 'taenzer', { fem: 1 }],
  ['zivil', 'frueh', { gang: 'paar1', bed: true }],
  ['zivil', 'frueh', { gang: 'paar1', bed: true }],
  ['zivil', 'frueh', { bed: true }],
  ['zivil', 'normal', { gang: 'trio' }],
  ['zivil', 'normal', { gang: 'trio' }],
  ['zivil', 'normal', { gang: 'trio' }],
  ['zivil', 'normal', { bed: true }],
  ['zivil', 'normal', { bed: true }],
  ['zivil', 'pendler', { bed: true }],
  ['zivil', 'pendler'],
  ['zivil', 'spaet', { gang: 'paar2', bed: true }],
  ['zivil', 'spaet', { gang: 'paar2', bed: true }],
  ['zivil', 'spaet'],
];

/* ---------- Aussenposten (Rahmen von world/outpost.js): Vorplatz mit zwei Bänken, Terminal, Kisten, Tank ---------- */
function outpostPlaces(o) {
  const out = [],
    add = (kind, x, z, yaw, p = {}) => out.push({ kind, x, z, yaw, do: 'stehen', ...p });
  for (const [i, b] of o.benches.entries())
    for (const k of [-0.45, 0.45])
      add('sitz', b.x + k, b.z + 0.02, -k * 0.3, { do: 'sitzen', seat: 0.48, set: 'vorplatz' + i, a: [b.x + k, b.z + 0.72] });
  add('terminal', -1.75, 7.85, -2.35, { work: { layers: ['type'] } });
  add('technik', -6.55, 2.4, W, { work: { layers: ['fix'] } });
  add('technik', 6.75, -2.1, -W, { work: { layers: ['fix'] } });
  add('technik', -5.4, -5.0, 2.2, { work: { clip: 'crouch' } });
  [
    [5.25, 3.7, -W],
    [5.3, 5.05, -W],
    [-4.1, -1.35, Math.PI],
    [9.9, -8.8, -W],
  ].forEach(([x, z, yaw], store) => add('lager', x, z, yaw, { store }));
  for (const [set, x, z, a0] of [
    ['crew0', 2.2, 9.6, 0.4],
    ['crew1', -4.6, 9.4, 1.0],
  ])
    for (let i = 0; i < 3; i++) {
      const a = a0 + (i / 3) * Math.PI * 2;
      add('crew', x + Math.sin(a) * 0.68, z + Math.cos(a) * 0.68, a + Math.PI, { set });
    }
  for (const [x, z, yaw] of [
    [0, 11.4, 0],
    [8.2, 1.2, W],
    [-7.6, -1.5, -W],
    [-6.4, 7.6, -0.7],
  ])
    add('aussicht', x, z, yaw, { scan: 0.4 });
  [
    [1.6, 7.9, 0.3],
    [6.9, 7.2, 0.9],
    [8.2, -1.8, 1.5],
    [3.4, -7.0, 2.6],
    [-3.0, -7.0, -2.6],
    [-7.8, 0.6, -1.5],
    [-5.2, 7.4, -0.7],
  ].forEach(([x, z, yaw], step) => add('runde', x, z, yaw, { step, scan: 0.8 }));
  return out;
}
const OUTPOST_PEOPLE = [
  ['arbeiter', 'posten_frueh'],
  ['arbeiter', 'posten_frueh'],
  ['arbeiter', 'posten_spaet'],
  ['pilot', 'posten_pilot', { gang: 'crew' }],
  ['polizei', 'posten_pilot', { gang: 'crew' }],
  ['wache', 'posten_nacht'],
];

/* ---------- gemeinsam ---------- */
/* Rahmen des Ortes → Welt eintragen, unerreichbare Plätze weglassen */
function settle(list, nav, y) {
  return list.filter((p, id) => {
    const [ax, az] = p.a || [p.x, p.z];
    if (!nav.free(ax, az)) return false;
    p.id = id;
    p.lx = ax;
    p.lz = az; // hierhin führt der Weg
    p.pos = nav.world(p.x, p.z, y);
    p.from = nav.world(ax, az, y);
    if (p.do === 'sitzen') p.pos.y = p.from.y; // der Sitz selbst zählt nicht als Boden
    p.yaw = p.yaw + nav.rot;
    if (p.edge) {
      p.pos.y = p.from.y;
      p.side = nav.world(p.edge[0], p.edge[1], y);
      p.side.y = p.from.y;
      p.sideYaw = p.edge[2] + nav.rot;
    }
    p.by = null;
    return true;
  });
}
function people(list, seed, at) {
  let bed = 0;
  return list.map(([job, plan, o = {}], i) => {
    const s = mixSeed(seed, 2000, i),
      r = rng(mixSeed(seed, 2001, i)),
      gang = rng(mixSeed(seed, 2002, o.gang ? [...o.gang].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0 : i + 1000)),
      extra = ['glass', 'phone']; // ein D-Phone hat jeder dabei (20b)
    if (plan.startsWith('fracht') || plan.startsWith('posten')) extra.push('box');
    return {
      ...at,
      seed: s,
      job,
      plan,
      fem: o.fem,
      gang: o.gang || null,
      shift: (gang() - 0.5) * 0.7 + (o.late || 0),
      bed: o.bed ? bed++ : null,
      spot: o.spot,
      step: o.step ?? Math.floor(r() * 5),
      hold: job === 'zivil' ? (r() < 0.45 ? 'bag' : null) : undefined,
      hat: o.bed || job === 'tanz' ? null : undefined, // mit Hut schläft es sich schlecht
      extra,
      yaw: 0,
    };
  });
}

/* Orte, zu denen einem jemand den Weg zeigen kann (20b): [Name, x, z], dazu die Marktstände */
const STATION_SIGNS = [
  ['Bar', 5.4, -14],
  ['Tanzfläche', FLOOR.x, FLOOR.z],
  ['Markt', 17.6, -10.6],
  ['Wohntrakt', LIFE.quarters.door.x, LIFE.quarters.z1 + 1],
  ['Aufzug', LIFE.lift.x, LIFE.lift.z + LIFE.lift.d / 2 + 1],
  ['Landefeld', PAD.x, PAD.z],
];
const marks = (nav, y, signs, stalls = []) => ({
  signs: signs.map(([name, x, z]) => ({ name, p: nav.world(x, z, y) })),
  stalls: stalls.map((s) => ({ kind: s.kind, p: nav.world(s.x, s.z, y) })),
});

/* Station: st = createStation() (world/station.js) */
export function stationLife(st, seed) {
  const Q = LIFE.quarters,
    lift = LIFE.lift,
    boxes = [...stationSolids(), ...lifeSolids()].filter((b) => !b.deck),
    walls = boxesFree(boxes),
    c = Math.cos(st.rot),
    s = Math.sin(st.rot),
    E = DECK - 1.25;
  const nav = createNav({
    x0: -21,
    z0: -21,
    x1: 21,
    z1: 21,
    free: (x, z) => Math.abs(x) < E && Math.abs(z) < E && walls(x, z),
    cost(x, z) {
      if (Math.hypot(x - PAD.x, z - PAD.z) < PAD.r + 0.7) return 16; // übers Landefeld geht niemand
      if (x > HALL.x0 && x < HALL.x1 && z > HALL.z0 && z < HALL.z1) {
        if (Math.max(Math.abs(x - FLOOR.x), Math.abs(z - FLOOR.z)) < FLOOR.half + 0.35) return 6;
        if (x > BAR.x) return 3;
        if (x > 5.2 && z < -11.6) return 3; // hinter den Hockern
      }
      for (const t of LIFE.tables) if (Math.hypot(x - t.x, z - t.z) < 1.3) return 4;
      if (x > 19.6 && z < -4) return 4; // hinter den Ständen
      if (x > 19.5 && Math.abs(z) < 4.6) return 9; // offene Kante
      for (const l of LIFE.lanes) if (lineDist(l, x, z) < LIFE.laneWidth / 2 - 0.1) return 1;
      if (x > HALL.x0 && x < HALL.x1 && z < HALL.z1) return 1.3;
      if (x > Q.x0 && x < Q.x1 && z < Q.z1) return 1.2;
      return 2.1;
    },
    frame: { x: st.deck.x, z: st.deck.z, c, s, rot: st.rot },
    floor: st.floor,
  });
  const y = st.deck.y,
    zf = lift.z + lift.d / 2,
    spot = (x, z) => ({ x, z, pos: nav.world(x, z, y), by: null });
  return {
    people: people(STATION_PEOPLE, seed, nav.world(0, -6, y)),
    places: settle(stationPlaces(), nav, y),
    nav,
    ...marks(nav, y, STATION_SIGNS, LIFE.stalls),
    center: { x: st.deck.x, y, z: st.deck.z },
    cover: st.cover,
    /* Tür nach Hause: Kabine mit drei Stehplätzen, davor warten */
    home: {
      door: st.lift,
      yaw: st.rot,
      slots: [spot(lift.x - 0.75, lift.z - 0.55), spot(lift.x + 0.75, lift.z - 0.55), spot(lift.x, lift.z + 0.35)],
      wait: [spot(lift.x - 1.65, zf + 0.95), spot(lift.x + 1.35, zf + 1.0), spot(lift.x - 1.75, zf + 2.0), spot(lift.x + 1.0, zf + 2.2)],
      zone: { x0: lift.x - lift.w / 2, x1: lift.x + lift.w / 2, z0: lift.z - lift.d / 2, z1: zf + 0.55 },
    },
  };
}
/* Aussenposten: o = createOutpost() (world/outpost.js) */
export function outpostLife(o, seed) {
  const nav = createNav({
    x0: -13,
    z0: -13,
    x1: 13,
    z1: 13,
    free: o.walkable,
    height: o.height,
    cost: () => 1,
    frame: { x: o.site.x, z: o.site.z, c: Math.cos(o.site.rot), s: Math.sin(o.site.rot), rot: o.site.rot },
    floor: o.floor,
  });
  const y = o.site.y,
    spot = ([x, z]) => ({ x, z, pos: nav.world(x, z, y), by: null });
  return {
    people: people(OUTPOST_PEOPLE, seed, nav.world(0, 9, y)),
    places: settle(outpostPlaces(o), nav, y),
    nav,
    ...marks(nav, y, [
      ['Schleuse', o.lock.wait[0][0], o.lock.wait[0][1]],
      ['Terminal', -1.75, 7.85],
      ['Lager', 5.25, 4.4],
      ['Bänke', 2.2, 9.6],
    ]),
    center: { x: o.site.x, y, z: o.site.z },
    home: { door: o.lock.door, yaw: o.site.rot, slots: o.lock.slots.map(spot), wait: o.lock.wait.map(spot), zone: o.lock.zone },
  };
}
