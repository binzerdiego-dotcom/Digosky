/* Hauptmenü (Weiterspielen, Neue Welt, Welten, Einstellungen, Mitspielen) und Pausenmenü.
   Die bewegte Szene dahinter steuert main.js (Zustand „menu“). */
import { VERSION } from '../core/version.js';
import { listWorlds, lastWorld, createWorld, deleteWorld, hasLegacySave, currentWorld } from '../core/save.js';
import { device } from '../core/input.js';
import { confirmTwice } from './widgets.js';

const $ = (id) => document.getElementById(id);
const menu = $('menu'), pause = $('pause');
const pages = { main: $('menu-main'), new: $('menu-new'), worlds: $('menu-worlds') };
let handlers = null, keysFor = '';

export function fmtTime(s) {
  s = Math.floor(s || 0);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? h + ' h ' + m + ' min' : m ? m + ' min' : s + ' s';
}
function fmtDate(t) { return new Date(t).toLocaleString('de-CH', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function page(name) {
  for (const k in pages) pages[k].hidden = k !== name;
  $('menu-msg').textContent = '';
  if (name === 'worlds') renderWorlds();
  const first = pages[name].querySelector('input, .btn:not([hidden])');
  first?.focus({ preventScroll: true });
}

function renderWorlds() {
  const L = listWorlds(), box = $('world-list');
  if (!L.length) { box.innerHTML = '<div class="empty">Noch keine Welten. Erschaffe deine erste!</div>'; return; }
  box.innerHTML = L.map((w) => `<div class="world"><div><b>${esc(w.name)}</b><small>${fmtTime(w.playTime)} gespielt · ${fmtDate(w.updated)}</small></div>
    <button class="btn sm primary" data-play="${w.id}"><svg class="ic"><use href="#i-play"/></svg>Spielen</button>
    <button class="btn sm icon danger" data-del="${w.id}" title="Welt löschen" aria-label="Welt löschen"><svg class="ic"><use href="#i-trash"/></svg></button></div>`).join('');
}

export function refreshMenu() {
  const lw = lastWorld();
  $('btn-continue').hidden = !lw;
  // Ohne Spielstand ist „Neue Welt“ der Hauptknopf
  $('btn-new').classList.toggle('primary', !lw);
  $('btn-new').classList.toggle('big', !lw);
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
  if (!v) return;
  const w = currentWorld();
  $('pause-world').textContent = w ? w.name : 'Pause';
  $('pause-info').textContent = w ? fmtTime(w.playTime) + ' gespielt' : '';
  $('btn-resume').focus({ preventScroll: true });
}
export const menuOpen = () => !menu.hidden;

/* Tastenhilfe unten rechts: passt sich dem zuletzt benutzten Gerät an */
export function menuTick() {
  if (menu.hidden) return;
  const k = device.last === 'pad' ? device.style : 'kb';
  if (k === keysFor) return;
  keysFor = k;
  const [ok, back] = k === 'kb' ? ['Enter', 'Esc'] : k === 'ps' ? ['✕', '○'] : ['A', 'B'];
  $('menu-keys').innerHTML = `<span><kbd>${ok}</kbd> Auswählen</span><span><kbd>${back}</kbd> Zurück</span>`;
}

/* handlers: { play(worldId), resume(), quit(), settings(btn) } */
export function initMenu(h) {
  handlers = h;
  document.querySelectorAll('.ver').forEach((e) => (e.textContent = VERSION));
  $('btn-continue').onclick = () => { const w = lastWorld(); if (w) handlers.play(w.id); };
  $('btn-new').onclick = () => { $('new-name').value = ''; page('new'); };
  $('btn-worlds').onclick = () => page('worlds');
  $('btn-settings-main').onclick = () => handlers.settings();
  $('btn-multi').onclick = () => { $('menu-msg').textContent = 'Zusammen spielen kommt in einem späteren Update.'; };
  document.querySelectorAll('#menu .back').forEach((b) => (b.onclick = () => page('main')));
  const create = () => { const w = createWorld($('new-name').value); handlers.play(w.id); };
  $('btn-create').onclick = create;
  $('new-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') create(); });
  $('world-list').addEventListener('click', (e) => {
    const p = e.target.closest('[data-play]'), d = e.target.closest('[data-del]');
    if (p) handlers.play(p.dataset.play);
    if (d) {
      confirmTwice(d, 'Löschen?', () => {
        deleteWorld(d.dataset.del); renderWorlds(); refreshMenu();
        $('menu-msg').textContent = 'Welt gelöscht.';
        if (!listWorlds().length) page('main');
      });
    }
  });
  addEventListener('keydown', (e) => {
    if (menuOpen() && e.code === 'Escape' && pages.main.hidden) { e.preventDefault(); page('main'); }
  });
  $('btn-resume').onclick = () => handlers.resume();
  $('btn-settings').onclick = () => handlers.settings();
  $('btn-quit').onclick = () => handlers.quit();
}
