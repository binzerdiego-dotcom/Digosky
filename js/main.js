/* DigoSky – Einstieg. Verbindet Kern (Zustände, Schleife, Spielstand), Grafik, Welt, Spieler und Oberfläche. */
import * as THREE from 'three';
import { VERSION } from './core/version.js';
import { bus } from './core/bus.js';
import { game, defineState, setState, setPaused, inGame, stateFixed, stateFrame } from './core/state.js';
import { startLoop } from './core/loop.js';
import { hashSeed } from './core/rng.js';
import { origin, updateOrigin, setOrigin, toLocal } from './core/origin.js';
import * as input from './core/input.js';
import { initInput, pollInput, hit, label, endFrame, lockPointer, unlockPointer, locked, device, findConflicts, padDebug } from './core/input.js';
import * as save from './core/save.js';
import { renderer, scene, camera, canvas, followCamera, render, setQuality, setViewShift, setAltitude, setLocalUp, QUALITY, updateSky, setPlanet, setRings } from './render/renderer.js';
import { createDayCycle } from './world/daycycle.js';
import { createTerrain, RADIUS, setWaterColor } from './world/terrain.js';
import { createWeather } from './world/weather.js';
import { initAudio, updateAudio, thunder } from './audio/audio.js';
import { createVegetation, vegetationTime } from './world/vegetation.js';
import { createGrass, grassTime } from './world/grass.js';
import { createRuins } from './world/ruins.js';
import { createOutpost, outpostSite } from './world/outpost.js';
import { createFoot, frameAt } from './player/foot.js';
import { PLANET_AXIS } from './world/planetshape.js';
import { createShip } from './player/ship.js';
import { initMenu, showMenu, showPause, menuTick } from './ui/menu.js';
import * as hud from './ui/hud.js';
import { initControls } from './ui/controls.js';
import { initSettings, openSettings } from './ui/settings.js';
import { subOpen } from './ui/screens.js';
import { padNav } from './ui/padnav.js';
import { createGalaxy } from './world/galaxy.js';
import { openStarmap, closeStarmap, starmapTick, starmapOpen } from './ui/starmap.js';

console.info('DigoSky Beta ' + VERSION + ' · three.js r' + THREE.REVISION);

save.loadStore();
initInput(canvas);
{ const c = findConflicts(); if (c.length) console.warn('Doppelt belegte Tasten:', c); }

/* Taste für Hinweise, z. B. „[E]“ – zeigt immer die aktuelle Belegung und das benutzte Gerät */
const K = (id) => '[' + label(id) + ']';

/* ---------- Welt ---------- */
const terrainRef = { current: null };
let terrainSeed = null, veg = null, grass = null, ruins = null, outpost = null;
function useTerrain(seed) {
  if (terrainSeed === seed && terrainRef.current) return;
  terrainRef.current?.clear(); veg?.dispose(); grass?.dispose(); ruins?.dispose(); outpost?.dispose();
  terrainRef.current = createTerrain(scene, seed);
  veg = createVegetation(scene, terrainRef.current);
  grass = createGrass(scene, terrainRef.current);
  ruins = createRuins(scene, terrainRef.current);
  outpost = createOutpost(scene, terrainRef.current);
  grass.setQuality(QUALITY[gfxName()].grass);
  terrainSeed = seed;
}

/* Grafik-Qualität (gespeichert in den Einstellungen) */
function gfxName() { const g = save.settings().gfx; return QUALITY[g] ? g : 'hoch'; }
function applyGfx(name) {
  save.settings().gfx = name; save.saveSettings();
  setQuality(name);
  grass?.setQuality(QUALITY[name].grass);
}
setQuality(gfxName());
useTerrain(hashSeed('DigoSky Menü'));

/* Tag und Nacht (Prompt 06a): Uhrzeit der Welt, Sonne, Mond, Sterne; die Luft liegt um die „Erde“ */
setPlanet({ x: 0, y: -RADIUS, z: 0 }, RADIUS, PLANET_AXIS);
const day = createDayCycle();
const lastUp = new THREE.Vector3(0, 1, 0);
const UP_START = new THREE.Vector3(0, 1, 0);

