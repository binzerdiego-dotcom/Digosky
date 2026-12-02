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
import { renderer, scene, camera, canvas, followCamera, render, setQuality, setCloudTime, QUALITY, QUALITY_ORDER } from './render/renderer.js';
import { createTerrain } from './world/terrain.js';
import { createVegetation, vegetationTime } from './world/vegetation.js';
import { createGrass, grassTime } from './world/grass.js';
import { createRuins } from './world/ruins.js';
import { createFoot } from './player/foot.js';
import { createShip } from './player/ship.js';
import { initMenu, showMenu, showPause } from './ui/menu.js';
import * as hud from './ui/hud.js';
import { initControls, openControls, controlsOpen } from './ui/controls.js';
import { padNav } from './ui/padnav.js';

console.info('DigoSky Beta ' + VERSION + ' · three.js r' + THREE.REVISION);

save.loadStore();
initInput(canvas);
{ const c = findConflicts(); if (c.length) console.warn('Doppelt belegte Tasten:', c); }

/* Taste für Hinweise, z. B. „[E]“ – zeigt immer die aktuelle Belegung und das benutzte Gerät */
const K = (id) => '[' + label(id) + ']';

/* ---------- Welt ---------- */
const terrainRef = { current: null };
let terrainSeed = null, veg = null, grass = null, ruins = null;
function useTerrain(seed) {
  if (terrainSeed === seed && terrainRef.current) return;
  terrainRef.current?.clear(); veg?.dispose(); grass?.dispose(); ruins?.dispose();
  terrainRef.current = createTerrain(scene, seed);
  veg = createVegetation(scene, terrainRef.current);
  grass = createGrass(scene, terrainRef.current);
  ruins = createRuins(scene, terrainRef.current);
  grass.setQuality(QUALITY[gfxName()].grass);
  terrainSeed = seed;
}

/* Grafik-Qualität (gespeichert in den Einstellungen) */
function gfxName() { const g = save.settings().gfx; return QUALITY[g] ? g : 'hoch'; }
function applyGfx(name) {
  save.settings().gfx = name; save.saveSettings();
  setQuality(name);
  grass?.setQuality(QUALITY[name].grass);
  const b = document.getElementById('btn-gfx'); if (b) b.textContent = 'Grafik: ' + QUALITY[name].label;
}
setQuality(gfxName());
useTerrain(hashSeed('DigoSky Menü'));

const foot = createFoot(scene, terrainRef);
const ship = createShip(scene, terrainRef);
foot.show(false); ship.model.visible = false;

/* Startpunkt einer neuen Welt: flache Stelle nahe dem Ursprung suchen */
function findSpawn() {
  const t = terrainRef.current;
  let best = null;
  for (let i = 0; i < 120; i++) {
    const a = i * 2.4, r = 20 + i * 9, x = Math.cos(a) * r, z = Math.sin(a) * r;
    let sl = 0;
    for (let k = 0; k < 6; k++) { const b = k / 6 * 6.283; sl += Math.abs(t.heightAt(x + Math.cos(b) * 16, z + Math.sin(b) * 16) - t.heightAt(x, z)); }
    if (!best || sl < best.sl) best = { x, z, sl };
  }
  return best;
}

/* ---------- Zustände ---------- */
const menuCam = { focus: { x: 0, y: 0, z: 0 }, a: 0 };
const focusLocal = new THREE.Vector3();

defineState('menu', {
  enter() {
    foot.show(false); ship.model.visible = game.prev != null && game.prev !== 'menu';
    hud.showHud(false); showPause(false); showMenu(true); unlockPointer();
  },
  exit() { showMenu(false); },
  frame(dt) {
    menuCam.a += dt * 0.035;
    const f = menuCam.focus, t = terrainRef.current;
    updateOrigin(f);
    const r = 150, cx = f.x + Math.cos(menuCam.a) * r, cz = f.z + Math.sin(menuCam.a) * r;
    camera.position.set(cx - origin.x, Math.max(t.heightAt(cx, cz), t.heightAt(f.x, f.z)) + 38 - origin.y, cz - origin.z);
    toLocal({ x: f.x, y: t.heightAt(f.x, f.z) + 12, z: f.z }, focusLocal);
    camera.up.set(0, 1, 0);
    camera.lookAt(focusLocal);
    const u = t.update(f);
    veg.update(f, u.moved);
    ruins.update(f);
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
    if (hit('map')) hud.toast('Die Karte kommt in einem späteren Update');
  },
});

