/* Planeten-Steckbriefe: Typ, Grösse, Schwerkraft, Tag-Länge, Himmel, Wolken, Wasser, Gesteins- und
   Pflanzenfarben, Pflanzen-Familien, Wetter, Bewohner, Fraktion, Geschichte und Besonderheiten.
   Alles aus einem Zufallsgenerator mit Seed. Farbpaletten sind immer harmonisch: Sie werden im HSL-Farbkreis
   nach einem Schema (benachbart, Gegenfarbe, Dreiklang) aus der Grundfarbe des Typs abgeleitet.
   Läuft ohne three.js (später auch im Web Worker). */
import { rng } from '../core/rng.js';
import { word, cityName, placeName } from './names.js';

/* ---------- Planetentypen ----------
   hue: Grundton des Bodens · sky: Himmelston · water: Wasserton (null = kein offenes Wasser)
   temp: passende Temperatur in °C · flora: Pflanzen-Familien · weather · special: mögliche Besonderheiten */
export const TYPES = {
  gemaessigt: { label: 'Gemässigt', hue: [85, 125], sat: [0.45, 0.65], sky: [198, 215], water: [195, 215], clouds: [0.3, 0.65], temp: [-5, 30],
    flora: ['Laubbäume', 'Nadelbäume', 'Wiesenblumen', 'Farne', 'Moose', 'Beerensträucher', 'Schilf'],
    weather: ['Sonnig', 'Leichter Regen', 'Gewitter', 'Morgennebel', 'Wind'],
    special: ['Schwebende Felsen', 'Riesige Steinbögen', 'Uralte Riesenbäume', 'Blumenmeere', 'Wasserfälle von Hochebenen', 'Glühwürmchen-Nächte'] },
  wueste: { label: 'Wüste', hue: [18, 42], sat: [0.45, 0.7], sky: [195, 215], skySat: 0.4, water: [180, 200], waterRare: true, clouds: [0, 0.2], temp: [15, 75],
    flora: ['Säulenkakteen', 'Dornbüsche', 'Wüstenblumen', 'Trockengras', 'Flaschenbäume'],
    weather: ['Gleissende Sonne', 'Sandsturm', 'Hitzeflimmern', 'Kalte Nächte'],
    special: ['Singende Dünen', 'Glasfelder aus Blitzeinschlägen', 'Canyons in Rot und Ocker', 'Versteinerte Wälder', 'Salzseen', 'Riesige Steinbögen'] },
  eis: { label: 'Eis', hue: [195, 220], sat: [0.15, 0.35], sky: [200, 225], water: [190, 210], clouds: [0.3, 0.7], temp: [-90, -8],
    flora: ['Frostmoose', 'Eisflechten', 'Schneeglocken-Sträucher', 'Kristallgras'],
    weather: ['Schneefall', 'Blizzard', 'Klirrende Kälte', 'Eisnebel'],
    special: ['Eisschollen-Meer', 'Polarlichter', 'Gefrorene Wasserfälle', 'Eis-Geysire', 'Blau leuchtende Gletscherhöhlen'] },
  vulkan: { label: 'Vulkan', hue: [5, 25], sat: [0.25, 0.45], light: [0.14, 0.24], sky: [10, 30], skySat: 0.45, water: null, clouds: [0.4, 0.8], temp: [60, 420],
    flora: ['Glutflechten', 'Aschegras', 'Schwarze Dornbäume'],
    weather: ['Ascheregen', 'Glutstürme', 'Rauchschwaden', 'Erdbeben'],
    special: ['Lavaflüsse', 'Obsidian-Ebenen', 'Glühende Nächte', 'Schwefelquellen', 'Feuerfontänen'] },
  ozean: { label: 'Ozean', hue: [40, 110], sat: [0.35, 0.6], sky: [190, 210], water: [175, 205], waterHigh: true, clouds: [0.35, 0.75], temp: [5, 35],
    flora: ['Palmen', 'Seetang-Wälder', 'Korallen', 'Mangroven', 'Seegras'],
    weather: ['Meeresbrise', 'Sturm', 'Tropenregen', 'Nebelbänke'],
    special: ['Inselketten', 'Riesenwellen', 'Leuchtendes Plankton', 'Schwimmende Inseln', 'Korallentürme'] },
  dschungel: { label: 'Dschungel', hue: [95, 150], sat: [0.5, 0.75], sky: [175, 200], water: [150, 185], clouds: [0.5, 0.85], temp: [22, 45],
    flora: ['Baumriesen', 'Lianen', 'Riesenfarne', 'Orchideen', 'Würgefeigen', 'Bambus'],
    weather: ['Schwüle Hitze', 'Monsunregen', 'Dampfnebel', 'Gewitter'],
    special: ['Baumriesen über 200 m', 'Lianenbrücken', 'Nebelwälder', 'Leuchtende Pilze am Boden', 'Versteckte Wasserfälle'] },
  giftig: { label: 'Giftig', hue: [55, 80], sat: [0.45, 0.7], sky: [50, 75], skySat: 0.5, water: [70, 95], clouds: [0.55, 0.95], temp: [20, 140],
    flora: ['Giftblüher', 'Säurepilze', 'Stachelranken', 'Blasenkraut'],
    weather: ['Säureregen', 'Giftnebel', 'Schwefelwind'],
    special: ['Säureseen', 'Gelbe Schwefelwolken', 'Giftige Blütenfelder', 'Schwefel-Geysire', 'Ätzende Nebelmeere'] },
  kristall: { label: 'Kristall', hue: [250, 330], sat: [0.35, 0.65], sky: [230, 280], skySat: 0.45, water: [260, 300], waterRare: true, clouds: [0.1, 0.4], temp: [-40, 40],
    flora: ['Kristallgras', 'Glasbäume', 'Prismenblumen', 'Schimmerflechten'],
    weather: ['Klarer Himmel', 'Kristallstaub', 'Klingender Wind'],
    special: ['Kristallfelder', 'Klingende Kristalltürme', 'Regenbogen-Licht', 'Leuchtende Nächte', 'Spiegelnde Ebenen'] },
  pilz: { label: 'Pilzwelt', hue: [280, 340], sat: [0.3, 0.55], sky: [300, 340], skySat: 0.3, water: [200, 240], clouds: [0.4, 0.8], temp: [5, 32],
    flora: ['Riesenpilze', 'Schirmlinge', 'Sporenbäume', 'Leuchtmoos', 'Myzelteppiche'],
    weather: ['Sporenregen', 'Warmer Dunst', 'Leuchtnebel'],
    special: ['Riesenpilze', 'Sporenwolken', 'Leuchtende Nächte', 'Myzel-Netze', 'Pilzhöhlen'] },
  tot: { label: 'Tot', hue: [20, 45], sat: [0.03, 0.12], light: [0.35, 0.55], sky: [215, 235], skySat: 0.15, skyDark: true, water: null, clouds: [0, 0.05], temp: [-170, 120],
    flora: [],
    weather: ['Kein Wetter', 'Staubstürme', 'Meteoritenschauer'],
    special: ['Tiefe Krater', 'Ruinen einer alten Zivilisation', 'Sternenhimmel bei Tag', 'Staubstürme', 'Riesige Canyons'] },
  exotisch: { label: 'Exotisch', hue: [0, 360], sat: [0.45, 0.75], sky: [0, 360], skySat: 0.45, water: [0, 360], clouds: [0.2, 0.7], temp: [-30, 60],
    flora: ['Schwebeblüher', 'Glasranken', 'Lichtpflanzen', 'Spiralbäume', 'Wandelnde Sträucher'],
    weather: ['Farbige Regen', 'Schwebende Nebel', 'Lichtgewitter'],
    special: ['Schwebende Felsen', 'Umgekehrte Wasserfälle', 'Zweifarbiger Himmel', 'Leuchtende Nächte', 'Riesige Ringe am Himmel'] },
  gas: { label: 'Gasriese', hue: [20, 60], sat: [0.35, 0.6], sky: [30, 60], water: null, clouds: [1, 1], temp: [-180, -60], landable: false,
    flora: [],
    weather: ['Orkane', 'Ewige Stürme'],
    special: ['Riesensturm', 'Farbige Wolkenbänder', 'Helle Ringe'] },
  /* Kleine Körper (Prompt 08): nur ausdrücklich erzeugt (Kometen und Gürtel), nie über die Temperatur */
  komet: { label: 'Komet', hue: [195, 225], sat: [0.06, 0.16], light: [0.16, 0.24], sky: [200, 225], skySat: 0.2, skyDark: true, water: null, clouds: [0, 0], temp: [-200, -60],
    flora: [],
    weather: ['Gasfontänen', 'Staubschauer'],
    special: ['Eisfontänen', 'Gas- und Staubschweif', 'Sublimationsgruben', 'Uralte Eiskruste', 'Glitzernder Reif'] },
  asteroid: { label: 'Asteroid', hue: [18, 45], sat: [0.05, 0.2], light: [0.3, 0.42], sky: [210, 230], skySat: 0.15, skyDark: true, water: null, clouds: [0, 0], temp: [-120, -30],
    flora: [],
    weather: ['Kein Wetter', 'Meteoritenschauer'],
    special: ['Erzadern', 'Tiefe Krater', 'Taumelnde Drehung', 'Nachbarn am Himmel', 'Bergbau-Aussenposten'] },
};
export const SMALL_TYPES = ['komet', 'asteroid'];
export const LANDABLE_TYPES = Object.keys(TYPES).filter((k) => TYPES[k].landable !== false && !SMALL_TYPES.includes(k));