/* Wetter (Prompt 06b): Wolken, Niederschlag, Nebel, Gewitter, dazu die Klänge */
const weather = createWeather(scene, terrainRef);
weather.setPlanet(hashSeed('DigoSky Menü'), null);
weather.onThunder(thunder);
initAudio();

const foot = createFoot(scene, terrainRef, () => outpost?.solids || []);
const ship = createShip(scene, terrainRef);
foot.show(false); ship.model.visible = false;

/* Startpunkt einer neuen Welt: flache Stelle nahe dem Ursprung, neben dem Aussenposten */
const findSpawn = () => outpostSite(terrainRef.current).spawn;

/* ---------- Zustände ---------- */
/* Hauptmenü-Szene: Kamera schwebt langsam vor einem Blickpunkt hin und her (kein voller Kreis, damit
   der Bildaufbau stimmt). Ohne gespielte Welt zeigt sie den Aussenposten mit geparktem Schiff. */
const menuCam = { focus: { x: 0, y: 0, z: 0 }, base: 0, r: 26, h: 7, t: 0 };
const focusLocal = new THREE.Vector3(), camW = { x: 0, y: 0, z: 0 }, grassAt = { x: 0, y: 0, z: 0 }, upV = new THREE.Vector3();

function menuSceneAtOutpost() {
  const o = outpostSite(terrainRef.current), sp = o.spawn;
  ship.placeAt({ x: sp.x, y: 0, z: sp.z + 16 }, Math.PI);
  // Blickpunkt zwischen Posten und Schiff, Kamera von der Seite des Startpunkts
  menuCam.focus = { x: (o.x + sp.x) / 2 + 1, y: 0, z: (o.z + sp.z + 16) / 2 };
  menuCam.base = Math.atan2(sp.z - 10 - menuCam.focus.z, sp.x - 8 - menuCam.focus.x);
  menuCam.r = 21; menuCam.h = 4.5;
}

defineState('menu', {
  enter() {
    foot.show(false); ship.model.visible = true;
    hud.showHud(false); showPause(false); showMenu(true); unlockPointer();
    day.setHourAt(UP_START, 16.3);        // Hauptmenü: immer später Nachmittag mit warmem Licht
    weather.force('klar');                // … und schönes Wetter mit ein paar Wolken
  },
  exit() { showMenu(false); setViewShift(0); },
  frame(dt) {
    menuCam.t += dt;
    // Szene rechts neben die Knopfspalte schieben (je schmaler das Fenster, desto mehr)
    const side = document.querySelector('.menu-side').getBoundingClientRect().right;
    if (side > 0) setViewShift(innerWidth > 700 ? Math.min(0.3, side / innerWidth * 0.5) : 0);   // bleibt, solange ein Unterfenster offen ist
    const t = terrainRef.current;
    // Blickpunkt auf den Boden legen: Gelände und Pflanzen laden ihre Detailstufen nach dem Abstand zu diesem Punkt
    // (lag er auf Höhe 0 statt auf dem ~1 km hohen Boden, blieb das Gelände grob, Schnee schimmerte durch und Bäume schwebten)
    menuCam.focus.y = t.heightAt(menuCam.focus.x, menuCam.focus.z);
    const f = menuCam.focus;
    updateOrigin(f);
    const a = menuCam.base + Math.sin(menuCam.t * 0.045) * 0.55;
    camW.x = f.x + Math.cos(a) * menuCam.r; camW.z = f.z + Math.sin(a) * menuCam.r;
    const gy = t.heightAt(f.x, f.z);
    camW.y = Math.max(t.heightAt(camW.x, camW.z) + 2.5, gy + menuCam.h + Math.sin(menuCam.t * 0.07) * 0.8);
    camera.position.set(camW.x - origin.x, camW.y - origin.y, camW.z - origin.z);
    toLocal({ x: f.x, y: gy + 2.2, z: f.z }, focusLocal);
    camera.up.set(0, 1, 0);
    camera.lookAt(focusLocal);
    setLocalUp(upV.set(0, 1, 0));
    weather.update(dt, f, day.day, 16.3, performance.now() / 1000);
    t.update(f);
    veg.update(f);
    ruins.update(f);
    // Gras zwischen Kamera und Blickpunkt: deckt den Vordergrund und die Szene ab
    grassAt.x = camW.x + (f.x - camW.x) * 0.55; grassAt.z = camW.z + (f.z - camW.z) * 0.55; grassAt.y = gy;
    grass.update(grassAt);
    ship.frame(dt, false);
    followCamera(focusLocal);
  },
});

