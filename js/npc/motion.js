/* Bewegungs-Mischer der NPCs (Prompt 19b): setzt eine Grund-Bewegung und Teil-Bewegungen aus moves.js zu einer Haltung
   zusammen und schreibt sie ins Skelett (models/npc/skeleton.js).
   Weiche Übergänge: Beim Wechsel wird nicht zwischen zwei Bewegungen gemischt. Stattdessen merkt sich jedes Gelenk den
   Unterschied zur neuen Bewegung samt Schwung und lässt ihn gedämpft ausklingen. Das ist weicher (kein Knick in der
   Geschwindigkeit) und kostet nur EINE Bewegung je Bild, darum geht es auch mit 100 Leuten. */
import { CLIPS, OVERLAYS, OVERLAY_NAMES, JOINTS, SLOT, HX, HY, HZ, FL, FR, MOUTH, BROW, LID, SIZE, ROT, hash } from './moves.js';
import { BONE_ID } from '../models/npc/skeleton.js';

const { sin, cos, exp, abs, sqrt, acos, min, max, PI } = Math,
  TAU = PI * 2,
  NJ = JOINTS.length,
  EX = SIZE - ROT;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/* so lange (s) klingt der Unterschied beim Wechsel ZU dieser Bewegung nach (Halbwertszeit) */
const SOFT = {
  idle: 0.16,
  walk: 0.12,
  run: 0.1,
  turn: 0.1,
  sit: 0.2,
  sleep: 0.42,
  stoop: 0.12,
  crouch: 0.24,
  dance1: 0.2,
  dance2: 0.2,
  dance3: 0.2,
  dance4: 0.2,
  cower: 0.12,
  guard: 0.11,
  startle: 0.045,
  fall: 0.07,
  lie: 0.12,
  getup: 0.12,
};
const TURNS = [...JOINTS.map((n) => [BONE_ID[n], SLOT[n]])],
  BONE = TURNS.map((t) => t[0]);
const OV = OVERLAY_NAMES.map((n) => ({
  n,
  fn: OVERLAYS[n].fn,
  js: OVERLAYS[n].joints.map((j) => JOINTS.indexOf(j)),
  l: OVERLAYS[n].fingers.includes('L'),
  r: OVERLAYS[n].fingers.includes('R'),
  fast: !!OVERLAYS[n].fast,
}));
const OV_ID = Object.fromEntries(OV.map((o, i) => [o.n, i]));
const B = Object.fromEntries(['jaw', 'browL', 'browR', 'eyeL', 'eyeR', 'lidL', 'lidR', 'fiL', 'tiL', 'fiR', 'tiR'].map((n) => [n, BONE_ID[n]]));

/* Euler X·Y·Z → Quaternion */
function quat(e, i, q, k) {
  const a = e[i] / 2,
    b = e[i + 1] / 2,
    c = e[i + 2] / 2,
    c1 = cos(a),
    s1 = sin(a),
    c2 = cos(b),
    s2 = sin(b),
    c3 = cos(c),
    s3 = sin(c);
  q[k] = s1 * c2 * c3 + c1 * s2 * s3;
  q[k + 1] = c1 * s2 * c3 - s1 * c2 * s3;
  q[k + 2] = c1 * c2 * s3 + s1 * s2 * c3;
  q[k + 3] = c1 * c2 * c3 - s1 * s2 * s3;
}
/* q[k] zu p[j] hin mischen (kürzester Weg) */
function blend(q, k, p, j, t) {
  const s = q[k] * p[j] + q[k + 1] * p[j + 1] + q[k + 2] * p[j + 2] + q[k + 3] * p[j + 3] < 0 ? -t : t,
    r = 1 - t;
  const x = q[k] * r + p[j] * s,
    y = q[k + 1] * r + p[j + 1] * s,
    z = q[k + 2] * r + p[j + 2] * s,
    w = q[k + 3] * r + p[j + 3] * s,
    l = 1 / sqrt(x * x + y * y + z * z + w * w);
  q[k] = x * l;
  q[k + 1] = y * l;
  q[k + 2] = z * l;
  q[k + 3] = w * l;
}
/* Drehvektor von b nach a (a · b⁻¹) */
function diff(a, b, k, o, j) {
  const ax = a[k],
    ay = a[k + 1],
    az = a[k + 2],
    aw = a[k + 3],
    bx = -b[k],
    by = -b[k + 1],
    bz = -b[k + 2],
    bw = b[k + 3];
  let x = aw * bx + ax * bw + ay * bz - az * by,
    y = aw * by + ay * bw + az * bx - ax * bz,
    z = aw * bz + az * bw + ax * by - ay * bx,
    w = aw * bw - ax * bx - ay * by - az * bz;
  if (w < 0) {
    x = -x;
    y = -y;
    z = -z;
    w = -w;
  }
  const s = sqrt(x * x + y * y + z * z),
    f = s < 1e-5 ? 2 : (2 * acos(min(1, w))) / s;
  o[j] = x * f;
  o[j + 1] = y * f;
  o[j + 2] = z * f;
}
/* Drehvektor v vor q setzen */
function pre(q, k, vx, vy, vz) {
  const a = sqrt(vx * vx + vy * vy + vz * vz);
  if (a < 1e-5) return;
  const s = sin(a / 2) / a,
    x = vx * s,
    y = vy * s,
    z = vz * s,
    w = cos(a / 2),
    X = q[k],
    Y = q[k + 1],
    Z = q[k + 2],
    W = q[k + 3];
  q[k] = w * X + x * W + y * Z - z * Y;
  q[k + 1] = w * Y + y * W + z * X - x * Z;
  q[k + 2] = w * Z + z * W + x * Y - y * X;
  q[k + 3] = w * W - x * X - y * Y - z * Z;
}
const e = new Float32Array(SIZE),
  p = new Float32Array(SIZE),
  qa = new Float32Array(4);

