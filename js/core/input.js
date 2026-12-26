/* Eingabe mit Aktionen statt Tasten (Prompt 02).
   Jede Funktion des Spiels ist eine Aktion mit Tastatur-/Maus-Belegung und Gamepad-Belegung und gilt nur
   in bestimmten Zuständen. Das Spiel fragt nur Aktionen ab, nie einzelne Tasten:
     held(id)    → Aktion gerade gedrückt (im passenden Zustand)
     hit(id)     → in diesem Bild neu gedrückt
     value(id)   → Stärke 0..1 (Gamepad-Trigger und Sticks analog)
     axis(a, b)  → value(b) - value(a)
     twice(id)   → zweimal schnell hintereinander gedrückt (z. B. Jetpack)
     look()      → Blickbewegung aus Maus und rechtem Stick (mit Empfindlichkeit und Y-Umkehr)
   Belegungen werden in den Einstellungen gespeichert (settings().input) und lassen sich umbelegen.
   Pro Bild: pollInput() am Anfang, endFrame() am Ende. */
import { game } from './state.js';
import { bus } from './bus.js';
import { settings, saveSettings } from './save.js';

/* ---------- Aktionen ---------- */
const FOOT = ['foot'], SHIP = ['ship'], PLAY = ['foot', 'ship', 'vehicle', 'station', 'build', 'dialog', 'hail'], ANY = ['*'];
/* Bauen (Prompt 16) ist ein eigener Zustand: laufen und umsehen geht weiter, die übrigen Tasten bauen */
const WALK = ['foot', 'build'], BUILD = ['build'], TALK = ['dialog', 'hail'];

