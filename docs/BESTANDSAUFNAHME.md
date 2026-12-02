# DigoSky – Bestandsaufnahme (Fahrplan Prompt 00)

Stand: Beta 3.49 (`index.html`, 10.096 Zeilen, 1,78 MB), untersucht am 01.12.2026.
Grundlage: Lesen des Codes plus Durchklicken im Browser (Hauptmenü, Start auf der Erde zu Fuss, Inventar, Karte, Pause, Schiffsinnenraum, F3-Messung). Der Flug selbst wurde nur im Code geprüft, nicht live.

---

## 1. Systemkarte

Aufbau der Datei:
- Zeilen 1–17: HTML, CSS (fast alles inline in `style=`-Attributen oder per JS erzeugt).
- Zeilen 18–86: erstes `<script>`: Tastenspeicher `keys`, Spielstand `save`/`store()`, Audio (WebAudio + WAV-Ersatz), Musik-Sequencer, Rauschfunktionen `vn`/`fbm`.
- Zeile 87: three.js r128 vom CDN.
- Zeilen 88–10094: **ein einziges IIFE** `(()=>{ … })()` mit dem ganzen Spiel. Kein Modul, keine Klassen, rund 2.100 Funktionen, Zustand in globalen Kurz-Objekten (`G`, `GR`, `I`, `CK`, `PH`, `HY`, `NET` …).
- PeerJS 1.5.4 wird für den Multiplayer nachgeladen, Google Fonts für die Menüschrift.

