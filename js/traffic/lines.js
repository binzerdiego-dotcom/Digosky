/* Was Piloten über Funk sagen (Prompt 21). Aufbau wie js/npc/lines.js: je Anlass eine Liste oder Listen nach Stimmung.
   {ziel}, {start}, {schiff}, {name}, {ort}, {preis} werden ersetzt. Schimpfen bleibt albern, nie böse. */
export const CALLS = {
  hallo: {
    freundlich: ['Na, wen haben wir denn da? Hallo, Libelle!', 'Schön, dich wieder zu hören!', '{schiff} hört. Für dich immer gern.'],
    neutral: ['{schiff} hört. Was gibt es?', 'Hier {name} auf der {schiff}. Sprich.', 'Ja? {schiff} auf Empfang.', 'Verbindung steht. Wer funkt da?'],
    genervt: ['Was denn? Ich fliege hier.', '{schiff} hört. Fass dich kurz.', 'Wenn es sein muss …'],
    sauer: ['Du schon wieder! Was willst du?', 'Kanal frei machen, aber schnell!'],
    aengstlich: ['Ja … hallo? Du tust mir doch nichts?', 'Bitte bleib auf Abstand, ja?'],
    panisch: ['Lass mich in Ruhe!', 'Hilfe! Die Libelle ist wieder da!'],
  },
  streife: ['Space Police, {schiff}. Alles in Ordnung bei dir?', '{schiff} hört. Bitte sachlich bleiben.', 'Hier {name}, Space Police. Was liegt an?'],
  gruss: {
    freundlich: ['Guten Flug! Und grüss die Sterne von mir.', 'Dir auch ruhige Bahnen!', 'Immer eine Freude. Wackel mal mit den Flügeln!'],
    neutral: ['Danke, dir auch guten Flug.', 'Grüsse zurück von der {schiff}!', 'Klare Sicht und volle Tanks!', 'Freundlich hier draussen. Das hört man gern.'],
    genervt: ['Jaja. Hallo.', 'Schön. War es das?'],
    sauer: ['Ein Hallo macht das nicht wieder gut.', 'Spar dir das.'],
    aengstlich: ['Oh. Hallo. Das klingt schon netter.', 'Danke … das beruhigt mich.'],
    panisch: ['Abstand! Erst Abstand, dann Hallo!'],
  },
  nochmal: ['Das sagtest du schon.', 'Hallo, die Zweite!', 'Du bist ja gesprächig.'],
  route: ['Wir kommen von {start} und wollen nach {ziel}.', '{start} nach {ziel}, wie jede Woche.', 'Kurs {ziel}. Abgeflogen in {start}, pünktlich auf die Minute.', 'Von {start} nach {ziel}. Wenn die Triebwerke mitspielen.'],
  rundflug: ['Heute nur eine Runde um {start}. Zum Durchatmen.', 'Rundflug über {start}. Die Aussicht kostet nichts!'],
  fracht: {
    frachter: ['Vierundzwanzig Container, und in jedem etwas anderes. Frag nicht nach dem siebten.', 'Barren, Bauteile, Glas. Und irgendwo mein Butterbrot.', 'Schwere Ladung. Darum bremse ich auch nicht für Kurven.'],
    shuttle: ['Zwölf Fahrgäste und ein Kaktus mit eigenem Sitzplatz.', 'Pendler. Die meisten schlafen schon.', 'Post, Proviant und zwei Hochzeitsgäste, die zu spät dran sind.'],
    jacht: ['Fracht? Ich bitte dich. Nur Gäste und gutes Essen.', 'Ein paar Kisten Delikatessen. Rein privat, versteht sich.'],
    bergbau: ['Der Bauch ist voll Erz. Klappert wie eine Schublade.', 'Eisen, Kupfer, ein bisschen Glitzer. Harte Arbeit!', 'Alles aus dem Gürtel. Frisch geschnitten.'],
    jaeger: ['Fracht? Hier passt kaum mein Helm rein.', 'Nur ich, zwei Triebwerke und zu viel Kaffee.'],
    polizei: ['Handschellen, Protokolle, Kekse. Mehr darf ich nicht sagen.', 'Dienstgeheimnis.'],
    gleiter: ['Den Wocheneinkauf.', 'Zwei Kinder auf der Rückbank. Bitte leise.'],
    lastgleiter: ['Eine Palette, dann Pause.', 'Kisten rauf, Kisten runter.'],
  },
  lage: [
    'An den Stationen gilt: erst die Leitlichter, dann der Mut.', 'Wer im Orbit überholt, blinkt mit den Steuerdüsen. Macht nur keiner.', 'Über den Wolken ist es ruhiger. Unten fliegen die Gleiter kreuz und quer.',
    'Die Streife dreht jede Runde gleich. Man kann die Uhr danach stellen.', 'Halte Abstand zu Frachtern. Die bremsen erst, wenn sie schon da sind.', 'Bergbauschiffe kaufen gern Proviant. Da draussen gibt es keinen Kiosk.',
    'Mit gutem Benehmen gibt es am Funk bessere Preise.', 'Am Frachtdeck ist immer ein Feld in Bewegung. Lande lieber auf dem grossen.', 'Aus dem Sprung kommen alle zu schnell. Schau hinter dich.',
  ],
  verweigert: { genervt: ['Dafür habe ich jetzt keine Geduld.', 'Frag jemand anderen.'], sauer: ['Von mir erfährst du nichts.', 'Vergiss es!'], aengstlich: ['Das … das sage ich lieber nicht.'], panisch: ['Ich lege jetzt auf!'] },
  handel: { freundlich: ['Für dich mache ich die Luke gern auf.', 'Ich schicke eine Drohne rüber. Such dir was aus!'], neutral: ['Handel? Immer. Die Drohne ist unterwegs.', 'Schau, was du brauchst. Bezahlt wird sofort.'], genervt: ['Meinetwegen. Aber heute ohne Rabatt.'] },
  beleidigt: {
    freundlich: ['Wie bitte? Ich dachte, wir verstehen uns.', 'Autsch. Schlechten Tag gehabt?'],
    neutral: ['Sag das noch mal, und ich vergesse meine Manieren.', 'Nette Art hast du. Nicht.', 'Hast du zu wenig Sauerstoff?'],
    genervt: ['Pass auf, was du in den Äther rufst!', 'Noch ein Wort …', 'Das merke ich mir, Libelle.'],
    sauer: ['Jetzt reicht es aber!', 'Du bettelst ja darum!'],
    aengstlich: ['Warum bist du so gemein?', 'Bitte, ich will nur nach {ziel}.'],
    panisch: ['Notruf! Notruf!'],
  },
  verwarnt: ['Beamte beleidigt man nicht. Letzte Warnung.', 'Das kommt ins Protokoll. Noch so ein Spruch und es wird teuer.'],
  strafe: ['So. Das macht {preis} Münzen Ordnungsgeld. Und ich begleite dich ein Stück.', 'Ordnungsgeld, {preis} Münzen. Blaulicht gibt es gratis dazu.'],
  strafeArm: ['Kein Geld für das Ordnungsgeld? Dann fliege ich eben neben dir her, bis du dich benimmst.'],
  streng: ['Schön langsam. Ich bin direkt neben dir.', 'Du blinkst nicht einmal. Unglaublich.', 'Weiter so gerade fliegen. Geht doch.'],
  entlassen: ['In Ordnung. Benimm dich, dann sehen wir uns nicht wieder.'],
  drohen: ['Dir zeige ich, wie man fliegt!', 'Festhalten! Jetzt wird es eng!', 'Mal sehen, wie gut deine Nerven sind!'],
  vorbei: ['Na? Haare noch da?', 'Das war knapp, was? Und gleich noch mal!', 'Ha! Hast du geblinzelt?'],
  genug: ['So. Das hat gutgetan. Man fliegt sich!', 'Lektion beendet. Guten Flug, Grossmaul!'],
  flucht: ['Mir reicht es, ich bin weg!', 'In dieser Gesellschaft fliege ich nicht. Adieu!', 'Sprungantrieb! Schnell!'],
  beruhigt: { sauer: ['Hmpf. Na gut. Schwamm drüber.', 'Entschuldigung angenommen. Dieses eine Mal.'], genervt: ['Schon gut. War ein langer Flug.', 'Na also, geht doch.'], neutral: ['Alles gut hier.', 'Wofür? Ist doch nichts passiert.'], freundlich: ['Ach was, wir sind doch Freunde.'], aengstlich: ['Puh. Danke. Mein Herz!', 'Wirklich? Dann ist es ja gut.'], panisch: ['Ehrlich? Kein Trick? … Na gut.'] },
  stur: { sauer: ['So leicht kommst du mir nicht davon.', 'Das hättest du dir vorher überlegen sollen.'], genervt: ['Mhm. Klar.'], aengstlich: ['Ich glaube dir kein Wort.'], panisch: ['Nein, nein, nein!'] },
  tschuess: { freundlich: ['Bis bald, und komm heil an!', 'Pass auf dich auf da draussen!'], neutral: ['{schiff}, Ende.', 'Guten Flug. Ende.', 'Dann zurück auf Kurs. Ende.'], genervt: ['Endlich. Ende.'], sauer: ['Und tschüss!'], aengstlich: ['Dann … tschüss.'], panisch: ['Weg hier!'] },
  still: ['Noch da? Ich muss weiter. Ende.', 'Hallo? … Na dann. Ende.'],
  // ungefragt, im Vorbeiflug
  knapp: ['He! Augen auf im Raumverkehr!', 'Das war knapp! Wo hast du fliegen gelernt?', 'Abstand, Libelle! Abstand!'],
  gerammt: ['Mein Lack! Hast du Tomaten auf den Scheiben?', 'Aua! Das melde ich der Versicherung!', 'Sag mal, geht es noch?!'],
  besetzt: ['Hallo da unten? Ich würde hier gern landen!', 'Könntest du bitte vom Landefeld gehen? Danke!'],
  zufall: ['Grüsse von der {schiff}. Schöner Tag zum Fliegen!', '{schiff} an alle: Freie Bahn Richtung {ziel}.', 'Schickes Schiff, Libelle!'],
};
/* Leitstand einer Station beim Anflug */
export const TOWER = [
  'Leitstand {ort} an Libelle: Das grosse Landefeld ist frei. Willkommen!', 'Hier {ort}. Wir haben dich auf dem Schirm. Achte auf den Verkehr am Frachtdeck.', '{ort} an Libelle: Kein Gegenverkehr auf deiner Bahn. Guten Anflug!',
];
/* Was man selbst sagt */
export const MINE_SHIP = {
  gruss: ['Libelle an {schiff}: Guten Flug!', 'Hallo, {schiff}! Schönes Schiff.', 'Grüsse aus dem Cockpit der Libelle!'],
  provozieren: ['Deine Kiste fliegt ja rückwärts!', 'Hast du das Ding im Museum geklaut?', 'Mein Toaster hat mehr Schub!', 'Fährst du oder parkst du?', 'Vorsicht, dir fällt gleich ein Flügel ab!', 'Landest du heute noch, oder erst nächstes Jahr?'],
  beruhigen: ['Entschuldigung, {schiff}. Das war daneben.', 'Tut mir leid. Friede?', 'War nicht so gemeint. Ehrlich.'],
  route: ['Woher und wohin?'], fracht: ['Was habt ihr geladen?'], lage: ['Wie ist die Lage hier draussen?'],
};
