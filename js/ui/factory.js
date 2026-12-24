/* Fenster für Fabriken und Handelsterminal (Prompt 17b):
   - Fabrik: Zustand mit Fortschritt der laufenden Ware, Rezept-Karten (Zutaten → Ware, Zeit, Bestand, Preis) und
     „Automatisch“. Ein Klick wählt, was hergestellt wird.
   - Handelsterminal: Zustand, Einnahmen je Minute und je Ware ein Schalter (verkaufen oder nicht) und wie viel im
     Lager bleiben soll.
   Gerechnet wird in js/player/factory.js, die Ansichten kommen aus js/player/base.js (openFactory, openTerminal). */
import { RESOURCES } from '../world/resources.js';
import { resourceIcon } from './inventory.js';
import { buildIcon } from './build.js';
import { openScreen, closeScreen } from './screens.js';

const $ = (id) => document.getElementById(id);
const num = (n) => n.toLocaleString('de-CH');
const secs = (s) => (s >= 10 ? Math.round(s) : s.toFixed(1).replace('.0', '').replace('.', ',')) + ' s';
const nameOf = (id) => RESOURCES[id].name;
/* Zustands-Zeile: Lampe in der Farbe der Maschine, Text, Knopf zum Ein- und Ausschalten */
const LAMP = { ok: 'ok', full: 'wait', err: 'bad', off: 'off' };
const state = (v) => `<div class="fa-state ${LAMP[v.lamp] || 'ok'}"><i class="fa-lamp"></i><b>${v.why}</b><button class="btn sm" data-on>${v.on ? 'Ausschalten' : 'Einschalten'}</button></div>`;

/* ---------- Fabrik ---------- */
const fab = $('factory');
let F = null;
function renderFactory(keep = null) {
  const v = F.view();
  $('fa-name').textContent = v.name;
  $('fa-icon').innerHTML = buildIcon(v.icon, 'bi big');
  const j = v.job;
  $('fa-top').innerHTML = state(v) + (j ? `<div class="fa-job">${resourceIcon(j, 40)}<span><b>${nameOf(j)}</b><i class="fa-bar"><i style="width:${Math.round(v.prog * 100)}%"></i></i></span><small>${Math.round(v.prog * 100)} %</small></div>` : '');
  $('fa-list').innerHTML = `
    <button class="btn fa-card auto${v.rcp === 'auto' ? ' on' : ''}" data-r="auto"><span class="fa-auto"><svg viewBox="0 0 24 24"><path d="M4.5 12a7.5 7.5 0 0 1 13-5.1M19.5 12a7.5 7.5 0 0 1-13 5.1"/><path d="M17.8 3.2v4h-4M6.2 20.8v-4h4"/></svg></span>
      <span class="fa-txt"><b>Automatisch</b><small>Stellt her, wovon am wenigsten im Lager liegt.</small></span></button>`
    + v.cards.map((c) => `<button class="btn fa-card${v.rcp === c.id ? ' on' : ''}${c.in.some((q) => q.have < q.n) ? ' lack' : ''}" data-r="${c.id}">
      <span class="fa-flow">${c.in.map((q) => `<span class="fa-in${q.have < q.n ? ' miss' : ''}" title="${nameOf(q.id)}">${resourceIcon(q.id, 30)}<i>${q.n}×</i></span>`).join('')}
        <svg class="fa-arrow" viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6"/></svg><span class="fa-out">${resourceIcon(c.id, 42)}</span></span>
      <span class="fa-txt"><b>${nameOf(c.id)}</b><small>${c.in.map((q) => `${nameOf(q.id)} ${num(q.have)}`).join(' · ')}</small></span>
      <span class="fa-meta"><i>${secs(c.time)}</i><i>${num(c.have)} im Lager</i><i class="coinc">${c.price} <i class="coin-s"></i></i>${c.manual ? '<i class="man">nur auf Wahl</i>' : ''}</span></button>`).join('');
  if (keep) (fab.querySelector(keep) || $('btn-fa-close')).focus({ preventScroll: true });
}
/* f = { view(), setRecipe(id), toggle(), upgrade() } */
export function openFactory(f, onClose) {
  F = f; renderFactory();
  openScreen(fab, { focus: fab.querySelector('.fa-card.on') || $('btn-fa-close'), onClose });
}

/* ---------- Handelsterminal ---------- */
const term = $('terminal');
let T = null;
function renderTerminal(keep = null) {
  const v = T.view();
  $('te-name').textContent = v.name;
  $('te-top').innerHTML = state(v) + `<div class="te-stats">
    <span><b>+${num(v.rate)}</b><small>Münzen je Minute</small></span><span><b>${num(v.got)}</b><small>Münzen bisher</small></span>
    <span><b>${v.every} s</b><small>je Flug</small></span><span><b>${v.load}</b><small>Stück je Flug</small></span></div>`;
  $('te-list').innerHTML = v.rows.map((r) => `<div class="trade-row${r.sell ? ' sells' : ''}">
      ${resourceIcon(r.id, 34)}
      <span class="tr-name"><b>${nameOf(r.id)}</b><small>${num(r.n)} im Lager · ${r.price} <i class="coin-s"></i> je Stück</small></span>
      ${r.sell ? `<button class="btn sm" data-keep="${r.id}">Behält ${r.keep}</button>` : ''}
      <button class="btn sm te-sell${r.sell ? ' on' : ''}" data-sell="${r.id}" aria-pressed="${r.sell}"><i class="te-sw"></i>${r.sell ? 'Verkauft' : 'Bleibt da'}</button>
    </div>`).join('') || '<p class="inv-empty">Noch keine Ware. Sobald Maschinen oder Fabriken etwas ins Lager liefern, erscheint es hier.</p>';
  if (keep) (term.querySelector(keep) || $('btn-te-close')).focus({ preventScroll: true });
}
/* t = { view(), toggleSell(id), stepKeep(id), toggle(), upgrade() } */
export function openTerminal(t, onClose) {
  T = t; renderTerminal();
  openScreen(term, { focus: $('te-list').querySelector('[data-sell]') || $('btn-te-close'), onClose });
}

export function initFactoryUi() {
  $('btn-fa-up').onclick = () => F.upgrade();
  $('btn-te-up').onclick = () => T.upgrade();
  fab.addEventListener('reshow', () => renderFactory());
  term.addEventListener('reshow', () => renderTerminal());
  $('btn-fa-close').onclick = () => closeScreen(fab);
  $('btn-te-close').onclick = () => closeScreen(term);
  fab.addEventListener('click', (e) => {
    const r = e.target.closest('[data-r]');
    if (r) { F.setRecipe(r.dataset.r); renderFactory(`[data-r="${r.dataset.r}"]`); }
    else if (e.target.closest('[data-on]')) { F.toggle(); renderFactory('[data-on]'); }
  });
  term.addEventListener('click', (e) => {
    const s = e.target.closest('[data-sell]'), k = e.target.closest('[data-keep]');
    if (s) { T.toggleSell(s.dataset.sell); renderTerminal(`[data-sell="${s.dataset.sell}"]`); }
    else if (k) { T.stepKeep(k.dataset.keep); renderTerminal(`[data-keep="${k.dataset.keep}"]`); }
    else if (e.target.closest('[data-on]')) { T.toggle(); renderTerminal('[data-on]'); }
  });
}
