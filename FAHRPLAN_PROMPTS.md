# DigoSky – Fahrplan zum Neustart („Next Level“)

Dieser Fahrplan zerlegt den kompletten Umbau von DigoSky in Prompts. Jeder Prompt ist so gross, dass er in **einem Chat** sauber fertig werden kann. Grosse Themen sind in Teile aufgeteilt (z. B. 05a, 05b, 05c).

**So benutzt du ihn:** Starte einen neuen Chat im Projektordner und schreib einfach:

> **Mach weiter am Fahrplan**

Ich schaue dann unten unter **Fortschritt** nach und mache beim ersten Prompt weiter, der noch nicht fertig ist. Du kannst auch Wünsche dazuschreiben („Mach weiter am Fahrplan, aber die Bäume sollen grösser sein“) oder einen bestimmten Prompt verlangen („Mach Prompt 09a“).

---

## Leitbild (gilt für JEDEN Prompt)

### 1. Design zuerst

Das Design ist eines der wichtigsten Ziele. Alles soll **übersichtlich, schön und wie aus einem echten, fertigen Spiel** aussehen. Die Stil-Vorlage ist `docs/stil/vorlage_01.png`.

**Was den Stil der Vorlage ausmacht** (gilt für Planeten, Städte, Schiffe, Figuren, Innenräume und UI):
- **Stilisiert und malerisch**, nicht fotorealistisch und nicht „Low Poly“. Formen sind leicht übertrieben, rund und weich, mit vielen Details.
- **Satte, warme, harmonische Farben:** leuchtendes Grün, warmes Gelb/Orange bei Blumen, klares Himmelsblau. Jeder Planet hat seine eigene Palette, aber immer harmonisch abgestimmt.
- **Weiches, warmes Sonnenlicht** mit leichtem Glühen (Bloom), sanftes Gegenlicht an Kanten (Rim Light).
- **Weiche, farbige Schatten:** Schatten sind bläulich oder grünlich getönt, nie schwarz, mit weichem Rand.
- **Starke Luftperspektive:** Ferne Dinge werden heller, blauer und dunstiger. Dadurch wirkt alles tief und weit.
- **Dichte, lebendige Natur:** dichtes Gras, das sich im Wind wiegt, Blumen in Gruppen, Büsche, Moos und Ranken auf Felsen und Ruinen.
- **Runde, bemooste Felsen** mit sanften Formen, keine scharfen Kanten.
- **Fluffige Wolken** mit weichem Volumen am blauen Himmel.
- **Ruhige Tiefenschärfe:** Ferne Teile dürfen leicht weich werden.
- **Geschichte in der Welt:** Ruinen, Türme, alte Wege, überwachsen von Pflanzen.

**Regeln für die Arbeit:**
- Nach jeder sichtbaren Änderung einen Screenshot machen und mit der Vorlage vergleichen. Passt es nicht, nachbessern, bevor der Prompt als fertig gilt.
- Nichts darf eckig, kahl, grau oder unfertig wirken. Leere Flächen bekommen Leben (Pflanzen, Details, Licht).
- Die UI ist übersichtlich: wenige, klare Elemente, abgerundet, halbtransparent, gut lesbar, mit sanften Animationen.
- Weitere Vorlagen von Diego kommen als `docs/stil/vorlage_02.png` usw. dazu und gelten genauso.

### 2. Das Spiel

**DigoSky ist ein Paralleluniversum zu unserem.** Bekannte Namen dürfen anklingen (eine „Erde“, ein Mond mit Luna City, eine Sonne), aber alles ist anders, fantasievoller und lebendiger. Gefühl: weites, farbenfrohes Sci-Fi-Abenteuer mit Basisbau, Städten voller Leben und GTA-artiger Freiheit (Unfug machen, Space Police, Sterne).

**Die Säulen**
1. **Schön, weich, einladend** (siehe oben).
2. **Ein Universum ohne Ladebruch:** Der Planet, den man aus dem All sieht, ist derselbe, auf dem man landet. Man sucht sich beim Eintritt in die Atmosphäre selbst aus, wo man landet.
3. **Jeder Planet ist einzigartig** und wird ernst genommen: eigene Farben, Himmel, Pflanzen, Gesteine, Wetter, Geschichte, Spuren von Zivilisation bis in die entlegensten Ecken.
4. **Überall gibt es etwas zu tun:** Basis aufbauen und automatisieren, Städte mit Bars, Clubs, Casinos und Läden, NPCs, die reagieren, Kreuzer am Himmel.
5. **Flüssig:** Auch mit grosser Welt läuft das Spiel flüssig (Detailstufen, Instanzen, Culling, Streaming).

**Eigene Designs:** No Man's Sky, GTA, Hay Day und Star Wars sind nur Stimmungsvorbilder. Alle Schiffe, Kreuzer, Figuren, Städte und Effekte werden eigenständig entworfen, mit eigenen Namen und eigenem Look.

### 3. Ablauf bei jedem Prompt

1. `CLAUDE.md`, dieses Leitbild und den Abschnitt „Getroffene Entscheidungen“ lesen.
2. Den betroffenen Code lesen, bei Bedarf Vorlagen und Techniken im Internet nachschlagen, einen eigenen Plan machen.
3. Umsetzen. Alten Code, der ersetzt wird, wirklich entfernen und nicht nur abschalten.
4. Im Browser testen: Konsole ohne Fehler, Bildrate mit F3, Screenshot mit der Stil-Vorlage vergleichen.
5. Jeden Punkt unter **„Fertig, wenn …“** prüfen. Erst wenn alle erfüllt sind, ist der Prompt `[x]`. Sonst `[~]` mit Notiz, was fehlt.
6. Neue Version (Versionsnummer hochzählen, Versionsdatei kopieren), Fortschritt unten aktualisieren, committen, pushen.
7. Diego kurz sagen, was fertig ist, was fehlt und was als Nächstes kommt.

---

## Fortschritt

Wird nach jedem Prompt aktualisiert. `[x]` = fertig, `[~]` = angefangen (die Notiz sagt, was fehlt), `[ ]` = offen.

