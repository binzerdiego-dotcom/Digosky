/* Gelände-Regeln je Planetentyp (Prompt 05c): Aus dem Steckbrief eines Planeten (js/world/planets.js) wird ein
   „Profil“ – lauter einfache Zahlen, damit es auch an die Web Worker der Gelände-Kacheln geht.
   Das Profil sagt:
   - Form: Anteil Meer, Höhe von Land und Gebirgen, Flüsse, Krater, und je Typ eigene Formen
     (Dünenmeere, Canyons, Eisschollen, Vulkane mit Lavaflüssen, Inselketten, Kegelkarst, Kristallgrate,
     Pilzhut-Hügel, Terrassen)
   - Flüssigkeit: Wasser, Lava, Säure oder keine
   - Bodenfarben je Schicht (Bewuchs, Erde, Fels, Sand, Schnee/Eis) als lineare Farben
   - Luft: Farbe des Himmels (Rayleigh), Dunst, Dichte; Wolken-Menge und -Farbe
   - Pflanzen: wie viele Bäume, Gras, Blumen, Farbe des Grases, Moos auf Steinen, schwebende Felsen
   Die „Erde“ des Heimatsystems behält genau ihr bisheriges Aussehen.
   Läuft ohne three.js. */
import { hashSeed } from '../core/rng.js';

/* '#rrggbb' → lineare Farbe [r, g, b] */
export function hexToLinear(hex) {
  const v = parseInt(String(hex || '#808080').slice(1), 16);
  const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return [f((v >> 16) & 255), f((v >> 8) & 255), f(v & 255)];
}
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/* Farbe auf eine Helligkeit (Luminanz) bringen, Farbton bleibt */
function lum(c, L) {
  const l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722 || 1e-4;
  return mul(c, L / l);
}

/* Grundwerte = Erde (Prompt 05b). Jeder Typ überschreibt nur, was bei ihm anders ist. */
const BASE = {
  sea: 0.03,          // Verschiebung des Kontinent-Werts (grösser = mehr Meer)
  landH: 1150,        // Anstieg vom Ufer ins Landesinnere (m)
  deepH: 3800,        // Tiefe der Ozeane (m)
  hills: 1,           // Hügel, Täler und Bergrücken
  chains: 1,          // Gebirgsketten
  plateaus: 1,        // Hochebenen mit Stufen
  step: 140,          // Stufenhöhe der Hochebenen (m)
  rivers: 1,          // Flusstäler
  craters: 1,         // grosse Einschlagkrater
  smallCraters: 0,    // viele kleine Krater (Monde, tote Welten)
  dunes: 0,           // Dünenmeere
  canyons: 0,         // tiefe Canyons mit Stufen
  floes: 0,           // Eisschollen statt offenem Meer
  volcanoes: 0,       // Vulkankegel mit Lava im Krater
  lavaRivers: 0,      // Lavaflüsse
  islands: 0,         // Inselketten im Meer
  karst: 0,           // Kegelkarst (runde, steile Türme)
  spikes: 0,          // scharfe Kristallgrate
  domes: 0,           // runde Pilzhut-Hügel
  terraces: 0,        // Terrassen überall (exotisch)
  lumpy: 0,           // kleine Körper (08): unregelmässige Kartoffel-Form, eigene Krater in passender Grösse
  iceSpots: 0,        // Kometen (08): helle Eisflecken und Eis in Senken auf dunkler Kruste
  noGround: 0,        // Gasriesen (08): kein Gelände, Boden flach auf gasFloor
  gasFloor: 0,
  startLand: [80e3, 400e3],   // Startgebiet sicher Land: bis hier ganz, bis dort auslaufend (m)
  snow: 3300,         // Schneegrenze am Äquator (m); Infinity = nie Schnee
  polarIce: 1,        // Meereis an den Polen
  liquid: 'water',    // water | lava | acid | none
  barren: 0,          // 1 = kein Bewuchs (die Bewuchs-Schicht wird zu nacktem Boden)
  sandBand: 1,        // Breite der Sandstrände (Faktor)
  temp: 0,            // Biome (07a): wärmer (+) oder kälter (-) als die Erde
  moist: 0,           // Biome (07a): feuchter (+) oder trockener (-) als die Erde
};

