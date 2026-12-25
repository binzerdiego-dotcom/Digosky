/* Zentraler Spielzustand als Zustandsmaschine.
   Genau ein Zustand ist aktiv. Jeder Zustand meldet sich mit enter/exit/fixed/frame an.
   Zustände: menu, foot (zu Fuss), vehicle (Fahrzeug), ship (Schiff fliegen), station,
   map (Karte), hyper (Hyperraum), dialog (Gespräch mit einer Person, das Spiel läuft weiter), hail (Funkgespräch im Flug). Pause ist kein eigener Zustand, sondern ein Schalter,
   damit nach der Pause genau dort weitergemacht wird. */
import { bus } from './bus.js';

export const STATES = ['menu', 'foot', 'build', 'vehicle', 'ship', 'station', 'map', 'hyper', 'dialog', 'hail'];

const defs = {};
export const game = {
  state: null,     // wird beim Start auf 'menu' gesetzt
  prev: null,
  paused: false,
  time: 0,        // Spielzeit in Sekunden (läuft nur ausserhalb von Menü und Pause)
};

/* Zustand anmelden: { enter(data, from), exit(to), fixed(dt), frame(dt, alpha) } – alles optional */
export function defineState(name, def) {
  if (!STATES.includes(name)) throw new Error('Unbekannter Zustand: ' + name);
  defs[name] = def;
}

export function setState(name, data) {
  if (!STATES.includes(name)) throw new Error('Unbekannter Zustand: ' + name);
  const from = game.state;
  if (from === name) return;
  if (from) defs[from]?.exit?.(name);
  game.prev = from;
  game.state = name;
  defs[name]?.enter?.(data, from);
  bus.emit('state', { from, to: name });
}

export function setPaused(p) {
  p = !!p;
  if (game.paused === p) return;
  game.paused = p;
  bus.emit('pause', p);
}

export const inGame = () => !!game.state && game.state !== 'menu';

/* Wird von der Spielschleife aufgerufen */
export function stateFixed(dt) {
  if (game.paused || !inGame()) return;
  game.time += dt;
  defs[game.state]?.fixed?.(dt);
}
export function stateFrame(dt, alpha) {
  defs[game.state]?.frame?.(game.paused ? 0 : dt, alpha);
}
