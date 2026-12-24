/* Feldfrüchte (Prompt 17c): was auf Feldern und in Gewächshäusern wächst. Schlüssel = geerntete Ware
   (aus js/world/resources.js). name: Name der Pflanze, level: ab diesem Level wählbar, time: Sekunden bis zur Reife
   (Grundstufe, Tempo 1), n: Stück je Ernte auf einem Feld der Grundstufe, house: gedeiht nur im Gewächshaus.
   Gerechnet wird in js/player/farm.js, gezeichnet in js/models/crops.js und js/world/farm.js. */
export const CROPS = {
  beeren: { name: 'Beerenstrauch', level: 1, time: 180, n: 12, desc: 'Anspruchslos und schnell reif.' },
  korn: { name: 'Sonnenkorn', level: 3, time: 200, n: 18, desc: 'Goldene Ähren, die sich zur Sonne drehen. Für Proviant.' },
  melone: { name: 'Himmelsmelone', level: 4, time: 300, n: 10, desc: 'Türkis gestreift, süss und schwer.' },
  leuchtsaft: { name: 'Leuchtkelch', level: 5, time: 300, n: 18, desc: 'Kelche voller Leuchtsaft, die nachts glimmen.' },
  safran: { name: 'Sternsafran', level: 6, time: 420, n: 9, house: true, desc: 'Kostbares Gewürz, wächst nur unter Glas.' },
  kristall: { name: 'Kristallblüte', level: 8, time: 480, n: 10, house: true, desc: 'Treibt Knospen aus Energiekristall, nur unter Glas.' },
};
export const FEED = { id: 'naehrloesung', gain: 1.5 };       // Dünger: 1 Nährlösung je Aussaat, so viel mehr Ernte
export const cropsFor = (house) => Object.keys(CROPS).filter((id) => house || !CROPS[id].house);
