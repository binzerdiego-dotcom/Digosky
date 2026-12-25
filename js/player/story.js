/* Geschichte und Aufträge (Prompt 18): nur Inhalte, keine Logik.
   - MAIN: Hauptmissionen mit Schritten (gerechnet und geprüft in js/player/missions.js)
   - REPAIR: die vier Reparaturen am abgestürzten Schiff „Libelle“ (Material, Text des Bordcomputers)
   - say und TIPS: Funksprüche von Nara, höchstens zwei, drei kurze Sätze je Spruch
   - SIDE: Nebenaufträge, JOB_*: Bausteine der Terminal-Aufträge
   Nara: Kurierpilotin, vor Wochen mit der Rettungskapsel entkommen, fliegt heute einen grösseren Frachter. */

export const INTRO = [
  '… hallo? Hört mich jemand? Hier spricht Nara, Kurierdienst.',
  'Endlich eine Antwort! Ich bin vor Wochen in deiner Gegend abgestürzt. Mich hat die Rettungskapsel geholt – mein Schiff, die Libelle, nicht.',
  'Folg den Trümmern. Bring sie wieder in die Luft, und sie gehört dir.',
];

/* Spielstände von früher haben schon ein Schiff: für sie beginnt die Geschichte mit dem Flug in den Weltraum */
export const INTRO_FLY = ['Hallo da unten! Hier spricht Nara, Kurierdienst. Dein Schiff sieht startklar aus.', 'Lust auf einen Ausflug über die Wolken? Ich bleibe auf Empfang.'];

/* Schritte: id ist der Merker in missions.js (DONE), goal sagt, wohin die Markierung zeigt, say ist der Funkspruch danach. */
export const MAIN = [
  { id: 'signal', title: 'Ein Signal', xp: 60, coins: 60, about: 'Irgendwo in der Nähe ist ein Kurierschiff abgestürzt.', steps: [
    { id: 't0', title: 'Such nach Trümmern', text: 'Ganz in der Nähe muss das erste Trümmerteil liegen. Untersuch es mit {E}.', goal: 't0', xp: 40,
      say: 'Eine Flügelspitze? Dann stimmt die Richtung. Da liegt noch mehr!' },
    { id: 't1', title: 'Folg der Spur', text: 'Die Libelle hat beim Absturz Teile verloren. Die nächste Spur ist nicht weit.', goal: 't1', xp: 40,
      say: 'Meine Frachtkapsel! Nimm, was noch drin ist. Mir ist eh alles davongeflogen.' },
    { id: 't2', title: 'Der Flugschreiber', text: 'Etwas blinkt orange im Gras. Untersuch es mit {E}.', goal: 't2', xp: 40,
      say: 'Der Flugschreiber! Moment, ich lese ihn aus … Sie liegt gleich dort drüben. Siehst du den Rauch?' },
  ] },
  { id: 'wrack', title: 'Das Wrack', xp: 80, coins: 80, about: 'Der Flugschreiber zeigt, wo die Libelle liegt.', steps: [
    { id: 'wreck', title: 'Geh zur Rauchsäule', text: 'Dort, wo der Rauch aufsteigt, liegt das Wrack.', goal: 'wreck', xp: 40,
      say: 'Oje. Meine arme Libelle. Sprich mit dem Bordcomputer, der kennt jede Schraube.' },
    { id: 'talk', title: 'Sprich mit dem Bordcomputer', text: 'Stell dich neben die Kanzel und drück {E}.', goal: 'talk', xp: 40 },
  ] },
  { id: 'reparatur', title: 'Die Libelle reparieren', xp: 250, coins: 300, about: 'Vier Schäden, dann fliegt sie wieder: Rumpf, Elektrik, Antrieb und Energiekern.', steps: [
    { id: 'r1', title: 'Rumpf flicken', repair: 0, xp: 120, say: 'Der Rumpf ist dicht? Du bist schneller als meine alte Werkstatt!' },
    { id: 'r2', title: 'Elektrik verkabeln', repair: 1, xp: 140, say: 'Ich hab ihr Signal wieder auf dem Schirm! Jetzt noch der Antrieb.' },
    { id: 'r3', title: 'Antrieb erneuern', repair: 2, xp: 170, say: 'Zwei Gondeln, zwei Flügel. Sieht wieder nach Schiff aus. Fehlt nur der Energiekern.' },
    { id: 'r4', title: 'Energiekern laden', repair: 3, xp: 200, say: 'Sie lebt! Steig ein und dreh eine Runde. Und bring sie heil wieder runter, ja?' },
  ] },
  { id: 'flug', title: 'Erster Flug', xp: 150, coins: 200, about: 'Die Libelle ist startklar.', steps: [
    { id: 'board', title: 'Steig ein', text: 'Geh zur Libelle und steig mit {E} ein.', goal: 'ship', xp: 20 },
    { id: 'up', title: 'Heb ab', text: 'Halte {rise}, bis du 60 m hoch bist. Mit {thrust} gibst du Schub.', xp: 60, say: 'Siehst du? Fliegen verlernt man nicht. Dreh ruhig eine Runde.' },
    { id: 'land', title: 'Lande sicher', text: 'Such eine flache Stelle, werde langsam und sink mit {sink} zu Boden.', xp: 80,
      say: 'Saubere Landung. Versprochen ist versprochen: Die Libelle gehört jetzt dir.' },
  ] },
  { id: 'sterne', title: 'Zu den Sternen', xp: 300, coins: 400, about: 'Über den Wolken wartet mehr als dieser eine Planet.', steps: [
    { id: 'space', title: 'Flieg in den Weltraum', text: 'Zieh die Nase hoch und gib mit {boost} Boost, bis der Himmel schwarz wird.', xp: 80,
      say: 'Schöne Aussicht, oder? Öffne die Sternenkarte und such dir ein Ziel aus.' },
    { id: 'away', title: 'Besuch eine andere Welt', text: 'Wähl auf der Sternenkarte {map} ein Sprungziel und spring im Schiff mit {hyper}. Lande dort oder leg an einer Station an.', xp: 160,
      say: 'Von hier aus kommst du überallhin. Ich melde mich, sobald ich etwas für dich habe. Guten Flug!' },
  ] },
];

