# DigoSky – Stil-Regeln

Diese Regeln gelten für alle Modelle im Spiel: Schiffe, Gebäude, Geräte, Möbel und Fahrzeuge.
Ziel: **realistisch und hochwertig**, wie aus einem fertigen Spiel – nichts wirkt eckig, kahl,
spielzeughaft oder unfertig. Der UI-Stil steht in Abschnitt 9.

## 1. Werkzeuge

- **Formen** nur aus `js/render/shapes.js`: `roundedBox`, `capsule`, `softCylinder`, `lathe`, `dome`,
  `extrude` (Umriss mit Fase), `roundRect`, `arch`, `tube`, `ring`, `organicRock`.
- **Materialien** nur aus `js/render/materials.js` (`MAT.paint`, `metal`, `dark`, `rubber`, `glass`,
  `fabric`, `ceramic`, `wood`, `stone`, `concrete`, `moss`, `plant`, `glow`). Sie sind zwischengespeichert:
  gleiche Farbe = gleiches Material = weniger Shader.
- Eigene Materialien bekommen `surface(mat, …)` (Rauschen, Abnutzung, helle Kanten, Schmutz) – nie
  eine nackte, gleichmässige Fläche.
- Fertige Modelle liegen in `js/models/`. Ruhende Modelle werden mit `bake()` pro Material zu wenigen
  Meshes zusammengefügt; nur bewegte Teile (Fahrwerk, Düsen-Leuchten) bleiben einzeln.

## 2. Proportionen und Masse

- 1 Einheit = 1 Meter. Figur 1,8 m, Türen 2,0 × 1,0 m, Geländer 1,0 m, Stufen 0,15–0,22 m hoch.
- Modelle stehen mit dem Boden bei y = 0, „vorn“ ist +Z (Schiffe: Nase nach −Z wie die Kamera).
- **Grosse Formen zuerst:** ein klarer Grundkörper (Rumpf, Bogenhalle, Kiste), dann mittlere Teile
  (Rippen, Gondeln, Rahmen), dann kleine Details (Griffe, Lichter, Schilder). Verhältnis grob 1 : 3 : 9 –
  wenige grosse, einige mittlere, viele kleine.
- Silhouette muss auf 50 m erkennbar sein. Details, die auf 10 m nicht mehr zu sehen sind, weglassen.

## 3. Rundungen

- **Keine harte Kante ohne Fase.** Faustregel für den Kantenradius: 3–8 % der kleinsten Seite
  (Kiste 0,9 m → 0,05–0,07 m; Hauswand → 0,1–0,15 m; Griffe und Rohre sind ganz rund).
- Rümpfe und Tanks als Drehkörper (`lathe`, `capsule`) mit weichem Profil, nie als Box.
- Flache Teile (Flügel, Flossen, Rahmen) mit `extrude` und Fase, mindestens 0,1 m dick.
- Übergänge mit Ringen, Bändern oder Fugen betonen – das macht Formen lesbar.

## 4. Farben

- **Grundfarben:** gebrochenes Weiss (`#dfe3e8`, `#e4e6e3`) für Hüllen, Anthrazit (`#3a434d`) für
  Rahmen, Fugen und Technik, gebürstetes Metall für Gelenke, Rohre und Ecken.
- **Akzent:** DigoSky-Orange `#ff7a2f` – sparsam, höchstens ca. 10 % der Fläche (Bänder, Spitzen,
  Markierungen). Zweitakzente gedämpft (Olivgrün `#4f6b5a`, Rostrot `#b8572a`, Graublau `#5a6470`).
- Keine reinen, gesättigten Farben auf grossen Flächen. Kein reines Schwarz, kein reines Weiss.
- **Lichter:** warm (`#ffd49a`) für bewohnte Räume und Lampen, kühles Blau für Bildschirme, Rot/Grün
  nur für Positions- und Statuslichter. Leuchtflächen mit `MAT.glow`, nicht mit PointLights.

## 5. Materialien

| Teil | Material | Hinweise |
| --- | --- | --- |
| Hülle, Wände | `paint` | Abnutzung 0,6–1,2; Kanten werden heller und metallisch |
| Rahmen, Sockel, Technik | `dark` | dunkel, etwas glänzender |
| Gelenke, Rohre, Ecken | `metal` | gebürstet, hohe Metallik |
| Füsse, Dichtungen | `rubber` | matt |
| Fenster, Kanzeln | `glass` | durchsichtig, wirft keinen Schatten; dahinter warmes Licht oder dunkle Fläche |
| Fundamente | `concrete` | grob, mit Flecken |
| Natur-Stein | `stone` + Moos | Moos immer von oben |