| System | Zeilen (ca.) | Kern-Objekte / Funktionen | Hängt ab von |
|---|---|---|---|
| Grundgerüst, Qualitätsstufen | 89–228 | `qlTier`, `mk`, `setV`, `toast`, `mkP` (Planeten), `mkGal`, `loadSys`/`sysUpd` | three.js |
| Planeten-Farben/-Texturen (Sonnensystem) | 130–230 | Farbfunktionen je Körper (`merkur`, `mars`, `io`, … `neptun`) | `fbm` (zufälliges PERM!) |
| Mond „ultra realistisch“ | 229–384, 1076–1283 | `moonEval`, `moonH`, Lande-Patch `mbFly`, Bodengelände `mdInit` | Planeten, Landen |
| Ringe | 384–394 | `mkRing` | |
| Flugmodell (Newton + Assistent) | 395–425, 500–620 | `flyPhys`, `PH`, `orbUpd`, `flyHud`, `markUpd` | Tasten, HUD |
| Landeassistent / Auto-Landen / Start | 426–500, 4207 | `laAuto`, `laTog`, `touchdown`, Leertaste halten = Start | Flug, Boden |
| Ladebildschirm | 620–628 | `showLd` | |
| Erde: Absturzstelle und Bodenszene | 633–1075 | `gTerrain` (flaches Raster `NG×NG`), `gY`, `enterGround`/`exitGround`, `repair` | eigene Szene, kein Planet |
| Erde: Natur (Gras, Bäume, Felsen, Wasser, Himmel) | 686–1075 | `nat*`, `GB`, `natScatter`, `natLOD` | Bodenszene |
| Schiff Wanderer VX-9 (aussen) | 1325–1570 | `buildShip`, `mkShip`, Fahrwerk, Rampe | |
| Schiff innen, Interaktion | 1284–1324, 1574–1612, 2003–2294 | `buildInt`, `standUp`/`sit`, `iPick`, `doIA`, Labor, Tank | Figur, Inventar |
| Hauptmenü (alt 3.7 + neu 3.46) | 1612–2002 | `M2`, `launch`, `page`, Einstellungen, Tasten-Umbelegung `ACT`/`KB`/`kd` | Spielstand |
| 3D-Cockpit | 2295–2663 | `ckBuild`, Cockpit-Bildschirme `d*`, `ckUpd` | Schiff |
| Missionen / Geschichte | 2664–2699, 3633–3704 | `mPoll`, `mEvt`, `misHtml`, `wakeUp`, Kapitel | fast alles |
| Cyberkristall-Start, CYK-Währung | 2700–2921 | `cyb*`, `cyk*` | Erde, Schiff |
| Effekte, Klang, Sternenhimmel | 2922–2962 | `part`, `boom`, `sndStep`, `skyInit` | |
| Fraktionen, Wirtschaft | 2963–2986 | `ecoTick`, `price` | |
| Raumstationen (aussen, Andocken) | 2987–3144 | `stnInit`, `dockScan`, `dockBegin`, `DK` | Flug |
| Verlassene Orte, NPC-Schiffe, Kampf | 3145–3231 | `poiModel`, `npcStep`, `fireBolt`, `playerFire` | Flug |
| Überleben (Anzug, Sauerstoff, Umwelt) | 3232–3327, 5180–5200 | `suitStep`, `envReq`, `ENV`, `lsStep` | Figur, HUD |
| Dialoge, Stationsmenü, Aufträge | 3328–3349 | `dlg`, `stOpen`, `jobsFor` | |
| Sternenkarte (Planet → Galaxie) | 3350–3629 | `MP`, `mapTog`, `mapDraw`, `mpKey`, `mpGp` | Planeten |
| Forschung | 3630–3632 | | |
| Verbindung: Landen, Scannen, Tasten | 3678–3704 | `landTog`, `scanB`, Tasten-Handler | |
| Bewegung, Kamera | 3705–3756, 4150–4233 | `locoStep`, `footView`, `camFoot`, `flightCam` | |
| Spielfigur (Astronaut) | 3757–4149 | `figBuild`, `fg*`, `vmInit` (Ich-Ansicht-Arme) | |
| Planeten-Geologie (feste Körper ausser Erde) | 4234–4527 | `geo*` | Bodenszene |
| Gegenstände, Inventar, Fabrikator, Baupläne, Treibstoff | 4528–5200 | `ITM`, `nx*`, `fab*`, `RC` (Rezepte) | Spielstand |
| Ausrüstung am Körper, Anzugsspind | 4687–5365 | `eq*`, `lk*` | Figur |
| Werkzeuge (Laser, Bohrer, Haken), Rover, Basisbau | 5200–5365 | `laserStep`, `drillStep`, `rv*`, `bm*`, `baseProd` | Boden |
| Begehbare Basis | 5366–5570 | `hb*` | Basisbau |
| Luna City (Boden, Flugmodell, Skyline, Pflanzen, Fahrzeuge, Leben) | 5571–7022 | `mc*`, `mcf*`, `lc*`, `fl*`, `mv*`, `cc*` | Mond |
| Jetpack | 7023–7077 | `jp*` | Figur |
| KAI-Bordcomputer | 7078–7206 | `kai*` | Schiff |
| Raumstationen innen (3.40–3.45, fünf Ausbaustufen) | 7207–9296 | `so*`, `sx*`, `x43*`, `x44*`, `x45*`, Stations-NPCs | Stationen |
| Spielschleife | 9297–9299 | `frame` | alles |
| Boost, Sternenstreifen, Hyperantrieb, Treibstoffkauf | 9300–9421 | `hy*`, `fb*` | Flug |
| Leistung (Monitor F3, Aufgaben-Budget, Lichter-Pool, Zusammenfassen) | 9422–9572 | `pf*`, `jobAdd`, `mrgStatic`, `lpl*`, `ql*` | alles |
| Gamepad | 9573–9624 | `GP`, `GPF`/`GPY`, `gpPoll` | Tasten |
| Tod, Respawn | 9625–9805 | `dth*` | |
| Multiplayer (PeerJS, Lobby, Chat, Marker, Beifahrer) | 9806–10083 | `NET`, `net*`, `x48*` | fast alles |
| Aussteigen ohne Blitz | 10084–10093 | `x49Fade` | |

