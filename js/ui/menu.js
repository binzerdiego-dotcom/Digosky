/* Hauptmenü (Weiterspielen, Neue Welt, Welten, Einstellungen, Mitspielen) und Pausenmenü.
   Weltenliste (Prompt 12): Vorschaubild, Ort, Spielzeit; Welten spielen, umbenennen und löschen.
   Charakter-Editor (Prompt 13) auf der Seite „Neue Welt“: Anzug, Farbe, Haut, Frisur, Haare, Visier; die Figur
   steht dabei rechts in der Szene (main.js). Die bewegte Szene dahinter steuert main.js (Zustand „menu“). */
import { listWorlds, lastWorld, createWorld, deleteWorld, renameWorld, hasLegacySave, currentWorld } from '../core/save.js';
import { device } from '../core/input.js';
import { confirmTwice } from './widgets.js';
import { SUITS, ACCENTS, SKINS, HAIRS, HAIR_COLORS, VISORS, DEFAULT_LOOK } from '../models/astronaut.js';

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
/* Wo man in dieser Welt zuletzt war (Station oder Planet) */
const placeOf = (w) => w.data?.planet ? w.data.planet.station || w.data.planet.name : 'Noch nicht betreten';

/* ---------- Charakter-Editor ---------- */
let draft = { ...DEFAULT_LOOK };
const hexCss = (c) => '#' + c.toString(16).padStart(6, '0');
const ED = {
  suit: { el: 'ed-suit', names: SUITS.map((x) => x.name) },
  accent: { el: 'ed-accent', colors: ACCENTS },
  skin: { el: 'ed-skin', colors: SKINS },
  hair: { el: 'ed-hair', names: HAIRS },
  hairColor: { el: 'ed-hairColor', colors: HAIR_COLORS },
  visor: { el: 'ed-visor', names: VISORS.map((v) => v.name) },
};
function renderEditor() {
  for (const k in ED) {
    const e = ED[k], box = $(e.el);
    box.innerHTML = e.names
      ? e.names.map((n, i) => `<button type="button" class="btn${draft[k] === i ? ' on' : ''}" data-k="${k}" data-i="${i}">${n}</button>`).join('')
      : e.colors.map((c, i) => `<button type="button" class="btn${draft[k] === i ? ' on' : ''}" style="--c:${hexCss(c)}" data-k="${k}" data-i="${i}" aria-label="Farbe ${i + 1}"></button>`).join('');
  }
  $('ed-hairColor').closest('.ed-row').style.opacity = draft.hair === 3 ? 0.45 : 1;
}
function setDraft(k, i) {
  draft[k] = i;
  for (const b of $(ED[k].el).children) b.classList.toggle('on', +b.dataset.i === i);
  $('ed-hairColor').closest('.ed-row').style.opacity = draft.hair === 3 ? 0.45 : 1;
  handlers.look?.({ ...draft });
}
/* Zufällige Figur (nur Aussehen, gehört nicht zur Welt – darum Math.random) */
function randomDraft() {
  const r = (n) => Math.floor(Math.random() * n);
  draft = { suit: r(SUITS.length), accent: r(ACCENTS.length), skin: r(SKINS.length), hair: r(HAIRS.length), hairColor: r(HAIR_COLORS.length), visor: r(VISORS.length) };
  renderEditor();
  handlers.look?.({ ...draft });
}

function page(name) {
  for (const k in pages) pages[k].hidden = k !== name;
  handlers?.editor?.(name === 'new');
  menu.classList.toggle('wide-side', name === 'worlds');
  menu.classList.toggle('editing', name === 'new');
  $('menu-msg').textContent = '';
  if (name === 'worlds') renderWorlds();
  const first = pages[name].querySelector('input, .btn:not([hidden])');
  first?.focus({ preventScroll: true });
}

function renderWorlds() {
  const L = listWorlds(), box = $('world-list');
  if (!L.length) { box.innerHTML = '<div class="empty">Noch keine Welten. Erschaffe deine erste!</div>'; return; }
  box.innerHTML = L.map((w) => `<div class="world" data-id="${w.id}">
    <span class="thumb" data-play="${w.id}" title="Spielen">${w.thumb ? `<img src="${w.thumb}" alt="">` : '<svg class="ic"><use href="#i-planet"/></svg>'}</span>
    <div class="winfo"><b class="wname">${esc(w.name)}</b>
      <small class="wplace"><svg class="ic"><use href="#i-pin"/></svg>${esc(placeOf(w))}</small>
      <small>${fmtTime(w.playTime)} gespielt · ${fmtDate(w.updated)}</small>
      <div class="wact">
        <button class="btn sm primary" data-play="${w.id}"><svg class="ic"><use href="#i-play"/></svg>Spielen</button>
        <button class="btn sm icon" data-ren="${w.id}" title="Umbenennen" aria-label="Welt umbenennen"><svg class="ic"><use href="#i-edit"/></svg></button>
        <button class="btn sm icon danger" data-del="${w.id}" title="Welt löschen" aria-label="Welt löschen"><svg class="ic"><use href="#i-trash"/></svg></button>
      </div></div></div>`).join('');
}