- Abnutzung dort, wo Hände und Wetter hinkommen: Kanten, Griffe, untere Bereiche (Schmutz).
- Texturen ohne sichtbare Kacheln: Muster kommen aus Rauschen im Objekt-Raum oder Würfelprojektion.

## 6. Detaildichte

- Jede grössere Fläche (> 2 m²) bekommt mindestens ein Detail: Rippe, Band, Klappe, Fenster, Schild.
- Funktion zeigen: Wo ein Gerät Strom braucht, führt ein Kabel hin; Türen haben Griff, Rahmen, Licht
  und Bedienfeld; Kisten haben Ecken, Griffe und ein Beschriftungsfeld.
- Dinge stehen nicht allein: Gebäude haben Sockel, Stufen, Kisten, Lampen in der Nähe.
- Gruppen sind leicht gedreht und versetzt, nie im exakten Raster.

## 7. Leistung

- Ruhende Modelle backen (`bake`): ein Gebäude = eine Handvoll Zeichenaufrufe.
- Kleine Leuchtteile und Glas werfen keinen Schatten (`castShadow = false`).
- Segmente nur so fein wie nötig: Kanten-Rundungen 3 Segmente, Drehkörper 24–40.

## 8. Prüfen

- Jede sichtbare Änderung mit Screenshot aus 3 m, 15 m und 50 m prüfen: Wirkt es rund, ruhig,
  hochwertig? Gibt es schwebende Teile, Lücken oder flackernde Flächen?
- Vergleich mit dem Aussenposten am Startpunkt (Wohnmodul, Kisten, Terminal) und dem Schiff „Libelle“ –
  sie sind die Referenz für den Modellstil.

## 9. UI (Menüs, Fenster, HUD)

Stil in `css/style.css`, alle Farben und Masse als Variablen in `:root`.

- **Grundidee:** wenige, klare Elemente mit viel Luft; die Welt bleibt sichtbar. Wichtiges ist gross,
  Nebensächliches klein und gedämpft.
- **Schrift:** runde, gut lesbare Sans-Serif **Nunito** (variabel, liegt unter `fonts/`, Lizenz OFL in `fonts/OFL.txt`; nichts vom CDN laden).
  Titel 26–44 px fett, Knöpfe 16–18 px fett, Text 15 px, Nebentext 12–13 px. Gruppentitel in
  Versalien mit Sperrung in Orange.
- **Farben:** Text `#f6f4ee`, Nebentext `#b9c8d4`, Akzent Orange `#ff8a3d` (nur für den Hauptknopf,
  aktive Regler, Schalter und Gruppentitel), Fokus/Auswahl Hellblau `#7fd4ff`, Warnung `#ff7a6a`.
- **Panels:** dunkles Glas (`.glass`): halbtransparent, unscharfer Hintergrund, 1 px helle Kante,
  weicher Schatten, Radius 22 px. Innere Gruppen (`.group`) mit Radius 14 px und kaum sichtbarem Rand.
- **Knöpfe** (`.btn`): Symbol links, Text, optional Unterzeile (`small`) und Etikett (`.tag`).
  Genau **ein** Hauptknopf (`.primary`, orange) pro Fenster. Fokus = hellblauer Ring und leichtes
  Verschieben nach rechts. Gefährliche Aktionen fragen ohne Browser-Dialog nach (`confirmTwice`).
- **Bedienelemente:** Segment-Auswahl (`.seg`) für wenige feste Stufen, Schieberegler mit oranger
  Füllung, Schalter (`input.switch`) statt Häkchen.
- **Symbole:** eigene SVG-Symbole in `index.html` (`<symbol id="i-…">`), Linienstil, 24 × 24,
  Strichstärke 2, runde Enden. Einbinden mit `<svg class="ic"><use href="#i-…"/></svg>`.
- **Bewegung:** Fenster gleiten in 0,35–0,4 s weich hoch, Menüknöpfe nacheinander von links;
  Hover/Fokus 0,18 s. Bei „Bewegung reduzieren“ im System ist alles ohne Animation.