**Spielzustände heute** (kein zentrales Zustandsobjekt, sondern verteilte Flags):
- `G.on` (im Spiel), `G.paused`, `G.st` = `fly` / `land` / `landed` / `take` / `dock` / `docked`.
- `G.gi` = zu Fuss im Schiff, `G.gm` = zu Fuss draussen (Boden), `GR.so` = in einer Raumstation, `GR.free` = freie Bodenszene, `ROV.on` = Rover, `BMS.on` = Baumodus, `HY.on` = Hyperraum, `DTH.on` = Tod, `MP.on` = Karte, `NXS.on` = Inventar, `KAI.on`, `DCUR` = Dialog, `NET.cho` = Chat offen.
- Viele Prüfungen sind darum doppelt und uneinheitlich (`uiBlock()`, `G.paused`, `DTH.on`, `NET.cho` … werden nicht überall gleich abgefragt).

**Spielstand:** ein Objekt `save` unter `localStorage['digosky']`, rund 70 Felder (`coins`, `fuel`, `suit`, `iv`, `mi`, `crash`, `kb`, `bases`, …). Keine Formatversion (nur Migrations-Flags `v`, `v33`, `v311`), nur eine Welt. Gespeichert wird bei 116 Stellen im Code, alle 30 s und beim Verlassen der Seite. **Die Position wird nicht gespeichert**: Nach dem Neuladen wacht man im Schiff auf („Guten Morgen, Pilot“).

---

## 2. Bug-Liste

Schweregrad: **hoch** = falsches Verhalten oder Stillstand, **mittel** = stört deutlich, **niedrig** = Schönheitsfehler.

### Konsole

| # | Fehler | Ort | Schwere |
|---|---|---|---|
| K1 | Keine JS-Fehler beim Durchklicken (Menü, Start, zu Fuss, Inventar, Karte, Pause, Schiff innen). | – | – |
| K2 | Shader-Warnung `X3595: gradient instruction used in a loop` beim Spielstart (Windows/ANGLE). Harmlos, kann aber auf manchen GPUs zu Flackern führen. | ein eigener Shader (onBeforeCompile, 21 Stellen) | niedrig |
| K3 | 70× `catch(e){}` und 26× `catch(_){}` verschlucken Fehler still. Echte Fehler tauchen darum nie in der Konsole auf. | ganze Datei | mittel |

### Tasten und Eingabe

