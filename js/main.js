/* DigoSky – Einstieg. Verbindet Kern (Zustände, Schleife, Spielstand), Grafik, Welt, Spieler und Oberfläche. */
import * as THREE from 'three';
import { VERSION } from './core/version.js?v=4.40';   // Kennung: neue Version wird nie aus dem Browser-Speicher genommen
import { bus } from './core/bus.js';
import { game, defineState, setState, setPaused, inGame, stateFixed, stateFrame } from './core/state.js';
import { startLoop } from './core/loop.js';
import { hashSeed, mixSeed } from './core/rng.js';
import { origin, updateOrigin, setOrigin, toLocal } from './core/origin.js';
import * as input from './core/input.js';
import { initInput, pollInput, hit, label, endFrame, lockPointer, unlockPointer, locked, device, findConflicts, padDebug, rumble } from './core/input.js';
import * as save from './core/save.js';
import { renderer, scene, camera, canvas, followCamera, render, setQuality, setViewShift, setAltitude, setLocalUp, QUALITY, updateSky, setPlanet, setRings, setAir, setSunVisible, setIndoor, cloudShadeNow } from './render/renderer.js';
import { createDayCycle } from './world/daycycle.js';
import { createTerrain, RADIUS } from './world/terrain.js';
import { terrainProfile } from './world/planettypes.js';
import { createWeather } from './world/weather.js';
import { initAudio, updateAudio, thunder, setFlight, touchdown, gearSound, warnBeep, setJetpack, hammer, punchSound, pickupSound, levelUp, coinSound, stepDone, missionSound, findSound, setMachineHum, setTraffic, npcVoice } from './audio/audio.js';
import { createVegetation, vegetationTime } from './world/vegetation.js';
import { createRocks, rocksTick } from './world/rocks.js';
import { createMining } from './player/mining.js';
import { serializeInventory, restoreInventory, takeItems } from './player/inventory.js';
import { PRICE } from './world/resources.js';
import { serializeProgress, restoreProgress, xpInfo, coinCount, addCoins, addXp, level as playerLevel } from './player/progress.js';
import { createCamp, GROW_TIME } from './player/camp.js';
import { createTutorial } from './player/tutorial.js';
import { createBase } from './player/base.js';
import { unlocksAt } from './player/buildings.js';
import { initBuildUi, openBuildMenu, setBuildBar, openBases, openStorage, initStorageUi, setBaseHud } from './ui/build.js';
import { openFactory, openTerminal, initFactoryUi } from './ui/factory.js';
import { openField, openUpgrade, initFarmUi } from './ui/farm.js';
import { openAway, duration, initAwayUi } from './ui/away.js';
import * as tutView from './ui/tutorial.js';
import { initTrade, openTrade } from './ui/trade.js';
import { initInventory, openInventory, pickupTick } from './ui/inventory.js';
import { bootActive, bootTick } from './ui/boot.js';
import { createGrass, grassTime } from './world/grass.js';
import { createRuins } from './world/ruins.js';
import { createCrash } from './world/crash.js';
import { createMissions } from './player/missions.js';
import { createDiscoveries, KINDS as FINDS } from './player/discoveries.js';
import { radioSay, radioTick, radioClear, radioNow, radioResume, radioFace, radioBusy } from './ui/radio.js';
import { openTalk, initTalk } from './ui/talk.js';
import { openLogbook, openJobs, initLogbook } from './ui/logbook.js';
import { createOutpost, outpostSite, outpostDist } from './world/outpost.js';
import { createHut, hutSpawn, HUT_LAST } from './world/hut.js';
import { createStation } from './world/station.js';
import { createTraffic } from './traffic/traffic.js';
import { createHail } from './player/hail.js';
import { createPilotView } from './ui/pilotview.js';
import { hideShipMark } from './ui/shipmark.js';
import { createFoot, frameAt } from './player/foot.js';
import { createCrowd } from './npc/crowd.js';
import { show20, show100 } from './npc/show.js';
import { stationLife, outpostLife } from './npc/places.js';
import { forgetAll, clearView } from './npc/mind.js';
import { voiceOf } from './npc/names.js';
import { createSocial } from './player/social.js';
import { bubbleTick } from './ui/bubbles.js';
import { PLANET_AXIS } from './world/planetshape.js';
import { createShip } from './player/ship.js';
import { createReentry } from './render/reentry.js';
import { createParticles } from './render/particles.js';
import { createHyperFx } from './render/hyperfx.js';
import { createHyper } from './player/hyper.js';
import { projectWaypoint } from './ui/waypoint.js';
import { initMenu, showMenu, showPause, menuTick } from './ui/menu.js';
import * as hud from './ui/hud.js';
import { initControls } from './ui/controls.js';
import { initSettings, openSettings } from './ui/settings.js';
import { subOpen, closeScreen } from './ui/screens.js';
import { padNav } from './ui/padnav.js';
import { createGalaxy, systemBodies } from './world/galaxy.js';
import { createSkyBodies } from './world/skybodies.js';
import { createBeltRocks } from './world/beltrocks.js';
import { createCometJets } from './world/cometjets.js';
import { openStarmap, closeStarmap, starmapTick, starmapOpen } from './ui/starmap.js';
import { pickStartPlanet } from './world/start.js';
import { TYPES as BODY_TYPES } from './world/planets.js';
import { DEPOSIT_TYPES } from './world/deposits.js';
import { grabThumb } from './ui/thumb.js';

console.info('DigoSky Beta ' + VERSION + ' · three.js r' + THREE.REVISION);

save.loadStore();
initInput(canvas);
{ const c = findConflicts(); if (c.length) console.warn('Doppelt belegte Tasten:', c); }

/* Taste für Hinweise, z. B. „[E]“ – zeigt immer die aktuelle Belegung und das benutzte Gerät */
const K = (id) => '[' + label(id) + ']';

/* ---------- Welt ----------
   Man ist immer auf einem Planeten (oder Mond) der Galaxie dieser Welt: here = { system, name }.
   Die „Erde“ im Heimatsystem hat den Seed der Welt und den Aussenposten; jeder andere Körper bekommt einen
   eigenen Seed, seinen Radius und das Profil seines Typs (Prompt 05c). Planetenmitte immer bei (0, -Radius, 0). */
const terrainRef = { current: null };
let terrainKey = null, veg = null, rocks = null, grass = null, ruins = null, outpost = null;
/* Hütte am Startplatz (Prompt 14) mit Hof (Prompt 15); Zustand und Taten in js/player/camp.js. Neue Welten haben
   noch kein Schiff (shipOwned = false): Es liegt abgestürzt in der Nähe (crash, Prompt 18) und muss repariert werden.
   Ältere Spielstände behalten ihres. */
let hut = null, shipOwned = true, crash = null;
let social = null;         // Gespräche mit Leuten (Prompt 20b), entsteht weiter unten
let stations = [];          // Stationen und Andock-Plattformen über dem Startpunkt (Prompt 08)
const HOME = { system: 0, name: 'Erde' };
/* Galaxie der aktuellen Welt (aus ihrem Seed, erst bei Bedarf erzeugt) */
let galaxy = null;
function worldGalaxy() {
  const seed = save.currentWorld()?.seed ?? 1;
  if (!galaxy || galaxy.seed !== seed) galaxy = createGalaxy(seed);
  return galaxy;
}
let here = { ...HOME }, herePlanet = null;
/* Startplanet der Welt (Prompt 12): zufällig aus dem Seed, beim ersten Betreten gewählt; dort steht der Aussenposten.
   Ältere Welten ohne Eintrag haben die Erde als Start. */
let startRef = { ...HOME };
const isHome = (ref) => ref.system === 0 && ref.name === 'Erde';
const isStart = (ref) => ref.system === startRef.system && ref.name === startRef.name;
const spotKey = (ref) => ref.system + ':' + ref.name + (ref.station ? '@' + ref.station : '');
const planetKey = (ref) => ref.system + ':' + ref.name;
/* Seed des Geländes: Erde = Seed der Welt (alte Spielstände bleiben gleich), sonst gemischt */
const bodySeed = (worldSeed, ref) => (isHome(ref) ? worldSeed : mixSeed(worldSeed, ref.system, hashSeed(ref.name)));
function findBody(galaxy, ref) {
  return systemBodies(galaxy.getSystem(ref.system)).find((b) => b.name === ref.name) || null;
}
let baseReady = false;                   // Basis für dieses Gelände schon aufgestellt?
function useTerrain(seed, planet = null, ref = HOME) {
  const key = seed + ':' + (planet ? ref.system + ':' + planet.name + (isStart(ref) ? ':start' : '') : '');
  if (terrainKey === key && terrainRef.current) return;
  terrainRef.current?.clear(); veg?.dispose(); rocks?.dispose(); grass?.dispose(); ruins?.dispose(); outpost?.dispose(); hut?.dispose(); crash?.dispose();
  for (const st of stations) st.dispose();
  stations = []; social?.reset(); hail?.reset(); crowd.clear();
  // Aussehen der Erde nur für die Erde des Heimatsystems; auf dem Startplaneten der Welt steht die Hütte,
  // in der Menü-Welt (ohne Planet) der Aussenposten mit dem Schiff
  const earthLook = !planet || isHome(ref), startHere = !!planet && isStart(ref), home = !planet || startHere;
  const profile = terrainProfile(planet, { home: earthLook });
  const radius = planet ? planet.radiusKm * 1000 : RADIUS;
  // Auf der Plattform eines Gasriesen gilt höchstens 1,2 g (die Plattform gleicht aus)
  const gravity = planet?.type === 'gas' ? Math.min(1.2, planet.gravity) : planet?.gravity ?? 1;
  terrainRef.current = createTerrain(scene, seed, { radius, profile, gravity, home, camp: startHere ? 'hut' : 'outpost' });
  veg = createVegetation(scene, terrainRef.current);
  rocks = createRocks(scene, terrainRef.current);
  grass = createGrass(scene, terrainRef.current);
  ruins = createRuins(scene, terrainRef.current);
  // Aussenposten in der Menü-Welt, Bergbau-Aussenposten mit Bohrturm auf Asteroiden, Hütte auf dem Startplaneten
  const mining = planet?.type === 'asteroid';
  outpost = !planet || mining ? createOutpost(scene, terrainRef.current, { mining }) : null;
  hut = startHere ? createHut(scene, terrainRef.current, camp.stage, { bed: camp.st.bed.planted, grow: camp.st.bed.grow / GROW_TIME, collector: camp.st.col.built }) : null;
  // Absturzstelle (Prompt 18) auf dem Startplaneten
  crash = startHere ? createCrash(scene, terrainRef.current, rocks, missions.crashState()) : null;
  stations = (planet?.stations || []).map((d) => createStation(scene, terrainRef.current, d));
  // Leute auf den Stationen und am Aussenposten (Prompt 19a), aus dem Seed des Ortes
  // und mit Tagesablauf, Betten und Wegenetz (Prompt 20a)
  const live = (name, at, life) => crowd.add(name, life.people, { floor: at.floor, collide: at.collide, solids: at.solids,
    place: at === outpost ? 'dem Aussenposten' : name, label: at === outpost ? `Aussenposten, ${here.name}` : name, life: { ...life, obstacles: (nav) => shipInWay(nav, at) } });
  for (const st of stations) live(st.def.name, st, stationLife(st, mixSeed(seed, hashSeed(st.def.name))));
  if (outpost) live('aussenposten', outpost, outpostLife(outpost, mixSeed(seed, 19)));
  grass.setQuality(QUALITY[gfxName()].grass);
  baseReady = true;
  baseCtl.attach(planet ? planetKey(ref) : null, startHere);          // Gebäude der Basis dieses Planeten (Prompt 16)
  // Luft, Himmel und Ringe dieses Planeten; Luna und die Nachbarplaneten nur am Himmel der Erde
  setPlanet({ x: 0, y: -radius, z: 0 }, radius, PLANET_AXIS);
  setAir(profile);
  setRings(planet?.rings ? radius * 1.6 : 0, planet?.rings ? radius * 2.5 : 0, 0.75);
  // Himmelskörper (Prompt 08): was man von diesem Körper aus am Himmel sieht
  const g = worldGalaxy(), sysRef = planet ? ref : HOME;
  skyBodies.setHere(g.getSystem(sysRef.system), planet || findBody(g, HOME));
  beltRocks.setBelt(planet?.type === 'asteroid' ? g.getSystem(sysRef.system).belt || null : null);
  cometJets.setHost(terrainRef.current, planet?.type === 'komet', seed);
  weather.setPlanet(seed, planet, { clouds: profile.clouds, air: profile.air.density });
  // Schiffsverkehr (Prompt 21): Häfen, Überflüge und Orbit dieses Körpers
  traffic.setWorld({ body: planet || findBody(g, HOME), bodies: systemBodies(g.getSystem(sysRef.system)), terrain: terrainRef.current, seed, stations, outpost, mining, sky: skyBodies, air: profile.air.density > 0 ? 1 : 0, time: Math.round(day.day * 1440) });
  terrainKey = key;
}

/* Grafik-Qualität (gespeichert in den Einstellungen) */
function gfxName() { const g = save.settings().gfx; return QUALITY[g] ? g : 'hoch'; }
function applyGfx(name) {
  save.settings().gfx = name; save.saveSettings();
  setQuality(name);
  grass?.setQuality(QUALITY[name].grass);
}
setQuality(gfxName());