- **Bedienung:** Alles mit Maus, Tastatur (Tab/Enter/Esc) und Gamepad (Steuerkreuz/Stick, A, B).
  Esc bzw. B schliesst immer das oberste Fenster (`js/ui/screens.js`). Unterfenster ersetzen das
  Fenster dahinter, es ist immer nur eines sichtbar. Tastenhilfen zeigen das zuletzt benutzte Gerät.
- **Hauptmenü:** Marke und Knöpfe links über einem weichen dunklen Verlauf, rechts die bewegte Szene
  (Aussenposten mit Schiff, langsame Kamerafahrt). Fusszeile mit Version und Tastenhilfe.
- **Ladebildschirm** (`#boot`, `js/ui/boot.js`): dunkler Sternenhimmel, Marke in der Mitte, ein Satz („Lade Spiel …“)
  und ein schmaler oranger Balken. Er bleibt, bis das Gelände hinter dem Menü steht. Startet das Spiel nicht,
  steht dort eine Meldung in ganzen Sätzen mit dem Knopf „Neu laden“ – nie ein leeres oder halbes Bild.
- **Texte in Missionen:** kurz und gesprochen. Ein Funkspruch hat höchstens zwei, drei Sätze, die Missionskarte einen
  klaren Auftrag („Was tun, womit, wo“). Keine Textwände, keine Erklärfenster.
- **Funk** (`js/ui/radio.js`): kleine Glas-Karte rechts unten mit Porträt, der Text wird getippt; das Spiel läuft weiter.
- **Gespräche** (`js/ui/talk.js`): breites Fenster am unteren Rand mit grossem Porträt, höchstens drei Antworten. Die Szene
  dahinter bleibt sichtbar, das Spiel steht still.
- **Porträts** (`js/ui/portraits.js`): eigenes SVG mit weichen Verläufen und Streiflicht, 96 × 96, bewegter Mund bzw. Welle
  beim Sprechen. Keine Fotos, keine fremden Vorlagen.
- **Gesprächsrad** (`js/ui/wheel.js`, mit [E] bei Leuten): Ring mit höchstens acht Feldern rechts neben der Person, die Welt
  bleibt sichtbar und läuft weiter. Jedes Feld hat ein Symbol und ein Wort, die Mitte erklärt es in höchstens einer Zeile.
  Was gerade nicht geht, bleibt grau an seinem Platz und nennt den Grund. Die Plätze der Felder wechseln nie. Darüber stehen
  Name, Volk, Beruf und Stimmung (Gesicht, Wort, Farbe, Balken).
- **Sprechblasen** (`js/ui/bubbles.js`): oben klein und kursiv die Fantasiesprache, darunter die Übersetzung in höchstens zwei
  kurzen Sätzen. Farbe und Gesicht zeigen die Stimmung, ein leuchtendes D-Phone einen Anruf. Höchstens fünf gleichzeitig,
  Gemurmel anderer nur als leise fremde Worte.

## 10. Figuren (NPCs)

- **Stil:** realistisch mit freundlichen Zügen: natürliche Proportionen, echte Hautfarben, Poren, Stofffalten, Gewebe,
  Leder; dazu etwas grössere Augen und klare Gesichter. Keine Klötze, keine Puppen, keine leeren Blicke.
- **Völker** (`js/models/npc/species.js`), alle eigene Erfindungen: Menschen, Nerai (Wasser, Kiemenfächer), Korrun (klein,
  breit, Steinhaut), Aviren (gross, Federn, Schnabel), Fennu (klein, Fell, grosse Ohren), Lumari (Kopfranken, die leuchten).
  Jedes Volk muss man schon am Umriss erkennen.
- **Berufe** (`js/models/npc/jobs.js`) erkennt man von weitem an Farbe, Umriss und Gerät:
  - Space Police: dunkelblau, Schutzweste, leuchtender Streifen, Helm oder Schirmmütze
  - Pilot: braune Lederjacke, Halstuch, weisse Mütze
  - Bordpersonal: blaue Uniform mit Gold, Schiffchen, weisse Handschuhe
  - Barkeeper: Weste, Fliege, lange Schürze, Glas
  - Händler: langer farbiger Mantel mit heller Borte, Schärpe, Rucksack
  - Arbeiter: Warnweste mit Reflexstreifen, Schutzhelm, Werkzeuggürtel
  - Türsteher: schwarzer Anzug, Sonnenbrille, Hände vorn gefaltet
  - Tanz: glitzerndes Bühnenkostüm, Federschmuck
  - Wache: Brustpanzer, Umhang, Leuchtstab, Helm mit Lichtband
  - Zivil: Pullover, Jacke, Kleid, Mantel und mehr in vielen Farben, mit Tasche, Kopfhörer oder D-Phone