| # | Fehler | Ort | Schwere |
|---|---|---|---|
| T1 | **F wechselt die Ansicht auch im Pausenmenü** (getestet). Der Handler prüft `G.paused` nicht. Laut Code gilt das auch für L (Landen/Start); nur K prüft die Pause. | Z. 356 | mittel |
| T2 | **H öffnet die Hilfe im Pausenmenü**; Esc schliesst dann erst die Hilfe, das Spiel bleibt pausiert (getestet). | Z. 5127–5133 | niedrig |
| T3 | **O hat zwei Bedeutungen:** zu Fuss/im Schiff Helm bzw. Sonnenvisier, im Pilotensitz gehalten Hyperantrieb. Im fliegenden Schiff zu Fuss löst O beides aus (Visier klappt + Warnung „Hyperantrieb nur vom Pilotensitz“). | Z. 4141, 9370 | mittel |
| T4 | **E hat im Flug drei Bedeutungen:** Rollen rechts, Andocken (halten), Interagieren. Rollen links ist Q, rechts aber E statt einer eigenen Taste. | Z. 519, 3117, 1891 | mittel |
| T5 | **L hat zu Fuss eine andere Bedeutung** (Schiff reparieren/starten, Meldung „Ohne Energiekern …“) als im Flug (Landen/Abdocken/Starten/POI betreten/Auto-Landung). | Z. 3679 | mittel |
| T6 | **Leertaste halten im gelandeten Zustand startet automatisch** (0,45 s). Widerspricht dem Fahrplan (kein Autostart) und kann versehentlich passieren. | Z. 4207 | mittel |
| T7 | **N (Notreserve Treibstoff) wirkt in jedem Zustand**, auch zu Fuss auf dem Planeten. | Z. 5132 | niedrig |
| T8 | **Strg und C ducken beide**; C ist im Flug zusätzlich Scannen. Doppelt belegt über Zustände, aber nicht gleichzeitig. | Z. 4161, 3692 | niedrig |
| T9 | **V**: im Flug Flugassistent, in der Station Perspektive wechseln (doppelt zu F). | Z. 3692, 9103 | niedrig |
| T10 | **Mausrad**: Hinweis sagt „Mausrad Zoom“ und „Mausrad Schnellleiste“. Tatsächlich wechselt das Rad zu Fuss die Schnellleiste, Zoom nur mit Shift/Alt. | Z. 4224, Hinweistext | niedrig |
| T11 | **Umbelegen ohne Konfliktprüfung:** Belegt man eine Aktion auf eine schon benutzte Taste, verliert die andere Aktion still ihre Taste. | `kd`, Z. 1893–1897 | mittel |
| T12 | **Umbelegen unvollständig:** O (Hyperantrieb/Helm), P (Pause), U (Mitflug), Z (Mitspieler anpeilen), Enter (Chat), Tab, 1–8, F3 fehlen in der Liste `ACT` und sind fest verdrahtet. | Z. 1891, 3696, 6434 | mittel |
| T13 | **Gamepad Flug:** Steuerkreuz rechts löst X (Warp) **und** T (Stationsmenü) gleichzeitig aus. Rollen rechts liegt auf X/□ (= E, auch Andocken), RB ist Bremse, die Hilfe sagt aber „LB/RB rollen“. | Z. 9580, 9587 | mittel |
| T14 | **Gamepad zu Fuss:** B/○ ist Schleichen, in Menüs aber Zurück. LT und rechte Maustaste benutzen beide den Gegenstand, R3 ist Helm. Belegung wirkt zufällig gewachsen. | Z. 9579 | niedrig |
| T15 | 17 einzelne `keydown`-Handler, teils in der Capture-Phase mit `stopImmediatePropagation`. Die Reihenfolge der Registrierung entscheidet, wer eine Taste bekommt. Jede neue Funktion kann alte Tasten unbemerkt schlucken. | ganze Datei | hoch (Wartung) |

### Logik, Zustände, Speichern

| # | Fehler | Ort | Schwere |
|---|---|---|---|
| L1 | **Welt ist nicht reproduzierbar:** Die Rausch-Tabelle `PERM` wird bei jedem Laden mit `Math.random()` gemischt. Planeten-Texturen und Formationen sehen nach jedem Neuladen anders aus, obwohl es `save.seed` gibt. Dazu 174 weitere `Math.random()`-Aufrufe. | Z. 80, 218 | hoch |
| L2 | **Position wird nicht gespeichert:** Nach dem Neuladen wacht man immer im Schiff auf (getestet, vorher stand man auf der Erde). | `wakeUp`, Z. 2694 | hoch (für Fahrplan) |
| L3 | **Flug-HUD erscheint zu Fuss im Schiff** und überlappt oben links den Ortsnamen („Schiffslager“) mit Höhe, Boost, Tank und Landeassistent (getestet). | HUD, `flyHud` | mittel |
| L4 | **Doppelte Funktion `nodeMesh`** (Z. 3267 und 6390). Die zweite überschreibt die erste, die erste ist toter Code. | Z. 3267 | niedrig |
| L5 | Beim Schliessen des Tabs fragt der Browser immer „Seite verlassen?“, sobald man im Spiel ist, obwohl beim Verlassen ohnehin gespeichert wird. | Z. 3712 | niedrig |
| L6 | Kein Spielstand-Format mit Version: Migration über verstreute Flags (`v`, `v33`, `v311`, Prüfungen wie `if(save.mi==null)…`). | Z. 2680 u. a. | mittel |
| L7 | Erde ist keine Kugel, sondern ein flaches Raster in einer eigenen Szene; Mond hat Lande-Patch plus eigene Bodenszene. Was man aus dem Orbit sieht, ist nicht dasselbe wie am Boden. | Z. 633–1283, 4234–4527 | hoch (für Fahrplan) |
| L8 | Startbildschirm: rund 3 s schwarzes Bild nach dem Laden, bevor das Menü erscheint. | Start | niedrig |