/* Leute (Prompt 19a): Gruppen auf Stationen und Aussenposten; gebaut wird, was in der Nähe ist */
const crowd = createCrowd(scene, renderer, camera), crowdEye = { x: 0, y: 0, z: 0 };
function crowdTick(dt) {
  if (game.state === 'map' || game.state === 'hyper') return;
  crowdEye.x = camera.position.x + origin.x; crowdEye.y = camera.position.y + origin.y; crowdEye.z = camera.position.z + origin.z;
  const on = game.state === 'foot' || game.state === 'dialog', p = foot.p.wp;
  outpost?.update(dt, on ? p : null, day.hourAt(UP_START));          // Schiebetür der Schleuse
  crowd.update(dt, crowdEye, on ? p : null, day.hourAt(UP_START), social.me());
  bubbleTick(dt, crowd.talking(talkers), camera, on ? foot.head(headW) : crowdEye, social.partner, game.paused || !inGame() || inFlight() || !!photo?.clean);
}
/* Schiffsverkehr (Prompt 21): Flugpläne laufen immer weiter, gezeichnet wird, was in der Nähe ist */
const traffic = createTraffic(scene, renderer, camera), trafficCtx = { eye: crowdEye, focus: null, vel: null, ship: null, foot: null, flying: false, alt: 0 }, STILL = { x: 0, y: 0, z: 0 };
function trafficTick(dt) {
  if (game.state === 'hyper' || !terrainRef.current) return;
  const c = trafficCtx, s = ship.s, flying = inFlight() || (game.state === 'map' && mapReturn === 'ship');
  crowdEye.x = camera.position.x + origin.x; crowdEye.y = camera.position.y + origin.y; crowdEye.z = camera.position.z + origin.z;
  c.focus = game.state === 'menu' ? menuCam.focus : flying ? s.wp : foot.p.wp;
  c.vel = flying && !s.grounded ? s.vel : STILL; c.flying = flying && !s.grounded && game.state !== 'map';
  c.ship = shipOwned || game.state === 'menu' ? s : null; c.foot = game.state === 'foot' || game.state === 'dialog' ? foot.p.wp : null;
  c.alt = terrainRef.current.altitude(c.focus);
  traffic.update(dt, c);
  if (c.flying && dt > 0) { const bump = traffic.collide(s); if (bump) shipBump(bump); }
  if (game.state !== 'map') traffic.render();
  trafficSound(dt, c); pilotView.tick();
  if (dt > 0 && (viewT -= dt) < 0) { viewT = 1e9; pilotView.warm(); }        // Bild im Funk: Shader früh vorbereiten
}
/* Im Schiff unterwegs (auch während eines Funkgesprächs) */
const inFlight = () => game.state === 'ship' || game.state === 'hail';
const pilotView = createPilotView(renderer), bumpN = new THREE.Vector3();
let viewT = 9, hail = null;
/* Mit einem anderen Schiff zusammengestossen: Schaden nach Aufprall-Tempo (m/s) */
function shipBump(v) {
  const dmg = Math.min(0.3, Math.max(0, v - 5) * 0.006);
  ship.s.hull = Math.max(0.05, ship.s.hull - dmg); ship.s.shake = Math.min(3, 0.6 + v * 0.05);
  touchdown(Math.min(1, 0.3 + v / 50), 'fest'); rumble(Math.min(1, 0.4 + v / 60), 0.8, 260);
  if (dmg > 0.01) hud.toast(`Zusammenstoss! Rumpf −${Math.round(dmg * 100)} %`, 2.2);
}
/* Klang des nächsten fahrenden Schiffs: Rauschen im Vorbeiflug, Tonhöhe nach Annäherung, Blaulicht als Zweiklang */
function trafficSound(dt, c) {
  let best = null, top = 0;
  if (dt > 0 && inGame() && game.state !== 'map') for (const a of traffic.list()) {
    const reach = 90 + a.S.r * 26, k = (0.12 + Math.min(1.2, a.thrust)) * Math.max(0, 1 - a.d / reach) ** 1.6 * (a.S.low ? 0.4 : 1); if (a.speed < 5000 && k > top) { top = k; best = a; }
  }
  if (!best) { setTraffic(0, 1, 0, 0, dt); return; }
  const a = best, d = Math.max(1, a.d), near = ((a.w.x - c.vel.x) * (c.eye.x - a.p.x) + (a.w.y - c.vel.y) * (c.eye.y - a.p.y) + (a.w.z - c.vel.z) * (c.eye.z - a.p.z)) / d;
  toLocal(a.p, bumpN).applyMatrix4(camera.matrixWorldInverse);
  const air = game.state === 'foot' || game.state === 'dialog' ? 1 : 0.55;             // im Cockpit gedämpft
  setTraffic(Math.min(1, top) * air, Math.max(0.7, Math.min(1.5, 1 + near / 340)) * (a.S.r > 12 ? 0.6 : 1), Math.max(-0.9, Math.min(0.9, bumpN.x / d)), traffic.siren() * air, dt);
}
const talkers = [], headW = { x: 0, y: 0, z: 0 };
/* Steht das Schiff nicht auf dem Landefeld, gehen die Leute darum herum (nav.block) */
const shipSeen = new WeakMap();
function shipInWay(nav, at) {
  const w = ship.s.wp, on = shipOwned && Math.abs(w.y - (at.deck?.y ?? at.pad.top)) < 6;
  const l = on ? nav.local(w) : [0, 0], key = on && Math.max(Math.abs(l[0]), Math.abs(l[1])) < 30 ? l.map((v) => Math.round(v * 2)).join() : '';
  if ((shipSeen.get(nav) ?? '') === key) return;
  shipSeen.set(nav, key);
  nav.block(key ? [[l[0], l[1], 4.6]] : []);
}

/* Tag und Nacht (Prompt 06a): Uhrzeit der Welt, Sonne, Sterne; Monde, Planeten, Kometen aus den Bahnen (Prompt 08) */
const day = createDayCycle();
const skyBodies = createSkyBodies();
const beltRocks = createBeltRocks(scene);      // Gürtel-Brocken am Himmel eines Asteroiden
const cometJets = createCometJets(scene);      // Gasfontänen auf einem Kometen
const lastUp = new THREE.Vector3(0, 1, 0);
const UP_START = new THREE.Vector3(0, 1, 0);

/* Wetter (Prompt 06b): Wolken, Niederschlag, Nebel, Gewitter, dazu die Klänge */
const weather = createWeather(scene, terrainRef);
weather.onThunder(thunder);
initAudio();

/* Basis-Ausbau (Prompt 16): Gebäude, Bau-Modus, Hauptgebäude. Logik in js/player/base.js, hier nur die Verbindungen
   (die Abhängigkeiten werden erst beim Benutzen gelesen, darum Funktionen bzw. Getter). */
const BUILD_DUST = [0.7, 0.64, 0.56], buildUp = new THREE.Vector3();
const baseCtl = createBase({
  scene, camera, hud, K, label,
  terrain: () => terrainRef.current, hut: () => hut, crash: () => crash, veg: () => veg, rocks: () => rocks, grass: () => grass,
  get foot() { return foot; },
  effects: {
    puff(spots) { terrainRef.current.upAt(spots[0], buildUp); for (const p of spots) particles.puff(p, buildUp, 16, BUILD_DUST); },
    hammer: (n) => hammer(n), harvest: () => pickupSound(), deny: () => warnBeep(),
    // Abbau (Prompt 17a): Bohrstaub, Dampf, Brummen, Stromausfall
    dust(p, tint, k) { terrainRef.current.upAt(p, buildUp); particles.plume(p, buildUp, k > 0.6 ? 2 : 1, tint, 0.35, 0.42); },
    steam(p, k) { terrainRef.current.upAt(p, buildUp); particles.plume(p, buildUp, 1, [0.93, 0.95, 0.96], 1.4 * k, 0.28); },
    // Fabriken (Prompt 17b): Rauch aus dem Kamin (k = 1 dunkel, weniger = heller Dampf)
    smoke(p, k) { terrainRef.current.upAt(p, buildUp); const c = 0.72 - k * 0.42; particles.plume(p, buildUp, 1, [c, c * 0.98, c * 0.96], 1.9, 0.16 + k * 0.14); },
    hum: (level, dt) => setMachineHum(level, dt),
    powerFail(g) { hud.toast(`Stromausfall · Bedarf ${g.use} kW, Erzeugung ${g.supply} kW · alle Maschinen stehen`, 4); warnBeep(); },
  },
  hutPower: () => camp.stage >= HUT_LAST,
  campUse: () => !!camp.st.col.built,
  openStorage: (view) => openWindow(openStorage, view), openFactory: (view) => openWindow(openFactory, view), openTerminal: (view) => openWindow(openTerminal, view),
  openCrop: (view) => openWindow(openField, view), openUpgrade: (view) => openWindow(openUpgrade, view),
  // Zeit ohne Spieler (Prompt 17c): Hof mitrechnen, danach berichten
  campAdvance: (sec) => camp.advance(sec), away: (rep) => showAway(rep),
  saved: () => { save.saveNow('basis'); thumbWanted = true; },
  startKey: () => planetKey(startRef),
  /* Darf hier eine Basis-Bake stehen? (nur nahe dem Ankunftsort, wo „oben“ +Y ist; nicht auf Stationen) */
  here() {
    const p = foot.p.wp, t = terrainRef.current;
    if (herePlanet?.type === 'gas') return { ok: false, why: 'Auf der Plattform eines Gasriesen kann man nicht bauen' };
    if (stationAt(p)) return { ok: false, why: 'Auf Stationen kann man nicht bauen' };
    if (outpost && outpostDist(t, p) < 45) return { ok: false, why: 'Zu nah am Aussenposten' };
    if (t.upAt(p, buildUp).y < 0.9998) return { ok: false, why: 'Zu weit vom Ankunftsort · Basen gehen nur in seiner Nähe' };
    return { ok: true, why: '' };
  },
});

/* Hauptmenü-Welt: die Erde mit eigenem Seed */
useTerrain(hashSeed('DigoSky Menü'));

/* Feste Körper in der Nähe von p: Aussenposten oder Station (sonst eine leere Liste) */
const NO_SOLIDS = [];
const solidMix = [];
function solidsNear(p) {
  const fix = solidsAt(p), ships = traffic.solids(p);       // gelandete Schiffe (Prompt 21)
  if (!ships.length) return fix;
  trafficMix.length = 0; trafficMix.push(...fix, ...ships); return trafficMix;
}
const trafficMix = [];
function solidsAt(p) {
  if (outpost && outpostDist(terrainRef.current, p) < 60) return outpost.solids;
  const cs = crash?.solidsNear(p);           // Wrack, Spuren, Höhle (Prompt 18)
  if (cs) return cs;
  const bs = baseCtl.solidsNear(p);          // Gebäude der Basis (Prompt 16)
  if (hut && hut.near(p)) {
    if (!bs) return hut.solids;
    solidMix.length = 0; solidMix.push(...hut.solids, ...bs);
    return solidMix;
  }
  if (bs) return bs;
  for (const st of stations) if (st.near(p)) return st.solids;
  return NO_SOLIDS;
}
const stationAt = (p) => stations.find((st) => st.near(p)) || null;
/* Das Schiff als Hindernis für die Verfolgerkamera zu Fuss: Kugeln entlang des Rumpfs und auf den Flügeln */
const SHIP_BLOCK = [[0, 0, -3], [0, 0, -1.5], [0, 0, 0], [0, 0, 1.5], [0, 0, 3], [-1.4, -0.1, 2], [1.4, -0.1, 2], [-2.6, -0.3, 0.7], [2.6, -0.3, 0.7]];
const shipBlockers = SHIP_BLOCK.map(() => ({ x: 0, y: 0, z: 0, r: 1.05 })), sbV = new THREE.Vector3();
function shipBlock() {
  if (!shipOwned) return [];
  const s = ship.s;
  if (Math.hypot(s.wp.x - foot.p.wp.x, s.wp.y - foot.p.wp.y, s.wp.z - foot.p.wp.z) > 25) return [];
  SHIP_BLOCK.forEach(([x, y, z], i) => {
    sbV.set(x, y, z).applyQuaternion(s.q);
    const b = shipBlockers[i];
    b.x = s.wp.x + sbV.x; b.y = s.wp.y + sbV.y; b.z = s.wp.z + sbV.z; b.r = Math.abs(x) > 2 ? 0.6 : 1.05;
  });
  return shipBlockers;
}
const foot = createFoot(scene, terrainRef, solidsNear, () => shipBlock());
/* Wind fürs Schiff: Stärke aus dem Wetter, Richtung fest (wie die Wolken), in die Bodenebene gelegt */
const WIND_DIR = new THREE.Vector3(1, 0, 0.35).normalize();
function windAt(up, out) {
  out.copy(WIND_DIR).addScaledVector(up, -WIND_DIR.dot(up));
  if (out.lengthSq() < 1e-6) return out.set(0, 0, 0);
  return out.normalize().multiplyScalar(4 + weather.mix.wind * 14);
}
/* Boden für das Schiff: Deck einer Station oder Landefeld am Aussenposten (sonst -Infinity) */
function floorAt(p) {
  const st = stationAt(p);
  if (st) return st.floorBelow(p);
  if (outpost && outpostDist(terrainRef.current, p) < 60) return outpost.floorBelow(p);
  return baseCtl.floorBelow(p);              // Landeplatz der Basis (Prompt 16)
}
const ship = createShip(scene, terrainRef, { floorAt, windAt, onLand: landed });
const reentry = createReentry(scene);       // Plasma beim Atmosphäreneintritt (09a)
const particles = createParticles(scene);   // Staub, Gischt, Rauch, Funken (09b)

/* ---------- Landen (Prompt 09b) ----------
   Aufsetzen bewerten (Meldung, Klang, Staub und Funken), Landeplätze (Leitlichter, Wartung) */
