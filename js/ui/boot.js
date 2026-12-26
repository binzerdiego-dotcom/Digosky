/* Ladebildschirm (#boot in index.html): deckt die Seite ab, bis das Spiel geladen ist und das Gelände hinter dem
   Hauptmenü steht – sonst sieht man erst ein Menü ohne Funktion und danach schwebende Bäume.
   Den ersten Teil des Balkens füllt das Lade-Skript in index.html (Module holen und starten), den Rest dieses
   Modul (Gelände der Menü-Szene). Scheitert das Laden, zeigt das Lade-Skript dort eine Meldung. */
const el = document.getElementById('boot');
const fill = document.getElementById('boot-fill'), text = document.getElementById('boot-text');
const menu = document.getElementById('menu');

const FROM = 0.7;            // so weit füllt das Lade-Skript den Balken
const FINE = 12;             // ab dieser Gelände-Stufe gilt die Szene als fein genug für den vollen Balken
const MAX_MS = 10000;        // länger wartet niemand: danach geht es auch mit grobem Gelände ins Menü
let on = !!el, t0 = 0, level = 0, steady = 0;

/* Solange der Ladebildschirm steht, nimmt das Menü dahinter keine Tasten und Knöpfe an */
if (on && menu) menu.inert = true;
/* Notbremse: Kommt (z. B. wegen eines Fehlers) nie ein Bild, bleibt der Ladebildschirm trotzdem nicht ewig stehen */
if (on) setTimeout(() => { if (on) finish(); }, 20000);

export const bootActive = () => on;

/* Pro Bild im Hauptmenü: info = terrain.workerInfo(). Fertig, wenn das Gelände fein genug ist, die feinste
   gezeigte Stufe 30 Bilder lang nicht mehr wächst und nichts mehr in Arbeit ist (wie die Abdeckung beim Ankommen
   auf einem Planeten). Ohne die Mindest-Stufe wäre schon vor der ersten Kachel „alles ruhig“. */
export function bootTick(info) {
  if (!on) return;
  if (!t0) { t0 = performance.now(); text.textContent = 'Baue die Welt …'; }
  if (info.maxL > level || info.pend > 0) { level = Math.max(level, info.maxL); steady = 0; } else steady++;
  fill.style.transform = `scaleX(${FROM + (1 - FROM) * Math.min(1, level / FINE)})`;
  if ((level >= FINE && steady > 30) || performance.now() - t0 > MAX_MS) finish();
}

function finish() {
  on = false;
  fill.style.transform = 'scaleX(1)';
  el.classList.add('done');                       // blendet weich aus (css/style.css)
  setTimeout(() => el.remove(), 900);
  if (menu) {
    menu.inert = false;
    // Der Fokus fürs Bedienen mit Tastatur und Gamepad ging beim Sperren verloren
    if (!menu.hidden) menu.querySelector('.menu-list .btn:not([hidden])')?.focus({ preventScroll: true });
  }
}
