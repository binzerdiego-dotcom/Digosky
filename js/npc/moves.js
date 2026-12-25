/* Bewegungen der NPCs (Prompt 19b), ganz aus dem Code. Jede Bewegung ist eine Funktion, die eine Haltung schreibt:
   Drehwinkel der Gelenke (wie in js/player/anim.js), Lage des Beckens, Finger und Gesicht.
   - Füsse und Hände werden als ZIELPUNKTE angegeben, Knie und Ellbogen rechnet der Code dazu aus (legTo, armTo).
     Darum stehen Füsse fest am Boden, während Becken und Oberkörper sich weich darüber bewegen.
   - CLIPS sind Grund-Bewegungen für den ganzen Körper (Stehen, Gehen, Rennen, Sitzen, Tanzen, Ducken, Fallen …).
   - OVERLAYS liegen darüber und bewegen nur einzelne Gelenke (Gesten, D-Phone, Trinken, Schlagen …).
   Alle Masse gelten für die Ruhehaltung aus models/npc/rig.js (1,8 m gross, links = +x, Blick nach +z).
   Gemischt und weich überblendet wird in motion.js. */

export const JOINTS = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'shL',
  'elL',
  'haL',
  'shR',
  'elR',
  'haR',
  'hipL',
  'knL',
  'anL',
  'hipR',
  'knR',
  'anR',
];
const J = Object.fromEntries(JOINTS.map((n, i) => [n, i * 3])),
  N = JOINTS.length * 3;
/* Zusatzwerte: Becken-Verschiebung, Finger links/rechts, Mund offen, Brauen (+ zornig, − ängstlich), Lider (+ zu, − weit auf) */
export const HX = N,
  HY = N + 1,
  HZ = N + 2,
  FL = N + 3,
  FR = N + 4,
  MOUTH = N + 5,
  BROW = N + 6,
  LID = N + 7,
  SIZE = N + 8,
  ROT = N;

const { sin, cos, atan2, acos, asin, sqrt, abs, floor, max, min, PI } = Math,
  TAU = PI * 2;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  mix = (a, b, k) => a + (b - a) * k;
export const ss = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const hash = (n) => {
  const s = sin(n * 127.1 + 11.7) * 43758.5453;
  return s - floor(s);
};
/* weiches Rauschen −1..1 über die Zeit */
const wave = (t, seed = 0) => {
  const i = floor(t),
    f = t - i,
    k = f * f * f * (f * (f * 6 - 15) + 10);
  return mix(hash(i + seed * 57.3), hash(i + 1 + seed * 57.3), k) * 2 - 1;
};
/* wie wave, bleibt aber länger bei −1, 0 oder 1 stehen (Blick wandert, Gewicht wird verlagert) */
const rest = (t, seed) => {
  const w = wave(t, seed) * 1.9;
  return ss(0.25, 1, w) - ss(0.25, 1, -w);
};

const set = (o, n, x = 0, y = 0, z = 0) => {
  const i = J[n];
  o[i] = x;
  o[i + 1] = y;
  o[i + 2] = z;
};
const add = (o, n, x = 0, y = 0, z = 0) => {
  const i = J[n];
  o[i] += x;
  o[i + 1] += y;
  o[i + 2] += z;
};

/* ---------- Beine: Fuss an einen Punkt stellen ----------
   x, z: wo der flache Fuss steht (unter dem Knöchel), y: Höhe über dem Boden, pitch: Fuss kippen (+ auf die Zehen, − auf
   die Ferse; gedreht wird um Ballen oder Ferse, wie in echt), turn: Fuss nach aussen. Erst das Becken setzen, dann die Füsse. */
const THIGH = 0.435,
  SHIN = 0.42,
  HIPX = 0.092,
  HIPY = 0.06,
  ANKLE = 0.085;
function legTo(o, s, x, y, z, pitch = 0, turn = 0.12) {
  const k = s === 'L' ? 1 : -1,
    c = cos(pitch),
    n = sin(pitch),
    p = pitch > 0 ? 0.12 : -0.06;
  const ay = y + ANKLE * c + p * n,
    az = z + p + ANKLE * n - p * c;
  let dx = x - o[HX],
    dy = ay - 1 - o[HY],
    dz = az - o[HZ];
  // in den Rahmen des Beckens drehen (Umkehrung von X·Y·Z)
  const rx = o[0],
    ry = o[1],
    rz = o[2];
  let a = cos(rx),
    b = sin(rx),
    q = dy * a + dz * b;
  dz = dz * a - dy * b;
  dy = q;
  a = cos(ry);
  b = sin(ry);
  q = dx * a - dz * b;
  dz = dz * a + dx * b;
  dx = q;
  a = cos(rz);
  b = sin(rz);
  q = dx * a + dy * b;
  dy = dy * a - dx * b;
  dx = q;
  dx -= k * HIPX;
  dy += HIPY;
  const flat = sqrt(dy * dy + dz * dz),
    L = clamp(sqrt(flat * flat + dx * dx), 0.12, THIGH + SHIN - 0.0015);
  const side = atan2(dx, flat),
    fwd = atan2(-dz, -dy),
    up = acos(clamp((THIGH * THIGH + L * L - SHIN * SHIN) / (2 * THIGH * L), -1, 1));
  const knee = PI - acos(clamp((THIGH * THIGH + SHIN * SHIN - L * L) / (2 * THIGH * SHIN), -1, 1));
  set(o, 'hip' + s, fwd - up, 0, side);
  set(o, 'kn' + s, knee);
  set(o, 'an' + s, pitch - rx - (fwd - up) - knee, k * turn - ry, -side - rz);
}

/* ---------- Arme: Handgelenk an einen Punkt bringen ----------
   x, y, z: Ziel im Rahmen der Brust (gemessen in Ruhehaltung), für rechts gespiegelt gedacht: x immer positiv nach aussen.
   hand: Drehung der Hand gegenüber der hängenden Ruhehaltung (Handfläche zum Bein, Finger nach unten), px/py/pz: wohin der
   Ellbogen zeigt. Ein Teil der Hand-Drehung wandert in den Unterarm, damit sich das Handgelenk nicht verdreht. */
const UPPER = 0.282,
  FORE = 0.253;
