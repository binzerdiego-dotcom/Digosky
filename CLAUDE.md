# CLAUDE.md

Hinweise für Claude Code zur Arbeit in diesem Repository.

## Projekt

**DigoSky** (von DigoStudios) ist ein 3D-Weltraumspiel im Browser: Raumschiff fliegen, Sternenkarte (Galaxie und Sonnensystem), Planeten und Mond zu Fuss erkunden (z. B. Luna City), Raumstationen im Orbit mit begehbaren Innenräumen, NPCs, Rohstoffe, Rezepte und Münzen. Zielplattformen sind PC und Konsole (Tastatur/Maus und Gamepad).

Sprache des Spiels, der Code-Kommentare und der Commits ist **Deutsch**.

## Aufbau

- Das ganze Spiel steckt in **einer einzigen HTML-Datei** (HTML, CSS und JavaScript inline, rund 1,7 MB, knapp 10.000 Zeilen). Es gibt keinen Build, kein npm und keine Tests.
- Einzige externe Abhängigkeit: **three.js r128** vom cdnjs-CDN (`<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js">`). Die API von r128 gilt. Neuere three.js-Funktionen gibt es hier nicht.
- Texturen, Musik und Soundeffekte werden prozedural im Code erzeugt (Canvas, WebAudio, selbst gebaute WAV-Dateien). Es gibt keine Asset-Dateien.
- Der Spielstand liegt in `localStorage` unter dem Schlüssel `digosky` (Objekt `save`, gespeichert mit `store()`).
- Der Code ist sehr kompakt geschrieben: kurze Namen (`sfx`, `hgt`, `hbB`, `mcBuild` …) und lange Zeilen. Bleib bei diesem Stil und formatiere bestehenden Code nicht um.
- Neue Funktionen einer Version kommen meist als eigener Abschnitt mit einem Kommentar-Kopf dazu, z. B. `/*==== 3.45: RAUMSTATION INNEN VERBESSERT – … ====*/`.

## Dateien und Versionen

- `index.html` ist **immer die aktuelle Version** und wird über GitHub Pages ausgeliefert (`.nojekyll` liegt bei).
- `DigoSky_Beta_3_XX.html` sind die Stände der einzelnen Versionen. Die neueste ist inhaltlich gleich wie `index.html`. Ältere Versionsdateien werden nicht mehr geändert.

## Ablauf bei einer neuen Version

1. Änderungen in `index.html` machen.
2. Versionsnummer an allen Stellen hochzählen, mindestens:
   - `<title>DigoSky Beta 3.XX</title>`
   - die Fusszeile im Menü: `DIGOSTUDIOS · BETA 3.XX`
   - den Kommentar-Kopf des neuen Abschnitts
   (Mit `grep -n "3\.XX"` die alte Nummer suchen und prüfen. Nicht jeder Treffer ist eine Versionsnummer, z. B. Zahlenwerte wie `3.45` im Code.)
3. `index.html` als `DigoSky_Beta_3_XX.html` kopieren (Unterstriche statt Punkt).
4. Beide Dateien zusammen committen. Format der Commit-Nachricht:
   `DigoSky Beta 3.XX: kurze Beschreibung auf Deutsch`
5. Auf `main` pushen. GitHub Pages stellt die Version dann unter https://binzerdiego-dotcom.github.io/Digosky/ online (dauert 1–2 Minuten). Danach prüfen, ob die Seite die neue Versionsnummer im Titel zeigt.

## Regeln von Diego automatisch übernehmen

Wenn Diego im Gespräch eine Regel, Vorliebe oder Arbeitsweise nennt, die erkennbar auch künftig gelten soll (z. B. „immer“, „ab jetzt“, „nie“, „grundsätzlich“, oder ein Wunsch, den er wiederholt), trag sie ohne Nachfrage hier unter „Diegos Regeln“ ein und sag ihm kurz, was eingetragen wurde. Einmalige Wünsche für die aktuelle Aufgabe gehören nicht hierher. Steht eine neue Regel im Widerspruch zu einer bestehenden, ersetze die alte.

### Diegos Regeln

- Neue feste Regeln selbstständig in diese Datei eintragen (siehe oben).
- Jede fertige neue Version automatisch committen und pushen, damit sie sofort unter https://binzerdiego-dotcom.github.io/Digosky/ online ist. Nicht erst nachfragen.
- Für Grafik und neue Funktionen darf jederzeit im Internet nach Vorlagen und Referenzen gesucht werden (Stil, Formen, Shader-Techniken). Nachgebaut wird nichts, alles bekommt ein eigenes Design.
- **Design ist eines der wichtigsten Ziele.** Alles soll übersichtlich, schön und wie aus einem echten, fertigen Spiel aussehen, im Stil der Vorlage `docs/stil/vorlage_01.png`: stilisiert und malerisch, satte, warme Farben, weiches Sonnenlicht, weiche farbige Schatten (nie schwarz), dichtes Gras mit Blumen, runde, bemooste Felsen, fluffige Wolken, starker Dunst in der Ferne. Nichts wirkt eckig, kahl oder unfertig. Bei jeder sichtbaren Änderung einen Screenshot machen und mit der Vorlage vergleichen. Weitere Vorlagen von Diego als `docs/stil/vorlage_XX.png` ablegen.
- Grosse Umbauten laufen nach `FAHRPLAN_PROMPTS.md`. Sagt Diego „Mach Prompt XX“, diesen Prompt samt Leitbild aus der Datei lesen und umsetzen.
- Sagt Diego „Mach weiter mit dem Fahrplan“ (oder ähnlich), selbst im Abschnitt „Fortschritt“ von `FAHRPLAN_PROMPTS.md` nachsehen und den ersten Prompt umsetzen, der nicht `[x]` ist. Ein `[~]` wird an der Stelle der Notiz fortgesetzt.
- Nach jedem Fahrplan-Prompt die Fortschritts-Tabelle aktualisieren (Stand, Version, Notiz, was noch fehlt) und Entscheidungen unter „Getroffene Entscheidungen“ festhalten. Die Datei wird mit der Version committet und gepusht.

## Testen

- Datei direkt im Browser öffnen oder einen einfachen lokalen Server starten (z. B. `python -m http.server`) und `index.html` aufrufen.
- Mit **F3** blendet das Spiel eine Leistungsmessung ein. Auf flüssige Bildraten achten: Ruckler und Lags wurden in mehreren Versionen gezielt behoben (Culling, Detailstufen, Instanzen statt Einzel-Meshes, keine unnötigen PointLights).
- Nach Änderungen die Browser-Konsole auf Fehler prüfen.