| Prompt | Stand | Version | Notiz |
|---|---|---|---|
| 00 Bestandsaufnahme | [x] | – | `docs/BESTANDSAUFNAHME.md` (Systemkarte, 30 Bugs, Tastentabelle, Behalten/Ersetzen, Technik-Empfehlung). Technik entschieden. Flug wurde nur im Code geprüft, nicht live. |
| 01 Neue Code-Basis | [x] | 4.00 | ES-Module + three.js r187 in `lib/three`, Zustandsmaschine, fester Physik-Takt, Ereignis-Bus, Floating Origin (getestet bei 20 km), Spielstand 2.0 mit mehreren Welten und Seed, Testwelt (Hügel, Felsen, Bäume aus dem Seed), Laufen und Schiff fliegen. Grafik und Figur sind bewusst Platzhalter (kommt in 03a/03b/13). |
| 02 Steuerung | [x] | 4.02 | Aktionssystem in `js/core/input.js`: 30 Aktionen mit Zuständen, Tastatur/Maus und Gamepad (Xbox/PlayStation-Symbole, Totzonen, Vibration, Menüs per Gamepad bedienbar). Steuerung-Seite in Pause und Hauptmenü: jede Aktion umbelegen (Tausch bei Konflikt, auch über mehrere Zustände), Maus-/Gamepad-Empfindlichkeit, Y-Achse umkehren, Vibration, zurücksetzen. Hinweise zeigen immer die aktuelle Taste. Neu zu Fuss: Jetpack (2× springen, halten), Ducken, Schlagen, Ergeben; im Schiff Fahrwerk. Inventar, Karte, Hyperraum sind belegt, zeigen aber nur „kommt später“. Getestet: kein Doppel-Auslösen je Zustand, 300 Zufalls-Umbelegungen ohne Konflikt, Belegung bleibt nach Neuladen. 4.03: Gamepad-Testzeile in F3, Xbox-Controller wurde fälschlich als PlayStation erkannt (behoben). Simuliertes Gamepad getestet (Laufen, Springen, Einsteigen, Start = Pause, Menü mit Steuerkreuz/B). Test mit echtem Gamepad durch Diego steht noch aus. |
| 03a Licht und Rendering (jetzt realistisch) | [x] | 4.01–4.04 | Realistischer Look: physikalischer Himmel mit Wolken, Umgebungslicht aus dem Himmel, ACES, weiche Schatten, GTAO, Dunst, leichte Vignette, Qualitätsstufen. Testszene vollständig: Wiesen mit dichtem Gras und Wildblumen-Flecken, bemooste Felsen, Ruinen (Säulenhalle, Turmstumpf, Mauerecke) aus dem Seed, Laub- und Nadelwälder mit dichtem Kronenkern, Wolken. Mittel ca. 1 ms, Hoch ca. 3 ms pro Bild (Testfenster). Tageszeit und Wasser folgen in 06a/06b. |
| 03b Formen- und Material-Baukasten | [x] | 4.05 | Formen-Bibliothek `js/render/shapes.js` (abgerundete Boxen, Kapseln, weiche Zylinder, Drehkörper, Kuppeln, Extrusion mit Fase, Bögen, Röhren, Ringe, Felsen, `bake`), Material-Baukasten `js/render/materials.js` (Lack, gebürstetes Metall, Glas, Stoff, Keramik, Holz, Stein, Beton, Moos, Pflanze, Leuchten; Abnutzung, helle Kanten, Schmutz, keine Kacheln). Neues Schiff „Libelle“ (`js/models/ship.js`). Aussenposten am Startpunkt jeder Welt: Wohnmodul, Kisten, Terminal, Tank, Solarpaneele, Laternen, begehbar mit Kollision. Regeln in `docs/STIL.md`. |
| 03c UI-Stil und Hauptmenü | [x] | 4.06–4.07 | UI-Stilguide in `css/style.css` und `docs/STIL.md` (Abschnitt 9): dunkle Glas-Panels, Orange als einziger Akzent, eigene SVG-Symbole, Segment-Auswahl, Schalter, Regler, sanfte Animationen. Neues Hauptmenü (Marke und Knöpfe links, rechts langsame Kamerafahrt über Aussenposten und Schiff, Fusszeile mit Version und Tastenhilfe je Gerät), Pausenmenü mit Weltname und Spielzeit, neues Fenster „Einstellungen“ (Qualität, Sichtfeld, Vignette, Leistungsanzeige, Weg zur Steuerung). Unterfenster-Verwaltung `js/ui/screens.js`, Rückfragen ohne Browser-Dialog. Gamepad-Bedienung nur im Code geprüft (kein Controller beim Test). Schrift Nunito liegt seit 4.07 unter `fonts/` (OFL). Offen: „Mitspielen“ zeigt nur einen Hinweis bis Prompt Netzwerk. |
| 04 Galaxie-Generator | [x] | 4.08 | `js/world/galaxy.js` (Spiralgalaxie aus dem Seed, 5200 Systeme, Sterntypen O–M + Weisse Zwerge, 18 % Doppelsterne, 7 Fraktionen, Planeten nur bei Bedarf), `planets.js` (Steckbrief mit 12 Typen, harmonische HSL-Paletten, Besonderheiten, Pflanzen, Wetter, Bewohner, Geschichte), `names.js`. Heimatsystem: Ignis, Venyra, Erde + Luna, Rubra, Selvara, Jovaris (+ Vitra, Myzel), Glacia, Thalass, Nox. Sternenkarte (M, auch im Schiff): Galaxie → System → Planet mit Steckbrief, weiches Zoomen, Gamepad. Getestet: gleicher Seed = gleiches Universum, 20 Steckbriefe alle verschieden, Karte 1–6 ms pro Bild. Gamepad nur im Code geprüft. Leistung 4.08: Bild von ~110 ms auf ~18 ms (Iris Xe). |
| 05a Planeten-Gelände-Technik | [x] | 4.09 | Die Testwelt ist jetzt die Kugel „Erde“ (Radius 2600 km, Mitte 2600 km unter dem Startpunkt). Würfel-Kugel mit Quadtree je Würfelseite (`js/world/terrain.js`), Höhen und Bodenanteile aus 3D-Rauschen (`planetshape.js`), Kacheln (33×33 Ecken + Schürzen) rechnen 1–3 Web Worker (`tilebuild.js`, `tileworker.js`). Morph im Shader gegen Risse und Aufploppen, Auswahl über eine Prioritätsliste (nahe Kacheln zuerst), Kachel-Budget und Höchststufe je Qualitätsstufe. Sichtweite, Nahebene und Dunst wachsen mit der Höhe, Himmel wird ab 15 km zum Weltall. F3 zeigt Kacheln (gezeigt/geladen) und Gelände-Dreiecke, F6 (mit F3, im Schiff) setzt 3100 km hoch. Getestet: Sinkflug Orbit → 280 m in 21 s ohne Ladebild und ohne Löcher, Ø 18,6 ms pro Bild. Offen: zu Fuss ~4 ms mehr als 4.08 (Gelände und mehr Gras), Atmosphäre von aussen und Ozeane/Kontinente in 05b/06a, „oben“ ist noch +Y (Laufen um die Kugel in 05b). |
| 05b Grossformen, Schwerkraft, Laufen | [x] | 4.11–4.12 | Eine Höhenfunktion für jede Entfernung (`planetshape.js`): Kontinente und Ozeane (verzerrtes Rauschen), Gebirgsketten entlang langer Bänder mit Graten bis ~5 km, Hochebenen mit Stufen (Tafelberge), Flusstäler (in der Ebene mit Wasser), Einschlagkrater, Schneegrenze nach Breite und Höhe, Polkappen mit Meereis; das Startgebiet ist immer Land. Boden-Shader mit Wasser (Küste türkis, Tiefsee dunkel, Küste folgt der Null-Linie der Höhe), Sand und Schnee, Texturen nach „oben“ am Ort. Schwerkraft zur Planetenmitte: Figur mit eigenem, nachgedrehtem Rahmen, Schiff fällt, landet und richtet sich am Ort aus, Aussteigen überall. Bäume, Felsen, Gras, Blumen und Ruinen auf festem Kugel-Raster (`sphere.js`), senkrecht zur Mitte. Himmel, Sonne, Schatten und Umgebungslicht folgen dem Ort. Getestet: Laufen und Springen bei 90° und auf der Rückseite, Gebirge aus 250 km und aus 5,7 km am selben Ort, Erde aus 5200 km, Konsole ohne Fehler, CPU ~3 ms pro Bild zu Fuss auch beim Sprinten (Höhenabfrage 30 → 7 µs, keine Speicher-Ruckler mehr). Alter Planeten-/Mond-Code (Lande-Patch, Bodenszene) gibt es seit 4.00 nicht mehr. 4.12 (Nachbesserung): warmer Sand, rundere Grate und Stufenkanten, Felswände mit grossen Flecken und Gesteinsschichten (blenden in der Ferne aus), ab ~40° Neigung kein Schnee mehr, Schneeränder als Flecken entlang der Felsen, schwächeres blaues Himmelslicht (warme Farben bleichen nicht mehr aus). Offen: über Wasser läuft man auf der Oberfläche (Wasser in 06b), das Meer wirkt am Boden noch flach, keine Atmosphäre von aussen (06a), Sonne steht überall gleich hoch (Tag/Nacht 06a). |
| 05c Alle Planetentypen | [x] | 4.15 | Profil je Typ in `js/world/planettypes.js` (aus dem Steckbrief): Höhenregeln (Dünenmeere, Canyons, Eisschollen, Vulkane mit Lava im Krater, Lavaflüsse, Inselketten, Kegelkarst, Kristallgrate, Pilzhut-Hügel, Terrassen, Kraterfelder, auf grossen toten Monden dunkle Maria und Einschlagbecken), Flüssigkeit Wasser/Lava/Säure/keine, Bodenfarben je Schicht, Luftfarbe und Dunst, Wolkenmenge und -farbe, Pflanzen-Menge, Grasfarbe, Moos, schwebende Felsen. Eigener Radius und eigene Schwerkraft je Körper, Lava glüht im Shader, Luna und Nachbarplaneten nur am Himmel der Erde, Ringe nach Steckbrief. Reise über die Sternenkarte („Hinreisen“), der Spielstand merkt den Planeten und den Ort je Planet; beim Ankommen deckt ein dunkler Schleier das Bild ab, bis das nahe Gelände geladen ist (höchstens 4 s). Geprüft: alle 12 begehbaren Körper des Heimatsystems (Ignis, Venyra, Erde, Luna, Rubra, Phobe, Selvara, Vitra, Myzel, Glacia, Thalass, Nox) am Boden und aus dem All, alle deutlich verschieden; Erde unverändert; Selvara (dichter Dschungel) ~8,7 Mio. statt 6,3 Mio. Dreiecke bei gleicher CPU-Zeit. Der „Dunst-Streifen“ auf Ignis war nachladendes Gelände (im Hintergrund-Tab langsam), kein Fehler. Offen: Kristall- und Pilzwelten haben noch keine eigenen Pflanzen/Kristalle (07b), Thalass wirkt am Boden wie die Erde (Strände und Palmen in 07a/07b), Wolken zeigen von nahem feine Streifen (06b, zeitliches Glätten fehlt), Erde/Monde am Himmel anderer Körper erst mit Prompt 08. |
| 06a Atmosphäre, Himmel, Tag und Nacht | [x] | 4.13 | Eigener Atmosphären-Shader (`js/render/atmosphere.js`): Rayleigh- und Mie-Streuung mit Chapman-Näherung, gleiche Rechnung vom Boden bis ins All. Himmel nur dort gerechnet, wo kein Gelände ist (nach allen festen Objekten, Tiefentest). Luftperspektive für alle Materialien ersetzt den three.js-Nebel (pro Ecke, 4 Abschnitte): ferne Berge blau, abends orange, aus dem All leuchtender Rand und blauer Schleier über dem Planeten. Tag und Nacht (`js/world/daycycle.js`): Tag = 24 min, nachts läuft die Zeit 2,2× schneller, der Himmel dreht sich um die Planetenachse (Welt-Koordinaten bleiben fest), Uhrzeit im HUD und im Spielstand, neue Welten beginnen um 8:30, Hauptmenü immer 16:18. Sonne mit Randverdunkelung, Luna mit Phasen, Maren und Lichthof (Umlauf 8 Tage), Sterne und Milchstrasse (verblassen im hellen Himmel), Venyra/Rubra/Jovaris als helle Punkte, Ringe für Ringplaneten (Erde hat keine; getestet mit `DS.setRings`). Nachts übernimmt der Mond das Hauptlicht (mit Schatten), Belichtung passt sich an (0,33 Tag → 1,5 Nacht), bläuliches Füllicht. Umgebungslicht wird neu berechnet, wenn Sonne/Mond wandern. Einfache Wolkenschicht in 3,6 km Höhe (von unten, blendet beim Steigen aus). Getestet: Mittag, Abend (Sonnenuntergang), Vollmondnacht zu Fuss, Sinkflug 6000 km → 60 km → 7 km → 300 m ohne Sprung, Konsole ohne Fehler. Nebenbei behoben: Hauptmenü lud das Gelände für Höhe 0 statt für den ~1 km hohen Boden (Schnee schimmerte durch, Bäume schwebten). Offen: Nachtseite des Planeten aus dem All ist ganz schwarz (Lichter von Städten später), Wolken mit Volumen und Wolkenschatten in 06b, Leistung auf schwacher Grafik: Himmel ~3 ms, Luftperspektive ~2 ms (gemessen in gedrosselter Vorschau). |
| 06b Wolken, Wasser, Wetter | [x] | 4.14 | Wolken mit Volumen (`js/render/clouds.js`): Schicht 2,6–5 km über dem Meer rund um den Planeten, Strahl-Marsch durch 3D-Rauschen (Textur 128³, `makeNoise3D`) mit Bedeckung je Gegend (Wetterfronten und Lücken), flachen Unterseiten und runden Kuppen, Licht mit Schatten in der Wolke, Silberrand, Himmels- und Mondlicht, Luftperspektive bis zur Wolke. Gerechnet in kleinerer Auflösung (Niedrig ¼ … Ultra ½) und weich ins Bild gesetzt; unter den Wolken nur auf Himmels-Pixeln, darüber/im All mit Tiefe der Oberkante. Aus grosser Ferne gehen die einzelnen Wolken in grosse Wolkenfelder über (aus dem All kein Flimmern). Wolkenschatten am Boden aus derselben Dichte (pro Ecke, nur das Hauptlicht). Wasser: Wellen aus 9 gerichteten Wellen (nahtlos beim Ursprungs-Sprung) plus feine Kräuselung, Spiegelung des Himmels, Sonnenglanz, Farbe flach/tief aus dem Steckbrief des Planeten, Schaum in Streifen an der Küste; zu Fuss schwimmt man (bis zur Brust eingesunken, langsamer). Wetter (`js/world/weather.js`): alle 3 Spielstunden ein neues Wetter aus der Liste des Planeten (Seed + Uhrzeit), 20 Spielminuten Übergang; Klar, Bewölkt, Windig, Regen, Gewitter (Blitze mit Aufhellen, Donner nach Entfernung), Nebel (in Tälern, nur morgens/nachts), Schnee (Regen wird ab ~1700 m zu Schnee), Sandsturm (oranger Dunst), Sporen (leuchtend), Ascheregen; Bodennebel/Dunst als eigene Schicht in der Atmosphären-Rechnung, nasser Boden bei Regen, höhere Wellen bei Wind. Klang (`js/audio/audio.js`, WebAudio ohne Dateien): Regen, Wind mit Böen, Sand-Zischen, Donner. F8 (mit F3) schaltet das Wetter zum Testen durch. Nebenbei behoben: Wassertiefe war in den Kacheln immer 0 (Zeile hinter einem Kommentar) – Tiefsee war nie dunkel. Getestet: jedes Wetter am Boden, Blitz, über den Wolken, aus 2500 km, Küste, Konsole ohne Fehler; Wetter-Teilchen kosten nicht messbar, Wolken ~0–4 ms (schwache Grafik, kleines Fenster). Offen: Wolken etwas weich (kein zeitliches Glätten), Regen fällt auch unter Dächer, Seen über dem Meeresspiegel gibt es noch nicht, Schwimmen ohne eigene Animation, Lautstärke noch nicht in den Einstellungen. |
| 07a Biome, Gras und Blumen | [x] | 4.16 | Biome aus Wärme (Breite, Höhe), Feuchte (grossräumiges Rauschen, Nähe zu Küste und Flüssen) und Wald-Rauschen (`biome()` in `planetshape.js`): Küste, Wiese, Wald, Hochland, Steppe, Tundra, Sumpf; Erde etwa 41 % Wiese, 23 % Wald, 12 % Hochland, 14 % Tundra, 8 % Steppe, 2 % Sumpf. Jede Gelände-Ecke trägt Biom-Farbe und Nässe (Steppe strohig, Wald dunkler Laubboden, Heide olivbraun mit mehr Fels, Sumpf dunkler, glänzender Schlamm), aus dem All als Flecken sichtbar. Bodenpflanzen in 7 Arten (`grass.js`): Gras (Höhe/Menge/Farbe je Biom, Verlauf Wurzel → Spitze, Böen im Wind, Rand geht dunkler in den Boden über), Schilf und Dünengras, Körbchenblumen und Ährenblumen in Flecken (Erde: eigene Blumen je Biom, z. B. Heide und Enzian im Hochland, Iris im Sumpf, Hasenglöckchen im Wald; andere Planeten: Farben aus dem Steckbrief), Farne, Bodendecker-Rosetten, Moos- und Flechtenpolster. Platzierung im eigenen Web Worker (`floraworker.js` → `florabuild.js`) je 8-m-Zelle, das Hauptprogramm kopiert nur noch Matrizen. Büsche (eine Art, bis 700 m) im Unterholz, in Heide und Sumpf, einzeln auf Wiesen; Bäume meiden Steppe, Tundra und Küste. Geprüft: Wiese, Wald, Steppe, Küste, Sumpf, Hochland auf der Erde, Wald und Wiese auf Selvara, Konsole ohne Fehler. Leistung: Szene ~10 % mehr Dreiecke als 4.15 (Büsche), Gras gleich teuer; echte Bildrate nur im gedrosselten Vorschaufenster gemessen – Test auf „Mittel“ am eigenen Bildschirm durch Diego steht aus. Offen: Moospolster wirken von nahem noch flach, Schilf ohne Kolben, Pflanzen anderer Planetentypen sind noch Erd-Formen (07b). |
| 07b Exotische Pflanzen | [x] | 4.17 | Pflanzen-Generator `js/world/exoflora.js` aus Bausteinen (gebogene, spiralige, knollige, gerippte und gegliederte Stämme; Kronen als Schirme, Kugeln, Fächer, Blasen, Tentakel, Laubbüschel; Blüten, Leuchtpunkte, Ranken, Pilze, Kristalle, Riesenbäume) mit 31 Rezepten: Säulen- und Kugelkakteen, Dornbusch, Flaschenbaum, Palme, Mangrove, Korallenstock, Baumriese mit Brettwurzeln und Lianen, Baumfarn, Bambus, Orchidee, Giftblüher, Riesenpilz (gewellter Hut, Tupfen, leuchtende Lamellen), Schirmlinge, Sporenbaum, Leuchtpolster, Kristalltürme und -gras, Glasbaum, Prismenblume, Säurepilze, Blasenkraut, Stachel- und Glasranke, Schwebeblüher, Spiralbaum, Lichtpflanze, wandelnder Strauch, Schneeglocken-Strauch, Frostpolster, schwarzer Dornbaum, Glutflechte. Familien aus dem Steckbrief → Rezepte, Farben aus der Palette des Planeten, Wiegen im Wind, Leuchten bei Nacht (stärker bei „Leuchtende Nächte“). Verteilt in `vegetation.js` nach Biom, Gruppen und Boden, nah/mittel/fern wie die Bäume. Efeu-Ranken an Säulen und Mauern der Ruinen und auf Felsbrocken (Erde und alle Welten mit Moos). Geprüft: Myzel (Pilzwald), Vitra (Kristalle), Nox (Lichtpflanzen, Schwebeblüher), Selvara (Baumriesen, Farne), Thalass (Palmen), Rubra (Kakteen), Venyra (Säurepilze, Blasenkraut), Glacia, Ignis – alle verschieden; Nacht auf Myzel; Konsole ohne Fehler. Leistung: Verteilen auf exotischen Welten ~4–7 ms je neuer Zelle (Erde 3 ms), Szene Myzel ~10 Mio., Selvara ~14 Mio. Dreiecke (meist die alten Fern-Bäume); echte Bildrate nur im gedrosselten Vorschaufenster gemessen. Offen: Gras und Blumen auf fremden Welten sind noch Erd-Formen in Planetenfarbe, Verteilung der Pflanzen läuft im Hauptprogramm (könnte in den Worker), Riesenkronen wirken aus mittlerer Entfernung etwas flach, Test auf „Mittel“ am eigenen Bildschirm durch Diego steht aus. |
| 07c Gesteinsarten und Rohstoffe | [x] | 4.18 | Eigenes Fels-System `js/world/rocks.js` (Felsen raus aus `vegetation.js`): 13 Gesteinsarten mit eigener Form und eigenem Material – Granit, Moosstein, Basalt (Kanten in Stufen), Sandstein (Rillen, Farbbänder), Marmor (weiss mit Adern, poliert), Obsidian (schwarze Glas-Facetten), Kristallquarz (Sockel mit klaren Prismen), Lavagestein (glühende Risse), Eisfels (blau, durchscheinend), Leuchtgestein (leuchtende Adern, nachts stärker), Schichtgestein (Absätze und Bänder, schräg gekippt), Säulen (Sechseck-Basalt) und Erzadern (Eisen, Kupfer, Gold, Titan: farbige Ader mit Metall-Nuggets). Formationen: Felsbögen, Findlinge, Säulenfelder, Schwebefelsen (exotische Welten). Ein gemeinsamer Fels-Shader (Textur dreiseitig im Objektraum, Normalen-Karte, Moos auf Oberseiten, Leuchten je Ecke); Arten je Planetentyp (`ROCK_SETS`), Ort nach Biom und Boden. Rohstoffe (`js/world/resources.js`): 21 Rohstoffe in 4 Gruppen; Felsen und Pflanzen (Bäume, Büsche, neue Beerenbüsche, alle exotischen Pflanzen) geben je Art eigene Ausbeute. Abbauen (`js/player/mining.js`): Werkzeug in der rechten Hand, linke Maustaste / LT halten, Strahl, Funken und Splitter, Fels wackelt und schrumpft, Laser- und Brösel-Klang, Fortschrittsbalken im HUD; zu grosse Felsen und Formationen lassen sich nicht abbauen. Inventar (Tab / Y) nach Gruppen mit eigenen Symbolen, Meldungen rechts beim Aufsammeln. Abgebaute Felsen und Pflanzen bleiben je Planet weg (im Spielstand, ohne neues Format). Geprüft: alle Arten in der Galerie unterscheidbar, Vorkommen auf Erde, Ignis, Veira IV, Nox, Rubra, Glacia (alle 13 Arten + 4 Formationen kommen vor), Abbauen von Moosstein, Busch und Eisenerz, Inventar, Speichern und Neuladen, Konsole ohne Fehler; Felsen kosten ~0,24 Mio. Dreiecke. Offen: Rohstoffe haben noch keine Verwendung (Rezepte später), abgebaute Stellen wachsen nicht nach, Werkzeug nur eine Stufe, echte Bildrate am eigenen Bildschirm durch Diego prüfen. |
| 08 Weitere Himmelskörper | [x] | 4.19 | Echte Bahnen (`js/world/orbits.js`): Planeten auf Kreisbahnen (Umlauf 60 Tage × AE^1,5), Monde um ihren Planeten, Kometen auf Kepler-Ellipsen (gekürzte Umlaufzeit, Kalyx 36 Tage). Der Himmel zeigt alles, was die Bahnen gerade hergeben (`js/world/skybodies.js` → Himmels-Shader): bis zu 8 Körper als echte Kugeln mit Phase, Halo und Farbe aus dem Steckbrief (Gestein mit Maria, lebende Welten mit Meer, Kontinenten und Wolken, Gasriesen mit Bändern, Sturm und schrägem Ring, Eis, Lava), weitere als Lichtpunkte; der hellste Begleiter macht das Nachtlicht. Sonne mit Grösse nach Abstand, Korona mit Strahlen und Lens Flare (`js/render/flare.js`, Glühen, Strahlenkranz, Geisterbilder, nur wenn kein Gelände davor ist). Kometen: begehbar (dunkle Kruste, Eisflecken und Eis an Abbrüchen, Kartoffel-Form, Krater), Koma und Gas-/Staubschweif am Himmel aller Körper, auf dem Kometen selbst der eigene Schweif quer über den Himmel und Gasfontänen aus dem Boden (`cometjets.js`), alles nach Abstand zur Sonne. Asteroidengürtel: Band am Himmel, auf einem Asteroiden ziehen 550 Brocken (Instanzen, `beltrocks.js`) über den Himmel; 2–3 landbare Asteroiden je Gürtel mit Erz aus dem Steckbrief (viele Erzadern) und Bergbau-Aussenposten mit Bohrturm und Förderband. Gasriesen: Andock-Plattform 7,5 km über der Wolkendecke (Hubtriebwerke, Gas-Sammeltrichter, Andockarme), unten Wolkenmeer und die Bänder des Riesen; jeder Gasriese jedes Systems hat eine. Raumstation Orbis 420 km über dem Startgebiet der Erde (Speichenring, Solarflügel). Beide mit Landedeck, Landefeld, Geländer, Lichtband, begehbarer Halle (Tür, Fensterband, Panoramafenster, Licht, Terminal, Bänke) – Figur und Schiff stehen und landen darauf, wer herunterfällt, kommt zurück aufs Deck. Sternenkarte: Gürtel als Band mit den landbaren Brocken, Kometen auf gestrichelten Bahnen mit Schweif, Liste „Gürtel und Kometen“, Steckbriefe mit Bahn/Erz, Stationen mit „Zur Station reisen“, Gasriesen reisen zur Plattform. Heimatsystem: 4 Monde, Splittergürtel (Kerbos, Druse, Askara), Komet Kalyx, Gasriese Jovaris; zufällige Systeme bekommen Gasriese, Gürtel und 1–2 Kometen dazu, ohne dass sich ihre bisherigen Planeten ändern. Nebenbei behoben: Felsen und Pflanzen schwebten auf Körpern ohne Flüssigkeit über Senken unter Höhe 0 (z. B. Maria auf Luna). Geprüft: Luna, Erde von Luna, Jovaris von Vitra, Lens Flare auf der Erde, Kerbos und Druse (Gürtel, Aussenposten), Kalyx fern und nahe der Sonne (Schweif, Fontänen), Orbis (aussen, Halle, Schiff landet auf dem Deck), Wolkenkrone, Sternenkarte; Konsole ohne Fehler; Station kostet ~4,7 ms je Bild. Offen: Bildrate nur im gedrosselten Vorschaufenster – Test am eigenen Bildschirm durch Diego; helle Flecken im Erd-Boden auf Mond und Asteroid (gab es schon vorher); Stationen haben noch keine NPCs und keinen Handel; Fliegen zwischen den Körpern erst mit dem Flugmodell (09a) und Hyperraum (10). |
| 09a Flugmodell und Atmosphäreneintritt | [x] | 4.20 | Neues Flugmodell (`js/player/ship.js`) ohne den alten Höhen-Massstab: echte Geschwindigkeiten, Flugzonen gehen weich ineinander über. **Weltraum/Orbit:** Newton mit Assistenz (Schwung bleibt, seitliches Rutschen wird langsam herausgenommen, langsames Schiff kommt ohne Eingabe zur Ruhe), erlaubtes Tempo wächst mit der Höhe (70 m/s + 0,12 × Höhe, Boost × 2,5), im Orbit „Bahn halten“ (ohne Eingabe gleiche Höhe). **Atmosphäre** (bis 80 km): Schwerkraft, Auftrieb aus Vorwärtstempo, Luftwiderstand bremst aufs Tempo der Luftschicht (75 m/s + 0,06 × Höhe, Boost × 1,8), Kurvenflug über Schräglage, Assistenz richtet die Flügel auf, Wind versetzt das Schiff und rüttelt. **Bodennähe** (unter ~220 m und langsam): Schwebe-Modus mit Höhe halten, waagrechtem Schub, Seitwärts-Schieben mit A/D, automatisch gerade. Körper ohne Luft: „Tiefflug“ statt Atmosphäre. **Eintritt:** zu schnell in die Luft → Hitze, Plasma-Hülle mit Stossfront und Streifen (`js/render/reentry.js`, additiv, kein Licht), glühender Bildrand, Rütteln (Kamera und Gamepad), Klang (Grollen, Knistern); dazu Triebwerks- und Fahrtwind-Klang (`setFlight` in `audio.js`). Vom Orbis-Orbit (420 km) bis zum Boden ~80 s, Plasma zwischen ~70 und 35 km. **Kameras:** Verfolger gefedert (Feder mit leichtem Nachschwingen, Rütteln, weiterer Blickwinkel bei Tempo/Boost) und Cockpit (Taste V / rechter Stick drücken; Armaturenbrett mit drei Anzeigen, Kanzelholme, Rumpf ausgeblendet). **HUD:** Flugzone, Tempo, Höhe (m/km), Hitzebalken. **Wegpunkte:** Auf der Sternenkarte „Als Wegpunkt markieren“ für Körper im selben System, „Ankunftsort als Wegpunkt“ für den eigenen Körper und „Wegpunkt“ bei jeder Station; Markierung mit Name und Entfernung im Bild, am Rand als Pfeil; wird mit der Welt gespeichert (`wp`). Geprüft: Abheben/Schweben, Tiefflug, Steigflug, Orbit bei Orbis, Abstieg von 420 km mit Eintritt bis in 5 km (Physik-Schritte), Wolken von unten, Luna (Tiefflug), Cockpit, Wegpunkte Orbis und Erde (von Luna), Sternenkarte; Konsole ohne Fehler. Offen: Das Fluggefühl konnte nur im gedrosselten Vorschaufenster (4 FPS) und mit simulierten Schritten geprüft werden – Feinabstimmung der Zahlen nach Diegos Test; Fliegen zu anderen Körpern (Ziel im All anfliegen und dort ankommen) kommt mit Hyperraum/Reise (10); Landeanzeige und Schäden in 09b. |
| 09b Landen, Starten, Aussteigen | [x] | 4.21 | Kein Autostart, keine automatische Landung: Das Schiff steht ohne Eingabe still in der Luft (Schwebe-Modus hält die Höhe), gelandet wird mit Sinken. **Bodenkontakt** über die drei Fahrwerksbeine (eingefahren: auf dem Bauch), das Schiff legt sich an Hängen auf den Boden, über ~32° rutscht es. **Landeanzeige** (taucht unter 350 m und langsamer als 170 m/s auf): künstlicher Horizont, Höhe über Grund, Sinkrate mit Farbe (grün/gelb/rot), Neigung, Fahrwerk, Boden (Fest mit Hangneigung, Zu steil, Landefeld, Wasser, Lava). **Sinkbremse** nur mit ausgefahrenem Fahrwerk (Sinken wird knapp über dem Boden langsamer, mit Boost nicht). **Schäden:** Rumpf 0–100 % (im Spielstand als `hull` beim Schiff), Aufsetzen bewertet nach Sinkrate (ab 4 m/s), Tempo längs des Bodens, Neigung und Fahrwerk; Meldung „Butterweich gelandet / Gelandet / Harte Landung / Bruchlandung / Bauchlandung“ mit Rumpf-Verlust; Klang (Schlag, Federbeine, Metall knirscht, Wasser klatscht), Rütteln, Funken und Staubwolke. Unter 30 % Rumpf weniger Triebwerksleistung, unter 35 % Rauch aus dem Heck. Rumpf-Anzeige in der Schiffsanzeige. Warnton und Hinweis, wenn das Fahrwerk kurz vor dem Boden eingefahren ist. **Wasser** trägt das Schiff (Gischt beim Schweben), dort kein Aussteigen; **Lava** frisst den Rumpf. Staub unter den Düsen im Tiefflug (`js/render/particles.js`). **Landeplätze:** Betonplatte mit Warnstreifen und Markierung am Aussenposten (flachste Stelle nahe dem alten Schiffsplatz, Freifläche ohne Bäume und Gras), Leitlichter (`js/world/padlights.js`) am Aussenposten und auf jeder Station: ruhig, im Anflug pulsierend mit Lauflicht und Leitstrahl, belegt grün; auf dem Landefeld wird der Rumpf repariert. **Aus- und Einsteigen** ohne Blitz und ohne Ladepause mit weichem Kamera-Übergang (0,6 s); man steigt auf Landefeld oder Deck aus, das Schiff bleibt stehen. Nebenbei behoben: Wind schob das stehende Schiff weg; Aussteigen hing, sobald der Klang lief (Fehler im Flugklang); wer an der Erde zu Fuss unterwegs war, wurde auf die Station Orbis „gerettet“. Geprüft: Landen mit Sinkbremse auf dem Landefeld und im Gelände, Bauchlandung, Fallhöhen (Rumpf-Verlust), Landen auf Wasser, Gischt, Leitlichter bei Tag und Dämmerung, Aussteigen auf das Landefeld, Landen auf Orbis, Hauptmenü; Konsole ohne Fehler. Offen: Fluggefühl und Schadens-Grenzen nur im gedrosselten Vorschaufenster und mit Physik-Schritten geprüft – Feinabstimmung nach Diegos Test; Lava-Landung nicht im Spiel getestet; Reparatur nur am Landefeld (später auch mit Rohstoffen oder in der Werkstatt). |
| 10 Hyperraum | [x] | 4.23 | Sprungziel auf der Sternenkarte (zu Fuss: „Als Sprungziel wählen“, im Schiff: „Hyperraum-Sprung“ springt sofort; Stationen und Gasriesen-Plattformen auch), im Schiff [H] / Gamepad Y. Die alte Schnellreise „Hinreisen“ ist entfernt. Ablauf (`js/player/hyper.js`): Ausrichten zum Ziel (Richtung aus den Bahnen bzw. aus der Galaxie, nie in den Boden) → Aufladen 1,9 s (Vibration, Sterne werden zu Linien, Bild zieht sich zusammen, ansteigendes Heulen) → Sprung 0,4 s (Linien schiessen nach aussen, Sichtfeld +50°, Knall, weisser Blitz) → Tunnel (eigener Shader `js/render/hyperfx.js`: blau-weiss wirbelnd, Lichtfäden, Funken, helles Ende, leichtes Wackeln, Dröhnen; das Schiff fliegt mit eigenem Licht davor) → Austritt 1,3 s (Blitz, Linien ziehen sich zusammen, Schiff gleitet mit abnehmendem Tempo ins Ziel). Das Zielsystem wird unter dem Blitz erzeugt; der Tunnel dauert, bis die Gelände-Kacheln stehen (mind. 2,6 s, beim ersten Mal 3,2 s, höchstens 7 s), darum endet er ohne Nachladen. Ankunft über dem Ankunftsort (mit Luft 30 km hoch, sonst bis 15 km), Ankunftsort wird Wegpunkt. Ab dem 2. Sprung Tunnel mit [H] überspringbar, vor dem Sprung mit [H] abbrechbar. Mindesthöhe 400 m. Getestet: Sprung im System (Erde → Selvara) und in ein anderes System (Rium, Kais), Spielstand im Flug, Konsole ohne Fehler. Bildrate nur im Hintergrund-Fenster gemessen (dort unbrauchbar) – Diego bitte einmal live prüfen. |
| 11 HUD Leben und Ausdauer, Jetpack | [x] | 4.24 | Neues Modul `js/player/vitals.js`: **Leben 200**, Erholung nach 5 s ohne Schaden (weicher Anlauf, 80→200 in ~10 s); **Ausdauer** reicht 9 s Sprint, von leer auf voll ~5,6 s, nach „leer“ erst ab 25 % wieder sprinten. Schaden: Sturz (Aufprall über 13 m/s), auf Lava stehen, in Säure schwimmen. Bei 0 Leben „Bewusstlos“ (Bild dunkel), nach ~3 s Aufwachen neben dem Schiff mit vollem Leben, nichts geht verloren. **HUD** unten links: zwei schlanke Balken mit Herz und Blitz, Leben grün → gelb → rot mit hellem Nachlauf bei Schaden, Herz pocht bei wenig Leben, roter Bildrand bei Treffern, Ausdauer blinkt sanft wenn leer; blendet sich 3 s nach „alles voll“ aus, im Schiff aus. Sauerstoff, Lebenserhaltung, Anzug-Energie, Gefahrenschutz gibt es in der neuen Code-Basis nicht (atmen überall). **Jetpack** ohne Treibstoff: 2× Springen, halten = steigen (7,5 m/s), loslassen = gleiten (höchstens 2,6 m/s sinken, gut lenkbar mit 8,5 m/s), Aufsetzen schaltet ab. Neue Flammen (`js/render/jetflame.js`): Düsen am Rucksack, heller Kern + orangener Mantel mit Flackern und Schockringen, Glühen, Funken, heisser Dunst, Staub am Boden, eigener Klang. Getestet: Steigen/Gleiten gemessen, Sprint-/Erholungszeiten gemessen, Sturz → bewusstlos → Aufwachen, Konsole ohne Fehler. Behoben: Laden eines Spielstands in der Luft liess die Figur abstürzen (startet jetzt immer am Boden). Gefühl mit echter Tastatur/Gamepad bitte von Diego prüfen. |
| 12 Speichern am Ort, Startplanet | [x] | 4.25 | **Weitermachen am Ort:** Planet bzw. Station, Position, Blickrichtung (Figur, Kamera-Winkel und -Abstand), Zustand (zu Fuss, im Schiff, auf einer Station; Karte offen → Zustand davor) und Schiff (Lage, Tempo, Fahrwerk, Kamera, Rumpf) werden gespeichert und genau so wiederhergestellt (geprüft: zu Fuss, im Schiff in der Luft mit Cockpit, auf dem Deck von Station Orbis – Abweichung unter 1 mm). **Zufälliger Startplanet** (`js/world/start.js`): beim ersten Betreten einer neuen Welt aus ihrem Seed, nur gemässigte, Dschungel-, Ozean- und Pilzwelten mit angenehmer Temperatur, aus dem Heimatsystem (etwas wahrscheinlicher) und den 6 nächsten Nachbarsystemen; dort steht der Aussenposten mit Landefeld. Bei 40 Seeds: 19× Heimatsystem (Erde, Selvara, Thalass, Myzel), 21× verschiedene Nachbarwelten. Neue Welten beginnen um 10 Uhr. **Ungültige Orte:** fehlende Zahlen → Startpunkt; im Boden → auf den Boden; in Bauten → aus dem Kasten geschoben; in Lava oder Säure → nächster fester Boden (Ringsuche bis 80 km, sonst Ankunftsort), Schiff und Figur zusammen, mit Meldung; unbekannter Planet → Startplanet. **Welten im Hauptmenü:** Liste mit Vorschaubild (kleines JPEG aus dem Spielbild, nach der Ankunft, alle 45 s und beim Pausieren), Ort, Spielzeit, Datum; Spielen, Umbenennen direkt in der Liste, Löschen mit Rückfrage; „Weiterspielen“ zeigt auch den Ort. Getestet: vier neue Welten auf vier verschiedenen Planeten (Myzel, Faseora III, Braora, Rios), alter Spielstand ohne Startplanet (startet wie bisher auf der Erde), Konsole ohne Fehler. Offen: Fahrzeuge und gestohlene Kreuzer gibt es noch nicht (kommen in 24b/34b und werden dann mit ihrer Lage gespeichert); eine Figur in der Luft (Jetpack) wird beim Laden weiter auf den Boden gestellt (Entscheidung aus 11). |
| 13 Spielfigur | [x] | 4.26 | Neue Figur `js/models/astronaut.js` (eigenes Design, realistische Proportionen 1,8 m): Gelenk-Baum aus 17 Gelenken (Becken, Rumpf, Brust, Hals, Kopf, Schultern, Ellbogen, Hände mit Fingern, Hüften, Knie, Knöchel), Teile je Gelenk gebacken. Anzug mit Stoff (weicher Glanz), gewölbtem Brustpanzer, Schulterschalen, Knie- und Schienbeinschutz, Stiefeln, Gürtel mit Taschen, Armcomputer, Rucksack mit Seitentanks und zwei Düsen. Helm mit Fenster, Glasvisier, Rahmen, Lampen; dahinter ein Gesicht (Augen mit Lidern, die blinzeln, Brauen, Nase, Mund, Ohren, Haare). **4 Anzüge** (Pionier, Ranger, Nova, Glut), 6 Akzentfarben, 6 Hauttöne, 4 Frisuren, 6 Haarfarben, 3 Visiere. **Animationen** (`js/player/anim.js`, ganz aus dem Code): Stehen (Atmen, Gewicht verlagern, Umschauen), Gehen und Rennen im gemeinsamen Schritt-Takt, Springen, Fallen, Landen (Einfedern), Jetpack (Neigen in Flugrichtung), Gleiten (Arme ausgebreitet), Schwimmen, Ducken und geduckt Gehen, Schlagen, Ergeben, Tanzen [X], Telefonieren [T] mit D-Phone in der Hand, Einsteigen (Sprung auf den Sitz), Sitzen im Cockpit, Bewusstlos, Zielen mit dem Abbau-Laser; alles mit weich nachlaufenden Gewichten gemischt, der Kopf schaut in Blickrichtung der Kamera. **Kamera:** [V] / R3 schaltet zwischen Ich-Sicht (im Helm) und Verfolgerkamera, ganz heranzoomen geht auch in die Ich-Sicht; die Verfolgerkamera geht nicht durch Bauten, das Schiff und Hügel. **Charakter-Editor** auf der Seite „Neue Welt“ mit Vorschau der Figur in der Szene und „Zufällig“; Aussehen steht als `look` in der Welt. Getestet: alle Bewegungen im Spiel angeschaut, Ich-Sicht, Kamera an der Hauswand (6 m → 1 m), Einsteigen und Aussteigen, Konsole ohne Fehler. Offen: Im Schiff sieht man von aussen nur die Helmspitze (die Kanzel der „Libelle“ liegt fast bündig im Rumpf); Figur nachträglich ändern (z. B. im Pausenmenü) gibt es noch nicht; Fahrzeuge zum Einsteigen kommen in 24b. |
| 14 Kaputte Hütte | [x] | 4.28 | Neue Welten starten ohne Text direkt vor einer **heruntergekommenen Holzhütte** (Modell `js/models/hut.js`, Platz `js/world/hut.js`) auf dem Startplaneten, an der Stelle des alten Aussenpostens: Steinsockel, Bretterwände, Schindeldach mit Moos, Veranda mit Wellblech-Vordach, Feldsteinkamin, Efeu, alter Generator mit Kabel, Werkbank mit Werkzeug, Gerümpel (Fässer, Kisten, Bretter, Wellblech, Reifen), verwilderter Garten mit Lattenzaun, Beeten voller Unkraut, Vogelscheuche und Giesskanne; hohes Gras rundherum. **Kein Schiff am Anfang** (`shipOwned` in der Welt; ältere Spielstände behalten ihr Schiff). **3 Reparaturschritte** mit [E] in der Nähe der Hütte, Hinweis zeigt Kosten und Vorrat: 1. Dach flicken (8 Holz, 4 Fasern) – Loch mit Plane und gebrochenen Sparren wird mit hellen Schindeln geflickt, Vordach-Bleche wieder dran, Kamin heil; 2. Fenster und Tür (6 Holz, 4 Stein) – neue Fenster mit Vorhängen, Tür gerade statt schief offen, fehlende Wand- und Verandabretter ersetzt, Pfosten gerade; 3. Generator reparieren (5 Stein, 4 Fasern, 2 Holz) – Generator grün lackiert und läuft, warmes Licht in den Fenstern und an der Tür, Gerümpel aufgeräumt, Blumenkasten, Bank, Fussmatte, Reifen und Fass als Blumentöpfe. Reparieren mit Hammerklang und kleinen Staubwolken; der Zustand wird gespeichert (`hut`). Bewusstlos ohne Schiff → Aufwachen bei der Hütte. Hütte ~94k Dreiecke, 46 Teile, Umbau beim Reparieren ~0,25 s. Getestet: neue Welt auf Pilzmond und Erde, alle 4 Zustände bei Tag und Nacht, Reparieren mit fehlenden und vollständigen Rohstoffen, Speichern/Laden, Bewusstlos, alter Spielstand mit Schiff, Konsole ohne Fehler. Die Kosten sind vorläufig, das Tutorial (15) führt dorthin. |
| 15 Tutorial | [x] | 4.29 | **Tutorial** (`js/player/tutorial.js`, Anzeige `js/ui/tutorial.js`) mit 13 Schritten: Umsehen, Laufen, Sprinten, Jetpack, Rohstoffe sammeln, Werkbank (Werkzeug bauen), Dach, Fenster und Tür, Generator, erstes Beet, erste Sammelmaschine, Level 2 erreichen, 20 Münzen verdienen; danach Banner und Karte **Mission „Schiff finden“** + 50 Münzen Startgeld. Karte am linken Rand (Schritt x/13, Punkte-Leiste, Text mit Tasten der aktuellen Belegung, Rohstoff-Chips mit Vorrat/Bedarf, Fortschrittsbalken, grüner Haken beim Abschluss), **Zielmarkierung** in der Welt (Ring mit Name und Entfernung, am Rand Pfeil). Fortschritt gespeichert (`tut`), im Pausenmenü überspringen (mit Rückfrage: gibt Werkzeug, Level 2, Startgeld, Mission) und neu starten (schon erfüllte Hof-Schritte werden übersprungen, kein zweites Startgeld). **Neu dafür:** Level und Münzen (`js/player/progress.js`, Anzeige oben links: Level-Ring und Münzen, Banner beim Aufstieg mit Klang; EP fürs Abbauen 1/Stück, Werkzeug 10, Reparatur 30, Säen 10, Ernte 15, Maschine 30, Leeren 2/Stück, Verkauf 1 je 5 Münzen), Hof-Logik `js/player/camp.js` (Werkbank, Reparieren braucht Werkzeug, Beerenbeet wächst in 150 s Spielzeit, Sammelmaschine sammelt mit Generator-Strom alle 10 s, max. 16), neue Modelle `js/models/yard.js` (Beerenpflanzen in 4 Wachstumsstufen, Bauplatz mit Absperrband, Sammelmaschine mit drehender Bürstenwalze, Glasbehälter mit Füllstand und Statuslampe, Handelskiste mit Bildschirm und Leuchtfeuer), Fenster **Handelskiste** `js/ui/trade.js` (Preise in `resources.js`). Getestet: ganzer Ablauf von Schritt 1 bis zur Mission (Bewegungen mit simulierten Tasten), Speichern/Laden mitten im Hof, Neustart, Überspringen, alter Spielstand, Konsole ohne Fehler. Offen: Bildrate nur im Hintergrund-Fenster gesehen (dort ~4 FPS, unbrauchbar) – Diego bitte live prüfen; Doppeltippen fürs Jetpack nur per Code ausgelöst; die Mission selbst (Schiff finden) kommt mit Prompt 18; Level schalten noch nichts frei (Prompt 16). |
| 16 Basis-Ausbau mit Level und Münzen | [x] | 4.30 | Bau-Modus [B] mit Raster (0,5 m, 15°) oder frei, Vorschau grün/rot mit Grund, Fundament passt sich dem Gelände an, Bau-Animation. Hauptgebäude Hütte → Haus (Steinanbau) → Basis-Zentrale (Kuppel-Modul, Gang, Funkmast, Solar aufs Dach). Lager, Werkstatt, Gewächshaus (erntet Beeren), Wohnmodul, Landeplatz, Garage, Generator → Solarfeld → Fusionsreaktor, Deko (Laterne, Bank, Kübel, Fahne, Steinplatten), Basis-Bake für weitere Planeten. Ausbau mit Münzen, Rohstoffen und Level, Abriss gibt die Hälfte zurück. Basis-Übersicht im Pausenmenü. Offen: Fortschritt offline (17c), Schiff auf dem Landeplatz parken, Fahrzeuge in der Garage (24b), Wohnräume betretbar. |
| 17a Abbau, Energie, Lager | [x] | 4.31 | **Erzvorkommen** (`js/world/deposits.js`): Eisen, Kupfer, Gold, Titan, Energiekristall, Edelstein und Gasquellen aus dem Seed (Raster 50 m rund um den Ankunftsort, Arten je Planetentyp), auf dem Startplaneten immer Gold, Eisen und Kupfer im Baugebiet der Hütte und eine Gasquelle etwas weiter draussen. Aussehen: Erzfelsen mit Adern und Nuggets in den Farben des Planeten, Kristallspitzen, Schwefelkruste mit Dampf; Bäume, Felsen und Gras weichen. **Neue Gruppe „Abbau“ im Bau-Menü** (`js/models/machines.js`): Bohrer → Tiefbohrer (Bohrturm mit Gitterbeinen, Seilrolle, Antrieb, drehender Förderschnecke, Rinne und Erzbehälter, Schaltschrank, Rundumleuchte, Flutlicht; Tiefbohrer mit Doppelschnecke, Motorhaus, Geländer), Pumpe → Kompressor-Pumpe (Bohrkopf mit Ventilen, Tank(s), Verdichter mit Schwungrad, Lüfter, Füllstandsrohr; am Ufer fördert sie Wasser), Pflanzensammler → Erntedrohnen-Station (Glasbehälter, Sensorschüssel, Drohnen auf Kreisbahn; sammelt aus den Pflanzen in 20 m). Bohrer und Pumpe rasten beim Bauen auf das nächste freie Vorkommen ein, die Bau-Leiste zeigt die Förderung. Im Betrieb: Schnecke dreht, Staub am Bohrloch, Dampf, Rundumleuchte, Flutlicht, Brummen (WebAudio). **Energie:** Stromnetz je Basis (Generator an der Hütte 6 kW + Energie-Gebäude gegen alle Verbraucher), Anzeige oben rechts (Strom-Auslastung in %, Lager, laufende Maschinen). Reicht der Strom nicht, steht alles (Maschinen, Gewächshaus, Sammelmaschine am Hof): Anzeige rot und pulsierend, Meldung „Stromausfall“ mit Warnton, Statuslampen und Rundumleuchten blinken rot. Maschinen mit [E] aus- und einschalten. **Lager:** Lagerplatz = Summe der Lager-Gebäude, Behälter an jeder Maschine (geht alle 12 s ins Lager), sichtbarer Füllstand: Haufen im Erzbehälter, Kisten und Säcke im Lager, 8-Segment-Anzeige am Lagertor; Lager-Fenster mit [E] (nehmen ins Inventar). Neue Rohstoffe Erdgas und Wasser. Basis-Übersicht zeigt Strom, belegtes Lager, laufende Maschinen und Waren. Getestet (Playwright, SwiftShader): Goldmine fördert ins Lager (2,6 Gold/min), Füllstand steigt, zweiter Bohrer → Stromausfall (12/6 kW, alles steht, rot), Generator dazu → läuft wieder, Lager-Fenster, Speichern/Laden, Konsole ohne Fehler. Offen: Bildrate nur in SwiftShader gesehen – Diego bitte live prüfen; Förderung nur während man spielt (offline kommt mit 17c); Transport sichtbar (Bänder, Drohnen) kommt mit 17b. |
| 17b Fabriken und Transport | [x] | 4.32 | **Neue Gruppe „Fabriken und Handel“ im Bau-Menü** (`js/models/factories.js`, je 2 Stufen): Schmelze → Lichtbogenofen (Erz zu Barren, Sand zu Glas), Raffinerie → Grossraffinerie (Treibstoff, Kunststoff, Nährlösung), Montagehalle → Robotik-Werk (Bauteile, Elektronik, Handelswaren, Schmuck, Schiffsteile), Kristall-Veredler → Resonanz-Veredler (Linse, Energiezelle, Brillant, Leuchtkern), Handelsterminal → Frachthafen. 17 neue Waren mit Preis und Symbol. Bewegung im Betrieb: glühende Barren, Roboterarme, Bohrturm-Fackel, Kristall-Strahl, Rauch und Dampf, landende Fracht-Drohne. **Kette** Mine → Schmelze → Montage → Verkauf läuft ohne Zutun (`js/player/factory.js`, Rezepte in `recipes.js`): Fabriken holen Zutaten aus dem Lager und bringen Ware zurück, „Automatisch“ stellt her, wovon am wenigsten da ist, oder man wählt fest ein Rezept. Das Terminal verkauft im Takt der Fracht-Drohne; je Ware einstellbar, ob und wie viel im Lager bleibt. HUD und Basis-Übersicht zeigen Münzen je Minute. Bohrer fördern nebenbei etwas Sand. **Transport sichtbar** (`js/world/route.js`, `transport.js`, `js/models/transport.js`): Förderbänder mit den echten Waren darauf, Doppelbänder zu Fabriken (hin Zutaten, zurück Ware), Rohre mit Glasstücken für Pumpen; die Wege suchen sich selbst um Gebäude, Bäume, Felsen und Wasser, gehen als kleine Brücke über andere Bänder und münden in Sammelbänder. Wo kein Weg frei oder es zu weit ist (über 30 m), fliegt eine Transport-Drohne. Bänder sind fest (man kann darauf stehen). Die Bau-Leiste zeigt vorher Art und Länge des Wegs. **Fenster** für Fabrik und Terminal ([E] am Gebäude), im Lager auch einlagern; Baukosten kommen aus Inventar und Lager. Geprüft: 4 Spielstunden ohne Stau (kleine Basis 109, grosse 365 Münzen/min), Stromausfall, ausgeschaltet, ohne Lager, Abriss, Speichern/Laden, Spielstände aus 4.31, kaputte Werte im Spielstand, keine Konsolen-Fehler. Offen: Bildrate auf echter Grafikkarte prüfen (Test lief ohne), Gamepad nur im Code; offline weiterlaufen und viele Maschinen (30+) kommen mit 17c. |
| 17c Felder, Offline-Produktion, Upgrades | [x] | 4.33 | **Neue Gruppe „Felder und Ernte“ im Bau-Menü** (`js/models/farm.js`, je 3 Stufen): Feld → Bewässertes Feld → Lichtfeld, Gewächshaus → Glas-Gewächshaus → Klimakuppel, Erntemaschine → Ernte-Station → Ernte-Leitwerk. Sechs Pflanzen (Beerenstrauch, Sonnenkorn, Himmelsmelone, Leuchtkelch, dazu Sternsafran und Kristallblüte nur unter Glas) wachsen sichtbar, wiegen im Wind und leuchten nachts. Der Ernte-Gleiter fliegt von selbst zu reifen Feldern in Reichweite, mäht Reihe für Reihe und bringt alles aufs Band; von Hand geht es mit [E]. Dünger aus Nährlösung bringt 50 % mehr. Neue Waren Sonnenkorn, Himmelsmelone, Sternsafran, Proviant, Delikatessen. **Abwesenheit:** Die Basis arbeitet 4, 8 oder 12 Stunden allein weiter (Hütte, Haus, Zentrale), auch bei geschlossenem Spiel, in der Pause und im Hintergrund; beim Zurückkommen zeigt ein Fenster Münzen, Waren, Ernten, Lagerstand und Hinweise. **Ausbau-Fenster je Maschine:** dritte Stufe für alle Maschinen (Perlweiss, Gold, eigene Zusatzteile), dazu Module für Tempo und Ausbeute (je 3), die man am Modell sieht. **Leistung:** feststehende Teile der Basis zu wenigen Formen zusammengefasst, Bewegtes ruht ausserhalb des Bildes, Bänder werden häppchenweise geplant. Geprüft: 1 Stunde Abwesenheit = 1 Stunde Spielzeit (Abweichung rund 1 %); Basis mit 33 Gebäuden: rund 100 statt 805 Zeichenaufrufe für feststehende Teile (samt Schatten), Rechenzeit je Bild unter 0,3 ms, Aufstellen 0,9 statt 5,1 s. Offen: Bildrate auf echter Grafikkarte und Gamepad in den neuen Fenstern (von Diego zu prüfen). |
| 18 Schiff finden, Missionen | [x] | 4.34 | **Absturzstelle** rund 390 m von der Hütte: drei Spuren (Trümmerteil, Frachtkapsel mit Beute, Flugschreiber), das Wrack der „Libelle“ mit Furche, Erdwall und Rauchsäule, ein Kristallfeld und eine begehbare **Kristallhöhle** (`js/world/crashsite.js`, `crash.js`, `js/models/wreck.js`, `grotto.js`). Neuer Rohstoff **Cyberkristall**, mit dem Laser abbaubar, wächst nach 30 Minuten Spielzeit nach. **Geschichte** in fünf Hauptmissionen (Ein Signal, Das Wrack, Die Libelle reparieren, Erster Flug, Zu den Sternen) mit 14 kurzen Schritten: Pilotin **Nara** meldet sich über Funk, am Wrack spricht man mit dem **Bordcomputer** und repariert in vier Stufen, die man am Schiff sieht; danach gehört es einem. **12 Nebenaufträge** nach Level und Ereignis, **Lieferungen** (drei Aufträge aus dem Seed, Abgabe an Handelskiste oder Handelsterminal), **Entdeckungen** (Welten, Stationen, besondere Orte, Ruinen, Vorkommen). **Logbuch** [J] oder Pausenmenü mit drei Seiten, „Verfolgen“ stellt Karte und Markierung um; Nara lässt sich jederzeit anfunken. Alte Mission „Schiff finden“ entfernt. Geprüft: vom ersten Funkspruch über alle Reparaturen bis zur Landung und zum Sprung in eine andere Welt durchgespielt, Speichern und Laden, Spielstände von früher mit und ohne Schiff, Gamepad, kleines Fenster, Konsole ohne Fehler. Offen: Bildrate auf echter Grafikkarte, Balance der Belohnungen (von Diego zu prüfen). |
| 19a NPC-Modelle | [x] | 4.35 | **Figuren-Baukasten** (`js/models/npc/`): Menschen und **fünf eigene Völker** – Nerai (Wasser, Kiemenfächer), Korrun (klein, breit, Steinhaut), Aviren (gross, Federn, Schnabel), Fennu (klein, Fell, grosse Ohren), Lumari (leuchtende Kopfranken) – mit eigenen Gesichtern, Augen, Hautfarben, Frisuren, Bärten, Alter und Statur. **Zehn Berufe** mit Kleidung und Gerät: Space Police, Pilot, Bordpersonal, Barkeeper, Händler, Arbeiter, Türsteher, Tanz, Wache, Zivil (sechs Kleidungsarten). Jede Figur ist ein Netz und ein Zeichenaufruf. **In der Welt** (`js/npc/`): 16 Leute je Raumstation, 4 am Aussenposten; sie atmen, blinzeln, halten ihre Geräte, tanzen, schauen den Spieler an, und man läuft nicht durch sie hindurch. Stationshalle neu mit **Bar und Tanzfläche** und hellerem Licht. **F9** (mit offener F3-Anzeige) stellt eine Schau-Gruppe von 20 Leuten auf. Geprüft: alle 60 Kombinationen aus Volk und Beruf (240 Figuren), Schau-Gruppe, Station, Wolkenkrone, Rückkehr (gleiche Leute), Bewegungen der Spielfigur unverändert. **Fehlt noch:** Bildrate auf echter Grafikkarte (hier keine). Gehen, Sitzen, Trinken, Reden und Detailstufen kommen mit 19b, Tagesablauf und Gespräche mit 20a/20b. |
| 19b NPC-Animationen und Detailstufen | [x] | 4.36 | **Bewegungen** (`js/npc/moves.js`, `motion.js`): Stehen, Gehen, Rennen, Umdrehen, Sitzen (drei Haltungen), vier Tänze, Reden mit Gesten, Zuhören, Trinken, Telefonieren und Lesen am D-Phone, Erschrecken, Flüchten, Ducken, Kämpfen (Deckung, zwei Schläge, Treffer), Hinfallen, Liegen, Aufstehen; jede Person bewegt sich auf ihre eigene Art, Übergänge klingen weich aus. **Detailstufen** (`crowd.js`, `batch.js`, `js/models/npc/detail.js`): nah volles Modell, mittel und fern je ein Zeichenaufruf für alle, unsichtbar überblendet. **Leben** (`life.js`, `places.js`): bis zu 23 Leute je Station – Gäste auf Barhockern und Bänken, Gespräche mit Abwechslung, Telefonierende, Streife, Arbeiter und Reisende unterwegs; am Aussenposten ist meist jemand unterwegs. **Schlagen** [F] trifft: Getroffene fallen, stehen auf und fliehen, Zeugen erschrecken, ducken sich oder rennen weg, Wachen heben die Fäuste. **F9:** 20 Leute mit allen Bewegungen → 100 Leute → weg. Gemessen: 100 Leute kosten rund 0,4–0,8 ms Rechenzeit, 10 Zeichenaufrufe und 0,75 Mio. Dreiecke je Bild (mit Schatten); beim Aufstellen höchstens rund 5 ms je Bild. Alte NPC-Systeme gab es im neuen Spiel keine (nur im Archiv 3.49). **Offen:** Bildrate auf echter Grafikkarte prüfen (hier nicht möglich); Leute weichen einander nur einfach aus, richtige Wegfindung kommt in 20a, Folgen von Schlägen (Ruf, Polizei) in 20b |
| 20a NPC-Tagesablauf und Wege | [x] | 4.37 | **Tagesablauf** (`js/npc/day.js`, `routine.js`): 36 Bewohner je Raumstation und bis zu 6 je Aussenposten mit eigenem Plan nach Uhrzeit – Kaffee, Arbeit, Einkaufen, Bummeln, Essen, Bar, Tanzen, Heimgehen, Schlafen; Berufe arbeiten in Schichten (Bar, Wache, Streife, Fracht, Technik). **Wege** (`nav.js`, `walk.js`): Wegfindung auf einem feinen Gitter mit Gehwegen, Treppen und Türen, Ausweichen rechts vorbei, auch vor dem Spieler; Gruppen gehen nebeneinander, Gespräche an Tischen, auf Bänken und im Stehen. **Neue Orte** (`js/models/stationlife.js`): Wohntrakt mit acht Betten, Marktstände mit Auslage und Rollladen, Tische, Bänke, Aufzug und Gehwege auf jeder Station; Aussenposten mit Schleuse und Vorplatz. Geprüft: 24 Stunden am Stück auf der Station und auf fünf Aussenposten – niemand in Wänden, jeder Weg gefunden, keiner läuft im Kreis; morgens, abends und nachts klar verschieden. **Fehlt noch:** Bildrate auf echter Grafikkarte (hier keine); die Station hat jetzt mehr Dreiecke und Zeichenaufrufe als in 4.36 (rund 260–380 statt 200–290 Aufrufe). Reaktionen, Stimmung und Gespräche mit dem Spieler kommen mit 20b, Städte mit 25a/b. |
| 20b NPC-Wahrnehmung, Stimmung, Gespräche, D-Phone | [x] | 4.38 | **Wahrnehmung und Stimmung** (`js/npc/mind.js`): Leute sehen (Sichtkegel, Wände verdecken) und hören; Anrempeln, Beleidigen, Schlagen, Stehlen und ein gezogener Laser verändern ihre Stimmung (freundlich, neutral, genervt, sauer, ängstlich, panisch), jede Person mit eigenem Temperament und Mut. **Reaktionen** (`react.js`): schimpfen, schubsen, angreifen, flüchten, Wachen ermahnen; ein Zeuge geht auf Abstand, zückt sein leuchtendes **D-Phone** und ruft an. **Gesprächsrad** mit [E] (`js/player/social.js`, `js/ui/wheel.js`): Grüssen, Fragen (Tipp, Gerücht, Weg mit Markierung), Handeln, Auftrag, Beleidigen, Entschuldigen/Beruhigen mit Erfolg je nach Stimmung. Händler kaufen und verkaufen, an der Bar gibt es Getränke, Leute haben Bitten (Ware bringen, Päckchen austragen; im Logbuch). Sprechblasen mit Übersetzung und Stimmen in einer eigenen **Fantasiesprache** je Volk. Geprüft: Anrempeln → genervt → Beruhigen wirkt; Beleidigen → Schubsen oder Prügelei, mit [E] oder erhobenen Händen zu beenden; Zeuge mit D-Phone im Bild; Maus, Tastatur und simuliertes Gamepad; 24 Stunden Tagesablauf wie in 4.37; alte Spielstände. **Fehlt noch:** Bildrate auf echter Grafikkarte und ein echtes Gamepad (hier beides nicht vorhanden). Der Anruf hat noch keine Folgen ausser der nächsten Wache, die nachsieht; Fahndung kommt mit 31. |
| 21 Schiffsverkehr | [x] | 4.39 | **Schiffs-Baukasten** (`js/models/ships/`): Jäger, Shuttle, Frachter, Space Police, Luxusjacht, Bergbauschiff, Gleiter und Lastengleiter, je ein Netz mit gemeinsamem Material, Lackierung und Name aus dem Seed. **Verkehr** (`js/traffic/`): Jede Raumstation hat ein Frachtdeck mit drei Landefeldern und Andockarm, dort starten und landen Schiffe nach festem Fahrplan; an Aussenposten landen Shuttles und Bergbauschiffe bohren. Am Himmel und im Orbit ziehen Schiffe allein, in Formation oder als Konvoi vorbei, warten, kommen aus dem Sprung oder springen weg; Gleiter fliegen tief über dem Land. Sie weichen aus, warten über besetzten Landefeldern und beschweren sich. **Funk** mit [E] im Flug (`js/player/hail.js`): Grüssen, Fragen, Handeln, Provozieren, Entschuldigen, mit Bild der Pilotin. Mutige fliegen Scheinangriffe, Ängstliche fliehen, die Space Police kassiert 25 Münzen und eskortiert mit Blaulicht. Ferne Schiffe sind Lichtpunkte, ausser Sicht gibt es nur den Fahrplan. Rechenzeit im Schnitt rund 0,15 ms je Bild und etwa 3–12 Zeichenaufrufe. **Fehlt noch:** Städte gibt es erst ab 25a, sie melden ihren Hafen dann an; Bildrate mit echter Grafikkarte, echter Controller und Klang sind nicht geprüft. |
| 22a Kreuzer aussen | [ ] | | |
| 22b Kreuzer innen | [ ] | | |
| 23 Zivilisationsspuren | [ ] | | |
| 24a Stadt-Baukasten: Strassen und Gebäude | [ ] | | |
| 24b Stadt-Baukasten: Innenräume, Vibe, Fahrzeuge | [ ] | | |
| 25a Luna City: Aufbau | [ ] | | |
| 25b Luna City: Leben und Aktivitäten | [ ] | | |
| 26a Kometenstadt | [ ] | | |
| 26b Wüsten-Handelsstadt | [ ] | | |
| 26c Baumstadt | [ ] | | |
| 26d Hafenstadt | [ ] | | |
| 26e Wolkenstadt | [ ] | | |
| 26f Dörfer und Aussenposten | [ ] | | |
| 27a Bars und Clubs | [ ] | | |
| 27b Stripclubs und Casinos | [ ] | | |
| 28 Läden | [ ] | | |
| 29 Raumhafen-Personal | [ ] | | |
| 30 Nahkampf und Waffen | [ ] | | |
| 31 Fahndungssterne | [ ] | | |
| 32 Space Police | [ ] | | |
| 33 Stehlen | [ ] | | |
| 34a Kreuzer überfallen | [ ] | | |
| 34b Kreuzer stehlen und fliegen | [ ] | | |
| 35a Multiplayer: gemeinsame Welt | [ ] | | |
| 35b Multiplayer: PvP und Zusammenspiel | [ ] | | |
| 36 Klang und Musik | [ ] | | |
| 37a Durchspielen und Bugs | [ ] | | |
| 37b Balance und Leistung | [ ] | | |

