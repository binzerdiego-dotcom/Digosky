/* Anzeige für den Basis-Ausbau (Prompt 16):
   - Bau-Menü (Fenster): oben der Ausbau des Hauptgebäudes, darunter Karten nach Gruppe (Gebäude, Energie, Deko)
     mit Zeichen, Name, kurzer Beschreibung, Stufen, Kosten als Chips (grün = reicht) und Level-Schloss.
   - Bau-Leiste unten im Bild: was gerade gebaut oder angeschaut wird, Kosten, warum es nicht geht, Tasten.
   - Basis-Übersicht (Fenster aus dem Pausenmenü): alle Basen mit Hauptgebäude, Gebäuden, Strom, Lager, Ernte.
   - Lager-Fenster (Prompt 17a): Inhalt des Lagers einer Basis, Rohstoffe ins Inventar nehmen oder einlagern.
   - Basis-Anzeige im HUD (Prompt 17a): Strom (Bedarf/Erzeugung) und Lager, rot bei Stromausfall, dazu die Einnahmen.
   Fenster der Fabriken und des Handelsterminals: js/ui/factory.js. */
import { RESOURCES, GROUPS } from '../world/resources.js';
import { count } from '../player/inventory.js';
import { resourceIcon } from './inventory.js';
import { openScreen, closeScreen } from './screens.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const keys = (t) => esc(t).replace(/\[([^\]]+)\]/g, '<kbd>$1</kbd>');
const num = (n) => n.toLocaleString('de-CH');

