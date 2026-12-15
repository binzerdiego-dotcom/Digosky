/* Rohstoffe (Prompt 07c): Liste aller Rohstoffe mit Name, Gruppe, Farbe und Symbol, dazu was Gestein und
   Pflanzen beim Abbauen geben. Gezeichnet werden die Symbole in js/ui/inventory.js, abgebaut wird in
   js/player/mining.js. Die Ausbeute kommt aus dem Seed der Welt (Zufall je Fels oder Pflanze), nie aus Math.random.
   Spätere Prompts (17a Abbau, 17b Fabriken) bauen auf diesen Namen auf. */

/* Gruppen in der Reihenfolge, in der das Inventar sie zeigt */
export const GROUPS = ['Erze und Metalle', 'Kristalle', 'Gestein', 'Gase und Flüssigkeiten', 'Pflanzen'];

/* icon: rock | ore | crystal | gem | grains | shard | log | drop | leaf | berry | spore | ice | gas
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
  beeren: { name: 'Beeren', group: 'Pflanzen', icon: 'berry', color: '#c3243e', hi: '#ff9aa8' },
  sporen: { name: 'Sporen', group: 'Pflanzen', icon: 'spore', color: '#a463d6', hi: '#efc8ff' },
  leuchtsaft: { name: 'Leuchtsaft', group: 'Pflanzen', icon: 'drop', color: '#2fe08e', hi: '#d4ffe8' },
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

/* Verkaufspreise an der Handelskiste in Münzen je Stück (Prompt 15; Handel und Preise wachsen mit Prompt 17b/28) */
export const PRICE = {
  eisen: 4, kupfer: 5, gold: 14, titan: 12, schwefel: 3,
  quarz: 6, edelstein: 25, kristall: 18, lumen: 22, obsidian: 9,
  stein: 1, sand: 1, marmor: 3, eis: 2, gas: 4, wasser: 1,
  holz: 2, harz: 3, fasern: 2, moos: 1, beeren: 4, sporen: 3, leuchtsaft: 6,
};