/* pad: 'B7' = Knopf 7 (Standard-Belegung), 'A1-' = Achse 1 in Minus-Richtung. Sticks: A0/A1 links, A2/A3 rechts. */
export const ACTIONS = [
  // Zu Fuss
  { id: 'moveF', label: 'Vorwärts', group: 'Zu Fuss', states: WALK, keys: ['KeyW'], pad: 'A1-' },
  { id: 'moveB', label: 'Rückwärts', group: 'Zu Fuss', states: WALK, keys: ['KeyS'], pad: 'A1+' },
  { id: 'moveL', label: 'Links', group: 'Zu Fuss', states: WALK, keys: ['KeyA'], pad: 'A0-' },
  { id: 'moveR', label: 'Rechts', group: 'Zu Fuss', states: WALK, keys: ['KeyD'], pad: 'A0+' },
  { id: 'sprint', label: 'Sprinten', group: 'Zu Fuss', states: WALK, keys: ['ShiftLeft', 'ShiftRight'], pad: 'B10' },
  { id: 'jump', label: 'Springen (2× = Jetpack, halten = steigen)', group: 'Zu Fuss', states: FOOT, keys: ['Space'], pad: 'B0' },
  { id: 'crouch', label: 'Ducken', group: 'Zu Fuss', states: FOOT, keys: ['KeyC'], pad: 'B1' },
  { id: 'punch', label: 'Schlagen', group: 'Zu Fuss', states: FOOT, keys: ['KeyF'], pad: 'B7' },
  { id: 'surrender', label: 'Ergeben', group: 'Zu Fuss', states: FOOT, keys: ['KeyG'], pad: 'B14' },
  { id: 'dance', label: 'Tanzen', group: 'Zu Fuss', states: FOOT, keys: ['KeyX'], pad: null },
  { id: 'phone', label: 'Telefonieren', group: 'Zu Fuss', states: FOOT, keys: ['KeyT'], pad: 'B13' },
  { id: 'inventory', label: 'Inventar', group: 'Zu Fuss', states: FOOT, keys: ['Tab'], pad: 'B3' },
  { id: 'mine', label: 'Abbauen (halten)', group: 'Zu Fuss', states: FOOT, keys: ['Mouse0'], pad: 'B6' },
  // Bauen (Prompt 16)
  { id: 'build', label: 'Bauen (Bau-Menü)', group: 'Bauen', states: WALK, keys: ['KeyB'], pad: 'B15' },
  { id: 'buildPlace', label: 'Bauen / Auswählen', group: 'Bauen', states: BUILD, keys: ['Mouse0'], pad: 'B0' },
  { id: 'buildCancel', label: 'Abbrechen / Bauen beenden', group: 'Bauen', states: BUILD, keys: ['Mouse2'], pad: 'B1' },
  { id: 'buildRotL', label: 'Drehen links', group: 'Bauen', states: BUILD, keys: ['KeyQ'], pad: 'B4' },
  { id: 'buildRotR', label: 'Drehen rechts', group: 'Bauen', states: BUILD, keys: ['KeyR'], pad: 'B5' },
  { id: 'buildGrid', label: 'Raster an / aus', group: 'Bauen', states: BUILD, keys: ['KeyG'], pad: 'B3' },
  { id: 'buildUpgrade', label: 'Gebäude ausbauen', group: 'Bauen', states: BUILD, keys: ['KeyE'], pad: 'B2' },
  { id: 'buildRemove', label: 'Gebäude abreissen (2×)', group: 'Bauen', states: BUILD, keys: ['KeyX'], pad: 'B13' },
  // Gesprächsrad (Prompt 20b); Maus und Stick zeigen auf ein Feld, die Ziffern 1 bis 8 wählen direkt
  { id: 'talkPick', label: 'Auswählen', group: 'Gespräch', states: TALK, keys: ['Mouse0', 'KeyE'], pad: 'B0' },
  { id: 'talkBack', label: 'Zurück / Gespräch beenden', group: 'Gespräch', states: TALK, keys: ['Mouse2', 'KeyQ'], pad: 'B1' },
  { id: 'talkNext', label: 'Nächstes Feld', group: 'Gespräch', states: TALK, keys: ['KeyD', 'ArrowRight'], pad: 'B15' },
  { id: 'talkPrev', label: 'Voriges Feld', group: 'Gespräch', states: TALK, keys: ['KeyA', 'ArrowLeft'], pad: 'B14' },

  // Schiff
  { id: 'thrust', label: 'Schub', group: 'Schiff', states: SHIP, keys: ['KeyW'], pad: 'B7' },
  { id: 'brake', label: 'Bremsen / rückwärts', group: 'Schiff', states: SHIP, keys: ['KeyS'], pad: 'B6' },
  { id: 'boost', label: 'Boost', group: 'Schiff', states: SHIP, keys: ['ShiftLeft', 'ShiftRight'], pad: 'B10' },
  { id: 'rise', label: 'Steigen', group: 'Schiff', states: SHIP, keys: ['Space'], pad: 'B0' },
  { id: 'sink', label: 'Sinken', group: 'Schiff', states: SHIP, keys: ['ControlLeft', 'ControlRight'], pad: 'B1' },
  { id: 'rollL', label: 'Rollen links', group: 'Schiff', states: SHIP, keys: ['KeyA'], pad: 'B4' },
  { id: 'rollR', label: 'Rollen rechts', group: 'Schiff', states: SHIP, keys: ['KeyD'], pad: 'B5' },
  { id: 'pitchU', label: 'Nase hoch', group: 'Schiff', states: SHIP, keys: ['ArrowUp'], pad: null },
  { id: 'pitchD', label: 'Nase runter', group: 'Schiff', states: SHIP, keys: ['ArrowDown'], pad: null },
  { id: 'yawL', label: 'Gieren links', group: 'Schiff', states: SHIP, keys: ['ArrowLeft'], pad: 'A0-' },
  { id: 'yawR', label: 'Gieren rechts', group: 'Schiff', states: SHIP, keys: ['ArrowRight'], pad: 'A0+' },
  { id: 'hyper', label: 'Hyperraum', group: 'Schiff', states: SHIP, keys: ['KeyH'], pad: 'B3' },
  { id: 'gear', label: 'Fahrwerk', group: 'Schiff', states: SHIP, keys: ['KeyL'], pad: 'B13' },

  // Beide
  { id: 'camera', label: 'Kamera: Ich-Sicht bzw. Cockpit / Verfolger', group: 'Allgemein', states: ['foot', 'ship', 'build'], keys: ['KeyV'], pad: 'B11' },
  { id: 'interact', label: 'Interagieren / Einsteigen / Schiff anfunken', group: 'Allgemein', states: ['foot', 'ship'], keys: ['KeyE'], pad: 'B2' },
  { id: 'log', label: 'Logbuch', group: 'Allgemein', states: ['foot', 'ship', 'build'], keys: ['KeyJ'], pad: null },
  { id: 'map', label: 'Sternenkarte', group: 'Allgemein', states: ['foot', 'ship', 'map'], keys: ['KeyM'], pad: 'B8' },
  { id: 'zoomIn', label: 'Kamera näher', group: 'Allgemein', states: ['foot', 'ship', 'build'], keys: ['WheelUp'], pad: 'B12' },
  { id: 'zoomOut', label: 'Kamera weiter weg', group: 'Allgemein', states: ['foot', 'ship', 'build'], keys: ['WheelDown'], pad: null },
  { id: 'pause', label: 'Pause', group: 'Allgemein', states: PLAY, keys: ['Escape', 'KeyP'], pad: 'B9', whilePaused: true, fixedKey: 'Escape' },
  { id: 'debug', label: 'Leistungsanzeige', group: 'Allgemein', states: ANY, keys: ['F3'], pad: null, whilePaused: true },
  { id: 'teleport', label: 'Test: 10 km springen (mit F3)', group: 'Allgemein', states: PLAY, keys: ['F4'], pad: null },
  { id: 'orbit', label: 'Test: in den Orbit (mit F3, im Schiff)', group: 'Allgemein', states: SHIP, keys: ['F6'], pad: null },
  { id: 'timeskip', label: 'Test: Uhrzeit +1 Stunde (mit F3)', group: 'Allgemein', states: PLAY, keys: ['F7'], pad: null },
  { id: 'weather', label: 'Test: nächstes Wetter (mit F3)', group: 'Allgemein', states: PLAY, keys: ['F8'], pad: null },
  { id: 'crowd', label: 'Test: Leute aufstellen (mit F3, zu Fuss)', group: 'Allgemein', states: ['foot'], keys: ['F9'], pad: null },
];
const byId = new Map(ACTIONS.map((a) => [a.id, a]));
const DEFAULTS = new Map(ACTIONS.map((a) => [a.id, { keys: [...a.keys], pad: a.pad }]));

