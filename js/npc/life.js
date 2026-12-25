/* Was die Leute tun (Prompt 19b): stehen, in Gruppen reden, sitzen, trinken, tanzen, telefonieren, hin und her gehen –
   und wie sie erschrecken, flüchten, kämpfen, hinfallen und wieder aufstehen. Entscheidungen kommen aus dem Seed der
   Person und der gemeinsamen Uhr; die Bewegungen selbst stehen in moves.js.
   n (eine Person, js/npc/crowd.js): s = Platz (places.js), pos = Welt-Lage der Füsse, yaw, v = Tempo, mo = Mischer.
   G (ihre Gruppe): list, B = Achsen des Bodens [rechts, oben, vorn], floor(p) = wie hoch der Boden über p liegt (m, negativ =
   darunter; null = kein Boden), collide(p) = p aus Wänden schieben.
   Tagesablauf und Wegfindung folgen mit Prompt 20a, Stimmung und Gespräche mit 20b. */
import { hash } from './moves.js';

const NOTICE = 7; // ab hier schauen sie den Spieler an (m)
const TOUGH = new Set(['polizei', 'wache', 'tuersteher']);
const TALK = 3.6; // so lange redet jemand am Stück (s)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const rel = [0, 0, 0],
  aim = { yaw: 0, pitch: 0 };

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
/* Richtung und Abstand von n zu einem Welt-Punkt, im Rahmen des Bodens → rel = [seitlich, hoch, vorn] */
function toward(n, G, p) {
  const d = [p.x - n.pos.x, p.y - n.pos.y, p.z - n.pos.z];
  rel[0] = dot(d, G.B[0]);
  rel[1] = dot(d, G.B[1]);
  rel[2] = dot(d, G.B[2]);
  return Math.hypot(rel[0], rel[2]);
}
/* weich in eine Richtung drehen (gedämpfte Feder) */
function turn(n, yaw, dt, y = 9) {
  const d = -wrap(yaw - n.yaw),
    j = n.yv + d * y,
    f = Math.exp(-y * dt),
    nd = (d + j * dt) * f;
  n.yv = (n.yv - j * y * dt) * f;
  n.yaw = wrap(yaw + nd);
}
function advance(n, G, dt, dirYaw = n.yaw) {
  const k = n.v * dt,
    x = Math.sin(dirYaw) * k,
    z = Math.cos(dirYaw) * k,
    [a, , c] = G.B;
  n.pos.x += a[0] * x + c[0] * z;
  n.pos.y += a[1] * x + c[1] * z;
  n.pos.z += a[2] * x + c[2] * z;
}
/* ausrollen, wenn etwas dazwischenkommt */
function brake(n, G, dt) {
  if (n.v > 0) {
    n.v = Math.max(0, n.v - 6 * dt);
    advance(n, G, dt);
  }
}
/* Höhe weich an den Boden angleichen */
function settleY(n, G, up, dt) {
  const u = G.B[1],
    h = up * (1 - Math.exp(-dt * 14));
  n.pos.x += u[0] * h;
  n.pos.y += u[1] * h;
  n.pos.z += u[2] * h;
}

/* Einem Weg folgen (Punkte in Welt-Lage). Gibt true zurück, wenn der letzte Punkt erreicht ist */
function follow(n, G, dt, path, i, pace, last) {
  const t = path[i],
    d = toward(n, G, t),
    y = rel[1],
    want = Math.atan2(rel[0], rel[2]),
    err = Math.abs(wrap(want - n.yaw));
  let goal = pace * clamp(1.25 - err * 0.9, 0.12, 1);
  if (last) goal = Math.min(goal, 0.25 + d * 1.6);
  goal *= clearance(n, G, dt);
  n.v += clamp(goal - n.v, -4 * dt, 2.2 * dt);
  if (n.v < 0.02) n.v = 0;
  if (d > 0.05) turn(n, want, dt, 7);
  advance(n, G, dt);
  if (d > 0.01) {
    const u = G.B[1],
      h = y * clamp((n.v * dt) / d, 0, 1);
    n.pos.x += u[0] * h;
    n.pos.y += u[1] * h;
    n.pos.z += u[2] * h;
  }
  return d < (last ? 0.12 : 0.45);
}
/* Platz voraus? 1 = frei, 0 = jemand steht im Weg (Spieler oder Leute aus der Gruppe) */
function clearance(n, G, dt) {
  let free = 1;
  const test = (p, r, me) => {
    const d = toward(n, G, p);
    if (d > r + 0.9 || Math.abs(rel[1]) > 1.6) return;
    const a = Math.abs(wrap(Math.atan2(rel[0], rel[2]) - n.yaw));
    if (a < 0.75) {
      const k = clamp((d - r) / 0.7, 0, 1);
      if (k < free) {
        free = k;
        me.hit = true;
      }
    }
  };
  const me = { hit: false };
  if (G.player) test(G.player, 0.75, me);
  if (n.stuck < 1.6)
    for (const o of G.list)
      if (o !== n && o.pos) {
        const dx = o.pos.x - n.pos.x,
          dz = o.pos.z - n.pos.z;
        if (dx * dx + dz * dz < 2.6) test(o.pos, 0.55, me);
      }
  n.stuck = free < 0.3 && !(G.player && toward(n, G, G.player) < 1.6) ? n.stuck + dt : Math.max(0, n.stuck - dt * 0.4);
  return free;
}