defineState('foot', {
  enter() { foot.show(true); ship.model.visible = true; hud.showShip(false); },
  fixed(dt) { foot.fixed(dt); ship.fixed(dt, false); },
  frame(dt) {
    beginFrame(foot.focus(), dt);
    foot.frame(dt); ship.frame(dt, false);
    const near = ship.distTo(foot.p.wp) < 7;
    hud.setHint(near ? K('interact') + ' Einsteigen' : '');
    if (near && hit('interact')) { setState('ship'); return; }
    if (hit('inventory')) hud.toast('Das Inventar kommt in einem späteren Update');
    if (hit('map')) setState('map');
  },
});

defineState('ship', {
  enter(data) { foot.show(false); ship.model.visible = true; if (!data?.fromMap) ship.resetCam(); },
  exit() { hud.showShip(false); },
  fixed(dt) { ship.fixed(dt, true); },
  frame(dt) {
    beginFrame(ship.focus(), dt);
    ship.frame(dt, true);
    hud.showShip(true, ship.speed() * 3.6, ship.altitude());
    const ex = ship.canExit(), gearUp = !ship.s.gearDown;
    const steer = device.last === 'pad' ? 'Rechter Stick lenken' : 'Maus lenken';
    hud.setHint(ex ? `${K('interact')} Aussteigen · ${K('thrust')} Schub · ${K('rise')} steigen`
      : gearUp && ship.s.grounded ? `${K('gear')} Fahrwerk ausfahren`
      : `${K('thrust')}/${K('brake')} Schub · ${steer} · ${K('rollL')}/${K('rollR')} rollen · ${K('boost')} Boost · ${K('rise')}/${K('sink')} steigen/sinken · ${K('gear')} Fahrwerk`);
    if (hit('gear')) { const g = ship.toggleGear(); hud.toast(g === null ? 'Am Boden bleibt das Fahrwerk draussen' : g ? 'Fahrwerk ausgefahren' : 'Fahrwerk eingefahren', 1.4); }
    if (hit('hyper')) hud.toast('Der Hyperraum kommt in einem späteren Update');
    if (hit('map')) { setState('map'); return; }
    if (ex && hit('interact')) {
      const e = ship.exitPoint();
      foot.placeAt(e.p, e.yaw);
      setState('foot');
    }
  },
});

/* Sternenkarte: Galaxie der aktuellen Welt (aus ihrem Seed, erst beim ersten Öffnen erzeugt).
   Solange sie offen ist, steht die Welt still und das 3D-Bild wird nicht gezeichnet. */
let galaxy = null, mapReturn = 'foot';
function worldGalaxy() {
  const seed = save.currentWorld()?.seed ?? 1;
  if (!galaxy || galaxy.seed !== seed) galaxy = createGalaxy(seed);
  return galaxy;
}
defineState('map', {
  enter(data, from) {
    mapReturn = from === 'ship' ? 'ship' : 'foot';
    hud.showHud(false); unlockPointer();
    // Wo man ist: die Welt ist die „Erde“ im Heimatsystem (weitere Planeten zum Landen in 05c/08)
    openStarmap(worldGalaxy(), { system: 0, planet: 'Erde' }, () => setState(mapReturn, { fromMap: true }));
  },
  exit() { closeStarmap(); hud.showHud(true); lockPointer(); },
  frame(dt) {
    starmapTick(dt);
    if (hit('map') && starmapOpen()) closeStarmap();
  },
});

/* Vorbereitet für spätere Prompts – noch ohne Inhalt */
for (const s of ['vehicle', 'station', 'hyper', 'dialog']) defineState(s, {});