const RATING = { weich: 'Butterweich gelandet', gut: 'Gelandet', hart: 'Harte Landung', crash: 'Bruchlandung!' };
const DUST = [0.62, 0.55, 0.45], downV = new THREE.Vector3(), dustAt = { x: 0, y: 0, z: 0 };
function landed(e) {
  if (game.state !== 'ship' && game.state !== 'foot') return;
  touchdown(Math.min(1, e.sink / 12 + e.dmg * 1.5), e.kind);
  const s = ship.s;
  if (s.impactAt && e.kind !== 'deck') particles.impact(s.impactAt, ship.up(), s.impactK, e.kind === 'wasser', DUST);
  else if (s.impactAt) particles.impact(s.impactAt, ship.up(), s.impactK * 0.6, false, [0.55, 0.57, 0.6]);
  if (game.state !== 'ship') return;
  const pct = Math.round(e.dmg * 100);
  let t = RATING[e.rating] + (pct > 0 ? ` · Rumpf −${pct} %` : '');
  if (!e.gear && e.kind !== 'wasser') t = 'Bauchlandung' + (pct > 0 ? ` · Rumpf −${pct} %` : '');
  if (e.kind === 'wasser' && e.rating !== 'crash') t = 'Auf dem Wasser aufgesetzt' + (pct > 0 ? ` · Rumpf −${pct} %` : '');
  hud.toast(t, e.rating === 'crash' ? 3 : 1.8);
}
/* Landeplätze in der Nähe: Landefeld am Aussenposten und auf jeder Station */
function padsHere() {
  const out = [];
  if (outpost) out.push(outpost);
  for (const st of stations) out.push(st);
  return out;
}
let repairMsg = 0;
function padTick(dt) {
  const s = ship.s, flying = inFlight();
  if (!shipOwned) { for (const pd of padsHere()) pd.padLights.update(dt, 'idle', 1e9); return; }
  for (const pd of padsHere()) {
    const d = pd.padDist(s.wp), on = s.grounded && pd.onPad(s.wp);
    pd.padLights.update(dt, on ? 'occupied' : flying && !s.grounded && d < 4000 ? 'approach' : 'idle', d);
    // Wartung: auf dem Landefeld wird der Rumpf repariert
    if (on && s.hull < 1) {
      ship.repair(0.06 * dt);
      if (!repairMsg) { repairMsg = 1; hud.toast('Wartung am Landefeld · Rumpf wird repariert', 2.4); }
      if (s.hull >= 1) { repairMsg = 0; hud.toast('Rumpf repariert', 1.8); }
    }
  }
}
/* Effekte am Schiff: Staub unter den Düsen im Tiefflug, Rauch bei schwerem Schaden */
function shipEffects(dt, piloted) {
  const s = ship.s;
  if (dt <= 0) return;
  const up = ship.up();
  const alt = ship.altitude();
  if (piloted && alt < 16 && !s.grounded) {
    const k = (1 - alt / 16) * (0.55 + 0.45 * Math.min(1, s.thrust + 0.3));
    downV.copy(up).multiplyScalar(-(alt + 1.25));
    dustAt.x = s.wp.x + downV.x; dustAt.y = s.wp.y + downV.y; dustAt.z = s.wp.z + downV.z;
    const g = s.ground;
    if (g !== 'deck' && g !== 'lava') particles.dust(dt, dustAt, up, k, g === 'wasser', DUST);
  }
  if (s.hull < 0.35) {
    // Heck des Schiffs (Triebwerke)
    downV.set(0, 0.35, 2.4).applyQuaternion(s.q);
    dustAt.x = s.wp.x + downV.x; dustAt.y = s.wp.y + downV.y; dustAt.z = s.wp.z + downV.z;
    particles.smoke(dt, dustAt, s.vel, up, Math.min(1, (0.35 - s.hull) / 0.25 + 0.25));
  }
}

/* Jetpack (Prompt 11): Funken, Dunst und Staub aus den Düsen, Klang */
const jetExits = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }], jetDir = new THREE.Vector3(), jetVel = new THREE.Vector3();
const jetUp = new THREE.Vector3(), jetGround = { x: 0, y: 0, z: 0 };
function footEffects(dt) {
  const p = foot.p;
  setJetpack(dt > 0 ? p.jetK : 0, dt);
  if (dt <= 0 || p.jetK < 0.05) return;
  foot.nozzles(jetExits, jetDir);
  jetVel.set(p.vx, p.vy, p.vz).applyQuaternion(p.frame);
  const t = terrainRef.current, alt = t.altitude(p.wp);
  t.upAt(p.wp, jetUp);
  let ground = null;
  if (p.jetOn && alt < 3.5 && !p.swim && t.waterDepth(p.wp) <= 0) {
    jetGround.x = p.wp.x - jetUp.x * alt; jetGround.y = p.wp.y - jetUp.y * alt; jetGround.z = p.wp.z - jetUp.z * alt;
    ground = jetGround;
  }
  particles.jet(dt, jetExits, jetDir, jetVel, p.jetK, ground, jetUp, DUST);
}

/* Bewusstlos (Prompt 11): Bild wird dunkel, nach kurzer Zeit wacht die Figur neben dem Schiff mit vollem
   Leben wieder auf. Nichts geht verloren. */
let downT = 0;
bus.on('player:down', () => { downT = 3.2; setJetpack(0); });
function downTick(dt) {
  if (!foot.vitals.v.down || (downT -= dt) > 0) return;
  if (shipOwned) placeBesideShip(); else placeAtCamp();
  foot.vitals.revive();
  showVeil(true);
  hud.toast(shipOwned ? 'Du bist beim Schiff wieder aufgewacht' : hut ? 'Du bist bei der Hütte wieder aufgewacht' : 'Du bist wieder aufgewacht', 2.6);
}
/* Figur neben das Schiff stellen (auf ein Landefeld oder Deck, wenn dort eins ist) */
function placeBesideShip() {
  const e = ship.exitPoint();
  const f = floorAt({ x: e.p.x, y: e.p.y + 1.5, z: e.p.z });
  if (f > -Infinity && f > e.p.y - 3) foot.placeOn({ x: e.p.x, y: f + 0.02, z: e.p.z }, e.yaw);
  else foot.placeAt(e.p, e.yaw);
  foot.p.camPitch = 0.3;          // Blick leicht von oben, wie beim Ankommen
}

/* Figur an den Startpunkt des Platzes stellen (vor der Hütte), Blick zur Hütte */
function placeAtCamp() {
  const sp = findSpawn();
  foot.placeAt({ x: sp.x, y: 0, z: sp.z }, sp.yaw ?? 0);
  foot.p.camPitch = 0.3;
}

/* Weicher Kamera-Übergang beim Ein- und Aussteigen (kein Schnitt, kein Blitz): die Kamera gleitet in ~0,6 s
   vom alten Blickpunkt zum neuen. Gemerkt wird die Welt-Position (der Ursprung kann sich dazwischen verschieben). */
const CAM_BLEND = 0.6;
const camBlend = { t: 0, w: { x: 0, y: 0, z: 0 }, q: new THREE.Quaternion() }, blendLocal = new THREE.Vector3();
function startCamBlend() {
  camBlend.t = CAM_BLEND;
  camBlend.w.x = camera.position.x + origin.x; camBlend.w.y = camera.position.y + origin.y; camBlend.w.z = camera.position.z + origin.z;
  camBlend.q.copy(camera.quaternion);
}
function applyCamBlend(dt) {
  if (camBlend.t <= 0) return;
  camBlend.t = Math.max(0, camBlend.t - dt);
  const x = 1 - camBlend.t / CAM_BLEND, k = x * x * (3 - 2 * x);
  toLocal(camBlend.w, blendLocal);
  camera.position.lerpVectors(blendLocal, camera.position, k);
  camera.quaternion.slerpQuaternions(camBlend.q, camera.quaternion, k);
}
/* Abbauen (Prompt 07c): Gestein und Pflanzen mit dem Abbau-Laser */
const mining = createMining(scene, { terrainRef, rocks: () => rocks, veg: () => veg, crash: () => crash, foot, now: () => save.currentWorld()?.playTime ?? 0 });
foot.show(false); ship.model.visible = false;

/* Startpunkt einer neuen Welt: vor der Hütte (Startplanet), sonst flache Stelle neben dem Aussenposten.
   { x, z, yaw? } */
const findSpawn = () => (hut ? hutSpawn(terrainRef.current) : outpostSite(terrainRef.current).spawn);

/* ---------- Zustände ---------- */
/* Hauptmenü-Szene: Kamera schwebt langsam vor einem Blickpunkt hin und her (kein voller Kreis, damit
   der Bildaufbau stimmt). Ohne gespielte Welt zeigt sie den Aussenposten mit geparktem Schiff. */
const menuCam = { focus: { x: 0, y: 0, z: 0 }, base: 0, r: 26, h: 7, t: 0, ship: true };
const focusLocal = new THREE.Vector3(), camW = { x: 0, y: 0, z: 0 }, grassAt = { x: 0, y: 0, z: 0 }, upV = new THREE.Vector3();

function menuSceneAtOutpost(showShip = true) {
  const o = outpostSite(terrainRef.current), sp = o.spawn, pd = o.pad;
  ship.placeAt({ x: pd.x, y: 0, z: pd.z }, Math.PI);
  menuCam.ship = showShip;
  // Blickpunkt zwischen Posten und Schiff, Kamera von der Seite des Startpunkts
  menuCam.focus = { x: (o.x + pd.x) / 2 + 1, y: 0, z: (o.z + pd.z) / 2 };
  menuCam.base = Math.atan2(sp.z - 10 - menuCam.focus.z, sp.x - 8 - menuCam.focus.x);
  menuCam.r = 21; menuCam.h = 4.5;
}

/* Charakter-Editor (Prompt 13): Die Figur steht neben dem Aussenposten, die Kamera rückt nah heran
   (Figur rechts neben dem Fenster, langsam um sie herum schwenkend). */
const editor = { on: false, t: 0, spot: null, yaw: 0 };
const edLocal = new THREE.Vector3();
function editorFrame(dt) {
  editor.t += dt;
  const t = terrainRef.current, o = outpostSite(t);
  if (!editor.spot) {
    // Platz zwischen Startpunkt und Landefeld, Blick vom Schiff weg (Schiff und Posten im Hintergrund)
    const sp = o.spawn, pd = o.pad;
    editor.spot = { x: sp.x + (pd.x - sp.x) * 0.35, y: 0, z: sp.z + (pd.z - sp.z) * 0.35 };
    editor.yaw = Math.atan2(sp.x - pd.x, sp.z - pd.z);
  }
  const f = editor.spot;
  f.y = t.heightAt(f.x, f.z);
  updateOrigin(f);
  const side = document.querySelector('.menu-side').getBoundingClientRect().right;
  setViewShift(innerWidth > 700 ? Math.min(0.3, side / innerWidth * 0.5) : 0);
  // Figur dreht sich sacht hin und her, Kamera vor ihr auf Brusthöhe
  const fy = editor.yaw + Math.sin(editor.t * 0.35) * 0.45;
  foot.preview(dt, f, fy);
  const a = editor.yaw + 0.25, dist = 2.9;
  camW.x = f.x + Math.sin(a) * dist; camW.z = f.z + Math.cos(a) * dist;
  camW.y = Math.max(t.heightAt(camW.x, camW.z) + 0.6, f.y + 1.35);
  camera.position.set(camW.x - origin.x, camW.y - origin.y, camW.z - origin.z);
  toLocal({ x: f.x, y: f.y + 1.08, z: f.z }, edLocal);
  camera.up.set(0, 1, 0);
  camera.lookAt(edLocal);
  setLocalUp(upV.set(0, 1, 0));
  weather.update(dt, f, day.day, 16.3, performance.now() / 1000);
  t.update(f); veg.update(f); rocks.update(f); ruins.update(f); grass.update(f);
  ship.frame(dt, false);
  followCamera(edLocal);
}

defineState('menu', {
  enter() {
    foot.show(false); ship.model.visible = menuCam.ship;
    hud.showHud(false); showPause(false); showMenu(true); unlockPointer(); hideStory(); radioClear();
    day.setHourAt(UP_START, 16.3);        // Hauptmenü: immer später Nachmittag mit warmem Licht
    weather.force('klar');                // … und schönes Wetter mit ein paar Wolken
    setIndoor(0);
  },
  exit() { showMenu(false); setViewShift(0); editor.on = false; },
  frame(dt) {
    menuCam.t += dt;
    if (editor.on) { editorFrame(dt); return; }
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
    rocks.update(f);
    ruins.update(f);
    // Gras zwischen Kamera und Blickpunkt: deckt den Vordergrund und die Szene ab
    grassAt.x = camW.x + (f.x - camW.x) * 0.55; grassAt.z = camW.z + (f.z - camW.z) * 0.55; grassAt.y = gy;
    grass.update(grassAt);
    ship.frame(dt, false);
    followCamera(focusLocal);
  },
});

