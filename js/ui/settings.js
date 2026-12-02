/* Fenster „Einstellungen“: Grafikqualität, Sichtfeld, Vignette, Leistungsanzeige und der Weg zur
   Tastenbelegung. Werte liegen in den gespeicherten Einstellungen (Spielstand, Abschnitt settings). */
import { settings, saveSettings } from '../core/save.js';
import { QUALITY, QUALITY_ORDER, setFov } from '../render/renderer.js';
import { openScreen, closeScreen } from './screens.js';
import { openControls } from './controls.js';
import { fillRange } from './widgets.js';
import { debugOn, toggleDebug } from './hud.js';

const $ = (id) => document.getElementById(id);
const screen = $('settings');
const DESC = {
  niedrig: 'Für schwache Rechner: kurze Grasweite, einfache Schatten, keine Nachbearbeitung.',
  mittel: 'Ausgewogen: weiche Schatten, mittlere Grasweite.',
  hoch: 'Empfohlen: Umgebungsverdeckung, scharfe Schatten, dichtes Gras.',
  ultra: 'Für starke Grafikkarten: volle Auflösung, feinste Schatten, maximale Grasweite.',
};
export const DEFAULT_FOV = 62;
let applyGfx = () => {};

/* Gespeicherte Anzeige-Einstellungen anwenden (beim Start) */
export function applyDisplaySettings() {
  const s = settings();
  setFov(s.fov ?? DEFAULT_FOV);
  $('vignette').classList.toggle('off', s.vignette === false);
}

function render() {
  const s = settings(), q = QUALITY[s.gfx] ? s.gfx : 'hoch';
  $('set-quality').querySelectorAll('.btn').forEach((b) => b.classList.toggle('on', b.dataset.q === q));
  $('quality-desc').textContent = DESC[q];
  $('set-fov').value = s.fov ?? DEFAULT_FOV; $('out-fov').textContent = $('set-fov').value + '°'; fillRange($('set-fov'));
  $('set-vignette').checked = s.vignette !== false;
  $('set-perf').checked = debugOn();
}

export function openSettings() {
  render();
  openScreen(screen, { focus: $('set-quality').querySelector('.on') });
}
export const settingsOpen = () => !screen.hidden;

/* gfx(name) wendet die Grafikqualität an (liegt in main.js, weil Gras und Renderer betroffen sind) */
export function initSettings({ gfx }) {
  applyGfx = gfx;
  $('set-quality').innerHTML = QUALITY_ORDER.map((k) => `<button class="btn" data-q="${k}">${QUALITY[k].label}</button>`).join('');
  $('set-quality').addEventListener('click', (e) => {
    const b = e.target.closest('[data-q]');
    if (b) { applyGfx(b.dataset.q); render(); b.focus({ preventScroll: true }); }
  });
  $('set-fov').oninput = (e) => {
    settings().fov = +e.target.value; setFov(+e.target.value);
    $('out-fov').textContent = e.target.value + '°';
  };
  $('set-fov').onchange = () => saveSettings();
  $('set-vignette').onchange = (e) => { settings().vignette = e.target.checked; saveSettings(); applyDisplaySettings(); };
  $('set-perf').onchange = (e) => { if (e.target.checked !== debugOn()) toggleDebug(); };
  $('btn-open-controls').onclick = () => openControls();
  $('btn-settings-done').onclick = () => closeScreen(screen);
  applyDisplaySettings();
}