/* fig: Figur aus models/npc/npc.js (Skelett, Masse); seed: eigene Art, sich zu bewegen */
export function createMotion(fig, seed) {
  const S = fig.skeleton,
    m = fig.fit,
    h = (n) => hash((seed % 9973) * 0.731 + n * 17.13);
  /* Eigenart der Person: Haltung, Breitbeinigkeit, Schwung der Arme, Federn … bleibt ein Leben lang gleich */
  const ctx = {
    t: h(1) * 400,
    ph: h(2) * TAU,
    S: 1.3,
    seed: h(3) * 40,
    calm: 0,
    speak: 0,
    k: 0,
    a: 0,
    beat: 0,
    seat: 0.5,
    prop: 0,
    up: 0,
    sitVar: floor3(h(4)),
    fem: m.fem,
    heavy: m.heavy,
    sw: m.sw,
    armOut: m.armOut,
    belly: m.belly,
    wide: 0.012 + 0.02 * h(5) + 0.02 * m.heavy - 0.012 * m.fem,
    stoop: -0.03 + 0.11 * h(6) + 0.07 * m.age,
    bent: 0.02 + 0.16 * h(7),
    swing: 0.75 + 0.5 * h(8),
    bounce: 0.4 + 1.1 * h(9),
    ear: m.ear,
    earY: m.earY,
    mouthY: m.mouthY,
    mouthZ: m.mouthZ,
  };
  const step = 0.92 + 0.16 * h(10);
  const cur = new Float32Array(NJ * 4),
    last = new Float32Array(NJ * 4),
    ext = new Float32Array(EX),
    lastExt = new Float32Array(EX);
  const x = new Float32Array(NJ * 3 + EX),
    v = new Float32Array(NJ * 3 + EX),
    vel = new Float32Array(NJ * 3 + EX),
    w = new Float32Array(OV.length),
    dw = new Float32Array(OV.length),
    want = new Float32Array(OV.length);
  for (let i = 0; i < NJ; i++) cur[i * 4 + 3] = last[i * 4 + 3] = 1;
  let clip = 'idle',
    next = null,
    half = 0.15,
    fading = false,
    first = true,
    shot = null,
    strike = null,
    blinkT = 1 + h(11) * 4,
    blink = 0;
  const look = { yaw: 0, pitch: 0, vy: 0, vp: 0 };

  /* Grund-Bewegung wechseln. dur: einmal abspielen (Sekunden), dann then() */
  function play(name, { dur = 0, then = null, soft = SOFT[name] ?? 0.15, again = false } = {}) {
    if (name === (next || clip) && !dur && !again) return;
    next = name;
    half = soft;
    shot = dur ? { t: 0, dur, then } : null;
    ctx.k = 0;
  }
  /* Teil-Bewegungen setzen: Liste der Namen, alle andern klingen aus */
  function layer(...names) {
    want.fill(0);
    for (const n of names) if (n && OV_ID[n] != null) want[OV_ID[n]] = 1;
  }
  /* Einmalige Teil-Bewegung (Schlag, Treffer) */
  function hit(name, dur) {
    strike = { i: OV_ID[name], t: 0, dur };
    ctx.a = 0;
    w[strike.i] = 1;
    dw[strike.i] = 0;
  }

  /* dt: vergangene Zeit; speed: Tempo über den Boden (m/s, für die Schrittlänge); aim: Blickziel { yaw, pitch } oder null */
  function update(dt, speed = 0, aim = null) {
    ctx.t += dt;
    const go = speed / fig.scale,
      active = next || clip;
    if (active === 'walk') {
      ctx.S = clamp((0.56 + 0.6 * go) * step, 0.5, 1.56);
      ctx.ph += ((dt * go) / ctx.S) * TAU;
    } else if (active === 'run') {
      ctx.S = clamp((1.05 + 0.36 * go) * step, 1.2, 3);
      ctx.ph += ((dt * go) / ctx.S) * TAU;
    } else if (active === 'turn') ctx.ph += dt * TAU * 1.5;
    if (shot) {
      shot.t += dt;
      ctx.k = min(1, shot.t / shot.dur);
    }
    if (strike) {
      strike.t += dt;
      ctx.a = min(1, strike.t / strike.dur);
      if (strike.t >= strike.dur) {
        w[strike.i] = 0;
        strike = null;
      }
    }
    // 1. Grund-Bewegung
    e.fill(0);
    CLIPS[active](e, ctx);
    for (let i = 0; i < NJ; i++) quat(e, i * 3, cur, i * 4);
    for (let i = 0; i < EX; i++) ext[i] = e[ROT + i];
    // 2. Teil-Bewegungen darüber
    for (let i = 0; i < OV.length; i++) {
      const o = OV[i],
        on = strike && strike.i === i ? 1 : want[i];
      if (!on && w[i] === 0) continue;
      const y = o.fast ? 24 : 8,
        d = w[i] - on,
        j = dw[i] + d * y,
        f = exp(-y * dt);
      w[i] = on + (d + j * dt) * f;
      dw[i] = (dw[i] - j * y * dt) * f;
      if (!on && w[i] < 0.004) {
        w[i] = dw[i] = 0;
        continue;
      }
      p.fill(0);
      p[MOUTH] = p[BROW] = p[LID] = NaN;
      o.fn(p, ctx);
      const a = clamp(w[i], 0, 1);
      for (const k of o.js) {
        quat(p, k * 3, qa, 0);
        blend(cur, k * 4, qa, 0, a);
      }
      if (o.l) ext[FL - ROT] += (p[FL] - ext[FL - ROT]) * a;
      if (o.r) ext[FR - ROT] += (p[FR] - ext[FR - ROT]) * a;
      for (const k of [MOUTH, BROW, LID]) if (p[k] === p[k]) ext[k - ROT] += (p[k] - ext[k - ROT]) * a;
    }
    // 3. Übergang: Unterschied zur neuen Bewegung merken und ausklingen lassen
    if (next) {
      if (!first) {
        for (let i = 0; i < NJ; i++) diff(last, cur, i * 4, x, i * 3);
        for (let i = 0; i < EX; i++) x[NJ * 3 + i] = lastExt[i] - ext[i];
        for (let i = 0; i < v.length; i++) v[i] = clamp(vel[i], -9, 9) * 0.8;
        fading = true;
      }
      clip = next;
      next = null;
    }
    if (fading) {
      const y = 1.6783 / half,
        f = exp(-y * dt);
      let big = 0;
      for (let i = 0; i < x.length; i++) {
        const j = v[i] + x[i] * y;
        x[i] = f * (x[i] + j * dt);
        v[i] = f * (v[i] - j * y * dt);
        const a = abs(x[i]) + abs(v[i]) * 0.1;
        if (a > big) big = a;
      }
      for (let i = 0; i < NJ; i++) pre(cur, i * 4, x[i * 3], x[i * 3 + 1], x[i * 3 + 2]);
      for (let i = 0; i < EX; i++) ext[i] += x[NJ * 3 + i];
      if (big < 0.002) fading = false;
    }
    if (dt > 0 && !first) {
      const r = 1 / dt;
      for (let i = 0; i < NJ; i++) diff(cur, last, i * 4, vel, i * 3);
      for (let i = 0; i < NJ * 3; i++) vel[i] *= r;
      for (let i = 0; i < EX; i++) vel[NJ * 3 + i] = (ext[i] - lastExt[i]) * r;
    }
    last.set(cur);
    lastExt.set(ext);
    first = false;
    // 4. Blick: gedämpft folgen, auf Brust, Hals, Kopf und Augen verteilt
    const ty = aim ? clamp(aim.yaw, -1.25, 1.25) : 0,
      tp = aim ? clamp(aim.pitch, -0.5, 0.55) : 0;
    let y = 5.5,
      f = exp(-y * dt),
      d = look.yaw - ty,
      j = look.vy + d * y;
    look.yaw = ty + (d + j * dt) * f;
    look.vy = (look.vy - j * y * dt) * f;
    d = look.pitch - tp;
    j = look.vp + d * y;
    look.pitch = tp + (d + j * dt) * f;
    look.vp = (look.vp - j * y * dt) * f;
    ctx.calm += ((aim ? 1 : 0) - ctx.calm) * (1 - exp(-dt * 4));
    const q = S.q;
    for (let i = 0; i < NJ; i++) {
      const b = BONE[i] * 4,
        k = i * 4;
      q[b] = cur[k];
      q[b + 1] = cur[k + 1];
      q[b + 2] = cur[k + 2];
      q[b + 3] = cur[k + 3];
    }
    if (abs(look.yaw) + abs(look.pitch) > 0.002) {
      pre(q, BONE_ID.chest * 4, 0, look.yaw * 0.16, 0);
      pre(q, BONE_ID.neck * 4, look.pitch * 0.3, look.yaw * 0.3, 0);
      pre(q, BONE_ID.head * 4, look.pitch * 0.6, look.yaw * 0.46, 0);
    }
    S.root[0] = S.rest[0] + ext[HX - ROT];
    S.root[1] = S.rest[1] + ext[HY - ROT];
    S.root[2] = S.rest[2] + ext[HZ - ROT];
    // 5. Finger und Gesicht
    const l = ext[FL - ROT],
      r = ext[FR - ROT];
    S.turn(B.fiL, 2, -l * 0.95);
    S.turn(B.tiL, 2, -l * 0.9);
    S.turn(B.fiR, 2, r * 0.95);
    S.turn(B.tiR, 2, r * 0.9);
    S.turn(B.jaw, 0, clamp(ext[MOUTH - ROT], 0, 1.2) * 0.17);
    const br = ext[BROW - ROT];
    S.turn(B.browL, 2, br * -0.1);
    S.turn(B.browR, 2, br * 0.1);
    if ((blinkT -= dt) <= 0) {
      blink = 0.17;
      blinkT = 1.6 + hash(ctx.t) * 4.2;
    }
    blink = max(0, blink - dt);
    const lid = max(blink > 0 ? sin((blink / 0.17) * PI) : 0, clamp(ext[LID - ROT], 0, 1));
    S.turn(B.lidL, 0, m.lid * lid);
    S.turn(B.lidR, 0, m.lid * lid);
    eyes(q, B.eyeL * 4, look.pitch * 0.15, look.yaw * 0.12);
    eyes(q, B.eyeR * 4, look.pitch * 0.15, look.yaw * 0.12);
    S.dirty = true;
    if (shot && shot.t >= shot.dur) {
      const g = shot.then;
      shot = null;
      if (g) g();
    }
  }
  /* gleich in der richtigen Haltung stehen (beim Erscheinen) */
  function settle() {
    first = true;
    for (let i = 0; i < OV.length; i++) {
      w[i] = want[i];
      dw[i] = 0;
    }
    fading = false;
    update(0);
  }
  /* Bewegung von einem andern Mischer derselben Person übernehmen (wenn der Platzhalter durch das eigene Modell ersetzt wird) */
  function take(o) {
    const f = o.state();
    Object.assign(ctx, {
      t: o.ctx.t,
      ph: o.ctx.ph,
      k: o.ctx.k,
      a: o.ctx.a,
      beat: o.ctx.beat,
      seat: o.ctx.seat,
      prop: o.ctx.prop,
      up: o.ctx.up,
      sitVar: o.ctx.sitVar,
      speak: o.ctx.speak,
      calm: o.ctx.calm,
    });
    clip = f.clip;
    next = null;
    shot = f.shot;
    strike = f.strike;
    want.set(f.want);
    w.set(f.w);
    Object.assign(look, o.look);
    first = true;
  }
  const state = () => ({ clip: next || clip, shot, strike, want, w });
  return {
    play,
    layer,
    hit,
    update,
    settle,
    take,
    state,
    ctx,
    look,
    get clip() {
      return next || clip;
    },
    get busy() {
      return !!shot;
    },
    get weights() {
      return w;
    },
  };
}
function eyes(q, k, p, y) {
  q[k] = p / 2;
  q[k + 1] = y / 2;
  q[k + 2] = 0;
  q[k + 3] = 1;
}
function floor3(r) {
  return Math.floor(r * 2.999);
}
