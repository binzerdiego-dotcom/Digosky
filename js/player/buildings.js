/* Gebäude-Katalog für den Basis-Ausbau (Prompt 16): was man bauen kann, in welchen Stufen, was es kostet und ab
   welchem Level es freigeschaltet ist. Nur Daten und kleine Hilfen – gebaut wird in js/player/base.js, gezeichnet
   in js/models/base.js.

   Kosten: coins (Münzen) und items { rohstoff: anzahl }. Auf der Heimatbasis nur Holz, Stein, Fasern, Moos und
   Sand für die ersten Stufen, damit alles auf jedem Startplaneten erreichbar ist; Fabriken und höhere Stufen
   brauchen Barren, Bauteile und Elektronik aus der eigenen Produktion. Bezahlt wird aus Inventar und Lager.
   size: Grundfläche [Breite x, Tiefe z] in Metern (Tür bzw. Vorderseite nach +Z). Alle Stufen eines Gebäudes
   haben dieselbe Grundfläche, damit ein Ausbau nie mit Nachbarn zusammenstösst.
   power: Leistung in kW (+ erzeugt, − braucht), store: Lagerplätze.
   Maschinen (Prompt 17a): machine = 'drill' (Bohrer, steht auf einem Erzvorkommen), 'pump' (Gasquelle oder Wasser)
   oder 'plants' (Pflanzensammler). rate: Faktor auf die Förderung, hopper: Behälter an der Maschine (Stück).
   Fabriken (Prompt 17b): machine = 'factory' (Rezepte in js/player/recipes.js, speed: Faktor aufs Tempo) oder
   'trade' (Handelsterminal; every: Sekunden je Flug der Fracht-Drohne, load: Stück je Flug). Beide brauchen ein
   Lager in der Basis, needsStore. Förderbänder, Rohre und Drohnen zum Lager entstehen von selbst (js/world/transport.js).
   Anbau (Prompt 17c): machine = 'crop' (Feld und Gewächshaus, house = unter Glas; speed: Wachstum, gain: Menge) oder
   'harvest' (Erntemaschine; range: Reichweite in m, fly: Flug in m/s, cut: Sekunden je Feld). Maschinen haben drei
   Stufen, dazu Module für Tempo und Ausbeute (js/player/upgrades.js). */

export const CATEGORIES = [
  { id: 'bau', name: 'Gebäude' },
  { id: 'abbau', name: 'Abbau' },
  { id: 'anbau', name: 'Felder und Ernte' },
  { id: 'fabrik', name: 'Fabriken und Handel' },
  { id: 'energie', name: 'Energie' },
  { id: 'deko', name: 'Deko' },
];