**Getroffene Entscheidungen** (Technik aus Prompt 00, Wünsche von Diego unterwegs):
- **Bäume und Wolken 4.42 (Diego: „Bäume und Wolken“, offene Punkte aus 4.41):** Kein Fahrplan-Prompt. **Warum die Kronen schwarz waren:** (1) derselbe Rückseiten-Fehler wie beim Gras (three.js dreht die Normale um, die Hälfte der Blatt-Karten war von innen beleuchtet), (2) ein fester, eckiger Kronenkern, der als dunkle Kugel zwischen den Blättern stand, (3) volle Schatten im Laub. **Licht:** neuer Baustein `leafLight()` in `js/render/foliage.js` – beide Blattseiten gleich hell, 36 % des Sonnenlichts kommen durch den Schatten, weiches Licht auf der abgewandten Seite, Aufleuchten gegen die Sonne. Gilt für Laub, Nadeln, Büsche und die Blatt-Karten der Riesenbäume. **Laubbäume:** drei Wuchsformen (`FORMS`: Eiche, Linde, Ahorn) aus 11–12 Laubballen an Ästen, kein Kern mehr, Blätter 10–20 cm statt 16–29 cm (Laub- und Nadel-Textur neu, 512 Pixel, `LEAF_TEX`), Helligkeit je Ecke (`shade`). `alphaToCoverage` für weichere Blattränder wurde probiert und verworfen: helle Himmelspunkte in der ganzen Krone. **Tannen:** 21 Astlagen aus durchhängenden, dachförmigen Ästen (`fanBranch`), kein Kegel mehr im Innern. **Fern-Stufe:** runde statt eckige Kronen, Farbe an die nahe Stufe angepasst. Baumhöhe, Platz, Nummer und Ausbeute sind gleich geblieben, alte Welten und abgebaute Bäume passen weiter. Dreiecke je nahem Laubbaum rund 1880 statt 1280, Tanne 1160 statt 890, Beerenstrauch 2060 statt 3340; ein Zeichenaufruf weniger je Baumart. **Wolken:** Der Strahl geht grob durch klare Luft und mit einem Viertel der Schrittweite durch Wolken; vorher waren die Schritte überall gleich grob, und der Versatz je Pixel stand als Strichmuster in den Wolken. Der Versatz wiederholt sich jetzt alle 4 × 4 Pixel, ein kurzer zweiter Durchgang mittelt genau darüber. Nahe Wolken haben eine Feinheit mehr. Der Wolken-Anteil am Bild kostet im Software-Test rund 20–50 % mehr als vorher; auf echter Grafikkarte nicht gemessen. Kein zeitliches Glätten (Nachziehen bei schneller Bewegung, hier nicht prüfbar). **Geprüft:** eigener Prüfstand mit dem Licht des Spiels (Bäume nah, von unten, gegen die Sonne, nahe neben ferner Stufe; Wolken in sieben Ansichten; Niedrig, Hoch, Ultra; Abend) und das Spiel selbst auf der Erde. **Offen:** Bildrate auf echter Grafikkarte, Stämme wirken im Gegenlicht sehr dunkel, Blumenstängel fast schwarz.
- **Gras und Hügel 4.41 (Diego: „Gras und Hügel“, zweiter Punkt aus dem Spieltest der 4.39):** Kein Fahrplan-Prompt. **Ursache des grellen Grases:** Halme, Schilf, Farne und Bodendecker haben die Normale „nach oben“; three.js dreht sie auf Rückseiten um, darum war die Hälfte aller Halme fast schwarz und die andere doppelt so hell wie der Boden. Jetzt sind beide Seiten gleich beleuchtet (`upLit` in `js/world/grass.js`), Rückseiten nur 12 % dunkler, dazu leichtes Gegenlicht gegen die Sonne. **Halme:** Ein Büschel hat 6 lange und 8 kurze schmale Halme, die erst im oberen Drittel spitz zulaufen, darunter dürre, dazu ein Blütenstängel mit Rispe bei rund jedem dritten Büschel (der Zufall kommt aus der Farbe des Büschels, damit nichts springt, wenn der Ursprung wandert). 74 statt 72 Dreiecke je Büschel, gleich viele Büschel. Ferne Halme macht der Shader breiter (`aBlade`, bis 3,4-fach bei 34 m), sonst wären sie dünner als ein Bildpunkt. **Farbe:** Halme sind rund 1,3-mal so hell wie der Bewuchs am Boden (`GRASS_COLOR` in `florabuild.js`), vorher doppelt. **Wiesen-Ton:** `shape.meadow()` (−1 saftig … +1 trocken; Massstäbe 430 m, 95 m und 19 m, kleine Flecken gehen in groben Kacheln in den Mittelwert) färbt Boden (`tilebuild.js`, zusammen mit der Biom-Farbe je Ecke) und Gras (`florabuild.js`) gleich; trockene Flecken sind niedriger. **Boden:** Bewuchs aus der Nähe mit mehr Kontrast, dazu Tupfen in zwei Massstäben (21 m und 150 m, beide teilen die 1050 m der Textur-Koordinaten) bis in die Ferne. Biom-Farbe „Wiese“ etwas wärmer. Regeln dazu in `docs/STIL.md`, Abschnitt 12. **Nebenbei:** Die F3-Anzeige zeigte bei sichtbarer Sonne nur den Lens Flare (11 Zeichenaufrufe, 22 Dreiecke); sie zählt jetzt alle Durchgänge eines Bildes (`drawn` in `renderer.js`). **Geprüft:** Erde (Wiese an der Hütte) und Asar (fremde gemässigte Welt), je drei Blickwinkel vorher und nachher, Konsole ohne Fehler. **Nicht geprüft:** echte Bildrate, andere Biome (Steppe, Tundra, Sumpf, Küste) und Welten mit exotischem Bewuchs nur über die gemeinsame Farbrechnung, nicht im Bild. **Offen:** Baumkronen wirken sehr dunkel und Wolken zeigen Streifen (beides erledigt mit 4.42), Blumenstängel fast schwarz. Nur im Code gesehen: Die grossen Flecken der Felswände (`tri(tRock, …, 70.0)`) nutzen einen gedrehten zweiten Massstab, der die 1050 m nicht teilt – sie springen vermutlich leicht, wenn die Textur-Koordinaten umbrechen.
- **Feinschliff 4.40 (Diego: „Was kann man verbessern“, nach einem Spieltest der 4.39):** Kein Fahrplan-Prompt, vier Nachbesserungen. **Inventar-Taste:** Sie schloss das Inventar und öffnete es im selben Moment wieder. Jetzt gilt allgemein (`js/core/input.js`): Nach dem Ende einer Pause zählen neue Tastendrücke erst ab dem übernächsten Bild, gehaltene Tasten wirken sofort weiter. Das Inventar fragt die aktuelle Belegung statt fest Tab. **Erster Eindruck:** Am ersten Tag einer Welt bleibt es bis 18 Uhr klar (`CLEAR_SLOTS` in `weather.js`); das hängt weiter nur an Seed und Uhrzeit und steht nicht im Spielstand. Damit ist „kein Zwangs-Sonnenschein“ aus 4.25 ersetzt. **Licht im Wolkenschatten:** `cloudShade()` in `atmosphere.js` rechnet den Wolkenschatten des Shaders im Hauptprogramm für die Stelle der Kamera nach; der Renderer hebt damit Belichtung (bis × 1,7) und Streulicht (bis × 1,6) an, weich nachgeführt wie ein Auge. Bei dunklem Wetter (Regen, Gewitter, Asche) wirkt es schwächer, nachts halb so stark. Vorher war ein bewölkter Vormittag auf einer Dschungelwelt fast schwarz. F3 zeigt den Wolkenschatten. **Lautstärke:** Regler unter Einstellungen → Klang (`settings().volume`, 0–1, Standard 0,9 = bisherige Lautstärke; die Stärke wächst mit dem Quadrat des Reglers), mit kurzem Probeton, weil der Hauptregler in Pause und Menü zu ist. Erledigt damit den offenen Punkt aus 06b. **Ladebildschirm** (`#boot` in `index.html`, `js/ui/boot.js`): deckt die Seite ab, bis die Module geladen sind und das Gelände der Menü-Szene steht (höchstens 10 s, Notbremse nach 20 s); das Menü dahinter ist solange gesperrt (`inert`). Der Balken wächst über `transform`, damit er sich auch bewegt, während das Spiel beim Start rechnet. Lässt sich das Spiel nicht laden, steht dort eine Meldung mit „Neu laden“ (holt alle Module frisch). Nebenbei: Der Hinweistext zur Grafikstufe „Hoch“ nannte Umgebungsverdeckung, die es nur auf „Ultra“ gibt. **Nicht geprüft:** Klang (der Test-Browser hat keinen Ton), echte Grafikkarte, echter Controller. **Offen aus dem Spieltest:** Gras wirkt grell und gleichförmig, ferne Hügel kahl (erledigt mit 4.41), an der Hütte 8–12 Mio. Dreiecke auf „Hoch“, keine Sicherung des Spielstands, `main.js` ist mit 1600 Zeilen zu gross.
- **Schiffsverkehr 4.39 (Prompt 21):** Der Verkehr hängt an der **Uhrzeit und am Seed**, nichts davon steht im Spielstand. Zwei Arten von Flügen: **Häfen** mit Liegeplätzen und festem Fahrplan (`ports.js`; Raumstation und Aussenposten, Städte ab 25a rufen `traffic.addPort()` auf) und **Durchgangsverkehr**, der rund um den Spieler am Rand der Sicht entsteht (`ambient.js`). Eine Flugbahn (`path.js`) kennt zu jeder Zeit Ort und Tempo, darum kostet ein Schiff ausser Sicht fast nichts. Ab 16 km Höhe zieht der Verkehr mit dem Spieler mit, sonst sähe man bei Orbit-Tempo nie ein Schiff. Alle Schiffe eines Typs sind ein Zeichenaufruf (`InstancedMesh`), dazu je einer für Lichtpunkte, Abgasstrahlen und Kondensstreifen. Beim **Funken** bremsen beide Schiffe ab und die Libelle legt sich von selbst daneben (eigener Spielzustand `hail`, das Spiel läuft weiter); der Fahrplan des Schiffs verschiebt sich um die Wartezeit. Piloten nutzen Stimmung und Gesprächsrad der NPCs. Noch schiesst niemand (Waffen kommen mit Prompt 30): Angriffe sind Scheinangriffe ohne Schaden. **Haken für Prompt 31:** Bus-Ereignis `traffic:offence` mit `kind`, Schiff und `police`. Nebenbei behoben: ein Fehler in der Atmosphäre beim Blick aus dem Weltraum, und Ritzen im Gelände zeigten auf trockenen Welten Meerblau.
- **Umgang mit Leuten 4.38 (Prompt 20b):** Stimmung besteht aus drei Zahlen (Ärger, Angst, Sympathie), die von selbst abklingen; die sechs Stimmungen sind nur Namen für Bereiche davon. Sie gelten **für die laufende Sitzung** und stehen nicht im Spielstand, gespeichert werden nur angenommene Bitten (`mis.folk`, freiwilliges Feld, darum kein neues Format). Ein Gespräch ist ein eigener Spielzustand `dialog`: Das Spiel läuft weiter, nur die Figur steht still; das Fenster `talk.js` bleibt der Geschichte vorbehalten. Wer mitten im Streit angesprochen wird, hört **sieben Sekunden** zu, sonst geht es weiter. Niemand schlägt den Spieler bewusstlos: Bei 45 Leben hört jeder auf. Höchstens ein Anruf gleichzeitig. **Haken für Prompt 31:** Bus-Ereignis `npc:call` mit `phase` start, done (Polizei weiss Bescheid) oder break (verscheucht, beruhigt), dazu `deed` und die Person. Stehlen geht geduckt am Marktstand, einen Laser zieht man, indem man die Abbau-Taste ohne Ziel hält. Kein Weiterverkauf mit Gewinn: Händler verlangen mehr, als irgendwer zahlt. Im Gespräch hellt der NPC-Shader das Gesicht gegenüber sanft auf (`setFaceLight`), das spart eine zusätzliche Lampe. Nebenbei behoben: Die Sonne blendete nachts durch Boden und Wände der Raumstationen.
- **Tagesablauf 4.37 (Prompt 20a):** Der Ablauf hängt allein an der **Uhrzeit des Ortes und am Seed**, nichts davon steht im Spielstand: Wer später wiederkommt, findet jede Person dort, wo sie um diese Zeit hingehört. Drei Ebenen: Pläne und Vorhaben sind reine Daten (`day.js`), Plätze mit Art, Haltung und Besitzer stehen in `places.js`, der Weg dazwischen in `routine.js`. Neue Orte (Luna City, 25a/b) brauchen nur Plätze, ein begehbares Gitter und Bewohner. Eine Spielstunde dauert am Tag eine Minute, darum sind Aufenthalte kurz (rund 20 Sekunden bis 3 Minuten). Raumstationen haben keine Wohnungen für alle: acht Leute schlafen im Wohntrakt, die übrigen fahren mit dem **Aufzug** nach unten; am Aussenposten führt eine **Schleuse** ins Haus. Beide Türen öffnen für Leute, für den Spieler nur, wenn er davorsteht; dahinter ist nichts zu sehen. Ausgewichen wird wie auf einem echten Gehweg rechts vorbei. Der Alltag läuft nur im Umkreis von 250 m. Rechenzeit im Schnitt 0,3 ms je Bild, Wege werden nacheinander gesucht (im Schnitt 4 ms, längster 15 ms). Farbige Kleinteile (Ware, Bücher, Stoffe) teilen sich Materialien mit Ecken-Farben (`MAT.cloth`, `MAT.glaze`, `MAT.vertex`). Eigene Materialien eines Gebäudes (Schilder, Landefeld) sind mit `own()` markiert und werden beim Verlassen freigegeben; vorher blieben je Besuch einige Bilder im Speicher.
- **NPC-Bewegungen 4.36 (Prompt 19b):** NPCs haben ein **eigenes Bewegungssystem**; `js/player/anim.js` gilt nur noch für die Spielfigur. Grund: 100 Leute gehen nur mit einem schlanken Skelett (`js/models/npc/skeleton.js`), das direkt in eine gemeinsame Textur schreibt, und mit einer einzigen Grund-Bewegung je Bild. Weiche Übergänge entstehen, indem der Unterschied zur neuen Haltung gedämpft ausklingt. Mittlere und ferne Stufe sind `THREE.BatchedMesh` mit gemeinsamer Gelenk-Textur; wer weit weg und noch nicht gebaut ist, trägt vorübergehend das Netz eines Berufskollegen. Anzahl der vollen und mittleren Modelle hängt an der Grafik-Stufe (`npc: [nah, nah + mittel]` in `renderer.js`), alle andern sind fern. Schatten kommen immer vom einfacheren Netz. Haltungen werden fern und hinter der Kamera seltener berechnet. Alles, was Leute tun, hängt am Platz (`do`, `mates`, `path`, `seat` in `js/npc/places.js`); 20a kann darauf Tagesablauf und Wegfindung aufbauen, Handlungen wie Flucht und Sturz stehen als `ACTS` in `life.js`. Figuren entstehen in kleinen Schritten (`Mold.todo`, längster Schritt vorher bis 49 ms, jetzt meist unter 4 ms). Wer flieht, bleibt auf dem Deck und kehrt danach an seinen Platz zurück. Nichts davon steht im Spielstand.
- **NPCs 4.35 (Prompt 19a):** Der Prompt verlangt „stilisiert, rund“, gilt aber seit dem 02.12.2026 als überholt: Die Figuren sind **realistisch mit freundlichen Zügen** (Regeln in `docs/STIL.md`, Abschnitt 10). Anders als die Spielfigur ist ein NPC ein durchgehendes Netz mit Gelenk-Gewichten (`SkinnedMesh`), alle teilen sich ein Material; Muster (Stoff, Haut, Fell, Pailletten) rechnet der Shader, Abzeichen liegen in einer gemeinsamen Bildtafel. Die Gelenke heissen wie bei der Spielfigur, darum passen alle Bewegungen aus `js/player/anim.js`. Köpfe entstehen aus Abstandsfunktionen. Aussehen kommt nur aus dem Seed des Platzes, darum kein neues Spielstand-Format. Gebaut wird nach und nach (höchstens 3 ms je Bild, nächste Figur zuerst, ab 130 m), freigegeben ab 420 m. `dna.fine` regelt die Feinheit des Netzes (im Spiel 0,78, rund 15 000–20 000 Ecken) und ist der Haken für die Detailstufen in 19b. Auf luftlosen Welten tragen Leute keinen Helm: Das Lichtband der Stationen und Aussenposten hält die Luft (nur der Spieler trägt immer Anzug). Keine Kinder, Bühnenkostüme bleiben bedeckt.
- **Schiff und Missionen 4.34 (Prompt 18):** Kein neues Spielstand-Format: `mis` (Merker `f`, Schritt `i`, Nebenaufträge, Lieferungen, verfolgter Auftrag, Funkverlauf, abgebaute Kristalle `taken`) und `disc` (Entdeckungen) stehen in den Daten der Welt. Alle Texte, Kosten und Belohnungen stehen in `js/player/story.js`, die Logik in `missions.js`. Fortschritt hängt an Merkern, nicht an der Reihenfolge: Wer das Wrack zufällig zuerst findet, überspringt die Spuren. Das gefundene Schiff **ist** das bisherige Schiffsmodell; es gibt kein zweites. Reparatur: Rumpf (8 Eisenbarren, 4 Cyberkristalle), Elektrik (6 Kupferbarren, 4 Glas, 8), Antrieb (6 Bauteile, 10), Energiekern (4 Elektronik, 16); bezahlt wird aus Inventar und Lager. Damit braucht man die Basis bis zur Montagehalle (Level 5), Nebenaufträge liefern die Erfahrung dafür. Welten von früher **mit** Schiff beginnen bei „Zu den Sternen“, ihr Wrack ist schon weg; Welten **ohne** Schiff beginnen beim ersten Funkspruch, schon Gebautes gilt als erledigt. Bäume und Felsen auf der Absturzstelle verschwinden in alten Welten. Markierungen für Orte an der Absturzstelle gibt es nur auf dem Startplaneten. In der Höhle passt sich das Auge an (`setIndoor` in `renderer.js`), statt vieler Lampen; nachts beleuchtet ein gezeichneter Schein den Boden im Kristallfeld. Gespräche (`js/ui/talk.js`) sind allgemein gebaut (Knoten mit Text, Material, Antworten) und für die NPCs ab Prompt 19 gedacht.
- **Felder, Abwesenheit, Ausbau 4.33 (Prompt 17c):** Kein neues Spielstand-Format: `base.v` = 2 und `base.at` (Zeitpunkt des letzten Rechenschritts), je Feld `crop`, `g` (Wachstum 0–1), `feed` (Dünger gewünscht), `fed`, je Erntemaschine `job`, `k`, `load`, je Maschine `mod` { tempo, ertrag }. Alte Gewächshäuser werden zu Beeren mit gleichem Stand, alte Terminals verkaufen die neuen Waren mit. Abwesenheit rechnet mit derselben Funktion wie das Spiel (`simBase`), nur in Schritten von 5 s; darum passt die Menge ohne eigene Formel. Jede Lücke über 4 s wird nachgeholt (Fenster, Pause, Hintergrund, geschlossenes Spiel); ab 1 Minute meldet eine Zeile, ab 5 Minuten ein Fenster. Verkäufe in der Abwesenheit geben nur ein Viertel der Erfahrung, sonst wäre man nach einer Nacht 30 Level weiter. Auch das Beet am Hof wächst jetzt in Abwesenheit. Fällt der Strom aus, stehen Maschinen; Felder ohne Technik wachsen weiter, ein Gleiter fliegt seine Runde noch zu Ende. Pflanzen sind je Art eine Form mit Wachstum im Shader (`js/models/crops.js`, Instanzen in `js/world/farm.js`). Zusammenfassen (`js/world/batch.js`): je Material eine Form für die ganze Basis, neu gebaut 1,2 s nach dem letzten Umbau, höchstens 2,5 ms je Bild; beim Abriss verschwindet nur der Abschnitt. `bake()` behält jetzt gemeinsame Ecken (Index) und Ecken-Farben, wo das Material sie braucht. Bänder: `planSteps()` und `transport.build()` arbeiten in Häppchen (3,5 ms je Bild), bis dahin laufen die alten Bänder weiter. Das Gelände fordert keine Kacheln mehr an, die es wegen der Obergrenze nie zeigen könnte (vorher baute es im Stillstand endlos rund 15 je Sekunde). Test-Hinweis: Im Browser ohne Bildschirm erzeugt der gefangene Mauszeiger Millionen leerer Ereignisse und füllt den Speicher; im Test `requestPointerLock` abschalten.
- **Fabriken 4.32 (Prompt 17b):** Gerechnet wird nur mit Zahlen im Lager der Basis, die Waren auf den Bändern sind Anzeige (im Takt der echten Förderung) – so läuft die Kette auch auf anderen Planeten und später offline gleich. Kein neues Spielstand-Format: Fabrik `rcp` ('auto' oder Ware), `job`, `k`; Terminal `tx`, `sell` { Ware: bleibt im Lager }, `got`. Wege werden nie gespeichert, sondern nach jeder Änderung neu geplant (A* auf 25-cm-Raster, bis 10 Reihenfolgen, wenigste Drohnen gewinnt). **Anteil je Ware** (`shareOf`): in Basen mit Fabrik oder Terminal darf keine Ware das Lager allein füllen (Lager ÷ (Arten + 1)); soll das Terminal mehr behalten, bekommt diese Ware mehr Platz, zusammen höchstens das halbe Lager. Ohne das blieb die Kette stehen. Schiffsteile werden nur auf ausdrückliche Wahl gebaut und nie von selbst verkauft (später für das Schiff). Sand kommt als Nebenprodukt aus Bohrern, weil Glas sonst von Hand gesammelt werden müsste. Ein Lager hat 7 Anschlüsse; liefernde Maschinen teilen sich Sammelbänder, Fabriken haben Vorrang. EP für Verkäufe: 1 je 10 Münzen.
- **Abbau 4.31 (Prompt 17a):** Vorkommen sind kein Teil des Fels-Systems, sondern ein eigenes Raster aus dem Seed (`deposits.js`, 50-m-Zellen, etwa jede dritte mit Vorkommen, nur bis 20 km um den Ankunftsort, wo „oben“ +Y ist – wie bei den Basen); auf dem Startplaneten liegen Gold, Eisen, Kupfer höchstens ~21 m von der Hütte (im ersten Baugebiet) und eine Gasquelle bei ~30 m (erst mit dem Haus erreichbar). Bäume und Felsen wachsen nicht auf Vorkommen (in alten Welten verschwinden dadurch einzelne Bäume). Die Erzfelsen der Vorkommen kommen als Instanzen aus `rocks.preview()` (gleiche Farben und Shader wie die Felsen des Planeten). Kein neues Spielstand-Format: je Basis `store` (Lager), je Maschine `res`, `y` (Förderung je Minute, beim Bauen festgelegt), `d` (Vorkommen), `on`, `buf` (Behälter), `acc`, `tx`. Alle Basen werden im Sekundentakt simuliert, solange gespielt wird (auch im Schiff und auf anderen Planeten); offline kommt mit 17c. Stromnetz ohne Rangfolge: reicht die Erzeugung nicht, steht alles; ausgeschaltete Maschinen brauchen keinen Strom. Erst in den Behälter, alle 12 s ins Lager (so sieht man den Füllstand arbeiten). [E] an der Maschine schaltet; nur wenn das Lager fehlt oder voll ist, nimmt [E] den Behälter ins Inventar. EP gibt es beim Herausnehmen (1 je 5 Stück), nicht beim Fördern. Lichter der Maschinen sind Leuchtflächen, keine Punktlichter.
- **Basis 4.30 (Prompt 16):** Bauen ist ein eigener Zustand `build` (Figur läuft weiter, Kamera wie zu Fuss). Kein neues Spielstand-Format: `base` (Stufe Hauptgebäude, Gebäude je Planet `sys:name`) steht in den Daten der Welt. Kosten nur aus Rohstoffen, die man früh findet (Holz, Stein, Fasern, Sand, Moos) plus Münzen und Mindest-Level. Jedes Gebäude behält über alle Stufen seine Grundfläche, damit Ausbauen nie mit Nachbarn kollidiert; Ausbauen braucht eine Werkstatt. Der Platz für Haus und Zentrale hinter der Hütte ist von Anfang an reserviert. Auf anderen Planeten nur mit Basis-Bake in der Nähe des Landeplatzes bauen (nicht auf Stationen, Gasriesen, bei Aussenposten). Kleine Pflanzen auf der Grundfläche verschwinden beim Bauen, Bäume und grosse Felsen muss man abbauen. Gras bekommt gedrehte Rechtecke als Löcher. Gewächshaus wächst nur während man spielt.
- **Tutorial 4.29 (Prompt 15):** Kein neues Spielstand-Format: `camp` (Werkzeug, Beet, Sammelmaschine), `prog` (EP, Münzen) und `tut` (Schritt, fertig, Startgeld bezahlt, Mission) stehen in den Daten der Welt. Welten von vor 4.29 gelten als „Tutorial vorbei“, haben das Werkzeug und keine Mission (sie haben ihr Schiff schon). Die Schritte belohnen nicht selbst; EP kommen aus den Taten, damit Level überall gleich funktioniert (Level 2 bei 250 EP, dann +350, +450 …). Der Hof (Beet-Pflanzen, Maschine, Kiste) wird getrennt von der Hütte gebacken und klein neu gebaut; nur das erste Bepflanzen baut die Hütte neu (Unkraut weg). Die Reparatur-Logik ist aus `main.js` nach `js/player/camp.js` gezogen. Beet und Maschine wachsen nur während man spielt (Offline-Fortschritt kommt mit 17c).
- **Hütte 4.28 (Prompt 14):** Die Hütte ersetzt auf dem Startplaneten den Aussenposten samt Landefeld (gleicher Platz aus `outpostSite`, darum bleiben Bäume und Felsen gleich weggeräumt); die Menü-Welt zeigt weiter den Aussenposten mit Schiff, Asteroiden behalten den Bergbau-Posten. Gras wächst nur unter Hütte und Veranda nicht (Radius 5,2 m), Garten und Gerümpel stehen im echten Gras. Der ganze Platz ist ein Modell in Hütten-Koordinaten und wird je Zustand neu gebacken (kein Austausch einzelner Teile). Kein neues Spielstand-Format: `hut` (0–3) und `shipOwned` stehen in den Daten der Welt, `ship` ist ohne Schiff `null`; fehlt `shipOwned` (alter Spielstand), gehört das Schiff dazu. Reparatur-Kosten nur aus Holz, Fasern und Stein (gibt es auf jedem Startplaneten). Alte Story-Texte gab es in der neuen Code-Basis nicht mehr; entfernt wurde die Begrüssung „Willkommen in … dein Startplanet …“ bei neuen Welten. Kleine Staubwolke (`particles.puff`) und Hammerklang (`hammer()`) für Bau-Momente, auch für spätere Prompts.
- **Laden nach einem Update 4.27 (Diego: konnte nach 4.26 nicht spielen):** Der Browser mischte alte (bis 10 Minuten zwischengespeicherte) und neue Module, das Spiel brach beim Start ab. Jetzt lädt ein kleines Skript in `index.html` nach jedem Versionswechsel alle eigenen Module einmal frisch vom Server (Liste aus den import-Zeilen ab `main.js`, auch die Worker), merkt sich die Version in `localStorage['digosky.code']` und startet erst dann das Spiel. Damit ist die Entscheidung von 4.22 („bis zu 10 Minuten alt“) erledigt.
- **Spielfigur 4.26 (Prompt 13):** Keine Skelett-Animation aus Dateien: die Figur ist ein Baum aus Gruppen (Gelenke), jede Bewegung eine Funktion im Code, gemischt mit Gewichten (Grund-Bewegungen) und Teil-Bewegungen für einzelne Gelenke. Gesicht sichtbar durch ein Glasvisier (im realistischen Stil, Entscheidung vom 02.12.). Aussehen (`look`) steht in der Welt neben `thumb`, kein neues Spielstand-Format; alte Welten bekommen den Standard-Anzug. Kamera-Taste `camera` gilt jetzt zu Fuss und im Schiff; neue Aktionen `dance` (X / Steuerkreuz rechts) und `phone` (T / Steuerkreuz unten). Die Ich-Sicht wird mit dem Ort gespeichert (`view` in `foot`). Das Schiff ist für die Kamera eine Reihe von Kugeln (kein eigenes Kollisionsmodell). Zufällige Figur im Editor nutzt `Math.random()` (gehört nicht zur Welt).
- **Speichern am Ort 4.25 (Prompt 12):** Kein neues Spielstand-Format: der Startplanet steht als `start` in den Daten der Welt, das Vorschaubild als `thumb` (Data-URL, ~8–15 KB) direkt in der Welt. Fehlt `start` bei vorhandenen Daten (alte Spielstände), ist die Erde der Start. Der Aussenposten steht nur auf dem Startplaneten (`terrain.home`); das Aussehen der Erde bleibt an der Erde des Heimatsystems (`profile.earth`) – die beiden sind jetzt getrennt. Unsicher ist nur Lava oder Säure (Wasser trägt Schiff und Figur). Das Vorschaubild wird direkt nach dem Zeichnen im selben Bild aufgenommen (kein `preserveDrawingBuffer`, kostet keine Leistung), nicht unter der Ladeabdeckung, nicht im Hyperraum-Tunnel und nicht bewusstlos. Wetter beim Start bleibt aus Seed und Uhrzeit (kein Zwangs-Sonnenschein; seit 4.40 ist der erste Tag bis 18 Uhr klar).
- **Leben und Ausdauer 4.24 (Prompt 11):** Werte leben in `vitals.js` (eigenes Objekt je Figur, Schaden über `damage()`, Bus meldet `player:hurt` und `player:down`). Kein Tod mit Verlust: bei 0 Leben wacht man neben dem eigenen Schiff auf. Gespeichert wird nur das Leben (`hp` in `foot`, kein neues Spielstand-Format); Ausdauer startet voll. Gleiten = Sinkrate begrenzt statt eigener Physik. Flammen-Shader gleichen die Belichtung aus (`1,1 / toneMappingExposure`), damit sie bei Tag und Nacht gleich kräftig wirken; die ersten 3 Bilder werden sie unsichtbar mitgezeichnet, damit beim ersten Zünden nichts ruckelt.
- **Hyperraum 4.23 (Prompt 10):** Gesprungen wird nur im Schiff, frei in der Luft und mindestens 400 m über Grund (kein Zwang, erst ins All zu fliegen). Ziele sind begehbare Körper und Stationen, im eigenen System genauso wie in anderen. Ankunft immer im Himmel des Ziels (kein gespeicherter Ort je Planet mehr: `spots` fällt weg, Spielstand-Format bleibt; das Sprungziel steht als `jt` in der Welt). Der Tunnel ist eine eigene kleine Szene (Hintergrund-Shader + Schiff mit gleich aufgebautem Licht, damit keine Shader neu übersetzt werden); in der Zeit wird die Welt nicht gezeichnet, aber Gelände und Ursprung laufen am Ziel weiter. Leuchten im Shader statt Bloom (Entscheidung 4.01 bleibt). Lichtlinien und Blitz sind ein flaches Bild über allem (wie der Lens Flare). Galaxie-Ebene steht 60° schräg zur Bahnebene (Richtung zu fremden Sternen am Himmel).
- **Browser-Speicher 4.22:** GitHub Pages erlaubt 10 Minuten Zwischenspeichern. `css/style.css`, `js/main.js` und `version.js` bekommen darum in `index.html` bzw. `main.js` die Kennung `?v=X.XX` (bei jeder Version hochzählen); die Versionsnummer im Menü setzt `main.js`. Andere Module können nach einem Update bis zu 10 Minuten alt sein (ohne Build nicht ganz zu verhindern).
- **Landen 4.21 (Prompt 09b):** Kontakt über drei Punkte (Fahrwerksbeine bzw. Bauch), Bodenebene aus diesen Punkten, Ausrichten an der Ebene; Wasser- und Lava-Oberfläche gelten als Boden (`altitude` misst schon dorthin), Art des Bodens aus `heightDir` und `shape.water`. Schaden = (Sinkrate − 4) × 0,065 + (Quer-Tempo − 9) × 0,01 + Neigung über 22° + Bauch-Zuschlag, ab 70 m/s mindestens 60 %. Kein Tod und kein Totalausfall (bei 0 % noch 40 % Leistung), damit man nie festsitzt. Landeplätze liefern `floorBelow`, `onPad`, `padDist` und `padLights`; Aussenposten-Feld ist eine quadratische Platte (passt zur Kästen-Kollision der Figur). Effekt-Partikel dürfen `Math.random()` nutzen (gehören nicht zur Welt). Die Stations-Rettung greift nur, wenn man zuletzt auf dem Deck stand.
- **Flugmodell 4.20 (Prompt 09a):** Keine harten Zonen-Schalter: Luft-Wirkung `A = Dichte × (1 − Höhe/80 km)²`, Schwebe-Anteil aus Höhe und Tempo; alle Kräfte werden damit gemischt. Höhe für Luft und Zonen = über dem Gelände, Höhe für Schweben und Tempo-Grenze = über Boden oder Deck (an Stationen wird man langsam). Tempo-Grenzen statt eines Massstabs: Schub wirkt nur bis zur Grenze, darüber bremst Luft (stark) oder Assistenz (sanft) – so entsteht der Eintritt von selbst. Im All gleicht der Bordrechner die Schwerkraft ganz aus, in der Luft Auftrieb (ab ~25 m/s) und Schwebe-Düsen (mind. 55 %). Wind kommt aus der Wetter-Stärke, Richtung fest wie die Wolken. Cockpit: Rumpf und Kanzel werden ausgeblendet, Nahebene dort höchstens 0,5 m. Wegpunkte zeigen nur auf Ziele im eigenen System (Bahnen aus `skybodies.dirTo`).
- **Himmelskörper 4.19 (Prompt 08):** Eine Ekliptik in km (1 AE = 1,5 · 10⁸ km); sie wird so in den Himmelsrahmen gelegt, dass die Sonne dort steht, wo der Tageszyklus sie hat (`SUN_SKY`, `ECLIPTIC_N` in `daycycle.js`). Monde, Planeten, Kometen und Gürtel werden im Himmels-Shader gezeichnet (Kugeln und Ringe per Strahl-Schnitt, höchstens 8 Scheiben, 8 Punkte, 2 Kometen), nicht als 3D-Modelle – so stimmen Grösse, Phase und Lage auf jede Entfernung. Umlaufzeiten sind stark gekürzt (Spielbarkeit). Lens Flare als eigenes, flaches Bild statt Bloom (Entscheidung 4.01 bleibt). Kleine Körper (Komet, Asteroid) nutzen das normale Gelände mit Profil `lumpy` (Form aus Rauschen über die Richtung, Krater nach Radius); Schwerkraft beim Laufen mindestens 0,3 g. Gasriesen haben kein Gelände (`profile.noGround`, keine Kacheln): Boden ist Höhe 0, der Himmel zeichnet dort die Bänder, die Wolkenschicht liegt darunter; betreten werden sie nur über die Plattform (höchstens 1,2 g). Stationen stehen genau über dem Startpunkt eines Körpers (dort ist „oben“ +Y, die Kästen-Kollision des Aussenpostens gilt weiter); Reiseziel mit `station` im Ort, Spielstand-Format unverändert.
- **Gesteine und Rohstoffe 4.18 (Prompt 07c):** Felsen haben ein eigenes System (`rocks.js`) mit fester Nummer je Fels (Zelle × 1000 + Platz), Pflanzen bekommen ebenfalls eine feste Nummer; abgebaute Nummern stehen je Planet im Spielstand (`removed`), das Inventar als `inv` in der Welt – kein neues Spielstand-Format. Alle Gesteine teilen sich einen Shader (Textur dreiseitig, Moos, Leuchten per Ecke), Unterschiede kommen aus Form, Farbe je Ecke und Material-Art (matt, poliert, Glas, Eis, Glut, Leuchten, Kristall, Metall). Nahe Felsen fein (Ikosaeder Stufe 12), ferne grob (Stufe 4). Abbauen ist eine eigene Aktion (`mine`, linke Maustaste / LT, umbelegbar); beim Abbauen wird der Fels als Einzel-Mesh herausgelöst, damit er wackeln und schrumpfen kann. Formationen (Bögen, Säulenfelder, Findlinge, Schwebefelsen) und Felsen über 3,4 m sind Landschaft und nicht abbaubar. Ausbeute wird aus der Nummer des Objekts gewürfelt (gleiches Ergebnis bei gleichem Fels).
- **Exotische Pflanzen 4.17 (Prompt 07b):** Die Erde behält ihre Laub- und Nadelbäume unverändert; exotische Pflanzen gibt es nur auf anderen Körpern (`profile.plants` aus dem Steckbrief, `flora.exo` je Typ). Jeder Typ hat einen festen Grundbestand, die Familien des Steckbriefs kommen dazu (höchstens 8 Arten je Planet). Pflanzen sind lauter zusammengefügte Bausteine mit Farbe je Ecke statt Texturen (nur das Laub der Riesenbäume nutzt Blatt-Karten); vier Teile je Pflanze (matt, glänzend, leuchtend, Laub) teilen sich die Instanzen. Leuchten ist ein Emissions-Anteil, der nachts über `ATMO.camDay` stärker wird (keine Punktlichter). Eine gemeinsame Ziehung je Stelle wählt die Art nach Biom, Gruppen-Rauschen und Menge; ein Vorab-Test über das Gruppen-Rauschen spart die meisten Höhenabfragen. Kleine Pflanzen zeigen die volle Form nur bis 160 m. Ranken (Efeu) an Ruinen werden aus dem Bauplan der Ruine gelegt (Säulen, Mauerstücke), auf Felsen per Strahl über die Oberfläche; Felsen mit Ranken sind eigene Felsarten mit eigenem Zufall, damit die Felsen selbst gleich bleiben.
- **Biome 4.16 (Prompt 07a):** Biome sind weiche Anteile (Summe 1), keine harten Grenzen, und werden in `weights()` mitgerechnet (`shape.bio`), damit Boden, Gras, Büsche und Bäume dieselben Werte sehen. Jeder Planetentyp verschiebt nur Wärme und Feuchte (`temp`, `moist` im Profil). Die Biom-Farbe wirkt nur auf die Bewuchs-Schicht; auf fremden Planeten halb so stark (deren Bewuchs hat eine eigene Farbe). Bodenpflanzen werden pro 8-m-Zelle im eigenen Worker gerechnet (nicht pro Gelände-Kachel: das feste Kugel-Raster bleibt, damit alles beim Zurückkommen gleich steht); nur ganz am Anfang rechnet das Hauptprogramm die 4 nächsten Zellen selbst. Wald-Rauschen bleibt das alte (Bäume stehen fast wie in 4.15), dazu etwas Feuchte.
- **Planetentypen 4.15 (Prompt 05c):** Ein Gelände-Profil je Körper (`terrainProfile` in `planettypes.js`) aus lauter Zahlen, damit es an die Web Worker geht; jeder Typ überschreibt nur, was bei ihm anders ist, die Erde behält genau ihr altes Aussehen. Jeder andere Körper bekommt einen eigenen Seed (Seed der Welt gemischt mit System und Name), die Erde behält den Seed der Welt (alte Spielstände bleiben gleich). Planetenmitte immer bei (0, -Radius, 0). Bis zum Hyperraum (Prompt 10) reist man direkt über die Sternenkarte; der Ort je Planet steht in `data.spots` der Welt (kein neues Spielstand-Format). Der Aussenposten steht nur auf der Heimatwelt. Auf Lava läuft man vorerst über die Kruste. Tote Monde ab 500 km Radius bekommen Maria; Helligkeit und Farbton toter Welten kommen aus ihrer Palette.
- **Wolken, Wasser, Wetter 4.14 (Prompt 06b):** Wolken als eine durchgehende Schicht um den Planeten (kein Wolken-Gitter, keine Einzel-Meshes), gerechnet im Shader aus einer 3D-Rausch-Textur; dieselbe Dichte-Funktion (`apCloud` in `atmosphere.js`) liefert die Wolkenschatten, damit beides zusammenpasst. Der teure Strahl-Marsch läuft in kleiner Auflösung, die Auflösung hängt an der Qualitätsstufe (`QUALITY.*.clouds`). Wetter ist kein Teil des Spielstands: es folgt aus Seed und Uhrzeit (gleiche Zeit → gleiches Wetter). Wetter-Liste kommt aus dem Steckbrief des Planeten (`planets.js`), Namen werden auf zehn Grund-Wetter abgebildet. Nebel und Sandsturm sind eine zusätzliche Dichte in der Atmosphären-Rechnung (Skalenhöhe über dem Boden am Ort). Klänge entstehen im Browser (WebAudio), keine Dateien. Wasser bleibt die Oberfläche der Gelände-Kacheln (kein eigenes Wasser-Mesh); Wellenzahlen teilen die Textur-Periode 1050 m.
- **Atmosphäre 4.13 (Prompt 06a):** Statt des fertigen Himmels von three.js ein eigener Streuungs-Shader; die Luftperspektive hängt an den Nebel-Bausteinen von three.js (`ShaderChunk.fog_*`, `opaque_fragment`, `lights_fragment_maps`), damit jedes Material sie ohne eigenen Code bekommt. Die Werte liegen in einem gemeinsamen Objekt `ATMO` (Struktur-Uniform, wird von three.js nicht kopiert). Sonnenlicht am Boden (6,5) und im Shader sind jetzt aufeinander abgestimmt (vorher 3,4 bei Belichtung 0,55: aus dem All wirkte das Land unter dem Dunst blass); Belichtung tagsüber 0,33. Die Uhr: der Himmel dreht sich, nicht der Planet (Spielstände bleiben gültig), Zeit steht in `data.time` der Welt (kein neues Spielstand-Format). Ein Tag dauert 24 Minuten, Nächte laufen schneller. Luna ist gut doppelt so gross am Himmel wie unser Mond. Ein Hauptlicht für Sonne und Mond (nur eine Schattenkarte).
- **Leistung 4.08 (Diego: Spiel ruckelt und flackert):** Bäume, Felsen und Gras liegen in Sektoren nach Richtung (`js/render/sectors.js`), damit alles hinter der Kamera weggeschnitten wird. Nur Bäume bis 160 m werfen Schatten. Ferne Bäume viel einfacher. Umgebungsverdeckung (GTAO) nur noch auf Ultra, Mittel/Hoch ohne Nachbearbeitung. Gelände-Kacheln mit Zeitbudget, Baum-Kacheln werden vorausberechnet. Nahebene 0,2 m. Sternenkarte zeichnet 2D auf eigenem Canvas, das 3D-Bild pausiert solange.
- **Galaxie 4.08:** Heimatsystem ist in jeder Welt gleich (handgemacht), die Galaxie drumherum kommt aus dem Seed. Gasriesen sind ein eigener Typ (nicht begehbar). Bis Prompt 05 steht die Testwelt auf der Karte für die „Erde“.
- **Gelände 4.09 (Prompt 05a):** Ein Planet ist eine Würfel-Kugel („spherified cube“), jede Seite ein Quadtree. Teilen, wenn Abstand < K × Kachelgrösse (K: Niedrig 1,6 / Mittel 1,8 / Hoch 2,0 / Ultra 2,4), feinste Stufe ~62 m Kachel ≈ 2 m Eckenabstand. Eine Kachel wird erst ersetzt, wenn alle vier feineren fertig sind. Kachel-Ecken liegen relativ zur Kachelmitte (Float32 bleibt genau), die Kachel selbst hängt am Floating Origin. Textur-Koordinaten = Zeichen-Position + Ursprung modulo 1050 m (Vielfaches aller Textur-Wiederholungen, darum keine Sprünge). Flecken kleiner als der Eckenabstand gehen in grobem Gitter in ihren Mittelwert über (kein Sprenkeln aus der Höhe). Schiff: Bewegung wird mit der Höhe grösser (Faktor 1 + Höhe/1500 m), bis das echte Flugmodell in 09a kommt. Über 2,5 km keine Pflanzen.
- **Flackern 4.10 (Diego: flackert alle paar Sekunden):** Bäume wechselten ihre Stufe (Schatten an/aus, fein/grob) nur alle 256 m auf einen Schlag – jetzt nahe Bäume alle 20 m, ferne alle 128 m mit Überlappung (keine Lücke). Beim Sprung des Ursprungs springt die Kamera im selben Moment mit (vorher rechnete das Gelände ein Bild lang mit 512 m falscher Kamera). Schatten-Raster rastet in Welt-Koordinaten ein (zuckte vorher bei jedem Ursprungs-Sprung). Gelände wirft auf allen Stufen bis 1,1 km Kachelgrösse Schatten (Hügelschatten gingen beim Stufenwechsel an und aus). Gegen Ruckler: Gras über 50 m Höhe aus, Bodenanteile fürs Gras auf 2-m-Raster, Instanzpuffer laden nur den belegten Teil hoch.
- **Planet 4.11 (Prompt 05b):** Welt-Koordinaten bleiben wie bisher (Planetenmitte bei (0, -R, 0), Spielstände passen weiter), „oben“ ist überall die Richtung von der Mitte weg. Kein gedrehter Zeichen-Rahmen (sonst würden Boden-Texturen wandern); stattdessen rechnen Himmel, Sonne, Füllicht und Umgebungslicht in einem Ortsrahmen, der etwa alle 11 km nachgeführt wird. Planetenachse (0, 1, 1)/√2, der Start liegt auf 45° Breite. Pflanzen und Ruinen liegen auf einem Raster in gleichwinkliger Würfel-Projektion (Bäume/Ruinen 256 m, Gras 8 m) und sind dadurch überall gleich, egal von wo man kommt. Über dem Meer zeigt das Gelände die Wasseroberfläche auf Höhe 0; man läuft vorerst darauf. Der Aussenposten bleibt flach am Start aufgebaut (dort ist „oben“ +Y). Rauschen ohne Hilfsfunktionen je Aufruf (sonst Speicher-Ruckler bis 900 ms). 4.12: Umgebungslicht aus dem Himmel nur noch 0,4 (vorher 0,6) – das blaue Füllicht war etwa so stark wie die Sonne und machte Sand, Fels und Wiesen grau; das ganze Licht wird in 06a ohnehin neu abgestimmt.
- ~~Grafikstil: stilisiert und malerisch nach `docs/stil/vorlage_01.png`.~~ **Ersetzt (Diego, 02.12.2026): Grafik realistisch**, Ausgangspunkt ist der Look der Beta 3.49, komplett verbessert und noch realistischer. Wo das Leitbild oben „stilisiert/malerisch“ sagt, gilt jetzt realistisch.
- **Technik (Prompt 00, Diego, 02.12.2026):** ES-Module ohne Build (`js/core`, `js/render`, `js/world`, `js/player`, `js/npc`, `js/ui`, `js/net`, `js/audio`) mit aktuellem three.js, fest auf eine Version eingestellt und samt Addons (Nachbearbeitung) im Repository unter `lib/three/` statt vom CDN. Neuanfang als Version 4.00; Versionen künftig als Git-Tags statt Dateikopien. Testen nur über lokalen Server (`.claude/launch.json`, Port 8346) oder GitHub Pages. Details: `docs/BESTANDSAUFNAHME.md`, Abschnitt 5.
- **Grafik 4.04:** Keine Tiefenschärfe (bei realistischem Stil und freiem Blick stört sie eher, kostet Leistung); dafür eine leichte Vignette. Pflanzen glänzen kaum (Glanzanteil im Shader gedämpft, sonst wirkt Laub in der Ferne weisslich). Laub-Alpha wird je Mipmap-Stufe angehoben (keine „Leiter-Bäume“ in der Ferne). Nahe Bäume haben einen dunklen Kronenkern. Ruinen erscheinen in ca. 7 % der Kacheln auf flachem Boden; dort wachsen keine Bäume. Moos ist ein eigener Shader-Baustein (`js/render/moss.js`) für alle Steine.
- **Modelle 4.05:** Alle Modelle nur aus `shapes.js` und `materials.js`, fertige Modelle in `js/models/`. Ruhende Modelle werden pro Material gebacken (`bake`). Jede Welt hat am Startpunkt einen Aussenposten (Lage aus dem Seed); dort wachsen keine Bäume, im Kern kein Gras. Feste Körper sind vorerst gedrehte Kästen (`collideSolids` in `js/world/outpost.js`), nur für die Figur; das Schiff kollidiert noch nicht mit Bauten. Stil-Regeln für Modelle in `docs/STIL.md`.
- **UI 4.06:** Hauptmenü-Hintergrund ist (noch) die Landschaft der Menü-Welt mit Aussenposten und Schiff statt eines Planeten aus dem All – der kommt, wenn es Planeten gibt. Die Szene wird per Bildausschnitt rechts neben die Knopfspalte geschoben. Einstellungen und Steuerung sind Unterfenster (immer nur ein Fenster sichtbar, Esc/B schliesst das oberste). Keine Browser-Dialoge (`confirm`) mehr; gefährliche Aktionen fragen am Knopf selbst nach.
- **Steuerung 4.02:** Das Spiel fragt nur Aktionen ab (`held/hit/value/axis/twice/look`), nie Tasten. Jede Aktion gilt nur in ihren Zuständen, in der Pause nur Pause und F3. Esc ist fest für Pause (Browser braucht Esc für den Mauszeiger), P zusätzlich. Gamepad-Sticks sind als Achsen-Hälften belegbar. Kann eine andere Aktion beim Tausch keine konfliktfreie Taste bekommen, bleibt sie ohne Taste und wird rot markiert. Bugs T1–T15 der Bestandsaufnahme sind durch den Aufbau erledigt (eine Stelle für alle Tasten, Zustände, Konfliktprüfung, vollständige Liste, kein Autostart).
- **Grafik 4.01:** Kein Bloom (der helle Himmel streute als Schleier über die Landschaft). Himmel wird zuerst und ohne Tiefentest gezeichnet. Ferne Bäume sind geschlossene Kronen-Volumen statt Blatt-Karten (Karten verschwinden in der Ferne durch Mipmaps). Blatt-Karten sind von der Umgebungsverdeckung ausgenommen (`userData.noAO`). Durchsichtige Blatt-Pixel tragen die Blattfarbe (keine hellen Säume). Standard-Grafikstufe „Hoch“.
- **Prompt 01:** Versionsname bleibt „Beta“ (Beta 4.00). Testserver `tools/devserver.py` (Port 8347, ohne Browser-Cache). Spielstand 2.0 unter `localStorage['digosky.v4']`; der alte Schlüssel `digosky` bleibt für Beta 3.49 unangetastet. Wer noch einen alten Spielstand hat, sieht im Menü einen Hinweis mit Link zu Beta 3.49.
- Vorschlag (noch nicht von Diego bestätigt): Beta 3.49 bleibt als `DigoSky_Beta_3_49.html` online und wird im neuen Hauptmenü als „Classic“ verlinkt.

