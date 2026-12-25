/* Was die Leute tun (Prompt 19b): stehen, in Gruppen reden, sitzen, trinken, tanzen, telefonieren, hin und her gehen –
   und wie sie erschrecken, flüchten, kämpfen, hinfallen und wieder aufstehen. Entscheidungen kommen aus dem Seed der
   Person und der gemeinsamen Uhr; die Bewegungen selbst stehen in moves.js.
   n (eine Person, js/npc/crowd.js): s = Platz (places.js), pos = Welt-Lage der Füsse, yaw, v = Tempo, mo = Mischer.
   G (ihre Gruppe): list, B = Achsen des Bodens [rechts, oben, vorn], floor(p) = wie hoch der Boden über p liegt (m, negativ =
   darunter; null = kein Boden), collide(p) = p aus Wänden schieben.
   Auf Stationen und am Aussenposten bestimmt der Tagesablauf (G.life, routine.js), wo jemand ist und was er tut; hier steht,
   wie es aussieht. Schau-Gruppen (show.js) haben feste Plätze. Stimmung und Gespräche mit dem Spieler folgen mit 20b. */
import { hash } from './moves.js';
import { BONE_ID } from '../models/npc/skeleton.js';
import { wrap, clamp, rel, toward, turn, turnTo, advance, brake, settleY, follow } from './walk.js';

const NOTICE = 7; // ab hier schauen sie den Spieler an (m)
const TOUGH = new Set(['polizei', 'wache', 'tuersteher']);
const TALK = 3.6; // so lange redet jemand am Stück (s)
const aim = { yaw: 0, pitch: 0 };
const SEATED = new Set(['sitzen', 'schlafen']);

