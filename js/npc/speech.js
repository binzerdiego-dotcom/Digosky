/* Sprechen (Prompt 20b): Jemand sagt einen Satz. Er steht in n.words, darüber zeichnet js/ui/bubbles.js die Sprechblase,
   audio.js spielt dazu die Fantasiesprache des Volkes, und life.js bewegt Mund und Hände.
   n.words = { text, alien (Fantasiesprache), tone, t, dur (Blase), talk (so lange bewegt sich der Mund) } */
import { bus } from '../core/bus.js';
import { LINES } from './lines.js';
import { nameOf, foreign } from './names.js';

export const personName = (n) => (n.name ??= nameOf(n.s.seed, n.dna.species, n.dna.fem));

/* Satz aus einer Liste: jede Person beginnt woanders und wiederholt sich erst, wenn alle dran waren */
export function pickLine(n, list, key) {
  n.said ??= {};
  const i = (n.said[key] = (n.said[key] ?? Math.floor(n.h(81 + (key.length % 9)) * list.length) - 1) + 1);
  return list[i % list.length];
}
/* Satz zu einem Anlass: LINES[key], bei Bedarf nach Stimmung oder Art (sub) */
export function lineFor(n, key, sub = null, vars = {}) {
  let l = LINES[key];
  if (!Array.isArray(l)) {
    l = l[sub] || l.neutral || l.genervt || Object.values(l)[0];
    key += ':' + sub;
  }
  const all = { name: personName(n), ort: n.G.place || 'der Station', ...vars };
  return pickLine(n, l, key).replace(/\{(\w+)\}/g, (_, k) => all[k] ?? '');
}
/* tone: ruhig | froh | sauer | angst | anruf | leise (Gemurmel: nur Fantasiesprache, keine Übersetzung) */
export function speak(n, text, tone = 'ruhig', o = {}) {
  const talk = Math.max(0.7, text.length / (tone === 'sauer' ? 19 : 16));
  n.words = {
    text: tone === 'leise' ? '' : text,
    alien: foreign(text, n.dna.species),
    tone,
    t: 0,
    talk,
    dur: o.dur ?? talk + (tone === 'leise' ? 0.5 : 1.7),
    key: ++count,
  };
  bus.emit('npc:say', n);
  return n.words;
}
let count = 0;
export function sayLine(n, key, sub, tone, o) {
  return speak(n, lineFor(n, key, sub, o?.vars), tone, o);
}
export const speaking = (n) => !!n.words && n.words.t < n.words.talk;
export function speechTick(n, dt) {
  const w = n.words;
  if (w && (w.t += dt) > w.dur) n.words = null;
}