defineState('foot', {
  enter() { foot.show(true); ship.model.visible = shipOwned; hud.showShip(false); },
  exit() { mining.stop(); hud.setMining(null); hud.setVitals(null); setJetpack(0); },
  fixed(dt) { foot.fixed(dt); crowd.push(foot.p.wp); if (shipOwned) ship.fixed(dt, false); },
  frame(dt) {
    beginFrame(foot.focus(), dt);
    foot.frame(dt);
    if (shipOwned) { ship.frame(dt, false); shipEffects(dt, false); }
    footEffects(dt);
    downTick(dt);
    hud.setVitals(foot.vitals.v, dt);
    if (dt > 0) camp.animate(dt);
    tutorial.tick(dt, dt > 0 && !foot.vitals.v.down);
    storyTick(dt);
    if (foot.vitals.v.down || foot.boarding()) { hud.setHint(''); return; }
    social.tick(dt, mining.aiming());
    // Leute vor einem gehen vor: Wer dicht vor jemandem steht, will reden und nicht einsteigen
    const folkHint = dt > 0 ? social.interact(hit('interact')) : '';
    if (game.state !== 'foot') return;
    const near = !folkHint && shipOwned && ship.distTo(foot.p.wp) < 7;
    // Abbauen läuft nur, wenn das Spiel nicht pausiert ist (in der Pause ist dt = 0)
    const mineHint = dt > 0 ? mining.frame(dt, label('mine')) : '';
    hud.setMining(mining.status());
    const hullTxt = ship.s.hull < 1 ? ` · Rumpf ${Math.round(ship.s.hull * 100)} %` : '';
    const campHint = folkHint ? folkHint : !near && dt > 0 ? missions.interact(foot.p.wp, hit('interact')) || camp.interact(foot.p.wp, hit('interact')) || baseCtl.interact(foot.p.wp, hit('interact')) : '';
    hud.setHint(near ? K('interact') + ' Einsteigen' + hullTxt : campHint || mineHint);
    // Einsteigen (Prompt 13): kurzer Sprung auf den Sitz, dann übernimmt das Schiff
    if (near && hit('interact')) { mining.stop(); hud.setMining(null); foot.board(ship.s, () => { startCamBlend(); setState('ship'); }); return; }
    if (hit('inventory')) { openInv(); return; }
    if (hit('log')) { openLog(); return; }
    if (hit('build')) { openBuild(); return; }
    if (hit('map')) setState('map');
  },
});

/* ---------- Gespräch mit einer Person (Prompt 20b) ----------
   Das Spiel läuft weiter, die Figur steht still; Rad und Folgen in js/player/social.js. */
defineState('dialog', {
  enter() { foot.show(true); ship.model.visible = shipOwned; hud.setHint(''); mining.stop(); hud.setMining(null); document.body.classList.add('talking'); },
  exit() { social.end(false); document.body.classList.remove('talking'); hud.setVitals(null); },
  fixed(dt) { foot.fixed(dt); crowd.push(foot.p.wp); if (shipOwned) ship.fixed(dt, false); },
  frame(dt) {
    beginFrame(foot.focus(), dt);
    foot.frame(dt);
    if (shipOwned) { ship.frame(dt, false); shipEffects(dt, false); }
    footEffects(dt);
    downTick(dt);
    hud.setVitals(foot.vitals.v, dt);
    if (dt > 0) camp.animate(dt);
    storyTick(dt);
    if (game.state === 'dialog') social.frame(dt);
  },
});

/* ---------- Bauen (Prompt 16) ----------
   Eigener Zustand: man läuft und schaut wie zu Fuss, die übrigen Tasten bauen (js/player/base.js). */
defineState('build', {
  enter() { foot.show(true); ship.model.visible = shipOwned; hud.setHint(''); mining.stop(); hud.setMining(null); },
  exit() { setBuildBar(null); baseCtl.clear(); hud.setVitals(null); setJetpack(0); },
  fixed(dt) { foot.fixed(dt); crowd.push(foot.p.wp); if (shipOwned) ship.fixed(dt, false); },
  frame(dt) {
    beginFrame(foot.focus(), dt);
    foot.frame(dt);
    if (shipOwned) { ship.frame(dt, false); shipEffects(dt, false); }
    footEffects(dt);
    downTick(dt);
    hud.setVitals(foot.vitals.v, dt);
    if (dt > 0) camp.animate(dt);
    storyTick(dt);
    if (foot.vitals.v.down) { setState('foot'); return; }
    if (dt <= 0) return;
    const info = baseCtl.buildFrame(dt, { hit, held: input.held });
    if (info.exit) { setState('foot'); return; }
    setBuildBar(info);
    if (hit('log')) { openLog(); return; }
    if (hit('build')) openBuild();
  },
});
/* Bau-Menü öffnen (das Spiel steht still). Wahl → Bau-Modus mit Vorschau; Hauptgebäude wird direkt ausgebaut. */
function openBuild() {
  if (!save.currentWorld()) return;
  if (stationAt(foot.p.wp)) { hud.toast('Auf Stationen kann man nicht bauen', 2.2); return; }
  mining.stop(); hud.setMining(null); hud.setHint(''); setBuildBar(null);
  const from = game.state;
  setPaused(true);
  unlockPointer();
  const resume = () => { pauseT = performance.now(); setPaused(false); lockPointer(); };
  openBuildMenu(baseCtl.catalog(), (t, mainDone) => {
    resume();
    if (mainDone) { if (from === 'build') setState('foot'); return; }
    if (from !== 'build') setState('build');
    baseCtl.select(t);
  }, () => baseCtl.upgradeMain(), () => { resume(); });
}
/* Basis-Übersicht aus dem Pausenmenü */
function openBaseOverview() {
  const lv = playerLevel();
  let next = '';
  for (let l = lv + 1; l <= lv + 8 && !next; l++) { const u = unlocksAt(l); if (u.length) next = `Nächste Freischaltung mit Level ${l}: ${u.join(', ')}`; }
  openBases(baseCtl.overview((k) => k.split(':').slice(1).join(':')), next, () => {});
}
bus.on('base', (e) => {
  if (e.kind === 'main') {
    const names = ['Hütte', 'Haus', 'Basis-Zentrale'];
    tutView.banner('Hauptgebäude ausgebaut', names[e.tier], e.tier === 1 ? 'Mehr Platz zum Bauen · das Baugebiet ist gewachsen' : 'Kommandomodul, Funkmast und Solarstrom', 'mission');
    missionSound();
  }
  // Fracht-Drohne hat verkauft: Münzen klingeln, wenn man in der Nähe ist
  if (e.kind === 'sale' && e.here && baseCtl.near(foot.p.wp)) { coinSound(e.coins); hud.toast(`Handelsterminal · +${e.coins} Münzen`, 2); }
});

/* ---------- Hof an der Hütte (Prompt 14/15) ----------
   Werkbank, Reparieren, Beet, Sammelmaschine, Handelskiste: js/player/camp.js. Hier nur die Verbindungen. */
const yardUp = new THREE.Vector3(), HUT_DUST = [0.72, 0.66, 0.58];
const camp = createCamp({
  hut: () => hut, hud, K,
  effects: {
    hammer: (n) => hammer(n),
    harvest: () => pickupSound(),
    puff(spots) { terrainRef.current.upAt(spots[0], yardUp); for (const p of spots) particles.puff(p, yardUp, 14, HUT_DUST); },
  },
  openTrade: () => openShop(),
  saved: () => { save.saveNow('hof'); thumbWanted = true; },
  gridOk: () => baseCtl.homePowerOk(),
});
/* Tutorial (Prompt 15) */
const tutorial = createTutorial({ foot, camp, K, padUsed: () => device.last === 'pad', view: tutView,
  sounds: { step: stepDone, mission: missionSound } });
/* ---------- Missionen, Entdeckungen, Logbuch (Prompt 18) ----------
   Logik in js/player/missions.js und js/player/discoveries.js. Hier nur die Verbindungen. */
const inShip = () => game.state === 'ship';
const depositList = () => baseCtl.deposits().map((d) => ({ type: d.type, x: d.x, z: d.z, name: DEPOSIT_TYPES[d.type].name }));
const whereAmI = () => (inShip() ? ship.s.wp : foot.p.wp);
/* Neuigkeiten aus der Umgebung, die sich Leute erzählen: Stationen und Welten in diesem System, die man noch nicht kennt */
function rumours() {
  const known = new Set(finds.list().flatMap((g) => g.items.map((i) => i.name))), out = [];
  for (const b of systemBodies(worldGalaxy().getSystem(here.system))) {
    for (const s of b.stations || []) if (!known.has(s.name)) out.push(`Warst du schon auf ${s.name}? Schwebt über ${b.name}. Soll einen Besuch wert sein.`);
    if (b.landable && !known.has(b.name)) out.push([
      `${b.name} steht auf meiner Liste. Da soll es Dinge geben, die findet man sonst nirgends.`,
      `Ein Pilot hat mir von ${b.name} erzählt. Er wollte gar nicht mehr weg.`,
      `Kennst du ${b.name}? Von oben sieht es aus wie gemalt, sagen alle.`][out.length % 3]);
  }
  if (crash && !shipOwned) out.push('Bei den Hütten unten soll etwas vom Himmel gefallen sein. Mit Flügeln!');
  return out;
}
/* Jemand spricht: Stimme in Fantasiesprache, leiser mit der Entfernung, links oder rechts im Bild */
const voiceAt = new THREE.Vector3();
bus.on('npc:say', (n) => {
  const d = Math.hypot(n.pos.x - crowdEye.x, n.pos.y - crowdEye.y, n.pos.z - crowdEye.z);
  if (d > 30 || !inGame()) return;
  toLocal(n.pos, voiceAt).applyMatrix4(camera.matrixWorldInverse);
  npcVoice(voiceOf(n.dna.species), { dur: n.words.talk, tone: n.words.tone, vol: Math.min(1, 3.2 / Math.max(2.2, d)), pan: Math.max(-0.8, Math.min(0.8, voiceAt.x / Math.max(3, d))), high: n.dna.fem, seed: n.h(98) });
});
/* Wo steht diese Person gerade? (Ziel für Bitten) Nicht hier: keine Markierung; nicht da: der Eingang zu ihrem Zuhause */
function personGoal(seed, name) {
  const n = crowd.find(seed);
  if (!n) return null;
  const home = n.G.home;
  return n.away && home ? { p: home.wait[0].pos, name: name + ' (kommt später)', up: 1.8 } : { p: n.pos, name, up: n.dna.size + 0.35 };
}
const missions = createMissions({
  K, padUsed: () => device.last === 'pad', crash: () => crash, home: () => !!hut, shipOwned: () => shipOwned, pos: whereAmI,
  ship: () => ({ p: ship.s.wp, alt: ship.altitude(), zone: ship.s.zone, grounded: ship.s.grounded, flying: inShip() }),
  atStation: () => !!stationAt(whereAmI()),
  hutPos: () => hut?.spot('door') || null, cratePos: () => hut?.spot('crate') || null,
  have: baseCtl.have, pay: baseCtl.pay, buildings: baseCtl.buildings, main: () => baseCtl.main, deposits: depositList,
  person: personGoal, found: (kind) => finds.count(kind), day: () => day.day, now: () => save.currentWorld()?.playTime ?? 0, seed: () => save.currentWorld()?.seed ?? 1,
  radio: radioSay, banner: tutView.banner, cardDone: tutView.cardDone, toast: (t, d) => hud.toast(t, d),
  sounds: { step: stepDone, mission: missionSound, coins: coinSound, find: findSound },
  // Reparatur Nummer n (0 … 3): Hammerschläge, Staub, und das Wrack bekommt sein nächstes Teil
  repairFx(n) {
    if (!crash) return;
    const spots = crash.workSpots(n);
    crash.setStage(Math.min(3, n + 1), n === 3);
    hammer(5);
    terrainRef.current.upAt(spots[0], yardUp);
    for (const p of spots) particles.puff(p, yardUp, 14, HUT_DUST);
  },
  // Die Libelle fliegt wieder: Ab jetzt steht das echte Schiff an ihrer Stelle
  giveShip() {
    shipOwned = true;
    ship.placeAt(crash.wreck, crash.wreck.heading);
    ship.repair(1);
    ship.model.visible = true;
    thumbWanted = true;
  },
  openTalk: (t) => openWindow((v, done) => openTalk(v, baseCtl.have, done), t),
  saved: () => save.saveNow('mission'),
});
/* Leute ansprechen, Gesprächsrad, Handel, Bitten (Prompt 20b) */
social = createSocial({
  crowd, foot, K, missions, have: (id) => baseCtl.have(id),
  toast: (t, s) => hud.toast(t, s), day: () => day.day, now: () => save.currentWorld()?.playTime ?? 0, rumours,
  enter: () => setState('dialog'), leave: () => { if (game.state === 'dialog') setState('foot'); },
  trade: (shop, back) => openWindow((v, closed) => openTrade(sell, () => { closed(); back(); }, v), shop),
  sounds: { hit(kind) { punchSound(); rumble(kind === 'schubs' ? 0.5 : 0.9, 0.6, 180); }, coins: coinSound, step: stepDone },
});
const RUIN_NAME = ['Alte Halle', 'Zerfallener Turm', 'Alte Mauer'];
const finds = createDiscoveries({
  world: () => (herePlanet ? { key: planetKey(here), name: herePlanet.name, type: BODY_TYPES[herePlanet.type]?.label || '' } : null),
  pos: whereAmI, altitude: (p) => terrainRef.current.altitude(p), station: (p) => stationAt(p)?.def.name || null,
  ruin(p) { const r = ruins?.nearest(p); return r ? { id: Math.round(r.x) + '_' + Math.round(r.z), d: r.d, name: RUIN_NAME[r.kind] } : null; },
  deposits: depositList, day: () => day.day,
  places: () => (crash ? [{ id: 'absturz', name: 'Absturzstelle', x: crash.wreck.x, z: crash.wreck.z, r: 14 },
    { id: 'kristallfeld', name: 'Kristallfeld', x: crash.field.x, z: crash.field.z, r: 9 }, { id: 'hoehle', name: 'Kristallhöhle', x: crash.cave.cx, z: crash.cave.cz, r: 5 }] : []),
});
bus.on('discovery', (e) => {
  if (e.kind === 'ader') { hud.toast(`${e.name} entdeckt · +${e.xp} EP`, 2.2); return; }
  tutView.banner(FINDS[e.kind].one + ' entdeckt', e.name, `+${e.xp} EP`, 'find');
  findSound();
});
/* Jedes Bild zu Fuss, beim Bauen und im Schiff: Missionen prüfen, Karte, Funk und Zielmarkierung. In der Pause ist dt = 0. */
function storyTick(dt) {
  const busy = tutorial.active();
  if (dt > 0) { missions.tick(dt, busy); if (!busy) finds.tick(dt); radioTick(dt); }
  if (!busy) tutView.setCard(missions.card());
  else if (game.state !== 'foot') tutView.setCard(null);
  updateGoal(busy);
}
function hideStory() { tutView.setCard(null); tutView.setGoal(null); }
/* Zielmarkierung: im Tutorial die Stelle am Hof, danach das Ziel der verfolgten Mission */
const goalLocal = new THREE.Vector3(), goalP = { x: 0, y: 0, z: 0 };
const YARD_NAME = { bench: 'Werkbank', roof: 'Dach', door: 'Fenster und Tür', generator: 'Generator', bed: 'Beet', collector: 'Sammelmaschine', crate: 'Handelskiste' };
function updateGoal(busy) {
  let g = null;
  if (busy) { const name = hut && game.state === 'foot' ? tutorial.target() : null; if (name) g = { p: hut.spot(name), name: YARD_NAME[name] }; }
  else g = social.mark() || missions.goal();
  if (!g || game.paused) { tutView.setGoal(null); return; }
  const f = whereAmI();
  goalP.x = g.p.x; goalP.z = g.p.z; goalP.y = (g.ground ? terrainRef.current.heightAt(g.p.x, g.p.z) : g.p.y) + (g.up || 0);
  const dist = Math.hypot(goalP.x - f.x, goalP.y - f.y, goalP.z - f.z);
  if (g.far && dist < g.far) { tutView.setGoal(null); return; }
  tutView.setGoal({ ...projectWaypoint(camera, { local: toLocal(goalP, goalLocal) }), name: g.name, dist });
}
/* Logbuch: mit [J] oder aus dem Pausenmenü (fromPause: die Pause bleibt dahinter offen) */
function openLog(fromPause = false) {
  const d = { view: () => missions.view(), finds: () => finds.list(), track: (k) => missions.track(k), trackJob: (i) => missions.trackJob(i),
    call: () => openTalk(missions.nara(), baseCtl.have, null) };
  if (fromPause) openLogbook(d, null); else openWindow(openLogbook, d);
}
/* Auftragsbrett (Handelskiste und Handelsterminal) */
const openJobBoard = () => openJobs({ jobs: missions.jobs, deliver: missions.deliver, swap: missions.swap }, null);
/* Level und Münzen: Anzeige, Feier beim Aufsteigen, EP fürs Abbauen */
bus.on('progress', (e) => {
  tutView.setProgress(xpInfo(), coinCount(), e.kind === 'coins' ? 'coins' : e.kind === 'xp' && e.n > 0 ? 'xp' : null);
  if (e.kind === 'level') {
    const u = unlocksAt(e.level);
    tutView.banner('Level aufgestiegen', 'Level ' + e.level, u.length ? 'Neu im Bau-Menü: ' + u.join(', ') : 'Weiter so – mehr Bauten kommen mit höheren Leveln');
    levelUp();
  }
});
/* Handelskiste: Fenster öffnen (Spiel steht still), verkaufen gibt Münzen und etwas EP */
function sell(id, n, coins = n * (PRICE[id] || 1)) {
  if (!takeItems({ [id]: n })) return 0;
  addCoins(coins);
  addXp(Math.max(1, Math.round(coins / 5)));
  coinSound(coins);
  bus.emit('camp', { kind: 'sell', coins });
  return coins;
}
function openShop() {
  mining.stop(); hud.setMining(null); hud.setHint('');
  setPaused(true);
  unlockPointer();
  openTrade(sell, () => { pauseT = performance.now(); setPaused(false); lockPointer(); save.saveNow('handel'); });
}