### Leistung (F3, im Vorschau-Browser, Schiff innen, Qualität „Niedrig (Auto)“)

| # | Befund | Schwere |
|---|---|---|
| P1 | 30 FPS, 80 Ruckler über 25 ms in 5 s (Bildrate vermutlich vom Vorschau-Fenster begrenzt, im echten Browser nachmessen). | mittel |
| P2 | **Speicher wächst um ~45 MB/s** (Heap 252 MB) – sehr viel Müll pro Bild, führt zu GC-Rucklern. Ursache: neue Vektoren/Objekte in der Spielschleife. | hoch |
| P3 | 212 Shader-Programme, 253 Geometrien schon im Schiffsinnenraum. Viele Material-Varianten statt weniger gemeinsamer Materialien. | mittel |
| P4 | Aufgaben-Budget („Aufgaben 3.09 ms“) frisst den grössten Teil der JS-Zeit. | niedrig |

---

## 3. Tastenbelegung heute

Spalten: **Fuss** = zu Fuss draussen (Planet, Mond, Luna City), **Schiff** = zu Fuss im Schiff, **Station** = in einer Raumstation, **Flug** = im Pilotensitz. „–“ = keine Wirkung. ⚠ = Konflikt oder Widerspruch.

| Taste | Fuss | Schiff | Station | Flug |
|---|---|---|---|---|
| W / S | gehen | gehen | gehen | Schub + / − |
| A / D | seitwärts | seitwärts | seitwärts | seitwärts schieben |
| Pfeiltasten | drehen / gehen | drehen / gehen | drehen | lenken (Gieren/Nicken) |
| Maus | Kamera | Kamera | Kamera | lenken |
| Linke Maustaste | Abbaulaser | – | – | Feuer |
| Rechte Maustaste | Gegenstand benutzen | Gegenstand benutzen | – | umsehen |
| Mausrad | Schnellleiste ⚠ (Hinweis sagt Zoom) | Schnellleiste | Schnellleiste | Kamera-Abstand |
| Shift | sprinten | sprinten | sprinten | Boost / Nachbrenner |
| Leertaste | springen, doppelt = Jetpack | springen | springen | steigen; **gelandet halten = Start** ⚠ |
| Strg | schleichen | schleichen | schleichen | sinken |
| C | schleichen | schleichen | schleichen | scannen ⚠ |
| E | benutzen / einsteigen | benutzen / hinsetzen | benutzen | **rollen rechts + andocken (halten)** ⚠ |
| Q | (Baumodus abbrechen) | – | – | rollen links |
| F | Ich-/Verfolgeransicht | Ich-/Verfolgeransicht | Ich-/Verfolgeransicht | Ansicht wechseln (auch in Pause ⚠) |
| V | – | – | Perspektive ⚠ (doppelt zu F) | Flugassistent / Newton |
| G | – | – | – | Feuer |
| B | – | – | – | Bremsen (Flip & Burn) |
| X | – | – | – | Warp |
| O | Helm / Visier | Visier ⚠ + Hyperantrieb-Warnung | Helm | Hyperantrieb (halten) ⚠ |
| L | Schiff reparieren / starten ⚠ | – | Hinweis „zurück ins Schiff“ | Landen / Abdocken / Starten / POI |
| K | – | – | – | Landeassistent an/aus |
| Y | – | – | – | aufstehen |
| T | – | – | – | Stationsmenü (angedockt) |
| N | Notreserve Treibstoff ⚠ | Notreserve | Notreserve | Notreserve |
| R | Abbaulaser (halten) | – | – | – |
| J | Jetpack nachfüllen | Jetpack nachfüllen | Jetpack nachfüllen | – |
| I / Tab | Inventar | Inventar | Inventar | Inventar |
| M | Karte | Karte | Karte | Karte |
| H | Hilfe (auch in Pause ⚠) | Hilfe | Hilfe | Hilfe |
| 1–8 | Schnellleiste | Schnellleiste | Schnellleiste | – |
| P / Esc | Pause (Esc schliesst zuerst offene Fenster) | Pause | Pause | Pause |
| U | Mitflug annehmen / beenden (Multiplayer) | ← | ← | ← |
| Z | Mitspieler anpeilen (Multiplayer) | ← | ← | ← |
| Enter | Chat (Multiplayer) | ← | ← | ← |
| F3 | Leistungsmessung | ← | ← | ← |

