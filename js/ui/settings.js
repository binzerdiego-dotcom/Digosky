/* Fenster „Einstellungen“: Grafikqualität, Sichtfeld, Vignette, Leistungsanzeige, Lautstärke und der Weg zur
   Tastenbelegung. Werte liegen in den gespeicherten Einstellungen (Spielstand, Abschnitt settings). */
import { settings, saveSettings } from '../core/save.js';
import { QUALITY, QUALITY_ORDER, setFov } from '../render/renderer.js';
import { openScreen, closeScreen } from './screens.js';
import { openControls } from './controls.js';
import { fillRange } from './widgets.js';
import { debugOn, toggleDebug } from './hud.js';
import { setVolume, volumeBlip, DEFAULT_VOLUME } from '../audio/audio.js';

const $ = (id) => document.getElementById(id);
const screen = $('settings');
const DESC = {
  niedrig: 'Für schwache Rechner: kurze Grasweite, einfache Schatten, keine Nachbearbeitung.',
  mittel: 'Ausgewogen: weiche Schatten, mittlere Grasweite.',
  hoch: 'Empfohlen: scharfe Schatten, dichtes Gras, weite Sicht.',
  ultra: 'Für starke Grafikkarten: volle Auflösung, Umgebungsverdeckung, feinste Schatten, maximale Grasweite.',
};
export const DEFAULT_FOV = 62;
let applyGfx = () => {};

/* Gespeicherte Anzeige-Einstellungen anwenden (beim Start) */
export function applyDisplaySettings() {
  const s = settings();
  setFov(s.fov ?? DEFAULT_FOV);
  $('vignette').classList.toggle('off', s.vignette === false);
}
/* Lautstärke (Regler 0..1) aus den Einstellungen; fehlt sie oder ist sie kaputt, gilt der Standard */
const volumeOf = (s) => (Number.isFinite(s.volume) ? Math.max(0, Math.min(1, s.volume)) : DEFAULT_VOLUME);

function render() {
  const s = settings(), q = QUALITY[s.gfx] ? s.gfx : 'hoch';
  $('set-quality').querySelectorAll('.btn').forEach((b) => b.classList.toggle('on', b.dataset.q === q));
  $('quality-desc').textContent = DESC[q];
  $('set-fov').value = s.fov ?? DEFAULT_FOV; $('out-fov').textContent = $('set-fov').value + '°'; fillRange($('set-fov'));
  $('set-vignette').checked = s.vignette !== false;
  $('set-perf').checked = debugOn();
  $('set-volume').value = Math.round(volumeOf(s) * 100); $('out-volume').textContent = $('set-volume').value + ' %'; fillRange($('set-volume'));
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
  // Lautstärke: wirkt sofort, ein kurzer Probeton zeigt die neue Stärke (beim Ziehen höchstens alle 0,15 s)
  // Gespeichert wird kurz nach der letzten Änderung (das Gamepad meldet kein „fertig“ wie die Maus)
  let blipT = 0, saveT = 0;
  $('set-volume').oninput = (e) => {
    settings().volume = +e.target.value / 100; setVolume(settings().volume);
    $('out-volume').textContent = e.target.value + ' %'; fillRange(e.target);
    if (performance.now() - blipT > 150) { blipT = performance.now(); volumeBlip(); }
    clearTimeout(saveT); saveT = setTimeout(saveSettings, 400);
  };
  setVolume(volumeOf(settings()));
  $('btn-open-controls').onclick = () => openControls();
  $('btn-settings-done').onclick = () => closeScreen(screen);
  applyDisplaySettings();
}