/* Fenster der Basis (Lager, Fabrik, Handelsterminal, Feld, Ausbau): das Spiel steht solange still. Öffnet ein Fenster
   ein zweites (Fabrik → Ausbau), führt das Schliessen zum ersten zurück. */
function openWindow(open, view) {
  if (subOpen()) { open(view, () => save.saveNow('basis')); return; }
  mining.stop(); hud.setMining(null); hud.setHint('');
  setPaused(true);
  unlockPointer();
  open(view, () => { pauseT = performance.now(); setPaused(false); lockPointer(); save.saveNow('basis'); });
}

/* Wie dunkel ist es? 0 = Tag, 1 = Nacht (Leuchtsaft und Kristalle auf den Feldern strahlen dann stärker) */
function nightK() { return Math.max(0, Math.min(1, (0.08 - day.sunDir.y) / 0.2)); }

/* Zurück nach einer Abwesenheit (Prompt 17c): ab fünf Minuten ein Fenster mit allem, was die Basen geschafft haben,
   nach kürzeren Pausen nur eine Zeile */
const AWAY_WINDOW = 300, AWAY_LINE = 60;
function showAway(rep) {
  if (!rep?.busy || rep.away < AWAY_LINE) return false;
  if (rep.away < AWAY_WINDOW) { if (rep.coins) { hud.toast(`${duration(rep.away)} weg · +${rep.coins.toLocaleString('de-CH')} Münzen`, 3); coinSound(rep.coins); } return !!rep.coins; }
  for (const b of rep.bases) b.name = b.key.split(':').slice(1).join(':');
  openWindow(openAway, rep);
  if (rep.coins) coinSound(rep.coins);
  return true;
}

/* Inventar (Prompt 07c): öffnet als Fenster, das Spiel steht solange still */
function openInv() {
  mining.stop(); hud.setMining(null); hud.setHint('');
  setPaused(true);
  unlockPointer();
  openInventory(label('mine'), () => {
    pauseT = performance.now();            // dieselbe Esc-Taste soll nicht gleich die Pause öffnen
    setPaused(false);
    lockPointer();
  });
}

defineState('ship', {
  enter(data) { ship.model.visible = true; if (!data?.keepCam) ship.resetCam(); gearWarnT = 0; deckOf = null; },
  exit(to) { if (to !== 'hail') hideShipMark(); hud.showShip(false); hud.showLanding(null); reentry.hide(); setFlight({ on: false }); ship.frame(0, false); },
  fixed(dt) { ship.fixed(dt, true); },
  frame(dt) {
    beginFrame(ship.focus(), dt);
    ship.frame(dt, true);
    const s = ship.s;
    foot.seated(dt, s, s.camMode !== 'cockpit');      // Figur sitzt im Cockpit (sichtbar mit Verfolgerkamera)
    reentry.update(dt, ship.model.position, s.vel, s.heat);
    setFlight({ on: dt > 0, thrust: s.thrust, speed: ship.speed(), air: s.air, heat: s.heat }, dt);
    hud.showShip(true, { kmh: ship.speed() * 3.6, alt: ship.altitude(), zone: s.zone, heat: s.heat });
    hud.setHull(s.hull);
    // Landeanzeige: tief und langsam genug zum Landen, nach dem Aufsetzen noch kurz sichtbar
    const li = ship.landInfo();
    landShowT = s.grounded && li.speed < 1 ? landShowT - dt : 1.5;
    hud.showLanding(li.alt < 350 && li.speed < 170 && landShowT > 0 ? li : null);
    shipEffects(dt, true);
    storyTick(dt);
    // Warnung: Fahrwerk drinnen kurz vor dem Boden
    const gearWarn = !s.gearDown && !s.grounded && li.alt < 60 && li.sink > 1 && s.ground !== 'wasser';
    if (gearWarn && dt > 0 && (gearWarnT -= dt) <= 0) { gearWarnT = 1.3; warnBeep(); }
    const ex = ship.canExit(), gearUp = !s.gearDown;
    const steer = device.last === 'pad' ? 'Rechter Stick lenken' : 'Maus lenken';
    hud.setHint(gearWarn ? `Fahrwerk ist eingefahren! ${K('gear')} ausfahren`
      : s.lava ? `Lava! Der Rumpf schmilzt · ${K('rise')} abheben`
      : ex ? `${K('interact')} Aussteigen · ${K('rise')} abheben · ${K('camera')} Kamera`
      : s.grounded && s.ground === 'wasser' ? `Auf dem Wasser kann man nicht aussteigen · ${K('rise')} abheben`
      : gearUp && s.grounded ? `${K('gear')} Fahrwerk ausfahren`
      : s.grounded && s.slideV > 0.5 ? `Zu steil – das Schiff rutscht · ${K('rise')} abheben`
      : jumpTarget && !s.grounded && s.zone !== 'boden' ? `${K('hyper')} Hyperraum-Sprung nach ${jumpLabel(jumpTarget)} · ${K('thrust')}/${K('brake')} Schub · ${steer} · ${K('boost')} Boost · ${K('camera')} Kamera`
      : s.zone === 'boden' ? `Schweben · ${K('thrust')}/${K('brake')} vor/zurück · ${K('rollL')}/${K('rollR')} seitlich · ${K('rise')}/${K('sink')} steigen/sinken · ${steer} · ${K('gear')} Fahrwerk`
      : `${K('thrust')}/${K('brake')} Schub · ${steer} · ${K('rollL')}/${K('rollR')} rollen · ${K('boost')} Boost · ${K('rise')}/${K('sink')} steigen/sinken · ${K('camera')} Kamera`);
    if (hit('gear')) {
      const g = ship.toggleGear();
      if (g !== null) gearSound(g);
      hud.toast(g === null ? 'Am Boden bleibt das Fahrwerk draussen' : g ? 'Fahrwerk ausgefahren' : 'Fahrwerk eingefahren', 1.4);
    }
    if (hit('hyper')) { startJump(); return; }
    if (hit('log')) { openLog(); return; }
    if (hit('map')) { setState('map'); return; }
    // Schiffe anfunken (Prompt 21)
    const talkTo = hail.look(dt, !ex && !tutorial.active() && s.heat < 0.3 && ship.altitude() > 45);     // beim Landen nicht
    hail.chatter(dt, !tutorial.active() && !radioBusy());
    if (talkTo && hit('interact')) { hail.begin(talkTo); return; }
    if (ex && hit('interact')) {
      startCamBlend();
      placeBesideShip();
      foot.hopOut();
      setState('foot');
    }
  },
});
let gearWarnT = 0, landShowT = 0;

/* ---------- Funkgespräch mit einem Schiff (Prompt 21) ----------
   Die Libelle fliegt von selbst neben dem anderen Schiff her; Rad und Folgen in js/player/hail.js. */
defineState('hail', {
  enter() { ship.model.visible = true; hud.setHint(''); document.body.classList.add('hailing'); },
  exit() { hail.end(false); document.body.classList.remove('hailing'); hud.showShip(false); setFlight({ on: false }); ship.frame(0, false); },
  fixed(dt) { hail.fly(dt); },
  frame(dt) {
    beginFrame(ship.focus(), dt);
    ship.frame(dt, true, true);
    const s = ship.s;
    foot.seated(dt, s, s.camMode !== 'cockpit');
    setFlight({ on: dt > 0, thrust: s.thrust, speed: ship.speed(), air: s.air, heat: 0 }, dt);
    hud.showShip(true, { kmh: ship.speed() * 3.6, alt: ship.altitude(), zone: s.zone, heat: 0 });
    hud.setHull(s.hull);
    shipEffects(dt, true);
    storyTick(dt);
    if (game.state === 'hail') hail.frame(dt);
  },
});
hail = createHail({
  traffic, ship, camera, K, view: pilotView, terrain: () => terrainRef.current, day: () => day.day, now: () => save.currentWorld()?.playTime ?? 0,
  radio: { say: radioSay, now: radioNow, face: radioFace, busy: radioBusy, resume: radioResume }, voice: npcVoice, toast: (t, s) => hud.toast(t, s),
  enter: () => setState('hail'), leave: () => { if (game.state === 'hail') setState('ship', { keepCam: true }); },
  trade: (shop, back) => openWindow((v, closed) => openTrade(sell, () => { closed(); back(); }, v), shop),
  sounds: { coins: coinSound, step: stepDone },
});

/* Sternenkarte: Galaxie der aktuellen Welt (aus ihrem Seed, erst beim ersten Öffnen erzeugt).
   Solange sie offen ist, steht die Welt still und das 3D-Bild wird nicht gezeichnet. */
let mapReturn = 'foot', jumpNow = false;
defineState('map', {
  enter(data, from) {
    mapReturn = from === 'ship' ? 'ship' : 'foot';
    hud.showHud(false); unlockPointer(); hideStory();
    // Hyperraum (Prompt 10): Sprungziel wählen; im Schiff springt der Knopf sofort (Karte zu, Ausrichten, Aufladen …)
    jumpNow = false;
    openStarmap(worldGalaxy(), { system: here.system, planet: here.name, station: here.station || null }, () => {
      setState(mapReturn, { keepCam: true });
      if (jumpNow) startJump();
    }, {
      jump: { get: () => jumpTarget, set: (t) => setJumpTarget(t), inShip: mapReturn === 'ship',
        now: (t) => { setJumpTarget(t, true); jumpNow = true; closeStarmap(); } },
      // Wegpunkt (09a): Körper im selben System, Station oder Ankunftsort auf diesem Körper
      waypoint: { get: () => waypoint, set: (w) => { setWaypoint(w); } },
    });
  },
  exit() { closeStarmap(); hud.showHud(true); lockPointer(); },
  frame(dt) {
    starmapTick(dt);
    if (hit('map') && starmapOpen()) closeStarmap();
  },
});

