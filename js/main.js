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
import { renderer, scene, camera, canvas, followCamera, render, setQuality, setCloudTime, setViewShift, setAltitude, QUALITY } from './render/renderer.js';
import { createTerrain, RADIUS } from './world/terrain.js';
import { createVegetation, vegetationTime } from './world/vegetation.js';
import { createGrass, grassTime } from './world/grass.js';
import { createRuins } from './world/ruins.js';
import { createOutpost, outpostSite } from './world/outpost.js';
import { createFoot } from './player/foot.js';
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

const foot = createFoot(scene, terrainRef, () => outpost?.solids || []);
const ship = createShip(scene, terrainRef);
foot.show(false); ship.model.visible = false;

/* Startpunkt einer neuen Welt: flache Stelle nahe dem Ursprung, neben dem Aussenposten */
const findSpawn = () => outpostSite(terrainRef.current).spawn;

/* ---------- Zustände ---------- */
/* Hauptmenü-Szene: Kamera schwebt langsam vor einem Blickpunkt hin und her (kein voller Kreis, damit
   der Bildaufbau stimmt). Ohne gespielte Welt zeigt sie den Aussenposten mit geparktem Schiff. */
const menuCam = { focus: { x: 0, y: 0, z: 0 }, base: 0, r: 26, h: 7, t: 0 };
const focusLocal = new THREE.Vector3(), camW = { x: 0, y: 0, z: 0 }, grassAt = { x: 0, y: 0, z: 0 };

function menuSceneAtOutpost() {
  const o = outpostSite(terrainRef.current), sp = o.spawn;
  ship.placeAt(sp.x, sp.z + 16, Math.PI);
  // Blickpunkt zwischen Posten und Schiff, Kamera von der Seite des Startpunkts
  menuCam.focus = { x: (o.x + sp.x) / 2 + 1, y: 0, z: (o.z + sp.z + 16) / 2 };
  menuCam.base = Math.atan2(sp.z - 10 - menuCam.focus.z, sp.x - 8 - menuCam.focus.x);
  menuCam.r = 21; menuCam.h = 4.5;
}

defineState('menu', {
  enter() {
    foot.show(false); ship.model.visible = true;
    hud.showHud(false); showPause(false); showMenu(true); unlockPointer();
  },
  exit() { showMenu(false); setViewShift(0); },
  frame(dt) {
    menuCam.t += dt;
    // Szene rechts neben die Knopfspalte schieben (je schmaler das Fenster, desto mehr)
    const side = document.querySelector('.menu-side').getBoundingClientRect().right;
    if (side > 0) setViewShift(innerWidth > 700 ? Math.min(0.3, side / innerWidth * 0.5) : 0);   // bleibt, solange ein Unterfenster offen ist
    const f = menuCam.focus, t = terrainRef.current;
    updateOrigin(f);
    const a = menuCam.base + Math.sin(menuCam.t * 0.045) * 0.55;
    camW.x = f.x + Math.cos(a) * menuCam.r; camW.z = f.z + Math.sin(a) * menuCam.r;
    const gy = t.heightAt(f.x, f.z);
    camW.y = Math.max(t.heightAt(camW.x, camW.z) + 2.5, gy + menuCam.h + Math.sin(menuCam.t * 0.07) * 0.8);
    camera.position.set(camW.x - origin.x, camW.y - origin.y, camW.z - origin.z);
    toLocal({ x: f.x, y: gy + 2.2, z: f.z }, focusLocal);
    camera.up.set(0, 1, 0);
    camera.lookAt(focusLocal);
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
    beginFrame(foot.focus());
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
    beginFrame(ship.focus());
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
      const p = ship.exitPoint();
      foot.placeAt(p.x, p.z, p.yaw);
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
    // Wo man ist: bis es Planeten gibt (Prompt 05), steht die Testwelt für die „Erde“ im Heimatsystem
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
function beginFrame(focusW) {
  updateOrigin(focusW);
  const t = terrainRef.current;
  t.update(focusW);
  // Höhe über Grund: Sichtweite anpassen; weit oben keine Pflanzen (zu klein, kosten nur Zeit)
  const alt = focusW.y - t.heightAt(focusW.x, focusW.z), ra = RADIUS + Math.max(0, alt);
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
  return { mode: mode === 'ship' ? 'ship' : 'foot', foot: foot.serialize(), ship: ship.serialize() };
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
    foot.placeAt(sp.x, sp.z, 0);
    ship.placeAt(sp.x, sp.z + 16, Math.PI);   // Schiff steht vor der Figur, Nase zur Seite
  }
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
  menuCam.focus = { x: f.x, y: f.y, z: f.z };
  menuCam.base = Math.atan2(camera.position.z + origin.z - f.z, camera.position.x + origin.x - f.x);
  menuCam.r = 18; menuCam.h = 5; menuCam.t = 0;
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
    const t = performance.now() / 1000;
    grassTime(t); vegetationTime(t); setCloudTime(t);
    stateFrame(dt, alpha);
    padNav(dt);
    menuTick();                 // nach dem Spielzustand: ein „Weiter“ per Knopf löst nicht gleich einen Sprung aus
    hud.hudTick(dt);
    if (game.state !== 'map') render();
    if (hud.debugOn()) hud.setDebug(debugText());
    endFrame();
  },
});

/* ---------- Test- und Leistungsanzeige (F3) ---------- */
function teleport(dx) {
  if (game.state === 'ship') { const s = ship.s; s.wp.x += dx; const h = terrainRef.current.heightAt(s.wp.x, s.wp.z) + 40; if (s.wp.y < h) s.wp.y = h; }
  else { const p = foot.p.wp; foot.placeAt(p.x + dx, p.z, foot.p.yaw); }
  hud.toast('Test: +' + dx / 1000 + ' km');
}
/* Test für Prompt 05a: Schiff 3100 km über den Boden setzen, Nase nach unten – dann ohne Ladebild landen */
function toOrbit() {
  const s = ship.s;
  s.wp.y += 3100000; s.vel.set(0, 0, 0); s.grounded = false; s.gearDown = false;
  s.q.setFromEuler(new THREE.Euler(-1.2, 0, 0)); s.camInit = false;
  hud.toast('Test: Orbit, 3100 km hoch');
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
    `Welt-Position  x ${f.x.toFixed(2)}  y ${f.y.toFixed(2)}  z ${f.z.toFixed(2)}  (${(Math.hypot(f.x, f.z) / 1000).toFixed(2)} km vom Ursprung)`,
    `Zeichen-Ursprung  ${origin.x} / ${origin.y} / ${origin.z}`,
    `Kamera lokal  ${camera.position.x.toFixed(1)} / ${camera.position.y.toFixed(1)} / ${camera.position.z.toFixed(1)}`,
    w ? `Welt „${w.name}“ · Seed ${w.seed}` : 'Keine Welt geladen',
    inGame() ? '[F4] Test: 10 km weiter springen' + (game.state === 'ship' ? ' · [F6] Test: in den Orbit' : '') : '',
  ].join('\n');
}

if (new URLSearchParams(location.search).has('dev')) window.DS = { game, renderer, scene, camera, ship, foot, setPaused, setState, pauseGame, QUALITY, applyGfx, terrain: terrainRef, input, veg: () => veg, grass: () => grass, ruins: () => ruins, outpost: () => outpost, galaxy: () => worldGalaxy() };

bus.on('saveError', () => hud.toast('Speichern fehlgeschlagen – Browser-Speicher voll?', 4));
