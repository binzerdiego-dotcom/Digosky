/* Rohstoffe (Prompt 07c): Liste aller Rohstoffe mit Name, Gruppe, Farbe und Symbol, dazu was Gestein und
   Pflanzen beim Abbauen geben. Gezeichnet werden die Symbole in js/ui/inventory.js, abgebaut wird in
   js/player/mining.js. Die Ausbeute kommt aus dem Seed der Welt (Zufall je Fels oder Pflanze), nie aus Math.random.
   Abbau (17a) und Fabriken (17b, js/player/recipes.js) bauen auf diesen Namen auf. */

/* Gruppen in der Reihenfolge, in der das Inventar sie zeigt */
export const GROUPS = ['Bauteile und Waren', 'Barren und Stoffe', 'Erze und Metalle', 'Kristalle', 'Gestein', 'Gase und Flüssigkeiten', 'Früchte und Ernte', 'Pflanzen'];

/* icon: rock | ore | crystal | gem | grains | shard | log | drop | leaf | berry | spore | ice | gas, für Waren aus den
   Fabriken bar | pane | can | gear | chip | box | jewel | hull | lens | cell | jar | tin, vom Feld ear | melon | bloom
   color: Grundfarbe, hi: Glanzlicht (für die Symbole) */
export const RESOURCES = {
  eisen: { name: 'Eisenerz', group: 'Erze und Metalle', icon: 'ore', color: '#8c4a32', hi: '#c9cdd2' },
  kupfer: { name: 'Kupfererz', group: 'Erze und Metalle', icon: 'ore', color: '#3f8f80', hi: '#f0a070' },
  gold: { name: 'Golderz', group: 'Erze und Metalle', icon: 'ore', color: '#7a6a52', hi: '#ffd45a' },
  titan: { name: 'Titanerz', group: 'Erze und Metalle', icon: 'ore', color: '#4a5462', hi: '#d8e6f4' },
  schwefel: { name: 'Schwefel', group: 'Erze und Metalle', icon: 'grains', color: '#e2c626', hi: '#fff3a0' },
  quarz: { name: 'Quarz', group: 'Kristalle', icon: 'crystal', color: '#cfd9e6', hi: '#ffffff' },
  edelstein: { name: 'Edelstein', group: 'Kristalle', icon: 'gem', color: '#d23f78', hi: '#ffc2dc' },
  kristall: { name: 'Energiekristall', group: 'Kristalle', icon: 'crystal', color: '#5b8cff', hi: '#d6e4ff' },
  cyber: { name: 'Cyberkristall', group: 'Kristalle', icon: 'crystal', color: '#0fa8a0', hi: '#c8fff8' },      // nur an der Absturzstelle (Prompt 18)
  lumen: { name: 'Lumenit', group: 'Kristalle', icon: 'gem', color: '#2fd8c8', hi: '#c8fff6' },
  obsidian: { name: 'Obsidian', group: 'Kristalle', icon: 'shard', color: '#2a2433', hi: '#9a8cc0' },
  stein: { name: 'Stein', group: 'Gestein', icon: 'rock', color: '#8d8880', hi: '#c9c4ba' },
  sand: { name: 'Sand', group: 'Gestein', icon: 'grains', color: '#d2a76a', hi: '#f2d6a6' },
  marmor: { name: 'Marmor', group: 'Gestein', icon: 'rock', color: '#e6e1d8', hi: '#ffffff' },
  eis: { name: 'Eis', group: 'Gestein', icon: 'ice', color: '#9fd2ee', hi: '#ffffff' },
  gas: { name: 'Erdgas', group: 'Gase und Flüssigkeiten', icon: 'gas', color: '#6ab0c8', hi: '#e2f6ff' },
  wasser: { name: 'Wasser', group: 'Gase und Flüssigkeiten', icon: 'drop', color: '#2f7fd0', hi: '#bfe4ff' },
  holz: { name: 'Holz', group: 'Pflanzen', icon: 'log', color: '#8a5a32', hi: '#d9a66a' },
  harz: { name: 'Harz', group: 'Pflanzen', icon: 'drop', color: '#d98d1c', hi: '#ffd27a' },
  fasern: { name: 'Pflanzenfasern', group: 'Pflanzen', icon: 'leaf', color: '#7fa83a', hi: '#d4ec8a' },
  moos: { name: 'Moos', group: 'Pflanzen', icon: 'leaf', color: '#4f7426', hi: '#a9c860' },
  beeren: { name: 'Beeren', group: 'Früchte und Ernte', icon: 'berry', color: '#c3243e', hi: '#ff9aa8' },
  // nur vom Feld oder aus dem Gewächshaus (Prompt 17c, js/player/crops.js)
  korn: { name: 'Sonnenkorn', group: 'Früchte und Ernte', icon: 'ear', color: '#e0a021', hi: '#ffe89a' },
  melone: { name: 'Himmelsmelone', group: 'Früchte und Ernte', icon: 'melon', color: '#1f9a94', hi: '#b4fff0' },
  safran: { name: 'Sternsafran', group: 'Früchte und Ernte', icon: 'bloom', color: '#7a4ad0', hi: '#ffb23c' },
  sporen: { name: 'Sporen', group: 'Pflanzen', icon: 'spore', color: '#a463d6', hi: '#efc8ff' },
  leuchtsaft: { name: 'Leuchtsaft', group: 'Pflanzen', icon: 'drop', color: '#2fe08e', hi: '#d4ffe8' },
  // aus den Fabriken (Prompt 17b, Rezepte in js/player/recipes.js)
  eisenbarren: { name: 'Eisenbarren', group: 'Barren und Stoffe', icon: 'bar', color: '#8b9096', hi: '#e6eaee' },
  kupferbarren: { name: 'Kupferbarren', group: 'Barren und Stoffe', icon: 'bar', color: '#b8602f', hi: '#ffc49a' },
  goldbarren: { name: 'Goldbarren', group: 'Barren und Stoffe', icon: 'bar', color: '#d9a21e', hi: '#fff0a8' },
  titanbarren: { name: 'Titanbarren', group: 'Barren und Stoffe', icon: 'bar', color: '#6d7f96', hi: '#e4f0ff' },
  glas: { name: 'Glas', group: 'Barren und Stoffe', icon: 'pane', color: '#7fc4d8', hi: '#f2fdff' },
  treibstoff: { name: 'Treibstoff', group: 'Barren und Stoffe', icon: 'can', color: '#c23a2a', hi: '#ffd0b0' },
  kunststoff: { name: 'Kunststoff', group: 'Barren und Stoffe', icon: 'grains', color: '#e8743a', hi: '#ffe2c8' },
  naehrloesung: { name: 'Nährlösung', group: 'Barren und Stoffe', icon: 'can', color: '#4f9a3a', hi: '#dcffb8' },
  bauteile: { name: 'Bauteile', group: 'Bauteile und Waren', icon: 'gear', color: '#7c8894', hi: '#f0f4f8' },
  elektronik: { name: 'Elektronik', group: 'Bauteile und Waren', icon: 'chip', color: '#2f8f5f', hi: '#ffd98a' },
  schiffsteile: { name: 'Schiffsteile', group: 'Bauteile und Waren', icon: 'hull', color: '#d8dce0', hi: '#ff9a54' },
  waren: { name: 'Handelswaren', group: 'Bauteile und Waren', icon: 'box', color: '#b98a56', hi: '#f4dcb4' },
  schmuck: { name: 'Schmuck', group: 'Bauteile und Waren', icon: 'jewel', color: '#e0ac2c', hi: '#c8f2ff' },
  linse: { name: 'Linse', group: 'Bauteile und Waren', icon: 'lens', color: '#9ab8e0', hi: '#ffffff' },
  energiezelle: { name: 'Energiezelle', group: 'Bauteile und Waren', icon: 'cell', color: '#3a6fe0', hi: '#b8e6ff' },
  brillant: { name: 'Brillant', group: 'Bauteile und Waren', icon: 'gem', color: '#f06aa8', hi: '#ffffff' },
  proviant: { name: 'Proviant', group: 'Bauteile und Waren', icon: 'jar', color: '#d08a3a', hi: '#fff0c8' },
  delikatessen: { name: 'Delikatessen', group: 'Bauteile und Waren', icon: 'tin', color: '#8a3aa8', hi: '#ffe0a0' },
  leuchtkern: { name: 'Leuchtkern', group: 'Bauteile und Waren', icon: 'cell', color: '#1fb8a8', hi: '#d0fff4' },
};