---

# PHASE 0 – FUNDAMENT

## Prompt 00 – Bestandsaufnahme und Bug-Liste (keine Änderungen am Spiel)

Untersuche `index.html` komplett und schreibe `docs/BESTANDSAUFNAHME.md` mit:
1. **Systemkarte:** alle Systeme (Flug, Landen, Planeten, Luna City, Stationen, NPCs, Inventar, Basisbau, Missionen, Multiplayer, Menüs, Speichern, Audio, Gamepad …), Zeilenbereiche, Abhängigkeiten.
2. **Bug-Liste:** Konsolenfehler, Logikfehler, doppelte Tastenbelegungen, Tasten, die nicht reagieren oder zwei Dinge auslösen, Zustände ohne Ausweg, Speicherfehler, Ruckler. Mit Ort im Code und Schweregrad.
3. **Tastenbelegung heute:** Tabelle aller Tasten und Gamepad-Knöpfe je Zustand und wo sie sich widersprechen.
4. **Behalten oder ersetzen:** Empfehlung je System mit Blick auf diesen Fahrplan.
5. **Technik-Empfehlung:** eine HTML-Datei oder mehrere JavaScript-Module ohne Build (läuft auf GitHub Pages)? three.js r128 behalten oder auf eine aktuelle Version per Import-Map wechseln (bessere Shader, Licht, Nachbearbeitung für den Stil der Vorlage)? Folgen für Leistung und Aufwand, klare Empfehlung.

