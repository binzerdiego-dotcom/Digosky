/* Galaxie-Generator: das Paralleluniversum von DigoSky.
   Aus dem Seed der Welt entsteht eine Spiralgalaxie. Für die Karte gibt es zu jedem Sternsystem nur eine
   kurze Zusammenfassung (Lage, Sterntyp, Name); Planeten und Monde werden erst erzeugt, wenn man das
   System ansieht oder besucht (getSystem). Gleicher Seed → immer dasselbe Universum.
   System 0 ist das Heimatsystem, ein Paralleluniversum zu unserem Sonnensystem (mit „Erde“ und Luna).
   Prompt 08: Jedes System hat mindestens einen Gasriesen mit Monden, einen Asteroidengürtel (einige Brocken
   sind landbar, mit Bergbau-Aussenposten) und mindestens einen Kometen. Monde haben einen Bahnabstand (km),
   Planeten einen Startwinkel ihrer Bahn – wo alles gerade steht, rechnet js/world/orbits.js.
   Läuft ohne three.js (später auch im Web Worker). Einheiten der Karte: Lichtjahre (ly). */
import { rng, mixSeed } from '../core/rng.js';
import { systemName, planetName, moonName, word } from './names.js';
import { makePlanet, hsl } from './planets.js';

export const GALAXY_RADIUS = 42000;     // ly
const SYSTEM_COUNT = 5200;

/* Sterntypen: Farbe, Leuchtkraft (Sonne = 1), Grösse auf der Karte, Häufigkeit */
export const STAR_TYPES = {
  O: { label: 'Blauer Riese', color: '#9db8ff', lum: 60, size: 1.9, weight: 0.012 },
  B: { label: 'Blau-weisser Stern', color: '#b4c8ff', lum: 18, size: 1.6, weight: 0.03 },
  A: { label: 'Weisser Stern', color: '#dfe6ff', lum: 5, size: 1.35, weight: 0.06 },
  F: { label: 'Gelb-weisser Stern', color: '#fff3dc', lum: 2.2, size: 1.2, weight: 0.1 },
  G: { label: 'Gelber Stern', color: '#ffe6a8', lum: 1, size: 1.1, weight: 0.13 },
  K: { label: 'Oranger Zwerg', color: '#ffc07a', lum: 0.4, size: 1.0, weight: 0.2 },
  M: { label: 'Roter Zwerg', color: '#ff9468', lum: 0.08, size: 0.85, weight: 0.42 },
  W: { label: 'Weisser Zwerg', color: '#e8f2ff', lum: 0.03, size: 0.7, weight: 0.048 },
};
const STAR_KEYS = Object.keys(STAR_TYPES);

function pickStar(r, old) {
  // im Kern (alte Sterne) mehr rote und orange Sterne
  let x = r(), k = 'M';
  for (const key of STAR_KEYS) {
    let w = STAR_TYPES[key].weight;
    if (old && 'OBA'.includes(key)) w *= 0.3;
    if ((x -= w) < 0) { k = key; break; }
  }
  return k;
}
const gauss = (r) => (r() + r() + r() + r() - 2) * 0.87;

/* Fraktionen: grosse Mächte, die Regionen der Galaxie beanspruchen */
function makeFactions(seed) {
  const r = rng(mixSeed(seed, 77));
  const kinds = ['Bund', 'Konsortium', 'Republik', 'Allianz', 'Gilde', 'Kollektiv', 'Orden', 'Liga'];
  const list = [{ name: 'Erdbund', color: '#ff8a3d', home: true }];
  for (let i = 0; i < 6; i++) list.push({ name: `${r.pick(kinds)} von ${word(r, 2, 3)}`, color: hsl(i * 60 + r.range(0, 40), 0.65, 0.62) });
  return list;
}

