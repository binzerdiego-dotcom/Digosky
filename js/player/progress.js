/* Spieler-Level und Münzen (Prompt 15, Grundlage für Prompt 16).
   Erfahrung (EP) gibt es fürs Sammeln, Bauen, Ernten, Verkaufen und für Tutorial-Schritte; daraus folgt das Level.
   Münzen sind die Hauptwährung (verdient an der Handelskiste). Gehört zur Welt (gespeichert als prog: { xp, coins }).
   Meldet Änderungen über den Ereignis-Bus: 'progress' mit { kind: 'xp' | 'level' | 'coins', n, level? }. */
import { bus } from '../core/bus.js';

let xp = 0, coins = 0;

/* EP, die man insgesamt für ein Level braucht: Level 2 bei 250, Level 3 bei 600, Level 4 bei 1050 … */
export const xpFor = (lvl) => 250 * (lvl - 1) + 50 * (lvl - 1) * (lvl - 2);
export function levelOf(x) { let l = 1; while (x >= xpFor(l + 1)) l++; return l; }
export const level = () => levelOf(xp);
export const coinCount = () => coins;
export const xpTotal = () => xp;
/* Fortschritt im aktuellen Level: { level, have, need, k 0..1 } */
export function xpInfo() {
  const l = level(), a = xpFor(l), b = xpFor(l + 1);
  return { level: l, have: xp - a, need: b - a, k: (xp - a) / (b - a) };
}

export function addXp(n) {
  if (!(n > 0)) return;
  const before = level();
  xp += Math.round(n);
  bus.emit('progress', { kind: 'xp', n: Math.round(n) });
  const after = level();
  if (after > before) bus.emit('progress', { kind: 'level', level: after });
}
export function addCoins(n) {
  if (!(n > 0)) return;
  coins += Math.round(n);
  bus.emit('progress', { kind: 'coins', n: Math.round(n) });
}
/* Münzen ausgeben (nur wenn sie reichen) */
export function spendCoins(n) {
  if (coins < n) return false;
  coins -= n;
  bus.emit('progress', { kind: 'coins', n: -n });
  return true;
}
/* Mindestens so viele EP haben (Tutorial überspringen), ohne Level-Feier */
export function ensureXp(n) { if (xp < n) { xp = n; bus.emit('progress', { kind: 'xp', n: 0, quiet: true }); } }

export const serializeProgress = () => ({ xp, coins });
export function restoreProgress(d) {
  xp = Math.max(0, Math.floor(d?.xp || 0));
  coins = Math.max(0, Math.floor(d?.coins || 0));
  bus.emit('progress', { kind: 'reset' });
}