Keine neue Version. Mir die wichtigsten Punkte zusammenfassen und die Technik-Entscheidung von mir einholen.

**Fertig, wenn …**
- `docs/BESTANDSAUFNAHME.md` alle fünf Teile enthält.
- Die Bug-Liste mindestens alle Konsolenfehler und Tastenkonflikte nennt, die beim Durchklicken aller Zustände auftreten.
- Diego die Technik-Entscheidung getroffen hat und sie unter „Getroffene Entscheidungen“ steht.

## Prompt 01 – Neue Code-Basis und Spielstand 2.0

Setze die Technik-Entscheidung um und baue das Fundament:
- **Struktur:** je nach Entscheidung Module (`js/core`, `js/render`, `js/world`, `js/player`, `js/npc`, `js/ui`, `js/net`, `js/audio`) oder klar getrennte Abschnitte. `CLAUDE.md` anpassen (Aufbau, Versionsablauf).
- **Kern:** zentraler Spielzustand als Zustandsmaschine (Menü, zu Fuss, Fahrzeug, Schiff, Station, Karte, Hyperraum, Dialog), Spielschleife mit festem Physik-Takt, Ereignis-Bus.
- **Grosse Welt:** Floating Origin (die Welt verschiebt sich um die Kamera, damit nichts zittert) und Positionen in doppelter Genauigkeit.
- **Spielstand 2.0:** Format mit Versionsnummer, mehrere Welten mit eigenem Seed, automatisches Speichern alle paar Sekunden und beim Schliessen. Alte Spielstände werden nicht übernommen, das Hauptmenü erklärt das freundlich.
- Alte Systeme, die ersetzt werden, entfernen.