/* Zeichen der Gebäude (Linien, 24 × 24) */
const ICONS = {
  crate: '<path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5z"/><path d="M4 8.5 12 13l8-4.5M12 13v7"/>',
  wrench: '<path d="M14.5 4.5a4 4 0 0 0-4.8 5.3L4.5 15a2 2 0 0 0 2.8 2.8l5.2-5.2a4 4 0 0 0 5.3-4.8l-2.4 2.4-2.3-.6-.6-2.3z"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M5 19 13 11"/>',
  home: '<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z"/>',
  pad: '<circle cx="12" cy="12" r="7.5"/><path d="M9 8.5v7M15 8.5v7M9 12h6"/>',
  garage: '<path d="M3.5 10 12 5l8.5 5v9.5h-17z"/><path d="M7 19.5v-6h10v6M7 15.5h10"/>',
  bolt: '<path d="M13 3.5 6 13.5h5.5l-1 7 7-10H12z"/>',
  lamp: '<path d="M12 21V9M9 9h6l-1-4h-4zM9.5 21h5"/><circle cx="12" cy="7" r="1"/>',
  bench: '<path d="M4 11h16M5 15h14M6 15v4M18 15v4M5 7.5h14v3.5H5z"/>',
  flower: '<circle cx="12" cy="8" r="2.2"/><path d="M12 4.2v1.6M15.4 8h-1.6M12 11.8v-1.6M8.6 8h1.6M12 10v5M7 15h10l-1.2 5H8.2z"/>',
  flag: '<path d="M6 21V4M6 5h11l-2.5 3.5L17 12H6"/>',
  path: '<path d="M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z"/>',
  beacon: '<path d="M12 21V9M8 21h8M12 9l-2.5-4h5z"/><path d="M7 6.5a6 6 0 0 1 0 6M17 6.5a6 6 0 0 0 0 6"/>',
  house: '<path d="M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
  drill: '<path d="M8 20.5 11 4h2l3 16.5M9.2 14h5.6M10 9h4M6 20.5h12"/><path d="M12 15.5v5"/>',
  pump: '<path d="M7 20.5V9.5a2.5 2.5 0 0 1 5 0v11M5 20.5h14M12 12h5.5a1.5 1.5 0 0 1 1.5 1.5V16"/><circle cx="9.5" cy="6" r="1"/><path d="M16 19c0-1.2 1.5-2.6 1.5-2.6S19 17.8 19 19a1.5 1.5 0 0 1-3 0z"/>',
  furnace: '<path d="M6 20.5V11l3-3V3.5h4V8l5 3v9.5z"/><path d="M9.5 20.5v-3.2a2.5 2.5 0 0 1 5 0v3.2M4.5 20.5h15"/><path d="M12 13v-1.6"/>',
  refinery: '<path d="M5 20.5v-14a2 2 0 0 1 4 0v14M9 9.5h2.5v11M3.5 20.5h17M5 10.5h4M5 15h4"/><circle cx="16.5" cy="13.5" r="3.5"/><path d="M14.5 16.6v3.9M18.5 16.6v3.9M16.5 10V8"/>',
  robot: '<path d="M5 20.5h8M9 20.5v-4M9 16.5 7 9.5l7-4 3.5 4"/><circle cx="7" cy="9.5" r="1.4"/><circle cx="14" cy="5.5" r="1.4"/><path d="M17.5 9.5l-1.6 2.3M17.5 9.5l2 2M15.5 16.5h5v4h-5z"/>',
  gem: '<path d="M7.5 5h9l4 5L12 20 3.5 10z"/><path d="M3.5 10h17M7.5 5 10 10l2 10M16.5 5 14 10l-2 10"/>',
  trade: '<circle cx="8" cy="15.5" r="4.5"/><path d="M8 13.4v4.2M6.6 14.4h2M6.8 16.6h2"/><path d="M12 5.5h8M16.5 2.5l3.5 3-3.5 3M14.5 13H20v7h-5"/>',
  field: '<path d="M3.5 19.5h17M5.5 16h13M8 12.5h8"/><path d="M12 12.5V6M12 9c0-2.3 1.6-3.8 4.2-3.8C16.2 7.6 14.6 9 12 9zM12 10.5c0-2.1-1.4-3.4-3.8-3.4 0 2.1 1.4 3.4 3.8 3.4z"/>',
  harvest: '<path d="M5.5 11.5c0-2.4 2.9-4 6.5-4s6.5 1.6 6.5 4c0 1-2.9 1.8-6.5 1.8s-6.5-.8-6.5-1.8z"/><path d="M9.5 7.8C9.8 5.8 10.8 5 12 5s2.2.8 2.5 2.8M3 9.5h3M18 9.5h3M4 16.5h16M6 16.5v3M9 16.5v3M12 16.5v3M15 16.5v3M18 16.5v3M8.5 13.2l-1 3.3M15.5 13.2l1 3.3"/>',
  sprout: '<path d="M12 20.5V11M12 13c0-3.5-2.5-5.5-6.5-5.5 0 3.5 2.5 5.5 6.5 5.5zM12 11c0-3 2-5 6-5 0 3-2 5-6 5z"/><path d="M7.5 20.5h9"/>',
};
const icon = (k, cls = 'bi') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[k] || ICONS.crate}</svg>`;

/* Kosten als Chips: Münzen und Rohstoffe, rot wenn es nicht reicht. have(id) = Vorrat (Inventar und Lager) */
function chips(coins, items, purse, have) {
  let h = coins ? `<span class="bchip${purse < coins ? ' miss' : ''}"><i class="coin-s"></i>${num(coins)}</span>` : '';
  for (const [id, n] of Object.entries(items || {})) h += `<span class="bchip${have(id) < n ? ' miss' : ''}" title="${esc(RESOURCES[id].name)}">${resourceIcon(id, 18)}${have(id) >= n ? n : `${have(id)}/${n}`}</span>`;
  return h;
}

/* ---------- Bau-Menü ---------- */
const menu = $('build-menu');
let pickFn = null, mainFn = null, closeFn = null, last = null;

function render(data) {
  last = data;
  $('bm-coins').textContent = num(data.coins);
  $('bm-level').textContent = data.level;
  let h = '';
  if (data.main) {
    h += data.main.done
      ? `<div class="bm-main done">${icon('house', 'bi big')}<span class="bm-txt"><small>Hauptgebäude</small><b>${esc(data.main.name)}</b><span>Höchste Stufe erreicht</span></span></div>`
      : `<button class="btn bm-main${data.main.why ? ' off' : ''}" data-main="1">${icon('house', 'bi big')}
        <span class="bm-txt"><small>Hauptgebäude ausbauen · ${esc(data.main.from)} → ${esc(data.main.name)}</small><b>${esc(data.main.name)}</b><span>${esc(data.main.desc)}</span>
        <span class="bm-cost">${chips(data.main.coins, data.main.items, data.coins, data.main.have)}</span>${data.main.why ? `<em>${esc(data.main.why)}</em>` : ''}</span>
        <span class="bm-go">${!data.main.why ? 'Ausbauen' : data.main.level > data.level ? `<i class="lock">Level ${data.main.level}</i>` : 'Noch nicht'}</span></button>`;
  }
  if (data.beaconOnly) h += '<p class="note">Auf diesem Planeten gibt es noch keine Basis. Setze eine Basis-Bake – um sie herum kannst du dann bauen.</p>';
  for (const cat of data.cats) {
    const list = data.cards.filter((c) => c.cat === cat.id);
    if (!list.length) continue;
    h += `<h3>${esc(cat.name)}</h3><div class="bm-grid">` + list.map((c) => `
      <button class="btn bm-card${c.lock ? ' locked' : c.ok ? '' : ' poor'}" data-t="${c.t}">
        <span class="bm-top">${icon(c.icon)}${c.built ? `<i class="bm-n">${c.built}×</i>` : ''}${c.lock ? `<i class="lock">${esc(c.lock)}</i>` : ''}</span>
        <b>${esc(c.name)}</b>
        <span class="bm-desc">${esc(c.desc)}</span>
        ${c.tiers.length > 1 ? `<span class="bm-tiers">${c.tiers.map((n, i) => `<i${i === 0 ? ' class="on"' : ''}>${esc(n)}</i>`).join('')}</span>` : ''}
        <span class="bm-meta">${c.power ? `<i class="${c.power > 0 ? 'pw' : 'pu'}">${c.power > 0 ? '+' : ''}${c.power} kW</i>` : ''}<i>${c.size[0]} × ${c.size[1]} m</i></span>
        ${c.note ? `<span class="bm-note">${esc(c.note)}</span>` : ''}
        <span class="bm-cost">${chips(c.coins, c.items, data.coins, c.have)}</span>
      </button>`).join('') + '</div>';
  }
  $('bm-list').innerHTML = h;
}

/* data = base.catalog(); pick(type), main() → true wenn ausgebaut, onClose() */
export function openBuildMenu(data, pick, main, onClose) {
  pickFn = pick; mainFn = main; closeFn = onClose;
  render(data);
  openScreen(menu, { focus: $('bm-list').querySelector('.bm-card:not(.locked)') || $('btn-bm-close'),
    onClose: () => { const f = closeFn; closeFn = null; f?.(); } });
}
export const buildMenuOpen = () => !menu.hidden;

export function initBuildUi(refresh) {
  $('btn-bm-close').onclick = () => closeScreen(menu);
  $('bm-list').addEventListener('click', (e) => {
    const m = e.target.closest('[data-main]');
    if (m) {
      if (mainFn?.()) { closeFn = null; const f = pickFn; closeScreen(menu); f?.(null, true); }
      else { m.classList.remove('shake'); void m.offsetWidth; m.classList.add('shake'); }
      return;
    }
    const b = e.target.closest('[data-t]');
    if (!b) return;
    if (b.classList.contains('locked')) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); return; }
    const t = b.dataset.t, f = pickFn;
    closeFn = null;                 // nicht als „abgebrochen“ melden
    closeScreen(menu);
    f?.(t);
  });
  $('btn-bases-close').onclick = () => closeScreen($('bases'));
  void refresh;
}

/* ---------- Bau-Leiste ---------- */
const bar = $('hud-build');
let barKey = '';
/* info = { title, cost, ok, why, keys, info, armed } oder null */
export function setBuildBar(info) {
  if (!info) { if (!bar.hidden) bar.hidden = true; barKey = ''; return; }
  bar.hidden = false;
  const k = [info.title, info.cost, info.ok, info.why, info.keys, info.info, info.armed].join('|');
  if (k === barKey) return;
  barKey = k;
  bar.classList.toggle('bad', !info.ok);
  bar.classList.toggle('armed', !!info.armed);
  bar.innerHTML = `<div class="bb-head"><span class="bb-eye">Bauen</span><b>${esc(info.title)}</b></div>
    ${info.cost ? `<div class="bb-cost">${esc(info.cost)}</div>` : ''}
    ${info.why ? `<div class="bb-why">${esc(info.why)}</div>` : info.info ? `<div class="bb-info">${esc(info.info)}</div>` : ''}
    <div class="bb-keys">${keys(info.keys)}</div>`;
}

/* ---------- Basis-Übersicht ---------- */
export function openBases(list, nextUnlock, onClose) {
  $('bases-list').innerHTML = list.map((b) => `
    <div class="base-card${b.here ? ' here' : ''}">
      <div class="bc-head">${icon(b.home ? 'house' : 'beacon', 'bi big')}<span><small>${b.home ? 'Heimatbasis' : 'Aussenbasis'}${b.here ? ' · du bist hier' : ''}</small><b>${esc(b.name)}</b></span><i class="tag">${esc(b.main)}</i></div>
      <div class="bc-stats">
        <span><b>${b.count}</b><small>Gebäude</small></span>
        <span class="${b.ok ? 'okc' : 'badc'}"><b>${b.use} / ${b.power} kW</b><small>${b.ok ? 'Strom: Bedarf / Erzeugung' : 'Zu wenig Strom · alles steht'}</small></span>
        <span><b>${num(b.stored)} / ${num(b.store)}</b><small>Lager belegt</small></span>
        <span><b>${b.run} / ${b.machines}</b><small>Maschinen laufen</small></span>
        <span><b>+${num(b.earn)}</b><small>Münzen je Minute</small></span>
        <span><b>${b.harvest}</b><small>bereit zur Ernte</small></span>
      </div>
      ${b.goods.length ? `<div class="bc-goods">${b.goods.map((g) => `<i>${resourceIcon(g.id, 18)}${num(g.n)} ${esc(RESOURCES[g.id].name)}</i>`).join('')}</div>` : ''}
      ${b.types.length ? `<div class="bc-types">${b.types.map((t) => `<i>${t.c}× ${esc(t.n)}</i>`).join('')}</div>` : '<p class="note">Noch keine Gebäude. Öffne mit der Bau-Taste das Bau-Menü.</p>'}
    </div>`).join('');
  $('bases-next').textContent = nextUnlock || '';
  openScreen($('bases'), { focus: $('btn-bases-close'), onClose });
}
export { icon as buildIcon, chips };

/* ---------- Lager-Fenster (Prompt 17a) ----------
   st = { view() → { cap, total, items }, take(id, n), put(id, n) } */
let storeFn = null;
function renderStore(keep = null) {
  const v = storeFn.view(), room = v.cap - v.total;
  const ids = GROUPS.flatMap((g) => Object.keys(RESOURCES).filter((k) => RESOURCES[k].group === g && (v.items[k] || count(k))));
  $('sto-fill').style.width = (v.cap ? Math.min(100, v.total / v.cap * 100) : 0) + '%';
  $('st-sum').textContent = `${num(v.total)} / ${num(v.cap)} belegt`;
  $('st-list').innerHTML = ids.length ? ids.map((k) => `<div class="trade-row">
      ${resourceIcon(k, 34)}
      <span class="tr-name"><b>${esc(RESOURCES[k].name)}</b><small>${num(v.items[k] || 0)} im Lager · ${num(count(k))} bei dir</small></span>
      ${v.items[k] > 10 ? `<button class="btn sm" data-take="${k}" data-n="10">10 nehmen</button>` : ''}
      ${v.items[k] ? `<button class="btn sm primary" data-take="${k}" data-n="all">Alle nehmen</button>` : ''}
      ${count(k) && room > 0 ? `<button class="btn sm" data-put="${k}">${Math.min(count(k), room)} einlagern</button>` : ''}
    </div>`).join('')
    : '<p class="inv-empty">Das Lager ist leer. Bohrer, Pumpen und Sammler liefern hierher, sobald sie laufen.</p>';
  if (keep) ($('st-list').querySelector(keep) || $('st-list').querySelector('[data-take]') || $('btn-st-close')).focus({ preventScroll: true });
}
export function openStorage(st, onClose) {
  storeFn = st;
  renderStore();
  openScreen($('storage'), { focus: $('st-list').querySelector('[data-take]') || $('btn-st-close'), onClose });
}
export function initStorageUi() {
  $('btn-st-close').onclick = () => closeScreen($('storage'));
  $('btn-st-all').onclick = () => { const v = storeFn.view(); for (const [id, n] of Object.entries(v.items)) storeFn.take(id, n); renderStore(); };
  $('st-list').addEventListener('click', (e) => {
    const p = e.target.closest('[data-put]');
    if (p && storeFn) { storeFn.put(p.dataset.put, count(p.dataset.put)); renderStore(`[data-take="${p.dataset.put}"]`); return; }
    const b = e.target.closest('[data-take]');
    if (!b || !storeFn) return;
    const id = b.dataset.take, have = storeFn.view().items[id] || 0;
    storeFn.take(id, b.dataset.n === 'all' ? have : Math.min(10, have));
    renderStore(`[data-take="${id}"][data-n="${b.dataset.n}"]`);
  });
}

/* ---------- Basis-Anzeige im HUD (Prompt 17a) ----------
   info = { supply, use, ok, cap, total, run, machines, earn } oder null */
const hb = $('hud-base');
let hbKey = '';
export function setBaseHud(info) {
  if (!info) { if (!hb.hidden) { hb.hidden = true; hbKey = ''; } return; }
  hb.hidden = false;
  const k = [info.supply, info.use, info.ok, info.cap, info.total, info.run, info.machines, info.earn].join('|');
  if (k === hbKey) return;
  hbKey = k;
  hb.classList.toggle('bad', !info.ok);
  const load = info.supply ? info.use / info.supply : info.use ? 2 : 0;
  $('hb-pw-fill').style.width = Math.min(100, load * 100) + '%';
  $('hb-pw-fill').className = load > 1 ? 'over' : load > 0.85 ? 'high' : '';
  $('hb-pw').textContent = `${info.use} / ${info.supply} kW`;
  $('hb-pw-eye').textContent = info.ok ? `Strom · ${Math.round(load * 100)} %` : 'Stromausfall';
  $('hb-st-fill').style.width = (info.cap ? Math.min(100, info.total / info.cap * 100) : 0) + '%';
  $('hb-st').textContent = info.cap ? `${num(info.total)} / ${num(info.cap)}` : 'kein Lager';
  $('hb-mc').textContent = !info.ok ? 'Zu wenig Strom · alles steht' : !info.machines ? '' : info.earn ? `${info.run}/${info.machines} laufen · +${num(info.earn)} Münzen/min` : `${info.run}/${info.machines} Maschinen laufen`;
}