function armTo(o, s, c, x, y, z, hx = 0, hy = 0, hz = 0, px = 0.45, py = -1, pz = -0.35) {
  const k = s === 'L' ? 1 : -1;
  x -= c.sw;
  y -= 1.44;
  z += 0.005;
  let L = sqrt(x * x + y * y + z * z);
  const m = clamp(L, 0.09, UPPER + FORE - 0.002);
  x /= L;
  y /= L;
  z /= L;
  L = m;
  const d = px * x + py * y + pz * z;
  px -= d * x;
  py -= d * y;
  pz -= d * z;
  const pl = sqrt(px * px + py * py + pz * pz) || 1;
  px /= pl;
  py /= pl;
  pz /= pl;
  const ca = clamp((UPPER * UPPER + L * L - FORE * FORE) / (2 * UPPER * L), -1, 1),
    sa = sqrt(1 - ca * ca);
  const ax = ca * x + sa * px,
    ay = ca * y + sa * py,
    az = ca * z + sa * pz; // Oberarm
  const fx = (L * x - UPPER * ax) / FORE,
    fy = (L * y - UPPER * ay) / FORE,
    fz = (L * z - UPPER * az) / FORE; // Unterarm
  const ce = clamp(ax * fx + ay * fy + az * fz, -1, 1),
    bend = acos(ce),
    se = max(1e-4, sin(bend));
  let zx = (fx - ce * ax) / se,
    zy = (fy - ce * ay) / se,
    zz = (fz - ce * az) / se;
  const zl = sqrt(zx * zx + zy * zy + zz * zz) || 1;
  zx /= zl;
  zy /= zl;
  zz /= zl;
  // Achsen des Oberarms: Y = −Arm, X = Y × Z. Für rechts an x gespiegelt.
  const yx = -ax,
    yy = -ay,
    yz = -az,
    xx = yy * zz - yz * zy,
    xy = yz * zx - yx * zz,
    xz = yx * zy - yy * zx;
  set(o, 'sh' + s, atan2(-zy, zz), k * asin(clamp(zx, -1, 1)), k * atan2(-yx, xx));
  // Hand: gewünschte Lage im Rahmen des Unterarms
  const Yx = -fx,
    Yy = -fy,
    Yz = -fz,
    Zx = xy * Yz - xz * Yy,
    Zy = xz * Yx - xx * Yz,
    Zz = xx * Yy - xy * Yx;
  const A = cos(hx),
    B = sin(hx),
    C = cos(hy),
    D = sin(hy),
    E = cos(hz),
    F = sin(hz);
  const m0 = C * E,
    m1 = -C * F,
    m2 = D,
    m3 = A * F + B * D * E,
    m4 = A * E - B * D * F,
    m5 = -B * C,
    m6 = B * F - A * D * E,
    m7 = B * E + A * D * F,
    m8 = A * C;
  const r0 = xx * m0 + xy * m3 + xz * m6,
    r1 = xx * m1 + xy * m4 + xz * m7,
    r2 = xx * m2 + xy * m5 + xz * m8;
  const r3 = Yx * m0 + Yy * m3 + Yz * m6,
    r4 = Yx * m1 + Yy * m4 + Yz * m7,
    r5 = Yx * m2 + Yy * m5 + Yz * m8;
  const r6 = Zx * m0 + Zy * m3 + Zz * m6,
    r7 = Zx * m1 + Zy * m4 + Zz * m7,
    r8 = Zx * m2 + Zy * m5 + Zz * m8;
  const twist = 0.55 * atan2(r2 - r6, r0 + r8),
    t = cos(twist),
    u = sin(twist); // Anteil um die Unterarm-Achse
  const q0 = t * r0 - u * r6,
    q1 = t * r1 - u * r7,
    q2 = t * r2 - u * r8,
    q5 = r5,
    q4 = r4,
    q8 = u * r2 + t * r8;
  void r3;
  set(o, 'el' + s, -bend, k * twist);
  set(o, 'ha' + s, atan2(-q5, q8), k * asin(clamp(q2, -1, 1)), k * atan2(-q1, q0));
  void q4;
}
/* Arme locker hängen lassen; k: wie weit weg vom Körper */
function hang(o, c, lag = 0) {
  const w = 0.09 + c.armOut;
  set(o, 'shL', 0.06 + lag, 0, w);
  set(o, 'elL', -0.24 - c.bent);
  set(o, 'haL', 0.02, 0.12, 0.05);
  set(o, 'shR', 0.06 - lag, 0, -w);
  set(o, 'elR', -0.24 - c.bent);
  set(o, 'haR', 0.02, -0.12, -0.05);
  o[FL] = o[FR] = 0.42;
}
/* Umherschauen: der Blick bleibt eine Weile, wandert dann weiter; calm = 1 → schaut jemanden an */
function gaze(o, c, k = 1) {
  const f = (1 - c.calm) * k;
  set(o, 'neck', 0.02, rest(c.t * 0.16, c.seed) * 0.18 * f);
  set(o, 'head', 0.01 + wave(c.t * 0.21, c.seed + 3) * 0.08 * f, rest(c.t * 0.16, c.seed) * 0.32 * f, wave(c.t * 0.13, c.seed + 5) * 0.05);
}

/* ---------- Gang ----------
   Ein Bein: q = Stelle im Schritt 0..1, D = Anteil am Boden. Am Boden wandert der Fuss genau so schnell nach hinten, wie die
   Figur vorwärts geht (F vorn, B hinten) – darum rutscht nichts. In der Luft schwingt er mit gleicher Anfangs- und
   End-Geschwindigkeit nach vorn. */