/* Neue Person: Anfangszustand */
export function start(n) {
  const s = n.s;
  n.h = (k) => hash((s.seed % 9973) * 0.731 + k * 13.7);
  n.pos = { x: s.x, y: s.y, z: s.z };
  n.yaw = s.yaw;
  n.yv = 0;
  n.v = 0;
  n.turning = false;
  n.act = null;
  n.trail = [];
  n.hp = TOUGH.has(s.job) ? 3 : 1;
  n.gaze = null;
  n.i = 0;
  n.dir = 1;
  n.wait = 0;
  n.pace = s.pace ?? 1.02 + 0.42 * n.h(3);
  n.stuck = 0;
  if (s.path) {
    // unterwegs anfangen: jeder an einer anderen Stelle
    const m = s.path.length,
      f = n.h(4) * (s.loop ? m : m - 1),
      i = Math.floor(f),
      a = s.path[i],
      b = s.path[(i + 1) % m],
      k = f - i;
    n.pos = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k };
    n.i = (i + 1) % m;
  }
}
/* ---------- Handlungen, die alles andere unterbrechen ---------- */
const ACTS = {
  /* Zusammenzucken, danach: flüchten, ducken oder Fäuste hoch */
  startle(n, a, G) {
    brake(n, G, a.dt);
    if (a.t === 0) n.mo.play('startle', { dur: 1.05, again: true });
    if (!SEATED.has(n.s.do)) turnTo(n, G, a.from, a.dt, 5);
    if (a.t < 0.85) return;
    if (a.then) act(n, a.then, a.from);
    else done(n);
  },
  flee(n, a, G) {
    if (!G.floor) {
      act(n, 'cower', a.from);
      return;
    }
    if (a.t === 0) {
      const d = toward(n, G, a.from);
      a.yaw = Math.atan2(-rel[0], -rel[2]) + (n.h(21) - 0.5) * (d > 0.1 ? 0.9 : 6);
      a.way = 0;
      a.jam = 0;
      a.max = 7 + 6 * n.h(22);
      if (!n.trail.length) n.trail.push({ ...n.pos });
    }
    n.v += clamp(3.7 + 0.8 * n.h(23) - n.v, -8 * a.dt, 7 * a.dt);
    turn(n, a.yaw, a.dt, 8);
    const o = { ...n.pos };
    advance(n, G, a.dt);
    G.collide?.(n.pos);
    const y = G.floor(n.pos);
    if (y == null) Object.assign(n.pos, o);
    else settleY(n, G, y, a.dt);
    const w = Math.hypot(n.pos.x - o.x, n.pos.z - o.z);
    a.way += w;
    a.jam = w < n.v * a.dt * 0.55 ? a.jam + a.dt : Math.max(0, a.jam - a.dt);
    if (a.jam > 0.18) {
      a.jam = 0;
      a.yaw += (n.h(24 + Math.floor(a.t * 7)) > 0.5 ? 1 : -1) * 1.15;
    }
    const q = n.trail[n.trail.length - 1];
    if (Math.hypot(n.pos.x - q.x, n.pos.z - q.z) > 0.5) n.trail.push({ ...n.pos });
    n.mo.play('run');
    n.mo.layer('panic');
    if (a.way > a.max || a.t > 4.5) act(n, 'cower', a.from);
  },
  cower(n, a, G) {
    n.v = Math.max(0, n.v - 9 * a.dt);
    if (n.v) {
      const o = { ...n.pos };
      advance(n, G, a.dt);
      G.collide?.(n.pos);
      if (G.floor && G.floor(n.pos) == null) Object.assign(n.pos, o);
    }
    n.mo.play('cower');
    n.mo.layer();
    if (a.t > 2.6 + 3.4 * n.h(25)) act(n, 'back', a.from);
  },
  /* denselben Weg zurück an den alten Platz */
  back(n, a, G) {
    const l = n.trail;
    n.v = 0;
    if (a.t < 0.7) {
      n.mo.play('idle');
      n.mo.layer();
      return;
    }
    // mit Wegenetz sucht der Alltag selbst den Weg zurück (routine.js)
    if (G.life) l.length = 0;
    if (!l.length) {
      done(n);
      return;
    }
    if (follow(n, G, a.dt, l, l.length - 1, 1.15, l.length === 1) || a.t > 40) l.pop();
    n.mo.play(n.v > 0.12 ? 'walk' : 'idle');
    if (!l.length) {
      n.v = 0;
      done(n);
    }
  },
  hit(n, a, G) {
    brake(n, G, a.dt);
    if (a.t === 0) n.mo.hit('hit', 0.6);
    if (a.t > 0.5) {
      if (a.then) act(n, a.then, a.from);
      else done(n);
    }
  },
  /* Fäuste hoch, dem Gegner zugewandt */
  guard(n, a, G) {
    brake(n, G, a.dt);
    n.mo.play('guard');
    n.mo.layer(itemOf(n) === 'staff' ? 'staff' : null);
    turnTo(n, G, a.from, a.dt, 7);
    if (a.t > 4 + 2 * n.h(26)) done(n);
  },
  fall(n, a) {
    n.v = 0;
    if (a.t === 0) {
      n.mo.layer();
      n.mo.play('fall', { dur: 1.15, again: true });
    }
    if (a.t > 1.15 && n.mo.clip !== 'lie' && n.mo.clip !== 'getup') n.mo.play('lie', { soft: 0.05 });
    const up = 2.4 + 1.6 * n.h(27);
    if (a.t > up && n.mo.clip === 'lie') n.mo.play('getup', { dur: 2.3 });
    if (a.t > up + 2.25) {
      n.hp = TOUGH.has(n.s.job) ? 3 : 1;
      if (a.then) act(n, a.then, a.from);
      else done(n);
    }
  },
};
function act(n, k, from, then = null) {
  n.act = { k, from: from ? { x: from.x, y: from.y, z: from.z } : null, then, t: 0, dt: 0 };
}
function done(n) {
  n.act = null;
  n.tag = '';
  n.lost = true; // steht vielleicht nicht mehr an seinem Platz
}
/* Was hält sie gerade? undefined in n.item = was zur Person gehört */
const itemOf = (n) => (n.item === undefined ? n.model.item : n.item);
/* nur dieses Gerät zeigen, alle andern wegstecken */
function gear(n) {
  const it = itemOf(n);
  if (n.held === it && n.heldBy === n.skeleton) return it;
  n.held = it;
  n.heldBy = n.skeleton;
  for (const [k, b] of Object.entries(n.model.gear)) n.skeleton.off[BONE_ID[b]] = k === it ? 0 : 1;
  n.skeleton.dirty = true;
  return it;
}

