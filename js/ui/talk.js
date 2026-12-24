/* Gespräche (Prompt 18): Fenster am unteren Bildrand mit Porträt, Name, einem kurzen Satz und Antworten zum Wählen.
   Ein Gespräch ist { who, name, sub, start, nodes, parts?, done? }; ein Knoten { text, stage?, cost?, choices } oder eine Funktion,
   die ihn liefert. Eine Antwort: { label, sub?, to (nächster Knoten) | end, act?, primary?, off? }.
   Benutzt vom Bordcomputer und beim Anfunken (js/player/missions.js), später von allen NPCs. */
import { portrait } from './portraits.js';
import { resourceIcon } from './inventory.js';
import { openScreen, closeScreen } from './screens.js';
import { RESOURCES } from '../world/resources.js';
import { sourceOf } from '../player/missions.js';
import { radioBlip } from '../audio/audio.js';

const $ = (id) => document.getElementById(id);
const screen = $('talk');
const CPS = 48;
let T = null, node = null, text = '', shown = 0, timer = 0, haveOf = () => 0;

/* Zeichen für Zeichen; läuft mit eigener Uhr, weil das Spiel dabei stillsteht */
function type() {
  const a = Math.floor(shown); shown = Math.min(text.length, shown + CPS / 30);
  const b = Math.floor(shown);
  $('ta-text').firstChild.textContent = text.slice(0, b); $('ta-text').lastChild.textContent = text.slice(b);
  if (Math.floor(b / 3) > Math.floor(a / 3)) radioBlip(T.who);
  if (shown >= text.length) stopType();
}
function stopType() { clearInterval(timer); timer = 0; shown = text.length; $('ta-text').firstChild.textContent = text; $('ta-text').lastChild.textContent = ''; screen.classList.remove('speaking'); }

function show(id) {
  const n = T.nodes[id];
  node = typeof n === 'function' ? n() : n;
  text = node.text; shown = 0;
  $('ta-text').innerHTML = '<span></span><i></i>';
  $('ta-text').lastChild.textContent = text;
  // Material: Zeilen mit Vorrat und Herkunft; darüber, wie weit die Reparatur ist
  const part = (p, i) => `<span class="${i < node.stage ? 'ok' : i === node.stage ? 'now' : ''}"><i></i>${p}</span>`;
  const steps = node.stage != null && T.parts ? `<div class="ta-steps">${T.parts.map(part).join('')}</div>` : '';
  const need = ([r, k]) => {
    const h = Math.min(k, haveOf(r)), s = sourceOf(r), from = s.text + (s.level > 1 ? ` · ab Level ${s.level}` : '');
    return `<span class="ta-res${h >= k ? ' ok' : ''}">${resourceIcon(r, 34)}
      <span><b>${RESOURCES[r].name}</b><small>${h >= k ? 'Bereit' : from}</small></span><em>${h}/${k}</em></span>`;
  };
  $('ta-extra').innerHTML = steps + (node.cost ? `<div class="ta-cost">${Object.entries(node.cost).map(need).join('')}</div>` : '');
  $('ta-extra').hidden = !steps && !node.cost;
  const button = (c, i) => `<button class="btn${c.primary ? ' primary' : ''}" data-c="${i}"${c.end && !c.primary ? ' data-back' : ''}${c.off ? ' disabled' : ''}>
    <span class="lbl">${c.label}${c.sub ? `<small>${c.sub}</small>` : ''}</span></button>`;
  $('ta-choices').innerHTML = node.choices.map(button).join('');
  clearInterval(timer); timer = setInterval(type, 1000 / 30);
  screen.classList.add('speaking');
  const first = $('ta-choices').querySelector('.btn:not([disabled])');
  if (!screen.hidden) first?.focus({ preventScroll: true });
  return first;
}

/* have(id) = Vorrat (Inventar und Lager) */
export function openTalk(t, have, onClose) {
  T = t; haveOf = have;
  $('ta-face').innerHTML = portrait(t.who); $('ta-name').textContent = t.name; $('ta-sub').textContent = t.sub || '';
  const focus = show(t.start);
  openScreen(screen, { focus, onClose: () => { stopType(); const d = T?.done; T = null; onClose?.(); d?.(); } });
}
export function initTalk() {
  screen.addEventListener('click', (e) => {
    const b = e.target.closest('[data-c]');
    if (!b) { if (timer) stopType(); return; }            // Klick ins Fenster: Text sofort ganz zeigen
    const c = node.choices[+b.dataset.c];
    if (!c || c.off) return;
    if (c.end) { closeScreen(screen); c.act?.(); return; }
    c.act?.(); show(c.to);
  });
}