/* Gemeinsam für alle Spielzustände: Ursprung mitziehen, Gelände nachladen, Licht folgen lassen */
let highUp = false, grassHidden = false;
function beginFrame(focusW, dt) {
  updateOrigin(focusW);
  const t = terrainRef.current;
  t.update(focusW);
  // Füllicht folgt dem Ort auf der Kugel, die Uhr läuft (in der Pause ist dt = 0)
  setLocalUp(t.upAt(focusW, upV));
  lastUp.copy(upV);
  if (dt > 0) day.advance(dt, upV);
  weather.update(dt, focusW, day.day, day.hourAt(upV), performance.now() / 1000);
  // Höhe über Grund: Sichtweite anpassen; weit oben keine Pflanzen (zu klein, kosten nur Zeit)
  const alt = t.altitude(focusW), ra = RADIUS + Math.max(0, alt);
  setAltitude(alt, Math.sqrt(Math.max(0, ra * ra - RADIUS * RADIUS)));
  const high = alt > 2500, grassOff = alt > 50;      // Gras reicht nur ~40 m weit: von weiter oben nicht sichtbar
  let force = false;
  if (high !== highUp) { highUp = high; veg.setVisible(!high); force = !high; }
  if (grassOff !== grassHidden) { grassHidden = grassOff; grass.setVisible(!grassOff); }
  if (!high) {
    veg.update(focusW, force);
    ruins.update(focusW);
  }
  if (!grassOff) grass.update(focusW);
  toLocal(focusW, focusLocal);
  followCamera(focusLocal);
}

/* ---------- Welt öffnen / speichern ---------- */
function collect() {
  if (game.state === 'menu') return null;
  const mode = game.state === 'map' ? mapReturn : game.state;
  return { mode: mode === 'ship' ? 'ship' : 'foot', foot: foot.serialize(), ship: ship.serialize(), time: day.day };
}
save.setCollector(collect);
save.startAutosave(() => !!save.currentWorld() && inGame());

function play(id) {
  const w = save.openWorld(id);
  if (!w) return;
  useTerrain(w.seed);
  const d = w.data;
  if (d && d.foot && d.ship) {
    ship.restore(d.ship);
    foot.restore(d.foot);
  } else {
    const sp = findSpawn();
    foot.placeAt({ x: sp.x, y: 0, z: sp.z }, 0);
    ship.placeAt({ x: sp.x, y: 0, z: sp.z + 16 }, Math.PI);   // Schiff steht vor der Figur, Nase zur Seite
  }
  // Wetter und Wasserfarbe aus dem Steckbrief der „Erde“ im Heimatsystem dieser Welt
  const erde = worldGalaxy().getSystem(0).planets.find((p) => p.name === 'Erde');
  weather.setPlanet(w.seed, erde);
  weather.force(null);
  setWaterColor(erde?.colors?.water);
  // Uhrzeit: gespeicherte Zeit der Welt, neue Welten beginnen am Morgen
  if (d && Number.isFinite(d.time)) day.set(d.time); else day.setHourAt(UP_START, 8.5);
  const mode = d && d.mode === 'ship' ? 'ship' : 'foot';
  const f = mode === 'ship' ? ship.focus() : foot.focus();
  setOrigin(f);
  terrainRef.current.prime(f);
  veg.update(f, true);
  setPaused(false);
  setState(mode);
  hud.showHud(true);
  hud.setPlace(w.name);
  lockPointer();
  hud.toast(d ? 'Willkommen zurück' : 'Willkommen in ' + w.name);
  save.saveNow('start');
}

function quitToMenu() {
  save.saveNow('menü');
  const f = game.state === 'ship' ? ship.focus() : foot.focus();
  if (Math.hypot(f.x, f.z) < 15000 && Math.abs(f.y) < 3000) {
    // nahe am Start („oben“ ≈ +Y): das Menü zeigt die Stelle, wo man aufgehört hat
    menuCam.focus = { x: f.x, y: f.y, z: f.z };
    menuCam.base = Math.atan2(camera.position.z + origin.z - f.z, camera.position.x + origin.x - f.x);
    menuCam.r = 18; menuCam.h = 5;
  } else menuSceneAtOutpost();      // weiter weg: zurück zum Aussenposten
  menuCam.t = 0;
  save.closeWorld();
  setPaused(false);
  setState('menu');
}