export const BUILDINGS = {
  lager: {
    cat: 'bau', size: [4.4, 3.6], icon: 'crate',
    tiers: [
      { name: 'Holzschuppen', level: 2, coins: 40, items: { holz: 14, stein: 6 }, store: 200, power: 0,
        desc: 'Platz für Vorräte. Maschinen liefern hierher.' },
      { name: 'Lagerhalle', level: 5, coins: 220, items: { holz: 10, stein: 24, sand: 6 }, store: 600, power: -2,
        desc: 'Grösser, mit Rolltor und Licht.' },
    ],
  },
  werkstatt: {
    cat: 'bau', size: [4.6, 3.6], icon: 'wrench',
    tiers: [
      { name: 'Werkstatt', level: 2, coins: 60, items: { holz: 12, stein: 8, fasern: 4 }, power: -2,
        desc: 'Werkbank, Werkzeugwand und Amboss. Nötig für jeden Ausbau.' },
      { name: 'Werkstatt mit Kran', level: 6, coins: 260, items: { holz: 8, stein: 20, sand: 8 }, power: -4,
        desc: 'Mit Laufkran und Schweissplatz.' },
    ],
  },
  wohnen: {
    cat: 'bau', size: [5.4, 4.2], icon: 'home',
    tiers: [
      { name: 'Wohnmodul', level: 4, coins: 160, items: { stein: 18, holz: 10, sand: 8 }, power: -3,
        desc: 'Modernes Wohnmodul auf Stelzen mit Terrasse.' },
      { name: 'Wohnmodul mit Dachgarten', level: 7, coins: 420, items: { stein: 20, sand: 14, moos: 10 }, power: -4,
        desc: 'Mit Dachgarten, Markise und warmem Licht.' },
    ],
  },
  landeplatz: {
    cat: 'bau', size: [12, 12], icon: 'pad',
    tiers: [
      { name: 'Landeplatz', level: 3, coins: 120, items: { stein: 30, sand: 12 }, power: -1,
        desc: 'Betonplatte mit Markierung und Randlichtern für dein Schiff.' },
    ],
  },
  garage: {
    cat: 'bau', size: [6.2, 5.2], icon: 'garage',
    tiers: [
      { name: 'Garage', level: 5, coins: 200, items: { stein: 26, holz: 12, sand: 10 }, power: -2,
        desc: 'Für Fahrzeuge (kommen später). Mit Rolltor und Werkzeug.' },
    ],
  },
  bohrer: {
    cat: 'abbau', size: [3.6, 3.6], icon: 'drill', machine: 'drill',
    tiers: [
      { name: 'Bohrer', level: 3, coins: 120, items: { stein: 16, holz: 8, sand: 6 }, power: -6, rate: 1, hopper: 20,
        desc: 'Bohrturm auf einem Erzvorkommen. Fördert Eisen, Kupfer, Gold, Titan oder Kristalle ins Lager.' },
      { name: 'Tiefbohrer', level: 6, coins: 420, items: { stein: 20, eisen: 20, kupfer: 10 }, power: -10, rate: 2.2, hopper: 40,
        desc: 'Doppelte Bohrschnecke, Motorhaus und Flutlicht. Mehr als doppelt so schnell.' },
      { name: 'Plasmabohrer', level: 9, coins: 1500, items: { bauteile: 24, elektronik: 12, kupferbarren: 14 }, power: -16, rate: 4, hopper: 80,
        desc: 'Schneidet das Gestein mit einem Plasmastrahl. Viermal so schnell wie der erste Bohrer.' },
    ],
  },
  pumpe: {
    cat: 'abbau', size: [3.4, 3.4], icon: 'pump', machine: 'pump',
    tiers: [
      { name: 'Pumpe', level: 4, coins: 150, items: { stein: 14, holz: 6, eisen: 8 }, power: -4, rate: 1, hopper: 30,
        desc: 'Fördert Erdgas aus einer Gasquelle – oder Wasser, wenn sie am Ufer steht.' },
      { name: 'Kompressor-Pumpe', level: 7, coins: 480, items: { stein: 16, eisen: 20, kupfer: 14 }, power: -7, rate: 2.2, hopper: 60,
        desc: 'Mit Verdichter und zweitem Tank. Mehr als doppelt so schnell.' },
      { name: 'Tiefenpumpe', level: 9, coins: 1500, items: { bauteile: 20, elektronik: 10, glas: 10 }, power: -12, rate: 4, hopper: 120,
        desc: 'Magnetkolben im Glasrohr. Viermal so schnell wie die erste Pumpe.' },
    ],
  },
  sammler: {
    cat: 'abbau', size: [3.0, 3.0], icon: 'sprout', machine: 'plants',
    tiers: [
      { name: 'Pflanzensammler', level: 2, coins: 70, items: { holz: 10, stein: 8, fasern: 6 }, power: -3, rate: 1, hopper: 30,
        desc: 'Eine Drohne sammelt Holz, Fasern und Früchte von den Pflanzen ringsum (20 m).' },
      { name: 'Erntedrohnen-Station', level: 5, coins: 260, items: { stein: 12, eisen: 10, sand: 8 }, power: -5, rate: 2, hopper: 50,
        desc: 'Zwei Drohnen und ein grösserer Behälter.' },
      { name: 'Drohnenschwarm', level: 8, coins: 1000, items: { bauteile: 14, elektronik: 12, glas: 6 }, power: -9, rate: 3.6, hopper: 100,
        desc: 'Vier Drohnen im Verbund und ein Behälter, der nie lange leer ist.' },
    ],
  },
  feld: {
    cat: 'anbau', size: [6.4, 5.2], icon: 'field', machine: 'crop',
    tiers: [
      { name: 'Feld', level: 2, coins: 40, items: { holz: 10, stein: 6, fasern: 4 }, power: 0, speed: 1, gain: 1,
        desc: 'Umrandetes Beet mit fetter Erde. Du wählst, was darauf wächst.' },
      { name: 'Bewässertes Feld', level: 5, coins: 180, items: { stein: 14, eisenbarren: 6, kupferbarren: 4 }, power: -1, speed: 1.5, gain: 1.25,
        desc: 'Mit Leitungen, Regnern und Wassertank. Wächst schneller und trägt mehr.' },
      { name: 'Lichtfeld', level: 8, coins: 760, items: { bauteile: 10, elektronik: 8, glas: 10 }, power: -4, speed: 2.2, gain: 1.6,
        desc: 'Weisse Pflanzrinnen unter Lichtbögen. Wächst Tag und Nacht.' },
    ],
  },
  gewaechshaus: {
    cat: 'anbau', size: [5.2, 3.4], icon: 'leaf', machine: 'crop', house: true,
    tiers: [
      { name: 'Gewächshaus', level: 3, coins: 90, items: { holz: 12, sand: 8, fasern: 6 }, power: -1, speed: 1.5, gain: 0.75,
        desc: 'Glas und Hochbeete. Schneller als im Freien, auch für empfindliche Pflanzen.' },
      { name: 'Glas-Gewächshaus', level: 6, coins: 300, items: { stein: 12, sand: 20, moos: 6 }, power: -3, speed: 2.2, gain: 1,
        desc: 'Mehr Licht, Bewässerung, grössere Ernte.' },
      { name: 'Klimakuppel', level: 9, coins: 1200, items: { glas: 24, bauteile: 12, elektronik: 10 }, power: -7, speed: 3.2, gain: 1.4,
        desc: 'Gewölbtes Glas, Nebel und Sonnenlampen. Das beste Klima weit und breit.' },
    ],
  },
  ernter: {
    cat: 'anbau', size: [3.6, 3.6], icon: 'harvest', machine: 'harvest', needsStore: true,
    tiers: [
      { name: 'Erntemaschine', level: 4, coins: 180, items: { stein: 12, eisenbarren: 8, kupferbarren: 3 }, power: -4, range: 18, fly: 5, cut: 13, hopper: 60,
        desc: 'Ein Gleiter schwebt zu reifen Feldern im Umkreis von 18 m, erntet sie ab und bringt alles ins Lager.' },
      { name: 'Ernte-Station', level: 7, coins: 560, items: { bauteile: 10, elektronik: 5, glas: 4 }, power: -7, range: 28, fly: 7, cut: 7.5, hopper: 120,
        desc: 'Breiter Schneidkamm, stärkere Düsen, 28 m Reichweite. Fast doppelt so schnell.' },
      { name: 'Ernte-Leitwerk', level: 10, coins: 1700, items: { bauteile: 24, elektronik: 18, kunststoff: 8 }, power: -12, range: 42, fly: 10, cut: 4.5, hopper: 240,
        desc: 'Der Gleiter liest jede Pflanze mit Licht. 42 m Reichweite.' },
    ],
  },
  schmelze: {
    cat: 'fabrik', size: [5.2, 4.2], icon: 'furnace', machine: 'factory', needsStore: true,
    tiers: [
      { name: 'Schmelze', level: 4, coins: 180, items: { stein: 24, holz: 8, sand: 8 }, power: -8, speed: 1,
        desc: 'Schmilzt Erz zu Barren und Sand zu Glas. Holt und bringt alles selbst.' },
      { name: 'Lichtbogenofen', level: 7, coins: 620, items: { stein: 16, bauteile: 12, kupferbarren: 10 }, power: -16, speed: 2.2,
        desc: 'Drei Elektroden, weissglühend. Mehr als doppelt so schnell.' },
      { name: 'Plasmaschmelze', level: 10, coins: 1900, items: { bauteile: 28, elektronik: 14, kupferbarren: 20 }, power: -26, speed: 4,
        desc: 'Magnetringe halten das Metall in der Schwebe. Viermal so schnell wie die Schmelze.' },
    ],
  },
  raffinerie: {
    cat: 'fabrik', size: [5.6, 4.4], icon: 'refinery', machine: 'factory', needsStore: true,
    tiers: [
      { name: 'Raffinerie', level: 5, coins: 280, items: { stein: 18, eisenbarren: 10, kupferbarren: 4 }, power: -8, speed: 1,
        desc: 'Macht aus Erdgas Treibstoff und Kunststoff, aus Wasser und Moos Nährlösung, aus Korn und Beeren Proviant.' },
      { name: 'Grossraffinerie', level: 8, coins: 820, items: { bauteile: 14, kupferbarren: 16, glas: 8 }, power: -14, speed: 2.2,
        desc: 'Dritter Turm und zweiter Kugeltank. Mehr als doppelt so schnell.' },
      { name: 'Molekular-Raffinerie', level: 10, coins: 2100, items: { bauteile: 24, elektronik: 16, glas: 20 }, power: -24, speed: 4,
        desc: 'Trennt Stoffe in leuchtenden Glassäulen. Viermal so schnell wie die Raffinerie.' },
    ],
  },
  montage: {
    cat: 'fabrik', size: [6.4, 4.8], icon: 'robot', machine: 'factory', needsStore: true,
    tiers: [
      { name: 'Montagehalle', level: 5, coins: 260, items: { stein: 16, holz: 10, eisenbarren: 8 }, power: -10, speed: 1,
        desc: 'Roboterarme bauen Bauteile, Elektronik, Waren, Schmuck und Schiffsteile.' },
      { name: 'Robotik-Werk', level: 8, coins: 900, items: { bauteile: 20, elektronik: 12, glas: 10 }, power: -18, speed: 2.2,
        desc: 'Vier Arme und eine zweite Linie. Mehr als doppelt so schnell.' },
      { name: 'Nano-Werk', level: 11, coins: 2400, items: { bauteile: 36, elektronik: 26, kunststoff: 12 }, power: -30, speed: 4,
        desc: 'Lichtdach und Feinstroboter. Viermal so schnell wie die Montagehalle.' },
    ],
  },
  veredler: {
    cat: 'fabrik', size: [4.6, 4.2], icon: 'gem', machine: 'factory', needsStore: true,
    tiers: [
      { name: 'Kristall-Veredler', level: 6, coins: 360, items: { stein: 14, kupferbarren: 8, glas: 8 }, power: -10, speed: 1,
        desc: 'Schleift und lädt Kristalle: Linsen, Energiezellen, Brillanten, Leuchtkerne.' },
      { name: 'Resonanz-Veredler', level: 9, coins: 1100, items: { bauteile: 12, elektronik: 10, goldbarren: 6 }, power: -18, speed: 2.2,
        desc: 'Sechs Strahler im Gleichklang. Mehr als doppelt so schnell.' },
      { name: 'Quanten-Veredler', level: 11, coins: 2600, items: { bauteile: 24, elektronik: 26, glas: 16 }, power: -30, speed: 4,
        desc: 'Kreisende Ringe ordnen jedes Atom. Viermal so schnell wie der Kristall-Veredler.' },
    ],
  },
  terminal: {
    cat: 'fabrik', size: [5.6, 5.0], icon: 'trade', machine: 'trade', needsStore: true,
    tiers: [
      { name: 'Handelsterminal', level: 4, coins: 160, items: { stein: 20, holz: 8, sand: 6 }, power: -3, every: 42, load: 24,
        desc: 'Eine Fracht-Drohne holt fertige Waren aus dem Lager und bringt Münzen. Du bestimmst, was verkauft wird.' },
      { name: 'Frachthafen', level: 7, coins: 700, items: { bauteile: 10, elektronik: 6, glas: 6 }, power: -6, every: 28, load: 60,
        desc: 'Grosse Drohne mit Doppel-Container. Fliegt öfter und nimmt mehr mit.' },
      { name: 'Sternenhafen', level: 10, coins: 2200, items: { bauteile: 26, elektronik: 18, glas: 14 }, power: -10, every: 20, load: 130,
        desc: 'Leitstrahl, Lichtkranz und ein Schwerlast-Gleiter für die ganz grosse Fracht.' },
    ],
  },
  energie: {
    cat: 'energie', size: [5.6, 4.4], icon: 'bolt',
    tiers: [
      { name: 'Generator', level: 2, coins: 50, items: { stein: 8, holz: 4, fasern: 4 }, power: 12,
        desc: 'Brummt zuverlässig. Liefert Strom für die ersten Bauten.' },
      { name: 'Solarfeld', level: 4, coins: 240, items: { stein: 14, sand: 20 }, power: 40,
        desc: 'Sechs Paneele, still und sauber.' },
      { name: 'Fusionsreaktor', level: 8, coins: 900, items: { stein: 40, sand: 30, moos: 12 }, power: 160,
        desc: 'Ein leuchtender Ring aus gebändigtem Sternenfeuer.' },
    ],
  },
  laterne: { cat: 'deko', size: [0.7, 0.7], icon: 'lamp', deco: true,
    tiers: [{ name: 'Laterne', level: 1, coins: 8, items: { stein: 2, holz: 1 }, power: 0, desc: 'Warmes Licht für Wege und Plätze.' }] },
  bank: { cat: 'deko', size: [1.8, 0.8], icon: 'bench', deco: true,
    tiers: [{ name: 'Bank', level: 1, coins: 6, items: { holz: 4 }, power: 0, desc: 'Zum Ausruhen und Sterne schauen.' }] },
  kuebel: { cat: 'deko', size: [1, 1], icon: 'flower', deco: true,
    tiers: [{ name: 'Blumenkübel', level: 1, coins: 6, items: { stein: 2, fasern: 2 }, power: 0, desc: 'Steinkübel voller Blumen.' }] },
  fahne: { cat: 'deko', size: [0.8, 0.8], icon: 'flag', deco: true,
    tiers: [{ name: 'Fahne', level: 2, coins: 15, items: { holz: 3, fasern: 4 }, power: 0, desc: 'Zeigt allen: Hier wohnst du.' }] },
  weg: { cat: 'deko', size: [2, 2], icon: 'path', deco: true, flat: true,
    tiers: [{ name: 'Steinplatten', level: 1, coins: 3, items: { stein: 3 }, power: 0, desc: 'Platten für Wege, dürfen dicht an dicht liegen.' }] },
  bake: { cat: 'bau', size: [1.8, 1.8], icon: 'beacon', beacon: true,
    tiers: [{ name: 'Basis-Bake', level: 4, coins: 200, items: { stein: 10, holz: 6, fasern: 4 }, power: 4,
      desc: 'Gründet eine neue Basis auf diesem Planeten.' }] },
};