defineState('ship', {
  enter() { foot.show(false); ship.model.visible = true; ship.resetCam(); },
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
    if (ex && hit('interact')) {
      const p = ship.exitPoint();
      foot.placeAt(p.x, p.z, p.yaw);
      setState('foot');
    }
  },
});

/* Vorbereitet für spätere Prompts – noch ohne Inhalt */
for (const s of ['vehicle', 'station', 'map', 'hyper', 'dialog']) defineState(s, {});

/* Gemeinsam für alle Spielzustände: Ursprung mitziehen, Gelände nachladen, Licht folgen lassen */
function beginFrame(focusW) {
  updateOrigin(focusW);
  const u = terrainRef.current.update(focusW);
  veg.update(focusW, u.moved);
  ruins.update(focusW);
  grass.update(focusW);
  toLocal(focusW, focusLocal);
  followCamera(focusLocal);
}

/* ---------- Welt öffnen / speichern ---------- */
function collect() {
  if (game.state === 'menu') return null;
  return { mode: game.state === 'ship' ? 'ship' : 'foot', foot: foot.serialize(), ship: ship.serialize() };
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
  menuCam.focus = { ...(game.state === 'ship' ? ship.focus() : foot.focus()) };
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
  if (!locked() && inGame() && !game.paused) pauseGame(true);
});
canvas.addEventListener('click', () => { if (inGame() && !game.paused) lockPointer(); });
initMenu({ play, resume: () => pauseGame(false), quit: quitToMenu });
initControls();
document.getElementById('btn-controls').onclick = () => openControls(() => document.getElementById('btn-controls').focus({ preventScroll: true }));
document.getElementById('btn-controls-main').onclick = () => openControls(() => document.getElementById('btn-controls-main').focus({ preventScroll: true }));
document.getElementById('btn-gfx').onclick = () => applyGfx(QUALITY_ORDER[(QUALITY_ORDER.indexOf(gfxName()) + 1) % QUALITY_ORDER.length]);
applyGfx(gfxName());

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
      if (hit('pause') && !controlsOpen()) pauseGame(!game.paused);
      hud.setClickPrompt(!game.paused && !locked() && device.last === 'kb');
    }
    if (hit('debug')) hud.toggleDebug();
    if (hit('teleport') && hud.debugOn()) teleport(10000);
    const t = performance.now() / 1000;
    grassTime(t); vegetationTime(t); setCloudTime(t);
    stateFrame(dt, alpha);
    padNav(dt);                 // nach dem Spielzustand: ein „Weiter“ per Knopf löst nicht gleich einen Sprung aus
    hud.hudTick(dt);
    render();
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
function debugText() {
  const f = game.state === 'ship' ? ship.focus() : game.state === 'foot' ? foot.focus() : menuCam.focus;
  const i = renderer.info.render, w = save.currentWorld();
  return [
    `FPS ${stats.fps.toFixed(0)} · Bild ${stats.frameMs.toFixed(1)} ms · Physik-Schritte ${stats.steps}`,
    `Zeichenaufrufe ${i.calls} · Dreiecke ${(i.triangles / 1000).toFixed(0)}k · Kacheln ${terrainRef.current.chunkCount()} · Gras ${grass.count()} · Blumen ${grass.flowers()}`,
    `Grafik ${QUALITY[gfxName()].label}`,
    padDebug(),
    `Zustand ${game.state}${game.paused ? ' (Pause)' : ''}`,
    `Welt-Position  x ${f.x.toFixed(2)}  y ${f.y.toFixed(2)}  z ${f.z.toFixed(2)}  (${(Math.hypot(f.x, f.z) / 1000).toFixed(2)} km vom Ursprung)`,
    `Zeichen-Ursprung  ${origin.x} / ${origin.y} / ${origin.z}`,
    `Kamera lokal  ${camera.position.x.toFixed(1)} / ${camera.position.y.toFixed(1)} / ${camera.position.z.toFixed(1)}`,
    w ? `Welt „${w.name}“ · Seed ${w.seed}` : 'Keine Welt geladen',
    inGame() ? '[F4] Test: 10 km weiter springen' : '',
  ].join('\n');
}

if (new URLSearchParams(location.search).has('dev')) window.DS = { game, renderer, scene, camera, ship, foot, setPaused, setState, pauseGame, QUALITY, applyGfx, terrain: terrainRef, input, ruins: () => ruins };

bus.on('saveError', () => hud.toast('Speichern fehlgeschlagen – Browser-Speicher voll?', 4));