/* Welche Typen passen zu welcher Temperatur (°C)? Mit Gewichten, damit es Abwechslung gibt. */
export function typesForTemp(t, big) {
  if (big) return [['gas', 1]];
  if (t > 160) return [['vulkan', 4], ['tot', 3], ['kristall', 1]];
  if (t > 60) return [['wueste', 4], ['vulkan', 2], ['giftig', 3], ['tot', 1], ['kristall', 1]];
  if (t > 25) return [['wueste', 3], ['dschungel', 3], ['ozean', 2], ['giftig', 2], ['pilz', 1], ['exotisch', 1]];
  if (t > -10) return [['gemaessigt', 4], ['ozean', 3], ['dschungel', 2], ['pilz', 2], ['kristall', 1], ['exotisch', 2]];
  if (t > -80) return [['eis', 5], ['kristall', 2], ['tot', 2], ['exotisch', 1]];
  return [['eis', 3], ['tot', 4]];
}

/* ---------- Farben ---------- */
const wrap = (h) => ((h % 360) + 360) % 360;
export function hsl(h, s, l) {
  h = wrap(h) / 360;
  const f = (n) => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  const to = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0');
  return '#' + to(f(0)) + to(f(8)) + to(f(4));
}
const SCHEMES = [
  { name: 'benachbart', accent: 35 },
  { name: 'Gegenfarbe', accent: 180 },
  { name: 'Dreiklang', accent: 120 },
  { name: 'geteilte Gegenfarbe', accent: 150 },
];