/* ---------- Galaxie ---------- */
export function createGalaxy(seed) {
  const r = rng(mixSeed(seed, 1));
  const arms = 2 + (seed % 3);                 // 2–4 Spiralarme
  const twist = r.range(2.6, 3.6);             // wie stark die Arme gewunden sind
  const rot = r.range(0, Math.PI * 2);
  const factions = makeFactions(seed);

  /* Position eines Punktes auf einem Arm (t: 0 = innen, 1 = aussen) */
  const armPoint = (arm, t, spread, rr) => {
    const a = rot + arm / arms * Math.PI * 2 + t * twist + gauss(rr) * spread * (1.1 - t * 0.5);
    const d = (0.08 + t * 0.92) * GALAXY_RADIUS * (1 + gauss(rr) * 0.05);
    return [Math.cos(a) * d, Math.sin(a) * d];
  };

  const systems = new Array(SYSTEM_COUNT);
  // Heimatsystem: auf einem Arm, etwas mehr als halb so weit draussen wie der Rand
  {
    const hr = rng(mixSeed(seed, 5));
    const [x, y] = armPoint(0, 0.56, 0.02, hr);
    systems[0] = { id: 0, x, y, star: 'G', binary: null, name: 'Sonnensystem', home: true, faction: 0 };
  }
  for (let i = 1; i < SYSTEM_COUNT; i++) {
    const sr = rng(mixSeed(seed, i, 11));
    let x, y, core = false;
    if (sr() < 0.2) {           // Kern (Bulge)
      const d = Math.abs(gauss(sr)) * 0.16 * GALAXY_RADIUS, a = sr() * Math.PI * 2;
      x = Math.cos(a) * d * 1.15; y = Math.sin(a) * d; core = true;
    } else if (sr() < 0.12) {   // vereinzelt zwischen den Armen
      const d = (0.15 + sr() * 0.85) * GALAXY_RADIUS, a = sr() * Math.PI * 2;
      x = Math.cos(a) * d; y = Math.sin(a) * d;
    } else {
      [x, y] = armPoint(sr.int(0, arms - 1), Math.pow(sr(), 0.75), 0.32, sr);
    }
    const star = pickStar(sr, core);
    const binary = sr() < 0.18 ? pickStar(sr, core) : null;
    systems[i] = { id: i, x, y, star, binary, name: systemName(sr), home: false, faction: 0 };
  }
  // Fraktionen: Regionen um zufällige Mittelpunkte; weit draussen oft niemand
  const centers = factions.map((f, i) => (i === 0 ? [systems[0].x, systems[0].y, 5200] : (() => {
    const fr = rng(mixSeed(seed, 90 + i)), [x, y] = armPoint(fr.int(0, arms - 1), fr.range(0.2, 0.9), 0.2, fr);
    return [x, y, fr.range(7000, 13000)];
  })()));
  for (const s of systems) {
    let best = -1, bd = Infinity;
    centers.forEach(([cx, cy, rad], i) => { const d = Math.hypot(s.x - cx, s.y - cy) / rad; if (d < 1 && d < bd) { bd = d; best = i; } });
    s.faction = best;          // -1 = freies Gebiet
  }

  const cache = new Map();
  /* Volles System mit Planeten und Monden (nur bei Bedarf, dann zwischengespeichert) */
  function getSystem(id) {
    if (cache.has(id)) return cache.get(id);
    const s = systems[id];
    const full = s.home ? homeSystem(seed, s, factions) : randomSystem(seed, s, factions);
    cache.set(id, full);
    if (cache.size > 64) cache.delete(cache.keys().next().value);
    return full;
  }

  return { seed, arms, twist, rot, systems, factions, getSystem, home: systems[0] };
}