function gait(o, s, q, D, F, B, hi, toe, heel, x, turn) {
  q -= floor(q);
  let z,
    lift = 0,
    pitch;
  if (q < D) {
    const u = q / D;
    z = F - (F + B) * u;
    pitch = heel * (1 - ss(0, 0.2, u)) + toe * ss(0.55, 1, u) ** 1.25;
  } else {
    const u = (q - D) / (1 - D),
      m = (-(F + B) / D) * (1 - D),
      u2 = u * u,
      u3 = u2 * u;
    z = -B * (2 * u3 - 3 * u2 + 1) + F * (3 * u2 - 2 * u3) + m * (2 * u3 - 3 * u2 + u);
    pitch = toe * (1 - ss(0, 0.5, u)) + heel * ss(0.5, 1, u);
    lift = hi * sin(PI * u ** 0.8) ** 1.4;
  }
  legTo(o, s, x, lift, z, pitch, turn);
}
const PH = TAU;
export const CLIPS = {
  /* Stehen: Gewicht wandert von Bein zu Bein, das freie Knie gibt nach, die Schultern gleichen aus, Atmen, Blick wandert */
  idle(o, c) {
    const b = sin(c.t * 1.5 + c.seed),
      w = rest(c.t * 0.085, c.seed + 1),
      sway = wave(c.t * 0.4, c.seed) * 0.006,
      f = c.fem;
    o[HX] = 0.036 * w + sway;
    o[HY] = -0.014 + b * 0.0025 - 0.006 * abs(w);
    o[HZ] = wave(c.t * 0.31, c.seed + 2) * 0.006;
    set(o, 'hips', 0, wave(c.t * 0.12, c.seed + 9) * 0.05, (0.05 + 0.04 * f) * w);
    set(o, 'spine', 0.015 + b * 0.008, 0, -(0.045 + 0.03 * f) * w);
    set(o, 'chest', -0.01 - b * 0.014 + c.stoop, wave(c.t * 0.12, c.seed + 9) * -0.04, -0.03 * w);
    legTo(o, 'L', 0.1 + c.wide, 0, 0.012 + 0.03 * max(0, -w), 0, 0.16 + 0.1 * max(0, -w));
    legTo(o, 'R', -0.1 - c.wide, 0, -0.012 + 0.03 * max(0, w), 0, 0.16 + 0.1 * max(0, w));
    hang(o, c, 0.03 * wave(c.t * 0.33, c.seed + 4));
    add(o, 'shL', 0, 0, -b * 0.008 + 0.03 * w);
    add(o, 'shR', 0, 0, b * 0.008 + 0.03 * w);
    gaze(o, c);
  },
  /* Gehen: Schrittlänge S passt zum Tempo (motion.js). Hüfte kippt und dreht, Brust dreht dagegen, Kopf bleibt ruhig */
  walk(o, c) {
    const p = c.ph / PH,
      D = 0.62,
      tr = c.S * D,
      F = tr * 0.44,
      B = tr * 0.56,
      q = c.S / 1.32,
      a = TAU * (p - 0.05),
      f = c.fem;
    o[HX] = (0.016 + 0.008 * f) * sin(a) + 0.006 * c.heavy * sin(a);
    o[HY] = -0.007 - 0.023 * q * q - (0.02 * q * q + 0.004 * c.bounce) * cos(TAU * 2 * (p - 0.05));
    o[HZ] = 0;
    const yaw = -0.1 * q * cos(TAU * p);
    set(o, 'hips', 0.02, yaw, (0.03 + 0.045 * f + 0.02 * c.heavy) * sin(a));
    set(o, 'spine', 0.03 + c.stoop * 0.5, -yaw * 0.9, -(0.02 + 0.035 * f) * sin(a));
    set(o, 'chest', c.stoop * 0.6 - 0.01, -yaw * 1.1, -0.012 * sin(a));
    const x = 0.075 - 0.02 * f + c.wide;
    gait(o, 'L', p, D, F, B, 0.03 + 0.012 * c.bounce, 0.78, -0.3, x, 0.09);
    gait(o, 'R', p + 0.5, D, F, B, 0.03 + 0.012 * c.bounce, 0.78, -0.3, -x, 0.09);
    const A = (0.42 + 0.1 * f) * q * c.swing,
      l = cos(TAU * (p - 0.03)),
      r = cos(TAU * (p - 0.03)),
      el = cos(TAU * (p - 0.09)),
      w = 0.08 + c.armOut;
    set(o, 'shL', A * l + 0.02, 0, w);
    set(o, 'elL', -0.3 - c.bent + 0.24 * q * el);
    set(o, 'haL', 0.12 * cos(TAU * (p - 0.15)), 0.15, 0.04);
    set(o, 'shR', -A * r + 0.02, 0, -w);
    set(o, 'elR', -0.3 - c.bent - 0.24 * q * el);
    set(o, 'haR', -0.12 * cos(TAU * (p - 0.15)), -0.15, -0.04);
    o[FL] = o[FR] = 0.5;
    const g = (1 - c.calm) * rest(c.t * 0.14, c.seed);
    set(o, 'neck', 0, yaw * 0.1 + g * 0.12);
    set(o, 'head', -0.01 + 0.012 * cos(TAU * 2 * (p - 0.1)) - c.stoop * 0.7, yaw * 0.1 + g * 0.25, -0.3 * o[2]);
  },
  /* Rennen: kurze Bodenzeit, Ferse schwingt hoch, Oberkörper nach vorn */
  run(o, c) {
    const p = c.ph / PH,
      D = 0.36,
      tr = c.S * D,
      F = tr * 0.36,
      B = tr * 0.64,
      a = TAU * (p - 0.12),
      yaw = -0.16 * cos(TAU * p);
    o[HX] = 0.01 * sin(a);
    o[HY] = -0.07 + 0.032 * cos(TAU * 2 * (p - 0.43));
    o[HZ] = 0;
    set(o, 'hips', 0.12, yaw, 0.04 * sin(a));
    set(o, 'spine', 0.1, -yaw * 0.9, -0.03 * sin(a));
    set(o, 'chest', 0.05, -yaw * 1.2, 0);
    gait(o, 'L', p, D, F, B, 0.3, 0.95, -0.12, 0.06, 0.05);
    gait(o, 'R', p + 0.5, D, F, B, 0.3, 0.95, -0.12, -0.06, 0.05);
    const l = cos(TAU * (p - 0.02)),
      w = 0.16 + c.armOut * 0.6;
    set(o, 'shL', 0.72 * l + 0.05, 0.1, w);
    set(o, 'elL', -1.5 + 0.22 * l);
    set(o, 'shR', -0.72 * l + 0.05, -0.1, -w);
    set(o, 'elR', -1.5 - 0.22 * l);
    set(o, 'haL', 0, 0.2);
    set(o, 'haR', 0, -0.2);
    o[FL] = o[FR] = 1.1;
    set(o, 'neck', -0.08);
    set(o, 'head', -0.14 + 0.02 * cos(TAU * 2 * p), yaw * 0.2, 0);
  },
  /* Auf der Stelle drehen: kleine Schritte */
  turn(o, c) {
    CLIPS.idle(o, c);
    const p = c.ph / PH;
    for (const [s, q, k] of [
      ['L', p, 1],
      ['R', p + 0.5, -1],
    ]) {
      const u = (q - floor(q)) * 2;
      legTo(o, s, k * (0.1 + c.wide), u < 1 ? 0.045 * sin(PI * u) ** 2 : 0, 0, u < 1 ? 0.3 * sin(PI * u) : 0, 0.12);
    }
    set(o, 'neck');
    set(o, 'head');
  },
  /* Sitzen: c.seat = Höhe der Sitzfläche, Füsse am Boden oder auf der Fussstütze (c.prop). Drei Haltungen nach Person.
     c.up führt durch das Hinsetzen und Aufstehen (1 = steht, 0 = sitzt): Oberkörper neigt sich vor, Knie beugen sich */
  sit(o, c) {
    const b = sin(c.t * 1.4 + c.seed),
      v = c.sitVar,
      lean = v === 1 ? 0.34 : v === 2 ? -0.16 : 0.03,
      w = wave(c.t * 0.2, c.seed) * 0.02,
      high = c.prop > 0.05,
      u = c.up,
      bow = sin(PI * u) * (high ? 0.12 : 0.42);
    o[HX] = w * 0.3;
    o[HY] = mix(c.seat + 0.1 - 0.94, -0.02, u);
    o[HZ] = -0.1 * bow;
    set(o, 'hips', (v === 2 ? -0.18 : -0.05) * (1 - u) + bow, 0, w);
    set(o, 'spine', lean * 0.55 + 0.06 + b * 0.008 + bow * 0.5, 0, -w);
    set(o, 'chest', lean * 0.5 + 0.04 - b * 0.012, wave(c.t * 0.1, c.seed + 2) * 0.05);
    const out = c.fem > 0.5 ? 0 : 0.05,
      z = mix(high ? 0.3 : v === 2 ? 0.52 : 0.4, 0.03, ss(0.1, 1, u)),
      y = max(c.prop, c.seat - 0.52) * (1 - ss(0, 0.6, u)),
      q = 1 - u;
    legTo(o, 'L', 0.09 + out, y, z, v === 1 ? 0.15 * q : 0, 0.1 + out);
    legTo(o, 'R', -0.09 - out, y, z - (v === 0 ? 0.09 * q : 0), v === 0 ? 0.3 * q : 0, 0.1 + out);
    if (v === 1) {
      armTo(o, 'L', c, 0.1, 1.05, 0.36, -1.2, -0.5, -0.5);
      armTo(o, 'R', c, 0.1, 1.05, 0.36, -1.2, -0.5, -0.5);
    } else {
      armTo(o, 'L', c, 0.12 + out, 1.07, 0.24, -1.35, -1.1, -0.15);
      armTo(o, 'R', c, 0.12 + out, 1.07, 0.26, -1.35, -1.1, -0.15);
    }
    o[FL] = o[FR] = 0.4;
    gaze(o, c);
    add(o, 'head', -lean * 0.8 - bow * 0.8);
  },
  /* Schlafen auf dem Rücken: Becken auf der Matratze (c.seat), Kopf leicht zur Seite, Hände auf dem Bauch, ruhiger Atem */
  sleep(o, c) {
    const b = sin(c.t * 1.05 + c.seed),
      side = c.sitVar === 1 ? 1 : c.sitVar === 2 ? -1 : 0.4;
    o[HY] = c.seat + 0.115 - 1;
    set(o, 'hips', -PI / 2, 0, 0);
    set(o, 'spine', 0.03 + b * 0.012);
    set(o, 'chest', 0.05 + b * 0.022);
    set(o, 'neck', 0.12, 0.15 * side);
    set(o, 'head', 0.12, 0.38 * side, 0.05 * side);
    const y = c.seat + 0.085;
    legTo(o, 'L', 0.12, y - 0.05, 1.06, -0.95, 0.4);
    legTo(o, 'R', -0.12, y - 0.05, 1.045, -0.95, 0.5);
    armTo(o, 'L', c, -0.02, 1.13 + b * 0.004, 0.16 + c.belly + b * 0.006, -0.7, 0.2, -1.2, 1, -0.3, -0.15);
    armTo(o, 'R', c, 0.3, 0.98, 0.0, -0.1, 0.3, 0.1, 1, -0.2, -0.4);
    o[FL] = 0.35;
    o[FR] = 0.5;
    o[LID] = 1;
    o[MOUTH] = 0.1 + 0.08 * b;
  },
  /* Etwas vom Boden aufheben oder abstellen: c.k 0..1, tiefster Punkt in der Mitte; Rücken gerade, Kraft aus den Beinen */
  stoop(o, c) {
    const k = sin(PI * ss(0, 1, c.k));
    o[HY] = -0.014 - 0.36 * k;
    o[HZ] = -0.17 * k;
    set(o, 'hips', 0.5 * k);
    set(o, 'spine', 0.3 * k);
    set(o, 'chest', 0.16 * k);
    set(o, 'neck', -0.12 * k);
    set(o, 'head', -0.18 * k);
    legTo(o, 'L', 0.13 + 0.05 * k, 0, 0.04, 0, 0.25);
    legTo(o, 'R', -0.13 - 0.05 * k, 0, -0.05 * k, 0.25 * k, 0.25);
    armTo(o, 'L', c, 0.235, mix(1.0, 1.02, k), mix(0.12, 0.38, k), -1.25, 0, 0.05);
    armTo(o, 'R', c, 0.235, mix(1.0, 1.02, k), mix(0.12, 0.38, k), -1.25, 0, 0.05);
    o[FL] = o[FR] = 0.45;
  },
  /* In die Hocke gehen und unten etwas reparieren */
  crouch(o, c) {
    const b = sin(c.t * 1.3 + c.seed) * 0.01;
    o[HY] = -0.5 + b;
    o[HZ] = -0.12;
    set(o, 'hips', 0.22);
    set(o, 'spine', 0.26);
    set(o, 'chest', 0.16, 0.08 * wave(c.t * 0.3, c.seed));
    set(o, 'neck', 0.06);
    set(o, 'head', 0.1, 0.14 * wave(c.t * 0.35, c.seed + 2));
    legTo(o, 'L', 0.14, 0, 0.14, 0, 0.2);
    legTo(o, 'R', -0.13, 0, -0.24, 0.85, 0.15);
    armTo(o, 'L', c, 0.12, 1.0, 0.4, -1.4, -0.4, -0.2);
    armTo(o, 'R', c, 0.1, 1.05, 0.36, -1.5, 0, 0);
    o[FL] = 0.7;
    o[FR] = 1;
  },
  /* ---- Tänze: c.beat zählt Schläge, alle Tänzer im selben Takt ---- */
  dance1(o, c) {
    // Wippen von Bein zu Bein, Arme pumpen
    const s = sin(PI * c.beat),
      b = 0.5 - 0.5 * cos(TAU * c.beat),
      d = sin(PI * (c.beat - 0.18));
    o[HX] = 0.055 * s;
    o[HY] = -0.045 - 0.04 * b;
    o[HZ] = 0.01 * b;
    set(o, 'hips', 0.04, 0.16 * d, 0.13 * s);
    set(o, 'spine', 0.04 + 0.05 * b, -0.1 * d, -0.1 * s);
    set(o, 'chest', 0.04 * b, -0.2 * d, -0.07 * s);
    legTo(o, 'L', 0.15, 0, 0.02, 0.5 * max(0, -s), 0.2);
    legTo(o, 'R', -0.15, 0, -0.01, 0.5 * max(0, s), 0.2);
    armTo(o, 'L', c, 0.27, 1.2 + 0.09 * d, 0.24, -2.1, 0.3, 0.1);
    armTo(o, 'R', c, 0.27, 1.2 - 0.09 * d, 0.24, -2.1, 0.3, 0.1);
    o[FL] = o[FR] = 1.1;
    set(o, 'neck', 0.05 * b, 0.06 * d);
    set(o, 'head', 0.1 * b - 0.05, 0.12 * d, 0.08 * s);
  },
  dance2(o, c) {
    // Seitschritt, Arme oben schwingen
    const e = (x) => ss(0, 0.8, x),
      t = c.beat - floor(c.beat / 4) * 4,
      L = 0.11 * (2 * (e(t) - e(t - 2)) - 1),
      R = 0.11 * (2 * (e(t - 1) - e(t - 3) + (t < 0.2 ? 0 : 0)) - 1),
      b = 0.5 - 0.5 * cos(TAU * c.beat),
      w = sin(PI * 0.5 * c.beat);
    const up = (x) => 0.05 * sin(PI * clamp(x / 0.8)) ** 2;
    o[HX] = (L + R) / 2;
    o[HY] = -0.035 - 0.03 * b;
    set(o, 'hips', 0.02, 0.1 * w, 0.09 * w);
    set(o, 'spine', 0, -0.05 * w, -0.1 * w);
    set(o, 'chest', -0.06, -0.06 * w, -0.1 * w);
    legTo(o, 'L', 0.1 + L, t < 1 ? up(t) : t >= 2 && t < 3 ? up(t - 2) : 0, 0, 0, 0.14);
    legTo(o, 'R', -0.1 + R, t >= 1 && t < 2 ? up(t - 1) : t >= 3 ? up(t - 3) : 0, 0, 0, 0.14);
    armTo(o, 'L', c, 0.2 + 0.13 * w, 1.84 - 0.03 * b, 0.1, -2.9, 1.0, -0.25 * w, 1, 0, 0.1);
    armTo(o, 'R', c, 0.2 - 0.13 * w, 1.84 - 0.03 * b, 0.1, -2.9, 1.0, 0.25 * w, 1, 0, 0.1);
    o[FL] = o[FR] = 0.15;
    set(o, 'neck', -0.06, 0, 0.05 * w);
    set(o, 'head', -0.06 + 0.06 * b, 0.12 * w, 0.1 * w);
  },
  dance3(o, c) {
    // Disco: eine Hand in die Hüfte, die andere zeigt hoch und quer hinunter
    const t = c.beat - floor(c.beat / 2) * 2,
      k = ss(0, 0.55, t) - ss(1, 1.55, t),
      s = sin(PI * c.beat),
      b = 0.5 - 0.5 * cos(TAU * c.beat);
    o[HX] = -0.05 + 0.09 * k;
    o[HY] = -0.05 - 0.02 * b;
    set(o, 'hips', 0, mix(-0.1, 0.2, k), mix(-0.1, 0.12, k));
    set(o, 'spine', 0, mix(0.1, -0.15, k), mix(0.07, -0.1, k));
    set(o, 'chest', mix(0.1, -0.1, k), mix(0.25, -0.3, k), mix(0.05, -0.1, k));
    legTo(o, 'L', 0.17, 0, 0.03, 0.35 * (1 - k), 0.35);
    legTo(o, 'R', -0.16, 0, -0.02, 0.3 * k, 0.2);
    armTo(o, 'R', c, mix(-0.1, 0.42, k), mix(1.0, 1.82, k), mix(0.24, 0.12, k), mix(-0.7, -2.7, k), 0.2, mix(-0.5, 0.45, k), 1, -0.3, -0.2);
    set(o, 'shL', 0.35, 0, 0.75);
    set(o, 'elL', -0.4, 0.1, -1.45);
    set(o, 'haL', 0, 0, -0.35);
    o[FL] = 0.6;
    o[FR] = 0.55;
    set(o, 'neck', -0.05 * k, -0.1 * k);
    set(o, 'head', mix(0.1, -0.18, k), mix(0.1, -0.35, k), 0.05 * s);
  },
  dance4(o, c) {
    // Twist: Füsse drehen auf den Ballen, Arme gegen die Hüfte
    const s = sin(PI * c.beat),
      b = 0.5 - 0.5 * cos(TAU * c.beat),
      low = 0.5 + 0.5 * sin((PI * c.beat) / 8);
    o[HX] = 0.03 * s;
    o[HY] = -0.09 - 0.1 * low - 0.015 * b;
    o[HZ] = -0.03 * low;
    set(o, 'hips', 0.08 + 0.1 * low, 0.42 * s, 0.04 * s);
    set(o, 'spine', 0.02, -0.35 * s);
    set(o, 'chest', 0, -0.4 * s);
    legTo(o, 'L', 0.13, 0, 0.03, 0.24, 0.1 + 0.42 * s);
    legTo(o, 'R', -0.13, 0, -0.02, 0.24, 0.1 - 0.42 * s);
    armTo(o, 'L', c, 0.24, 1.18, 0.25 + 0.05 * s, -1.9, 0.3, 0);
    armTo(o, 'R', c, 0.24, 1.18, 0.25 - 0.05 * s, -1.9, 0.3, 0);
    o[FL] = o[FR] = 1.2;
    set(o, 'neck', 0, 0.12 * s);
    set(o, 'head', -0.06, 0.18 * s, 0.05 * s);
  },
  /* Ducken vor Angst: tief in den Knien, Hände über dem Kopf, zittern */
  cower(o, c) {
    const z = sin(c.t * 31) * 0.004,
      b = sin(c.t * 5) * 0.012;
    o[HY] = -0.36 + b * 0.3;
    o[HZ] = -0.09;
    o[HX] = z;
    set(o, 'hips', 0.28);
    set(o, 'spine', 0.42 + b);
    set(o, 'chest', 0.3);
    set(o, 'neck', 0.2);
    set(o, 'head', 0.1, 0.08, 0);
    legTo(o, 'L', 0.12, 0, 0.1, 0, 0.1);
    legTo(o, 'R', -0.12, 0, -0.1, 0.55, 0.1);
    armTo(o, 'L', c, 0.05 + z, 1.7, 0.1, -2.7, -0.6, -0.9, 1, -0.2, 0.5);
    armTo(o, 'R', c, 0.05 - z, 1.68, 0.12, -2.7, -0.6, -0.9, 1, -0.2, 0.5);
    o[FL] = o[FR] = 0.35;
    o[BROW] = -1;
    o[LID] = 0.35;
  },
  /* Kampfhaltung: seitlich, Fäuste oben, federn */
  guard(o, c) {
    const h = sin(c.t * 7 + c.seed),
      w = sin(c.t * 3.5 + c.seed);
    o[HX] = 0.02 * w;
    o[HY] = -0.085 + 0.012 * h;
    o[HZ] = 0.012 * w;
    set(o, 'hips', 0.04, -0.42);
    set(o, 'spine', 0.12, 0.06);
    set(o, 'chest', 0.08, 0.1);
    set(o, 'neck', 0.08, 0.1);
    set(o, 'head', 0.06, 0.16);
    legTo(o, 'L', 0.1, 0, 0.16, 0.08 + 0.04 * h, -0.1);
    legTo(o, 'R', -0.13, 0, -0.17, 0.42 + 0.05 * h, 0.55);
    armTo(o, 'L', c, 0.12, 1.42 + 0.01 * h, 0.3 + 0.01 * w, -2.45, 0.5, -0.1, 0.35, -1, 0);
    armTo(o, 'R', c, 0.1, 1.4 - 0.01 * h, 0.2, -2.55, 0.5, -0.15, 0.35, -1, 0);
    o[FL] = o[FR] = 1.9;
    o[BROW] = 1;
  },
  /* Einmal-Bewegungen: c.k läuft von 0 bis 1 */
  startle(o, c) {
    const k = c.k,
      hop = sin(PI * clamp(k / 0.22)) * (k < 0.22 ? 1 : 0),
      a = ss(0, 0.1, k) * (1 - ss(0.55, 1, k)),
      d = ss(0.12, 0.24, k) * (1 - ss(0.5, 0.95, k)),
      t = sin(c.t * 34) * 0.004 * a;
    o[HY] = -0.014 + 0.05 * hop - 0.1 * d;
    o[HZ] = -0.07 * a;
    o[HX] = t;
    set(o, 'hips', -0.05 * a);
    set(o, 'spine', -0.14 * a, 0.08 * a);
    set(o, 'chest', -0.08 * a, 0.12 * a);
    set(o, 'neck', 0.1 * a);
    set(o, 'head', 0.14 * a, -0.05 * a);
    const back = 0.12 * a;
    legTo(o, 'L', 0.1 + 0.02 * a, 0.05 * hop, 0.02, 0.25 * hop, 0.14);
    legTo(o, 'R', -0.11 - 0.02 * a, 0.06 * hop, -back, 0.3 * a, 0.2);
    armTo(o, 'L', c, mix(0.19, 0.24, a), mix(0.95, 1.4, a), mix(0.05, 0.3, a), mix(-0.2, -2.6, a), mix(0.1, 0.9, a), 0, 0.9, -1, 0);
    armTo(o, 'R', c, mix(0.19, 0.2, a), mix(0.95, 1.33, a), mix(0.05, 0.32, a), mix(-0.2, -2.5, a), mix(0.1, 0.9, a), 0, 0.9, -1, 0);
    o[FL] = o[FR] = mix(0.42, -0.1, a);
    o[MOUTH] = a * 0.8;
    o[BROW] = -a;
    o[LID] = -a;
  },
  fall(o, c) {
    play(FALL, c.k, o, c);
    o[MOUTH] = ss(0.05, 0.2, c.k) * (1 - ss(0.7, 1, c.k)) * 0.8;
    o[BROW] = -1;
    o[LID] = ss(0.6, 0.72, c.k) * 0.9;
  },
  lie(o, c) {
    play(FALL, 1, o, c);
    const b = sin(c.t * 1.9);
    add(o, 'spine', b * 0.012);
    add(o, 'head', -b * 0.01, rest(c.t * 0.4, c.seed) * 0.2);
    o[BROW] = -0.6;
    o[LID] = 0.75;
  },
  getup(o, c) {
    play(RISE, c.k, o, c);
    o[BROW] = -0.5 * (1 - c.k);
    o[LID] = 0.6 * (1 - ss(0, 0.35, c.k));
  },
};