/* Typ-Regeln: Form, Flüssigkeit, Schnee */
const SHAPES = {
  gemaessigt: {},
  ozean: { moist: 0.08, temp: 0.12, landH: 520, chains: 0.25, plateaus: 0.2, rivers: 0.6, craters: 0, islands: 1, startLand: [6e3, 40e3], snow: 3600, sandBand: 2.2 },
  dschungel: { moist: 0.28, temp: 0.3, landH: 900, chains: 0.7, plateaus: 0.3, rivers: 1.4, craters: 0.3, karst: 1, snow: 4800, polarIce: 0 },
  wueste: { moist: -0.4, temp: 0.3, landH: 900, hills: 0.7, chains: 0.6, plateaus: 1.6, rivers: 0, craters: 0.6, dunes: 1, canyons: 1, snow: 5200, polarIce: 0, barren: 0.85, step: 90 },
  eis: { temp: -0.8, landH: 700, hills: 0.8, chains: 0.9, plateaus: 0.4, rivers: 0, craters: 0.5, floes: 1, snow: -3000, sandBand: 0 },
  vulkan: { sea: -0.33, landH: 900, hills: 0.9, chains: 0.7, plateaus: 0.3, rivers: 0, craters: 0.2, volcanoes: 1, lavaRivers: 1, snow: Infinity, polarIce: 0, liquid: 'lava', barren: 1, sandBand: 0.6 },
  giftig: { moist: 0.12, temp: 0.2, landH: 700, hills: 1.1, chains: 0.5, plateaus: 0.6, rivers: 0.4, craters: 0.4, snow: Infinity, polarIce: 0, liquid: 'acid', sandBand: 1.6 },
  kristall: { moist: -0.15, landH: 800, hills: 0.6, chains: 1.1, plateaus: 0.5, rivers: 0, craters: 0.5, spikes: 1, snow: Infinity, polarIce: 0, barren: 0.7, sandBand: 1.4 },
  pilz: { moist: 0.2, landH: 800, hills: 1.2, chains: 0.4, plateaus: 0.2, rivers: 0.8, craters: 0.2, domes: 1, snow: 4500, polarIce: 0 },
  tot: { sea: -0.15, landH: 500, deepH: 1800, hills: 0.6, chains: 0.4, plateaus: 0.4, rivers: 0, craters: 2.2, smallCraters: 1, canyons: 0.6, snow: Infinity, polarIce: 0, liquid: 'none', barren: 1, sandBand: 0 },
  exotisch: { moist: 0.05, landH: 900, chains: 0.8, plateaus: 0.4, rivers: 0.7, craters: 0.3, terraces: 1, snow: 3800, polarIce: 0 },
  // Kleine Körper (Prompt 08): keine Kontinente, keine Ketten, keine Luft; Form und Krater kommen aus lumpy
  komet: { sea: -0.6, landH: 0, hills: 1.6, chains: 0, plateaus: 0, rivers: 0, craters: 0, lumpy: 1, iceSpots: 1, startLand: [1.5e3, 6e3], snow: Infinity, polarIce: 0, liquid: 'none', barren: 1, sandBand: 0 },
  // Gasriese (Prompt 08): kein Boden zum Betreten; „Boden“ ist die Wolkendecke (Höhe 0), die der Himmel zeichnet; die Plattform schwebt 7,5 km darüber, über der Wolkenschicht
  gas: { noGround: 1, gasFloor: 0, sea: -0.6, landH: 0, hills: 0, chains: 0, plateaus: 0, rivers: 0, craters: 0, snow: Infinity, polarIce: 0, liquid: 'none', barren: 1, sandBand: 0 },
  asteroid: { sea: -0.6, landH: 0, hills: 1.3, chains: 0, plateaus: 0, rivers: 0, craters: 0, lumpy: 1, startLand: [1.5e3, 6e3], snow: Infinity, polarIce: 0, liquid: 'none', barren: 1, sandBand: 0 },
};

/* Bodenfarben je Typ: Bewuchs (Gras-Schicht), Erde, Fels, Sand, Schnee/Eis – lineare Albedo-Werte.
   pal: Palette aus dem Steckbrief (harmonisch, Farbton passt zum Typ). Rückgabe null = Textur-Farben (Erde). */