**Fertig, wenn …**
- Das Spiel ins Hauptmenü und in eine Testszene startet, in der man laufen und ein Schiff fliegen kann.
- 10 km vom Ursprung entfernt nichts zittert.
- Neuladen der Seite den Spielstand wiederherstellt.
- Die Konsole fehlerfrei ist.

## Prompt 02 – Steuerung und Tastenbelegung komplett neu

- **Aktionen statt Tasten:** Jede Funktion ist eine Aktion mit Standard-Taste und Gamepad-Knopf und gilt nur in passenden Zuständen.
- **Standard PC zu Fuss:** WASD laufen, Maus schauen, Shift sprinten, Leertaste springen, **doppelt Leertaste = Jetpack** (halten = steigen), E interagieren, F schlagen, Tab Inventar, M Karte, Esc Pause, C ducken, G ergeben. **Im Schiff:** W/S Schub, Maus lenken, A/D rollen, Shift Boost, Leertaste/Strg hoch/runter, H Hyperraum, L Fahrwerk.
- **Gamepad:** Xbox und PlayStation, Totzonen, Vibration, passende Knopfsymbole.
- **Einstellungen:** jede Aktion umbelegen (Tastatur und Gamepad), Maus-Empfindlichkeit, Y-Achse umkehren, zurücksetzen.
- **Kontext-Hinweise** („E – Tür öffnen“) zeigen immer die aktuelle Belegung.