/* ---------- Pause ---------- */
let pauseT = 0;
function pauseGame(v) {
  if (!inGame()) return;
  // Esc kommt manchmal doppelt an (Mauszeiger freigeben + Taste) → kurz nach dem Umschalten ignorieren
  if (performance.now() - pauseT < 350) return;
  pauseT = performance.now();
  setPaused(v);
  showPause(v);
  if (v) { unlockPointer(); save.saveNow('pause'); } else lockPointer();
}
document.addEventListener('pointerlockchange', () => {
  // Esc gibt im Browser zuerst den Mauszeiger frei → dann pausieren
  if (!locked() && inGame() && !game.paused && game.state !== 'map') pauseGame(true);
});
canvas.addEventListener('click', () => { if (inGame() && !game.paused) lockPointer(); });
initMenu({ play, resume: () => pauseGame(false), quit: quitToMenu, settings: openSettings });
initControls();
initSettings({ gfx: applyGfx });
applyGfx(gfxName());
menuSceneAtOutpost();

/* ---------- Schleife ---------- */
setState('menu');
const stats = startLoop({
  fixed(dt) {
    stateFixed(dt);
    if (inGame() && !game.paused) save.addPlayTime(dt);
  },
  frame(dt, alpha) {
    pollInput();
    if (inGame()) {
      if (hit('pause') && !subOpen()) pauseGame(!game.paused);
      hud.setClickPrompt(!game.paused && !locked() && device.last === 'kb');
    }
    if (hit('debug')) hud.toggleDebug();
    if (hit('teleport') && hud.debugOn()) teleport(10000);
    if (hit('orbit') && hud.debugOn() && game.state === 'ship') toOrbit();
    if (hit('timeskip') && hud.debugOn()) { day.day += 1 / 24; day.update(); hud.toast('Test: Uhrzeit ' + day.clockAt(lastUp), 1.2); }
    if (hit('weather') && hud.debugOn()) hud.toast('Test: Wetter ' + weather.cycle(), 1.5);
    const t = performance.now() / 1000;
    grassTime(t); vegetationTime(t);
    stateFrame(dt, alpha);
    if (game.state !== 'map') updateSky(day, dt);
    if (inGame()) hud.setTime(day.clockAt(lastUp), day.hourAt(lastUp));
    updateAudio(dt, weather.mix, inGame() && !game.paused);
    padNav(dt);
    menuTick();                 // nach dem Spielzustand: ein „Weiter“ per Knopf löst nicht gleich einen Sprung aus
    hud.hudTick(dt);
    if (game.state !== 'map') render();
    if (hud.debugOn()) hud.setDebug(debugText());
    endFrame();
  },
});

