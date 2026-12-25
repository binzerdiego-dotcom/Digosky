/* Funk (Prompt 18): kleine Sprechblase am rechten unteren Rand mit Porträt. Der Text erscheint Buchstabe für
   Buchstabe mit leisen Tönen, bleibt kurz stehen, dann kommt der nächste Spruch. Das Spiel läuft weiter; in der
   Pause und in Fenstern steht auch der Funk still. */
import { portrait } from './portraits.js';
import { radioOpen, radioBlip } from '../audio/audio.js';

const $ = (id) => document.getElementById(id);
const el = $('hud-radio');
export const SPEAKER = { nara: 'Nara', libelle: 'Bordcomputer' };
const CPS = 34;                               // Buchstaben je Sekunde
let queue = [], cur = null, shown = 0, hold = 0, gap = 0, who = '', later = [], talk = false, quiet = 0;

/* Neue Sprüche verdrängen alte, die noch warten (sie stehen im Logbuch); der laufende wird fertig gesprochen */
export function radioSay(lines) { if (talk) { later = [...lines]; return; } queue = [...lines]; if (cur && shown >= cur.text.length) hold = Math.min(hold, 0.6); }
export function radioClear() { queue = []; later = []; talk = false; quiet = 0; cur = null; hold = gap = 0; el.classList.remove('on', 'speaking'); }
/* Gespräch mit einem Schiff (Prompt 21): sofort umschalten; was die Geschichte gerade erzählt, kommt danach (radioResume).
   Zeile: { who, text, face (Bild als HTML), quiet (Stimme kommt von woanders) } */
export function radioNow(lines) { talk = true; later.push(...[cur, ...queue].filter((l) => l && !l.face)); cur = null; hold = gap = 0; queue = [...lines]; next(); gap = 0; }
/* after: noch so viele Sekunden warten (ein Streit im Flug geht vor) */
export function radioResume(after = 0) { if ((quiet = after) > 0) return; talk = false; queue.push(...later); later = []; }
export function radioFace(name, html) { if (who === name) $('ra-face').innerHTML = html; }
export const radioBusy = () => !!cur || queue.length > 0;

function next() {
  cur = queue.shift();
  const fresh = !el.classList.contains('on');
  if (cur.who !== who || cur.face) { who = cur.who; $('ra-face').innerHTML = cur.face || portrait(who); }
  $('ra-name').textContent = SPEAKER[cur.who] || cur.who;
  // Der ganze Text steht von Anfang an da (unsichtbar), damit die Zeilen beim Tippen nicht springen
  $('ra-text').innerHTML = '<span></span><i></i>';
  $('ra-text').lastChild.textContent = cur.text;
  shown = 0; hold = 1.7 + cur.text.length * 0.028; gap = fresh ? 0.45 : 0;
  el.classList.add('on');
  if (fresh) radioOpen();
}

export function radioTick(dt) {
  if (quiet > 0 && (quiet -= dt) <= 0) radioResume();
  if (!cur) { if (!queue.length) return; next(); }
  if (dt <= 0) return;
  if (gap > 0) { gap -= dt; return; }
  const n = cur.text.length;
  if (shown < n) {
    const a = Math.floor(shown); shown = Math.min(n, shown + dt * CPS);
    const b = Math.floor(shown);
    if (b > a) {
      $('ra-text').firstChild.textContent = cur.text.slice(0, b); $('ra-text').lastChild.textContent = cur.text.slice(b);
      if (Math.floor(b / 3) > Math.floor(a / 3) && /\S/.test(cur.text[b - 1]) && !cur.quiet) radioBlip(cur.face ? 'libelle' : who);
    }
    el.classList.toggle('speaking', shown < n);
    return;
  }
  if ((hold -= dt) > 0) return;
  cur = null;
  if (!queue.length) el.classList.remove('on');
}