**Fertig, wenn …**
- Alle alten Tastenabfragen durch das neue System ersetzt sind.
- In keinem Zustand eine Taste zwei Dinge auslöst (je Zustand getestet).
- Umbelegen funktioniert und nach Neuladen erhalten bleibt.
- Alle Tasten-Bugs aus der Bestandsaufnahme behoben sind.

## Prompt 03a – Licht und Rendering im Stil der Vorlage

Baue die Grafik so, dass die Testszene aussieht wie `docs/stil/vorlage_01.png`:
- **Stilisierte Beleuchtung:** weiches Wrap-Lighting, warmes Sonnenlicht, kühles Himmelslicht von oben, Rim Light an Kanten, farbig getönte, weiche Schatten (nie schwarz).
- **Tonemapping und Farben:** ACES/Filmic, sRGB, leicht angehobene Sättigung, Farbkorrektur je Ort.
- **Luftperspektive:** Höhen- und Entfernungsdunst in Himmelsfarbe, ferne Dinge hell, blau und weich.
- **Nachbearbeitung:** Bloom für Sonne und Lichter, leichte Tiefenschärfe in der Ferne, weiche Kontaktschatten (SSAO oder Ersatz), Anti-Aliasing, leichte Vignette.
- **Qualitätsstufen** Niedrig, Mittel, Hoch, Ultra.
- Testszene: Wiese mit Gras und Blumen, runde bemooste Felsen, eine kleine Ruine, Himmel mit Wolken.

**Fertig, wenn …**
- Ein Screenshot der Testszene neben der Vorlage im Licht, in den Farben und im Dunst klar ähnlich wirkt.
- Keine schwarzen Schatten und keine harten Kanten im Licht zu sehen sind.
- Die Stufe „Mittel“ in der Testszene flüssig läuft (F3).

## Prompt 03b – Formen- und Material-Baukasten

- **Formen-Bibliothek** mit abgerundeten Kanten: abgerundete Boxen, Kapseln, weiche Zylinder, Kuppeln, Bögen, Röhren, organische Felsformen. Alle späteren Modelle nutzen sie.
- **Material-Baukasten** mit prozeduralen Texturen: lackiertes und gebürstetes Metall, Glas, Stoff, Keramik, Holz, Stein, Moos, Pflanze, Leuchtflächen. Leichte Abnutzung, aufgehellte Kanten, kein Kachelmuster, nichts Pixeliges.
- Stil-Regeln für Modelle in `docs/STIL.md` (Proportionen, Rundungen, Farbregeln, Detaildichte).
- Testszene: ein Schiff, ein Haus, eine Kiste, ein Terminal im neuen Stil.

**Fertig, wenn …**
- Die Testobjekte rund, detailliert und hochwertig wirken und zur Vorlage passen.
- `docs/STIL.md` die Regeln enthält.

## Prompt 03c – UI-Stil und Hauptmenü

- **UI-Stilguide:** eine runde, gut lesbare Schrift, Farbpalette, abgerundete Glas-Panels, einheitliche Knöpfe, SVG-Symbole, sanfte Animationen. In `docs/STIL.md` ergänzen.
- **Übersichtlichkeit:** wenige, klare Elemente, viel Luft, wichtige Dinge gross.
- **Neues Hauptmenü:** im Hintergrund eine schöne, langsam bewegte Planetenszene im Stil der Vorlage, Knöpfe Weiterspielen, Neue Welt, Welten, Einstellungen, Mitspielen. Fusszeile mit Version.
- Pausenmenü und Einstellungen im gleichen Stil.

**Fertig, wenn …**
- Hauptmenü, Pausenmenü und Einstellungen einheitlich im neuen Stil sind.
- Alles mit Maus, Tastatur und Gamepad bedienbar ist.
- Kein alter Menü-Code mehr übrig ist.

---

# PHASE 1 – UNIVERSUM

## Prompt 04 – Galaxie-Generator: das Paralleluniversum

- **Galaxie** aus dem Seed der Welt, Sternsysteme nur bei Bedarf erzeugt, Sterntypen mit Farben, Doppelsterne. Ein **Heimatsystem** als Paralleluniversum zum Sonnensystem („Erde“, Mond mit Luna City, weitere fantasievolle Planeten).
- **Planeten-Steckbrief:** Typ (gemässigt, Wüste, Eis, Vulkan, Ozean, Dschungel, giftig, Kristall, Pilzwelt, tot, exotisch …), Grösse, Schwerkraft, Tag-Länge, Himmelsfarbe, Wolken, Wasserfarbe, Gesteins-Palette, Pflanzen-Familien, Wetter, Bewohner, Fraktion, Geschichte.
- **Einzigartigkeit:** Regeln, damit keine zwei Planeten gleich wirken (Farbpaletten immer harmonisch, Besonderheiten wie schwebende Felsen, Riesenbögen, Kristallfelder, leuchtende Nächte).
- **Namensgenerator** für Systeme, Planeten, Städte, Orte.
- **Sternenkarte** neu im UI-Stil: Galaxie → System → Planet mit Steckbrief.

**Fertig, wenn …**
- Gleicher Seed immer dasselbe Universum ergibt.
- 20 zufällige Planeten-Steckbriefe alle klar unterschiedlich sind.
- Die Karte flüssig zoomt und übersichtlich ist.

## Prompt 05a – Planeten-Gelände-Technik

- **Würfel-Kugel (Cube-Sphere)** mit Quadtree-Detailstufen pro Seite, Kacheln teilen und zusammenfassen sich nach Kamera-Entfernung, keine Risse an Nähten.
- **Kachel-Erzeugung im Web Worker**, damit nichts ruckelt.
- **Grösse:** mehrere hundert bis einige tausend Kilometer Radius.
- Obergrenzen für Kacheln und Dreiecke je Qualitätsstufe, F3 zeigt die Kachelzahl.
- Erst mit einer einfachen Höhenfunktion für die „Erde“.

**Fertig, wenn …**
- Man ohne Ladebildschirm vom Orbit bis auf den Boden fliegen kann.
- Keine Risse, kein Flackern und kein Aufploppen sichtbar sind.
- Der Flug flüssig bleibt (F3).

## Prompt 05b – Grossformen, Schwerkraft, Laufen

- **Eine Höhen- und Farbfunktion** für jede Entfernung: Kontinente, Ozeane, Gebirgsketten, Täler, Flussläufe, Krater, Plateaus, Polkappen. Was man aus dem Orbit sieht, steht beim Landen genau dort.
- Gelände-Farben im Stil der Vorlage (sattes Grün, warme Erde, bemooste Hänge, runde Felsformen statt Zacken).
- **Schwerkraft zur Planetenmitte**, Laufen auf der Kugel, Kollision in jeder Detailstufe.
- Alter Planeten- und Mond-Code (Lande-Patch, getrennte Bodenszene) entfernen.

**Fertig, wenn …**
- Ein Gebirge, das man aus dem Orbit anvisiert, nach dem Anflug am selben Ort steht.
- Man rund um den Planeten laufen kann, ohne durchzufallen.
- Die „Erde“ aus dem All und am Boden schön aussieht (Screenshot-Vergleich).

## Prompt 05c – Alle Planetentypen

- Höhen- und Farbregeln für alle Planetentypen aus Prompt 04 (Dünenmeere, Eisschollen, Lavaflüsse, Inselwelten, Kristallwüsten, Pilzwälder, Canyons, schwebende Felsen …).
- Jeder Typ mit eigener Palette, harmonisch nach den Stilregeln.

**Fertig, wenn …**
- Jeder Planetentyp aus dem All und am Boden klar erkennbar und schön ist.
- Mindestens 10 besuchte Planeten sich deutlich unterscheiden.

## Prompt 06a – Atmosphäre, Himmel, Tag und Nacht

- **Atmosphären-Streuung** (Shader): leuchtender Rand aus dem All, Himmel am Boden in der Planetenfarbe, warme Sonnenauf- und -untergänge, weicher Übergang beim Durchfliegen.
- **Himmel** wie in der Vorlage: klares, sattes Blau (oder Planetenfarbe), heller zum Horizont.
- **Tag und Nacht:** Planet dreht sich, Sonne wandert, Sterne, Nachbarplaneten und Monde am Nachthimmel, Nächte nicht pechschwarz, sondern bläulich und stimmungsvoll.
- Ringe und Monde sind vom Boden sichtbar.

**Fertig, wenn …**
- Der Übergang All → Atmosphäre → Boden ohne Sprung aussieht.
- Tag, Abend und Nacht alle schön und gut spielbar sind.

## Prompt 06b – Wolken, Wasser, Wetter

- **Wolken:** fluffige, weiche Wolken wie in der Vorlage, aus dem All als Schicht, am Boden mit Volumen-Eindruck, Wolkenschatten.
- **Wasser:** Ozeane und Seen mit Wellen, Spiegelung, Schaum an Küsten, Farbe je Planet.
- **Wetter je Planet:** Regen, Schnee, Sandsturm, Sporen, Gewitter, weich ein- und ausblendend, mit Klang.

**Fertig, wenn …**
- Wolken und Wasser zum Stil der Vorlage passen (Screenshot-Vergleich).
- Jedes Wetter ohne Leistungseinbruch läuft.

## Prompt 07a – Biome, Gras und Blumen

- **Biome** aus Höhe, Breitengrad und Feuchte (Küste, Wiese, Wald, Hochland, Wüste, Eis, Sumpf …).
- **Dichtes Gras wie in der Vorlage:** Instanzen mit Vertex-Shader, im Wind wiegend, Farbverlauf von Wurzel zu Spitze, dicht nah an der Kamera und weich ausblendend.
- **Blumen in Gruppen**, Büsche, Moos und Bodendecker, Farben je Planet.
- Platzierung pro Gelände-Kachel im Worker.

**Fertig, wenn …**
- Eine Wiese am Boden aussieht wie der Vordergrund der Vorlage.
- Die Wiese bei „Mittel“ flüssig läuft.

## Prompt 07b – Exotische Pflanzen

- **Pflanzen-Generator** aus Bausteinen: Stämme (gebogen, spiralig, knollig), Kronen (Schirme, Kugeln, Fächer, Blasen, Tentakel), Blüten, Leuchtpunkte, Ranken, Pilze, Kristallgewächse, Riesenbäume.
- Pflanzen-Familien je Planet mit Form und Farbe aus dem Steckbrief, sanftes Wiegen, Leuchten bei Nacht.
- Ranken und Moos wachsen auf Felsen und Ruinen.

**Fertig, wenn …**
- Mindestens 5 Planeten völlig verschiedene Pflanzenwelten haben.
- Pflanzen rund, weich und hochwertig aussehen.

## Prompt 07c – Gesteinsarten und Rohstoffe

- Mindestens **12 Gesteinsarten** (Basalt, Sandstein, Marmor, Obsidian, Kristallquarz, Lavagestein, Eisfels, Moosstein, Erzadern, Leuchtgestein, Schichtgestein, Säulen), mit eigener Form und Material, rund und bemoost wie in der Vorlage.
- Felsbögen, Findlinge, Säulenfelder, schwebende Felsen auf exotischen Welten.
- **Rohstoffe** sichtbar in Gestein und Pflanzen, abbaubar mit einem Werkzeug (Abbau-Effekt, Klang, Inventar).

**Fertig, wenn …**
- Alle Gesteinsarten im Spiel vorkommen und unterscheidbar sind.
- Abbauen funktioniert und Rohstoffe im Inventar landen.

## Prompt 08 – Weitere Himmelskörper

- **Monde** als volle, begehbare Himmelskörper.
- **Kometen:** gross, begehbar, mit Eis- und Staubschweif, ziehen durchs System.
- **Asteroidengürtel** mit Instanzen, einige landbar, mit Bergbau-Aussenposten.
- **Gasriesen** mit Wolkenbändern, Stürmen, Ringen, Andock-Plattformen.
- **Sonnen** mit Korona, Bloom, Lens Flare.
- **Raumstationen** im neuen Stil überarbeitet.

**Fertig, wenn …**
- Jedes Heimatsystem Monde, mindestens einen Kometen, einen Gürtel und einen Gasriesen hat.
- Alles im Stil der Vorlage wirkt und flüssig läuft.

## Prompt 09a – Flugmodell und Atmosphäreneintritt

- **Flugzonen:** Weltraum (schnell, Newton mit Assistenz), Orbit, Atmosphäre (Luftwiderstand, Auftrieb, Wind), Bodennähe (Schwebe-Modus).
- **Atmosphäreneintritt:** glühendes Plasma, Rütteln, Klang, danach öffnet sich die Landschaft unter den Wolken.
- Wegpunkte von der Karte als Markierung mit Entfernung.
- Cockpit- und Verfolgerkamera, weich gefedert.

**Fertig, wenn …**
- Man vom All bis in Bodennähe ohne Bruch fliegt und sich das Ziel frei aussucht.
- Sich jede Flugzone anders und gut anfühlt.

## Prompt 09b – Landen, Starten, Aussteigen

- **Kein automatischer Start und keine automatische Landung.** Man fliegt ab der ersten Sekunde selbst.
- Landen erst in der Atmosphäre: Fahrwerk ausfahren, Landeanzeige (Höhe, Sinkrate, Neigung), Leitlichter an Landeplätzen, harte Landungen beschädigen das Schiff.
- Aussteigen und Einsteigen ohne Blitz und ohne Ladepause, das Schiff bleibt dort stehen.
- Alter Landeassistent und Autostart entfernen.

**Fertig, wenn …**
- Man überall auf festem Boden von Hand landen und wieder starten kann.
- Es keinen automatischen Start oder Landeablauf mehr gibt.

## Prompt 10 – Hyperraum-Animation

- **Ablauf:** Ziel wählen → Ausrichten → Aufladen (Vibration, Sterne dehnen sich) → Sprung (Lichtlinien, Blitz) → **Tunnel** (blau-weiss wirbelnd, Lichtfäden, leichtes Wackeln, Dröhnen) → Austritt (Linien ziehen sich zusammen, Schiff gleitet ins neue System).
- Shader-Tunnel, Partikel-Linien, Sichtfeld-Änderung, Bloom, eigene Klänge. 4–8 Sekunden, nach dem ersten Mal überspringbar.
- Zielsystem wird während des Tunnels erzeugt.

**Fertig, wenn …**
- Der Sprung spektakulär aussieht und ruckelfrei endet.
- Er mit Tastatur und Gamepad funktioniert.

---

# PHASE 2 – SPIELERIN / SPIELER

## Prompt 11 – HUD: Leben und Ausdauer, Jetpack, Atmen überall

- **HUD:** nur noch Lebens- und Ausdaueranzeige, schön und übersichtlich. Alle anderen Balken (Sauerstoff, Lebenserhaltung, Anzug-Energie, Gefahrenschutz) samt Code entfernen. Das HUD blendet sich aus, wenn nichts passiert.
- **Atmen überall** mit dem Raumanzug, auf jedem Himmelskörper.
- **Mehr Leben** (z. B. 200), Erholung nach einigen Sekunden ohne Schaden.
- **Ausdauer:** Sprint ca. 8–10 Sekunden, Erholung ca. 5–6 Sekunden, Sprint wieder ab ca. 25 %. Anzeige blinkt sanft, wenn leer.
- **Jetpack unbegrenzt:** doppelt Leertaste, halten = steigen, loslassen = gleiten. Schöner Düsen-Effekt, keine Treibstoffanzeige.

**Fertig, wenn …**
- Im HUD nur Leben und Ausdauer zu sehen sind.
- Es nirgends Ersticken oder Sauerstoff mehr gibt.
- Sich Sprint und Jetpack gut anfühlen (getestet).

## Prompt 12 – Speichern am Ort, zufälliger Startplanet, Welten

- **Genau da weitermachen:** Planet, Position, Blickrichtung und Zustand (zu Fuss, Schiff, Gebäude, Fahrzeug) werden gespeichert. Kein Aufwachen im Bett mehr.
- **Schiff, Fahrzeuge und gestohlene Kreuzer** bleiben, wo sie stehen.
- **Zufälliger Startplanet** beim ersten Betreten einer neuen Welt, immer ein schöner, bewohnbarer.
- Ungültige Orte (im Boden, in Wand) → nächster sicherer Punkt.
- Welten im Hauptmenü anlegen, umbenennen, löschen, mit Vorschaubild und Spielzeit.

**Fertig, wenn …**
- Nach Neuladen alles exakt wie vorher ist, in jedem Zustand getestet.
- Drei neue Welten auf drei verschiedenen Planeten starten.

## Prompt 13 – Spielfigur

- Neue Figur im Stil der Vorlage: stilisierte Proportionen, runde, weiche Formen, ausdrucksstarkes Gesicht im Helm, Anzug mit Stoffpartien, Rucksack mit Jetpack-Düsen. Mehrere Anzüge und Farben.
- Animationen: Stehen, Gehen, Rennen, Springen, Landen, Jetpack, Schlagen, Ducken, Ergeben, Einsteigen, Sitzen, Tanzen, Telefonieren.
- Ich- und Dritte-Person-Kamera, Kamera geht nicht durch Wände.
- Charakter-Editor beim Anlegen einer Welt.

**Fertig, wenn …**
- Die Figur in der Wiese neben der Vorlage stimmig aussieht.
- Alle Animationen flüssig ineinander übergehen.

---

# PHASE 3 – START & BASIS

## Prompt 14 – Kaputte Hütte

- Alte Geschichte und alle Story-Texte am Anfang entfernen.
- Start vor einer **heruntergekommenen Hütte**: eingefallenes Dach, kaputte Fenster, Gerümpel, alter Generator, verwilderter Garten, Werkbank, in einer wunderschönen Landschaft.
- Kein Raumschiff am Anfang. Erste Aufgabe: Hütte reparieren.
- Die Hütte sieht in jedem Zustand liebevoll aus (auch kaputt charmant, nicht hässlich).

**Fertig, wenn …**
- Eine neue Welt direkt vor der Hütte startet, ohne Texte.
- Die Hütte in mindestens 3 Reparaturschritten sichtbar schöner wird.

## Prompt 15 – Tutorial (überspringbar)

- Freundliche Hinweise am Rand und Markierungen in der Welt: umsehen, laufen, sprinten, Jetpack, sammeln, Werkbank, Dach reparieren, Generator starten, erstes Beet, erste Sammelmaschine, Level aufsteigen, Münzen verdienen.
- Fortschritt gespeichert, jederzeit überspringbar, im Pausenmenü neu startbar.
- Endet mit der Mission „Schiff finden“.

**Fertig, wenn …**
- Das Tutorial vom Start bis zur Schiff-Mission durchspielbar ist.
- Überspringen sofort alles freischaltet, was das Tutorial gegeben hätte.

## Prompt 16 – Basis-Ausbau mit Level und Münzen

- **Spieler-Level** durch Sammeln, Bauen, Verkaufen, Missionen, Erkunden. Level schalten Gebäude und Upgrades frei.
- **Münzen** als Hauptwährung.
- **Gebäude in Stufen:** Hütte → Haus → Basis-Zentrale, Lager, Werkstatt, Landeplatz, Garage, Gewächshaus, Generator → Solarfeld → Fusionsreaktor, Wohnräume, Deko.
- **Bauen:** Raster und freie Drehung, Vorschau grün/rot, Anpassung ans Gelände, Bau-Animation. Upgrades kosten Münzen und Rohstoffe und brauchen ein Mindest-Level.
- Weitere Basen auf anderen Planeten (Basis-Bake).
- Basis-Übersicht im Menü.

