/* Logbuch (Prompt 18): drei Seiten – Geschichte (Hauptmission mit Schritten und Funkverlauf), Aufträge (Nebenaufträge
   und Lieferungen) und Entdeckungen. Jeder Auftrag lässt sich verfolgen: Karte und Markierung zeigen dann dorthin.
   Dazu das Auftragsbrett an Handelskiste und Handelsterminal, wo Lieferungen abgegeben werden.
   Die Daten kommen fertig aus js/player/missions.js (view) und js/player/discoveries.js (list). */
import { RESOURCES } from '../world/resources.js';
import { resourceIcon } from './inventory.js';
import { openScreen, closeScreen } from './screens.js';
import { SPEAKER } from './radio.js';

const $ = (id) => document.getElementById(id);
const log = $('logbook'), board = $('jobs');
const num = (n) => n.toLocaleString('de-CH');
const pay = (c, x) => `<span class="lb-pay"><i class="coin-s"></i>${num(c)}<i class="xp">${num(x)} EP</i></span>`;
const trackBtn = (on, attr) => `<button class="btn sm lb-track${on ? ' on' : ''}" ${attr} aria-pressed="${on}"><svg class="ic"><use href="#i-pin"/></svg><span class="lbl">${on ? 'Verfolgt' : 'Verfolgen'}</span></button>`;
const wait = (s) => (s > 60 ? Math.ceil(s / 60) + ' min' : Math.ceil(s) + ' s');
const keysOf = (t) => t.replace(/\[([^\]]+)\]([.,:;!?]?)/g, '<span class="kb"><kbd>$1</kbd>$2</span>');
let D = null, tab = 'story', B = null;

/* ---------- Seite 1: Geschichte ---------- */
/* Material als Kärtchen: Vorrat und Herkunft */
const costChip = (c) => {
  const ok = c.have >= c.n, from = c.src.text + (c.src.level > 1 ? ' · Level ' + c.src.level : '');
  return `<span class="chip-res${ok ? ' ok' : ''}">${resourceIcon(c.id, 24)}
    <span>${RESOURCES[c.id].name}<small>${ok ? 'Bereit' : from}</small></span><b>${Math.min(c.have, c.n)}/${c.n}</b></span>`;
};
const stepRow = (s) => `<li class="${s.state}"><i></i><span><b>${s.title}</b>
  ${s.text ? `<span>${keysOf(s.text)}</span>` : ''}
  ${s.cost ? `<span class="lb-cost">${s.cost.map(costChip).join('')}</span>` : ''}</span></li>`;
function story(v) {
  const now = v.main.find((m) => m.state === 'now'), done = v.main.filter((m) => m.state === 'done');
  let h = '';
  if (!v.on) h = `<div class="lb-hero"><small>Noch keine Mission</small><b>Erst einmal ankommen</b><p>Schliess das Tutorial ab. Danach meldet sich jemand über Funk.</p></div>`;
  else if (now) {
    h = `<div class="lb-hero"><div class="lb-top"><span><small>Hauptmission ${v.main.indexOf(now) + 1} von ${v.main.length}</small><b>${now.title}</b></span>${trackBtn(!v.track, 'data-main')}</div>
      <p>${now.about}</p>
      <ol class="lb-steps">${now.steps.map(stepRow).join('')}</ol>
      <div class="lb-foot"><span>Belohnung</span>${pay(now.coins, now.xp)}</div></div>`;
  } else h = `<div class="lb-hero"><small>Geschichte</small><b>Der Himmel gehört dir</b><p>Alle Hauptmissionen sind geschafft. Nara meldet sich, sobald es weitergeht. Bis dahin warten Aufträge und fremde Welten.</p></div>`;
  if (done.length) h += `<h3>Geschafft</h3><div class="lb-done">${done.map((m) => `<span><svg class="ic"><use href="#i-check"/></svg>${m.title}</span>`).join('')}</div>`;
  if (v.on) h += `<h3>Funk</h3><div class="lb-radio"><button class="btn sm" data-call><svg class="ic"><use href="#i-radio"/></svg><span class="lbl">Nara anfunken</span></button>
      ${v.log.slice(0, 6).map((l) => `<p><b>${SPEAKER[l.w] || l.w}</b><small>Tag ${l.d}</small>${l.t}</p>`).join('')}</div>`;
  return h;
}