- **Kleidung** ist immer jugendfrei und passt zum Beruf. Alle NPCs sind erwachsen.
- **Bewegungen** (`js/npc/moves.js`): Jede Person hat ihre eigene Art (Haltung, Schrittlänge, Schwung) aus dem Seed. Füsse
  bleiben beim Stehen und Gehen am Boden, Übergänge sind immer weich (`motion.js`), nichts springt. Neue Bewegungen sind
  Grund-Bewegungen (`CLIPS`, ganzer Körper) oder Teil-Bewegungen (`OVERLAYS`, z. B. nur Arme) und nutzen `legTo`/`armTo`.
- **Detailstufen:** nah volles Modell, mittel und fern je ein gemeinsamer Zeichenaufruf (`detail.js`, `js/npc/batch.js`). Beim
  Überblenden dürfen sich Umriss, Farben und Haltung nicht sichtbar ändern.
- **Tagesablauf** (`js/npc/day.js`): Morgens, tagsüber, abends und nachts sieht ein Ort anders aus. Jede Person hat einen
  Lebenslauf (Pläne mit Uhrzeiten), ein eigenes Bett oder ein Zuhause hinter einer Tür. Niemand taucht aus dem Nichts auf:
  Leute kommen und gehen durch Aufzug, Schleuse oder Wohntrakt.
- **Plätze** (`js/npc/places.js`): Alles, was Leute tun, hat einen Platz (Hocker, Tisch, Bank, Stand, Bett …), und jeder Platz
  gehört höchstens einer Person. Neue Orte bekommen mehr Plätze als Leute, Gehwege mit Bodenmarkierung und mindestens
  1,2 m Durchgang, damit sich zwei Leute ausweichen können. Schlafende liegen angezogen unter der Decke, jede Person im eigenen Bett.
- **Stimmung und Reaktionen** (`js/npc/mind.js`, `react.js`): freundlich, neutral, genervt, sauer, ängstlich, panisch. Man muss
  sie an der Haltung sehen (verschränkte Arme, Hände in den Hüften, erhobene Hände), nicht nur lesen. Jede Reaktion hat einen
  Ausweg: entschuldigen, Hände heben oder weggehen. Beleidigungen und Schimpfen sind jugendfrei und eher komisch.
- **Sprachen** (`js/npc/names.js`): Jedes Volk hat eigene Silben, Namen und eine eigene Stimme. Derselbe Satz klingt in
  derselben Sprache immer gleich. Neue Sätze kommen in `js/npc/lines.js`: kurz, gesprochen, je Anlass mehrere zur Auswahl.
- **D-Phone:** helles Gehäuse, leuchtender Rand, hinten ein leuchtender Ring. So erkennt man auch von hinten, wer telefoniert.
- **Technik:** eine Figur = ein Netz = ein Zeichenaufruf; alle teilen sich ein Material. Teile werden in kleinen Schritten
  gebaut (`Mold.todo`), damit nichts ruckelt. Neue Kleidung und Geräte kommen ins
  gleiche Netz (`Mold`), nie als eigenes Mesh. Aussehen kommt immer aus dem Seed (`js/npc/cast.js`).
- **Prüfen:** F3, dann F9: Aus 10 m Entfernung müssen alle Berufe erkennbar sein, und keine zwei Leute dürfen gleich aussehen.
  Nochmals F9 zeigt 100 Leute; die F3-Anzeige nennt nah + mittel + fern und die Rechenzeit je Bild.

## 11. Schiffe und Verkehr

- **Baukasten** (`js/models/ships/kit.js`): Ein Schiff ist ein einziges Netz aus weichen Bauteilen (`body()` aus Querschnitten,
  Flügel, Triebwerke, Fahrwerk, Lichter). Farbe, Lack, Metall und Muster stehen in den Ecken, alle Schiffe teilen sich ein
  Material. Neue Schiffe bekommen keine eigenen Meshes, Texturen oder Lampen.