/* ---------- Hyperraum (Prompt 10) ----------
   Sprungziel = { system, name, station? }, gewählt auf der Sternenkarte; gesprungen wird im Schiff mit [H].
   Ablauf und Effekte: js/player/hyper.js, js/render/hyperfx.js. */
let jumpTarget = null;
const hyperFx = createHyperFx(scene);
const jumpLabel = (t) => t.station || t.name;
function setJumpTarget(t, quiet = false) {
  jumpTarget = t ? { system: t.system, name: t.name, ...(t.station ? { station: t.station } : {}) } : null;
  if (!quiet) hud.toast(t ? 'Sprungziel: ' + jumpLabel(t) + ' · im Schiff mit ' + K('hyper') + ' springen' : 'Sprungziel entfernt', 2.2);
}
function startJump() {
  if (game.state !== 'ship') return;
  if (!jumpTarget) { hud.toast('Kein Sprungziel · wähle eins auf der Sternenkarte', 2.4); setState('map'); return; }
  const s = ship.s;
  if (jumpTarget.system === here.system && jumpTarget.name === here.name && (jumpTarget.station || null) === (here.station || null)) {
    hud.toast('Du bist schon hier', 1.8); return;
  }
  if (s.grounded) { hud.toast('Für den Sprung erst abheben', 2); return; }
  if (ship.altitude() < 400) { hud.toast('Zu nah am Boden · für den Sprung mindestens 400 m hoch', 2.4); return; }
  setState('hyper');
}
/* Richtung zum Ziel (Welt): anderer Körper im System aus den Bahnen, anderes System aus der Galaxie.
   Zeigt sie in den Boden, wird sie über den Horizont gehoben. */
const jdV = new THREE.Vector3();
function jumpDir() {
  const t = jumpTarget, up = ship.up(), out = jdV;
  let ok = false;
  if (t.system === here.system) ok = t.name !== here.name && skyBodies.dirTo(t.name, out) >= 0;
  else { const g = worldGalaxy(), a = g.systems[here.system], b = g.systems[t.system]; ok = skyBodies.dirToGalaxy(b.x - a.x, b.y - a.y, out); }
  if (!ok) out.set(0, 0, -1).applyQuaternion(ship.s.q).addScaledVector(up, 0.6).normalize();
  const e = out.dot(up);
  if (e < 0.25) out.addScaledVector(up, 0.25 - e).normalize();
  return out;
}
/* Ankunft (unter dem Blitz beim Eintritt in den Tunnel): Zielsystem erzeugen, Schiff in den Himmel des Ziels setzen.
   Planet/Mond: über dem Ankunftsort (Aussenposten bzw. Startpunkt), mit Luft 30 km hoch, ohne Luft tiefer, gut 2 Höhen
   davor, Nase leicht nach unten auf den Ort. Station: 3 km vor dem Deck. Rückgabe: Reisetempo nach dem Austritt. */
const hqA = new THREE.Quaternion(), hm4 = new THREE.Matrix4(), hZero = new THREE.Vector3();
function jumpArrive(ref) {
  const w = save.currentWorld();
  stashRemoved();
  arrive(w, ref, null, false);
  const t = terrainRef.current, s = ship.s, R = t.radius;
  const P = { x: 0, y: 0, z: 0 }, T = { x: 0, y: 0, z: 0 };
  let speed;
  const stn = here.station && stations.find((x) => x.def.name === here.station);
  if (stn) {
    const d = stn.deck, u = t.upAt(d, new THREE.Vector3()), side = new THREE.Vector3(1, 0, 0.3).addScaledVector(u, -u.x - u.z * 0.3).normalize();
    P.x = d.x + side.x * 3000 + u.x * 80; P.y = d.y + side.y * 3000 + u.y * 80; P.z = d.z + side.z * 3000 + u.z * 80;
    T.x = d.x; T.y = d.y + 10; T.z = d.z;
    speed = 140;
  } else {
    const air = (t.profile?.air?.density ?? 0) > 0;
    const alt = air ? 30000 : Math.min(15000, Math.max(2500, R * 0.6));
    const sp = outpostSite(t).pad, d = [0, 0, 0];
    t.dirOf({ x: sp.x, y: 0, z: sp.z }, d);
    const dv = new THREE.Vector3(d[0], d[1], d[2]);
    const axis = new THREE.Vector3().crossVectors(dv, new THREE.Vector3(0.3, 0, 1)).normalize();
    const back = dv.clone().applyAxisAngle(axis, -Math.min(0.8, 2.2 * alt / R));
    t.surfacePoint(back.x, back.y, back.z, P, alt);
    t.surfacePoint(d[0], d[1], d[2], T, alt * 0.35);
    speed = air ? 480 : 320;
  }
  s.wp.x = P.x; s.wp.y = P.y; s.wp.z = P.z;
  const f = new THREE.Vector3(T.x - P.x, T.y - P.y, T.z - P.z).normalize();
  hm4.lookAt(hZero, f, t.upAt(s.wp, new THREE.Vector3()));
  s.q.setFromRotationMatrix(hm4);
  s.vel.set(0, 0, 0); s.grounded = false; s.gearDown = false; s.gearT = 0; s.heat = 0; s.camInit = false;
  setOrigin(s.wp);
  t.prime(s.wp);
  // Der Ankunftsort (bzw. die Station) wird zum Wegpunkt
  waypoint = { system: here.system, name: here.name, ...(here.station ? { station: here.station } : {}) }; wpCache = null;
  if (jumpTarget && jumpTarget.system === ref.system && jumpTarget.name === ref.name) jumpTarget = null;
  return { speed };
}
const hyper = createHyper({
  ship, fx: hyperFx, hud,
  arrive: jumpArrive,
  settled: () => veilUntil === 0,
  seen: () => !!save.settings().hyperSeen,
  done() {
    save.settings().hyperSeen = true; save.saveSettings();
    setState('ship', { keepCam: true });
    hud.toast(here.station ? 'Willkommen auf ' + here.station + ' · ' + herePlanet.name : 'Willkommen auf ' + herePlanet.name + ' · ' + herePlanet.typeLabel, 3);
    save.saveNow('sprung');
  },
  cancelled() { setState('ship', { keepCam: true }); hud.toast('Sprung abgebrochen', 1.6); },
});
defineState('hyper', {
  enter() {
    hud.showShip(false); hud.showLanding(null); hud.setHint(''); reentry.hide(); hideStory();
    const t = jumpTarget, g = worldGalaxy();
    const sysName = t.system !== here.system ? ' · ' + g.systems[t.system].name : '';
    hyper.start({ ...t }, jumpDir(), jumpLabel(t) + sysName);
  },
  exit() { hyper.stop(); setFlight({ on: false }); },
  fixed(dt) { hyper.fixed(dt); },
  frame(dt) {
    beginFrame(ship.focus(), dt);
    hyper.frame(dt);
    foot.seated(dt, ship.s, ship.s.camMode !== 'cockpit');
  },
});

/* Vorbereitet für spätere Prompts – noch ohne Inhalt */
for (const s of ['vehicle', 'station']) defineState(s, {});

/* Gemeinsam für alle Spielzustände: Ursprung mitziehen, Gelände nachladen, Licht folgen lassen */
let highUp = false, grassHidden = false;
/* Ankunft auf einem Planeten: Das Bild bleibt kurz abgedeckt, bis die nahen Gelände-Kacheln aus den Workern da sind
   (höchstens 4 s), dann blendet es weich auf – sonst sieht man kurz grobe Kacheln und schwebende Bäume. */
const veil = document.createElement('div');
veil.className = 'veil';
document.body.appendChild(veil);
let veilUntil = 0, veilLevel = 0, veilSteady = 0;
/* veilOn = false: nur abwarten, bis das Gelände steht, ohne abzudecken (der Hyperraum-Tunnel deckt selbst ab) */
function showVeil(veilOn = true) { if (veilOn) veil.classList.add('on'); veilUntil = performance.now() + (veilOn ? 4000 : 6000); veilLevel = 0; veilSteady = 0; }
function updateVeil() {
  if (!veilUntil) return;
  // Fertig, wenn die feinste gezeigte Stufe 30 Bilder lang nicht mehr wächst und nichts mehr in Arbeit ist
  // (gezählt in Bildern, nicht in Sekunden: das Gelände verfeinert sich pro Bild)
  const w = terrainRef.current.workerInfo();
  if (w.maxL > veilLevel || w.pend > 0) { veilLevel = Math.max(veilLevel, w.maxL); veilSteady = 0; } else veilSteady++;
  if (performance.now() > veilUntil || veilSteady > 30) { veilUntil = 0; veil.classList.remove('on'); }
}

function beginFrame(focusW, dt) {
  updateOrigin(focusW);
  const t = terrainRef.current;
  t.update(focusW);
  updateVeil();
  // Füllicht folgt dem Ort auf der Kugel, die Uhr läuft (in der Pause ist dt = 0)
  setLocalUp(t.upAt(focusW, upV));
  lastUp.copy(upV);
  if (dt > 0) day.advance(dt, upV);
  weather.update(dt, focusW, day.day, day.hourAt(upV), performance.now() / 1000);
  // Höhe über Grund: Sichtweite anpassen; weit oben keine Pflanzen (zu klein, kosten nur Zeit)
  const R = t.radius, alt = t.altitude(focusW), ra = R + Math.max(0, alt);
  // Auf einer Station zählt für die Nahebene der Abstand zum Deck (sonst wäre sie in 420 km Höhe fast 1 m weit weg)
  const stn = stationAt(focusW);
  let nearAlt = stn ? Math.min(alt, Math.abs(focusW.y - stn.deck.y)) : alt;
  // Cockpit (09a): Armaturenbrett und Kanzelbogen sind keinen Meter weit weg → Nahebene höchstens 0,5 m
  if (inFlight() && ship.s.camMode === 'cockpit') nearAlt = Math.min(nearAlt, 250);
  setAltitude(alt, Math.sqrt(Math.max(0, ra * ra - R * R)), nearAlt);
  const high = alt > 2500, grassOff = alt > 50;      // Gras reicht nur ~40 m weit: von weiter oben nicht sichtbar
  let force = false;
  if (high !== highUp) { highUp = high; veg.setVisible(!high); rocks.setVisible(!high); force = !high; }
  if (grassOff !== grassHidden) { grassHidden = grassOff; grass.setVisible(!grassOff); }
  if (!high) {
    veg.update(focusW, force);
    rocks.update(focusW, force);
    ruins.update(focusW);
  }
  if (!grassOff) grass.update(focusW);
  crash?.update(dt, focusW, particles, nightK());
  setIndoor(Math.max(crash?.inside(focusW) ?? 0, stn?.inside(focusW) ?? 0));
  // Basen (Prompt 17a): Förderung läuft in jedem Zustand weiter; Strom und Lager oben rechts, wenn man zu Fuss dort ist
  if (dt > 0) { camp.advance(dt); baseCtl.sim(dt, focusW, nightK()); }
  setBaseHud((game.state === 'foot' || game.state === 'build') && baseCtl.near(focusW) ? baseCtl.hudInfo() : null);
  toLocal(focusW, focusLocal);
  followCamera(focusLocal);
}

/* Steht Gelände zwischen Kamera und Sonne? (für den Lens Flare) Einige Punkte entlang des Strahls prüfen */
const SUN_STEPS = [2, 6, 15, 35, 80, 180, 400, 900, 2000, 4500, 9000];
const sunProbe = { x: 0, y: 0, z: 0 }, sunFrom = { x: 0, y: 0, z: 0 };
function sunClear() {
  const t = terrainRef.current, sd = day.sunDir;
  const cx = camera.position.x + origin.x, cy = camera.position.y + origin.y, cz = camera.position.z + origin.z;
  for (const s of SUN_STEPS) {
    sunProbe.x = cx + sd.x * s; sunProbe.y = cy + sd.y * s; sunProbe.z = cz + sd.z * s;
    if (t.altitude(sunProbe) < 0) return 0;
  }
  // Raumstation oder Aussenposten davor (auch der Boden unter den Füssen)
  sunFrom.x = cx; sunFrom.y = cy; sunFrom.z = cz;
  for (const s of outpost ? [...stations, outpost] : stations) {
    if (!s.solids?.length || Math.hypot(s.solids[0].x - cx, s.solids[0].z - cz) > 150 || Math.abs(s.solids[0].top - cy) > 160) continue;
    sunProbe.x = cx + sd.x * 150; sunProbe.y = cy + sd.y * 150; sunProbe.z = cz + sd.z * 150;
    if (!clearView(s.solids, sunFrom, sunProbe, true)) return 0;
  }
  return 1;
}

/* ---------- Welt öffnen / speichern ---------- */
/* Abgebaute Felsen (r) und Pflanzen (p) je Planet: { 'system:name': { r: [Nummern], p: [Nummern] } } */
let removedAll = {};
function stashRemoved() {
  const r = rocks.removedList(), p = veg.removedList();
  if (r.length || p.length) removedAll[spotKey(here)] = { r, p }; else delete removedAll[spotKey(here)];
}
function collect() {
  if (game.state === 'menu') return null;
  const mode = game.state === 'map' ? mapReturn : game.state === 'hyper' || game.state === 'hail' ? 'ship' : game.state;
  stashRemoved();
  return { planet: { ...here }, start: { ...startRef }, mode: mode === 'ship' ? 'ship' : 'foot', foot: foot.serialize(), ship: shipOwned ? ship.serialize() : null,
    shipOwned, hut: camp.stage, camp: camp.serialize(), base: baseCtl.serialize(), prog: serializeProgress(), tut: tutorial.serialize(), mis: missions.serialize(), disc: finds.serialize(), time: day.day,
    inv: serializeInventory(), removed: removedAll, ...(waypoint ? { wp: waypoint } : {}), ...(jumpTarget ? { jt: jumpTarget } : {}) };
}
save.setCollector(collect);
save.startAutosave(() => !!save.currentWorld() && inGame());

