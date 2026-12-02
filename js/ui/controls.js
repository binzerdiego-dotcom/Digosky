/* Einstellungen „Steuerung“: jede Aktion für Tastatur/Maus und Gamepad umbelegen, Empfindlichkeit,
   Y-Achse umkehren, Vibration, alles zurücksetzen. Belegt man eine Taste, die im selben Zustand schon
   benutzt wird, tauschen die beiden Aktionen ihre Tasten (keine Aktion verliert still ihre Taste). */
import {
  ACTIONS, bindingOf, keyName, padName, rebind, resetBindings, captureNext, cancelCapture, capturing,
  inputSettings, setInputSetting, setInputBlocked,
} from '../core/input.js';
import { openScreen, closeScreen, setEscBlock } from './screens.js';
import { confirmTwice, fillRange } from './widgets.js';

const $ = (id) => document.getElementById(id);
const screen = $('controls'), list = $('bind-list'), msg = $('bind-msg');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function kbText(a) {
  const keys = bindingOf(a.id).keys;
  return keys.length ? keys.map(keyName).join(' / ') : '–';
}

function render() {
  let html = '', group = '';
  for (const a of ACTIONS) {
    if (a.group !== group) { group = a.group; html += `<h3>${esc(group)}</h3>`; }
    html += `<div class="bind"><span>${esc(a.label)}</span>
      <button class="btn sm key-btn${bindingOf(a.id).keys.length ? '' : ' empty'}" data-id="${a.id}" data-dev="kb">${esc(kbText(a))}</button>
      <button class="btn sm key-btn${bindingOf(a.id).pad || !a.pad ? '' : ' empty'}" data-id="${a.id}" data-dev="pad">${esc(padName(bindingOf(a.id).pad))}</button></div>`;
  }
  list.innerHTML = html;
  const c = inputSettings();
  $('opt-sens').value = c.sens; $('out-sens').textContent = (+c.sens).toFixed(2);
  $('opt-padsens').value = c.padSens; $('out-padsens').textContent = (+c.padSens).toFixed(2);
  $('opt-invert').checked = c.invertY;
  $('opt-rumble').checked = c.rumble;
  fillRange($('opt-sens')); fillRange($('opt-padsens'));
}

function startCapture(btn) {
  if (capturing()) cancelCapture();
  list.querySelectorAll('.waiting').forEach((b) => b.classList.remove('waiting'));
  const id = btn.dataset.id, dev = btn.dataset.dev, a = ACTIONS.find((x) => x.id === id);
  btn.classList.add('waiting');
  btn.textContent = dev === 'kb' ? 'Taste drücken …' : 'Knopf drücken …';
  msg.textContent = 'Esc bricht ab.';
  captureNext(dev, (code) => {
    msg.textContent = '';
    if (code) {
      const r = rebind(id, dev, code);
      const name = dev === 'kb' ? keyName(code) : padName(code);
      if (r && r.lost) msg.textContent = `„${name}“ war bei „${r.other.label}“ – diese Aktion hat jetzt keine Taste mehr (rot markiert).`;
      else if (r) msg.textContent = `„${name}“ war bei „${r.other.label}“ – die beiden Aktionen haben getauscht.`;
      else if (a.fixedKey) msg.textContent = `${keyName(a.fixedKey)} bleibt zusätzlich für „${a.label}“ belegt.`;
    }
    render();
    const again = list.querySelector(`[data-id="${id}"][data-dev="${dev}"]`);
    again?.focus({ preventScroll: true });
  });
}

export function openControls() {
  setInputBlocked(true);
  msg.textContent = '';
  render();
  openScreen(screen, { focus: $('btn-controls-done'), onClose() { cancelCapture(); setInputBlocked(false); } });
}
export const closeControls = () => closeScreen(screen);
export const controlsOpen = () => !screen.hidden;

export function initControls() {
  list.addEventListener('click', (e) => { const b = e.target.closest('.key-btn'); if (b) startCapture(b); });
  $('btn-controls-done').onclick = closeControls;
  setEscBlock(capturing);            // während des Umbelegens bricht Esc nur das Umbelegen ab
  $('btn-bind-reset').onclick = (e) => confirmTwice(e.currentTarget, 'Wirklich alles zurücksetzen?', () => {
    resetBindings(); render(); msg.textContent = 'Standardbelegung wiederhergestellt.';
  });
  $('opt-sens').oninput = (e) => { setInputSetting('sens', +e.target.value); $('out-sens').textContent = (+e.target.value).toFixed(2); };
  $('opt-padsens').oninput = (e) => { setInputSetting('padSens', +e.target.value); $('out-padsens').textContent = (+e.target.value).toFixed(2); };
  $('opt-invert').onchange = (e) => setInputSetting('invertY', e.target.checked);
  $('opt-rumble').onchange = (e) => setInputSetting('rumble', e.target.checked);
}