/* Jemand wird geschlagen: Wachen stecken zwei Schläge ein und nehmen die Fäuste hoch, alle andern gehen zu Boden */
export function strike(n, G, from) {
  if (n.act?.k === 'fall') return false;
  if (SEATED.has(n.s.do)) {
    n.mo.hit('hit', 0.6);
    return true;
  }
  n.hp--;
  if (n.act?.k !== 'back' && n.act?.k !== 'flee' && n.act?.k !== 'cower') n.trail.length = 0;
  if (n.hp > 0) act(n, 'hit', from, 'guard');
  else act(n, 'fall', from, TOUGH.has(n.s.job) ? 'guard' : 'flee');
  return true;
}
/* Lärm oder Gewalt bei p: wer es mitbekommt, erschrickt */
export function alarm(G, p, victim, radius = 8) {
  for (const n of G.list) {
    if (n === victim || n.act || !n.mo || n.away || n.s.do === 'schlafen') continue;
    const d = toward(n, G, p);
    if (d > radius * 1.6 || Math.abs(rel[1]) > 3) continue;
    n.gaze = { p: { x: p.x, y: p.y, z: p.z }, wait: 0.15 + 0.5 * n.h(33), t: 3 + 3 * n.h(34) }; // wer weiter weg ist oder sitzt, schaut nur hin
    if (d > radius || n.s.do === 'sitzen' || n.s.do === 'kampf') continue;
    n.trail.length = 0;
    act(n, 'startle', p, TOUGH.has(n.s.job) ? 'guard' : d < 4.5 && n.s.job !== 'barkeeper' ? 'flee' : n.h(31) < 0.6 ? 'cower' : null);
    n.act.t = -0.32 * n.h(32) - d * 0.03;
  }
}

/* ---------- jedes Bild: Handlung und Ort ---------- */
export function think(n, G, dt, T) {
  if (n.act) {
    const a = n.act;
    a.dt = dt;
    if (a.t < 0) {
      brake(n, G, dt);
      a.t = Math.min(0, a.t + dt);
      return;
    }
    ACTS[a.k](n, a, G);
    a.t += dt;
    return;
  }
  if (G.life) return; // den Rest macht der Tagesablauf (routine.js)
  const s = n.s;
  if (s.path) {
    if (n.wait > 0) {
      n.wait -= dt;
      n.v = Math.max(0, n.v - 3 * dt);
      return;
    }
    const m = s.path.length,
      last = !s.loop && (n.dir > 0 ? n.i === m - 1 : n.i === 0);
    if (follow(n, G, dt, s.path, n.i, s.do === 'rennen' ? 3.6 + n.h(5) * 0.6 : n.pace, last)) {
      if (last) {
        n.wait = 3.5 + 6 * hash(T + n.h(6) * 50);
        n.dir = -n.dir;
      }
      n.i = (n.i + n.dir + m) % m;
    }
    return;
  }
  if (s.do === 'kampf') {
    duel(n, G, dt, T);
    return;
  }
  if (s.do === 'sturz') {
    const c = (T + n.h(7) * 9) % 9.5;
    if (c < 1 && n.last !== 1) {
      n.last = 1;
      act(n, 'fall', null);
    } else if (c >= 1) n.last = 0;
  }
  if (s.do === 'angst') {
    const c = (T + n.h(7) * 9) % 10;
    if (c < 1 && n.last !== 1) {
      n.last = 1;
      act(n, 'startle', null, 'cower');
    } else if (c >= 1) n.last = 0;
  }
  n.v = 0;
  const d = Math.abs(wrap(s.yaw - n.yaw));
  n.turning = d > (n.turning ? 0.12 : 0.5);
  if (d > 0.01) turn(n, s.yaw, dt, 5);
}
/* Schaukampf zweier Leute: abwechselnd schlagen, ab und zu geht einer zu Boden */
function duel(n, G, dt, T) {
  const o = n.mates?.find((q) => q !== n);
  if (!o || !o.mo) return;
  n.mo.play('guard');
  n.mo.layer();
  turnTo(n, G, o.pos, dt, 6);
  if (n.mates[0] !== n) return; // der erste führt Regie
  const k = Math.floor(T / 0.95 + n.h(8) * 30);
  if (k === n.last) return;
  n.last = k;
  const r = hash(k * 1.7 + n.h(9) * 90),
    [a, b] = r < 0.5 ? [n, o] : [o, n];
  if (a.act || b.act) return;
  const cross = hash(k * 2.3) < 0.45;
  a.mo.hit(cross ? 'cross' : 'jab', cross ? 0.62 : 0.45);
  b.late = { t: cross ? 0.2 : 0.13, k: hash(k * 3.1) < 0.12 && cross ? 'fall' : hash(k * 4.7) < 0.6 ? 'hit' : null };
}