/* Auf einem Planeten ankommen: Gelände, Luft und Wetter dieses Körpers, Figur und Schiff an den
   gespeicherten Ort (st) oder an den Startpunkt. Gibt den Spielzustand zurück ('foot' oder 'ship'). */
function arrive(w, ref, st, veilOn = true) {
  const galaxy = worldGalaxy();
  let planet = findBody(galaxy, ref);
  // Gasriesen betritt man nur über ihre Andock-Plattform; unbekannte Ziele führen zum Startplaneten (notfalls zur Erde)
  if (planet && !planet.landable && !ref.station && planet.stations?.length) ref = { ...ref, station: planet.stations[0].name };
  if (!planet || (!planet.landable && !ref.station)) {
    ref = findBody(galaxy, startRef) ? { ...startRef } : { ...HOME };
    planet = findBody(galaxy, ref); st = null;
  }
  here = { system: ref.system, name: ref.name, ...(ref.station ? { station: ref.station } : {}) }; herePlanet = planet;
  useTerrain(bodySeed(w.seed, ref), planet, ref);
  const rm = removedAll[spotKey(ref)];
  rocks.setRemoved(rm?.r); veg.setRemoved(rm?.p);
  weather.force(null);
  particles.clear(); camBlend.t = 0; deckOf = null; safeMoved = false;
  if (st && validSpot(st.foot) && (!shipOwned || validSpot(st.ship))) {
    if (shipOwned) ship.restore(st.ship);
    foot.restore(st.foot);
    keepSafe(st.mode === 'ship' ? 'ship' : 'foot');
  } else if (ref.station && stations.find((x) => x.def.name === ref.station)) {
    // Ankunft auf einer Station: Figur vor der Halle, Schiff auf dem Landefeld
    const stn = stations.find((x) => x.def.name === ref.station), fs = stn.footSpot(), ss = stn.shipSpot();
    foot.placeOn(fs, fs.yaw);
    ship.placeOn(ss, ss.heading);
  } else {
    placeAtCamp();
    foot.p.camPitch = 0.25;
    const pd = outpostSite(terrainRef.current).pad;
    if (shipOwned) ship.placeAt({ x: pd.x, y: 0, z: pd.z }, Math.PI);   // Schiff steht auf dem alten Landeplatz neben der Figur
  }
  const mode = shipOwned && st && st.mode === 'ship' ? 'ship' : 'foot';
  const f = mode === 'ship' ? ship.focus() : foot.focus();
  setOrigin(f);
  terrainRef.current.prime(f);
  veg.update(f, true);
  rocks.update(f, true);
  showVeil(veilOn);
  hud.setPlace((ref.station ? ref.station + ' · ' + planet.name : planet.name) + ' · ' + w.name);
  return mode;
}

/* ---------- Ungültige Orte (Prompt 12) ----------
   Ein gespeicherter Ort ist ungültig, wenn Zahlen fehlen, oder man in Lava oder Säure stehen würde.
   Im Boden und in Wänden kann man nicht landen: foot.restore stellt auf den Boden und schiebt aus Bauten,
   ship.restore hebt über den Boden. Ist der Boden flüssig und gefährlich, geht es zum nächsten festen Punkt. */
const validSpot = (o) => !!o && Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.z);
const sDir = [0, 0, 0], sUp = new THREE.Vector3(), sE1 = new THREE.Vector3(), sE2 = new THREE.Vector3(), sTry = new THREE.Vector3();
/* Fester Boden in Richtung d? Unsicher ist nur Lava oder Säure über dem Boden. */
function safeGround(t, d) {
  const liq = t.profile?.liquid;
  if (liq !== 'lava' && liq !== 'acid') return true;
  const h = t.heightDir(d[0], d[1], d[2]);
  return h >= 0.5 || t.shape.water(d[0], d[1], d[2], h) <= 0.5;
}
/* Nächster sicherer Punkt auf der Oberfläche (Welt-Position) oder null, wenn p schon sicher ist.
   Gesucht wird in wachsenden Ringen bis 80 km; findet sich nichts, geht es zum Ankunftsort des Körpers (immer Land). */
function nearestSafe(p) {
  const t = terrainRef.current;
  t.dirOf(p, sDir);
  if (safeGround(t, sDir)) return null;
  sUp.set(sDir[0], sDir[1], sDir[2]);
  sE1.set(1, 0, 0).addScaledVector(sUp, -sUp.x);
  if (sE1.lengthSq() < 1e-4) sE1.set(0, 0, 1).addScaledVector(sUp, -sUp.z);
  sE1.normalize(); sE2.crossVectors(sUp, sE1);
  for (let r = 12; r < 80000; r *= 1.15) {
    const k = r / t.radius;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      sTry.copy(sUp).addScaledVector(sE1, Math.cos(a) * k).addScaledVector(sE2, Math.sin(a) * k).normalize();
      sDir[0] = sTry.x; sDir[1] = sTry.y; sDir[2] = sTry.z;
      if (safeGround(t, sDir)) { const w = { x: 0, y: 0, z: 0 }; t.surfacePoint(sDir[0], sDir[1], sDir[2], w); return w; }
    }
  }
  const sp = findSpawn();
  return { x: sp.x, y: 0, z: sp.z };
}
/* Nach dem Laden: Figur und (gelandetes) Schiff aus Lava und Säure holen */
function keepSafe(mode) {
  let moved = false;
  if (mode === 'foot' && !stationAt(foot.p.wp)) {
    const w = nearestSafe(foot.p.wp);
    if (w) { foot.placeAt(w, foot.p.yaw); moved = true; }
  }
  const s = ship.s;
  if (shipOwned && !stationAt(s.wp) && terrainRef.current.altitude(s.wp) < 30) {
    const w = nearestSafe(s.wp);
    if (w) {
      ship.placeAt(w, 0);
      if (mode === 'foot') placeBesideShip();         // Figur und Schiff zusammen an den sicheren Ort
      moved = true;
    }
  }
  safeMoved = moved;
}
let safeMoved = false;

function play(id) {
  const w = save.openWorld(id);
  if (!w) return;
  foot.setLook(w.look);                  // Aussehen der Figur (Charakter-Editor, Prompt 13)
  const d = w.data;
  // Hütte und Schiff (Prompt 14): neue Welten beginnen vor der kaputten Hütte und ohne Schiff
  shipOwned = d ? d.shipOwned !== false : false;
  camp.restore(d);
  baseCtl.restore(d, w.updated);
  restoreProgress(d?.prog);
  tutorial.restore(d);
  missions.restore(d); finds.restore(d?.disc); radioClear(); forgetAll(); social.forget(); hail.forget();
  removedAll = d?.removed && typeof d.removed === 'object' ? d.removed : {};
  restoreInventory(d?.inv);
  waypoint = d?.wp && Number.isFinite(d.wp.system) && typeof d.wp.name === 'string' ? d.wp : null;
  wpCache = null;
  jumpTarget = d?.jt && Number.isFinite(d.jt.system) && typeof d.jt.name === 'string' ? d.jt : null;
  // Startplanet: gespeichert, sonst (neue Welt) zufällig aus dem Seed; ältere Spielstände starten auf der Erde
  const validRef = (r) => r && Number.isFinite(r.system) && typeof r.name === 'string';
  startRef = validRef(d?.start) ? { system: d.start.system, name: d.start.name } : d ? { ...HOME } : pickStartPlanet(worldGalaxy());
  const ref = validRef(d?.planet) ? d.planet : startRef;
  const away = d ? baseCtl.resume() : null;              // Zeit seit dem letzten Speichern nachholen (Prompt 17c)
  // Uhrzeit: gespeicherte Zeit der Welt, neue Welten beginnen am Vormittag (helles, freundliches Licht)
  if (d && Number.isFinite(d.time)) day.set(d.time); else day.setHourAt(UP_START, 10);
  foot.vitals.revive(); downT = 0;
  baseReady = false;
  const mode = arrive(w, ref, d);
  crash?.sync(missions.crashState());
  camp.apply();                          // gleiche Welt erneut geöffnet: Gelände bleibt, Zustand von Hütte und Hof nachziehen
  if (!baseReady) baseCtl.attach(planetKey(here), isStart(here));      // Gebäude der Basis (bei neuem Gelände schon geschehen)
  baseCtl.finishRoutes();
  missions.settle();
  { const sp = findBody(worldGalaxy(), startRef); if (sp) finds.know(planetKey(startRef), sp.name, BODY_TYPES[sp.type]?.label || ''); }
  ship.model.visible = shipOwned;
  setPaused(false);
  setState(mode);
  hud.showHud(true);
  lockPointer();
  if (safeMoved) hud.toast('Der gespeicherte Ort war nicht sicher · du bist am nächsten festen Boden', 3.5);
  else if (d && !away?.busy) hud.toast('Willkommen zurück', 2);      // neue Welt: kein Text, man steht einfach vor der Hütte
  thumbT = 2.5;                          // Vorschaubild, sobald das Bild steht
  save.saveNow('start');
  if (away) showAway(away);              // erst jetzt: das Spiel steht, das Fenster legt sich darüber
}

function quitToMenu() {
  save.saveNow('menü');
  const f = inFlight() ? ship.focus() : foot.focus();
  if (Math.hypot(f.x, f.z) < 15000 && Math.abs(f.y) < 3000) {
    // nahe am Start („oben“ ≈ +Y): das Menü zeigt die Stelle, wo man aufgehört hat
    menuCam.focus = { x: f.x, y: f.y, z: f.z };
    menuCam.base = Math.atan2(camera.position.z + origin.z - f.z, camera.position.x + origin.x - f.x);
    menuCam.r = 18; menuCam.h = 5; menuCam.ship = shipOwned;
  } else menuSceneAtOutpost(shipOwned);      // weiter weg: zurück zum Startplatz
  menuCam.t = 0;
  veilUntil = 0; veil.classList.remove('on');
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
  if (v) { unlockPointer(); save.saveNow('pause'); thumbWanted = true; } else lockPointer();
}
document.addEventListener('pointerlockchange', () => {
  // Esc gibt im Browser zuerst den Mauszeiger frei → dann pausieren
  if (!locked() && inGame() && !game.paused && game.state !== 'map') pauseGame(true);
});
canvas.addEventListener('click', () => { if (inGame() && !game.paused) lockPointer(); });
initMenu({ play, resume: () => pauseGame(false), quit: quitToMenu, settings: openSettings,
  editor: (on) => { editor.on = on; editor.t = 0; editor.spot = null; foot.show(on); }, look: (l) => foot.setLook(l),
  tutorial: () => (save.currentWorld() && hut ? { active: tutorial.active() } : null),
  tutSkip: () => { tutorial.skip(); save.saveNow('tutorial'); }, tutRestart: () => { tutorial.restart(); save.saveNow('tutorial'); },
  bases: () => openBaseOverview(), logbook: () => openLog(true) });
// Versionsnummer in der Fusszeile kommt von hier (main.js und version.js werden mit Kennung immer frisch geladen)
document.querySelectorAll('.ver').forEach((e) => (e.textContent = VERSION));
initControls();
initSettings({ gfx: applyGfx });
initInventory();
initTrade();
initStorageUi();
initFactoryUi();
initFarmUi();
initTalk();
initLogbook();
for (const id of ['btn-trade-jobs', 'btn-te-jobs']) document.getElementById(id).onclick = openJobBoard;
initAwayUi();
initBuildUi();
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
    if (hit('crowd') && hud.debugOn()) { const n = showCrowd(); hud.toast(n ? `Test: ${n} Leute · nochmals [F9] ${n === 20 ? 'zeigt 100' : 'räumt sie weg'}` : 'Test: Leute weg', 2); }
    const t = performance.now() / 1000;
    grassTime(t); vegetationTime(t); rocksTick();
    stateFrame(dt, alpha);
    if (bootActive()) bootTick(terrainRef.current.workerInfo());   // Ladebildschirm bleibt, bis die Menü-Szene steht
    if (inGame()) applyCamBlend(dt);
    if (photo) aimPhoto();
    if (game.state !== 'map') { skyBodies.update(day); beltRocks.update(camera.position, day.rot, performance.now() / 1000); cometJets.update(dt, skyBodies.cometActivity); setSunVisible(sunClear()); updateSky(day, dt); }
    if (inGame()) hud.setTime(day.clockAt(lastUp), day.hourAt(lastUp));
    updateAudio(dt, weather.mix, inGame() && !game.paused);
    padNav(dt);
    menuTick();                 // nach dem Spielzustand: ein „Weiter“ per Knopf löst nicht gleich einen Sprung aus
    hud.hudTick(dt); pickupTick(dt); tutView.tutTick(dt); tutView.bannerTick(dt);
    mining.tick(game.paused ? 0 : dt, origin);
    if (inGame() && !game.paused) { stationTick(dt); padTick(dt); }
    crowdTick(game.paused ? 0 : dt);
    trafficTick(game.paused ? 0 : dt);
    if (game.state !== 'map') particles.update(game.paused ? 0 : dt, camera, renderer.domElement.height);
    updateWaypoint();
    if (game.state !== 'map') {
      if (hyper.inTunnel()) hyperFx.renderTunnel(renderer, camera); else render();
      hyperFx.renderOverlay(renderer);
      thumbTick(dt);
    }
    if (hud.debugOn()) hud.setDebug(debugText());
    endFrame();
  },
});

