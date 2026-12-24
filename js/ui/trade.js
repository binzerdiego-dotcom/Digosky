/* Handelskiste (Prompt 15): Fenster zum Verkaufen von Rohstoffen gegen Münzen.
   Jede Zeile: Symbol, Name, Vorrat, Preis je Stück und zwei Knöpfe (1 Stück, alle). Oben die eigenen Münzen.
   Verkauft wird über sell(id, n) aus main.js (zieht Rohstoffe ab, gibt Münzen und EP, Klang). */
import { RESOURCES, GROUPS, PRICE } from '../world/resources.js';
import { allItems } from '../player/inventory.js';
import { coinCount } from '../player/progress.js';
import { resourceIcon } from './inventory.js';
import { openScreen, closeScreen } from './screens.js';

const $ = (id) => document.getElementById(id);
const screen = $('trade');
let sellFn = null, onCloseFn = null;
const num = (n) => n.toLocaleString('de-CH');

function render(keepFocus = null) {
  const items = allItems();
  $('trade-coins').textContent = num(coinCount());
  const ids = GROUPS.flatMap((g) => Object.keys(RESOURCES).filter((k) => RESOURCES[k].group === g && items[k] && PRICE[k]));
  $('trade-list').innerHTML = ids.length ? ids.map((k) => `<div class="trade-row">
      ${resourceIcon(k, 34)}
      <span class="tr-name"><b>${RESOURCES[k].name}</b><small>${num(items[k])} Stück · ${PRICE[k]} <i class="coin-s"></i> je Stück</small></span>
      <button class="btn sm" data-sell="${k}" data-n="1">1 verkaufen</button>
      <button class="btn sm primary" data-sell="${k}" data-n="all">Alle · +${num(items[k] * PRICE[k])}</button>
    </div>`).join('')
    : '<p class="inv-empty">Die Kiste wartet auf Ware. Sammle Rohstoffe und komm wieder.</p>';
  if (keepFocus) ($('trade-list').querySelector(`[data-sell="${keepFocus.id}"][data-n="${keepFocus.n}"]`)
    || $('trade-list').querySelector('[data-sell]') || $('btn-trade-close')).focus({ preventScroll: true });
}

/* sell(id, n) → Münzen; onClose() wenn das Fenster zugeht */
export function openTrade(sell, onClose) {
  sellFn = sell; onCloseFn = onClose;
  render();
  openScreen(screen, { focus: $('trade-list').querySelector('[data-sell]') || $('btn-trade-close'),
    onClose: () => { const f = onCloseFn; onCloseFn = null; f?.(); } });
}
export const tradeOpen = () => !screen.hidden;

export function initTrade() {
  $('btn-trade-close').onclick = () => closeScreen(screen);
  screen.addEventListener('reshow', () => render());
  $('trade-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sell]');
    if (!b || !sellFn) return;
    const id = b.dataset.sell, have = allItems()[id] || 0, n = b.dataset.n === 'all' ? have : 1;
    if (n > 0) sellFn(id, n);
    render({ id, n: b.dataset.n });
    const c = $('trade-coins').parentElement; c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump');
  });
}