/* Reparaturen: Material (aus Inventar und Lager), Text des Bordcomputers */
export const REPAIR = [
  { name: 'Rumpf', verb: 'Rumpf flicken', cost: { eisenbarren: 8, cyber: 4 }, say: 'Zuerst der Rumpf. Durch das Loch pfeift der Wind, und mir ist kalt.' },
  { name: 'Elektrik', verb: 'Elektrik verkabeln', cost: { kupferbarren: 6, glas: 4, cyber: 8 }, say: 'Jetzt die Elektrik. Cyberkristalle leiten besser als jedes Kabel.' },
  { name: 'Antrieb', verb: 'Antrieb erneuern', cost: { bauteile: 6, cyber: 10 }, say: 'Nun der Antrieb. Die linke Gondel ist hin, wir bauen eine neue.' },
  { name: 'Energiekern', verb: 'Energiekern laden', cost: { elektronik: 4, cyber: 16 }, say: 'Zum Schluss der Energiekern. Er braucht viele Cyberkristalle. Sehr viele.' },
];
export const REPAIR_DONE = ['Rumpf geflickt', 'Elektrik läuft', 'Antrieb erneuert', 'Die Libelle ist startklar'];
export const TRACE_NAME = ['Trümmerteil', 'Frachtkapsel', 'Flugschreiber'];
export const POD_LOOT = { cyber: 4, elektronik: 1, bauteile: 1 };