/* Ausbeute: Liste [Rohstoff, Menge, Wahrscheinlichkeit]. Die Menge wächst mit der Grösse des Felsens. */
export const PLANT_YIELD = {
  laub: [['holz', 4, 1], ['fasern', 1, 0.5]],
  nadel: [['holz', 4, 1], ['harz', 1, 0.8]],
  busch: [['fasern', 2, 1]],
  beeren: [['beeren', 3, 1], ['fasern', 1, 1]],
  // exotische Pflanzen (Rezepte aus js/world/exoflora.js)
  saguaro: [['fasern', 3, 1], ['leuchtsaft', 1, 0.2]], barrel: [['fasern', 2, 1]], thornBush: [['fasern', 2, 1]],
  bottle: [['holz', 3, 1], ['harz', 1, 0.6]], palm: [['holz', 3, 1], ['fasern', 2, 1]], mangrove: [['holz', 3, 1]],
  coral: [['stein', 2, 1], ['sand', 1, 0.6]], giant: [['holz', 6, 1], ['harz', 2, 0.7]], treeFern: [['fasern', 3, 1]],
  bamboo: [['holz', 2, 1], ['fasern', 2, 1]], orchid: [['fasern', 1, 1], ['leuchtsaft', 1, 0.3]],
  poisonBloom: [['sporen', 1, 1], ['fasern', 1, 1]], giantShroom: [['sporen', 3, 1], ['fasern', 2, 1]],
  shroomCluster: [['sporen', 2, 1]], sporeTree: [['sporen', 3, 1], ['holz', 2, 1]], glowMoss: [['moos', 2, 1], ['leuchtsaft', 1, 0.7]],
  crystalTower: [['kristall', 3, 1], ['quarz', 2, 1]], crystalSmall: [['kristall', 1, 1], ['quarz', 1, 0.6]],
  glassTree: [['kristall', 2, 1], ['quarz', 2, 1]], prismFlower: [['kristall', 1, 1], ['fasern', 1, 0.5]],
  acidShroom: [['sporen', 2, 1], ['schwefel', 1, 0.6]], bubbleWeed: [['fasern', 2, 1], ['leuchtsaft', 1, 0.3]],
  thornVine: [['fasern', 2, 1]], glassVine: [['quarz', 1, 1], ['fasern', 1, 0.5]], floatBloom: [['leuchtsaft', 2, 1]],
  spiralTree: [['holz', 3, 1]], lightPlant: [['leuchtsaft', 2, 1]], walker: [['fasern', 2, 1]],
  bellShrub: [['fasern', 2, 1]], frostMound: [['moos', 1, 1], ['eis', 1, 0.8]], blackThorn: [['holz', 2, 1], ['obsidian', 1, 0.2]],
  emberLichen: [['schwefel', 1, 1], ['moos', 1, 0.6]],
};