/* ---------- Schlüssel-Haltungen für Fallen und Aufstehen ----------
   Zeit, Becken (x y z, Drehung x y z), Wirbelsäule, Brust, Kopf, Handgelenke links/rechts (Ziel im Rahmen der Brust),
   Füsse links/rechts (x y z, Kippen). Dazwischen verbindet eine glatte Kurve (Catmull-Rom). */
const FALL = [
  [0.0, 0, -0.014, 0, 0, 0, 0, 0.01, 0, 0, 0.19, 0.95, 0.06, 0.19, 0.95, 0.06, 0.1, 0, 0.01, 0, -0.1, 0, -0.01, 0],
  [0.14, 0.01, -0.05, -0.1, -0.22, 0.12, 0.04, -0.2, -0.16, 0.25, 0.42, 1.36, 0.24, 0.46, 1.42, 0.14, 0.1, 0, 0.03, -0.1, -0.11, 0.05, -0.13, 0.1],
  [0.36, 0.01, -0.3, -0.3, -0.5, 0.1, 0.05, 0.1, 0.05, 0.4, 0.5, 1.38, 0.1, 0.5, 1.3, -0.12, 0.11, 0.02, 0.05, -0.35, -0.12, 0, -0.1, -0.1],
  [0.54, 0, -0.815, -0.45, -0.7, 0.05, 0.02, 0.3, 0.14, 0.34, 0.45, 1.1, -0.2, 0.42, 1.05, -0.26, 0.12, 0.1, 0.1, -0.5, -0.12, 0.03, 0.02, -0.3],
  [0.7, 0, -0.862, -0.5, -1.36, 0.02, 0, 0.12, 0.02, 0.2, 0.5, 1.2, -0.06, 0.5, 1.14, -0.05, 0.14, 0.24, 0.16, -0.75, -0.13, 0.17, 0.08, -0.6],
  [0.85, 0, -0.874, -0.51, -1.5, 0, 0, 0.03, -0.02, 0.05, 0.42, 1.08, -0.02, 0.46, 1.16, -0.03, 0.15, 0.03, 0.12, -0.25, -0.15, 0.02, 0.28, -1.05],
  [1.0, 0, -0.876, -0.51, -1.52, 0, 0, 0.02, 0, 0.08, 0.4, 1.06, 0.0, 0.44, 1.12, -0.02, 0.15, 0, 0.1, 0, -0.15, 0.0, 0.3, -1.2],
];
const RISE = [
  [0.0, 0, -0.876, -0.51, -1.52, 0, 0, 0.02, 0, 0.08, 0.4, 1.06, 0.0, 0.44, 1.12, -0.02, 0.15, 0, 0.1, 0, -0.15, 0.0, 0.3, -1.2],
  [0.16, 0, -0.87, -0.5, -1.15, 0.02, 0, 0.28, 0.2, 0.42, 0.36, 1.02, -0.14, 0.3, 1.06, 0.1, 0.13, 0, 0.0, 0, -0.14, 0.02, 0.16, -0.5],
  [0.32, 0.01, -0.845, -0.46, -0.45, 0.1, -0.03, 0.42, 0.25, 0.22, 0.36, 0.98, -0.2, 0.2, 1.06, 0.26, 0.12, 0, -0.04, 0, -0.12, 0.03, 0.0, 0],
  [0.5, 0.02, -0.7, -0.32, 0.42, 0.14, -0.05, 0.46, 0.22, 0.02, 0.32, 0.92, 0.05, 0.16, 1.02, 0.34, 0.12, 0, 0.0, 0.05, -0.12, 0, -0.1, 0.35],
  [0.68, 0.01, -0.42, -0.14, 0.56, 0.08, -0.02, 0.36, 0.14, -0.2, 0.16, 1.0, 0.28, 0.14, 1.0, 0.3, 0.11, 0, 0.01, 0, -0.11, 0, -0.1, 0.4],
  [0.85, 0, -0.13, -0.03, 0.26, 0.02, 0, 0.18, 0.06, -0.12, 0.18, 0.96, 0.14, 0.18, 0.96, 0.14, 0.1, 0, 0.01, 0, -0.1, 0.025, -0.05, 0.25],
  [1.0, 0, -0.014, 0, 0, 0, 0, 0.01, 0, 0, 0.19, 0.95, 0.06, 0.19, 0.95, 0.06, 0.1, 0, 0.01, 0, -0.1, 0, -0.01, 0],
];
for (const K of [FALL, RISE])
  K.forEach((r, i) => {
    const a = K[max(0, i - 1)],
      b = K[min(K.length - 1, i + 1)];
    r.slope = r.map((v, j) => (i === 0 || i === K.length - 1 ? 0 : (b[j] - a[j]) / (b[0] - a[0])));
  });
