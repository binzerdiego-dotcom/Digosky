/* Ausbau-Module für Maschinen (Prompt 17c): jede Maschine nimmt zusätzlich zu ihren Stufen je drei Module
   „Tempo“ (arbeitet schneller, braucht etwas mehr Strom) und „Ausbeute“ (mehr Ware je Durchgang) auf.
   Gespeichert je Maschine als mod: { tempo: 0..3, ertrag: 0..3 }. Eingebaut wird im Ausbau-Fenster
   (js/ui/upgrade.js, Taten in js/player/base.js), zu sehen sind sie als Modulschrank an der Maschine (js/models/modules.js). */
import { BUILDINGS, tierOf } from './buildings.js';

export const MOD_MAX = 3;
export const MODS = {
  tempo: { name: 'Tempo', add: 0.2, power: 0.15, desc: 'Arbeitet schneller, braucht etwas mehr Strom.' },
  ertrag: { name: 'Ausbeute', add: 0.15, power: 0, desc: 'Holt aus jedem Durchgang mehr heraus.' },
};
const COINS = [0.8, 1.7, 3.2];
const ITEMS = {
  tempo: [{ eisenbarren: 6, kupferbarren: 2 }, { bauteile: 6, kupferbarren: 8 }, { bauteile: 14, elektronik: 6 }],
  ertrag: [{ kupferbarren: 5, glas: 4 }, { elektronik: 5, glas: 8 }, { elektronik: 12, bauteile: 6 }],
};
export const canMod = (t) => !!BUILDINGS[t].machine;
export const modOf = (r, kind) => r.mod?.[kind] || 0;
/* Nächstes Modul einer Maschine: { lvl, level (Spieler), coins, items } oder null, wenn alle drei drin sind */
export function modCost(r, kind) {
  const n = modOf(r, kind);
  if (n >= MOD_MAX) return null;
  const T = BUILDINGS[r.t].tiers[0];
  return { lvl: n + 1, level: T.level + 1 + n * 2, coins: Math.max(20, Math.round(T.coins * COINS[n] / 10) * 10), items: ITEMS[kind][n] };
}
/* Wirkung: Faktor auf Tempo und Ausbeute, Leistung in kW */
export const speedMod = (r) => 1 + modOf(r, 'tempo') * MODS.tempo.add;
export const gainMod = (r) => 1 + modOf(r, 'ertrag') * MODS.ertrag.add;
export function powerOf(r, tier = r.tier) {
  const p = tierOf(r.t, tier).power || 0;
  return p < 0 && canMod(r.t) ? -Math.ceil(-p * (1 + modOf(r, 'tempo') * MODS.tempo.power) - 1e-6) : p;
}
export function modRestore(m) {
  const lim = (n) => Math.max(0, Math.min(MOD_MAX, Math.floor(+n || 0))), o = { tempo: lim(m?.tempo), ertrag: lim(m?.ertrag) };
  return o.tempo || o.ertrag ? { mod: o } : {};
}
