# DigoSky – Stil-Regeln

Diese Regeln gelten für alle Modelle im Spiel: Schiffe, Gebäude, Geräte, Möbel und Fahrzeuge.
Ziel: **realistisch und hochwertig**, wie aus einem fertigen Spiel – nichts wirkt eckig, kahl,
spielzeughaft oder unfertig. (Der UI-Stil folgt mit Prompt 03c weiter unten.)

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