/* Hauptgebäude der Heimatbasis: Hütte → Haus → Basis-Zentrale. Stufe 0 ist die reparierte Hütte (Prompt 14).
   radius: so weit (m) um die Hütte darf gebaut werden. */
export const MAIN_TIERS = [
  { name: 'Hütte', radius: 26 },
  { name: 'Haus', level: 3, coins: 150, items: { holz: 24, stein: 20, fasern: 8 }, radius: 34, power: -1,
    desc: 'Steinanbau mit Giebel, neue Schindeln, Fensterläden.', needs: { werkstatt: 1 } },
  { name: 'Basis-Zentrale', level: 6, coins: 700, items: { stein: 40, sand: 24, holz: 16, moos: 8 }, radius: 46, power: -6,
    desc: 'Kommandomodul mit Glaskuppel, Funkmast und Basis-Licht.', needs: { werkstatt: 1, energie: 2 } },
];
export const BEACON_RADIUS = 28;

export const tierOf = (type, tier) => BUILDINGS[type]?.tiers[tier] || null;
export const maxTier = (type) => BUILDINGS[type].tiers.length - 1;

/* Was mit einem Level neu dazukommt (für das Banner beim Aufsteigen) */
export function unlocksAt(level) {
  const out = [];
  for (const b of Object.values(BUILDINGS)) b.tiers.forEach((t) => { if (t.level === level) out.push(t.name); });
  MAIN_TIERS.forEach((t) => { if (t.level === level) out.push(t.name); });
  return out;
}
