/* Namen und Sprachen der Völker (Prompt 20b). Alles frei erfunden: Jedes Volk hat eigene Silben, daraus entstehen die Namen
   der Leute (aus ihrem Seed) und die Wörter ihrer Fantasiesprache, die man hört und klein über der Übersetzung liest. */
import { rng, mixSeed, hashSeed } from '../core/rng.js';

/* a = Anlaute, v = Vokale, e = Endungen; voice: Stimme für den Klang (audio.js) – f = Grundton (Hz), kind = Klangfarbe */
const TONGUE = {
  mensch: {
    a: ['v', 't', 'k', 'l', 'sh', 'r', 'n', 'd', 'j', 'm', 'br', 'tal'],
    v: ['a', 'e', 'o', 'i', 'u', 'ai'],
    e: ['', '', 'n', 'r', 'sh', 'l', 's'],
    voice: { f: 118, up: 78, kind: 'mensch', rate: 7.2 },
  },
  nerai: {
    a: ['l', 'w', 'n', 'm', 'y', 'bl', 'sl', 'h'],
    v: ['u', 'oa', 'i', 'ue', 'o', 'ee'],
    e: ['', 'l', 'm', 'ph', 'sh', ''],
    voice: { f: 190, up: 60, kind: 'wasser', rate: 5.6 },
  },
  korrun: {
    a: ['g', 'k', 'dr', 'gr', 'b', 'th', 'kh', 'd'],
    v: ['o', 'u', 'a', 'oo'],
    e: ['rr', 'k', 'm', 'nd', 'g', 'rok'],
    voice: { f: 66, up: 22, kind: 'stein', rate: 4.4 },
  },
  aviren: {
    a: ['k', 'tr', 'r', 'z', 'ch', 'kri', 'v', 't'],
    v: ['i', 'e', 'a', 'ii', 'ea'],
    e: ['', 'k', 'x', 'r', 'th', 'et'],
    voice: { f: 390, up: 130, kind: 'vogel', rate: 8.4 },
  },
  fennu: {
    a: ['p', 'f', 'm', 'ch', 'n', 'y', 'w', 'pf'],
    v: ['i', 'e', 'u', 'ie', 'a'],
    e: ['', 'p', 'k', 'ni', 'mi', ''],
    voice: { f: 285, up: 70, kind: 'mensch', rate: 9.6 },
  },
  lumari: {
    a: ['s', 'l', 'el', 'm', 'v', 'ae', 'n', 'th'],
    v: ['ia', 'ae', 'i', 'o', 'eo'],
    e: ['', 'n', 'l', 's', 'ra', 'th'],
    voice: { f: 262, up: 70, kind: 'glocke', rate: 4.2 },
  },
};
const FIRST = [
  [
    'Mira',
    'Lena',
    'Tessa',
    'Ayla',
    'Nora',
    'Yuna',
    'Zoe',
    'Amara',
    'Ines',
    'Freya',
    'Kaya',
    'Selma',
    'Ronja',
    'Dalia',
    'Juno',
    'Romy',
    'Elif',
    'Malou',
  ],
  [
    'Jonas',
    'Milan',
    'Timo',
    'Elias',
    'Samir',
    'Leo',
    'Bram',
    'Kian',
    'Oskar',
    'Luan',
    'Mats',
    'Dario',
    'Ruben',
    'Noel',
    'Emre',
    'Silas',
    'Anton',
    'Tariq',
  ],
];
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const pick = (r, l) => l[Math.floor(r() * l.length)];

/* Name einer Person: gleicher Seed = gleicher Name */
export function nameOf(seed, species, fem) {
  const r = rng(mixSeed(seed, 88));
  if (species === 'mensch') return pick(r, FIRST[fem ? 0 : 1]);
  const T = TONGUE[species],
    two = r() < 0.75;
  let s =
    pick(r, T.a) +
    pick(r, T.v) +
    (two
      ? pick(r, ['', 'l', 'r', 'n']) +
        pick(
          r,
          T.a.filter((x) => x.length === 1),
        ) +
        pick(r, T.v.slice(0, 3))
      : '') +
    pick(r, T.e);
  s = s.replace(/(.)\1\1+/g, '$1$1').slice(0, 8);
  return cap(s.length < 3 ? s + 'ra' : s);
}
/* Übersetzung eines Satzes in die Sprache des Volkes: gleicher Satz = gleiche Wörter, Länge und Satzzeichen passen dazu */
export function foreign(text, species) {
  const T = TONGUE[species],
    r = rng(mixSeed(hashSeed(text), hashSeed(species))),
    n = Math.max(1, Math.min(4, Math.round(text.length / 15)));
  const words = [];
  for (let i = 0; i < n; i++) {
    let w = '';
    for (let k = 1 + Math.floor(r() * 1.8); k >= 0; k--) w += pick(r, T.a) + pick(r, T.v);
    words.push((w + pick(r, T.e)).replace(/(.)\1\1+/g, '$1$1').slice(0, 9));
  }
  const end = /[!?]/.test(text) ? text.match(/[!?](?=[^!?]*$)/)[0] : '.';
  return cap(words.join(' ')) + end;
}
export const voiceOf = (species) => TONGUE[species].voice;

/* Anrede unter dem Namen: Volk und Beruf (weiblich, männlich) */
export const FOLK = { mensch: 'Mensch', nerai: 'Nerai', korrun: 'Korrun', aviren: 'Aviren', fennu: 'Fennu', lumari: 'Lumari' };
const TITLE = {
  polizei: ['Space Police', 'Space Police'],
  pilot: ['Pilotin', 'Pilot'],
  kabine: ['Bordpersonal', 'Bordpersonal'],
  barkeeper: ['Barkeeperin', 'Barkeeper'],
  haendler: ['Händlerin', 'Händler'],
  arbeiter: ['Arbeiterin', 'Arbeiter'],
  tuersteher: ['Türsteherin', 'Türsteher'],
  tanz: ['Tänzerin', 'Tänzer'],
  wache: ['Wache', 'Wache'],
  zivil: ['Bewohnerin', 'Bewohner'],
};
export const titleOf = (job, fem) => (TITLE[job] || TITLE.zivil)[fem ? 0 : 1];
