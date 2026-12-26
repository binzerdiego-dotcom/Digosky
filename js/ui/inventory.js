/* Inventar-Fenster und Aufsammel-Meldungen (Prompt 07c).
   - Fenster „Inventar“ (Tab / Y): Rohstoffe nach Gruppen als Kacheln mit eigenem Symbol und Anzahl.
   - Meldungen rechts am Rand: „+3 Eisenerz“ mit Symbol, gleiche Rohstoffe werden zusammengezählt.
   Symbole sind eigene kleine SVG-Zeichnungen je Art (Fels, Erz, Kristall, Tropfen …) in der Farbe des Rohstoffs. */
import { bus } from '../core/bus.js';
import { bindingOf } from '../core/input.js';
import { RESOURCES, GROUPS } from '../world/resources.js';
import { allItems, totalCount } from '../player/inventory.js';
import { openScreen, closeScreen } from './screens.js';

const $ = (id) => document.getElementById(id);

/* ---------- Symbole ---------- */
const SHAPES = {
  rock: '<path d="M7 25c-2.6-.4-3.8-3-2.6-5.4l3-6.2c.8-1.6 2.3-2.6 4-2.8l4.6-.4c1.4-.1 2.8.4 3.8 1.4l5.2 5.2c1.5 1.5 1.7 3.9.5 5.6l-.9 1.3c-.8 1.2-2.1 1.9-3.5 1.9z" fill="url(#G)"/><path d="M9 14.5l4.2-1.6 3 1.2" fill="none" stroke="H" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>',
  ore: '<path d="M6.5 25.5c-2.4-.5-3.5-3-2.3-5.2l3.2-6.4c.8-1.6 2.4-2.6 4.1-2.7l4.4-.3c1.4-.1 2.8.4 3.8 1.4l5 5.1c1.5 1.5 1.7 3.9.5 5.6l-.8 1.2c-.8 1.2-2.1 1.9-3.5 1.9z" fill="url(#G)"/><circle cx="12" cy="18" r="2.4" fill="H"/><circle cx="18.5" cy="15.5" r="1.7" fill="H"/><circle cx="17" cy="21.5" r="1.4" fill="H"/><circle cx="11.4" cy="17.4" r=".8" fill="#fff" opacity=".8"/>',
  crystal: '<path d="M16 3.5l4.6 6v14l-4.6 5-4.6-5v-14z" fill="url(#G)"/><path d="M16 3.5v25M11.4 9.5l4.6 3 4.6-3" fill="none" stroke="H" stroke-width="1.1" opacity=".8"/><path d="M8 13l2.4 2.6v8L8 26l-2.4-2.4v-8z" fill="url(#G)" opacity=".85"/>',
  gem: '<path d="M9.5 8h13l4.5 6-11 13-11-13z" fill="url(#G)"/><path d="M5 14h22M9.5 8l3 6 3.5 13M22.5 8l-3 6-3.5 13M12.5 14l3.5-6 3.5 6" fill="none" stroke="H" stroke-width="1.1" stroke-linejoin="round" opacity=".85"/>',
  grains: '<circle cx="10" cy="20" r="4.2" fill="url(#G)"/><circle cx="18.5" cy="21.5" r="4.6" fill="url(#G)"/><circle cx="15" cy="13.5" r="4" fill="url(#G)"/><circle cx="22.5" cy="14" r="2.6" fill="url(#G)"/><circle cx="13.6" cy="12.2" r="1.1" fill="H"/><circle cx="17" cy="20" r="1.2" fill="H"/>',
  shard: '<path d="M14 3.5l8.5 9.5-3.5 14.5-9-3.5-3-9z" fill="url(#G)"/><path d="M14 3.5l-1 11 6 12.5M13 14.5l-5.9.1M13 14.5l9.5-1.5" fill="none" stroke="H" stroke-width="1.1" opacity=".75"/>',
  ice: '<path d="M16 4l9.5 5.5v11L16 26l-9.5-5.5v-11z" fill="url(#G)"/><path d="M16 4v22M6.5 9.5l19 11M25.5 9.5l-19 11" stroke="H" stroke-width="1.1" opacity=".7"/>',
  log: '<rect x="4" y="11" width="22" height="10" rx="5" fill="url(#G)"/><ellipse cx="25" cy="16" rx="3.6" ry="5" fill="H"/><ellipse cx="25" cy="16" rx="1.7" ry="2.5" fill="none" stroke="#000" stroke-opacity=".25" stroke-width=".9"/><path d="M8 14h9M10 18h7" stroke="#000" stroke-opacity=".2" stroke-width="1.1" stroke-linecap="round"/>',
  drop: '<path d="M16 4c4.8 6.2 8 10.6 8 14.6a8 8 0 0 1-16 0C8 14.6 11.2 10.2 16 4z" fill="url(#G)"/><path d="M12.4 18.4c0 2.4 1.4 4 3.4 4.6" fill="none" stroke="H" stroke-width="1.6" stroke-linecap="round"/>',
  leaf: '<path d="M6 26C6 13 13 6 26 6c0 13-7 20-20 20z" fill="url(#G)"/><path d="M6 26L20 12M11 21h5M14.5 17.5V13" fill="none" stroke="H" stroke-width="1.2" stroke-linecap="round" opacity=".8"/>',
  berry: '<circle cx="11" cy="19" r="5.2" fill="url(#G)"/><circle cx="20.5" cy="20" r="5" fill="url(#G)"/><circle cx="16" cy="12.5" r="4.8" fill="url(#G)"/><path d="M16 7.6c0-2 1.4-3.4 3.6-3.6" fill="none" stroke="#5d8a2c" stroke-width="1.6" stroke-linecap="round"/><circle cx="9.3" cy="17.4" r="1.2" fill="H"/><circle cx="14.4" cy="10.8" r="1.1" fill="H"/><circle cx="18.8" cy="18.3" r="1.1" fill="H"/>',
  gas: '<rect x="9" y="8" width="14" height="19" rx="6" fill="url(#G)"/><rect x="13" y="4" width="6" height="5" rx="1.5" fill="H"/><path d="M12.5 14.5c1.6-1.4 3.6-1.4 5.2 0s3.6 1.4 1.8 0M12.5 19.5c1.6-1.4 3.6-1.4 5.2 0" fill="none" stroke="H" stroke-width="1.4" stroke-linecap="round" opacity=".85"/>',
  // Waren aus den Fabriken (Prompt 17b)
  bar: '<path d="M8.5 11.5h9.8l2 5.5H6.3z" fill="H" opacity=".95"/><path d="M6.3 17h14l-1.6 6H4.2z" fill="url(#G)"/><path d="M18.3 11.5l6.4 2.4 2.8 5.6-7.2-2.5z" fill="url(#G)" opacity=".75"/><path d="M20.3 17l7.2 2.5-1.9 5.6-6.9-2.1z" fill="url(#G)" opacity=".6"/><path d="M8 19h9" stroke="H" stroke-width="1.2" stroke-linecap="round" opacity=".7"/>',
  pane: '<path d="M9 5.5l14-1.6v21L9 28z" fill="url(#G)" opacity=".85"/><path d="M6 8l14-1.6" fill="none" stroke="H" stroke-width="1.2" opacity=".6"/><path d="M12.5 19.5l7-9.5M13 23.5l7.5-9.8" stroke="H" stroke-width="1.8" stroke-linecap="round" opacity=".9"/><path d="M9 5.5l14-1.6v21L9 28z" fill="none" stroke="H" stroke-width="1" opacity=".8"/>',
  can: '<path d="M8 11.5c0-2 1.4-3.5 3.4-3.5h9.2c2 0 3.4 1.5 3.4 3.5v13c0 1.7-1.2 3-3 3H11c-1.8 0-3-1.3-3-3z" fill="url(#G)"/><path d="M12 8V5.5c0-.8.6-1.5 1.5-1.5h5c.9 0 1.5.7 1.5 1.5V8" fill="none" stroke="H" stroke-width="1.8"/><path d="M12 13.5l8 8M20 13.5l-8 8" stroke="H" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>',
  gear: '<path d="M14.3 4h3.4l.7 3.2 2.3 1 2.8-1.8 2.4 2.4-1.8 2.8 1 2.3 3.2.7V18l-3.2.7-1 2.3 1.8 2.8-2.4 2.4-2.8-1.8-2.3 1-.7 3.2h-3.4l-.7-3.2-2.3-1-2.8 1.8-2.4-2.4 1.8-2.8-1-2.3L3.7 18v-3.4l3.2-.7 1-2.3-1.8-2.8 2.4-2.4 2.8 1.8 2.3-1z" fill="url(#G)"/><circle cx="16" cy="16.3" r="4.6" fill="#1b2733" opacity=".75"/><circle cx="16" cy="16.3" r="4.6" fill="none" stroke="H" stroke-width="1.2"/>',
  chip: '<path d="M11 4v4M16 4v4M21 4v4M11 24v4M16 24v4M21 24v4M4 11h4M4 16h4M4 21h4M24 11h4M24 16h4M24 21h4" stroke="H" stroke-width="1.7" stroke-linecap="round"/><rect x="7" y="7" width="18" height="18" rx="3" fill="url(#G)"/><rect x="11.5" y="11.5" width="9" height="9" rx="1.6" fill="#16302a"/><circle cx="14.2" cy="14.2" r="1" fill="H"/>',
  box: '<path d="M4.5 11L16 6l11.5 5v11.5L16 28 4.5 22.5z" fill="url(#G)"/><path d="M4.5 11L16 16l11.5-5M16 16v12" fill="none" stroke="#000" stroke-opacity=".28" stroke-width="1.2"/><path d="M10 8.6l11.6 5.1v4.6" fill="none" stroke="H" stroke-width="2.2" opacity=".85"/>',
  jewel: '<circle cx="16" cy="20" r="7.6" fill="none" stroke="url(#G)" stroke-width="3.2"/><path d="M12.4 4h7.2l3 3.6L16 14 9.4 7.6z" fill="H"/><path d="M9.4 7.6h13.2M12.4 4l1.8 3.6L16 14l1.8-6.4L19.6 4" fill="none" stroke="#4a90a8" stroke-width=".9" opacity=".8"/>',
  hull: '<path d="M16 3.5c4.4 3.4 6.6 8 6.6 13.2l-1.3 6.8H10.7l-1.3-6.8C9.4 11.5 11.6 6.9 16 3.5z" fill="url(#G)"/><path d="M9.4 16.5L4.5 22.5v4.5l6.5-3M22.6 16.5l4.9 6v4.5l-6.5-3" fill="H"/><circle cx="16" cy="13.5" r="2.8" fill="#2c4a66" stroke="H" stroke-width="1.2"/><path d="M13 26.5h6" stroke="H" stroke-width="2.2" stroke-linecap="round"/>',
  lens: '<circle cx="16" cy="16" r="11.5" fill="none" stroke="#5c6670" stroke-width="2.6"/><circle cx="16" cy="16" r="9.6" fill="url(#G)" opacity=".92"/><path d="M9.6 14.5c.7-2.9 2.7-4.7 5.4-5.2" fill="none" stroke="H" stroke-width="2" stroke-linecap="round"/><ellipse cx="19.5" cy="20" rx="3" ry="1.8" fill="H" opacity=".45" transform="rotate(-38 19.5 20)"/>',
  cell: '<rect x="9" y="6.5" width="14" height="21" rx="4" fill="#26303c"/><rect x="12.5" y="3.5" width="7" height="4" rx="1.3" fill="#7a858f"/><rect x="11.5" y="10" width="9" height="14" rx="2.5" fill="url(#G)"/><path d="M17.4 11.5l-3.6 5.7h2.7l-1 4.3 3.5-5.7h-2.6z" fill="H"/>',
  // Ernte und Speisen (Prompt 17c)
  ear: '<path d="M16 29V13" stroke="url(#G)" stroke-width="1.8" stroke-linecap="round"/><path d="M16 24c-3.5-.4-6-2.4-7.2-5.8 3.8 0 6.4 2 7.2 5.8zM16 24c3.500-.4 6-2.4 7.2-5.8-3.8 0-6.4 2-7.2 5.8z" fill="#7f9a3c"/><g fill="url(#G)"><path d="M16 9.500c-2-1.600-2.500-3.900-1.300-6.400L16 1.500l1.300 1.600c1.200 2.500.7 4.800-1.300 6.400z"/><path d="M15.400 13.200c-3 0-4.800-1.600-5.200-4.600 3-.1 4.900 1.500 5.200 4.600zM16.600 13.200c3 0 4.800-1.600 5.200-4.600-3-.1-4.900 1.500-5.200 4.600z"/><path d="M15.400 17.600c-3 0-4.800-1.600-5.200-4.600 3-.1 4.900 1.500 5.200 4.600zM16.600 17.600c3 0 4.800-1.600 5.200-4.600-3-.1-4.900 1.500-5.200 4.600z"/></g><path d="M11.500 9.800c1.500.4 2.600 1.300 3.200 2.600M20.500 9.800c-1.500.4-2.600 1.300-3.200 2.600" fill="none" stroke="H" stroke-width="1" stroke-linecap="round" opacity=".9"/>',
  melon: '<ellipse cx="15.500" cy="18" rx="11.500" ry="9.500" fill="url(#G)"/><path d="M15.500 8.500c-5 4-5 15 0 19M15.500 8.500c5 4 5 15 0 19M8.800 10.600c-4.600 4.400-4.600 10.400 0 14.800M22.200 10.600c4.600 4.400 4.600 10.400 0 14.800" fill="none" stroke="H" stroke-width="1.900" opacity=".8"/><path d="M15.500 8.800c0-2.600 1.200-4.300 3.600-5" fill="none" stroke="#6b8a3a" stroke-width="2" stroke-linecap="round"/><path d="M18.500 5.500c2.800-1.600 5.600-1.200 7.500 1-2.700 1.500-5.300 1.200-7.500-1z" fill="#6b9a4a"/>',
  bloom: '<g fill="url(#G)"><path d="M16 17C11.500 13.500 11 8 13.500 3.500 17 6 18.500 11.500 16 17z"/><path d="M16 17c.5-5.700 4.500-9.500 9.700-10C26 12.200 22 16.500 16 17z"/><path d="M16 17C15.500 11.300 11.500 7.500 6.300 7 6 12.200 10 16.500 16 17z"/><path d="M16 17c5.200-2 10.200-.2 12 4-4.500 2.400-9.700 1-12-4zM16 17c-5.200-2-10.200-.2-12 4 4.500 2.400 9.700 1 12-4z"/></g><path d="M16 17c.4-3.500-.3-6.800-1.800-9.500M16 17c1.700-3.300 4-5.600 7-7" fill="none" stroke="H" stroke-width="1" opacity=".7"/><path d="M16 17l-2.600-6M16 17l.6-6.800M16 17l4-4.900" stroke="#ff9a2c" stroke-width="1.700" stroke-linecap="round"/><path d="M16 17v11.500" stroke="#6f9c58" stroke-width="1.900" stroke-linecap="round"/>',
  jar: '<path d="M8.500 11h15c1.200 1.400 1.800 3 1.800 4.700v9c0 1.900-1.500 3.300-3.300 3.300H10c-1.800 0-3.300-1.400-3.300-3.300v-9c0-1.700.6-3.300 1.800-4.700z" fill="url(#G)"/><rect x="8" y="5" width="16" height="6" rx="1.800" fill="H"/><path d="M8 8h16" stroke="#000" stroke-opacity=".2" stroke-width="1"/><rect x="9" y="15.500" width="14" height="8" rx="1.500" fill="#fff" opacity=".85"/><path d="M12 21.500c0-2.500 1.500-4 4.500-4.200-.2 2.800-1.700 4.200-4.500 4.200z" fill="#7a9a3a"/><circle cx="18.700" cy="20.300" r="1.500" fill="#b5243a"/>',
  tin: '<ellipse cx="16" cy="22" rx="12" ry="5" fill="url(#G)"/><path d="M4 16.500v5.500c0 2.800 5.400 5 12 5s12-2.200 12-5v-5.500z" fill="url(#G)"/><ellipse cx="16" cy="16" rx="12" ry="5" fill="H"/><ellipse cx="16" cy="16" rx="9.200" ry="3.600" fill="#2b2036"/><circle cx="12" cy="15.300" r="2.200" fill="#7f53d6"/><circle cx="17" cy="16.600" r="2.200" fill="#4fd0b6"/><circle cx="20.800" cy="14.900" r="1.900" fill="#ffb347"/><circle cx="15.700" cy="13.600" r="1.600" fill="#e8e0f4"/><path d="M10 6.500l1.200 2.400 2.600.4-1.900 1.800.5 2.600M22 4l.9 1.800 2 .3-1.500 1.400.4 2" fill="none" stroke="H" stroke-width="1.300" stroke-linecap="round" stroke-linejoin="round" opacity=".7"/>',
  spore: '<circle cx="16" cy="16" r="6.5" fill="url(#G)"/><g fill="H"><circle cx="16" cy="5" r="1.8"/><circle cx="26.5" cy="14" r="1.6"/><circle cx="23" cy="25" r="1.8"/><circle cx="8" cy="24.5" r="1.5"/><circle cx="6" cy="12" r="1.7"/></g><circle cx="14" cy="14" r="1.6" fill="#fff" opacity=".7"/>',
};
let iconNo = 0;
export function resourceIcon(id, size = 34) {
  const R = RESOURCES[id];
  if (!R) return '';
  const g = 'ig' + (iconNo++);
  const body = (SHAPES[R.icon] || SHAPES.rock).replace(/url\(#G\)/g, `url(#${g})`).replace(/"H"/g, `"${R.hi}"`);
  return `<svg class="res-ico" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${R.hi}"/><stop offset=".45" stop-color="${R.color}"/><stop offset="1" stop-color="${R.color}" stop-opacity=".85"/></linearGradient></defs>${body}</svg>`;
}

/* ---------- Fenster ---------- */
const screen = $('inventory');
let onCloseFn = null;
function render() {
  const items = allItems(), n = totalCount();
  $('inv-sum').textContent = n ? `${Object.keys(items).length} Rohstoffe · ${n} Stück` : 'Noch leer';
  let html = '';
  for (const grp of GROUPS) {
    const ids = Object.keys(RESOURCES).filter((k) => RESOURCES[k].group === grp && items[k]);
    if (!ids.length) continue;
    html += `<h3>${grp}</h3><div class="inv-grid">` + ids.map((k) =>
      `<div class="inv-slot" title="${RESOURCES[k].name}">${resourceIcon(k, 40)}<span class="inv-name">${RESOURCES[k].name}</span><b class="inv-n">${items[k]}</b></div>`).join('') + '</div>';
  }
  $('inv-list').innerHTML = html || `<p class="inv-empty">Halte <kbd>${screen.dataset.key || 'Linke Maustaste'}</kbd> vor Gestein oder Pflanzen, um Rohstoffe abzubauen.</p>`;
}
export function openInventory(mineKey, onClose) {
  screen.dataset.key = mineKey;
  onCloseFn = onClose;
  render();
  openScreen(screen, { focus: $('btn-inv-close'), onClose: () => { const f = onCloseFn; onCloseFn = null; f?.(); } });
}
export const inventoryOpen = () => !screen.hidden;
export function closeInventory() { if (!screen.hidden) closeScreen(screen); }

/* ---------- Meldungen beim Aufsammeln ---------- */
const feed = $('pickups'), rows = new Map();
function pickup(id, n, total) {
  let row = rows.get(id);
  if (!row) {
    row = { el: document.createElement('div'), n: 0, t: 0 };
    row.el.className = 'pickup glass';
    feed.prepend(row.el);
    rows.set(id, row);
    while (feed.children.length > 5) { const last = feed.lastElementChild; for (const [k, r] of rows) if (r.el === last) rows.delete(k); last.remove(); }
  }
  row.n += n; row.t = 3.2;
  row.el.innerHTML = `${resourceIcon(id, 28)}<span><b>+${row.n}</b> ${RESOURCES[id].name}</span><small>${total}</small>`;
  row.el.classList.remove('bump'); void row.el.offsetWidth; row.el.classList.add('bump');
}
export function pickupTick(dt) {
  for (const [id, r] of rows) {
    r.t -= dt;
    if (r.t < 0.4) r.el.classList.add('out');
    if (r.t <= 0) { r.el.remove(); rows.delete(id); }
  }
}

export function initInventory() {
  $('btn-inv-close').onclick = () => closeScreen(screen);
  // Die Inventar-Taste schliesst das Fenster wieder (im Fenster ist das Spiel pausiert, die Aktion „Inventar“
  // wirkt dann nicht). Gefragt wird die aktuelle Belegung, damit es auch nach dem Umbelegen stimmt.
  addEventListener('keydown', (e) => {
    if (screen.hidden || e.repeat) return;
    if (bindingOf('inventory').keys.includes(e.code)) { e.preventDefault(); closeScreen(screen); }
  });
  bus.on('inventory', (d) => {
    if (d) pickup(d.id, d.n, d.total);
    if (!screen.hidden) render();
  });
}
