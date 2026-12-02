/* Hauptmenü (Weiterspielen, Neue Welt, Welten) und Pausenmenü. Vorläufige Fassung, das neue Menü kommt in 03c. */
import { VERSION } from '../core/version.js';
import { listWorlds, lastWorld, createWorld, deleteWorld, hasLegacySave } from '../core/save.js';

const $ = (id) => document.getElementById(id);
const menu = $('menu'), pause = $('pause');
const pages = { main: $('menu-main'), new: $('menu-new'), worlds: $('menu-worlds') };
let handlers = null;

export function fmtTime(s) {
  s = Math.floor(s || 0);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? h + ' h ' + m + ' min' : m ? m + ' min' : s + ' s';
}
function fmtDate(t) { return new Date(t).toLocaleString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function page(name) {
  for (const k in pages) pages[k].hidden = k !== name;
  if (name === 'worlds') renderWorlds();
  const first = pages[name].querySelector('input, .btn:not([hidden])');
  if (first) first.focus({ preventScroll: true });
}

function renderWorlds() {
  const L = listWorlds(), box = $('world-list');
  if (!L.length) { box.innerHTML = '<div class="empty">Noch keine Welten. Erschaffe deine erste!</div>'; return; }
  box.innerHTML = L.map((w) => `<div class="world"><div><b>${esc(w.name)}</b><small>${fmtTime(w.playTime)} · ${fmtDate(w.updated)}</small></div>
    <button class="btn sm primary" data-play="${w.id}">Spielen</button><button class="btn sm danger" data-del="${w.id}" title="Welt löschen">✕</button></div>`).join('');
}

export function refreshMenu() {
  const lw = lastWorld();
  $('btn-continue').hidden = !lw;
  if (lw) $('continue-info').textContent = lw.name + ' · ' + fmtTime(lw.playTime);
  $('btn-worlds').hidden = !listWorlds().length;
  $('legacy').hidden = !hasLegacySave();
}

export function showMenu(v) {
  menu.hidden = !v;
  if (v) { refreshMenu(); page('main'); }
}
export function showPause(v) {
  pause.hidden = !v;
  if (v) $('btn-resume').focus({ preventScroll: true });
}
export const menuOpen = () => !menu.hidden;

/* handlers: { play(worldId), resume(), quit() } */
export function initMenu(h) {
  handlers = h;
  document.querySelectorAll('.ver').forEach((e) => (e.textContent = VERSION));
  $('btn-continue').onclick = () => { const w = lastWorld(); if (w) handlers.play(w.id); };
  $('btn-new').onclick = () => { $('new-name').value = ''; page('new'); };
  $('btn-worlds').onclick = () => page('worlds');
  document.querySelectorAll('#menu .back').forEach((b) => (b.onclick = () => page('main')));
  const create = () => { const w = createWorld($('new-name').value); handlers.play(w.id); };
  $('btn-create').onclick = create;
  $('new-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') create(); });
  $('world-list').addEventListener('click', (e) => {
    const p = e.target.closest('[data-play]'), d = e.target.closest('[data-del]');
    if (p) handlers.play(p.dataset.play);
    if (d) {
      const w = listWorlds().find((x) => x.id === d.dataset.del);
      if (w && confirm('Welt „' + w.name + '“ wirklich löschen? Das kann nicht rückgängig gemacht werden.')) { deleteWorld(w.id); renderWorlds(); refreshMenu(); }
    }
  });
  addEventListener('keydown', (e) => {
    if (menuOpen() && e.code === 'Escape' && pages.main.hidden) { e.preventDefault(); page('main'); }
  });
  $('btn-resume').onclick = () => handlers.resume();
  $('btn-quit').onclick = () => handlers.quit();
}
