/* Was die Leute sagen (Prompt 20b): alle Sätze, geordnet nach Anlass und Stimmung. Kurz und gesprochen, höchstens zwei Sätze.
   Geschimpft wird hier mit Augenzwinkern, nie derb. {name} = Name der Person, {ort} = Name des Ortes. */
export const LINES = {
  /* ---------- Anrempeln ---------- */
  rempeln: {
    genervt: [
      'He! Pass doch auf!',
      'Aua! Augen auf beim Laufen!',
      'Hallo? Hier steht jemand!',
      'Vorsicht! Das ist kein Autoscooter.',
      'Puh. Der Gang ist breit genug für uns beide.',
      'Hast du keine Augen im Helm?',
    ],
    sauer: [
      'Schon wieder! Machst du das absichtlich?',
      'Jetzt reicht es mir aber!',
      'Noch einmal, und es gibt Ärger!',
      'Bist du ein Mensch oder ein Meteorit?',
      'Finger weg und Abstand halten!',
    ],
    aengstlich: ['Huch! Bitte tu mir nichts.', 'Oh! E-entschuldigung, ich geh ja schon.'],
  },
  /* ---------- Schlagen ---------- */
  treffer: {
    sauer: ['Au! Na warte!', 'Das hast du nicht umsonst gemacht!', 'Du willst Streit? Kannst du haben!'],
    aengstlich: ['Au! Hör auf!', 'Hilfe! Was machst du da?!'],
    panisch: ['Hilfe! Hilfe!', 'Nicht schlagen!'],
  },
  angriff: ['Komm nur her!', 'Jetzt lernst du Manieren!', 'Das klären wir gleich!', 'So nicht mit mir!'],
  schubs: ['Weg da!', 'Mach Platz!', 'Verzieh dich!'],
  sieg: ['Lass dir das eine Lehre sein.', 'So. Und jetzt benimm dich.', 'Das reicht. Geh dich erst mal abkühlen.'],
  abhauen: ['Ja, lauf nur!', 'Und komm nicht wieder!', 'Feigling!'],
  ergeben: ['Na also. Es geht doch auch ohne Fäuste.', 'Schon gut, ich hör auf. Aber mach das nie wieder.', 'Klug von dir.'],
  /* ---------- Zeugen ---------- */
  schreck: ['Was soll das?!', 'Ach du meine Güte!', 'He! Aufhören!', 'Spinnst du?!', 'Bringt euch in Sicherheit!'],
  anruf: {
    schlag: ['Space Police? Kommt schnell! Hier schlägt jemand um sich!', 'Hallo, Notruf? Eine Prügelei, mitten auf {ort}!'],
    diebstahl: ['Space Police? Hier klaut jemand am Marktstand!', 'Notruf? Ja, ein Dieb! Ich sehe ihn genau.'],
    waffe: ['Space Police? Jemand fuchtelt mit einem Laser herum!', 'Notruf? Hier zielt jemand auf Leute! Beeilt euch!'],
  },
  anruf_ende: ['Sie sind unterwegs. Bleib bloss, wo du bist!', 'So. Ich habe alles gemeldet.'],
  anruf_weg: ['Schon gut! Ich lege auf!', 'N-nein, ich ruf niemanden an!', 'Ich hab nichts gesehen, ehrlich!'],
  /* ---------- Wachen ---------- */
  ermahnen: {
    schlag: ['Aufhören! Sofort!', 'Schluss damit! Hände runter!', 'Hier wird nicht geprügelt!'],
    diebstahl: ['Stehen bleiben! Das gehört dir nicht.', 'Das habe ich gesehen. Leg das zurück!'],
    waffe: ['Laser runter! Sofort!', 'Waffen sind hier verboten. Steck das weg.'],
    anruf: ['Es gab eine Meldung über dich. Benimm dich, ich habe dich im Blick.', 'Da hat jemand angerufen. Muss ich mir Sorgen machen?'],
  },
  im_blick: ['Ich behalte dich im Auge.', 'Letzte Warnung.', 'Weitergehen. Und zwar friedlich.'],
  /* ---------- Diebstahl und Laser ---------- */
  dieb: ['Haltet den Dieb!', 'He! Das ist meine Ware!', 'Finger weg vom Stand!'],
  laser: ['Nimm das Ding runter!', 'Ganz ruhig! Nicht schiessen!', 'Hilfe, da zielt jemand auf mich!'],
  /* ---------- Gespräch ---------- */
  hallo: {
    freundlich: ['Hallo! Schön, dich zu sehen.', 'Ah, hallo! Was führt dich her?', 'Hey! Ein freundliches Gesicht.'],
    neutral: ['Ja, bitte?', 'Hallo. Was gibt es?', 'Hm? Kann ich helfen?'],
    genervt: ['Was ist denn jetzt noch?', 'Du schon wieder. Was willst du?', 'Mach es kurz.'],
    sauer: ['Du traust dich was.', 'Lass mich bloss in Ruhe!', 'Hast du noch nicht genug?'],
    aengstlich: ['J-ja? Was willst du von mir?', 'Bitte, ich will keinen Ärger.'],
  },
  gruss: {
    freundlich: [
      'Dir auch einen schönen Tag!',
      'Immer eine Freude. Ich bin übrigens {name}.',
      'Guten Flug wünsche ich dir!',
      'Hallo, hallo! Heute ist ein guter Tag.',
    ],
    neutral: ['Hallo. Ich bin {name}.', 'Grüss dich.', 'Tag auch.', 'Oh, hallo. Nett, dass jemand grüsst.'],
    genervt: ['Ja, ja. Hallo.', 'Ein Gruss macht es auch nicht besser.', 'Hm. Tag.'],
    sauer: ['Spar dir das Hallo.', 'Erst Ärger machen und dann grüssen?'],
    aengstlich: ['H-hallo …', 'Ja, hallo. Darf ich jetzt gehen?'],
  },
  nochmal: ['Wir haben uns doch gerade gegrüsst.', 'Immer noch hallo.', 'Du bist aber höflich.'],
  verweigert: {
    genervt: ['Frag jemand anderen.', 'Dafür habe ich jetzt keine Nerven.', 'Nicht jetzt. Und nicht so.'],
    sauer: ['Dir sage ich gar nichts!', 'Von mir bekommst du nichts!', 'Verschwinde!'],
    aengstlich: ['I-ich weiss von nichts!', 'Bitte frag jemand anderen.'],
  },
  beleidigt: {
    genervt: ['Wie bitte?', 'Das nimmst du zurück!', 'Charmant wie ein kaputter Müllroboter.'],
    sauer: ['Was hast du gerade gesagt?!', 'Pass auf, was du sagst!', 'Noch ein Wort, und es knallt!'],
    aengstlich: ['Das war nicht nett …', 'W-warum sagst du so etwas?'],
    angriff: ['Jetzt bist du dran!', 'Das war ein Wort zu viel!', 'Dir zeig ich es!'],
    freundlich: ['Autsch. Ich dachte, wir mögen uns.', 'Das war unter der Gürtellinie.'],
    neutral: ['Na, dir hat wohl jemand das Frühstück geklaut.', 'Hm. Schlechte Laune?'],
  },
  beruhigt: {
    genervt: ['Schon gut. Kann ja mal passieren.', 'Na schön, vergessen wir es.', 'Entschuldigung angenommen.'],
    sauer: [
      'Hm. Na gut. Aber pass künftig besser auf.',
      'Du meinst es ernst, oder? Dann lassen wir es gut sein.',
      'Puh. Ich hab wohl auch überreagiert.',
    ],
    aengstlich: ['Oh. Du bist ja doch ganz nett.', 'P-puh. Danke. Du hast mir einen Schreck eingejagt.'],
    panisch: ['Wirklich? D-du tust mir nichts?', 'Okay … durchatmen. Danke.'],
    freundlich: ['Wofür denn? Alles gut!', 'Du musst dich doch nicht entschuldigen.'],
    neutral: ['Ist doch nichts passiert.', 'Alles in Ordnung, wirklich.'],
  },
  stur: {
    genervt: ['Das glaub ich dir noch nicht.', 'Schöne Worte. Mehr nicht.'],
    sauer: ['Spar dir das!', 'Eine Entschuldigung? Zu spät!', 'Mit Worten kommst du mir nicht davon!'],
    aengstlich: ['Das sagst du doch nur so!', 'B-bleib weg von mir!'],
    panisch: ['Geh weg! Geh weg!', 'Lass mich!'],
  },
  handel: {
    freundlich: ['Für dich mach ich einen guten Preis.', 'Schau dich um, Freundschaftspreis!'],
    neutral: ['Nur zu, alles frische Ware.', 'Schau dich in Ruhe um.'],
    genervt: ['Aber anfassen kostet extra.', 'Na gut. Heute ohne Rabatt.'],
  },
  tschuess: {
    freundlich: ['Bis bald!', 'Mach’s gut!', 'Guten Flug!'],
    neutral: ['Man sieht sich.', 'Tschüss.', 'Bis dann.'],
    genervt: ['Endlich.', 'Na dann.'],
    sauer: ['Verschwinde!'],
    aengstlich: ['P-puh …'],
  },
  weg: ['Dort drüben, siehst du? {ziel}.', '{ziel}? Da lang. Ich zeig es dir.', 'Ganz einfach: in diese Richtung. {ziel}.'],
  warten: ['Ich muss dann mal weiter.', 'Also, ich hab noch zu tun.'],
  auftrag_ja: ['Super! Ich verlass mich auf dich.', 'Danke! Das hilft mir sehr.', 'Du bist ein Schatz.'],
  auftrag_nein: ['Schade. Vielleicht ein andermal.', 'Kein Problem, ich frag jemand anderen.'],
  geschafft: ['Perfekt! Hier ist dein Lohn.', 'Auf dich ist Verlass. Danke!', 'Wunderbar! Das hast du dir verdient.'],
  paket: ['Für mich? Oh, darauf hab ich gewartet! Danke dir.', 'Ein Paket? Wie schön! Hier, für deine Mühe.'],
};