**Fertig, wenn …**
- Man von der Hütte bis zur Basis-Zentrale ausbauen kann.
- Jede Stufe sichtbar schöner wird und zum Stil passt.
- Level-Fortschritt und Münzen gespeichert werden.

## Prompt 17a – Abbau, Energie, Lager

- Bohrer/Extraktoren auf Erzvorkommen (Gold, Kupfer, Eisen, Titan, Kristalle, Edelsteine, Gas), Pumpen, Pflanzensammler. Bohrköpfe drehen sich, Staub, Licht, Klang.
- Energie aus Generatoren, Anzeige der Auslastung.
- Lagerhallen mit sichtbarem Füllstand.

**Fertig, wenn …**
- Eine Goldmine automatisch Gold ins Lager fördert und das sichtbar ist.
- Ohne Strom alles stoppt und das klar angezeigt wird.

## Prompt 17b – Fabriken und Transport

- Schmelze (Erz → Barren), Raffinerie, Montagehalle (Bauteile, Schiffsteile, Waren), Kristall-Veredler.
- Transport sichtbar über Förderbänder, Rohre oder Drohnen.
- Handelsterminal oder Fracht-Drohnen zum Verkauf.

**Fertig, wenn …**
- Eine Kette Mine → Schmelze → Montage → Verkauf vollautomatisch läuft.
- Man den Transport sieht und alles hochwertig aussieht.

## Prompt 17c – Felder, Offline-Produktion, Upgrades

- Felder und Gewächshäuser mit exotischen Pflanzen, sichtbares Wachstum, Erntemaschinen.
- **Offline-Fortschritt** mit Obergrenze und schöner Zusammenfassung beim Zurückkommen.
- Upgrades je Maschine (schneller, mehr Ausbeute, schöneres Modell).
- Leistung: Instanzen, grobe Simulationstakte, Animation nur in Sichtweite.

**Fertig, wenn …**
- Nach einer Stunde Pause die Basis passend produziert hat.
- Eine grosse Basis mit 30+ Maschinen flüssig läuft.

## Prompt 18 – Schiff finden und Missionsstruktur

- Nach dem Tutorial: Spuren zu einem **abgestürzten Schiff**. Reparatur mit **Cyberkristallen** aus der Gegend (Kristallfelder, Höhlen, Wrackteile) und Bauteilen aus der Basis. Danach erster eigener Flug.
- **Missionen neu:** Hauptmissionen ohne Textwände (über Funk und NPC-Gespräche), Nebenaufträge, Terminal-Aufträge, Entdeckungen. Logbuch im neuen Stil, Wegpunkte.
- Alte Missionen und Geschichte entfernen.

**Fertig, wenn …**
- Man vom Start bis zum ersten eigenen Flug durchspielen kann.
- Im Logbuch immer klar ist, was als Nächstes zu tun ist.

---

# PHASE 4 – LEBENDIGE WELT

## Prompt 19a – NPC-Modelle

- Menschen des Paralleluniversums und 4–6 eigene Alien-Spezies, im Stil der Vorlage: stilisiert, rund, freundlich, ausdrucksstarke Gesichter.
- Vielfalt: Kleidung, Farben, Frisuren/Kopfformen, Accessoires, Grössen.
- Berufskleidung: Space Police, Flugpersonal, Barkeeper, Händler, Arbeiter, Türsteher, Tänzerinnen und Tänzer, Wachen.

**Fertig, wenn …**
- Eine Gruppe von 20 NPCs abwechslungsreich und hochwertig aussieht.
- Alle Berufe erkennbar sind.

## Prompt 19b – NPC-Animationen und Detailstufen

- Gehen, Reden mit Gesten, Sitzen, Trinken, Tanzen, Telefonieren mit dem D-Phone, Erschrecken, Flüchten, Kämpfen, Fallen, Aufstehen.
- Detailstufen: nah volles Modell, mittel vereinfacht, fern Instanzen. Geteilte Animationen.
- Alte NPC-Systeme (Luna City, Stationen) entfernen bzw. ersetzen.

**Fertig, wenn …**
- 100 NPCs in Sichtweite flüssig laufen.
- Die Animationen weich wirken.

## Prompt 20a – NPC-Tagesablauf und Wege

- Tagesablauf nach Uhrzeit: arbeiten, einkaufen, Bar, heim, schlafen.
- Wegfindung auf Gehwegen, Ausweichen, Gruppen, Sitzplätze, Gespräche untereinander.

**Fertig, wenn …**
- NPCs morgens, abends und nachts sichtbar Verschiedenes tun.
- Niemand in Wänden hängt oder im Kreis läuft.

## Prompt 20b – NPC-Wahrnehmung, Stimmung, Gespräche, D-Phone

- **Wahrnehmung:** Sichtkegel und Hörweite. NPCs bemerken Anrempeln, Schlagen, Stehlen, Waffe ziehen.
- **Stimmung:** freundlich, neutral, genervt, sauer, ängstlich, panisch. Anrempeln macht genervt oder sauer.
- **Gesprächsrad mit E:** Grüssen, Fragen (Tipps, Gerüchte, Weg), **Beleidigen** (macht sauer, kann zur Prügelei führen), **Beschwichtigen/Entschuldigen** (beruhigt, Erfolg je nach Stimmung), Handeln, Auftrag annehmen.
- **Reaktionen:** schimpfen, schubsen, angreifen, flüchten. Sprechblasen und Laute in einer Fantasiesprache.
- **D-Phone:** sichtbares Gerät der NPCs mit Leuchtbildschirm. Zeugen rufen damit später die Space Police.

**Fertig, wenn …**
- Anrempeln → NPC wird sauer → Beschwichtigen beruhigt ihn, Beleidigen führt zum Streit, beides getestet.
- Ein Zeuge sichtbar das D-Phone zückt.

## Prompt 21 – Schiffsverkehr

- **Schiffs-Baukasten** aus weichen Bauteilen: Jäger, Shuttle, Frachter, Polizei, Luxusjacht, Bergbauschiff.
- Verkehr: Start und Landung an Städten, Flüge zwischen Planeten und Stationen, Warten im Orbit, Formationen. Gleiter in Städten.
- Funk: Schiffe anfunken (Handel, Gruss, Provokation).
- Ferne Schiffe als Lichtpunkte, grobe Simulation ausser Sicht.

**Fertig, wenn …**
- Über jeder Stadt und im Orbit ständig Schiffe unterwegs sind.
- Das flüssig läuft.

## Prompt 22a – Kreuzer aussen

- **Kleine Kreuzer** (einige hundert Meter) und **riesige Kreuzer** (mehrere Kilometer) mit eigenem Design: lange Rümpfe, Lichterreihen, Hangars, Antennen, glühende Triebwerke, im weichen Stil.
- Sie schweben über Städten, ziehen über den Himmel, liegen im Orbit. Kleine Schiffe fliegen ein und aus.
- Detailstufen für flüssige Darstellung.

**Fertig, wenn …**
- Ein Riesenkreuzer über einer Stadt beeindruckend aussieht und nichts ruckelt.

## Prompt 22b – Kreuzer innen

- Begehbar: Hangar, Gänge, Frachtraum mit Tresor, Brücke mit Steuerstand.
- Besatzung als NPCs, Anzahl beim Scannen sichtbar.
- Grundlage für Überfall und Diebstahl (34a/34b).

**Fertig, wenn …**
- Man mit dem Schiff in einen Hangar fliegen, aussteigen und bis zur Brücke laufen kann.

## Prompt 23 – Zivilisationsspuren

- Verlassene Strassen und Pisten, zerfallene Brücken, Strommasten.
- Ruinen: Siedlungen, Wachtürme, Funkstationen, Fabriken, Bunker, überwachsen wie der Turm in der Vorlage.
- **Abgestürzte Riesenkreuzer:** kilometerlange Wracks halb im Boden, Schleifspur, zerbrochene Sektionen, Rauch oder Bewuchs, begehbar mit Beute. Eigenes Design.
- Kleinere Wracks, Container, Rettungskapseln.
- Aus der Luft sichtbar, beim Scannen markiert, jeder Fund mit kleiner Geschichte (Logbuch, Hologramm).

**Fertig, wenn …**
- Man auf jedem Planeten bei einem Rundflug mehrere Spuren entdeckt.
- Mindestens ein begehbares Kreuzer-Wrack pro Heimatsystem-Planet existiert.

---

# PHASE 5 – STÄDTE

## Prompt 24a – Stadt-Baukasten: Strassen und Gebäude

- Strassen, Plätze, Gebäude aus Modulen (Ladengeschoss, Etagen, Dächer, Türme), Brücken, Hochbahnen, Parks, Märkte, Leuchtreklame, Lampen, Bänke, Pflanzen. Alles rund, weich, detailreich.
- Leistung: Instanzen, statische Teile zusammengefasst.

**Fertig, wenn …**
- Eine Teststadt aus dem Baukasten wie aus einem echten Spiel aussieht.

## Prompt 24b – Stadt-Baukasten: Innenräume, Vibe, Fahrzeuge

- Begehbare Innenräume über Türen, nur bei Bedarf erzeugt.
- **Vibe je Stadt:** Architektur, Farben, Licht, Musik, Wetter, Bewohner, Polizei-Präsenz, Reichtum, Kriminalität, Nachtleben.
- Fahrzeuge (Gleiter, Rover) zum Fahren und später Stehlen.
- Platz für Raumhafen (Prompt 29).

**Fertig, wenn …**
- Zwei Teststädte mit verschiedenem Vibe sich klar anders anfühlen.

## Prompt 25a – Luna City: Aufbau

- Luna City mit dem Baukasten neu und grösser: elegante Mondmetropole, Kuppelgärten, leuchtende Türme, Hochbahn, Blick auf die „Erde“.
- Viertel: Raumhafen, Einkaufsstrasse, Ausgehviertel, Wohnviertel, Industrie, Kuppelpark, Polizeirevier.
- Alte Luna-City-Abschnitte im Code entfernen.

**Fertig, wenn …**
- Luna City aus der Luft und am Boden beeindruckend und übersichtlich ist.

## Prompt 25b – Luna City: Leben und Aktivitäten

- Läden, Aufträge, Rover-Rennen, Gespräche, Wohnung kaufen, NPCs nach Tageszeit.
- Vorbereitete Plätze für Bars, Club, Casino (Prompt 27).

**Fertig, wenn …**
- Man in Luna City mindestens 8 verschiedene Dinge tun kann.

## Prompt 26a–26f – Neue Städte

Jede Stadt ein eigener Prompt, jede mit eigenem Vibe, Raumhafen, Läden, Bar, eigener Musik, Aufträgen und Besonderheit:
- **26a Kometenstadt** auf einem Kometen: wilde Partystadt, Neon, Clubs, Schmuggler, wenig Polizei, Eisschweif am Himmel.
- **26b Wüsten-Handelsstadt:** Basare, Sandsegler, Kuppelzelte, warmes Licht, Händler-Spezies.
- **26c Baumstadt** im Dschungel: Häuser in Riesenbäumen, Hängebrücken, leuchtende Pflanzen, ruhig.
- **26d Hafenstadt** am Ozean: Docks, Kräne, Fabriken, Frachter, Arbeiterkneipen, raues Wetter.
- **26e Wolkenstadt** über einem Gasriesen: schwebende Plattformen, Casinos, Jachten, viel Polizei.
- **26f Dörfer und Aussenposten:** kleine Siedlungen, Raststätten, Bergbau-Posten auf vielen Planeten.

**Fertig, wenn …** (je Stadt)
- Die Stadt einen unverwechselbaren Look und Vibe hat.
- Man dort mindestens 5 Dinge tun kann.
- Sie flüssig läuft.

## Prompt 27a – Bars und Clubs

- **Bars:** Theke, Barkeeper, Getränke (kurzer Schwank-Effekt), Gerüchte und Aufträge, Billard- oder Dart-Minispiel.
- **Clubs:** Tanzfläche mit Lichtshow, DJ, Musik passend zur Stadt, Spielfigur tanzt, Türsteher (Eintritt, Dresscode).
- NPCs je nach Tageszeit und Vibe.

**Fertig, wenn …**
- Jede Stadt mindestens eine Bar hat und die grossen Städte einen Club.
- Die Lichtshow schön aussieht und flüssig läuft.

## Prompt 27b – Stripclubs und Casinos

- **Stripclubs:** Bühne mit Tänzerinnen und Tänzern in Show-Outfits, Lichtshow, Lounge, Trinkgeld. Ohne Nacktheit und ohne explizite Inhalte.
- **Casinos:** Minispiele mit Spielmünzen: Slots, Roulette, Blackjack, Raumschiff-Wetten. Nur Spielwährung.

**Fertig, wenn …**
- Alle Casino-Spiele funktionieren und fair abrechnen.
- Beides im weichen Stil hochwertig aussieht.

## Prompt 28 – Läden

- **Waffenläden:** Nahkampfwaffen, Blaster, Betäuber, Schilde, Munition, Schiessstand, Vitrinen.
- **Einkaufsläden:** Essen (Heilung), Kleidung und Anzüge, Schiffsteile, Lacke, Basis-Deko, Baupläne, Fahrzeug- und Schiffshändler.
- Laden-UI mit 3D-Vorschau, Preise je Stadt verschieden.

**Fertig, wenn …**
- Man in jeder Ladenart kaufen und verkaufen kann.
- Das Laden-UI übersichtlich und schön ist.

## Prompt 29 – Raumhafen-Personal

- Der alte Tank- und Reparaturbalken beim Landen entfällt.
- **Flugpersonal** (Overall, Leuchtstäbe) am Raumhafen: hingehen, E, wählen: Volltanken, Reparieren, Lackieren, Einlagern. Preis nennen, bestätigen.
- Personal arbeitet sichtbar am Schiff (Tankschlauch, Werkzeug).
- Landeplatz-Zuweisung per Funk, Leitlichter.

**Fertig, wenn …**
- In jeder Stadt Tanken und Reparieren nur noch über das Personal läuft.
- Kein Balken mehr aufploppt.

---

# PHASE 6 – FREIHEIT (GTA-SYSTEM)

## Prompt 30 – Nahkampf und Waffen

- Schlagen (F), Kombo, Ausweichen, Blocken, Treffer-Reaktionen, K.o. (NPCs stehen wieder auf oder werden abgeholt). Kein Blut, Comic-Effekte.
- Waffen ziehen, zielen, schiessen, betäuben, Waffen-Rad.
- Schiffswaffen für Raumkämpfe.
- Leben 0 → Ohnmacht → Aufwachen im nächsten Krankenhaus/Raumhafen mit kleinem Münzverlust.

**Fertig, wenn …**
- Sich Nahkampf und Schiessen gut anfühlen (Treffer-Feedback, Klang).
- Der Ohnmacht-Ablauf funktioniert.

## Prompt 31 – Fahndungssterne

- Sterne oben rechts **nur, wenn man welche hat**.
- **Erst wenn ein Zeuge es mitbekommt:** Nach einer Straftat zückt ein Zeuge sein D-Phone und ruft die Space Police (ein paar Sekunden). Wer den Zeugen verscheucht, beschwichtigt oder schnell flieht, bekommt keine Sterne. Warnung „Zeuge telefoniert!“.
- **1 Stern:** wenige Polizisten zu Fuss. **Ergeben** (G): Man verliert nur das mitgeführte Geld, Sterne weg.
- **2 Sterne:** mehr Polizei, Gleiter, Betäuben.
- **3 Sterne:** Grossaufgebot, Polizeischiffe, Sperren, kaum eine Chance.
- **Verblassen:** ausserhalb der Sicht blinken die Sterne und verschwinden nach einer Weile. Suchbereich auf der Minikarte.
- Festnahme mit Gegenwehr: Geldverlust und kurze Zelle.
- Werte zentral einstellbar.

**Fertig, wenn …**
- Straftat ohne Zeugen → keine Sterne. Mit Zeugen → Sterne nach dem Anruf.
- Ergeben bei 1 Stern nur Geld kostet.
- Sterne nach Abtauchen verschwinden.

## Prompt 32 – Space Police

- Eigener Look (Uniform, Helm, Leuchtstreifen), Gleiter, Schiffe, kleine Polizeikreuzer.
- Suchen, Verfolgen zu Fuss, im Gleiter und im All, Umzingeln, Durchsagen, Betäuben, Festnehmen.
- Reviere in Städten, Streifen je nach Vibe.
- Im All: Scans nahe Stationen, Verfolgung mit Sirene, Hyperraum erst nach Abschütteln bei 2–3 Sternen.

**Fertig, wenn …**
- Jede Sternstufe sich spürbar anders anfühlt.
- 3 Sterne wirklich kaum zu überleben sind.

## Prompt 33 – Stehlen

- Taschendiebstahl (anschleichen, E halten), Ladendiebstahl, Kasse ausrauben.
- Gleiter und Schiffe knacken (Minispiel), Piloten aus dem Cockpit ziehen.
- Hehler in zwielichtigen Vierteln.
- Alles über das Zeugen-System.

**Fertig, wenn …**
- Jede Diebstahlart funktioniert und das Zeugen-System greift.

## Prompt 34a – Kreuzer überfallen

- Andocken oder in den Hangar fliegen, an Bord gehen, Besatzung überwältigen oder einschüchtern, Tresor im Frachtraum ausräumen.
- **Sterne:** kleine Kreuzer meist 1 Stern, **keine Sterne**, wenn nur eine Person an Bord ist und sie keinen Notruf absetzen kann. Grössere Frachter 2 Sterne, Riesenkreuzer bis 3 Sterne. Notruf übers D-Phone wie beim Zeugen-System.

**Fertig, wenn …**
- Ein Überfall auf jeden Kreuzertyp durchspielbar ist und die Sterne nach den Regeln kommen.

## Prompt 34b – Kreuzer stehlen und fliegen

- Auf der Brücke den Steuerstand übernehmen und den Kreuzer selbst fliegen, auch die ganz grossen (träge, mächtig, eigene Kamera).
- Parken an der Basis oder im Orbit, bleibt gespeichert.
- Gestohlener Kreuzer ist gesucht, bis er umlackiert wird.

**Fertig, wenn …**
- Man einen Riesenkreuzer stehlen, fliegen, parken und nach Neuladen wiederfinden kann.

---

# PHASE 7 – MULTIPLAYER

## Prompt 35a – Multiplayer: gemeinsame Welt

- Bestehenden Multiplayer (Räume mit Code, Peer-to-Peer) auf das neue Universum umstellen: gleicher Seed, gemeinsame Planeten und Städte.
- Basen, Farmen, gestohlene Kreuzer und Sterne werden synchronisiert. Besuch und Mitbauen an der Basis (Rechte einstellbar).
- Chat, Emotes, Namensschilder im neuen Stil.

**Fertig, wenn …**
- Zwei Spieler sich auf demselben Planeten treffen und gemeinsam an einer Basis bauen können.

## Prompt 35b – Multiplayer: PvP und Zusammenspiel

- PvP: Mitspieler schlagen und angreifen (im Raum ein-/ausschaltbar). Schlagen von Mitspielern kann Sterne geben, wenn NPCs es sehen.
- Gemeinsam fliegen (Beifahrer, Mitflug im Kreuzer), gemeinsamer Überfall.

**Fertig, wenn …**
- PvP, Mitflug und gemeinsamer Überfall mit zwei Spielern getestet sind.

---

# PHASE 8 – FEINSCHLIFF

## Prompt 36 – Klang und Musik

- Prozedurale Musik: ruhige Erkundungsmusik je Planetentyp, eigene Musik je Stadt und Club, Verfolgungsmusik je Sternstufe, Hyperraum-Musik.
- Umgebungsgeräusche je Biom, Stadtgeräusche, Innenraum-Hall, weiche UI-Klänge, Schritte je Untergrund, Triebwerke je Schiffsklasse.
- Lautstärke-Regler für Musik, Effekte, Stimmen, Umgebung.

**Fertig, wenn …**
- Jeder Ort eigen klingt und nichts nervt oder übersteuert.

## Prompt 37a – Durchspielen und Bugs

- Komplett durchspielen: Hütte → Basis → Schiff → Städte → Fahndung → Kreuzer → Multiplayer. Alle Fehler beheben.
- Tastenbelegung und Gamepad in jedem Zustand prüfen.
- Alle Screens mit der Stil-Vorlage vergleichen und nachbessern.

**Fertig, wenn …**
- Ein kompletter Durchlauf ohne Fehler und ohne Konsolenfehler möglich ist.

## Prompt 37b – Balance und Leistung

- Balance: Preise, Level-Kurve, Farm-Erträge, Sterne-Dauer, Polizeistärke, Ausdauer.
- Leistung an den schwersten Orten messen (Stadt nachts, Riesenkreuzer, dichter Dschungel, Multiplayer) und optimieren.
- `docs/BESTANDSAUFNAHME.md` aktualisieren und eine Liste für die nächsten Ideen anlegen.

**Fertig, wenn …**
- Das Spiel bei „Mittel“ überall flüssig läuft.
- Der Fortschritt sich weder zu zäh noch zu schnell anfühlt.
