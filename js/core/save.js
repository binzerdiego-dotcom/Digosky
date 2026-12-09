/* Spielstand 2.0
   localStorage['digosky.v4'] = { format, version, worlds:[…], lastWorld, settings }
   Jede Welt: { id, name, seed, created, updated, playTime, thumb (Vorschaubild, Data-URL), data }
   data wird vom Spiel über setCollector() geliefert (Ort, Zustand, Schiff …) und beim Laden zurückgegeben.
   Alte Spielstände (Beta 3.x unter 'digosky') werden NICHT übernommen und auch nicht gelöscht
   (die alte Version bleibt spielbar). */
import { VERSION } from './version.js';
import { newWorldSeed } from './rng.js';
import { bus } from './bus.js';

export const SAVE_KEY = 'digosky.v4';
export const LEGACY_KEY = 'digosky';
export const SAVE_FORMAT = 2;
const AUTOSAVE_S = 5;

let store = null;
let current = null;      // aktive Welt
let collector = null;    // () => data
let lastSaved = 0;

function fresh() { return { format: SAVE_FORMAT, version: VERSION, worlds: [], lastWorld: null, settings: {} }; }

/* Ältere Formate von Spielstand 2.x hier nachziehen (Format-Nummer hochzählen, Schritt ergänzen) */
function migrate(s) {
  if (!s || typeof s !== 'object' || typeof s.format !== 'number') return null;
  if (s.format > SAVE_FORMAT) return null;           // neuer als dieses Spiel: nicht anfassen
  // if (s.format === 2) { …; s.format = 3; }
  s.worlds = Array.isArray(s.worlds) ? s.worlds : [];
  s.settings = s.settings || {};
  return s;
}

export function loadStore() {
  let raw = null;
  try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { console.warn('localStorage nicht verfügbar', e); }
  if (raw) {
    try {
      store = migrate(JSON.parse(raw));
      if (!store) throw new Error('unbekanntes Format');
    } catch (e) {
      console.error('Spielstand kaputt – Sicherung unter ' + SAVE_KEY + '.kaputt', e);
      try { localStorage.setItem(SAVE_KEY + '.kaputt', raw); } catch (_) { /* voll */ }
      store = fresh();
    }
  } else store = fresh();
  return store;
}

function writeStore() {
  store.version = VERSION;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(store)); return true; }
  catch (e) { console.error('Speichern fehlgeschlagen', e); bus.emit('saveError', e); return false; }
}

export const hasLegacySave = () => { try { return !!localStorage.getItem(LEGACY_KEY); } catch (_) { return false; } };
export const settings = () => store.settings;
export const saveSettings = () => writeStore();

export const listWorlds = () => [...store.worlds].sort((a, b) => b.updated - a.updated);
export const getWorld = (id) => store.worlds.find((w) => w.id === id) || null;
export const lastWorld = () => getWorld(store.lastWorld);
export const currentWorld = () => current;

export function createWorld(name, look = null) {
  const now = Date.now();
  const w = {
    id: 'w' + now.toString(36) + Math.floor(Math.random() * 1e6).toString(36),
    name: (name || '').trim() || 'Welt ' + (store.worlds.length + 1),
    seed: newWorldSeed(),
    created: now, updated: now, playTime: 0,
    look: look ? { ...look } : null,     // Aussehen der Figur (Charakter-Editor, Prompt 13)
    data: null,
  };
  store.worlds.push(w);
  writeStore();
  return w;
}

export function renameWorld(id, name) {
  const w = getWorld(id);
  if (!w || !name.trim()) return;
  w.name = name.trim().slice(0, 32);
  writeStore();
}

export function deleteWorld(id) {
  store.worlds = store.worlds.filter((w) => w.id !== id);
  if (store.lastWorld === id) store.lastWorld = null;
  if (current && current.id === id) current = null;
  writeStore();
}

/* Welt zum Spielen öffnen */
export function openWorld(id) {
  current = getWorld(id);
  if (!current) return null;
  store.lastWorld = id;
  writeStore();
  return current;
}
export function closeWorld() { saveNow('schliessen'); current = null; }

export function setCollector(fn) { collector = fn; }

/* Aktuellen Stand der Welt jetzt speichern */
export function saveNow(reason = '') {
  if (!current || !collector) return false;
  const data = collector();
  if (!data) return false;
  const now = Date.now();
  current.data = data;
  current.updated = now;
  lastSaved = performance.now();
  const ok = writeStore();
  if (ok) bus.emit('saved', reason);
  return ok;
}

export function addPlayTime(dt) { if (current) current.playTime += dt; }

/* Vorschaubild der aktiven Welt (Data-URL, Prompt 12); wird mit dem nächsten Speichern geschrieben */
export function setThumb(url) { if (current && url) current.thumb = url; }

/* Automatisch alle paar Sekunden und beim Schliessen/Verstecken der Seite */
export function startAutosave(isActive) {
  setInterval(() => { if (isActive() && performance.now() - lastSaved > AUTOSAVE_S * 1000) saveNow('auto'); }, 1000);
  const flush = () => { if (isActive()) saveNow('verlassen'); };
  addEventListener('pagehide', flush);
  addEventListener('beforeunload', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
}
