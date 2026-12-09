/* Inventar (Prompt 07c): wie viel die Spielerin / der Spieler von jedem Rohstoff hat.
   Gehört zur Welt (gespeichert in den Daten der Welt als inv: { rohstoff: anzahl }).
   Meldet Änderungen über den Ereignis-Bus ('inventory'). Gezeigt wird es in js/ui/inventory.js. */
import { bus } from '../core/bus.js';
import { RESOURCES } from '../world/resources.js';

let items = {};

export function addItem(id, n = 1) {
  if (!RESOURCES[id] || n <= 0) return 0;
  items[id] = (items[id] || 0) + n;
  bus.emit('inventory', { id, n, total: items[id] });
  return items[id];
}
export const count = (id) => items[id] || 0;
/* Kosten { rohstoff: anzahl } abziehen, nur wenn alles reicht. Gibt true zurück, wenn bezahlt wurde. */
export function takeItems(cost) {
  if (!Object.entries(cost).every(([id, n]) => count(id) >= n)) return false;
  for (const [id, n] of Object.entries(cost)) { items[id] -= n; if (items[id] <= 0) delete items[id]; }
  bus.emit('inventory', null);
  return true;
}
export const allItems = () => ({ ...items });
export const totalCount = () => Object.values(items).reduce((a, b) => a + b, 0);

export const serializeInventory = () => ({ ...items });
export function restoreInventory(data) {
  items = {};
  if (data && typeof data === 'object') for (const [k, v] of Object.entries(data)) if (RESOURCES[k] && v > 0) items[k] = Math.floor(v);
  bus.emit('inventory', null);
}
