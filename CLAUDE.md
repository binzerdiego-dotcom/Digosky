# CLAUDE.md

Hinweise für Claude Code zur Arbeit in diesem Repository.

## Projekt

**DigoSky** (von DigoStudios) ist ein 3D-Weltraumspiel im Browser: Raumschiff fliegen, Sternenkarte (Galaxie und Sonnensystem), Planeten und Mond zu Fuss erkunden (z. B. Luna City), Raumstationen im Orbit mit begehbaren Innenräumen, NPCs, Rohstoffe, Rezepte und Münzen. Zielplattformen sind PC und Konsole (Tastatur/Maus und Gamepad).

Sprache des Spiels, der Code-Kommentare und der Commits ist **Deutsch**.

## Aufbau (ab Beta 4.00)

- Seit 4.00 wird DigoSky nach `FAHRPLAN_PROMPTS.md` **von Grund auf neu gebaut**. Die alte Beta 3.49 (eine einzige HTML-Datei mit three.js r128) liegt unverändert als `DigoSky_Beta_3_49.html` daneben und bleibt spielbar.
- **ES-Module ohne Build:** kein npm, kein Bundler, keine Tests. `index.html` lädt `js/main.js` als Modul; three.js kommt über eine Import-Map (`three` und `three/addons/`).
- **three.js 0.187.0 (r187)** liegt im Repository unter `lib/three/` (`three.module.js`, `three.core.js`, ausgewählte Addons unter `lib/three/addons/`, Version in `lib/three/VERSION`). Nichts davon vom CDN laden und die Dateien dort nicht verändern. Ein Versionswechsel ist ein eigener Schritt: neues Paket von npm holen, `lib/three` ersetzen, Abkündigungen prüfen.
- Ordner:
  - `js/core/` – Version, Zustandsmaschine (`state.js`), Spielschleife mit festem Physik-Takt (`loop.js`), Ereignis-Bus (`bus.js`), Zufall mit Seed (`rng.js`), Simplex-Rauschen (`noise.js`), Floating Origin (`origin.js`), Eingabe (`input.js`, Aktionen mit Umbelegen und Gamepad), Spielstand (`save.js`)
  - `js/render/` – Renderer, Licht, Himmel, später Nachbearbeitung
  - `js/world/` – Gelände, Pflanzen, Planeten; Basis: Vorkommen `deposits.js`, Gebäude `base.js`, Wege und Förderbänder `route.js`, `transport.js`, Pflanzen und Ernte-Gleiter `farm.js`, Zusammenfassen für wenige Zeichenaufrufe `batch.js`; Absturzstelle: Lage `crashsite.js`, Szene mit Kristallen `crash.js`; Raumstation `station.js`, Aussenposten `outpost.js`, automatische Türen `door.js`
  - `js/traffic/` – Schiffsverkehr: Zusammenspiel `traffic.js` (Lage, Ausweichen, Detailstufen, Ziel für den Funk), Häfen mit festem Fahrplan `ports.js` (neue Städte melden sich mit `addPort` an), Durchgangsverkehr rund um den Spieler `ambient.js`, Flugbahnen `path.js`, Schiffe und Piloten aus dem Seed `fleet.js`, Zeichnen in wenigen Aufrufen `draw.js`, Funksprüche `lines.js`
  - `js/models/` – fertige Modelle aus dem Baukasten (Schiff, Aussenposten, Hütte `hut.js`, Spielfigur `astronaut.js`, Wrack `wreck.js`, Kristallhöhle `grotto.js`, Raumstation `station.js` mit Wohntrakt, Markt, Tischen und Aufzug `stationlife.js` und Frachtdeck `trafficdeck.js`; Schiffe des Verkehrs unter `ships/`: Baukasten `kit.js`, Material `material.js`, kleine und grosse Schiffe, Gleiter, Liste `index.js`; NPCs unter `npc/`: Zusammenbau `npc.js`, Völker `species.js`, Berufe `jobs.js`, Frisuren `hair.js`, Schneiderei `clothes.js`, Zubehör `gear.js`, gemeinsames Material `material.js`, Skelett `skeleton.js`, einfachere Netze für die Ferne `detail.js`); Formen in `js/render/shapes.js`, Materialien in `js/render/materials.js` (gemeinsame `MAT`; was nur einem Gebäude gehört, z. B. ein Schild, mit `own()` markieren, dann räumt `disposeTree()` es mit weg), Regeln in `docs/STIL.md`
  - `js/player/` – Figur zu Fuss (`foot.js`, Animationen in `anim.js`), Schiff; Basis-Bau `base.js` mit `buildings.js` (Gebäude, Kosten), `recipes.js` (Rezepte), `factory.js` (Fabriken, Verkauf), `crops.js` und `farm.js` (Felder, Ernte), `upgrades.js` (Module); Missionen `missions.js` (Logik) mit `story.js` (alle Texte, Kosten, Belohnungen) und `discoveries.js` (Entdeckungen); Umgang mit Leuten `social.js` (Ansprechen, Gesprächsrad, Handel, Bitten, Diebstahl), Schiffe anfunken `hail.js`
  - `js/ui/` – Menüs und HUD (HTML/CSS, Stil in `css/style.css`, Regeln in `docs/STIL.md` Abschnitt 9); Unterfenster über `screens.js`, Gamepad-Bedienung über `padnav.js`, Ladebildschirm `boot.js` (zusammen mit dem Lade-Skript unten in `index.html`), Einstellungen `settings.js`; Funk `radio.js`, Gespräche der Geschichte `talk.js`, Gesprächsrad mit Leuten `wheel.js`, Sprechblasen `bubbles.js`, Porträts `portraits.js`, Markierung am angefunkten Schiff `shipmark.js`, Pilotenbild im Funk `pilotview.js`, Logbuch und Auftragsbrett `logbook.js`
  - `js/audio/` – Klänge, im Browser erzeugt (WebAudio, keine Dateien)
  - `js/npc/` – Leute in der Welt: Besetzung aus dem Seed `cast.js`, Plätze an Stationen und Aussenposten `places.js`, Aufstellen und Zeichnen in drei Detailstufen `crowd.js` mit `batch.js` (viele Leute in einem Zeichenaufruf), Verhalten `life.js`, Tagesablauf `routine.js` mit den Plänen und Uhrzeiten in `day.js`, Wegfindung `nav.js`, Gehen und Ausweichen `walk.js`, Bewegungen `moves.js` mit Mischer `motion.js`, Stimmung und Sinne `mind.js`, Handlungen ausserhalb des Alltags `act.js`, Reaktionen auf den Spieler `react.js`, Sprechen `speech.js` mit Sätzen `lines.js` und Namen/Sprachen `names.js`, Schau-Gruppen zum Testen `show.js` (Regeln für Figuren in `docs/STIL.md` Abschnitt 10)
  - geplant: `js/net/` (erst anlegen, wenn sie gebraucht werden)