/* ---------- beim Bewegen: Haltung, Teil-Bewegungen, Blick ---------- */
const HELD = { box: 'haul', phone: null, bag: 'carry', glass: 'serve', staff: 'staff', tablet: 'tablet', clipboard: 'tablet', wrench: null };
/* Ruhehaltung im Stehen: wechselt alle paar Sekunden */
function stance(n, T, near) {
  const it = itemOf(n),
    r = hash(Math.floor(T / 9.5 + n.h(11) * 10) * 1.3 + n.h(12) * 70);
  if (it === 'phone') return r < 0.75 && !near ? 'read' : null;
  if (it === 'tablet' || it === 'clipboard') return r < 0.8 ? 'tablet' : null;
  if (it === 'glass') return n.s.job === 'barkeeper' ? 'serve' : 'drink';
  if (it) return HELD[it];
  if (n.model.pose && n.item === undefined) return r < 0.72 ? n.model.pose : null;
  return r < 0.2 ? 'crossed' : r < 0.36 ? 'akimbo' : null;
}
/* Arbeit am Platz (s.work): Grund-Haltung und Handgriffe, die alle paar Sekunden wechseln */
function labour(n, w, T, m) {
  m.play(w.clip || (n.turning ? 'turn' : 'idle'));
  if (!w.layers) return null;
  return w.layers[Math.floor(hash(Math.floor(T / 6.5 + n.h(28) * 9) * 1.9 + n.h(29) * 60) * w.layers.length)];
}
/* Wer redet gerade in der Gruppe g? Reihum nach der gemeinsamen Uhr */
function speaker(g, T) {
  const k = g[0].s.seed;
  return g[Math.floor(hash(Math.floor(T / TALK + (k % 7)) * 1.9 + (k % 89)) * g.length)];
}
export function behave(n, G, dt, T) {
  const m = n.mo,
    c = m.ctx,
    s = n.s,
    near = G.player ? toward(n, G, G.player) : 99,
    high = Math.abs(rel[1]) < 4,
    it = gear(n);
  let speak = 0,
    eyes = null,
    limit = 1.9;
  if (n.late && (n.late.t -= dt) <= 0) {
    const k = n.late.k;
    n.late = null;
    if (k === 'hit') m.hit('hit', 0.55);
    else if (k === 'fall') act(n, 'fall', null, null);
  }
  if (!n.act) {
    if (n.v > 0.12) {
      m.play(s.do === 'rennen' ? 'run' : 'walk');
      limit = 0.9;
      const tel = it === 'phone' && !n.gang && n.h(13) < 0.45 ? (n.h(14) < 0.5 ? 'tel' : 'read') : null;
      let top = s.do === 'rennen' ? 'panic' : tel || HELD[it];
      if (tel === 'tel') speak = 1;
      // zu zweit oder zu dritt unterwegs: reden beim Gehen
      const g = n.gang;
      if (g && !tel) {
        const o = speaker(g, T),
          q = o === n ? g[(g.indexOf(n) + 1) % g.length] : o;
        if (!q.away && toward(n, G, q.pos) < 2.4 && hash(Math.floor(T / 17 + n.h(20)) * 1.3) < 0.75) {
          eyes = q;
          limit = 1.25;
          if (o === n) {
            speak = 1;
            if (!it) top = 'talk';
          }
        }
      }
      m.layer(top);
    } else if (s.do === 'schlafen') {
      c.seat = s.seat / n.model.scale;
      m.play('sleep');
      m.layer();
      limit = 0;
    } else if (s.do === 'heben') {
      if (n.t > 0 && m.clip !== 'stoop') m.play('stoop', { dur: 1.9 });
      m.layer(it === 'box' ? 'haul' : null);
      limit = 0.6;
    } else if (s.do === 'tanzen') {
      c.beat = T * 2;
      m.play('dance' + (1 + Math.floor(hash(Math.floor(T / 8 + n.h(15) * 7) + n.h(16) * 40) * 3.99)));
      m.layer();
      limit = 0;
    } else if (s.do === 'kampf') limit = 0;
    else {
      let hold = null;
      if (s.do === 'sitzen') {
        c.seat = s.seat / n.model.scale;
        c.prop = (s.prop || 0) / n.model.scale;
        c.up = n.up || 0;
        c.sitVar = it ? 0 : Math.floor(n.h(17) * 2.99);
        m.play('sit');
        hold = { glass: 'drink', phone: 'read', tablet: 'tablet', clipboard: 'tablet' }[it];
      } else if (s.work) hold = labour(n, s.work, T, m);
      else {
        m.play(n.turning ? 'turn' : 'idle');
        hold = stance(n, T, near < 3);
      }
      if (s.do === 'telefonieren') {
        hold = 'tel';
        speak = hash(Math.floor(T / 2.7 + n.h(18) * 5) * 2.1 + n.h(19) * 60) < 0.62 ? 1 : 0;
      } else if (s.do === 'winken' || n.wave > T) hold = 'wave';
      const g = n.mates,
        o = g && g.length > 1 && !g.some((q) => q.act || !q.pos) ? speaker(g, T) : null;
      if (o && s.do !== 'telefonieren' && hold !== 'wave') {
        const me = o === n,
          i = g.indexOf(o),
          q = me ? g[(i + 1 + (Math.floor(T / 2.3 + n.h(20) * 4) % (g.length - 1))) % g.length] : o;
        if (q !== n && toward(n, G, q.pos) < 5) {
          eyes = q;
          limit = 1.4;
          speak = me ? 1 : 0;
        }
        const pad = it === 'tablet' || it === 'clipboard',
          busy = hold === 'drink' || hold === 'read' ? (it === 'glass' ? 'serve' : null) : pad ? null : it ? HELD[it] : hold;
        if (!me) m.layer('listen', s.work && !it ? hold : busy);
        else if (pad) m.layer('say', 'tablet');
        else if (it) m.layer('talkL', busy);
        else m.layer('talk');
      } else m.layer(hold);
    }
  } else limit = n.act.k === 'guard' || n.act.k === 'startle' ? 1.4 : 0;
  c.speak += (speak - c.speak) * (1 - Math.exp(-dt * 5));
  // Blick: Gesprächspartner, Spieler in der Nähe
  let a = null;
  if (limit > 0) {
    let p = null,
      h = 0;
    const g = n.gaze;
    if (g) {
      if (g.wait > 0) g.wait -= dt;
      else if ((g.t -= dt) <= 0) n.gaze = null;
    }
    if (n.act?.from) {
      p = n.act.from;
      h = 1.4;
    } else if (g && g.wait <= 0) {
      p = g.p;
      h = 0.9;
    } else if (G.player && near < (eyes ? 3 : NOTICE) && high && s.do !== 'telefonieren') {
      p = G.player;
      h = 1.62;
    } else if (eyes) {
      p = eyes.pos;
      h = eyes.eye;
    }
    if (p) {
      const d = toward(n, G, p),
        y = wrap(Math.atan2(rel[0], rel[2]) - n.yaw);
      if (Math.abs(y) < limit && d > 0.3) {
        aim.yaw = clamp(y, -1.2, 1.2);
        aim.pitch = clamp(Math.atan2(n.eye - rel[1] - h, d), -0.5, 0.5);
        a = aim;
      }
    }
  }
  m.update(dt, n.v, a);
  if (n.snap) {
    n.snap = false;
    m.settle();
  }
}