**Gamepad heute** (Xbox-Namen, PlayStation entsprechend):

| Knopf | Zu Fuss / im Schiff | Flug |
|---|---|---|
| Linker Stick | gehen | lenken |
| Rechter Stick | Kamera | umsehen |
| A | springen | steigen |
| B | schleichen ⚠ (in Menüs: zurück) | sinken |
| X | benutzen (E) | rollen rechts + andocken (E) ⚠ |
| Y | Ansicht (F) | Ansicht (F) |
| LB / RB | Schnellleiste − / + | rollen links (Q) / Bremse (B) ⚠ Hilfe sagt „rollen“ |
| LT | Gegenstand benutzen | Schub − |
| RT | Laser (R) | Schub + |
| View | Inventar | aufstehen (Y) |
| Menü | Pause | Pause |
| L3 | sprinten | Boost |
| R3 | Helm (O) | Feuer (G) |
| Steuerkreuz ▲ ▼ ◀ ▶ | Jetpack füllen, Hilfe, Karte, Scannen | Landen, Landeassistent, Karte, **Warp + Stationsmenü gleichzeitig** ⚠ |

**Fazit:** Die Belegung ist über 40 Versionen gewachsen. Es gibt kein Aktionssystem, keine Zustandsfilter an einer Stelle und kein Konflikt-Check. Prompt 02 sollte das komplett ersetzen und nicht flicken.

---

## 4. Behalten oder ersetzen

Leitlinie: Der Fahrplan baut ein anderes Spiel (eine nahtlose Kugelwelt statt Orbit plus getrennter Bodenszenen, malerischer Stil statt Metall-Realismus). Fast alles muss darum neu gebaut werden. Behalten lohnt sich bei **Ideen, Daten und kleinen, sauberen Bausteinen**, nicht bei grossen Systemen.

