/* Animationen der Spielfigur (Prompt 13), ganz aus dem Code: jede Bewegung ist eine Funktion, die eine Haltung
   (Drehwinkel aller Gelenke + Höhe des Beckens) schreibt. Grund-Bewegungen (Stehen, Gehen, Rennen, Springen,
   Fallen, Jetpack, Gleiten, Schwimmen, Ducken, Tanzen, Sitzen, Einsteigen, Bewusstlos) werden mit Gewichten
   gemischt, die weich zu ihrem Ziel laufen – so gehen alle Bewegungen fliessend ineinander über.
   Darüber liegen Teil-Bewegungen nur für einzelne Gelenke (Schlagen, Zielen mit dem Abbau-Laser, Telefonieren,
   Ergeben) und ein kurzes Einfedern beim Landen. Gehen, Rennen und Ducken teilen sich einen Schritt-Takt,
   damit beim Mischen die Füsse im Gleichschritt bleiben. Gelenk-Regeln stehen in models/astronaut.js.
   Die NPCs (models/npc/npc.js, ab Prompt 19a) haben dieselben Gelenke und benutzen denselben Mischer; eigene
   Becken-Höhe, Finger und Lider bringen sie als hipY, setFingers() und setBlink() mit. */
import { HIP_Y } from '../models/astronaut.js';

export const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'hipL', 'knL', 'anL', 'hipR', 'knR', 'anR'];
const J = Object.fromEntries(JOINTS.map((n, i) => [n, i * 3]));
const N = JOINTS.length * 3;
const HY = N, FL = N + 1, FR = N + 2, SIZE = N + 3;    // Becken-Höhe, Finger links/rechts (Krümmung)

const set = (o, n, x = 0, y = 0, z = 0) => { const i = J[n]; o[i] = x; o[i + 1] = y; o[i + 2] = z; };
const addTo = (o, n, x = 0, y = 0, z = 0) => { const i = J[n]; o[i] += x; o[i + 1] += y; o[i + 2] += z; };

/* Arme locker hängen lassen (Grundhaltung): leicht vom Körper weg, Ellbogen etwas gebeugt */
function relaxedArms(o, k = 1) {
  set(o, 'shL', 0.05, 0, 0.13 * k); set(o, 'elL', -0.18 * k); set(o, 'haL', 0, 0, 0.05);
  set(o, 'shR', 0.05, 0, -0.13 * k); set(o, 'elR', -0.18 * k); set(o, 'haR', 0, 0, -0.05);
  o[FL] = o[FR] = 0.35;
}
/* Beine: Oberschenkel (vorn < 0), Knie (> 0) und Fuss so, dass die Sohle etwa flach bleibt */
function leg(o, s, thigh, knee, toe = 0, spread = 0) {
  set(o, 'hip' + s, thigh, 0, s === 'L' ? spread : -spread);
  set(o, 'kn' + s, knee);
  set(o, 'an' + s, -(thigh + knee) * 0.85 + toe);
}

