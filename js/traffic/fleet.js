/* Wer fliegt was (Prompt 21): Schiffe und Piloten des Verkehrs aus dem Seed der Welt. Gleicher Seed = gleiches Schiff mit
   gleichem Namen, gleicher Lackierung und gleicher Pilotin – so begegnet man Stammgästen immer wieder. */
import * as THREE from 'three';
import { rng, mixSeed } from '../core/rng.js';
import { SHIPS } from '../models/ships/index.js';
import { nameOf, FOLK } from '../npc/names.js';

const NAMES = [
  'Morgenrot', 'Graue Elster', 'Kieselstein', 'Lange Marta', 'Sternwarte', 'Fernweh', 'Tante Olga', 'Silberdistel', 'Nordwind', 'Kleiner Umweg', 'Blaue Stunde', 'Wanderfalke',
  'Ohne Eile', 'Rostlaube', 'Seidenspinner', 'Glückspilz', 'Kometenreiter', 'Zugvogel', 'Mondkalb', 'Letzte Runde', 'Hagebutte', 'Weiter Bogen', 'Kupferkessel', 'Nachtfalter',
  'Ferne Küste', 'Stille Post', 'Winterapfel', 'Drachenatem', 'Schwere Lotte', 'Pfefferminz', 'Abendstern', 'Goldrausch', 'Heimweh', 'Eisvogel', 'Dritter Anlauf', 'Sandkorn',
];
const JOBS = { jaeger: 'Pilot', shuttle: 'Shuttle-Pilot', polizei: 'Space Police', frachter: 'Kapitän', jacht: 'Eigner', bergbau: 'Bergmann', gleiter: 'Fahrer', lastgleiter: 'Lader' };
const JOBS_F = { jaeger: 'Pilotin', shuttle: 'Shuttle-Pilotin', polizei: 'Space Police', frachter: 'Kapitänin', jacht: 'Eignerin', bergbau: 'Bergfrau', gleiter: 'Fahrerin', lastgleiter: 'Laderin' };
/* Völker, die einen Schiffstyp besonders gern fliegen */
const LIKES = { jaeger: 'aviren', frachter: 'korrun', bergbau: 'korrun', jacht: 'lumari', shuttle: 'fennu' };
const SPECIES = ['nerai', 'korrun', 'aviren', 'fennu', 'lumari'];

/* Ein Schiff: id ist eindeutig in dieser Welt (für Stimmung und Gedächtnis) */
export function shipOf(seed, type) {
  const r = rng(mixSeed(seed, 2101)), S = SHIPS[type], paint = r.pick(S.paints), q = r();
  const species = q < 0.5 ? 'mensch' : q < 0.72 && LIKES[type] ? LIKES[type] : r.pick(SPECIES), fem = r() < 0.5 ? 1 : 0;
  const reg = 'DS-' + (100 + Math.floor(r() * 900));
  return {
    id: seed >>> 0, type, name: type === 'polizei' ? 'Streife ' + (1 + Math.floor(r() * 24)) : S.low ? S.name : r.pick(NAMES), reg,
    hull: new THREE.Color(paint[0]), trim: new THREE.Color(paint[1]), tone: r(),
    pilot: { species, fem, name: nameOf(mixSeed(seed, 7), species, fem), title: (fem ? JOBS_F : JOBS)[type], folk: FOLK[species], seed: mixSeed(seed, 7) },
    temper: 0.6 + 0.8 * r(), nerve: r(), greed: 0.92 + 0.2 * r(),
  };
}
/* Gewichtete Wahl: liste = [[wert, gewicht], …] */
export function pickWeighted(r, list) {
  let sum = 0; for (const l of list) sum += l[1];
  let q = r() * sum; for (const l of list) if ((q -= l[1]) <= 0) return l[0];
  return list[0][0];
}