/* ---------- Rohdaten von Tastatur, Maus und Gamepad ---------- */
const keysDown = new Set(), fresh = new Set();
let mdx = 0, mdy = 0, canvas = null, blocked = false, capture = null;
let padNow = [], padPrev = [], axes = [0, 0, 0, 0], axesPrev = [0, 0, 0, 0], pad = null;
export const device = { last: 'kb', style: 'xbox' };       // zuletzt benutztes Gerät, Knopfsymbole
const DEAD = 0.18;

/* Wer ein Fenster mit einer Taste schliesst (z. B. das Inventar mit der Inventar-Taste), drückt damit im Spiel
   nicht gleich noch einmal dieselbe Aktion: Nach dem Ende der Pause zählen neue Tastendrücke erst wieder ab
   dem übernächsten Bild. Gehaltene Tasten (Laufen, Schub) wirken sofort weiter. */
let swallow = false;
bus.on('pause', (paused) => { if (!paused) swallow = true; });
const swallowed = (a) => swallow && !a.whilePaused;

const typing = (e) => /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '');
const NO_DEFAULT = new Set(['Space', 'Tab', 'F3', 'F4', 'F6', 'F7', 'F8', 'F9', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export function initInput(cv) {
  canvas = cv;
  loadBindings();
  navigator.keyboard?.getLayoutMap?.().then((m) => (layout = m)).catch(() => {});
  addEventListener('keydown', (e) => {
    if (capture) { e.preventDefault(); finishCapture(e.code === 'Escape' ? null : e.code, 'kb'); return; }
    if (typing(e)) return;
    device.last = 'kb';
    if (!e.repeat) { keysDown.add(e.code); fresh.add(e.code); }
    if (NO_DEFAULT.has(e.code) && !menuFocus(e)) e.preventDefault();
  });
  addEventListener('keyup', (e) => keysDown.delete(e.code));
  addEventListener('blur', () => keysDown.clear());
  addEventListener('mousemove', (e) => { if (locked()) { mdx += e.movementX; mdy += e.movementY; device.last = 'kb'; } });
  addEventListener('mousedown', (e) => {
    if (capture && capture.dev === 'kb' && performance.now() - capture.t > 150) { e.preventDefault(); finishCapture('Mouse' + e.button, 'kb'); return; }
    if (locked()) { keysDown.add('Mouse' + e.button); fresh.add('Mouse' + e.button); }
  });
  addEventListener('mouseup', (e) => keysDown.delete('Mouse' + e.button));
  addEventListener('wheel', (e) => {
    const code = e.deltaY < 0 ? 'WheelUp' : 'WheelDown';
    if (capture && capture.dev === 'kb') { finishCapture(code, 'kb'); return; }
    if (locked()) { fresh.add(code); wheelCount[code] = (wheelCount[code] || 0) + 1; }
  }, { passive: true });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
}
// Tasten wie Leertaste in Menüs nicht abfangen (Knöpfe sollen klickbar bleiben)
const menuFocus = (e) => !!(e.target && e.target.closest && e.target.closest('.screen'));
const wheelCount = {};

/* Gamepad abfragen (einmal pro Bild) */
function pollPad() {
  padPrev = padNow; axesPrev = axes;
  const list = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  pad = list.find((p) => p.mapping === 'standard') || list[0] || null;
  if (!pad) { padNow = []; axes = [0, 0, 0, 0]; return; }
  // Sony: Hersteller-Nummer 054c oder Name; „Wireless Controller“ allein heisst auch der Xbox-Controller
  device.style = !/xbox|045e/i.test(pad.id) && /054c|playstation|dualsense|dualshock|wireless controller/i.test(pad.id) ? 'ps' : 'xbox';
  padNow = pad.buttons.map((b) => b.value > 0.35 || b.pressed ? Math.max(b.value, 0.5) : 0);
  axes = [0, 1, 2, 3].map((i) => {
    const v = pad.axes[i] || 0, a = Math.abs(v);
    return a < DEAD ? 0 : Math.sign(v) * (a - DEAD) / (1 - DEAD);
  });
  if (padNow.some((v) => v > 0) || axes.some((v) => Math.abs(v) > 0.3)) device.last = 'pad';
}

/* Wert einer Gamepad-Belegung 0..1 (now = aktuelles Bild, sonst vorheriges) */
function padValue(code, now = true) {
  if (!code) return 0;
  if (code[0] === 'B') { const i = +code.slice(1); return (now ? padNow : padPrev)[i] || 0; }
  const i = +code[1], dir = code[2] === '-' ? -1 : 1;
  return Math.max(0, (now ? axes : axesPrev)[i] * dir);
}

/* ---------- Belegungen ---------- */
const bind = new Map();         // id → { keys: [...], pad }
function loadBindings() {
  const s = cfg();
  for (const a of ACTIONS) {
    const d = DEFAULTS.get(a.id), k = s.keys[a.id], p = s.pad[a.id];
    bind.set(a.id, { keys: Array.isArray(k) ? [...k] : [...d.keys], pad: p !== undefined ? p : d.pad });
  }
}
function cfg() {
  const st = settings();
  st.input = st.input || {};
  const c = st.input;
  c.keys = c.keys || {}; c.pad = c.pad || {};
  if (c.sens == null) c.sens = 1;
  if (c.padSens == null) c.padSens = 1;
  if (c.invertY == null) c.invertY = false;
  if (c.rumble == null) c.rumble = true;
  return c;
}
export const inputSettings = () => cfg();
export function setInputSetting(k, v) { cfg()[k] = v; saveSettings(); }
export const bindingOf = (id) => bind.get(id);

const statesMeet = (a, b) => a.states.includes('*') || b.states.includes('*') || a.states.some((s) => b.states.includes(s));

/* Neu belegen. Hat eine andere Aktion in einem gemeinsamen Zustand die Taste schon, bekommt sie die alte Taste
   dieser Aktion (Tausch) – aber nur, wenn das bei ihr keinen neuen Konflikt macht. Sonst bleibt sie ohne Taste
   und wird in den Einstellungen markiert (nie still doppelt belegt).
   Rückgabe: { other, lost } oder null. */
const uses = (o, code, dev) => (dev === 'kb' ? bind.get(o.id).keys.includes(code) : bind.get(o.id).pad === code);
function usedBy(code, dev, a, except) {
  return ACTIONS.find((o) => o !== a && o !== except && statesMeet(a, o) && uses(o, code, dev));
}
export function rebind(id, dev, code) {
  const a = byId.get(id), b = bind.get(id);
  if (!a || code === 'Escape') return null;
  const others = ACTIONS.filter((o) => o !== a && statesMeet(a, o) && uses(o, code, dev));
  const give = dev === 'kb' ? b.keys.find((k) => k !== a.fixedKey && k !== code) || null : b.pad;
  if (dev === 'kb') b.keys = a.fixedKey ? [a.fixedKey, code] : [code]; else b.pad = code;
  let lost = null;
  for (const o of others) {
    const ob = bind.get(o.id);
    if (dev === 'kb') {
      ob.keys = ob.keys.filter((k) => k !== code);
      if (give && !usedBy(give, 'kb', o)) ob.keys.push(give);
      if (o.fixedKey && !ob.keys.includes(o.fixedKey)) ob.keys.unshift(o.fixedKey);
      if (!ob.keys.length) lost = o;
    } else {
      ob.pad = give && !usedBy(give, 'pad', o) ? give : null;
      if (!ob.pad) lost = o;
    }
  }
  storeBindings();
  return others.length ? { other: lost || others[0], lost: !!lost } : null;
}
export function clearPad(id) { bind.get(id).pad = null; storeBindings(); }
export function resetBindings() {
  const c = cfg();
  c.keys = {}; c.pad = {}; c.sens = 1; c.padSens = 1; c.invertY = false; c.rumble = true;
  saveSettings(); loadBindings();
}
function storeBindings() {
  const c = cfg();
  c.keys = {}; c.pad = {};
  for (const a of ACTIONS) {
    const b = bind.get(a.id), d = DEFAULTS.get(a.id);
    if (b.keys.join() !== d.keys.join()) c.keys[a.id] = [...b.keys];
    if (b.pad !== d.pad) c.pad[a.id] = b.pad;
  }
  saveSettings();
}

/* Prüft, ob in einem Zustand eine Taste oder ein Knopf zwei Aktionen auslöst (für Tests und Entwicklung) */
export function findConflicts() {
  const out = [];
  for (let i = 0; i < ACTIONS.length; i++) for (let j = i + 1; j < ACTIONS.length; j++) {
    const a = ACTIONS[i], b = ACTIONS[j];
    if (!statesMeet(a, b)) continue;
    const ba = bind.get(a.id), bb = bind.get(b.id);
    for (const k of ba.keys) if (bb.keys.includes(k)) out.push(`${k}: ${a.id} + ${b.id}`);
    if (ba.pad && ba.pad === bb.pad) out.push(`${ba.pad}: ${a.id} + ${b.id}`);
  }
  return out;
}

/* ---------- Abfragen für das Spiel ---------- */
function active(a) {
  if (blocked || capture) return false;
  if (game.paused && !a.whilePaused) return false;
  return a.states.includes('*') || a.states.includes(game.state);
}
export function value(id) {
  const a = byId.get(id);
  if (!a || !active(a)) return 0;
  const b = bind.get(id);
  for (const k of b.keys) if (keysDown.has(k)) return 1;
  return padValue(b.pad);
}
export const held = (id) => value(id) > 0.3;
export function hit(id) {
  const a = byId.get(id);
  return !!a && active(a) && !swallowed(a) && hitRaw(a);
}
/* Zifferntaste 1–9 in diesem Bild gedrückt? (Gesprächsrad) 0 = keine */
export function digitHit() {
  if (blocked || capture || game.paused || swallow) return 0;
  for (let i = 1; i < 10; i++) if (fresh.has('Digit' + i) || fresh.has('Numpad' + i)) return i;
  return 0;
}
export const axis = (neg, pos) => value(pos) - value(neg);

/* Doppeltipp: zweimal innerhalb von 0,35 s */
const lastHit = {};
const twiceNow = new Set();
export const twice = (id) => twiceNow.has(id);

/* Mausrad-Schritte für eine Aktion (Rad zählt einzeln, Knöpfe einmal pro Druck) */
export function steps(id) {
  const a = byId.get(id);
  if (!a || !active(a)) return 0;
  let n = 0;
  for (const k of bind.get(id).keys) n += k.startsWith('Wheel') ? (wheelCount[k] || 0) : fresh.has(k) ? 1 : 0;
  if (padValue(bind.get(id).pad) > 0.5) n += 0.12;       // gehalten: gleichmässig zoomen
  return n;
}

/* Blick: Maus (Pixel) + rechter Stick, beides in „Maus-Pixeln“ für dieses Bild */
export function look(dt) {
  if (blocked || capture || game.paused) return { dx: 0, dy: 0 };
  const c = cfg(), inv = c.invertY ? -1 : 1;
  const k = 900 * dt * c.padSens;
  return { dx: mdx * c.sens + axes[2] * k, dy: (mdy * c.sens + axes[3] * k * 0.75) * inv };
}

/* Am Bildanfang aufrufen */
export function pollInput() {
  pollPad();
  twiceNow.clear();
  const t = performance.now();
  for (const a of ACTIONS) {
    if (swallowed(a) || !hitRaw(a)) continue;
    if (lastHit[a.id] && t - lastHit[a.id] < 350) { twiceNow.add(a.id); lastHit[a.id] = 0; } else lastHit[a.id] = t;
  }
  if (capture && capture.dev === 'pad') {
    for (let i = 0; i < padNow.length; i++) if (padNow[i] > 0.5 && !(padPrev[i] > 0.5)) { finishCapture('B' + i, 'pad'); return; }
    for (let i = 0; i < 4; i++) if (Math.abs(axes[i]) > 0.7) { finishCapture('A' + i + (axes[i] < 0 ? '-' : '+'), 'pad'); return; }
  }
}
function hitRaw(a) {
  const b = bind.get(a.id);
  for (const k of b.keys) if (fresh.has(k)) return true;
  return !!b.pad && padValue(b.pad) > 0.5 && padValue(b.pad, false) <= 0.5;
}

export function endFrame() {
  fresh.clear(); mdx = 0; mdy = 0; swallow = false;
  for (const k in wheelCount) delete wheelCount[k];
}

/* Spiel-Eingaben sperren (z. B. solange ein Einstellungs-Fenster offen ist) */
export function setInputBlocked(v) { blocked = v; if (v) keysDown.clear(); }

/* ---------- Umbelegen: nächste Taste / nächsten Knopf abwarten ---------- */
export function captureNext(dev, cb) { capture = { dev, cb, t: performance.now() }; }
export function cancelCapture() { capture = null; }
export const capturing = () => !!capture;
function finishCapture(code, dev) {
  const c = capture;
  if (!c || c.dev !== dev && code) return;
  capture = null;
  keysDown.clear(); fresh.clear();
  c.cb(code);
}

/* ---------- Vibration ---------- */
export function rumble(strong = 0.5, weak = 0.5, ms = 120) {
  if (!cfg().rumble || !pad || device.last !== 'pad') return;
  try { pad.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }); } catch (_) { /* kein Motor */ }
}

