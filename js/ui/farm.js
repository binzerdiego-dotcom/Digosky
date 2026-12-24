/* Fenster für Felder, Gewächshäuser und den Ausbau der Maschinen (Prompt 17c):
   - Feld: Zustand, Wachstum mit fünf Abschnitten, Dünger an oder aus, Karten mit allen Pflanzen (Zeit, Menge, Preis)
   - Ausbau: Kennzahlen der Maschine jetzt und danach, nächste Stufe, Module für Tempo und Ausbeute, Behälter leeren
   Gerechnet wird in js/player/farm.js und upgrades.js, die Ansichten kommen aus js/player/base.js. */
import { RESOURCES } from '../world/resources.js';
import { resourceIcon } from './inventory.js';
import { buildIcon, chips } from './build.js';
import { openScreen, closeScreen } from './screens.js';

const $ = (id) => document.getElementById(id);
const num = (n) => n.toLocaleString('de-CH');
export const span = (s) => (s >= 90 ? `${(s / 60).toFixed(1).replace('.0', '').replace('.', ',')} min` : `${Math.round(s)} s`);
const LAMP = { ok: 'ok', full: 'wait', err: 'bad', off: 'off' };
const state = (v) => `<div class="fa-state ${LAMP[v.lamp] || 'ok'}"><i class="fa-lamp"></i><b>${v.why}</b>${v.needsPower ? `<button class="btn sm" data-on>${v.on ? 'Ausschalten' : 'Einschalten'}</button>` : ''}</div>`;

/* ---------- Feld ---------- */
const field = $('field');
const STAGES = ['Gesät', 'Keimt', 'Wächst', 'Setzt an', 'Reif'];
let C = null;
function renderField(keep = null) {
  const v = C.view(), pct = Math.round(v.g * 100), at = v.ripe ? 4 : Math.min(3, Math.floor(v.g * 4));
  $('fi-name').textContent = v.name;
  $('fi-icon').innerHTML = buildIcon(v.icon, 'bi big');
  $('fi-top').innerHTML = state(v) + `<div class="fi-grow${v.ripe ? ' ripe' : ''}">${resourceIcon(v.crop, 46)}
      <span class="fi-mid"><b>${RESOURCES[v.crop].name}<small>${v.amount} Stück${v.fed ? ' · gedüngt' : ''}</small></b><i class="fa-bar"><i style="width:${pct}%"></i></i>
      <span class="fi-stages">${STAGES.map((s, i) => `<i class="${i === at ? 'now' : i < at ? 'done' : ''}">${s}</i>`).join('')}</span></span>
      <button class="btn ${v.ripe ? 'primary' : 'sm'}" data-harvest ${v.ripe ? '' : 'disabled'}>${v.ripe ? 'Ernten' : pct + ' %'}</button></div>
    <div class="fi-row"><button class="btn sm te-sell${v.feed ? ' on' : ''}" data-feed aria-pressed="${v.feed}"><i class="te-sw"></i>Dünger</button>
      <span>${resourceIcon('naehrloesung', 22)}Nährlösung bringt ${Math.round((v.feedGain - 1) * 100)} % mehr Ernte · ${num(v.feedHave)} im Lager</span>
      <span class="fi-reach${v.reach ? ' yes' : ''}">${v.reach ? 'Wird von selbst geerntet' : 'Von Hand ernten oder Erntemaschine bauen'}</span></div>`;
  $('fi-list').innerHTML = v.cards.map((c) => `<button class="btn fa-card crop${v.crop === c.id ? ' on' : ''}${c.lock ? ' locked' : ''}" data-c="${c.id}" ${c.lock ? 'aria-disabled="true"' : ''}>
      <span class="fa-flow"><span class="fa-out big">${resourceIcon(c.id, 46)}</span><span class="fa-txt"><b>${RESOURCES[c.id].name}</b><small>${c.desc}</small></span></span>
      <span class="fa-meta">${c.lock ? `<i class="lock">Level ${c.level}</i>` : ''}<i>${span(c.time)}</i><i>${c.n} Stück</i><i class="coinc">${c.price} <i class="coin-s"></i></i>${c.have ? `<i>${num(c.have)} da</i>` : ''}</span></button>`).join('');
  if (keep) (field.querySelector(keep + ':not([disabled])') || $('btn-fi-close')).focus({ preventScroll: true });
}
/* f = { view(), setCrop(id), toggleFeed(), harvest(), toggle(), upgrade() } */
export function openField(f, onClose) {
  C = f; renderField();
  openScreen(field, { focus: field.querySelector('[data-harvest]:not([disabled])') || field.querySelector('.fa-card.on') || $('btn-fi-close'), onClose });
}