/* Harmonische Palette aus dem Grundton des Typs */
function palette(r, T) {
  const base = r.range(T.hue[0], T.hue[1]);
  const scheme = r.pick(SCHEMES);
  const sat = r.range(T.sat[0], T.sat[1]);
  const L = T.light || [0.3, 0.45];
  const lum = r.range(L[0], L[1]);
  const accentHue = base + scheme.accent * (r() < 0.5 ? 1 : -1);
  // Boden: drei Töne nahe am Grundton (hell/mittel/dunkel)
  const ground = [hsl(base - 6, sat, lum + 0.1), hsl(base, sat, lum), hsl(base + 8, sat * 0.9, lum - 0.09)];
  // Gestein: gedämpft, leicht Richtung Gegenfarbe gezogen (wirkt lebendiger als reines Grau)
  const rockHue = base + (accentHue - base) * 0.15 + 15;
  const rock = [hsl(rockHue, sat * 0.25, lum + 0.18), hsl(rockHue + 5, sat * 0.22, lum + 0.05), hsl(rockHue - 8, sat * 0.3, lum - 0.06)];
  // Pflanzen: im Grundton, bei exotischen Welten auch in der Akzentfarbe
  const floraHue = T === TYPES.exotisch || T === TYPES.kristall || T === TYPES.pilz ? accentHue : base + r.range(-12, 12);
  const flora = [hsl(floraHue, Math.min(0.85, sat + 0.15), lum + 0.04), hsl(floraHue + 18, Math.min(0.85, sat + 0.1), lum + 0.12)];
  const accent = hsl(accentHue, 0.75, 0.6);    // Blüten, Kristalle, Lichter
  // Himmel: Ton des Typs, zur Akzentfarbe hin abgestimmt; zum Horizont heller
  const skyHue = T.sky[0] === 0 && T.sky[1] === 360 ? accentHue + 180 : r.range(T.sky[0], T.sky[1]);
  const skyS = T.skySat ?? r.range(0.5, 0.7);
  const sky = T.skyDark ? [hsl(skyHue, skyS, 0.08), hsl(skyHue, skyS, 0.22)] : [hsl(skyHue, skyS, 0.52), hsl(skyHue + 6, skyS * 0.6, 0.8)];
  let water = null;
  if (T.water) {
    const wh = T.water[0] === 0 && T.water[1] === 360 ? accentHue + r.range(-20, 20) : r.range(T.water[0], T.water[1]);
    water = hsl(wh, r.range(0.45, 0.7), r.range(0.3, 0.42));
  }
  return { scheme: scheme.name, ground, rock, flora, accent, sky, water, cloud: hsl(skyHue, 0.15, T.skyDark ? 0.5 : 0.94) };
}