const key = new Float32Array(25);
function play(K, t, o, c) {
  let i = 0;
  while (i < K.length - 2 && t > K[i + 1][0]) i++;
  const a = K[i],
    b = K[i + 1],
    h = b[0] - a[0],
    u = clamp((t - a[0]) / h),
    u2 = u * u,
    u3 = u2 * u,
    A = 2 * u3 - 3 * u2 + 1,
    B = (u3 - 2 * u2 + u) * h,
    C = 3 * u2 - 2 * u3,
    D = (u3 - u2) * h;
  for (let j = 1; j < a.length; j++) key[j] = A * a[j] + B * a.slope[j] + C * b[j] + D * b.slope[j];
  const v = key;
  o[HX] = v[1];
  o[HY] = v[2];
  o[HZ] = v[3];
  set(o, 'hips', v[4], v[5], v[6]);
  set(o, 'spine', v[7]);
  set(o, 'chest', v[8]);
  set(o, 'neck', v[9] * 0.4);
  set(o, 'head', v[9] * 0.6);
  armTo(o, 'L', c, v[10], v[11], v[12], -0.4 - v[12] * 2.5, 0.2, 0.2, 0.8, -0.4, -0.6);
  armTo(o, 'R', c, v[13], v[14], v[15], -0.4 - v[15] * 2.5, 0.2, 0.2, 0.8, -0.4, -0.6);
  o[FL] = o[FR] = 0.3;
  legTo(o, 'L', v[16], max(0, v[17]), v[18], v[19], 0.15);
  legTo(o, 'R', v[20], max(0, v[21]), v[22], v[23], 0.15);
}