/* ---------- Zufälliges System ---------- */
function randomSystem(seed, s, factions) {
  const r = rng(mixSeed(seed, s.id, 23));
  const st = STAR_TYPES[s.star];
  const lum = st.lum + (s.binary ? STAR_TYPES[s.binary].lum : 0);
  const n = s.star === 'W' ? r.int(1, 3) : r.int(2, 8);
  const planets = [];
  let a = r.range(0.25, 0.5) * Math.sqrt(Math.max(0.1, lum)) * (s.binary ? 1.8 : 1);
  const used = [];
  const tempAt = (au) => Math.round(278 * Math.pow(lum, 0.25) / Math.sqrt(au) - 273 + 25);
  for (let i = 0; i < n; i++) {
    a *= i ? r.range(1.45, 1.9) : 1;
    // Gleichgewichts-Temperatur (vereinfacht) in °C; weit draussen öfter Gasriesen
    const tempC = Math.round(278 * Math.pow(lum, 0.25) / Math.sqrt(a) - 273 + 25);
    const big = tempC < -100 && r() < 0.55;
    const p = makePlanet({
      seed: mixSeed(seed, s.id, i, 31), name: planetName(r, s.name, i), tempC, orbitAU: +a.toFixed(2), big,
      faction: s.faction >= 0 ? factions[s.faction].name : null,
      avoid: used.length < 6 ? used : [],     // im selben System möglichst keine Typen doppelt
    });
    used.push(p.type);
    addMoons(r, seed, s, i, p, factions);
    planets.push(p);
  }
  // Prompt 08: eigene Zufallsfolge, damit die bisherigen Planeten genau gleich bleiben
  const r8 = rng(mixSeed(seed, s.id, 81));
  const F = s.faction >= 0 ? factions[s.faction].name : null;
  // Jedes System hat einen Gasriesen (wenn keiner entstanden ist: ein weiterer, äusserer Planet)
  if (!planets.some((p) => p.type === 'gas')) {
    const au = +(planets.at(-1).orbitAU * r8.range(1.5, 1.9)).toFixed(2), i = planets.length;
    const g = makePlanet({ seed: mixSeed(seed, s.id, i, 31), name: planetName(r8, s.name, i), tempC: tempAt(au), orbitAU: au, big: true, faction: F });
    addMoons(r8, seed, s, i, g, factions);
    planets.push(g);
  }
  planets.forEach((p, i) => finishOrbits(r8, p, i));
  // Jeder Gasriese hat eine Andock-Plattform hoch über den Wolken (dort betritt man ihn)
  for (const p of planets) if (p.type === 'gas' && !p.stations.length) {
    p.stations = [{ name: p.name + '-Dock', kind: 'plattform', altKm: 7.5, text: 'Andock-Plattform über den Wolkenbändern. Frachter tanken hier Gas.' }];
  }
  // Gürtel innen vor dem ersten Gasriesen, Kometen auf langen Ellipsen
  const gi = planets.findIndex((p) => p.type === 'gas');
  const inner = gi > 0 ? planets[gi - 1].orbitAU : planets[gi].orbitAU * 0.35;
  const b0 = inner * 1.18, b1 = Math.max(planets[gi].orbitAU * 0.72, b0 * 1.35);
  const belt = makeBelt(r8, seed, s, b0, b1, F);
  const comets = Array.from({ length: r8() < 0.4 ? 2 : 1 }, (_, k) => makeComet(r8, seed, s, k, planets.at(-1).orbitAU, F));
  return { ...s, starInfo: st, lum, planets, belt, comets };
}

/* Alle Körper eines Systems (Planeten, Monde, Gürtel-Brocken, Kometen) – für Suche und Himmel */
export function systemBodies(sys) {
  const list = [];
  for (const p of sys.planets) { list.push(p); for (const m of p.moons) list.push(m); }
  if (sys.belt) list.push(...sys.belt.rocks);
  if (sys.comets) list.push(...sys.comets);
  return list;
}

/* Bahn-Daten nachtragen: Startwinkel der Planeten (Grad), Abstand und Umlaufzeit der Monde */
function finishOrbits(r, p, i) {
  p.orbitDeg ??= +(r.range(0, 360)).toFixed(1);
  p.moons.forEach((m, j) => {
    m.parentName = p.name;
    const k = p.type === 'gas' ? r.range(9, 18) * (1 + j * 0.55) : r.range(18, 34) * (1 + j * 0.5);
    m.orbitKm ??= Math.round(p.radiusKm * k);
    m.orbitDeg ??= +(r.range(0, 360)).toFixed(1);
  });
}