| System | Empfehlung | Begründung |
|---|---|---|
| Audio (WebAudio, Klänge, Musik-Sequencer) | **Behalten und umziehen** | Klein, funktioniert, kommt ohne Dateien aus. Später in Prompt 36 ausbauen. |
| Rauschfunktionen `vn`/`fbm` | **Ersetzen** | Nicht reproduzierbar (L1). Neu: Simplex-Rauschen mit Seed, auch im Worker nutzbar. |
| Spielstand | **Ersetzen** (Prompt 01) | Ohne Version, ohne Position, nur eine Welt. |
| Tasten, Gamepad, Umbelegen | **Ersetzen** (Prompt 02) | Siehe Abschnitt 3. Die Menü-Navigation mit Gamepad (`gpNav`, Fokus-Rahmen) ist eine gute Idee zum Übernehmen. |
| Hauptmenü, Pausenmenü, Einstellungen | **Ersetzen** (Prompt 03c) | Stil passt nicht zur Vorlage. Aufbau (Hauptknopf, Kacheln) als Idee behalten. |
| Planeten-Darstellung aus dem All, Ringe | **Ersetzen** (05a–06a) | Texturkugeln ohne begehbare Oberfläche. |
| Erde-Bodenszene, Natur | **Ersetzen** (05b, 07a–07c) | Flaches Raster, eigene Szene. Gras- und Pflanzen-Bausteine (`nat*`, `GB`) als Ideen-Quelle. |
| Mond, Lande-Patch, Planeten-Geologie | **Ersetzen** (05b, 08) | Laut Fahrplan ausdrücklich entfernen. |
| Flugmodell (Newton + Assistent) | **Teilweise behalten** | Die Physik-Idee (Schub, Assistent, Boost) ist gut; Zonen und Atmosphäre fehlen. In 09a neu aufsetzen, Werte übernehmen. |
| Landeassistent, Auto-Landen, Autostart | **Entfernen** (09b) | Fahrplan will Handlandung. |
| Hyperantrieb | **Ersetzen** (10) | Neue Animation geplant. |
| Schiff Wanderer VX-9, Cockpit | **Ersetzen** (03b, 21) | Stil passt nicht; neue Bauteile aus dem Formen-Baukasten. |
| Schiff innen, Anzugsspind, KAI | **Ersetzen oder streichen** | Neuer Start (Hütte, kein Schiff). KAI-Idee kann als Funk-Begleiter weiterleben. |
| Spielfigur | **Ersetzen** (13) | Realistischer Astronaut passt nicht zur Vorlage. IK- und Animationslogik (`fgIK`, `figStep`) als Vorlage nutzen. |
| Überleben (Sauerstoff, Anzug, Umwelt) | **Entfernen** (11) | Fahrplan: nur Leben und Ausdauer. |
| Inventar, Fabrikator, Rezepte, Gegenstände | **Daten behalten, UI ersetzen** | Die Listen `ITM`, `RC`, Baupläne sind wertvolle Spieldaten; Oberfläche neu im UI-Stil. |
| Basisbau, begehbare Basis | **Ersetzen** (16–17c) | Neues Level- und Münzsystem. Vorschau grün/rot als Idee behalten. |
| Cyberkristall-Start | **Ersetzen** (14, 18) | Neuer Start mit Hütte; Cyberkristalle kommen in Prompt 18 wieder. |
| Missionen, Geschichte | **Ersetzen** (18) | Fahrplan: alte Geschichte entfernen. |
| Sternenkarte | **Ersetzen** (04) | Logarithmischer Zoom ist gut, aber an das feste Sonnensystem gebunden. Zoom-Idee übernehmen. |
| Stationen aussen/innen (3.40–3.45) | **Ersetzen** (08) | Fünf übereinandergelegte Ausbaustufen, sehr viel Code (~2.100 Zeilen). Neubau im Stil ist einfacher als Umbau. |
| Luna City (5 Teilsysteme) | **Ersetzen** (25a) | Fahrplan: mit dem Stadt-Baukasten neu. Gebäude-Ideen und Fahrzeug-Namen als Vorlage. |
| NPCs (Stadt, Station) | **Ersetzen** (19a–20b) | Neue Modelle, Tagesablauf, Wahrnehmung. Die Instanz-Technik (ein Mesh je Körperteil) ist gut und wird übernommen. |
| NPC-Schiffe, Kampf im All | **Ersetzen** (21, 30) | |
| Tod und Respawn | **Ersetzen** (30) | Neu: Ohnmacht, Krankenhaus. |
| Leistung: F3-Monitor, Aufgaben-Budget, Qualitätsstufen | **Behalten und umziehen** | Funktioniert und wird ständig gebraucht. |
| Multiplayer (PeerJS, Räume mit Code, Chat) | **Netz-Schicht behalten, Inhalte ersetzen** (35a) | Verbindung, Lobby und Host-Verteilung laufen. Synchronisierte Inhalte ändern sich komplett. |

---

## 5. Technik-Empfehlung

### Ausgangslage
- Eine Datei mit 1,78 MB und ~10.000 sehr langen Zeilen. Jede Änderung braucht viel Suchen; jede Version kopiert die ganze Datei (45 Versionsdateien, zusammen ~45 MB im Repository).
- three.js r128 ist von April 2021. Seitdem sind viele Dinge dazugekommen oder besser geworden, die genau der Stil der Vorlage braucht: einfache Nachbearbeitung (Bloom, SSAO/GTAO, Tiefenschärfe, SMAA), sauberes Farbmanagement (sRGB standardmässig), `BatchedMesh` für viele unterschiedliche Objekte in einem Zeichenaufruf, bessere Schatten und Umgebungslicht, sowie die Möglichkeit, später auf WebGPU umzusteigen.
- Die geplante Kugelwelt braucht Web Worker (Gelände, Gras, Platzierung). Worker sind mit getrennten JavaScript-Dateien viel einfacher als aus einer einzigen HTML-Datei heraus.