- **Regeln für neuen Code:** lesbar schreiben (sprechende Namen, normale Zeilenlängen, Kommentare auf Deutsch), jede Datei hat oben einen kurzen Kommentar, wozu sie da ist. Systeme reden über den Ereignis-Bus oder klare Exporte miteinander, nicht über globale Variablen.
- **Zufall:** Alles, was zur Welt gehört, kommt aus dem Seed der Welt (`rng.js`, `noise.js`). Kein `Math.random()` für Welt-Inhalte.
- **Grosse Welt:** Welt-Positionen sind normale JS-Zahlen (64 Bit). Gezeichnet wird relativ zum Floating Origin (`origin.js`): ruhende Objekte mit `anchor()`, bewegte jedes Bild mit `toLocal()`. Nie Welt-Koordinaten direkt in `mesh.position` schreiben. Geglättete Kamera-Werte als Abstand zum Ziel speichern, nicht als lokale Position.
- **Spielstand 2.0** liegt in `localStorage['digosky.v4']` (`format`, mehrere Welten mit eigenem Seed, Ort und Zustand je Welt). Gespeichert wird automatisch alle 5 s, beim Pausieren und beim Verlassen der Seite. Formatänderungen: `SAVE_FORMAT` hochzählen und in `migrate()` nachziehen. Der alte Schlüssel `digosky` gehört der Beta 3.49 und wird nicht angefasst.
- Texturen, Musik und Klänge werden weiterhin prozedural im Code erzeugt.

## Versionen

- `index.html` (+ `js/`, `css/`, `lib/`) ist **immer die aktuelle Version** und wird über GitHub Pages ausgeliefert (`.nojekyll` liegt bei).
- Jede Version bekommt einen **Git-Tag** `vX.XX` (z. B. `v4.00`). Es werden keine Versionsdateien mehr kopiert. Die alten `DigoSky_Beta_3_XX.html` bleiben als Archiv und werden nicht geändert.

## Ablauf bei einer neuen Version

1. Änderungen machen.
2. Versionsnummer hochzählen: `js/core/version.js` (`VERSION`, steuert auch Fusszeile und Konsole), `<title>DigoSky Beta X.XX</title>` in `index.html` und die Kennung `?v=X.XX` an `css/style.css` und `const V = 'X.XX'` im Lade-Skript unten in `index.html` (holt nach einem Update alle Module einmal frisch vom Server) sowie am Import von `version.js` in `js/main.js` (GitHub Pages lässt Dateien 10 Minuten im Browser-Speicher; ohne Kennung mischt der Browser alte und neue Dateien).
3. Committen. Format der Commit-Nachricht: `DigoSky Beta X.XX: kurze Beschreibung auf Deutsch`
4. Tag setzen: `git tag vX.XX`
5. Auf `main` pushen, mit Tags: `git push origin main --tags`. GitHub Pages stellt die Version dann unter https://binzerdiego-dotcom.github.io/Digosky/ online (dauert 1–2 Minuten). Danach prüfen, ob die Seite die neue Versionsnummer im Titel zeigt.