/* ---------- Seite 2: Aufträge ---------- */
/* Auftrag von einer Person (20b), auch als Karte am Gesprächsrad */
export function folkRow(q) {
  const own = q.kind === 'bring', k = own ? Math.min(100, q.have / q.n * 100) : 100;
  return `<div class="lb-row">${own ? resourceIcon(q.id, 38) : '<span class="lb-ico"><svg class="ic"><use href="#i-paket"/></svg></span>'}
    <span class="lb-mid"><b>${own ? `${num(q.n)} ${RESOURCES[q.id].name}` : `${q.what} für ${q.toName}`}</b><small>${own ? `für ${q.who}` : `von ${q.who}`} · ${q.place}</small>
      ${own ? `<span class="lb-prog"><i style="width:${k}%"${k >= 100 ? ' class="ok"' : ''}></i></span><small>${num(Math.min(q.have, q.n))} von ${num(q.n)} da</small>` : `<small>Empfänger: ${q.toName}, ${q.toTitle}</small>`}</span>
    ${pay(q.coins, q.xp)}${q.track == null ? '' : trackBtn(q.track, `data-folk="${q.key}"`)}</div>`;
}
/* Eine Lieferung; mode 'board' = am Auftragsbrett mit Knöpfen zum Abgeben, sonst im Logbuch zum Verfolgen */
function jobRow(j, mode) {
  if (j.wait != null) {
    return `<div class="lb-row wait"><svg class="ic"><use href="#i-box"/></svg>
      <span class="lb-mid"><b>Neuer Auftrag in ${wait(j.wait)}</b><small>Die Funkstelle sucht schon.</small></span></div>`;
  }
  const ok = j.have >= j.n, k = Math.min(100, j.have / j.n * 100);
  const acts = mode === 'board' ? `<span class="lb-acts">
      <button class="btn sm${j.first ? ' primary' : ''}" data-give="${j.i}" ${ok ? '' : 'disabled'}>Liefern</button>
      <button class="btn sm" data-swap="${j.i}">Ablehnen</button></span>` : trackBtn(j.track, `data-job="${j.i}"`);
  return `<div class="lb-row">${resourceIcon(j.id, 38)}
    <span class="lb-mid"><b>${num(j.n)} ${RESOURCES[j.id].name}</b><small>${j.who}${j.why ? ', ' + j.why : ''}</small>
      <span class="lb-prog"><i style="width:${k}%"${ok ? ' class="ok"' : ''}></i></span><small>${num(Math.min(j.have, j.n))} von ${num(j.n)} da</small></span>
    ${pay(j.coins, j.xp)}${acts}</div>`;
}
function tasks(v) {
  const side = v.side.map((s) => `<div class="lb-row"><span class="lb-ico"><svg class="ic"><use href="#i-flag"/></svg></span><span class="lb-mid"><b>${s.title}</b><small>${s.text}</small>
      ${s.n > 1 ? `<span class="lb-prog"><i style="width:${s.have / s.n * 100}%"></i></span><small>${num(s.have)} von ${num(s.n)}</small>` : ''}</span>${pay(s.coins, s.xp)}${trackBtn(s.track, `data-side="${s.id}"`)}</div>`).join('');
  return `${v.folk.length ? `<h3>Bitten von Leuten</h3>${v.folk.map(folkRow).join('')}` : ''}
    <h3>Nebenaufträge</h3>${side || `<p class="lb-none">${v.on ? 'Gerade keine offen. Neue kommen mit höheren Leveln.' : 'Nebenaufträge gibt es nach dem Tutorial.'}</p>`}
    ${v.on ? `<h3>Lieferungen</h3><p class="lb-none">Abgeben kannst du sie an der Handelskiste oder am Handelsterminal.</p>${v.jobs.map((j) => jobRow(j)).join('')}` : ''}
    ${v.sideDone.length ? `<h3>Geschafft</h3><div class="lb-done">${v.sideDone.map((t) => `<span><svg class="ic"><use href="#i-check"/></svg>${t}</span>`).join('')}</div>` : ''}
    ${v.jobsDone ? `<p class="lb-none">${num(v.jobsDone)} ${v.jobsDone === 1 ? 'Lieferung' : 'Lieferungen'} abgegeben</p>` : ''}`;
}