/* ---------- Bewohner, Geschichte ---------- */
const PEOPLES = ['Siedler aus dem Erdbund', 'Bergleute und Händler', 'Forscher in einer kleinen Station', 'Nomaden mit Gleitern',
  'ein scheues Pilzvolk', 'Roboter einer verlassenen Mine', 'Fischer in Pfahldörfern', 'Mönche eines Sternordens', 'Schmuggler',
  'die Velari, ein freundliches Echsenvolk', 'die Ondu, grosse sanfte Pflanzenfresser-Wesen', 'Kristallsammler', 'Bauern auf Terrassenfeldern'];
const PAST = ['Einst war hier', 'Vor langer Zeit lag hier', 'Alten Karten zufolge war hier', 'Lange bevor jemand kam, war hier'];
const WHAT = ['eine blühende Handelswelt', 'ein Bergbau-Aussenposten', 'ein Schauplatz eines vergessenen Krieges', 'ein Garten einer alten Kultur',
  'ein Gefängnis für Piraten', 'die Sommerresidenz eines Sternenkönigs', 'ein Forschungslabor, das plötzlich verlassen wurde', 'ein Raumhafen für Pilger'];
const NOW = ['Heute ist es ruhig, nur Ruinen erzählen davon.', 'Heute leben hier wieder Menschen.', 'Heute kommen nur noch Abenteurer vorbei.',
  'Heute streiten sich zwei Fraktionen um den Planeten.', 'Heute weiss kaum noch jemand davon.', 'Heute steht dort eine kleine Stadt auf den alten Mauern.'];

/* ---------- Steckbrief ----------
   opts: { seed, name, type?, tempC, orbitAU, moon?, faction, special? } */