## Regeln von Diego automatisch übernehmen

Wenn Diego im Gespräch eine Regel, Vorliebe oder Arbeitsweise nennt, die erkennbar auch künftig gelten soll (z. B. „immer“, „ab jetzt“, „nie“, „grundsätzlich“, oder ein Wunsch, den er wiederholt), trag sie ohne Nachfrage hier unter „Diegos Regeln“ ein und sag ihm kurz, was eingetragen wurde. Einmalige Wünsche für die aktuelle Aufgabe gehören nicht hierher. Steht eine neue Regel im Widerspruch zu einer bestehenden, ersetze die alte.

### Diegos Regeln

- Neue feste Regeln selbstständig in diese Datei eintragen (siehe oben).
- Jede fertige neue Version automatisch committen und pushen, damit sie sofort unter https://binzerdiego-dotcom.github.io/Digosky/ online ist. Nicht erst nachfragen.
- Für Grafik und neue Funktionen darf jederzeit im Internet nach Vorlagen und Referenzen gesucht werden (Stil, Formen, Shader-Techniken). Nachgebaut wird nichts, alles bekommt ein eigenes Design.
- **Design ist eines der wichtigsten Ziele.** Alles soll übersichtlich, schön und wie aus einem echten, fertigen Spiel aussehen. **Grafikstil: realistisch** (Diego, 02.12.2026 – ersetzt den stilisierten Stil nach `docs/stil/vorlage_01.png`): Ausgangspunkt ist der Look der Beta 3.49, nur deutlich besser und noch realistischer (echte Materialien, natürliches Licht, weiche Schatten, Atmosphäre und Dunst, dichte Natur). Nichts wirkt eckig, kahl, spielzeughaft oder unfertig. Bei jeder sichtbaren Änderung einen Screenshot machen und kritisch prüfen. Neue Vorlagen von Diego als `docs/stil/vorlage_XX.png` ablegen.
- Grosse Umbauten laufen nach `FAHRPLAN_PROMPTS.md`. Sagt Diego „Mach Prompt XX“, diesen Prompt samt Leitbild aus der Datei lesen und umsetzen.
- Sagt Diego „Mach weiter mit dem Fahrplan“ (oder ähnlich), selbst im Abschnitt „Fortschritt“ von `FAHRPLAN_PROMPTS.md` nachsehen und den ersten Prompt umsetzen, der nicht `[x]` ist. Ein `[~]` wird an der Stelle der Notiz fortgesetzt.
- Nach jedem Fahrplan-Prompt die Fortschritts-Tabelle aktualisieren (Stand, Version, Notiz, was noch fehlt) und Entscheidungen unter „Getroffene Entscheidungen“ festhalten. Die Datei wird mit der Version committet und gepusht.

## Testen

- **Nur über einen lokalen Server** (ES-Module laufen nicht per Doppelklick): `python tools/devserver.py` und http://localhost:8347/ öffnen. Der Server schaltet den Browser-Cache ab, damit geänderte Module sofort geladen werden. In Claude Code: Vorschau „digosky“ aus `.claude/launch.json`.
- Mit **F3** blendet das Spiel die Leistungs- und Testanzeige ein (FPS, Zeichenaufrufe, Dreiecke, Kacheln, Welt-Position, Ursprung, Belichtung und Wolkenschatten). Mit offener F3-Anzeige springt **F4** im Spiel 10 km weiter (Test für grosse Entfernungen), **F6** setzt das Schiff in den Orbit, **F7** stellt die Uhr eine Stunde vor (Test für Tag und Nacht), **F8** schaltet das Wetter durch (Test für Wolken, Regen, Gewitter usw.) und **F9** stellt zu Fuss 20 NPCs vor den Spieler, die alle Bewegungen vorführen; nochmals F9 zeigt 100 Leute (Test für die Leistung), ein drittes Mal räumt sie weg. In der Nähe einer Station oder eines Aussenpostens nennt die F3-Anzeige auch, wie viele Leute unterwegs sind, schlafen oder weg sind; mit F7 sieht man den Tagesablauf schneller. Dazu nennt sie, wie viele Schiffe des Verkehrs da sind (nah, mittel, Punkte) und die Rechenzeit dafür.
- Auf flüssige Bildraten achten (Detailstufen, Instanzen statt Einzel-Meshes, Culling, keine unnötigen PointLights).
- Nach Änderungen die Browser-Konsole auf Fehler prüfen.