- **Typen** muss man am Umriss erkennen, auch weit weg und nachts:
  - Jäger: schmal, Doppelleitwerk, zwei Triebwerke
  - Shuttle: gedrungen, grosse Frontscheibe, Fensterreihe
  - Frachter: lang, bunte Container in der Mitte
  - Space Police: weiss-blau mit Karoband und Lichtbalken
  - Luxusjacht: lang und weiss, viele Fenster, goldene Linien, Ringleitwerk
  - Bergbauschiff: gelb-orange, Greifarme, Bohrstrahl, Erzmulde
  - Gleiter: schweben tief über Land, Lastengleiter tragen Kisten
- **Lackierung, Name und Pilot** kommen aus dem Seed (`js/traffic/fleet.js`). Gleicher Seed = gleiches Schiff.
- **Lichter:** links rot, rechts grün, hinten weiss, dazu Blitzlicht und Landescheinwerfer. Blaulicht nur bei der Space Police.
- **Flug:** Schiffe legen sich in Kurven, bremsen vor der Landung, fahren das Fahrwerk aus und weichen dem Spieler aus. Nichts
  taucht in Sichtweite auf: Schiffe kommen aus der Ferne, aus einem Sprung oder von einem Landefeld.
- **Funk:** links das Bild der Pilotin mit Text, rechts das Gesprächsrad. Sprüche kurz halten, Schimpfen bleibt jugendfrei.
- **Detailstufen:** nah volles Modell (Umkreis etwa 12 × Schiffsradius + 40 m), dann einfaches Modell, dann Lichtpunkt.
- **Prüfen:** Frachtdeck einer Raumstation, Himmel bei Tag und Nacht, Orbit und ein Aussenposten auf einem Asteroiden. Die
  F3-Anzeige nennt nah, mittel, Punkte und die Rechenzeit je Bild.

## 12. Natur (Gras, Boden, Bäume, Wolken)

- **Nie grell:** Halme sind höchstens etwa 1,4-mal so hell wie der Boden darunter und etwas gelblicher. Boden und
  Gras bekommen dieselbe Biom-Farbe und denselben Wiesen-Ton (`shape.meadow`, −1 saftig … +1 trocken), sonst
  steht das Gras wie ein Teppich auf dem Boden.
- **Nie einfarbig:** Flächen haben Flecken in mehreren Massstäben (ganzer Hang, rund 100 m, rund 20 m) und Tupfen
  im Boden bis in die Ferne. Ein glatter, gleichmässig grüner Hang wirkt wie Kunstrasen.
- **Halme:** schmal, erst im oberen Drittel spitz, verschieden lang und gebogen; dazwischen dürre Halme und
  einzelne Rispen. Büschel haben keinen festen Rand. Ferne Halme macht der Shader breiter (`aBlade`).
- **Licht:** Pflanzenteile mit der Normale „nach oben“ (`geo()` in `js/world/grass.js`) brauchen `upLit`. Sonst
  dreht three.js die Normale auf der Rückseite um und die Hälfte der Halme ist schwarz.
- **Prüfen:** aus 3 m, 15 m und 50 m, auf der Erde und auf einer fremden Welt. Der Rand der Gras-Fläche darf nicht
  als Linie oder Farbwechsel zu sehen sein.
- **Bäume:** Eine Krone besteht aus vielen Laubballen an sichtbaren Ästen, nie aus einer Kugel. Kein fester Kern im
  Laub (man sieht ihn als dunkle Kugel); die Mitte füllen dunklere Blatt-Karten. Blätter sind 10 bis 20 cm gross.
  Helligkeit je Ecke: innen und unten dunkel, aussen und oben hell.
- **Licht im Laub:** Blatt-Karten brauchen `leafLight()` (`js/render/foliage.js`): beide Seiten gleich hell, Schatten in
  der Krone nie schwarz, Laub leuchtet gegen die Sonne. Nahe und ferne Stufe nebeneinander vergleichen, sie müssen in
  Umriss und Farbe passen.
- **Wolken:** weich und voll, ohne Muster. Wer am Strahl-Marsch etwas ändert, prüft Wolken in mittlerer Entfernung,
  am Horizont und von oben: Dort zeigen sich Streifen zuerst.