export function makePlanet(opts) {
  const r = rng(opts.seed);
  let typeKey = opts.type;
  if (!typeKey) {
    const list = typesForTemp(opts.tempC, opts.big).filter(([k]) => !opts.avoid?.includes(k));
    const pool = list.length ? list : typesForTemp(opts.tempC, opts.big);
    let sum = pool.reduce((a, [, w]) => a + w, 0), x = r() * sum;
    typeKey = pool.find(([, w]) => (x -= w) < 0)?.[0] || pool[0][0];
  }
  const T = TYPES[typeKey];
  const gas = typeKey === 'gas';
  const small = SMALL_TYPES.includes(typeKey);
  const radiusKm = opts.radiusKm ?? Math.round(gas ? r.range(9000, 22000) : opts.moon ? r.range(300, 1400) : r.range(700, 4200));
  // Schwerkraft: wächst mit der Grösse, dazu eine Dichte (Spiel-Massstab, angenehm spielbar)
  const gravity = opts.gravity ?? +(gas ? r.range(1.4, 2.6) : Math.min(1.8, Math.max(small ? 0.01 : 0.12, Math.pow(radiusKm / 2600, 0.8) * r.range(0.8, 1.2)))).toFixed(small ? 3 : 2);
  const dayH = opts.dayH ?? +(gas ? r.range(8, 16) : r.range(9, 52)).toFixed(1);
  const pal = palette(r, T);
  const clouds = +r.range(T.clouds[0], T.clouds[1]).toFixed(2);
  const waterCover = !pal.water ? 0 : T.waterHigh ? r.range(0.75, 0.95) : T.waterRare ? r.range(0.02, 0.12) : r.range(0.2, 0.6);
  const tC = Math.round(opts.tempC + r.range(-6, 6));
  const atm = gas ? 'Wasserstoff und Helium' : typeKey === 'tot' || small ? 'keine' : typeKey === 'giftig' ? 'giftig, Atemmaske nötig'
    : typeKey === 'vulkan' ? 'heiss und schwefelig' : r() < 0.75 ? 'atembar' : 'dünn, Atemgerät empfohlen';
  // Besonderheiten: 1–2 aus der Liste des Typs (fest vorgegeben möglich)
  const specials = opts.specials ? [...opts.specials] : [];
  const sp = [...T.special];
  while (specials.length < (r() < 0.45 ? 2 : 1) && sp.length) specials.push(sp.splice(Math.floor(r() * sp.length), 1)[0]);
  const flora = [];
  const fl = [...T.flora];
  const nFlora = Math.min(fl.length, r.int(2, 4));
  while (flora.length < nFlora) flora.push(fl.splice(Math.floor(r() * fl.length), 1)[0]);
  const weather = [];
  const we = [...T.weather];
  while (weather.length < Math.min(we.length, 2)) weather.push(we.splice(Math.floor(r() * we.length), 1)[0]);
  // Bewohner: lebensfreundliche Welten öfter bewohnt
  const friendly = ['gemaessigt', 'ozean', 'dschungel', 'wueste', 'pilz'].includes(typeKey);
  const inhabited = !gas && (opts.inhabitants !== undefined ? !!opts.inhabitants : r() < (friendly ? 0.6 : 0.2));
  const picked = r.pick(PEOPLES);
  const inhabitants = typeof opts.inhabitants === 'string' ? opts.inhabitants : inhabited ? picked : 'unbewohnt';
  const cities = opts.cities ?? (inhabited ? Array.from({ length: r.int(1, 3) }, () => cityName(r)) : []);
  const places = Array.from({ length: 2 }, () => placeName(r));
  const history = opts.history ?? `${r.pick(PAST)} ${r.pick(WHAT)}. ${r.pick(NOW)}`;
  const rings = opts.rings ?? (gas ? r() < 0.6 : !small && r() < 0.08);
  return {
    name: opts.name || word(r),
    type: typeKey, typeLabel: T.label, landable: T.landable !== false,
    radiusKm, gravity, dayH, tempC: tC, atmosphere: atm,
    orbitAU: opts.orbitAU, moon: !!opts.moon,
    colors: pal, clouds, waterCover: +waterCover.toFixed(2),
    flora, weather, specials, inhabitants, cities, places, faction: inhabited ? opts.faction : null,
    history, rings, moons: [],
    stations: opts.stations || [],      // Raumstationen und Andock-Plattformen (Prompt 08)
  };
}

/* Kurze Unterschrift zum Vergleichen (Test: 20 Steckbriefe müssen sich klar unterscheiden) */
export function signature(p) {
  return [p.type, p.colors.sky[0], p.colors.ground[1], p.specials.join('+')].join('|');
}