/* ---------- Grund-Bewegungen: (o, c) mit c = { t: Zeit, ph: Schritt-Takt, lean, ... } ---------- */
const CLIPS = {
  idle(o, c) {
    const b = Math.sin(c.t * 1.7);                       // Atmen
    relaxedArms(o);
    set(o, 'spine', 0.02 + b * 0.01); set(o, 'chest', b * 0.015);
    const shift = Math.sin(c.t * 0.37) * 0.035;          // Gewicht leicht verlagern
    set(o, 'hips', 0, Math.sin(c.t * 0.23) * 0.05, shift);
    leg(o, 'L', 0.02, 0.06, 0, 0.04 - shift); leg(o, 'R', 0.02, 0.06 + Math.max(0, shift) * 2, 0, 0.04 + shift);
    set(o, 'neck', 0.02); set(o, 'head', Math.sin(c.t * 0.29) * 0.05, Math.sin(c.t * 0.31) * Math.sin(c.t * 0.13) * 0.45 * (1 - c.calm));
    o[HY] = -0.008 + b * 0.004;
  },
  walk(o, c) {
    const p = c.ph, s = Math.sin(p);
    for (const [side, q] of [['L', p], ['R', p + Math.PI]]) {
      const sw = Math.sin(q), cs = Math.cos(q);
      leg(o, side, -0.46 * sw, 0.08 + 0.75 * Math.max(0, cs) ** 2, 0.12 * Math.max(0, -cs), 0.02);
    }
    set(o, 'shL', 0.38 * s, 0, 0.1); set(o, 'elL', -0.3 - 0.25 * Math.max(0, -s));
    set(o, 'shR', -0.38 * s, 0, -0.1); set(o, 'elR', -0.3 - 0.25 * Math.max(0, s));
    o[FL] = o[FR] = 0.45;
    set(o, 'hips', 0, 0.09 * s, 0.04 * Math.cos(p * 2)); set(o, 'spine', 0.06); set(o, 'chest', 0, -0.12 * s);
    set(o, 'head', 0, 0.03 * s);
    o[HY] = -0.025 + 0.022 * Math.cos(p * 2);
  },
  run(o, c) {
    const p = c.ph, s = Math.sin(p);
    for (const [side, q] of [['L', p], ['R', p + Math.PI]]) {
      const sw = Math.sin(q), cs = Math.cos(q);
      leg(o, side, -0.75 * sw - 0.12, 0.25 + 1.35 * Math.max(0, cs) ** 1.5, 0.25 * Math.max(0, -cs), 0.02);
    }
    set(o, 'shL', 0.65 * s - 0.1, 0, 0.12); set(o, 'elL', -1.35 - 0.2 * s);
    set(o, 'shR', -0.65 * s - 0.1, 0, -0.12); set(o, 'elR', -1.35 + 0.2 * s);
    o[FL] = o[FR] = 1;
    set(o, 'hips', 0.1, 0.14 * s, 0); set(o, 'spine', 0.12); set(o, 'chest', 0.04, -0.2 * s);
    set(o, 'head', -0.1, 0.05 * s);
    o[HY] = -0.05 + 0.05 * Math.abs(Math.cos(p));
  },
  crouch(o, c) {
    const b = Math.sin(c.t * 1.7);
    leg(o, 'L', -1.05, 1.75, 0.1, 0.12); leg(o, 'R', -0.75, 1.85, 0.1, 0.1);
    set(o, 'hips', 0.25); set(o, 'spine', 0.25 + b * 0.01); set(o, 'chest', 0.08); set(o, 'head', -0.3);
    set(o, 'shL', -0.35, 0, 0.15); set(o, 'elL', -0.7); set(o, 'shR', -0.35, 0, -0.15); set(o, 'elR', -0.7);
    o[FL] = o[FR] = 0.6;
    o[HY] = -0.36;
  },
  crouchWalk(o, c) {
    const p = c.ph, s = Math.sin(p);
    for (const [side, q] of [['L', p], ['R', p + Math.PI]]) {
      const sw = Math.sin(q), cs = Math.cos(q);
      leg(o, side, -0.9 - 0.35 * sw, 1.6 + 0.35 * Math.max(0, cs), 0.1, 0.1);
    }
    set(o, 'hips', 0.3, 0.08 * s); set(o, 'spine', 0.25); set(o, 'chest', 0.05, -0.08 * s); set(o, 'head', -0.35);
    set(o, 'shL', -0.3 + 0.25 * s, 0, 0.15); set(o, 'elL', -0.8); set(o, 'shR', -0.3 - 0.25 * s, 0, -0.15); set(o, 'elR', -0.8);
    o[FL] = o[FR] = 0.6;
    o[HY] = -0.33 + 0.02 * Math.cos(p * 2);
  },
  jumpUp(o) {
    leg(o, 'L', -0.65, 1.0, 0.2, 0.05); leg(o, 'R', -0.15, 0.55, 0.3, 0.05);
    set(o, 'shL', -0.55, 0, 0.45); set(o, 'elL', -0.6); set(o, 'shR', -0.25, 0, -0.45); set(o, 'elR', -0.5);
    o[FL] = o[FR] = 0.4;
    set(o, 'spine', 0.05); set(o, 'head', -0.1);
    o[HY] = 0.02;
  },
  fall(o, c) {
    const w = Math.sin(c.t * 5) * 0.08;
    leg(o, 'L', -0.35, 0.55, 0.2, 0.12); leg(o, 'R', -0.05, 0.35, 0.25, 0.12);
    set(o, 'shL', -0.2 + w, 0, 0.85); set(o, 'elL', -0.45); set(o, 'shR', -0.2 - w, 0, -0.85); set(o, 'elR', -0.45);
    o[FL] = o[FR] = 0.25;
    set(o, 'spine', 0.02); set(o, 'head', 0.15);
  },
  jet(o, c) {
    const w = Math.sin(c.t * 3.1) * 0.04;
    leg(o, 'L', 0.08 + w, 0.32, 0.35, 0.03); leg(o, 'R', 0.12 - w, 0.42, 0.35, 0.03);
    set(o, 'shL', 0.2, 0, 0.32); set(o, 'elL', -0.35); set(o, 'shR', 0.2, 0, -0.32); set(o, 'elR', -0.35);
    o[FL] = o[FR] = 0.8;
    set(o, 'hips', c.lean * 0.5, 0, c.side * 0.3); set(o, 'spine', c.lean * 0.3); set(o, 'head', -c.lean * 0.6 - 0.05);
  },
  glide(o, c) {
    const w = Math.sin(c.t * 1.3) * 0.05;
    leg(o, 'L', 0.2, 0.25, 0.4, 0.06); leg(o, 'R', 0.28, 0.35, 0.4, 0.06);
    set(o, 'shL', 0.05, 0, 1.25 + w); set(o, 'elL', -0.12); set(o, 'shR', 0.05, 0, -1.25 + w); set(o, 'elR', -0.12);
    set(o, 'haL', 0, 0, 0.2); set(o, 'haR', 0, 0, -0.2);
    o[FL] = o[FR] = 0.1;
    set(o, 'hips', 0.15 + c.lean * 0.4, 0, c.side * 0.45); set(o, 'spine', 0.1 + c.lean * 0.2); set(o, 'head', -0.25 - c.lean * 0.4);
  },
  swim(o, c) {
    const p = c.t * 2.6, s = Math.sin(p), k = Math.max(0, Math.cos(p));
    // Brustschwimmen im Stehen: Arme vorn kreisen, Beine treten
    set(o, 'shL', -1.2 + 0.5 * s, 0, 0.35 + 0.5 * k); set(o, 'elL', -0.9 + 0.6 * k);
    set(o, 'shR', -1.2 + 0.5 * s, 0, -0.35 - 0.5 * k); set(o, 'elR', -0.9 + 0.6 * k);
    o[FL] = o[FR] = 0.1;
    leg(o, 'L', -0.3 - 0.3 * s, 0.6 + 0.5 * k, 0.3, 0.15); leg(o, 'R', -0.3 + 0.3 * s, 0.6 + 0.5 * k, 0.3, 0.15);
    set(o, 'spine', 0.15); set(o, 'head', -0.25);
    o[HY] = 0.02 * s;
  },
  dance(o, c) {
    // Tanz in Takten (2 Schläge/s): Wippen, Hüftschwung, Arme abwechselnd hoch; alle 8 Schläge eine andere Figur
    const beat = c.t * Math.PI * 2 * 1.0, s = Math.sin(beat), b = Math.abs(Math.sin(beat));
    const part = Math.floor(c.t / 4) % 2;
    leg(o, 'L', -0.15 - 0.15 * s, 0.35 + 0.2 * b, 0, 0.12 + 0.08 * s); leg(o, 'R', -0.15 + 0.15 * s, 0.35 + 0.2 * b, 0, 0.12 - 0.08 * s);
    set(o, 'hips', 0, 0.25 * s, 0.12 * s); set(o, 'spine', 0.05, -0.1 * s, -0.08 * s); set(o, 'chest', 0, -0.15 * s, 0);
    set(o, 'head', 0.12 * b - 0.05, 0.15 * s, 0.1 * s);
    if (part === 0) {
      set(o, 'shL', -0.4 - 1.6 * Math.max(0, s), 0, 0.4); set(o, 'elL', -1.2 + 0.8 * Math.max(0, s));
      set(o, 'shR', -0.4 - 1.6 * Math.max(0, -s), 0, -0.4); set(o, 'elR', -1.2 + 0.8 * Math.max(0, -s));
    } else {
      const w = Math.sin(beat * 0.5);
      set(o, 'shL', -0.2, 0, 1.6 + 0.5 * w); set(o, 'elL', 0, 0, 0.6 + 0.5 * w);
      set(o, 'shR', -0.2, 0, -1.6 + 0.5 * w); set(o, 'elR', 0, 0, -0.6 + 0.5 * w);
    }
    o[FL] = o[FR] = 0.9;
    o[HY] = -0.07 + 0.05 * b;
  },
  sit(o, c) {
    // im Cockpit: Beine nach vorn, Hände an Steuerknüppel und Schubhebel
    leg(o, 'L', -1.45, 1.25, 0.2, 0.08); leg(o, 'R', -1.45, 1.25, 0.2, 0.08);
    set(o, 'spine', -0.12); set(o, 'chest', -0.05); set(o, 'head', 0.1 + Math.sin(c.t * 0.4) * 0.04, Math.sin(c.t * 0.23) * 0.12);
    set(o, 'shL', -0.7, 0, 0.18); set(o, 'elL', -1.1); set(o, 'shR', -0.65, 0, -0.15); set(o, 'elR', -1.15);
    o[FL] = o[FR] = 0.9;
  },
  board(o, c) {
    // Einsteigen: erst in die Knie, dann Sprung mit angezogenen Beinen und Armen nach vorn
    const k = c.board;
    if (k < 0.35) {
      const a = k / 0.35;
      leg(o, 'L', -0.7 * a, 1.2 * a, 0, 0.06); leg(o, 'R', -0.7 * a, 1.2 * a, 0, 0.06);
      set(o, 'spine', 0.35 * a); set(o, 'shL', 0.5 * a, 0, 0.2); set(o, 'shR', 0.5 * a, 0, -0.2); set(o, 'elL', -0.3); set(o, 'elR', -0.3);
      o[HY] = -0.25 * a;
    } else {
      leg(o, 'L', -1.3, 1.6, 0.2, 0.08); leg(o, 'R', -1.1, 1.4, 0.2, 0.08);
      set(o, 'spine', 0.15); set(o, 'shL', -1.3, 0, 0.3); set(o, 'shR', -1.3, 0, -0.3); set(o, 'elL', -0.4); set(o, 'elR', -0.4);
    }
    o[FL] = o[FR] = 0.5;
  },
  down(o) {
    // bewusstlos: auf die Knie gesackt, Kopf hängt
    leg(o, 'L', -0.25, 2.3, 0.6, 0.1); leg(o, 'R', -0.15, 2.35, 0.6, 0.1);
    set(o, 'hips', 0.2); set(o, 'spine', 0.45); set(o, 'chest', 0.25); set(o, 'neck', 0.3); set(o, 'head', 0.45, 0.2);
    set(o, 'shL', 0.15, 0, 0.1); set(o, 'elL', -0.25); set(o, 'shR', 0.15, 0, -0.1); set(o, 'elR', -0.25);
    o[FL] = o[FR] = 0.2;
    o[HY] = -0.6;
  },
};
export const CLIP_NAMES = Object.keys(CLIPS);

