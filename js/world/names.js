/* Namensgenerator für Sternsysteme, Planeten, Monde, Städte und Orte.
   Namen werden aus Silben gebaut (weich und gut aussprechbar), alles aus einem Zufallsgenerator mit Seed:
   gleicher Seed → gleicher Name. Läuft ohne three.js (später auch im Web Worker). */

const START = ['a', 'al', 'an', 'ar', 'as', 'be', 'bra', 'ca', 'cor', 'da', 'del', 'do', 'e', 'el', 'en', 'fa', 'fe', 'ga', 'hal', 'he',
  'i', 'il', 'ka', 'kel', 'ko', 'la', 'le', 'lu', 'ma', 'mer', 'mi', 'mo', 'na', 'ne', 'no', 'o', 'or', 'pa', 'pe', 'qua', 'ra', 're',
  'ri', 'ro', 'sa', 'se', 'si', 'so', 'ta', 'te', 'tha', 'ti', 'to', 'u', 'va', 've', 'vi', 'xa', 'ya', 'ze', 'zo'];
const MID = ['ba', 'da', 'del', 'di', 'ga', 'ka', 'la', 'lan', 'le', 'li', 'lo', 'ma', 'mi', 'na', 'ni', 'no', 'ra', 're', 'ri', 'ro',
  'sa', 'se', 'ta', 'te', 'ti', 'va', 've', 'vi', 'ya', 'za', 'ri', 'nar', 'mel', 'dor'];
const END = ['a', 'ar', 'as', 'ea', 'el', 'en', 'eon', 'er', 'es', 'ia', 'is', 'ix', 'on', 'or', 'os', 'um', 'un', 'us', 'ys', 'ara',
  'ion', 'ira', 'ora', 'ura', 'eth', 'ath', 'ul', 'ix', 'yn', 'ae'];

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const GREEK = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta', 'Iota', 'Kappa', 'Lambda', 'Sigma', 'Omega'];

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* Ein Wort aus 2–3 Silben, ohne hässliche Doppelungen (z. B. „aa“, „rr“ am Übergang) */
export function word(r, minSyl = 2, maxSyl = 3) {
  const n = r.int(minSyl, maxSyl);
  let w = r.pick(START);
  for (let i = 1; i < n - 1; i++) w = join(w, r.pick(MID));
  w = join(w, r.pick(END));
  if (w.length < 4) w = join(w, r.pick(MID) + r.pick(['n', 's', 'r', 'th']));   // keine Zwei-Buchstaben-Namen
  return cap(w);
}
function join(a, b) {
  const x = a[a.length - 1], y = b[0];
  if (x === y) return a + b.slice(1);
  if (isVowel(x) && isVowel(y) && isVowel(a[a.length - 2] || '')) return a + b.slice(1);
  return a + b;
}
const isVowel = (c) => 'aeiouy'.includes(c);

/* Sternsystem: meist ein eigener Name, manchmal mit Katalog-Zusatz */
export function systemName(r) {
  const base = word(r, 2, 3), k = r();
  if (k < 0.12) return base + ' ' + r.pick(GREEK);
  if (k < 0.22) return base + '-' + r.int(2, 99);
  return base;
}

/* Planet: eigener Name oder Systemname mit römischer Zahl */
export function planetName(r, system, index) {
  return r() < 0.55 ? word(r, 2, 3) : system + ' ' + (ROMAN[index] ?? index + 1);
}
export function moonName(r, planet, index) {
  return r() < 0.6 ? word(r, 2, 2) : planet + ' ' + String.fromCharCode(97 + index);
}

/* Städte: Silbenwort mit gelegentlich einem Zusatz (Hafen, Neu-, -heim …) */
const CITY_PRE = ['Neu-', 'Port ', 'Alt-', 'Hoch-', 'Fort '];
const CITY_POST = ['heim', 'burg', 'stadt', 'hafen', 'tal', 'feld', 'furt'];
export function cityName(r) {
  const k = r();
  if (k < 0.2) return r.pick(CITY_PRE) + word(r, 2, 2);
  if (k < 0.45) return word(r, 1, 2).replace(/[aeiouy]+$/, '') + r.pick(CITY_POST);
  return word(r, 2, 3);
}

/* Orte in der Landschaft: „Tal der Winde“, „Korvan-Krater“ … */
const PLACE_A = ['Tal', 'Bucht', 'Ebene', 'Schlucht', 'Höhe', 'Senke', 'Küste', 'Weite'];
const PLACE_B = ['der Winde', 'der Stille', 'der Funken', 'der alten Türme', 'der Nebel', 'der Glut', 'der tausend Steine', 'des ersten Lichts', 'der Echos'];
const PLACE_SUFFIX = ['-Krater', '-Spitze', '-Ebene', '-Fälle', '-Grat', '-Becken', '-Hain', '-Riff'];
export function placeName(r) {
  return r() < 0.45 ? r.pick(PLACE_A) + ' ' + r.pick(PLACE_B) : word(r, 2, 3) + r.pick(PLACE_SUFFIX);
}