/* Name einer Pflanze für den Hinweis beim Abbauen */
export const PLANT_NAME = {
  laub: 'Laubbaum', nadel: 'Nadelbaum', busch: 'Busch', beeren: 'Beerenstrauch',
  saguaro: 'Säulenkaktus', barrel: 'Kugelkaktus', thornBush: 'Dornbusch', bottle: 'Flaschenbaum', palm: 'Palme', mangrove: 'Mangrove',
  coral: 'Korallenstock', giant: 'Baumriese', treeFern: 'Baumfarn', bamboo: 'Bambus', orchid: 'Orchidee', poisonBloom: 'Giftblüher',
  giantShroom: 'Riesenpilz', shroomCluster: 'Schirmlinge', sporeTree: 'Sporenbaum', glowMoss: 'Leuchtpolster', crystalTower: 'Kristallturm',
  crystalSmall: 'Kristallgras', glassTree: 'Glasbaum', prismFlower: 'Prismenblume', acidShroom: 'Säurepilz', bubbleWeed: 'Blasenkraut',
  thornVine: 'Stachelranke', glassVine: 'Glasranke', floatBloom: 'Schwebeblüher', spiralTree: 'Spiralbaum', lightPlant: 'Lichtpflanze',
  walker: 'Wandelnder Strauch', bellShrub: 'Schneeglocken-Strauch', frostMound: 'Frostpolster', blackThorn: 'Schwarzer Dornbaum',
  emberLichen: 'Glutflechte',
};

/* Ausbeute würfeln: list = [[id, menge, chance]], size = Grössen-Faktor, r = Zufall (rng) */
export function rollYield(list, size, r) {
  const out = [];
  for (const [id, n, p] of list) {
    if (r() > p) continue;
    const k = Math.max(1, Math.round(n * size * (0.8 + r() * 0.4)));
    out.push([id, k]);
  }
  return out;
}

/* Verkaufspreise in Münzen je Stück (Handelskiste und Handelsterminal). Jede Stufe einer Fabrik-Kette bringt mehr als
   ihre Zutaten: Erz → Barren etwa × 1,5, Barren → Ware etwa × 1,5. */
export const PRICE = {
  eisen: 4, kupfer: 5, gold: 14, titan: 12, schwefel: 3,
  quarz: 6, edelstein: 25, kristall: 18, cyber: 16, lumen: 22, obsidian: 9,
  stein: 1, sand: 1, marmor: 3, eis: 2, gas: 4, wasser: 1,
  holz: 2, harz: 3, fasern: 2, moos: 1, beeren: 4, sporen: 3, leuchtsaft: 6, korn: 3, melone: 11, safran: 26,
  eisenbarren: 12, kupferbarren: 15, goldbarren: 42, titanbarren: 38, glas: 5, treibstoff: 14, kunststoff: 17, naehrloesung: 8,
  bauteile: 36, elektronik: 32, schiffsteile: 190, waren: 34, schmuck: 70, linse: 30, energiezelle: 85, brillant: 88, leuchtkern: 74,
  proviant: 26, delikatessen: 82,
};