/* ---------- Teil-Bewegungen ---------- */
const ARM_R = ['shR', 'elR', 'haR'],
  ARM_L = ['shL', 'elL', 'haL'],
  ARMS = [...ARM_L, ...ARM_R];
/* Gesten beim Reden: Handgelenk x y z, Hand-Drehung x y z, Finger */
const GEST = [
  [0.21, 1.0, 0.14, -0.7, 0.2, 0, 0.5], // unten, locker
  [0.23, 1.13, 0.27, -1.4, 1.1, 0, 0.25], // offene Hand anbieten
  [0.35, 1.13, 0.2, -1.25, 1.0, 0.35, 0.15], // zur Seite öffnen
  [0.13, 1.22, 0.29, -1.65, 0.35, -0.2, 1.0], // genau erklären, Finger zusammen
  [0.27, 1.32, 0.25, -2.2, 0.5, 0, 0.35], // anheben
  [0.17, 1.1, 0.3, -1.45, -0.9, -0.3, 0.2], // Handfläche nach unten: ruhig
  [0.05, 1.27, 0.19, -1.5, 0.1, -1.0, 0.35], // Hand auf die Brust
];
function gesture(o, s, c, t, seed, fi) {
  const T = 1.35,
    i = floor(t / T),
    k = ss(0, 0.5, t / T - i),
    pick = (n) => GEST[hash(n * 3.1 + seed) < 0.3 ? 0 : 1 + floor(hash(n * 7.7 + seed) * 5.99)],
    a = pick(i - 1),
    b = pick(i),
    g = (j) => mix(a[j], b[j], k);
  const beat = sin(c.t * 6.1 + seed) * 0.012 * c.speak,
    lift = 0.03 * sin(PI * k);
  armTo(o, s, c, g(0) + c.armOut * 0.3, g(1) + beat + lift, g(2) + beat * 0.6, g(3) + beat * 6, g(4), g(5));
  o[fi] = g(6);
}
export const OVERLAYS = {
  /* Reden: beide Hände erzählen mit, Kopf betont, Mund bewegt sich */
  talk: {
    joints: [...ARMS, 'head', 'neck', 'chest'],
    fingers: 'LR',
    fn(o, c) {
      gesture(o, 'L', c, c.t * 0.9 + 0.6, c.seed + 2, FL);
      gesture(o, 'R', c, c.t, c.seed, FR);
      const w = wave(c.t * 0.9, c.seed + 6);
      set(o, 'chest', 0.01, 0.09 * w, 0.02 * w);
      set(o, 'neck', 0.03 * wave(c.t * 1.7, c.seed));
      set(o, 'head', 0.05 * wave(c.t * 1.9, c.seed + 1), 0.1 * wave(c.t * 0.7, c.seed + 8), 0.07 * wave(c.t * 0.8, c.seed + 4));
      o[MOUTH] = max(0, 0.35 + 0.65 * sin(c.t * 11 + 2 * sin(c.t * 4.3))) * (0.5 + 0.5 * wave(c.t * 2.1, c.seed)) * c.speak;
      o[BROW] = -0.25 * max(0, wave(c.t * 0.8, c.seed + 7));
    },
  },
  /* mit einer Hand reden (die rechte hält etwas) */
  talkL: {
    joints: [...ARM_L, 'head', 'neck'],
    fingers: 'L',
    fn(o, c) {
      OVERLAYS.talk.fn(o, c);
    },
  },
  /* nur mit Kopf und Mund reden (beide Hände voll) */
  say: {
    joints: ['head', 'neck'],
    fingers: '',
    fn(o, c) {
      OVERLAYS.talk.fn(o, c);
    },
  },
  /* Zuhören: ab und zu nicken, Kopf leicht schief */
  listen: {
    joints: ['head', 'neck'],
    fingers: '',
    fn(o, c) {
      const t = c.t * 0.3 + c.seed,
        f = t - floor(t),
        n = f < 0.35 ? sin((f / 0.35) * TAU * 2) * 0.09 * sin((f / 0.35) * PI) : 0;
      set(o, 'neck', 0.04 + n * 0.5);
      set(o, 'head', 0.02 + n, 0, 0.07 * rest(c.t * 0.12, c.seed));
      o[BROW] = -0.2 * max(0, wave(c.t * 0.4, c.seed + 1));
    },
  },
  crossed: {
    joints: ARMS,
    fingers: 'LR',
    fn(o, c) {
      // Arme verschränkt
      armTo(o, 'L', c, -0.09, 1.17, 0.185 + c.belly, -1.5, 0.35, -1.25, 1, -0.9, 0.1);
      armTo(o, 'R', c, -0.07, 1.2, 0.225 + c.belly, -1.5, 0.35, -1.15, 1, -0.9, 0.1);
      o[FL] = 0.35;
      o[FR] = 0.5;
    },
  },
  /* D-Phone am Ohr, die linke Hand erzählt mit (nur beim Sprechen) */
  tel: {
    joints: [...ARMS, 'head', 'neck'],
    fingers: 'LR',
    fn(o, c) {
      armTo(o, 'R', c, c.ear + 0.012, c.earY - 0.15, 0.075, -3.42, 0.15, 0.2, 0.55, -1, 0.5);
      o[FR] = 0.62;
      if (c.speak > 0.02) gesture(o, 'L', c, c.t, c.seed + 3, FL);
      else {
        armTo(o, 'L', c, 0.21, 1.0, 0.12, -0.6, 0.2, 0);
        o[FL] = 0.5;
      }
      set(o, 'neck', 0.05, 0.05 * wave(c.t * 0.3, c.seed));
      set(o, 'head', 0.06 + 0.04 * wave(c.t * 1.2, c.seed), 0.14 * rest(c.t * 0.2, c.seed), 0.13);
      o[MOUTH] = max(0, 0.35 + 0.65 * sin(c.t * 11 + 2 * sin(c.t * 4.3))) * (0.5 + 0.5 * wave(c.t * 2.1, c.seed)) * c.speak;
    },
  },
  /* aufs D-Phone schauen und tippen */
  read: {
    joints: [...ARM_R, 'head', 'neck'],
    fingers: 'R',
    fn(o, c) {
      set(o, 'shR', -0.5, 0.25, -0.02 - c.armOut * 0.5);
      set(o, 'elR', -1.62, 0, 0.35);
      set(o, 'haR', -0.1, -1.25, 0.1);
      set(o, 'neck', 0.12);
      set(o, 'head', 0.26 + wave(c.t * 0.3, c.seed) * 0.05, -0.14 + wave(c.t * 0.2, c.seed) * 0.05, 0.03);
      o[FR] = 0.7 + 0.08 * max(0, sin(c.t * 9)) * ss(0, 0.3, wave(c.t * 0.5, c.seed));
      o[LID] = 0.3;
    },
  },
  /* Tablet oder Klemmbrett in der linken Hand, rechts tippen oder schreiben */
  tablet: {
    joints: [...ARMS, 'head', 'neck'],
    fingers: 'LR',
    fn(o, c) {
      const tap = max(0, sin(c.t * 2.3)) * max(0, sin(c.t * 0.5));
      set(o, 'shL', -0.42, -0.2, 0.06 + c.armOut * 0.5);
      set(o, 'elL', -1.42, 0, -0.4);
      set(o, 'haL', -0.1, 1.2, 0);
      set(o, 'shR', -0.4, 0.2, -0.08 - c.armOut * 0.5);
      set(o, 'elR', -1.5 + tap * 0.08, 0, 0.55);
      set(o, 'haR', 0.1 + tap * 0.15, -0.6, 0);
      set(o, 'neck', 0.1);
      set(o, 'head', 0.22 + sin(c.t * 0.6) * 0.03, 0.1 + sin(c.t * 0.37) * 0.05);
      o[FL] = 0.6;
      o[FR] = 0.55;
      o[LID] = 0.25;
    },
  },
  serve: {
    joints: ARM_R,
    fingers: 'R',
    fn(o, c) {
      // Glas vor sich halten
      armTo(o, 'R', c, 0.2 + c.armOut * 0.4, 1.13 + 0.01 * sin(c.t * 0.8), 0.24 + c.belly, -1.57, 0, -0.25);
      o[FR] = 0.95;
    },
  },
  /* Trinken: Glas halten, anheben, einen Schluck nehmen, absetzen (alle 9–12 s) */
  drink: {
    joints: [...ARM_R, 'head', 'neck'],
    fingers: 'R',
    fn(o, c) {
      const T = 9 + 3 * hash(c.seed),
        t = (c.t + c.seed * 3) % T,
        k = ss(1, 2.1, t) * (1 - ss(3.5, 4.6, t)),
        sip = ss(1.9, 2.5, t) * (1 - ss(3.1, 3.6, t));
      const x = mix(0.2 + c.armOut * 0.4, 0.105, k),
        y = mix(1.13 + 0.01 * sin(c.t * 0.8), c.mouthY - 0.045 - 0.02 * sip, k),
        z = mix(0.24 + c.belly, c.mouthZ + 0.075, k);
      armTo(o, 'R', c, x, y, z, -1.57 - 0.3 * k - 0.75 * sip, 0, mix(-0.25, -1.1, k), 0.75, -1, 0);
      o[FR] = 0.95;
      set(o, 'neck', -0.05 * sip + 0.03 * k);
      set(o, 'head', 0.04 * k - 0.2 * sip, -0.05 * k, 0);
      o[LID] = 0.6 * sip;
    },
  },
  staff: {
    joints: ARM_R,
    fingers: 'R',
    fn(o) {
      set(o, 'shR', -0.42, 0, -0.16);
      set(o, 'elR', -1.12);
      set(o, 'haR', -0.03, 0, 0.16);
      o[FR] = 1.15;
    },
  }, // Stab senkrecht neben sich
  clasp: {
    joints: ARMS,
    fingers: 'LR',
    fn(o) {
      // Hände vor dem Körper übereinander (Türsteher)
      set(o, 'shL', -0.32, 0, 0.16);
      set(o, 'elL', -0.42, 0, -0.86);
      set(o, 'haL', 0, 0.3, 0);
      set(o, 'shR', -0.4, 0, -0.16);
      set(o, 'elR', -0.42, 0, 0.86);
      set(o, 'haR', 0, -0.3, 0);
      o[FL] = 0.5;
      o[FR] = 0.7;
    },
  },
  akimbo: {
    joints: ARMS,
    fingers: 'LR',
    fn(o) {
      // Hände in die Seiten
      set(o, 'shL', 0.3, 0, 0.72);
      set(o, 'elL', -0.35, 0, -1.5);
      set(o, 'haL', 0, 0, -0.3);
      set(o, 'shR', 0.3, 0, -0.72);
      set(o, 'elR', -0.35, 0, 1.5);
      set(o, 'haR', 0, 0, 0.3);
      o[FL] = o[FR] = 0.55;
    },
  },
  carry: {
    joints: ARM_R,
    fingers: 'R',
    fn(o, c) {
      set(o, 'shR', 0.03 + 0.1 * sin(c.ph), 0, -0.14 - c.armOut);
      set(o, 'elR', -0.1);
      set(o, 'haR', -0.03 - 0.1 * sin(c.ph));
      o[FR] = 1.1;
    },
  }, // Tasche: Arm schwingt kaum
  wave: {
    joints: [...ARM_R, 'head'],
    fingers: 'R',
    fn(o, c) {
      // Winken
      const w = sin(c.t * 9);
      armTo(o, 'R', c, 0.34 + 0.05 * w, 1.62, 0.16, -2.9, 1.2, 0.35 * w, 1, -0.6, 0);
      o[FR] = 0.05;
      set(o, 'head', -0.02, 0, 0.06);
    },
  },
  /* Kiste vor der Brust tragen */
  haul: {
    joints: ARMS,
    fingers: 'LR',
    fn(o, c) {
      const b = 0.006 * sin(c.ph * 2);
      armTo(o, 'L', c, 0.243, 1.07 + b, 0.38, -1.5, 0, 0.02);
      armTo(o, 'R', c, 0.243, 1.07 + b, 0.38, -1.5, 0, 0.02);
      o[FL] = o[FR] = 0.3;
    },
  },
  /* An einem Pult tippen */
  type: {
    joints: [...ARMS, 'head', 'neck'],
    fingers: 'LR',
    fn(o, c) {
      const on = ss(-0.3, 0.1, wave(c.t * 0.35, c.seed)),
        a = sin(c.t * 8.7) * on,
        b = sin(c.t * 7.3 + 1) * on,
        w = wave(c.t * 0.5, c.seed + 4) * 0.05;
      armTo(o, 'L', c, 0.09 + w, 1.16 + 0.012 * a, 0.36, -1.45 + 0.12 * a, -0.95, -0.1);
      armTo(o, 'R', c, 0.09 - w, 1.16 + 0.012 * b, 0.36, -1.45 + 0.12 * b, -0.95, -0.1);
      o[FL] = 0.45 + 0.2 * a;
      o[FR] = 0.45 + 0.2 * b;
      set(o, 'neck', 0.08);
      set(o, 'head', 0.16 + 0.05 * wave(c.t * 0.3, c.seed), 0.14 * wave(c.t * 0.25, c.seed + 7));
      o[LID] = 0.2;
    },
  },
  /* Schrauben: die linke Hand hält, die rechte dreht in Schüben, dazwischen nachschauen */
  fix: {
    joints: [...ARMS, 'chest', 'head', 'neck'],
    fingers: 'LR',
    fn(o, c) {
      const T = 5.2,
        t = (c.t + c.seed) % T,
        on = ss(0, 0.4, t) * (1 - ss(3.6, 4.1, t)),
        r = sin(c.t * 5.2) * on;
      set(o, 'chest', 0.07, 0.05 * r);
      armTo(o, 'L', c, 0.13, 1.2, 0.33, -1.6, -0.3, -0.25);
      armTo(o, 'R', c, 0.13 + 0.03 * r, 1.24 + 0.035 * sin(c.t * 5.2 + 1) * on, 0.35 - 0.04 * (1 - on), -1.6 + 0.3 * r, 0.15, 0.5 * r);
      o[FL] = 0.75;
      o[FR] = 1.05;
      set(o, 'neck', 0.06);
      set(o, 'head', 0.12, 0.2 * (1 - on) - 0.05);
      o[LID] = 0.15;
    },
  },
  /* Theke oder Stand abwischen */
  wipe: {
    joints: [...ARM_R, 'chest', 'head'],
    fingers: 'R',
    fn(o, c) {
      const a = c.t * 3.1,
        m = 0.12 * wave(c.t * 0.25, c.seed);
      set(o, 'chest', 0.12, -0.08 + 0.05 * sin(a));
      armTo(o, 'R', c, 0.1 + m + 0.07 * cos(a), 1.0, 0.36 + 0.05 * sin(a), -1.35, -1.2, 0);
      o[FR] = 0.2;
      set(o, 'head', 0.18, -0.1 + m);
    },
  },
  /* Waren zurechtrücken: beide Hände mal hier, mal dort */
  tidy: {
    joints: [...ARMS, 'chest', 'head'],
    fingers: 'LR',
    fn(o, c) {
      const a = rest(c.t * 0.42, c.seed + 3),
        b = rest(c.t * 0.38, c.seed + 8);
      set(o, 'chest', 0.1, 0.12 * a);
      armTo(o, 'L', c, 0.16 + 0.12 * a, 1.08 + 0.05 * b, 0.33, -1.4, -0.7, 0);
      armTo(o, 'R', c, 0.16 - 0.12 * a, 1.08 - 0.05 * b, 0.33, -1.4, -0.7, 0);
      o[FL] = 0.5 + 0.3 * b;
      o[FR] = 0.5 - 0.3 * b;
      set(o, 'head', 0.2, 0.25 * a);
    },
  },
  /* Sich strecken und gähnen (nach dem Aufstehen) */
  stretch: {
    joints: [...ARMS, 'spine', 'chest', 'head', 'neck'],
    fingers: 'LR',
    fn(o, c) {
      const k = sin(PI * ss(0, 1, c.a));
      armTo(o, 'L', c, mix(0.2, 0.2, k), mix(0.95, 1.9, k), 0.05 + 0.16 * sin(PI * k), -2.9 * k, 0.2, 0.2 * k, 1, -0.2, 0.2);
      armTo(o, 'R', c, mix(0.2, 0.26, k), mix(0.95, 1.86, k), 0.05 + 0.16 * sin(PI * k), -2.9 * k, 0.2, 0.2 * k, 1, -0.2, 0.2);
      set(o, 'spine', -0.1 * k, 0, 0.05 * k);
      set(o, 'chest', -0.16 * k);
      set(o, 'neck', -0.12 * k);
      set(o, 'head', -0.2 * k);
      o[FL] = o[FR] = 1.2 * k;
      o[MOUTH] = 0.9 * ss(0.25, 0.5, c.a) * (1 - ss(0.6, 0.8, c.a));
      o[LID] = 0.9 * k;
    },
  },
  /* Panik beim Flüchten: Arme hoch, Kopf schaut zwischendurch zurück */
  panic: {
    joints: [...ARMS, 'head', 'neck'],
    fingers: 'LR',
    fn(o, c) {
      const a = sin(c.t * 8.3),
        b = sin(c.t * 7.1 + 1),
        r = rest(c.t * 0.6, c.seed);
      armTo(o, 'L', c, 0.25 + 0.05 * a, 1.68 + 0.06 * b, 0.12, -2.8, 0.9, 0.2 * a, 1, -0.5, 0.2);
      armTo(o, 'R', c, 0.25 + 0.05 * b, 1.66 + 0.06 * a, 0.14, -2.8, 0.9, 0.2 * b, 1, -0.5, 0.2);
      o[FL] = o[FR] = 0.1;
      set(o, 'neck', -0.05, 0.35 * r);
      set(o, 'head', -0.1, 0.5 * r);
      o[MOUTH] = 0.75;
      o[BROW] = -1;
      o[LID] = -0.8;
    },
  },
  /* Schimpfen (20b): vorgebeugt, die flache Hand hackt im Takt der Worte, die andere in der Seite, Brauen tief */
  scold: {
    joints: [...ARMS, 'chest', 'spine', 'head', 'neck'],
    fingers: 'LR',
    fn(o, c) {
      const s = 0.25 + 0.75 * c.speak,
        b = sin(c.t * 8.4) * s,
        w = wave(c.t * 0.9, c.seed);
      set(o, 'spine', 0.07 + 0.03 * b * s, 0.05 * w);
      set(o, 'chest', 0.09 + 0.03 * b, 0.12);
      armTo(o, 'R', c, 0.13 + 0.05 * w, 1.34 + 0.055 * b, 0.4 + 0.02 * b, -1.75 + 0.2 * b, -0.5, -0.1 + 0.15 * w, 0.6, -1, 0);
      o[FR] = 0.28;
      set(o, 'shL', 0.3, 0, 0.72);
      set(o, 'elL', -0.35, 0, -1.5);
      set(o, 'haL', 0, 0, -0.3);
      o[FL] = 0.7;
      set(o, 'neck', 0.1 + 0.04 * b, 0.05 * w);
      set(o, 'head', 0.03 + 0.05 * b, 0.12 * wave(c.t * 1.5, c.seed + 4) * s, 0.05 * w);
      o[MOUTH] = max(0, 0.5 + 0.7 * sin(c.t * 12.5 + 2 * sin(c.t * 4.9))) * c.speak;
      o[BROW] = 1;
    },
  },
  /* Beschwichtigen und Angst: beide Hände offen vor der Brust, Oberkörper weicht zurück */
  plead: {
    joints: [...ARMS, 'chest', 'spine', 'head', 'neck'],
    fingers: 'LR',
    fn(o, c) {
      const t = sin(c.t * 27) * 0.004,
        b = sin(c.t * 5.2) * 0.02 * (0.3 + c.speak);
      set(o, 'spine', -0.07);
      set(o, 'chest', -0.05);
      armTo(o, 'L', c, 0.17 + t, 1.3 + b, 0.33, -2.85, 0.35, 0.1, 0.55, -1, 0);
      armTo(o, 'R', c, 0.17 - t, 1.3 + b, 0.33, -2.85, 0.35, 0.1, 0.55, -1, 0);
      o[FL] = o[FR] = 0.1;
      set(o, 'neck', -0.03);
      set(o, 'head', 0.02, 0.1 * wave(c.t * 1.2, c.seed), 0.05);
      o[MOUTH] = max(0, 0.35 + 0.65 * sin(c.t * 12 + 2 * sin(c.t * 5.3))) * c.speak;
      o[BROW] = -1;
      o[LID] = -0.5;
    },
  },
  /* In eine Richtung zeigen: c.point = Winkel zur Seite (links = +), relativ zum Körper */
  point: {
    joints: [...ARMS, 'chest', 'head', 'neck'],
    fingers: 'LR',
    fn(o, c) {
      const y = clamp(c.point || 0, -1.5, 1.5),
        s = y > 0 ? 'L' : 'R',
        a = abs(y),
        b = 0.012 * sin(c.t * 3.1);
      set(o, 'chest', 0, 0.35 * y);
      // die Schulter dreht mit, der Arm macht den Rest
      const r = a - 0.35 * a;
      armTo(o, s, c, c.sw + 0.5 * sin(r), 1.4 + b, 0.5 * cos(r), -1.58, 1.35, -r * 0.6, 0.3, -1, 0);
      o[s === 'L' ? FL : FR] = 0.12;
      const q = s === 'L' ? 'R' : 'L';
      set(o, 'sh' + q, 0.04, 0, q === 'L' ? 0.1 : -0.1);
      set(o, 'el' + q, -0.28);
      o[q === 'L' ? FL : FR] = 0.4;
      set(o, 'neck', 0, 0.2 * y);
      set(o, 'head', 0, 0.35 * y * (0.5 + 0.5 * sin(c.t * 1.1)));
      o[MOUTH] = max(0, 0.35 + 0.65 * sin(c.t * 11 + 2 * sin(c.t * 4.3))) * c.speak;
    },
  },
  /* Schubsen: beide Hände stossen nach vorn (c.a von 0 bis 1) */
  shove: {
    joints: [...ARMS, 'chest', 'spine', 'head'],
    fingers: 'LR',
    fast: true,
    fn(o, c) {
      const w = ss(0, 0.22, c.a) * (1 - ss(0.22, 0.4, c.a)),
        h = ss(0.22, 0.42, c.a) * (1 - ss(0.6, 1, c.a)),
        z = 0.24 - 0.06 * w + 0.32 * h,
        y = 1.26 + 0.04 * h;
      armTo(o, 'L', c, 0.15, y, z, -2.75, 0.3, 0, 0.7, -0.8, 0);
      armTo(o, 'R', c, 0.15, y, z, -2.75, 0.3, 0, 0.7, -0.8, 0);
      set(o, 'spine', -0.05 * w + 0.22 * h);
      set(o, 'chest', -0.04 * w + 0.12 * h);
      set(o, 'head', 0.02 - 0.1 * h);
      o[FL] = o[FR] = 0.12;
      o[BROW] = 1;
      o[MOUTH] = 0.5 * h;
    },
  },
  /* Schläge und Treffer: c.a läuft von 0 bis 1 */
  jab: {
    joints: [...ARM_L, 'chest', 'spine'],
    fingers: 'L',
    fast: true,
    fn(o, c) {
      const h = ss(0.05, 0.32, c.a) * (1 - ss(0.42, 0.95, c.a));
      armTo(o, 'L', c, mix(0.12, 0.05, h), mix(1.42, 1.46, h), mix(0.3, 0.56, h), mix(-2.45, -1.6, h), mix(0.5, -1.2, h), -0.1, 0.5, -1, 0);
      set(o, 'chest', 0.08, 0.1 - 0.3 * h);
      set(o, 'spine', 0.12, 0.06 - 0.18 * h);
      o[FL] = 1.9;
      o[BROW] = 1;
    },
  },
  cross: {
    joints: [...ARM_R, 'chest', 'spine'],
    fingers: 'R',
    fast: true,
    fn(o, c) {
      const w = ss(0, 0.2, c.a) * (1 - ss(0.2, 0.34, c.a)),
        h = ss(0.2, 0.42, c.a) * (1 - ss(0.52, 1, c.a));
      armTo(
        o,
        'R',
        c,
        mix(0.1 + 0.08 * w, -0.02, h),
        mix(1.4, 1.46, h),
        mix(0.2 - 0.12 * w, 0.56, h),
        mix(-2.55, -1.6, h),
        mix(0.5, -1.2, h),
        -0.1,
        0.6,
        -1,
        0,
      );
      set(o, 'chest', 0.08 + 0.1 * h, 0.1 - 0.2 * w + 0.5 * h);
      set(o, 'spine', 0.12 + 0.06 * h, 0.06 - 0.1 * w + 0.3 * h);
      o[FR] = 1.9;
      o[BROW] = 1;
    },
  },
  hit: {
    joints: ['chest', 'spine', 'head', 'neck'],
    fingers: '',
    fast: true,
    fn(o, c) {
      const h = ss(0, 0.14, c.a) * (1 - ss(0.25, 1, c.a));
      set(o, 'spine', 0.08 - 0.26 * h, 0.15 * h);
      set(o, 'chest', 0.05 - 0.2 * h, 0.22 * h);
      set(o, 'neck', -0.12 * h, 0.2 * h);
      set(o, 'head', 0.05 - 0.22 * h, 0.3 * h, 0.12 * h);
      o[MOUTH] = 0.6 * h;
      o[LID] = 0.9 * h;
      o[BROW] = -h;
    },
  },
};
export const CLIP_NAMES = Object.keys(CLIPS),
  OVERLAY_NAMES = Object.keys(OVERLAYS);
export { J as SLOT, wave, rest, hash };