/* ---------- Anzeigenamen ---------- */
let layout = null;
const KEY_NAMES = {
  Space: 'Leertaste', ShiftLeft: 'Shift', ShiftRight: 'Shift rechts', ControlLeft: 'Strg', ControlRight: 'Strg rechts',
  AltLeft: 'Alt', AltRight: 'Alt Gr', Escape: 'Esc', Tab: 'Tab', Enter: 'Enter', Backspace: '⌫', CapsLock: 'Feststell',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Mouse0: 'Linke Maustaste', Mouse1: 'Mittlere Maustaste', Mouse2: 'Rechte Maustaste', Mouse3: 'Maustaste 4', Mouse4: 'Maustaste 5',
  WheelUp: 'Mausrad ↑', WheelDown: 'Mausrad ↓',
};
const PAD_NAMES = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'Steuerkreuz ↑', 'Steuerkreuz ↓', 'Steuerkreuz ←', 'Steuerkreuz →', 'Xbox'],
  ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', 'Steuerkreuz ↑', 'Steuerkreuz ↓', 'Steuerkreuz ←', 'Steuerkreuz →', 'PS'],
};
const AXIS_NAMES = { 'A0-': 'Linker Stick ←', 'A0+': 'Linker Stick →', 'A1-': 'Linker Stick ↑', 'A1+': 'Linker Stick ↓', 'A2-': 'Rechter Stick ←', 'A2+': 'Rechter Stick →', 'A3-': 'Rechter Stick ↑', 'A3+': 'Rechter Stick ↓' };