/* ---------- Test- und Leistungsanzeige (F3) ---------- */
/* Test: dist Meter in Blickrichtung über die Kugel springen (F4: 10 km) */
function teleport(dist) {
  const isShip = game.state === 'ship', p = isShip ? ship.s.wp : foot.p.wp, t = terrainRef.current;
  const d = [0, 0, 0];
  t.dirOf(p, d);
  // Richtung: Blick der Kamera, in die Bodenebene gelegt
  const up = upV.set(d[0], d[1], d[2]), fw = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  fw.addScaledVector(up, -fw.dot(up)).normalize();
  const a = dist / RADIUS, q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3().crossVectors(up, fw).normalize(), a);
  const nd = up.clone().applyQuaternion(q), target = { x: nd.x * RADIUS, y: nd.y * RADIUS - RADIUS, z: nd.z * RADIUS };
  if (isShip) {
    const s = ship.s, alt = Math.max(40, t.altitude(s.wp));
    t.surfacePoint(nd.x, nd.y, nd.z, s.wp, alt);
    s.q.premultiply(q); s.vel.applyQuaternion(q); s.camInit = false;
  } else foot.placeAt(target, foot.p.yaw);
  hud.toast('Test: +' + dist / 1000 + ' km');
}
/* Test für Prompt 05a: Schiff 3100 km über den Boden setzen, Nase nach unten – dann ohne Ladebild landen */
function toOrbit() {
  const s = ship.s, up = terrainRef.current.upAt(s.wp, upV);
  s.wp.x += up.x * 3100000; s.wp.y += up.y * 3100000; s.wp.z += up.z * 3100000;
  s.vel.set(0, 0, 0); s.grounded = false; s.gearDown = false;
  frameAt(up, s.q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.2, 0, 0))); s.camInit = false;
  hud.toast('Test: Orbit, 3100 km hoch');
}
/* Ort auf dem Planeten für die Testanzeige: Breite/Länge (Grad), Höhe über dem Meer */
function placeText(f) {
  const t = terrainRef.current, d = [0, 0, 0];
  t.dirOf(f, d);
  const A = PLANET_AXIS, lat = Math.asin(d[0] * A[0] + d[1] * A[1] + d[2] * A[2]) * 180 / Math.PI;
  // Länge um die Planetenachse, 0° am Startpunkt
  const ax = new THREE.Vector3(...A), dv = new THREE.Vector3(...d);
  const ref = new THREE.Vector3(0, 1, 0).addScaledVector(ax, -ax.y).normalize(), east = new THREE.Vector3().crossVectors(ax, ref);
  dv.addScaledVector(ax, -dv.dot(ax));
  const lon = Math.atan2(dv.dot(east), dv.dot(ref)) * 180 / Math.PI;
  const h = t.heightDir(d[0], d[1], d[2]), fromStart = Math.acos(Math.min(1, d[1])) * RADIUS / 1000;
  return `Breite ${lat.toFixed(2)}° · Länge ${lon.toFixed(2)}° · Boden ${h.toFixed(0)} m ü. M. · über Grund ${t.altitude(f).toFixed(1)} m · ${fromStart.toFixed(1)} km vom Start`;
}
function debugText() {
  const f = game.state === 'ship' || (game.state === 'map' && mapReturn === 'ship') ? ship.focus() : game.state === 'menu' ? menuCam.focus : foot.focus();
  const i = renderer.info.render, w = save.currentWorld();
  return [
    `FPS ${stats.fps.toFixed(0)} · Bild ${stats.frameMs.toFixed(1)} ms · Physik-Schritte ${stats.steps}`,
    `Zeichenaufrufe ${i.calls} · Dreiecke ${(i.triangles / 1000).toFixed(0)}k · Kacheln ${terrainRef.current.chunkCount()}/${terrainRef.current.tileTotal()} · Gelände ${(terrainRef.current.tileTris() / 1000).toFixed(0)}k · Gras ${grass.count()} · Blumen ${grass.flowers()}`,
    `Grafik ${QUALITY[gfxName()].label}`,
    padDebug(),
    `Zustand ${game.state}${game.paused ? ' (Pause)' : ''}`,
    `Welt-Position  x ${f.x.toFixed(2)}  y ${f.y.toFixed(2)}  z ${f.z.toFixed(2)}`,
    placeText(f),
    `Uhrzeit ${day.clockAt(lastUp)} · Tag ${Math.floor(day.day) + 1} · Mond ${(day.moonPhase * 100).toFixed(0)} % · Belichtung ${renderer.toneMappingExposure.toFixed(2)}`,
    `Wetter ${weather.label} · Wolken ${(weather.mix.cover * 100).toFixed(0)} % · Wind ${(weather.mix.wind * 100).toFixed(0)} % · Regen ${(weather.mix.rain * 100).toFixed(0)} %`,
    `Zeichen-Ursprung  ${origin.x} / ${origin.y} / ${origin.z}`,
    `Kamera lokal  ${camera.position.x.toFixed(1)} / ${camera.position.y.toFixed(1)} / ${camera.position.z.toFixed(1)}`,
    w ? `Welt „${w.name}“ · Seed ${w.seed}` : 'Keine Welt geladen',
    inGame() ? '[F4] Test: 10 km weiter springen · [F7] Uhrzeit +1 h · [F8] Wetter' + (game.state === 'ship' ? ' · [F6] Test: in den Orbit' : '') : '',
  ].join('\n');
}

if (new URLSearchParams(location.search).has('dev')) window.DS = { game, renderer, scene, camera, ship, foot, teleport, stats, setPaused, setState, pauseGame, QUALITY, applyGfx, terrain: terrainRef, input, veg: () => veg, grass: () => grass, ruins: () => ruins, outpost: () => outpost, galaxy: () => worldGalaxy(), day, setRings, render, weather };

bus.on('saveError', () => hud.toast('Speichern fehlgeschlagen – Browser-Speicher voll?', 4));
