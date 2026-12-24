/* „Willkommen zurück“ (Prompt 17c): Zusammenfassung, was die Basen in der Abwesenheit geschafft haben – Dauer,
   Münzen (zählen hoch), je Basis was hergestellt, geerntet und verkauft wurde, Füllstand des Lagers und Hinweise
   (Stromausfall, Lager voll, Reifes auf den Feldern). Gerechnet wird in js/player/base.js (catchUp). */
import { RESOURCES, PRICE } from '../world/resources.js';
import { resourceIcon } from './inventory.js';
import { buildIcon } from './build.js';
import { openScreen, closeScreen } from './screens.js';

const $ = (id) => document.getElementById(id);
const num = (n) => Math.round(n).toLocaleString('de-CH');
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/* 1 Tag 3 Std., 1 Std. 12 Min., 14 Min. */
export function duration(sec) {
  const m = Math.max(1, Math.round(sec / 60)), d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24;
  return d ? `${d} ${d > 1 ? 'Tage' : 'Tag'}${h ? ` ${h} Std.` : ''}` : h ? `${h} Std.${m % 60 ? ` ${m % 60} Min.` : ''}` : `${m} Min.`;
}
const top = (o, n) => Object.entries(o).sort((a, b) => b[1] * (PRICE[b[0]] || 1) - a[1] * (PRICE[a[0]] || 1)).slice(0, n);
const goods = (o, n = 8) => { const rest = Object.keys(o).length - n; return top(o, n).map(([id, k]) => `<i class="aw-good" title="${esc(RESOURCES[id].name)}">${resourceIcon(id, 28)}<b>${num(k)}</b><small>${esc(RESOURCES[id].name)}</small></i>`).join('') + (rest > 0 ? `<i class="aw-good more">+${rest} weitere</i>` : ''); };

function baseCard(b, i) {
  const notes = [];
  if (!b.ok) notes.push(['bad', 'Stromausfall · alle Maschinen stehen']);
  if (b.full >= 0 && b.full < 1e8) notes.push(['warn', b.full < 60 ? 'Das Lager war schon voll' : `Lager voll nach ${duration(b.full)}`]);
  if (b.ripe) notes.push(['good', `${b.ripe} ${b.ripe > 1 ? 'Felder sind' : 'Feld ist'} reif`]);
  const p0 = b.cap ? Math.min(100, Object.values(b.before).reduce((a, n) => a + n, 0) / b.cap * 100) : 0, p1 = b.cap ? Math.min(100, b.total / b.cap * 100) : 0;
  return `<div class="base-card" style="animation-delay:${0.12 + i * 0.09}s">
    <div class="bc-head">${buildIcon(b.home ? 'house' : 'beacon', 'bi big')}<span><small>${b.home ? 'Heimatbasis' : 'Aussenbasis'}</small><b>${esc(b.name)}</b></span>${b.coins ? `<i class="aw-coins">+${num(b.coins)} <i class="coin-s"></i></i>` : ''}</div>
    ${Object.keys(b.made).length ? `<p class="aw-h">Hergestellt und geerntet</p><div class="aw-goods">${goods(b.made)}</div>` : '<p class="note">Hier wurde nichts hergestellt.</p>'}
    ${Object.keys(b.sold).length ? `<p class="aw-h">Verkauft</p><div class="aw-goods sold">${goods(b.sold, 6)}</div>` : ''}
    ${b.cap ? `<div class="aw-store"><small>Lager</small><i class="st-bar"><i style="width:${p1}%"></i><i class="was" style="left:${p0}%"></i></i><b>${num(b.total)} / ${num(b.cap)}</b></div>` : ''}
    ${notes.length ? `<div class="aw-notes">${notes.map(([k, t]) => `<i class="${k}">${t}</i>`).join('')}</div>` : ''}</div>`;
}

const screen = $('away');
let raf = 0;
/* r = Bericht aus catchUp, je Basis dazu name */
export function openAway(r, onClose) {
  const made = r.bases.reduce((a, b) => a + Object.values(b.made).reduce((x, n) => x + n, 0), 0), harvests = r.bases.reduce((a, b) => a + b.harvests, 0), up = r.level[1] > r.level[0], dark = r.bases.some((b) => b.machines && !b.ok);
  $('aw-title').textContent = made ? 'Deine Basis war fleissig' : dark ? 'Der Strom ist ausgefallen' : 'Auf dem Hof ist etwas gewachsen';
  $('aw-sub').textContent = `Du warst ${duration(r.away)} weg.` + (made ? ' Deine Basis hat weitergearbeitet.' : dark ? ' Ohne Strom stehen alle Maschinen.' : '');
  $('aw-hero').innerHTML = `<span class="aw-main"><i class="coin-b"></i><b id="aw-count">0</b><small>Münzen verdient</small></span>
    <span><b>${num(made)}</b><small>Waren und Rohstoffe</small></span><span><b>${num(harvests)}</b><small>${harvests === 1 ? 'Ernte' : 'Ernten'} eingeholt</small></span>
    <span class="${up ? 'lv' : ''}"><b>${r.level[1]}</b><small>${up ? 'Level aufgestiegen' : 'Level'}</small></span>`;
  $('aw-list').innerHTML = r.bases.map(baseCard).join('')
    + (r.camp ? `<div class="base-card" style="animation-delay:.3s"><div class="bc-head">${buildIcon('leaf', 'bi big')}<span><small>Hof</small><b>Hütte und Beet</b></span></div><div class="aw-notes">${r.camp.ripe ? '<i class="good">Das Beet ist reif</i>' : ''}${r.camp.got ? `<i class="good">Sammelmaschine: ${r.camp.got} Stück warten</i>` : ''}</div></div>` : '');
  $('aw-cap').innerHTML = r.capped ? `Allein arbeitet die Basis höchstens <b>${r.hours} Stunden</b> weiter.${r.nextHours ? ` Mit dem nächsten Ausbau des Hauptgebäudes sind es <b>${r.nextHours} Stunden</b>.` : ''}`
    : `Deine Basis arbeitet bis zu <b>${r.hours} Stunden</b> allein weiter, auch wenn das Spiel zu ist.`;
  openScreen(screen, { focus: $('btn-aw-close'), onClose: () => { cancelAnimationFrame(raf); onClose?.(); } });
  // Münzen hochzählen
  const t0 = performance.now(), el = $('aw-count'), step = (t) => {
    const k = Math.min(1, Math.max(0, (t - t0 - 250) / 1100)), e = 1 - (1 - k) ** 3;
    el.textContent = '+' + num(r.coins * e);
    if (k < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
export function initAwayUi() { $('btn-aw-close').onclick = () => closeScreen(screen); }