/* Umbenennen direkt in der Liste: Name wird zum Eingabefeld, Enter oder Verlassen übernimmt, Esc bricht ab */
function startRename(id) {
  const row = $('world-list').querySelector(`.world[data-id="${id}"]`), nameEl = row?.querySelector('.wname');
  if (!nameEl) return;
  const inp = document.createElement('input');
  inp.className = 'wrename'; inp.maxLength = 32; inp.value = nameEl.textContent; inp.autocomplete = 'off';
  nameEl.replaceWith(inp);
  inp.focus(); inp.select();
  let done = false;
  const finish = (keep) => {
    if (done) return;
    done = true;
    if (keep && inp.value.trim() && inp.value.trim() !== nameEl.textContent) {
      renameWorld(id, inp.value);
      $('menu-msg').textContent = 'Welt umbenannt.';
    }
    renderWorlds(); refreshMenu();
    $('world-list').querySelector(`[data-ren="${id}"]`)?.focus({ preventScroll: true });
  };
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
  });
  inp.addEventListener('blur', () => finish(true));
}

export function refreshMenu() {
  const lw = lastWorld();
  $('btn-continue').hidden = !lw;
  // Ohne Spielstand ist „Neue Welt“ der Hauptknopf
  $('btn-new').classList.toggle('primary', !lw);
  $('btn-new').classList.toggle('big', !lw);
  if (lw) $('continue-info').textContent = lw.name + ' · ' + placeOf(lw) + ' · ' + fmtTime(lw.playTime);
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
  // Tutorial (Prompt 15): überspringen, solange es läuft; neu starten, wenn es vorbei ist
  const tut = handlers?.tutorial?.();
  $('btn-tut-skip').hidden = !tut || !tut.active;
  $('btn-tut-restart').hidden = !tut || tut.active;
  $('btn-bases').hidden = !handlers?.bases || !w;
  $('btn-log').hidden = !handlers?.logbook || !w;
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

/* handlers: { play(worldId), resume(), quit(), settings(btn), tutorial() → { active }, tutSkip(), tutRestart(), bases(), logbook() } */
export function initMenu(h) {
  handlers = h;
  $('btn-continue').onclick = () => { const w = lastWorld(); if (w) handlers.play(w.id); };
  $('btn-new').onclick = () => { $('new-name').value = ''; draft = { ...DEFAULT_LOOK }; renderEditor(); handlers.look?.({ ...draft }); page('new'); };
  $('menu-new').addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]');
    if (b) setDraft(b.dataset.k, +b.dataset.i);
  });
  $('ed-random').onclick = randomDraft;
  $('btn-worlds').onclick = () => page('worlds');
  $('btn-settings-main').onclick = () => handlers.settings();
  $('btn-multi').onclick = () => { $('menu-msg').textContent = 'Zusammen spielen kommt in einem späteren Update.'; };
  document.querySelectorAll('#menu .back').forEach((b) => (b.onclick = () => page('main')));
  const create = () => { const w = createWorld($('new-name').value, draft); handlers.play(w.id); };
  $('btn-create').onclick = create;
  $('new-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') create(); });
  $('world-list').addEventListener('click', (e) => {
    const p = e.target.closest('[data-play]'), d = e.target.closest('[data-del]'), rn = e.target.closest('[data-ren]');
    if (p) handlers.play(p.dataset.play);
    if (rn) startRename(rn.dataset.ren);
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
  $('btn-tut-skip').onclick = (e) => confirmTwice(e.currentTarget, 'Wirklich überspringen?', () => { handlers.tutSkip(); handlers.resume(); });
  $('btn-tut-restart').onclick = () => { handlers.tutRestart(); handlers.resume(); };
  $('btn-settings').onclick = () => handlers.settings();
  $('btn-bases').onclick = () => handlers.bases?.();
  $('btn-log').onclick = () => handlers.logbook?.();
  $('btn-quit').onclick = () => handlers.quit();
}