/* ---------- Seite 3: Entdeckungen ---------- */
const FIND_ICON = { welt: 'i-planet', station: 'i-station', ort: 'i-pin', ruine: 'i-ruin', ader: 'i-gem' };
const findCard = (kind, f) => `<span><span class="lb-ico"><svg class="ic"><use href="#${FIND_ICON[kind]}"/></svg></span>
  <span><b>${f.name}</b><small>${f.where ? f.where + ' · ' : ''}Tag ${f.day}</small></span></span>`;
function finds(list) {
  return list.map((g) => `<h3>${g.name}<small>${g.items.length ? num(g.items.length) : 'noch keine'} · ${g.xp} EP je Fund</small></h3>
    ${g.items.length ? `<div class="lb-finds">${g.items.map((f) => findCard(g.kind, f)).join('')}</div>` : ''}`).join('');
}

function render(keep = null) {
  const v = D.view();
  log.querySelectorAll('[data-tab]').forEach((b) => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $('lb-body').innerHTML = tab === 'story' ? story(v) : tab === 'tasks' ? tasks(v) : finds(D.finds());
  if (keep) (log.querySelector(keep) || $('btn-lb-close')).focus({ preventScroll: true });
}
/* d = { view(), finds(), track(schlüssel), trackJob(i), call() } */
export function openLogbook(d, onClose) {
  D = d; tab = 'story'; render(); $('lb-body').scrollTop = 0;
  openScreen(log, { focus: log.querySelector('[data-tab="story"]'), onClose });
}

/* ---------- Auftragsbrett (Handelskiste und Handelsterminal) ---------- */
function renderBoard(keep = null) {
  let first = true;
  const list = B.jobs().map((j) => { if (j.wait == null && j.have >= j.n && first) { first = false; return { ...j, first: true }; } return j; });
  $('jb-list').innerHTML = list.map((j) => jobRow(j, 'board')).join('');
  $('btn-jb-close').classList.toggle('primary', first);
  if (keep) (board.querySelector(keep + ':not([disabled])') || board.querySelector('[data-give]:not([disabled])') || $('btn-jb-close')).focus({ preventScroll: true });
}
/* b = { jobs(), deliver(i), swap(i) } */
export function openJobs(b, onClose) {
  B = b; renderBoard();
  openScreen(board, { focus: board.querySelector('[data-give]:not([disabled])') || $('btn-jb-close'), onClose });
}

export function initLogbook() {
  $('btn-lb-close').onclick = () => closeScreen(log);
  $('btn-jb-close').onclick = () => closeScreen(board);
  log.addEventListener('reshow', () => render());
  log.addEventListener('click', (e) => {
    const q = (s) => e.target.closest(s), t = q('[data-tab]'), s = q('[data-side]'), j = q('[data-job]'), p = q('[data-folk]');
    if (t) { tab = t.dataset.tab; render(); $('lb-body').scrollTop = 0; t.focus({ preventScroll: true }); }
    else if (q('[data-main]')) { D.track('main'); render('[data-main]'); }
    else if (s) { D.track('side:' + s.dataset.side); render(`[data-side="${s.dataset.side}"]`); }
    else if (p) { D.track('folk:' + p.dataset.folk); render(`[data-folk="${p.dataset.folk}"]`); }
    else if (j) { D.trackJob(+j.dataset.job); render(`[data-job="${j.dataset.job}"]`); }
    else if (q('[data-call]')) D.call();
  });
  board.addEventListener('click', (e) => {
    const g = e.target.closest('[data-give]'), s = e.target.closest('[data-swap]');
    if (g) { B.deliver(+g.dataset.give); renderBoard(`[data-give="${g.dataset.give}"]`); }
    if (s) { B.swap(+s.dataset.swap); renderBoard(`[data-swap="${s.dataset.swap}"]`); }
  });
}