/* Nara anfunken: Tipp zum aktuellen Schritt */
export const TIPS = {
  t0: 'Halt Ausschau nach weissem Blech mit orangem Streifen. Das ist von mir.',
  t1: 'Die Teile liegen in einer Linie. Lauf einfach weiter in dieselbe Richtung.',
  t2: 'Der Flugschreiber blinkt. Die Dinger sind gebaut, um gefunden zu werden.',
  wreck: 'Geh dem Rauch nach. Und keine Sorge, sie explodiert nicht mehr.',
  talk: 'Der Bordcomputer ist etwas eigen. Sei nett zu ihm.',
  repair: 'Barren kommen aus der Schmelze, Bauteile und Elektronik aus der Montagehalle. Cyberkristalle findest du gleich beim Wrack.',
  board: 'Sie ist startklar. Trau dich!',
  up: 'Senkrecht hoch, dann erst Gas geben. Alte Kurierregel.',
  land: 'Fahrwerk raus, langsam werden, sinken lassen. Der Rest ist Übung.',
  space: 'Nase hoch und Boost. Oben wird es still, das ist normal.',
  away: 'Fang mit einer Station an. Da gibt es ein Landefeld und heissen Kaffee.',
  end: 'Bau aus, nimm Aufträge an, schau dir fremde Welten an. Ich melde mich, wenn ich dich brauche.',
};
export const NARA_ABOUT = 'Nara, Kurierdienst, zwölf Jahre ohne Kratzer. Na gut, bis auf den einen. Heute fliege ich Fracht, da stürzt man seltener ab.';

/* Nebenaufträge: frei ab level oder nach einem Ereignis (flag); Ziel n von
   build = Gebäude aufgestellt, main = Hauptgebäude-Stufe, gather/harvest/sale/find = gezählt */
export const SIDE = [
  { id: 'licht', title: 'Licht am Weg', text: 'Stell drei Laternen auf. Dann findest du auch nachts nach Hause.', build: 'laterne', n: 3, level: 1, coins: 40, xp: 40 },
  { id: 'strom', title: 'Mehr Strom', text: 'Bau einen Generator. Ohne Strom läuft keine Maschine.', build: 'generator', n: 1, level: 2, coins: 60, xp: 60 },
  { id: 'feld', title: 'Grüner Daumen', text: 'Leg ein Feld oder Gewächshaus an und ernte 30 Stück.', harvest: true, n: 30, level: 2, coins: 90, xp: 90 },
  { id: 'mine', title: 'Die erste Mine', text: 'Stell einen Bohrer auf ein Erzvorkommen bei der Hütte.', build: 'bohrer', n: 1, level: 3, coins: 120, xp: 100, goal: 'ader' },
  { id: 'haus', title: 'Ein richtiges Zuhause', text: 'Bau die Hütte im Bau-Menü zum Haus aus.', main: 1, n: 1, level: 3, coins: 140, xp: 140 },
  { id: 'schmelze', title: 'Glut und Eisen', text: 'Bau eine Schmelze. Sie macht aus Erz Barren, zum Beispiel für die Libelle.', build: 'schmelze', n: 1, level: 4, coins: 160, xp: 160 },
  { id: 'funkeln', title: 'Funkelnde Beute', text: 'Bau 30 Cyberkristalle ab. Sie wachsen im Kristallfeld und in der Höhle beim Wrack.', gather: 'cyber', n: 30, flag: 'talk', coins: 150, xp: 160, goal: 'cyber' },
  { id: 'handel', title: 'Guter Ruf', text: 'Verdiene mit einem Handelsterminal 500 Münzen.', sale: true, n: 500, level: 4, coins: 200, xp: 160 },
  { id: 'montage', title: 'Am laufenden Band', text: 'Bau eine Montagehalle. Dort entstehen Bauteile und Elektronik.', build: 'montage', n: 1, level: 5, coins: 220, xp: 180 },
  { id: 'ruinen', title: 'Alte Mauern', text: 'Entdecke drei Ruinen. Niemand weiss, wer sie gebaut hat.', find: 'ruine', n: 3, flag: 'land', coins: 200, xp: 180 },
  { id: 'zentrale', title: 'Das Herz der Basis', text: 'Bau dein Haus zur Basis-Zentrale aus.', main: 2, n: 1, level: 6, coins: 450, xp: 280 },
  { id: 'welten', title: 'Kartenzeichner', text: 'Betritt vier verschiedene Welten.', find: 'welt', n: 4, flag: 'space', coins: 500, xp: 350 },
];