function groundColors(type, pal, earth) {
  const g = pal.ground.map(hexToLinear), r = pal.rock.map(hexToLinear), f = pal.flora.map(hexToLinear), a = hexToLinear(pal.accent);
  const snow = [0.84, 0.87, 0.92];
  switch (type) {
    case 'gemaessigt':
      return earth ? null : { cover: lum(lerp3([0.062, 0.1, 0.022], f[0], 0.3), 0.088), dirt: [0.11, 0.075, 0.045], rock: [0.17, 0.16, 0.14], sand: [0.2, 0.13, 0.055], snow };
    case 'ozean':
      return { cover: lum(lerp3([0.06, 0.12, 0.02], f[0], 0.35), 0.1), dirt: [0.12, 0.08, 0.045], rock: [0.08, 0.075, 0.07], sand: [0.42, 0.36, 0.24], snow };
    case 'dschungel':
      return { cover: lum(lerp3([0.03, 0.1, 0.02], f[0], 0.3), 0.075), dirt: [0.2, 0.075, 0.03], rock: [0.1, 0.105, 0.085], sand: [0.22, 0.15, 0.08], snow };
    case 'wueste':
      return { cover: lum(lerp3([0.3, 0.2, 0.08], g[0], 0.4), 0.2), dirt: lum(lerp3([0.42, 0.16, 0.05], g[1], 0.35), 0.16), rock: lum(lerp3([0.38, 0.15, 0.06], r[1], 0.3), 0.15), sand: lum(lerp3([0.55, 0.32, 0.13], g[0], 0.3), 0.35), snow };
    case 'eis':
      return { cover: [0.5, 0.58, 0.68], dirt: [0.2, 0.22, 0.25], rock: lum(lerp3([0.11, 0.13, 0.17], r[1], 0.3), 0.12), sand: [0.32, 0.34, 0.37], snow: [0.62, 0.7, 0.82] };
    case 'vulkan':
      return { cover: [0.075, 0.068, 0.062], dirt: [0.085, 0.05, 0.035], rock: [0.038, 0.035, 0.037], sand: [0.035, 0.032, 0.032], snow };
    case 'giftig':
      return { cover: lum(lerp3([0.2, 0.2, 0.02], f[0], 0.4), 0.17), dirt: lum(lerp3([0.3, 0.22, 0.05], g[1], 0.3), 0.18), rock: lum(lerp3([0.25, 0.24, 0.17], r[1], 0.3), 0.2), sand: [0.6, 0.5, 0.06], snow };
    case 'kristall':
      return { cover: lum(lerp3([0.45, 0.42, 0.6], f[0], 0.35), 0.4), dirt: lum(lerp3([0.3, 0.26, 0.38], g[1], 0.35), 0.24), rock: lum(lerp3([0.32, 0.36, 0.62], a, 0.4), 0.3), sand: [0.62, 0.56, 0.68], snow };
    case 'pilz':
      return { cover: lum(lerp3([0.22, 0.07, 0.24], f[0], 0.4), 0.09), dirt: lum(lerp3([0.12, 0.06, 0.08], g[2], 0.3), 0.065), rock: lum(lerp3([0.16, 0.14, 0.18], r[1], 0.3), 0.15), sand: [0.32, 0.25, 0.3], snow };
    case 'tot': {
      // Helligkeit und Farbton aus der Palette: jede tote Welt ein eigenes Grau (dunkler Basalt, heller Staub, rötlich …)
      const L = 0.1 + 0.55 * (g[1][0] * 0.2126 + g[1][1] * 0.7152 + g[1][2] * 0.0722);
      const grey = lum(lerp3([0.2, 0.19, 0.18], g[1], 0.6), L);
      return { cover: grey, dirt: lum(lerp3(grey, g[2], 0.4), L * 0.9), rock: lum(lerp3([0.12, 0.115, 0.11], r[1], 0.4), L * 0.62), sand: lum(grey, L * 1.4), snow };
    }
    case 'komet':
      // dunkle, kohlige Kruste (Albedo um 0,05), darunter frisches Eis in Spalten und Senken
      return { cover: [0.05, 0.046, 0.044], dirt: [0.038, 0.034, 0.032], rock: [0.03, 0.029, 0.03], sand: [0.07, 0.066, 0.064], snow: [0.4, 0.44, 0.5] };
    case 'asteroid': {
      const L = 0.09 + 0.12 * (g[1][0] * 0.2126 + g[1][1] * 0.7152 + g[1][2] * 0.0722);
      const grey = lum(lerp3([0.2, 0.18, 0.16], g[1], 0.45), L);
      return { cover: grey, dirt: lum(lerp3(grey, g[2], 0.4), L * 0.8), rock: lum(lerp3([0.13, 0.12, 0.11], r[1], 0.4), L * 0.65), sand: lum(grey, L * 1.35), snow };
    }
    case 'exotisch':
      return { cover: lum(f[0], 0.12), dirt: lum(g[1], 0.12), rock: lum(r[1], 0.14), sand: lum(lerp3(a, [1, 1, 1], 0.4), 0.38), snow };
  }
  return null;
}