export function keyName(code) {
  if (!code) return '–';
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  if (layout && layout.get(code)) return layout.get(code).toUpperCase();
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}
export function padName(code, style = device.style) {
  if (!code) return '–';
  if (code[0] === 'A') return AXIS_NAMES[code] || code;
  return PAD_NAMES[style][+code.slice(1)] || code;
}
/* Kurzname für Hinweise: erste Taste bzw. Gamepad-Knopf, je nach zuletzt benutztem Gerät */
export function label(id) {
  const b = bind.get(id);
  if (!b) return '?';
  if (device.last === 'pad' && b.pad) return padName(b.pad);
  const k = b.keys.find((x) => x !== 'Escape' || id === 'pause') || b.keys[0];
  return keyName(k);
}

/* ---------- Mauszeiger ---------- */
export const locked = () => document.pointerLockElement === canvas;
export function lockPointer() {
  if (!canvas || locked()) return;
  try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (_) { /* Browser lehnt ab */ }
}
export function unlockPointer() { if (locked()) document.exitPointerLock(); }

/* Testzeile für die F3-Anzeige: welches Gamepad erkannt ist und was gerade gedrückt wird */
export function padDebug() {
  if (!pad) return 'Gamepad: keins erkannt (einmal einen Knopf drücken)';
  const btn = padNow.map((v, i) => (v > 0 ? padName('B' + i) : null)).filter(Boolean);
  const ax = axes.map((v) => v.toFixed(2)).join(' ');
  return `Gamepad: ${pad.id.slice(0, 48)} · ${device.style === 'ps' ? 'PlayStation' : 'Xbox'} · ${pad.mapping || 'ohne Standard-Belegung'}
` +
    `  Knöpfe: ${btn.join(', ') || '–'} · Sticks ${ax} · Vibration ${pad.vibrationActuator ? 'ja' : 'nein'}`;
}

/* Rohzugriff für die Menü-Navigation mit dem Gamepad */
export const padPressed = (i) => (padNow[i] || 0) > 0.5 && !((padPrev[i] || 0) > 0.5);
export const padAxes = () => axes;
export const hasPad = () => !!pad;
