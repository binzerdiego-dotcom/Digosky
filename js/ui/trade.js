/* Handelskiste (Prompt 15): Fenster zum Verkaufen von Rohstoffen gegen Münzen. Bei Händlern (Prompt 20b) kann man auch kaufen,
   und ihre Laune macht den Preis.
   Jede Zeile: Symbol, Name, Vorrat, Preis je Stück und zwei Knöpfe (1 Stück, alle). Oben die eigenen Münzen.
   Verkauft wird über sell(id, n) aus main.js (zieht Rohstoffe ab, gibt Münzen und EP, Klang). */
import { RESOURCES, GROUPS, PRICE } from '../world/resources.js';
import { allItems } from '../player/inventory.js';
import { coinCount } from '../player/progress.js';
import { resourceIcon } from './inventory.js';
import { openScreen, closeScreen } from './screens.js';

const $ = (id) => document.getElementById(id);
const screen = $('trade');
let sellFn = null, onCloseFn = null, shop = null, tab = 'sell';
const num = (n) => n.toLocaleString('de-CH');
const CRATE = { eye: 'Handelskiste', title: 'Rohstoffe verkaufen', sub: 'Die Fracht-Drohne holt alles ab und zahlt sofort.' };
/* Verkaufspreis je Stück (Laune des Händlers eingerechnet), Summe für n Stück */
const total = (id, n) => Math.max(1, Math.round(n * PRICE[id] * (shop?.rate ?? 1)));

function sellRows() {
  const items = allItems();
  const ids = GROUPS.flatMap((g) => Object.keys(RESOURCES).filter((k) => RESOURCES[k].group === g && items[k] && PRICE[k]));
  return ids.length ? ids.map((k) => `<div class="trade-row">
      ${resourceIcon(k, 34)}
      <span class="tr-name"><b>${RESOURCES[k].name}</b><small>${num(items[k])} Stück · ${num(total(k, 1))} <i class="coin-s"></i> je Stück</small></span>
      <button class="btn sm" data-sell="${k}" data-n="1">1 verkaufen</button>
      <button class="btn sm primary" data-sell="${k}" data-n="all">Alle · +${num(total(k, items[k]))}</button>
    </div>`).join('')
    : `<p class="inv-empty">${shop ? 'Du hast nichts dabei, was sich verkaufen lässt.' : 'Die Kiste wartet auf Ware. Sammle Rohstoffe und komm wieder.'}</p>`;
}
/* Ware zum Kaufen: { id, price, left } (Rohstoff) oder { drink, name, about, price } (gleich trinken) */
function buyRows() {
  const c = coinCount();
  return shop.goods.map((g, i) => {
    const one = c >= g.price && (g.drink || g.left > 0), five = !g.drink && g.left >= 5 && c >= g.price * 5;
    return `<div class="trade-row">
      ${g.drink ? `<span class="tr-drink" style="--c:${g.color}"></span>` : resourceIcon(g.id, 34)}
      <span class="tr-name"><b>${g.drink ? g.name : RESOURCES[g.id].name}</b><small>${g.drink ? g.about : g.left ? `noch ${num(g.left)} ${shop.where || 'am Stand'}` : 'ausverkauft'} · ${num(g.price)} <i class="coin-s"></i>${g.drink ? '' : ' je Stück'}</small></span>
      ${g.drink ? '' : `<button class="btn sm" data-buy="${i}" data-n="5" ${five ? '' : 'disabled'}>5 kaufen</button>`}
      <button class="btn sm primary" data-buy="${i}" data-n="1" ${one ? '' : 'disabled'}>${g.drink ? 'Trinken' : '1 kaufen'}</button>
    </div>`;
  }).join('');
}
function render(keepFocus = null) {
  const T = shop || CRATE, list = $('trade-list');
  $('trade-eye').textContent = T.eye; $('trade-title').textContent = T.title; $('trade-sub').textContent = T.sub;
  $('trade-tabs').hidden = !shop?.goods; $('btn-trade-jobs').hidden = !!shop;
  for (const b of $('trade-tabs').children) b.classList.toggle('on', b.dataset.tt === tab);
  $('trade-coins').textContent = num(coinCount());
  list.innerHTML = tab === 'buy' ? buyRows() : sellRows();
  if (keepFocus) (list.querySelector(keepFocus + ':not([disabled])') || list.querySelector('.btn:not([disabled])') || $('btn-trade-close')).focus({ preventScroll: true });
}

/* sell(id, n) → Münzen; onClose() wenn das Fenster zugeht. s = Händler: { eye, title, sub, rate (Faktor beim Verkaufen),
   goods, buy(ware, n) → true } */
export function openTrade(sell, onClose, s = null) {
  sellFn = sell; onCloseFn = onClose; shop = s; tab = s?.goods ? 'buy' : 'sell';
  render();
  openScreen(screen, { focus: $('trade-list').querySelector('.btn:not([disabled])') || $('btn-trade-close'),
    onClose: () => { const f = onCloseFn; onCloseFn = null; f?.(); } });
}
export const tradeOpen = () => !screen.hidden;

export function initTrade() {
  $('btn-trade-close').onclick = () => closeScreen(screen);
  screen.addEventListener('reshow', () => render());
  const purse = () => { const c = $('trade-coins').parentElement; c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); };
  $('trade-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tt]'); if (b) { tab = b.dataset.tt; render('.btn'); } });
  $('trade-list').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sell]'), k = e.target.closest('[data-buy]');
    if (b && sellFn) {
      const id = b.dataset.sell, have = allItems()[id] || 0, n = b.dataset.n === 'all' ? have : 1;
      if (n > 0) sellFn(id, n, total(id, n));
      render(`[data-sell="${id}"][data-n="${b.dataset.n}"]`);
      purse();
    } else if (k && shop) {
      shop.buy(shop.goods[+k.dataset.buy], +k.dataset.n);
      render(`[data-buy="${k.dataset.buy}"][data-n="${k.dataset.n}"]`);
      purse();
    }
  });
}
