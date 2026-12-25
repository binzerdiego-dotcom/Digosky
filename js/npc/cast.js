/* Besetzung (Prompt 19a): würfelt aus Seed und Beruf eine Figur zusammen – Volk, Geschlecht, Gesicht, Hautfarbe, Frisur,
   Bart, Statur, Kopfbedeckung. Gleicher Seed = gleiche Figur, in jeder Sitzung. Gebaut wird sie von models/npc/npc.js. */
import { rng, mixSeed } from '../core/rng.js';
import { SPECIES } from '../models/npc/species.js';
import { JOBS } from '../models/npc/jobs.js';

export const JOB_IDS = Object.keys(JOBS),
  SPECIES_IDS = Object.keys(SPECIES);
/* Welche Völker in welchem Beruf besonders häufig sind (sonst überall alle) */
const FAVOUR = { arbeiter: 'korrun', tuersteher: 'korrun', haendler: 'fennu', tanz: 'lumari', pilot: 'aviren', barkeeper: 'nerai' };
const HAIR = [0x17110d, 0x2a1a11, 0x3d2616, 0x5c3a20, 0x7d5229, 0xb1813f, 0xd6b06a, 0x8a3419, 0xb04a22, 0x8d8a86, 0xd4d0c8],
  WILD = [0x3a7ad0, 0xd0448a, 0x3fae8a, 0x8a4ad0, 0xe06a2a];
const IRIS = [0x5b3a1e, 0x6a4a26, 0x3e2a1a, 0x6f8a9a, 0x557f9e, 0x5b7a4a, 0x7a7a3e, 0x8a8f94];
const MEN = ['kurz', 'kurz', 'scheitel', 'scheitel', 'tolle', 'tolle', 'stoppeln', 'stoppeln', 'locken', 'glatze', 'afro', 'flechten', 'dutt', 'iro'],
  WOMEN = ['bob', 'pony', 'lang', 'lang', 'wellen', 'wellen', 'zopf', 'zopf', 'dutt', 'dutt', 'afro', 'flechten', 'locken', 'kurz'];
const CURLY = new Set(['afro', 'flechten', 'locken']);

/* opt: job, species, fem festlegen; alles andere entscheidet der Seed */
export function castNpc(seed, opt = {}) {
  const r = rng(mixSeed(seed, 19)),
    pick = (l) => l[Math.floor(r() * l.length)],
    n = () => (r() + r() + r()) / 1.5 - 1; // −1..1, Mitte häufiger
  const job = opt.job || pick(JOB_IDS),
    q = r(),
    other = SPECIES_IDS.slice(1),
    species = opt.species || (q < 0.48 ? 'mensch' : q < 0.62 && FAVOUR[job] ? FAVOUR[job] : pick(other));
  const sp = SPECIES[species],
    f0 = r(),
    fem = opt.fem ?? (f0 < 0.5 ? 1 : 0),
    human = species === 'mensch',
    age = r() < 0.25 ? r() : r() * 0.3,
    J = JOBS[job];
  const face = {
    wide: n(),
    long: n(),
    jaw: n(),
    chin: n(),
    cheek: n(),
    brow: n(),
    noseL: n(),
    noseW: n(),
    noseB: n(),
    eye: n(),
    eyeGap: n(),
    tilt: n(),
    lip: n(),
    mouthW: n(),
    smile: 0.6 + 0.8 * r(),
    age,
    full: n() * 0.8,
  };
  const tone = Math.floor(r() * sp.skins.length),
    look = { skin: sp.skins[tone] },
    dna = { seed: seed >>> 0, job, species, fem, face, look, hold: opt.hold, extra: opt.extra };
  const [s0, s1] = sp.size,
    t = Math.min(1, Math.max(0, 0.5 + 0.5 * n()));
  dna.size = human ? (fem ? 1.6 + 0.16 * t : 1.71 + 0.19 * t) : s0 + (s1 - s0) * t;
  if (job === 'tuersteher') dna.size += human ? 0.07 : 0.03;
  dna.fat = human ? Math.max(0, n()) * 0.9 : Math.max(0, n()) * 0.3;
  dna.muscle = J.muscle || Math.max(0, n()) * 0.6;
  if (J.show || job === 'wache' || job === 'polizei') dna.fat *= 0.25;
  if (human) {
    const dark = tone >= 5,
      grey = age > 0.65,
      hc = grey
        ? pick([0x8d8a86, 0xb8b4ac])
        : r() < 0.07
          ? pick(WILD)
          : dark
            ? pick(HAIR.slice(0, 3))
            : tone >= 3
              ? pick([...HAIR.slice(0, 5), 0x8a3419])
              : HAIR[Math.floor(r() * 9)];
    let style = pick(fem ? WOMEN : MEN);
    if (!dark && style !== 'locken' && CURLY.has(style)) style = fem ? 'wellen' : 'kurz';
    if (dark && r() < 0.5) style = pick(fem ? ['afro', 'flechten', 'dutt'] : ['stoppeln', 'afro', 'flechten']);
    if (dark && tone >= 6) face.noseW = Math.abs(face.noseW);
    Object.assign(look, {
      iris: dark ? pick(IRIS.slice(0, 3)) : pick(IRIS),
      brow: grey ? 0x77736c : hc === 0xd6b06a ? 0x9a7440 : WILD.includes(hc) ? 0x2a1a11 : hc,
      hair: hc,
      stubble: fem ? 0 : r() < 0.6 ? 0.15 + 0.35 * r() : 0,
      freckles: !dark && r() < 0.18 ? 0.45 : 0,
    });
    if (fem && (J.show || r() < 0.5)) {
      look.makeup = J.show ? 0.8 : 0.35;
      look.gloss = 0.28;
      look.lips = J.show ? 0xb02a4a : undefined;
      look.shadow = J.show ? pick([0x3a7ab0, 0x8a3a8a, 0x2a8a7a]) : undefined;
    }
    dna.hair = {
      style,
      color: hc,
      long: 0.8 + 0.22 * r(),
      beard: fem ? null : pick([null, null, null, null, 'voll', 'voll', 'kurz', 'kurz', 'kinn', 'schnauz', 'lang']),
      tie: pick([0xc8502a, 0x2a2c32, 0x3a6a8a]),
    };
    if (job === 'polizei' && dna.hair.beard === 'lang') dna.hair.beard = 'kurz';
  } else
    Object.assign(look, {
      mark: Math.floor(r() * 3),
      crest: 0.8 + 0.5 * r(),
      long: 0.85 + 0.3 * r(),
      frill: 0.85 + 0.35 * r(),
      ear: 0.85 + 0.35 * r(),
      iris: pick([0xb06a1c, 0x6a8a2a, 0x3a7a9a, 0x7a4a22]),
    });
  dna.hat = J.hats.length ? pick(J.hats) : null;
  if (opt.hat === null) dna.hat = null;
  if (species === 'aviren' && dna.hat === 'earpiece') dna.hat = null;
  return dna;
}