/* ---------- Handlungen, die alles andere unterbrechen ---------- */
const ACTS = {
  /* Zusammenzucken, danach: flüchten, ducken oder Fäuste hoch */
  startle(n, a, G) {
    brake(n, G, a.dt);
    if (a.t === 0) n.mo.play('startle', { dur: 1.05, again: true });
    if (n.s.do !== 'sitzen') turnTo(n, G, a.from, a.dt, 5);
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
    if (a.t < 0.7) {
      n.mo.play('idle');
      n.mo.layer();
      return;
    }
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
    n.mo.layer(n.model.item === 'staff' ? 'staff' : null);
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
}
function turnTo(n, G, p, dt, y) {
  if (p && toward(n, G, p) > 0.15) turn(n, Math.atan2(rel[0], rel[2]), dt, y);
}

/* Jemand wird geschlagen: Wachen stecken zwei Schläge ein und nehmen die Fäuste hoch, alle andern gehen zu Boden */
export function strike(n, G, from) {
  if (n.act?.k === 'fall') return false;
  if (n.s.do === 'sitzen') {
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
    if (n === victim || n.act || !n.mo) continue;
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
const HELD = { phone: null, bag: 'carry', glass: 'serve', staff: 'staff', tablet: 'tablet', clipboard: 'tablet', wrench: null };
/* Ruhehaltung im Stehen: wechselt alle paar Sekunden */
function stance(n, T, near) {
  const it = n.model.item,
    r = hash(Math.floor(T / 9.5 + n.h(11) * 10) * 1.3 + n.h(12) * 70);
  if (it === 'phone') return r < 0.75 && !near ? 'read' : null;
  if (it === 'tablet' || it === 'clipboard') return r < 0.8 ? 'tablet' : null;
  if (it === 'glass') return n.s.job === 'barkeeper' ? 'serve' : 'drink';
  if (it) return HELD[it];
  if (n.model.pose) return r < 0.72 ? n.model.pose : null;
  return r < 0.2 ? 'crossed' : r < 0.36 ? 'akimbo' : null;
}
export function behave(n, G, dt, T) {
  const m = n.mo,
    c = m.ctx,
    s = n.s,
    near = G.player ? toward(n, G, G.player) : 99,
    high = Math.abs(rel[1]) < 4;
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
      m.layer(
        s.do === 'rennen'
          ? 'panic'
          : n.model.item === 'phone' && n.h(13) < 0.45
            ? n.h(14) < 0.5
              ? 'tel'
              : 'read'
            : n.model.item === 'phone'
              ? null
              : HELD[n.model.item],
      );
      limit = 0.9;
      if (n.model.item === 'phone') speak = 1;
    } else if (s.do === 'tanzen') {
      c.beat = T * 2;
      m.play('dance' + (1 + Math.floor(hash(Math.floor(T / 8 + n.h(15) * 7) + n.h(16) * 40) * 3.99)));
      m.layer();
      limit = 0;
    } else if (s.do === 'kampf') limit = 0;
    else {
      if (s.do === 'sitzen') {
        c.seat = s.seat / n.model.scale;
        c.prop = (s.prop || 0) / n.model.scale;
        c.sitVar = n.model.item ? 0 : Math.floor(n.h(17) * 2.99);
        m.play('sit');
      } else m.play(n.turning ? 'turn' : 'idle');
      let hold = s.do === 'sitzen' ? { glass: 'drink', phone: 'read', tablet: 'tablet', clipboard: 'tablet' }[n.model.item] : stance(n, T, near < 3);
      if (s.do === 'telefonieren') {
        hold = 'tel';
        speak = hash(Math.floor(T / 2.7 + n.h(18) * 5) * 2.1 + n.h(19) * 60) < 0.62 ? 1 : 0;
      } else if (s.do === 'winken') hold = 'wave';
      const g = n.mates,
        talk = g && !g.some((q) => q.act) ? Math.floor(hash(Math.floor(T / TALK + (g[0].s.seed % 7)) * 1.9 + (g[0].s.seed % 89)) * g.length) : -1;
      if (talk >= 0 && s.do !== 'telefonieren') {
        const me = g[talk] === n,
          o = me ? g[(talk + 1 + (Math.floor(T / 2.3 + n.h(20) * 4) % (g.length - 1 || 1))) % g.length] : g[talk];
        if (o !== n && o.pos) {
          eyes = o;
          limit = 1.4;
        }
        speak = me ? 1 : 0;
        const it = n.model.item,
          busy =
            hold === 'drink' || hold === 'read'
              ? it === 'glass'
                ? 'serve'
                : null
              : it === 'tablet' || it === 'clipboard'
                ? null
                : it
                  ? HELD[it]
                  : hold;
        if (!me) m.layer('listen', busy);
        else if (it === 'tablet' || it === 'clipboard') m.layer('say', 'tablet');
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
}