/* Tipps zum Spiel. Reihum, jede Person fängt woanders an */
export const TIPS = [
  'Mit dem Jetpack kommst du überall hin: zweimal springen, dann gedrückt halten.',
  'Drei Leute, drei Launen. Erst grüssen, dann fragen, das wirkt Wunder.',
  'Wenn jemand sauer ist: entschuldigen, bevor die Fäuste fliegen. Oder die Hände heben.',
  'Barren bringen viel mehr Münzen als rohes Erz. Eine Schmelze lohnt sich schnell.',
  'Deine Basis arbeitet auch, wenn du weg bist. Vergiss den Strom nicht!',
  'Händler machen Freunden bessere Preise. Freundlich sein zahlt sich aus.',
  'Zwei Förderbänder auf ein Lager sind besser als eine lange Drohnen-Strecke.',
  'Abends ist an der Bar am meisten los. Da hört man die besten Gerüchte.',
  'Beim Landen langsam sinken, unter vier Metern pro Sekunde. Und Fahrwerk raus!',
  'Leuchtsaft und Kristalle findest du nachts am leichtesten. Die strahlen im Dunkeln.',
  'Module machen eine Maschine schneller oder ergiebiger. Schau im Bau-Menü unter Ausbauen.',
  'Wer in Lava landet, hat meistens auch zu wenig gegessen. Halt Abstand von dem Zeug.',
  'An der Bar gibt es Kometenlimo. Danach fühlst du dich wie neu.',
  'Auf Asteroiden wiegst du fast nichts. Ein Sprung, und du bist über alle Berge.',
];
/* Gerüchte ohne festen Bezug; dazu kommen welche über die Umgebung (player/social.js) */
export const RUMOURS = [
  'In den alten Ruinen soll nachts jemand singen. Dabei wohnt dort seit tausend Jahren niemand.',
  'Der Kurierdienst sucht noch immer die Libelle. Oder hat sie schon jemand gefunden?',
  'Mein Cousin schwört, er habe einen Kometen lachen hören.',
  'Die Korrun essen angeblich Steine. Ich hab einen gefragt. Er sagt: nur sonntags.',
  'Auf Luna wird gebaut. Gross, mit Kuppeln und Lichtern. Ich will da unbedingt hin.',
  'Irgendwo da draussen fliegt ein Frachter ohne Mannschaft. Voll beladen!',
  'Die Barkeeperin mischt etwas in die Limo. Ich glaube, es ist Liebe.',
  'Letzte Woche hat hier jemand einen Laser gezogen. Die Space Police war schneller da als der Schreck vorbei.',
];
/* Beleidigungen des Spielers (jugendfrei) und was er sonst sagt */
export const MINE = {
  gruss: ['Hallo!', 'Guten Tag!', 'Hey, alles klar?', 'Grüss dich!'],
  beleidigen: [
    'Du Weltraum-Banane!',
    'Du fliegst wie ein nasser Sack!',
    'Dein Helm sitzt schief. Und der Rest auch.',
    'Mein Staubsauger hat mehr Charme.',
    'Du Asteroidenkopf!',
    'Riecht es hier nach altem Raumanzug, oder bist du das?',
  ],
  beruhigen: [
    'Tut mir leid, das wollte ich nicht.',
    'Ganz ruhig. War keine Absicht.',
    'Entschuldigung! Kommt nicht wieder vor.',
    'Friede? Ich meine es ernst.',
  ],
  tipp: ['Hast du einen Tipp für mich?'],
  geruecht: ['Was erzählt man sich so?'],
  weg: ['Wo finde ich das: {ziel}?'],
};