/* ---------- Teil-Bewegungen (nur bestimmte Gelenke) ---------- */
const ARM_R = ['shR', 'elR', 'haR'], ARMS = ['shL', 'elL', 'haL', 'shR', 'elR', 'haR'];
const OVERLAYS = {
  punch: { joints: [...ARM_R, 'chest', 'spine'], fingers: 'R', fn(o, c) {
    // Ausholen (0–0,3), Schlag (0,3–0,55), zurück
    const k = c.punch, a = k < 0.3 ? k / 0.3 : k < 0.55 ? 1 - (k - 0.3) / 0.25 : 0, h = k < 0.3 ? 0 : k < 0.55 ? (k - 0.3) / 0.25 : 1 - (k - 0.55) / 0.45;
    const hit = Math.sin(Math.min(1, h) * Math.PI / 2);
    set(o, 'shR', 0.35 * a - 1.55 * hit, 0, -0.15 - 0.1 * hit); set(o, 'elR', -2.0 * a - 0.15 * hit - 0.4 * (1 - a - hit));
    set(o, 'haR'); set(o, 'chest', 0, -0.35 * a + 0.4 * hit); set(o, 'spine', 0.05 + 0.08 * hit, -0.1 * a + 0.15 * hit);
    o[FR] = 1;
  } },
  aim: { joints: [...ARM_R, 'chest'], fingers: 'R', fn(o, c) {
    set(o, 'shR', -Math.PI / 2 - c.aimPitch, 0.1, 0); set(o, 'elR', -0.05); set(o, 'haR');
    set(o, 'chest', 0, 0.15);
    o[FR] = 0.95;
  } },
  phone: { joints: [...ARM_R, 'head'], fingers: 'R', fn(o, c) {
    set(o, 'shR', -0.55, -0.2, -0.55); set(o, 'elR', -2.35, 0.2); set(o, 'haR', 0.2, -0.4, 0.2);
    set(o, 'head', 0.05, 0.12 + Math.sin(c.t * 0.9) * 0.1, -0.12 + Math.sin(c.t * 1.3) * 0.05);
    o[FR] = 0.75;
  } },
  surrender: { joints: ARMS, fingers: 'LR', fn(o, c) {
    const w = Math.sin(c.t * 2.2) * 0.04;
    set(o, 'shL', -0.15, 0, 1.45 + w); set(o, 'elL', 0, 0, 1.45); set(o, 'haL');
    set(o, 'shR', -0.15, 0, -1.45 - w); set(o, 'elR', 0, 0, -1.45); set(o, 'haR');
    o[FL] = o[FR] = 0;
  } },
  /* Haltungen der NPCs mit Gerät in der Hand (Prompt 19a) */
  staff: { joints: ARM_R, fingers: 'R', fn(o) {                      // Stab senkrecht neben sich
    set(o, 'shR', -0.42, 0, -0.16); set(o, 'elR', -1.12); set(o, 'haR', -0.03, 0, 0.16);
    o[FR] = 1.15;
  } },
  serve: { joints: ARM_R, fingers: 'R', fn(o, c) {                   // Glas vor sich halten
    set(o, 'shR', -0.3 + Math.sin(c.t * 0.8) * 0.03, 0, -0.12); set(o, 'elR', -1.27, 0, 0.1); set(o, 'haR', 0, 0, 0.02);
    o[FR] = 0.95;
  } },
  read: { joints: [...ARM_R, 'head'], fingers: 'R', fn(o, c) {       // aufs D-Phone schauen
    set(o, 'shR', -0.5, 0.25, -0.02); set(o, 'elR', -1.62, 0, 0.35); set(o, 'haR', -0.1, -1.25, 0.1);
    set(o, 'head', 0.36 + Math.sin(c.t * 0.7) * 0.03, -0.14 + Math.sin(c.t * 0.43) * 0.05, 0.03);
    o[FR] = 0.7;
  } },
  tablet: { joints: [...ARMS, 'head'], fingers: 'LR', fn(o, c) {     // Tablet oder Klemmbrett lesen, rechte Hand tippt
    const tap = Math.max(0, Math.sin(c.t * 2.3)) * Math.max(0, Math.sin(c.t * 0.5));
    set(o, 'shL', -0.42, -0.2, 0.06); set(o, 'elL', -1.42, 0, -0.4); set(o, 'haL', -0.1, 1.2, 0);
    set(o, 'shR', -0.4, 0.2, -0.08); set(o, 'elR', -1.5 + tap * 0.08, 0, 0.55); set(o, 'haR', 0.1 + tap * 0.15, -0.6, 0);
    set(o, 'head', 0.3 + Math.sin(c.t * 0.6) * 0.03, 0.1 + Math.sin(c.t * 0.37) * 0.05);
    o[FL] = 0.6; o[FR] = 0.55;
  } },
  clasp: { joints: ARMS, fingers: 'LR', fn(o) {                      // Hände vor dem Körper übereinander (Türsteher)
    set(o, 'shL', -0.32, 0, 0.16); set(o, 'elL', -0.42, 0, -0.86); set(o, 'haL', 0, 0.3, 0);
    set(o, 'shR', -0.4, 0, -0.16); set(o, 'elR', -0.42, 0, 0.86); set(o, 'haR', 0, -0.3, 0);
    o[FL] = 0.5; o[FR] = 0.7;
  } },
  akimbo: { joints: ARMS, fingers: 'LR', fn(o) {                     // Hände in die Seiten
    set(o, 'shL', 0.3, 0, 0.72); set(o, 'elL', -0.35, 0, -1.5); set(o, 'haL', 0, 0, -0.3);
    set(o, 'shR', 0.3, 0, -0.72); set(o, 'elR', -0.35, 0, 1.5); set(o, 'haR', 0, 0, 0.3);
    o[FL] = o[FR] = 0.55;
  } },
};
export const OVERLAY_NAMES = Object.keys(OVERLAYS);