/* Asteroidengürtel: Ring aus Gesteinsbrocken (au0 … au1), dazu 2–3 grosse, landbare Brocken */
const ASTEROID_KINDS = [
  { hue: 30, label: 'Eisenbrocken', ore: 'Eisen' }, { hue: 18, label: 'Kupferbrocken', ore: 'Kupfer' },
  { hue: 45, label: 'Goldader', ore: 'Gold' }, { hue: 210, label: 'Titanfels', ore: 'Titan' },
];
function makeBelt(r, seed, s, au0, au1, faction, fixed = null) {
  const name = fixed?.name || (s.home ? 'Splittergürtel' : word(r, 2, 2) + '-Gürtel');
  const n = fixed?.rocks?.length || r.int(2, 3);
  const rocks = [];
  for (let k = 0; k < n; k++) {
    const f = fixed?.rocks?.[k] || {};
    const kind = ASTEROID_KINDS[(f.kind ?? r.int(0, ASTEROID_KINDS.length - 1))];
    const a = makePlanet({
      seed: mixSeed(seed, s.id, 900 + k), name: f.name || word(r, 2, 2), type: 'asteroid', tempC: -70,
      orbitAU: +(au0 + (au1 - au0) * (0.2 + 0.6 * r())).toFixed(2), radiusKm: f.radiusKm || Math.round(r.range(18, 46)),
      inhabitants: 'Bergleute und Händler', cities: [f.city || 'Bohrstation ' + word(r, 2, 2)], faction,
      specials: ['Bergbau-Aussenposten', kind.label], history: f.history,
    });
    a.orbitDeg = +(r.range(0, 360)).toFixed(1);
    a.ore = kind.ore;
    rocks.push(a);
  }
  return { name, inner: +au0.toFixed(2), outer: +au1.toFixed(2), count: 2600, seed: mixSeed(seed, s.id, 960), rocks };
}

/* Komet: grosser, begehbarer Eisbrocken auf einer langen Ellipse. Umlauf in Spieltagen (gekürzt, damit man ihn
   ziehen sieht), Perihel nahe am Stern, Aphel weit draussen. */
function makeComet(r, seed, s, k, outerAU, faction, fixed = null) {
  const f = fixed || {};
  const c = makePlanet({
    seed: mixSeed(seed, s.id, 950 + k), name: f.name || 'Komet ' + word(r, 2, 2), type: 'komet', tempC: -150,
    orbitAU: 0, radiusKm: f.radiusKm || Math.round(r.range(24, 48)), inhabitants: false, faction,
    history: f.history || 'Ein uralter Brocken aus Eis und Staub. Nahe am Stern beginnt er zu dampfen – dann zieht er zwei Schweife quer über den Himmel.',
  });
  c.comet = {
    peri: f.peri ?? +r.range(0.45, 0.9).toFixed(2), apo: f.apo ?? +(outerAU * r.range(0.8, 1.2)).toFixed(1),
    period: f.period ?? Math.round(r.range(28, 48)), phase: f.phase ?? +r().toFixed(3),
    argDeg: f.argDeg ?? Math.round(r.range(0, 360)), incDeg: f.incDeg ?? +r.range(-18, 18).toFixed(1),
  };
  c.orbitAU = +((c.comet.peri + c.comet.apo) / 2).toFixed(2);
  return c;
}

function addMoons(r, seed, s, i, p, factions) {
  const k = p.type === 'gas' ? r.int(1, 4) : r() < 0.4 ? r.int(1, 2) : 0;
  for (let m = 0; m < k; m++) {
    const mp = makePlanet({
      seed: mixSeed(seed, s.id, i, 40 + m), name: moonName(r, p.name, m), moon: true,
      tempC: p.type === 'gas' ? p.tempC + r.range(-20, 40) : p.tempC - 10,
      faction: s.faction >= 0 ? factions[s.faction].name : null,
    });
    p.moons.push(mp);
  }
}

/* ---------- Heimatsystem: Paralleluniversum zum Sonnensystem ----------
   Bekannte Namen klingen an, aber alles ist ein wenig anders und fantasievoller. */