/* Grasfarbe (Faktor auf das bisherige Grün) und Pflanzen-Menge je Typ; exo = Menge der exotischen Pflanzen (07b) */
const FLORA = {
  gemaessigt: { trees: 1, grass: 1, flowers: 1, moss: 1 },
  ozean: { trees: 0.8, grass: 1, flowers: 1, moss: 1, exo: 1 },
  dschungel: { trees: 1.8, grass: 1, flowers: 0.6, moss: 1.3, exo: 1 },
  wueste: { trees: 0, grass: 0.35, flowers: 0, moss: 0, exo: 0.8 },
  eis: { trees: 0, grass: 0, flowers: 0, moss: 0, exo: 0.5 },
  vulkan: { trees: 0, grass: 0, flowers: 0, moss: 0, exo: 0.5 },
  giftig: { trees: 0, grass: 0.8, flowers: 0, moss: 0.5, exo: 1 },
  kristall: { trees: 0, grass: 0.5, flowers: 0, moss: 0, exo: 1 },
  pilz: { trees: 0, grass: 1, flowers: 0.35, moss: 1.2, exo: 1.2 },
  tot: { trees: 0, grass: 0, flowers: 0, moss: 0 },
  exotisch: { trees: 0, grass: 0.9, flowers: 0.5, moss: 0.6, floaters: 1, exo: 1 },
  komet: { trees: 0, grass: 0, flowers: 0, moss: 0 },
  asteroid: { trees: 0, grass: 0, flowers: 0, moss: 0 },
  gas: { trees: 0, grass: 0, flowers: 0, moss: 0 },
};

/* Blütenfarben (07a): Erde mit eigenen Wiesenblumen (null), sonst aus der Akzentfarbe des Steckbriefs –
   die Akzentfarbe selbst, heller, zur Pflanzenfarbe hin und um gut ein Drittel im Farbkreis gedreht */
function bloomColors(pal, earth) {
  if (earth || !pal) return null;
  const a = hexToLinear(pal.accent), f = hexToLinear(pal.flora[1] || pal.accent);
  const turn = [a[1] * 0.6 + a[0] * 0.4, a[2] * 0.6 + a[1] * 0.4, a[0] * 0.6 + a[2] * 0.4];
  const norm = (c) => { const m = Math.max(c[0], c[1], c[2]) || 1; return mul(c, 0.92 / m); };
  return [norm(a), norm(lerp3(a, [1, 1, 1], 0.55)), norm(lerp3(a, f, 0.45)), norm(turn), [0.9, 0.88, 0.84]];
}

/* Himmel: Rayleigh-Streuung so, dass der Himmel die Farbe des Steckbriefs bekommt (Erde bleibt blau) */
const EARTH_BETA = [5.8e-6, 13.6e-6, 33.1e-6];
const EARTH_SKY = hexToLinear('#3d8fd1');
function airFor(type, p, earth) {
  if (type === 'tot' || type === 'komet' || type === 'asteroid' || p.atmosphere === 'keine') return { betaR: [0, 0, 0], betaM: 0, density: 0 };
  if (earth) return { betaR: EARTH_BETA, betaM: 2.1e-5, density: 1 };
  const sky = hexToLinear(p.colors.sky[0]);
  // Verhältnis zur Erd-Himmelsfarbe. Die stärkste Farbe streut höchstens etwa 2/3 so stark wie Blau auf der Erde:
  // Rote oder gelbe Luft wirkt sonst wie dichter Nebel über dem Boden (bei Blau sieht das Auge darüber hinweg).
  let b = EARTH_BETA.map((e, i) => e * Math.pow(Math.max(0.02, sky[i]) / EARTH_SKY[i], 0.8));
  const blue = sky[2] >= Math.max(sky[0], sky[1]);
  const k = (blue ? EARTH_BETA[2] : EARTH_BETA[2] * 0.62) / Math.max(b[0], b[1], b[2]);
  const thin = /dünn/.test(p.atmosphere) ? 0.55 : 1;
  b = b.map((v) => v * k * thin);
  const dust = { wueste: 1.6, vulkan: 1.8, giftig: 1.8, kristall: 1.1, pilz: 1.4, dschungel: 1.3 }[type] || 1;
  return { betaR: b, betaM: 2.1e-5 * dust * thin, density: thin };
}