/* Terminal-Aufträge: mögliche Waren mit Mindest-Level, Auftraggeber, Zweck je Ware (sonst je Gruppe) */
export const JOB_ITEMS = [
  ['holz', 1], ['stein', 1], ['fasern', 1], ['beeren', 1], ['sand', 1], ['moos', 2], ['harz', 2], ['eisen', 3], ['kupfer', 3], ['korn', 3],
  ['eisenbarren', 4], ['kupferbarren', 4], ['glas', 4], ['gold', 4], ['bauteile', 5], ['elektronik', 5], ['waren', 5], ['proviant', 5], ['treibstoff', 5],
  ['melone', 6], ['linse', 6], ['goldbarren', 6], ['kunststoff', 6], ['schmuck', 7], ['titanbarren', 7], ['energiezelle', 8], ['delikatessen', 8], ['leuchtkern', 8], ['brillant', 9], ['schiffsteile', 9],
];
/* Aufträge von Leuten (Prompt 20b): Botengänge zu jemand anderem am selben Ort. {name} = Empfänger */
export const PARCELS = [
  ['Ersatzteil', 'Kannst du {name} dieses Ersatzteil bringen? Es eilt ein bisschen.'],
  ['Geschenk', 'Ich hab ein Geschenk für {name}, trau mich aber nicht. Übernimmst du das?'],
  ['Datenkristall', 'Der Datenkristall hier gehört {name}. Gib ihn bitte persönlich ab.'],
  ['Teemischung', '{name} liebt meinen Nebeltee. Bringst du ein Päckchen vorbei?'],
  ['Brief', 'Ein Brief für {name}. Auf Papier! So etwas verschickt man nicht per D-Phone.'],
  ['Werkzeug', 'Ich schulde {name} noch das Werkzeug. Nimmst du es mit?'],
];
export const WANTS = [
  'Ich brauche {ware}{why}. Bringst du mir {n} Stück?',
  'Hast du {ware} übrig? {n} Stück{why} wären ein Traum.',
  'Überall ausverkauft! {n} Stück {ware}{why}, und ich zahle gut.',
];
export const JOB_FROM = ['Station Orbis', 'Bergwerk Kerbos', 'Frachter Albatros', 'Kolonie Luna City', 'Werft Hellas', 'Gärtnerei Moosgrund', 'Gasthaus zum Kometen', 'Labor Voss', 'Funkposten 7', 'Baustelle Nordring', 'Forschungsschiff Kolibri', 'Kapitän Brandt'];
export const JOB_WHY = {
  holz: 'für neue Möbel', stein: 'für ein Fundament', fasern: 'für Seile und Netze', beeren: 'für die Küche', sand: 'für die Glaserei', moos: 'für die Dachgärten', harz: 'zum Abdichten',
  eisen: 'für den Hochofen', kupfer: 'für neue Leitungen', gold: 'für Kontakte', korn: 'für frisches Brot', melone: 'für ein Fest', glas: 'für neue Fenster', treibstoff: 'für lange Flüge',
  bauteile: 'für Reparaturen', elektronik: 'für die Funkanlage', waren: 'für den Markt', proviant: 'für die Mannschaft', schmuck: 'für eine Hochzeit', linse: 'für ein Teleskop',
  energiezelle: 'für die Notversorgung', delikatessen: 'für hohen Besuch', leuchtkern: 'für den Leuchtturm', brillant: 'für ein Laser-Labor', schiffsteile: 'für ein neues Schiff',
};