function homeSystem(seed, s, factions) {
  const F = factions[0].name;
  const P = (i, o) => makePlanet({ seed: mixSeed(seed, 0, i, 31), faction: F, ...o });
  const ignis = P(0, { name: 'Ignis', type: 'vulkan', tempC: 300, orbitAU: 0.4, radiusKm: 1200, dayH: 70, specials: ['Lavaflüsse', 'Glühende Nächte'],
    inhabitants: 'Roboter einer Erzmine', cities: ['Schmelzhof'], history: 'Der heisse Nachbar der Sonne. Seine Erze bauten die ersten Raumschiffe des Erdbunds.' });
  const venyra = P(1, { name: 'Venyra', type: 'giftig', tempC: 110, orbitAU: 0.72, radiusKm: 2300, dayH: 41, specials: ['Gelbe Schwefelwolken', 'Schwebende Felsen'],
    inhabitants: false, history: 'Unter den gelben Wolken stehen schwebende Felsen, auf denen Forscher alte Bauten vermuten.' });
  const erde = P(2, { name: 'Erde', type: 'gemaessigt', tempC: 15, orbitAU: 1, radiusKm: 2600, gravity: 1, dayH: 24, specials: ['Blumenmeere', 'Ruinen alter Türme'],
    inhabitants: 'Menschen des Erdbunds', cities: ['Neu-Avalon', 'Port Siena', 'Kornfeld'], rings: false,
    history: 'Die Wiege des Erdbunds – wie unsere Erde, nur grüner, wilder und voller Ruinen einer Zeit, an die sich niemand erinnert.' });
  erde.moons.push(P(20, { name: 'Luna', type: 'tot', moon: true, tempC: -20, radiusKm: 700, gravity: 0.17, dayH: 655, specials: ['Tiefe Krater', 'Sternenhimmel bei Tag'],
    inhabitants: 'Bewohner von Luna City', cities: ['Luna City'], history: 'Der Mond der Erde. Unter seinen Kuppeln liegt Luna City, die lauteste Stadt des Systems.' }));
  erde.stations = [{ name: 'Station Orbis', kind: 'orbital', altKm: 420, text: 'Handels- und Wartungsstation im Orbit über dem Startgebiet. Landeplatz, Halle mit Aussicht.' }];
  const rubra = P(3, { name: 'Rubra', type: 'wueste', tempC: -5, orbitAU: 1.52, radiusKm: 1500, gravity: 0.38, dayH: 24.6, specials: ['Canyons in Rot und Ocker', 'Riesige Steinbögen'],
    inhabitants: 'Nomaden mit Gleitern', cities: ['Ocker-Furt'], history: 'Die rote Wüstenwelt. Zwischen ihren Steinbögen ziehen Karawanen von Gleitern.' });
  rubra.moons.push(P(30, { name: 'Phobe', type: 'tot', moon: true, tempC: -40, radiusKm: 300, inhabitants: false }));
  const selvara = P(4, { name: 'Selvara', type: 'dschungel', tempC: 30, orbitAU: 2.4, radiusKm: 3100, dayH: 19, specials: ['Baumriesen über 200 m', 'Lianenbrücken'],
    inhabitants: 'die Velari, ein freundliches Echsenvolk', cities: ['Velarheim'], history: 'Warm gehalten von einem dichten Wolkenmantel. In den Baumkronen wohnen die Velari.' });
  const jovaris = P(5, { name: 'Jovaris', type: 'gas', tempC: -140, orbitAU: 5.2, radiusKm: 18000, rings: true, specials: ['Riesensturm', 'Farbige Wolkenbänder'],
    history: 'Ein Riese mit einem gewaltigen Sturmauge. Seine Monde sind eigene Welten.',
    stations: [{ name: 'Wolkenkrone', kind: 'plattform', altKm: 7.5, text: 'Andock-Plattform hoch über den Wolkenbändern. Schwebt auf Hubtriebwerken, hier tanken Frachter Gas.' }] });
  jovaris.moons.push(P(50, { name: 'Vitra', type: 'kristall', moon: true, tempC: -60, radiusKm: 1300, specials: ['Kristallfelder', 'Klingende Kristalltürme'],
    inhabitants: 'Kristallsammler', cities: ['Prisma'], history: 'Ein Mond aus Glas und Licht. Wer leise ist, hört die Türme klingen.' }));
  jovaris.moons.push(P(51, { name: 'Myzel', type: 'pilz', moon: true, tempC: 12, radiusKm: 1600, specials: ['Riesenpilze', 'Leuchtende Nächte'],
    inhabitants: 'ein scheues Pilzvolk', history: 'Wärme aus dem Inneren hält den Mond lebendig. Nachts leuchten die Pilzwälder.' }));
  const glacia = P(6, { name: 'Glacia', type: 'eis', tempC: -190, orbitAU: 9.5, radiusKm: 2200, rings: true, specials: ['Polarlichter', 'Eis-Geysire'],
    inhabitants: 'Forscher in einer kleinen Station', cities: ['Station Nordlicht'], history: 'Eine Eiswelt mit Ringen. Ihre Polarlichter sieht man bis Jovaris.' });
  const thalass = P(7, { name: 'Thalass', type: 'ozean', tempC: 18, orbitAU: 19, radiusKm: 2900, specials: ['Leuchtendes Plankton', 'Inselketten'],
    inhabitants: 'Fischer in Pfahldörfern', cities: ['Perlhafen'], history: 'Weit draussen und doch warm: Ein Ozean aus Licht, beheizt von seinem eigenen Kern.' });
  const nox = P(8, { name: 'Nox', type: 'exotisch', tempC: -30, orbitAU: 32, radiusKm: 1100, specials: ['Umgekehrte Wasserfälle', 'Leuchtende Nächte'],
    inhabitants: false, history: 'Der Rand des Systems. Auf Nox fliesst Wasser nach oben – niemand weiss, warum.' });
  const planets = [ignis, venyra, erde, rubra, selvara, jovaris, glacia, thalass, nox];
  // Bahnen (Prompt 08): feste Startwinkel, Mondabstände so, dass die Monde am Himmel schön gross stehen
  const deg = { Ignis: 40, Venyra: 316, Erde: 0, Rubra: 152, Selvara: 95, Jovaris: 228, Glacia: 300, Thalass: 20, Nox: 170 };
  for (const p of planets) p.orbitDeg = deg[p.name];
  const km = { Luna: 67000, Phobe: 21000, Vitra: 260000, Myzel: 410000 }, md = { Luna: 120, Phobe: 30, Vitra: 200, Myzel: 75 };
  for (const p of planets) for (const m of p.moons) { m.orbitKm = km[m.name]; m.orbitDeg = md[m.name]; m.parentName = p.name; }
  const r8 = rng(mixSeed(seed, 0, 81));
  const belt = makeBelt(r8, seed, s, 2.85, 3.5, F, { name: 'Splittergürtel', rocks: [
    { name: 'Kerbos', radiusKm: 42, kind: 0, city: 'Bohrstation Kerbos', history: 'Der grösste Brocken im Splittergürtel. Seine Eisenadern halten die Werften des Erdbunds am Laufen.' },
    { name: 'Druse', radiusKm: 26, kind: 2, city: 'Goldgrube Druse', history: 'Ein kleiner, taumelnder Brocken voller Goldadern. Glücksritter aus dem ganzen System graben hier.' },
    { name: 'Askara', radiusKm: 34, kind: 3, city: 'Askara-Mine', history: 'Dunkler Titanfels mit tiefen Kratern. Von hier sieht man Jovaris als hellen Stern und den Gürtel als Band.' },
  ] });
  const comets = [makeComet(r8, seed, s, 0, 32, F, { name: 'Komet Kalyx', radiusKm: 38, peri: 0.55, apo: 14, period: 36, phase: 0.06, argDeg: 25, incDeg: 9,
    history: 'Der helle Komet des Sonnensystems. Alle 36 Tage zieht er an der Sonne vorbei und hängt dann mit zwei Schweifen über der Erde.' })];
  return { ...s, starInfo: STAR_TYPES.G, lum: 1, starName: 'Sonne', planets, belt, comets };
}