### Möglichkeiten

| | A: Eine HTML-Datei, r128 | B: Eine HTML-Datei, neues three.js | C: Module ohne Build, neues three.js (Empfehlung) |
|---|---|---|---|
| Aufbau | wie heute | wie heute, three.js per Import-Map | `index.html` + `js/core`, `js/render`, `js/world` … als ES-Module, three.js per Import-Map |
| Stil der Vorlage | schwer: Nachbearbeitung und Farbmanagement selbst bauen | gut | gut |
| Web Worker | nur über Umwege (Blob-URLs) | nur über Umwege | einfach (`new Worker('js/world/terrain.worker.js', {type:'module'})`) |
| Arbeit mit Claude | langsam, Datei zu gross zum Lesen | langsam | schnell, jede Datei klein und klar |
| GitHub Pages | läuft | läuft | läuft (keine Build-Schritte nötig) |
| Lokal testen | Datei direkt öffnen | Datei direkt öffnen | **nur über lokalen Server** (`python -m http.server`, ist schon eingerichtet) |
| Versionen | ganze Datei kopieren | ganze Datei kopieren | Git-Tags pro Version statt Dateikopien (älteste Stände bleiben über Tags abrufbar) |
| Leistung | gleich | etwas besser (neuere Renderer-Optimierungen) | gleich wie B; Laden etwas mehr Anfragen, dafür Browser-Cache pro Datei |

### Empfehlung: **C – Module ohne Build mit aktuellem three.js**
1. **three.js auf eine aktuelle Version wechseln** und die Version fest einstellen. Die Dateien von three.js (Kern + benötigte Addons wie `EffectComposer`, `UnrealBloomPass`, `GTAOPass`, `SMAAPass`, `BokehPass`) **ins Repository legen** (`lib/three/`), statt sie vom CDN zu laden. So läuft das Spiel auch, wenn ein CDN ausfällt, und es gibt keine Überraschungen durch Updates.
2. **ES-Module** in Ordnern wie im Fahrplan (`js/core`, `js/render`, `js/world`, `js/player`, `js/npc`, `js/ui`, `js/net`, `js/audio`). Kein npm, kein Build.
3. **Neuanfang statt Umbau:** Die neue Code-Basis startet leer. Übernommen werden nur die Bausteine aus Abschnitt 4 („behalten“). Die alte Beta 3.49 bleibt als `DigoSky_Beta_3_49.html` spielbar (z. B. als „Classic“ verlinkt).
4. **Versionsdateien ändern:** Statt jedes Mal die ganze Datei zu kopieren, bekommt jede Version einen Git-Tag (`v4.00`, `v4.01` …). `CLAUDE.md` wird in Prompt 01 entsprechend angepasst.
5. **Versionssprung auf 4.00** mit dem Neustart, damit klar ist, dass es ein neues Spiel ist.

Folgen:
- **Aufwand:** Prompt 01 wird grösser (Struktur, Import-Map, Grundgerüst), dafür ist jeder spätere Prompt schneller und sicherer.
- **Leistung:** Kein Nachteil. Nachbearbeitung kostet GPU-Zeit, darum die Qualitätsstufen aus Prompt 03a (Niedrig ohne SSAO/Tiefenschärfe).
- **Risiko:** Lokales Öffnen per Doppelklick geht nicht mehr, nur noch über den lokalen Server oder GitHub Pages.

**Entscheidung durch Diego (02.12.2026): Variante C** – Module ohne Build mit aktuellem three.js. Festgehalten unter „Getroffene Entscheidungen“ in `FAHRPLAN_PROMPTS.md`.