/* ---------- Vorschaubild der Welt (Prompt 12) ----------
   Für die Weltenliste im Hauptmenü: kurz nach der Ankunft, alle 45 s Spielzeit und beim Pausieren. Muss direkt
   nach dem Zeichnen im selben Bild geschehen (danach ist der Zeichenpuffer leer). Nicht im Tunnel oder unter der Abdeckung. */
let thumbT = 0, thumbWanted = false;
function thumbTick(dt) {
  if (!save.currentWorld() || (game.state !== 'foot' && game.state !== 'ship')) return;
  if (!game.paused && (thumbT -= dt) <= 0) { thumbT = 45; thumbWanted = true; }
  if (!thumbWanted || veilUntil || foot.vitals.v.down) return;
  thumbWanted = false;
  save.setThumb(grabThumb(canvas));
}

/* ---------- Wegpunkt (Prompt 09a) ----------
   waypoint = { system, name, station? }: ein anderer Körper im selben System (Richtung und Abstand aus den Bahnen),
   eine Station über diesem Körper oder der Ankunftsort auf diesem Körper (Aussenposten). Gesetzt auf der Sternenkarte. */
let waypoint = null, wpCache = null;
const wpDir = new THREE.Vector3(), wpLocal = new THREE.Vector3();
function setWaypoint(w) {
  waypoint = w ? { system: w.system, name: w.name, ...(w.station ? { station: w.station } : {}) } : null;
  wpCache = null;
  hud.toast(w ? 'Wegpunkt: ' + (w.station || (w.system === here.system && w.name === here.name ? spotLabel() : w.name)) : 'Wegpunkt entfernt', 1.6);
}
const spotLabel = () => (hut ? 'Hütte' : outpost ? (herePlanet?.type === 'asteroid' ? 'Bergbau-Aussenposten' : 'Aussenposten') : 'Ankunftsort');
/* Welt-Position eines Wegpunkts auf diesem Körper (einmal rechnen, solange sich Ziel und Ort nicht ändern) */
function wpWorld() {
  const key = spotKey(here) + '>' + (waypoint.station || '');
  if (wpCache?.key === key) return wpCache;
  let p = null, name = '';
  if (waypoint.station) {
    const st = stations.find((x) => x.def.name === waypoint.station);
    if (st) { p = { x: st.deck.x, y: st.deck.y + 8, z: st.deck.z }; name = st.def.name; }
  } else {
    const t = terrainRef.current, sp = findSpawn(), d = [0, 0, 0], w = { x: 0, y: 0, z: 0 };
    t.dirOf({ x: sp.x, y: 0, z: sp.z }, d);
    t.surfacePoint(d[0], d[1], d[2], w, 6);
    p = w; name = spotLabel();
  }
  wpCache = { key, p, name };
  return wpCache;
}
function updateWaypoint() {
  if (!waypoint || waypoint.system !== here.system || !inGame() || game.state === 'map' || game.state === 'hyper') { hud.setWaypoint(null); return; }
  const cx = camera.position.x + origin.x, cy = camera.position.y + origin.y, cz = camera.position.z + origin.z;
  let target, dist, name;
  if (waypoint.name === here.name) {
    const c = wpWorld();
    if (!c.p) { hud.setWaypoint(null); return; }
    target = { local: toLocal(c.p, wpLocal) }; name = c.name;
    dist = Math.hypot(c.p.x - cx, c.p.y - cy, c.p.z - cz);
  } else {
    const km = skyBodies.dirTo(waypoint.name, wpDir);
    if (km < 0) { hud.setWaypoint(null); return; }
    target = { dir: wpDir }; name = waypoint.name; dist = km * 1000;
  }
  hud.setWaypoint({ ...projectWaypoint(camera, target), name, dist });
}

/* Stationen: Blinklichter; wer vom Deck fällt, kommt zurück aufs Deck. Gerettet wird nur, wer zuletzt auf der
   Station war (sonst würde jeder am Boden darunter hinaufgeholt). */
let deckOf = null;
function stationTick(dt) {
  const walker = game.state === 'foot' || game.state === 'dialog' ? foot.p.wp : null;
  for (const st of stations) st.update(dt, day.hourAt(UP_START), walker);
  if (game.state !== 'foot') return;
  const p = foot.p.wp, near = stationAt(p);
  if (near) deckOf = near;
  else if (deckOf && deckOf.fellOff(p)) {
    const fs = deckOf.footSpot();
    foot.placeOn(fs, fs.yaw);
    hud.toast('Zurück auf ' + deckOf.def.name, 2);
  } else if (deckOf && terrainRef.current.altitude(p) < 3) deckOf = null;
}

/* ---------- Test- und Leistungsanzeige (F3) ---------- */
/* Test-Kamera (nur mit ?dev): Blick in eine feste Welt-Richtung, z. B. auf einen Mond. photo = { dir, fov } */
let photo = null;
function aimPhoto() {
  // photo.at: feste Welt-Position der Kamera (Test), sonst bleibt sie, wo sie ist; photo.look: Welt-Ziel statt Richtung
  if (photo.at) toLocal(photo.at, camera.position);
  const t = photo.look ? toLocal(photo.look, new THREE.Vector3()) : camera.position.clone().add(photo.dir);
  camera.lookAt(t);
  if (photo.fov && camera.fov !== photo.fov) { camera.fov = photo.fov; camera.updateProjectionMatrix(); }
}
/* Test (F9): Schau-Gruppe vor der Figur aufstellen, am Boden oder auf dem Deck einer Station: 20 Leute mit allen
   Bewegungen → 100 Leute → wieder wegräumen. Gibt die Anzahl zurück. */
let shown = 0;
function showCrowd() {
  const p = foot.p, t = terrainRef.current, st = stationAt(p.wp), yaw = p.camYaw + Math.PI, a = new THREE.Vector3(), d = [0, 0, 0], q = p.frame.clone(), from = { ...p.wp };
  shown = !crowd.groups.has('schau') ? 20 : shown === 20 ? 100 : 0;
  if (!shown) { crowd.remove('schau'); return 0; }
  const ground = (w, out) => { t.dirOf(w, d); return t.surfacePoint(d[0], d[1], d[2], out, 0); };
  const at = (side, ahead) => {
    a.set(Math.sin(yaw) * ahead + Math.cos(yaw) * side, 0, Math.cos(yaw) * ahead - Math.sin(yaw) * side).applyQuaternion(q);
    const w = { x: from.x + a.x, y: from.y + a.y, z: from.z + a.z };
    if (st) w.y += st.floor(w) ?? 0; else ground(w, w);
    return w;
  };
  const m = (shown === 20 ? show20 : show100)(at, yaw, q, mixSeed(save.currentWorld()?.seed ?? 1, 1919));
  const g = {}, up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  crowd.add('schau', m.spots, { q, props: m.props, collide: st?.collide, floor: st ? st.floor : (w) => { ground(w, g); return (g.x - w.x) * up.x + (g.y - w.y) * up.y + (g.z - w.z) * up.z; } });
  return shown;
}
/* Leute für die F3-Anzeige: gebaut/alle, gezeichnet nah + mittel + fern, Rechenzeit je Bild */
function crowdText() { const c = crowd.count(); return `Leute ${c.built}/${c.all} (${c.near}+${c.mid}+${c.far}) ${c.cpu.toFixed(1)} ms · unterwegs ${c.day.unterwegs}, schlafen ${c.day.schlafen}, weg ${c.day.weg}`; }
/* Faustschlag der Spielfigur (19b): trifft, wer vor ihr steht */
bus.on('player:punch', ({ p, dir }) => { if (crowd.punch(p, dir)) { punchSound(); rumble(0.7, 0.5, 120); } });
/* Test: dist Meter in Blickrichtung über die Kugel springen (F4: 10 km) */
function teleport(dist) {
  const isShip = game.state === 'ship', p = isShip ? ship.s.wp : foot.p.wp, t = terrainRef.current;
  const d = [0, 0, 0];
  t.dirOf(p, d);
  // Richtung: Blick der Kamera, in die Bodenebene gelegt
  const up = upV.set(d[0], d[1], d[2]), fw = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  fw.addScaledVector(up, -fw.dot(up)).normalize();
  const R = t.radius, a = dist / R, q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3().crossVectors(up, fw).normalize(), a);
  const nd = up.clone().applyQuaternion(q), target = { x: nd.x * R, y: nd.y * R - R, z: nd.z * R };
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
  const h = t.heightDir(d[0], d[1], d[2]), fromStart = Math.acos(Math.min(1, d[1])) * t.radius / 1000;
  return `Breite ${lat.toFixed(2)}° · Länge ${lon.toFixed(2)}° · Boden ${h.toFixed(0)} m ü. M. · über Grund ${t.altitude(f).toFixed(1)} m · ${fromStart.toFixed(1)} km vom Start`;
}
function trafficText() {
  const t = traffic.info(), n = traffic.list().reduce((a, b) => (a && a.d < b.d ? a : b), null);
  return `Verkehr: ${t.all} Schiffe (${t.nah} nah, ${t.mittel} mittel, ${t.punkte} Lichtpunkte) · ${t.cpu.toFixed(2)} ms` + (n ? ` · nächstes: ${n.S.name} „${n.ship.name}“, ${n.f.from} → ${n.f.to}, ${n.tag}, ${(n.d / 1000).toFixed(2)} km` : '');
}
function debugText() {
  const f = inFlight() || game.state === 'hyper' || (game.state === 'map' && mapReturn === 'ship') ? ship.focus() : game.state === 'menu' ? menuCam.focus : foot.focus();
  const i = renderer.info.render, w = save.currentWorld();
  return [
    `FPS ${stats.fps.toFixed(0)} · Bild ${stats.frameMs.toFixed(1)} ms · Physik-Schritte ${stats.steps}`,
    `Zeichenaufrufe ${i.calls} · Dreiecke ${(i.triangles / 1000).toFixed(0)}k · Kacheln ${terrainRef.current.chunkCount()}/${terrainRef.current.tileTotal()} · Gelände ${(terrainRef.current.tileTris() / 1000).toFixed(0)}k · Gras ${grass.count()} · Blumen ${grass.flowers()}`,
    `Felsen ${rocks.count()} · Gesteine: ${rocks.kinds().join(', ')}`,
    `Grafik ${QUALITY[gfxName()].label} · ${crowdText()}`,
    trafficText(),
    padDebug(),
    `Zustand ${game.state}${game.paused ? ' (Pause)' : ''}` + (game.state === 'ship' ? ` · Flugzone ${ship.s.zone} · Luft ${(ship.s.air * 100).toFixed(0)} % · Schweben ${(ship.s.hover * 100).toFixed(0)} % · Hitze ${(ship.s.heat * 100).toFixed(0)} % · Sinkrate ${ship.sink().toFixed(1)} m/s · Kamera ${ship.s.camMode}` : ''),
    `Welt-Position  x ${f.x.toFixed(2)}  y ${f.y.toFixed(2)}  z ${f.z.toFixed(2)}`,
    placeText(f),
    `Uhrzeit ${day.clockAt(lastUp)} · Tag ${Math.floor(day.day) + 1} · Nachtlicht ${(day.moonPhase * 100).toFixed(0)} % × ${day.moonLight.toFixed(2)} · Belichtung ${renderer.toneMappingExposure.toFixed(2)} · Wolkenschatten ${(cloudShadeNow() * 100).toFixed(0)} %`,
    `Himmel: ${skyBodies.describe()}`,
    `Wetter ${weather.label} · Wolken ${(weather.mix.cover * 100).toFixed(0)} % · Wind ${(weather.mix.wind * 100).toFixed(0)} % · Regen ${(weather.mix.rain * 100).toFixed(0)} %`,
    `Zeichen-Ursprung  ${origin.x} / ${origin.y} / ${origin.z}`,
    `Kamera lokal  ${camera.position.x.toFixed(1)} / ${camera.position.y.toFixed(1)} / ${camera.position.z.toFixed(1)}`,
    w ? `Welt „${w.name}“ · Seed ${w.seed} · ${herePlanet ? herePlanet.name + ' (' + herePlanet.typeLabel + ', ' + herePlanet.radiusKm + ' km, ' + herePlanet.gravity + ' g)' : 'Erde'}` : 'Keine Welt geladen',
    inGame() ? '[F4] Test: 10 km weiter springen · [F7] Uhrzeit +1 h · [F8] Wetter' + (game.state === 'foot' ? ' · [F9] 20 Leute' : '') + (game.state === 'ship' ? ' · [F6] Test: in den Orbit' : '') : '',
  ].join('\n');
}

if (new URLSearchParams(location.search).has('dev')) window.DS = { game, renderer, scene, camera, ship, foot, teleport, stats, setPaused, setState, pauseGame, setJumpTarget, startJump, play, save, here: () => here, QUALITY, applyGfx, terrain: terrainRef, input, veg: () => veg, rocks: () => rocks, mining, hut: () => hut, crash: () => crash, camp, tutorial, missions, finds, crowd, social, showCrowd, stations: () => stations, traffic, hail, pilotView, base: baseCtl, openBuild, hutStage: (n) => { if (n != null) { camp.st.stage = n; camp.apply(); } return camp.stage; }, grass: () => grass, ruins: () => ruins, outpost: () => outpost, galaxy: () => worldGalaxy(), day, setRings, render, weather, skyBodies, setWaypoint: (w) => setWaypoint(w), photo: (p) => { photo = p; if (!p) { camera.fov = 62; camera.updateProjectionMatrix(); } } };

bus.on('saveError', () => hud.toast('Speichern fehlgeschlagen – Browser-Speicher voll?', 4));