/* ---------- Ausbau ---------- */
const up = $('upgrade');
let U = null, flash = '';
const figs = (list, always) => list.map((f) => `<span class="uf${f.next ? ' new' : ''}"><small>${f.name}</small><b>${f.now}${f.next ? `<svg viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6"/></svg><em${f.cost ? ' class="cost"' : ''}>${f.next}</em>` : ''}</b></span>`).join('') || (always ? '' : '<span class="uf"><small>Keine Kennzahlen</small></span>');
const MOD_ICON = {
  tempo: '<svg viewBox="0 0 24 24"><path d="M4 17a8.5 8.5 0 1 1 16 0"/><path d="M12 15.5l4-5.5"/><circle cx="12" cy="16" r="1.4"/></svg>',
  ertrag: '<svg viewBox="0 0 24 24"><path d="M4.5 9.5 12 5.5l7.5 4v6L12 19.5l-7.5-4z"/><path d="M12 9v6M9 12h6"/></svg>',
};
function renderUpgrade(keep = null) {
  const v = U.view();
  $('up-name').textContent = v.name;
  $('up-icon').innerHTML = buildIcon(v.icon, 'bi big');
  $('up-tiers').innerHTML = v.tiers.map((t, i) => `<i class="${i === v.tier - 1 ? 'on' : i < v.tier ? 'done' : ''}">${t}</i>`).join('');
  const n = v.next, purse = v.coins;
  $('up-list').innerHTML = `
    <div class="up-figs line">${figs(v.figures.map((f) => ({ ...f, next: '' })), true)}</div>
    ${n ? `<div class="up-card tier${n.why ? ' off' : ''}${flash === 'tier' ? ' flash' : ''}">
        <span class="bm-txt"><small>Nächste Stufe</small><b>${n.name}</b><span>${n.desc}</span><span class="up-line"><span class="up-figs small">${figs(n.figures, true)}</span><span class="bm-cost">${chips(n.coins, n.items, purse, v.have)}</span></span>${n.why ? `<em>${n.why}</em>` : ''}</span>
        <button class="btn primary" data-up ${n.why ? 'disabled' : ''}>Ausbauen</button></div>`
      : `<div class="up-card done${flash === 'tier' ? ' flash' : ''}"><span class="bm-txt"><small>Höchste Stufe</small><b>${v.name}</b><span>Besser wird sie nur noch mit Modulen.</span></span></div>`}
    <h3>Module</h3>
    <div class="up-mods">${v.mods.map((m) => `<div class="up-card mod ${m.kind}${flash === m.kind ? ' flash' : ''}">
        <span class="mo-ico">${MOD_ICON[m.kind]}</span>
        <span class="bm-txt"><b>${m.name}<span class="mo-pips">${Array.from({ length: m.max }, (_, i) => `<i class="${i < m.n ? 'on' : ''}"></i>`).join('')}</span></b><span>${m.desc}</span>
        ${m.figures.length ? `<span class="up-figs small">${figs(m.figures, true)}</span>` : ''}${m.coins ? `<span class="bm-cost">${chips(m.coins, m.items, purse, v.have)}</span>` : ''}${m.why ? `<em>${m.why}</em>` : ''}</span>
        ${m.n < m.max ? `<button class="btn" data-mod="${m.kind}" ${m.why ? 'disabled' : ''}>Einbauen</button>` : '<i class="mo-full">Voll</i>'}</div>`).join('')}</div>`;
  $('up-top').innerHTML = state(v) + (v.buf ? `<div class="fi-row"><span>Im Behälter: ${v.bufText}</span><button class="btn sm" data-take>Selbst nehmen</button></div>` : '');
  flash = '';
  if (keep) (up.querySelector(keep + ':not([disabled])') || $('btn-up-close')).focus({ preventScroll: true });
}
/* u = { view(), upgrade(), module(kind), toggle(), take() } */
export function openUpgrade(u, onClose) {
  U = u; flash = ''; renderUpgrade();
  openScreen(up, { focus: up.querySelector('[data-up]:not([disabled])') || up.querySelector('[data-mod]:not([disabled])') || $('btn-up-close'), onClose });
}

export function initFarmUi() {
  $('btn-fi-close').onclick = () => closeScreen(field);
  $('btn-fi-up').onclick = () => C.upgrade();
  $('btn-up-close').onclick = () => closeScreen(up);
  field.addEventListener('reshow', () => renderField());
  field.addEventListener('click', (e) => {
    const c = e.target.closest('[data-c]');
    if (c) { C.setCrop(c.dataset.c); renderField(`[data-c="${c.dataset.c}"]`); }
    else if (e.target.closest('[data-feed]')) { C.toggleFeed(); renderField('[data-feed]'); }
    else if (e.target.closest('[data-on]')) { C.toggle(); renderField('[data-on]'); }
    else if (e.target.closest('[data-harvest]')) { C.harvest(); renderField('[data-harvest]'); }
  });
  up.addEventListener('click', (e) => {
    const m = e.target.closest('[data-mod]');
    if (e.target.closest('[data-up]')) { if (U.upgrade()) flash = 'tier'; renderUpgrade('[data-up]'); }
    else if (m) { if (U.module(m.dataset.mod)) flash = m.dataset.mod; renderUpgrade(`[data-mod="${m.dataset.mod}"]`); }
    else if (e.target.closest('[data-on]')) { U.toggle(); renderUpgrade('[data-on]'); }
    else if (e.target.closest('[data-take]')) { U.take(); renderUpgrade('[data-take]'); }
  });
}