/* ---------- Mischer ---------- */
export function createAnimator(fig) {
  const pose = Object.fromEntries(CLIP_NAMES.map((n) => [n, new Float32Array(SIZE)]));
  const ovPose = Object.fromEntries(Object.keys(OVERLAYS).map((n) => [n, new Float32Array(SIZE)]));
  const w = Object.fromEntries(CLIP_NAMES.map((n) => [n, n === 'idle' ? 1 : 0]));
  const ow = Object.fromEntries(Object.keys(OVERLAYS).map((n) => [n, 0]));
  const out = new Float32Array(SIZE), land = new Float32Array(SIZE);
  const ctx = { t: 0, ph: 0, lean: 0, side: 0, punch: 0, aimPitch: 0, board: 0, calm: 0 };
  let blinkT = 2, blink = 0;
  // Landen: in die Knie federn
  leg(land, 'L', -0.35, 0.7, 0, 0); leg(land, 'R', -0.35, 0.7, 0, 0);
  set(land, 'spine', 0.25); set(land, 'shL', -0.2, 0, 0.15); set(land, 'shR', -0.2, 0, -0.15);
  land[HY] = -0.16;

  /* targets: { Name der Grund-Bewegung: Zielgewicht }, ov: { Teil-Bewegung: Zielgewicht }, landK: 0..1
     rate: wie schnell die Gewichte nachlaufen (1/s) */
  function update(dt, targets, ov, landK, look = null, rate = 9) {
    ctx.t += dt;
    const k = 1 - Math.exp(-dt * rate);
    let sum = 0;
    for (const n of CLIP_NAMES) { w[n] += ((targets[n] || 0) - w[n]) * k; if (w[n] < 1e-3) w[n] = 0; sum += w[n]; }
    out.fill(0);
    if (sum <= 0) { w.idle = sum = 1; }
    for (const n of CLIP_NAMES) {
      if (!w[n]) continue;
      const p = pose[n]; p.fill(0); CLIPS[n](p, ctx);
      const f = w[n] / sum;
      for (let i = 0; i < SIZE; i++) out[i] += p[i] * f;
    }
    // Landen: dazu addieren
    if (landK > 0.001) for (let i = 0; i < SIZE; i++) out[i] += land[i] * landK;
    // Teil-Bewegungen überdecken ihre Gelenke
    for (const n in OVERLAYS) {
      const O = OVERLAYS[n];
      ow[n] += ((ov[n] || 0) - ow[n]) * (1 - Math.exp(-dt * (n === 'punch' ? 30 : 10)));
      if (ow[n] < 1e-3) { ow[n] = 0; continue; }
      const p = ovPose[n]; p.fill(0); O.fn(p, ctx);
      const a = ow[n];
      for (const j of O.joints) for (let i = J[j]; i < J[j] + 3; i++) out[i] += (p[i] - out[i]) * a;
      if (O.fingers.includes('L')) out[FL] += (p[FL] - out[FL]) * a;
      if (O.fingers.includes('R')) out[FR] += (p[FR] - out[FR]) * a;
    }
    // Kopf schaut dorthin, wo die Kamera hinschaut (zusätzlich)
    if (look) { out[J.neck + 1] += look.yaw * 0.4; out[J.head + 1] += look.yaw * 0.6; out[J.head] += look.pitch; }
    apply();
    // Blinzeln alle paar Sekunden (nur Aussehen, kein Welt-Zufall)
    if ((blinkT -= dt) <= 0) { blink = 0.16; blinkT = 2 + Math.random() * 4; }
    blink = Math.max(0, blink - dt);
    const closed = blink > 0 ? Math.sin(blink / 0.16 * Math.PI) : 0;
    if (fig.setBlink) fig.setBlink(closed); else for (const l of fig.lids) { l.scale.set(1, 0.28 + 0.72 * closed, 1); l.position.y = 0.095 + 0.0105 * (1 - closed); }
  }
  function apply() {
    const B = fig.J;
    for (let j = 0; j < JOINTS.length; j++) B[JOINTS[j]].rotation.set(out[j * 3], out[j * 3 + 1], out[j * 3 + 2]);
    B.hips.position.y = (fig.hipY ?? HIP_Y) + out[HY];
    if (fig.setFingers) { fig.setFingers(out[FL], out[FR]); return; }
    fig.fingers.L.rotation.set(0, 0, -out[FL] * 1.3);
    fig.fingers.R.rotation.set(0, 0, out[FR] * 1.3);
  }
  return { update, ctx, weights: w, overlay: ow, setFigure(f) { fig = f; apply(); } };
}