/* Profil aus dem Steckbrief. planet = null → Erde wie bisher (Hauptmenü, alte Spielstände). */
export function terrainProfile(planet, { home = false } = {}) {
  const type = planet?.type || 'gemaessigt';
  const earth = !planet || (home && planet.name === 'Erde');
  const S = { ...BASE, ...(SHAPES[type] || {}) };
  // Meer-Anteil aus dem Steckbrief (nicht bei der Erde: die bleibt wie in 05b)
  if (planet && !earth && S.liquid !== 'none' && S.liquid !== 'lava') S.sea = seaFor(planet.waterCover);
  if (S.liquid === 'water' && planet && !planet.colors.water) S.liquid = 'none';
  const colors = planet ? groundColors(type, planet.colors, earth) : null;
  const fl = { trees: 0, grass: 0, flowers: 0, moss: 0, floaters: 0, exo: 0, ...(FLORA[type] || FLORA.gemaessigt) };
  if (planet?.specials?.includes('Schwebende Felsen')) fl.floaters = 1;
  // Grasfarbe: Verhältnis Bewuchs-Farbe zu Erd-Grün (das Gras wird genauso umgefärbt wie der Boden)
  const grassTint = colors ? colors.cover.map((c, i) => c / [0.062, 0.1, 0.022][i]) : [1, 1, 1];
  const air = airFor(type, planet || { atmosphere: 'atembar' }, earth);
  const clouds = !planet || earth ? 1 : S.lumpy ? 0 : Math.min(1.5, (planet.clouds || 0) / 0.45);
  let cloudCol = [1, 1, 1];
  if (planet && !earth) {
    const c = hexToLinear(planet.colors.cloud), m = Math.max(c[0], c[1], c[2]) || 1;
    cloudCol = mul(c, 1 / m);
    if (type === 'vulkan') cloudCol = [0.42, 0.38, 0.36];
    if (type === 'giftig') cloudCol = [1, 0.92, 0.55];
  }
  const liquidCol = planet?.colors?.water || (type === 'vulkan' ? '#ff5a10' : '#2f86a8');
  return {
    key: type + ':' + (planet?.name || 'Erde') + ':' + (planet ? hashSeed(planet.name + planet.radiusKm) : 0),
    type, earth, ...S, ore: planet?.ore || null,
    maria: type === 'tot' && (planet?.radiusKm ?? 0) >= 500 ? 1 : 0,     // grosse Monde: dunkle Basalt-Ebenen
    colors, grassTint, flora: fl, plants: plantsFor(planet, earth), bloom: bloomColors(planet?.colors, earth), air, clouds, cloudCol, liquidCol,
    roughRock: type === 'kristall' ? 0.42 : type === 'vulkan' ? 0.6 : type === 'eis' ? 0.75 : 1,
  };
}

/* Exotische Pflanzen (07b): Familien und Farben aus dem Steckbrief, nur für Planeten ausser der Erde.
   giants: Besonderheit „Baumriesen“ (Riesen werden noch grösser), glowy: leuchtende Nächte (Pflanzen leuchten stärker) */
function plantsFor(planet, earth) {
  if (!planet || earth) return null;
  const sp = planet.specials || [];
  return {
    families: [...(planet.flora || [])], colors: planet.colors,
    giants: sp.some((s) => /Baumriesen|Riesenbäume|Riesenpilze/.test(s)) ? 1 : 0,
    glowy: sp.some((s) => /Leuchtend|Glühwürmchen|Glühende/.test(s)) ? 1 : 0,
  };
}

/* Meer-Anteil → Verschiebung des Kontinent-Werts. Gemessen an der Verteilung des Kontinent-Rauschens
   (Tabelle: Anteil unter Wasser bei Verschiebung s). */
const SEA_TABLE = [[-0.6, 0], [-0.52, 0.02], [-0.445, 0.05], [-0.366, 0.1], [-0.268, 0.2], [-0.11, 0.4], [-0.036, 0.5], [0.037, 0.6],
  [0.155, 0.75], [0.25, 0.85], [0.342, 0.92], [0.442, 0.97], [0.6, 1]];
export function seaFor(cover) {
  const T = SEA_TABLE;
  if (cover <= T[0][1]) return T[0][0];
  for (let i = 1; i < T.length; i++) if (cover <= T[i][1]) {
    const t = (cover - T[i - 1][1]) / (T[i][1] - T[i - 1][1]);
    return T[i - 1][0] + (T[i][0] - T[i - 1][0]) * t;
  }
  return T[T.length - 1][0];
}
