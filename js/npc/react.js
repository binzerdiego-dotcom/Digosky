/* Reaktionen auf den Spieler (Prompt 20b): Anrempeln, Beleidigen, Schlagen, Stehlen und gezogene Laser.
   Betroffene schimpfen, schubsen, greifen an oder weichen zurück, je nach Stimmung und Mut (mind.js). Wer es nur sieht, schaut
   hin, erschrickt oder flieht; ein Zeuge geht auf Abstand, zückt sein D-Phone und ruft an. Wachen und Polizei kommen näher
   und ermahnen. Hände heben (Ergeben) oder Beschwichtigen beendet jeden Streit, Weglaufen auch.
   Meldungen auf dem Bus: 'npc:hit' { n, kind, dmg, dir, force } trifft den Spieler, 'npc:call' { phase: 'start' | 'done' |
   'break', deed, n } für den Zeugenanruf (Fahndung folgt mit Prompt 31).
   n und G wie in life.js; G.me = Zustand des Spielers { hands, down, health, speed }, G.time = Uhr der Gruppe. */
import { bus } from '../core/bus.js';
import { act, done, lend, itemOf, upright, canStand, TOUGH, HELD } from './act.js';
import { rel, wrap, clamp, toward, turn, turnTo, brake, steer, follow, dash } from './walk.js';
import { feel, moodOf, senses } from './mind.js';
import { sayLine, speaking } from './speech.js';

const REACH = 1.2, // Reichweite einer Faust (m)
  SPARE = 45, // ab so wenig Leben des Spielers hört jeder auf
  CALL = 6.2, // so lange dauert ein Anruf (s)
  CALL_PAUSE = 25; // frühestens so lange nach dem letzten Anruf der nächste (s)
const BUSY = new Set(['fall', 'flee', 'attack', 'call', 'shove', 'hit']);

/* ---------- Helfer ---------- */
/* Richtung von n zum Spieler, waagrecht, in der Welt */
function away(n, G) {
  const d = toward(n, G, G.player) || 1,
    [a, , c] = G.B,
    x = rel[0] / d,
    z = rel[2] / d;
  return { x: a[0] * x + c[0] * z, y: a[1] * x + c[1] * z, z: a[2] * x + c[2] * z };
}
/* zum Spieler drehen (wer sitzt, dreht nur den Kopf) */
function face(n, G, p, dt, y = 6) {
  n.turning = false;
  if (n.s.do === 'sitzen' || toward(n, G, p) < 0.15) return;
  const yaw = Math.atan2(rel[0], rel[2]);
  n.turning = Math.abs(wrap(yaw - n.yaw)) > 0.5;
  turnTo(n, G, p, dt, y);
}
const stand = (n) => {
  if (n.s.do !== 'sitzen') n.mo.play(n.turning ? 'turn' : 'idle');
};
/* Hände für Gesten frei? Kiste, Stab und Tablet behält sie, dann redet nur der Kopf */
const free = (n) => {
  const it = itemOf(n);
  return !it || it === 'phone' || it === 'glass';
};
/* Lage für den Gegenstand, den sie beim Reden festhält */
const keep = (n) => (free(n) ? null : HELD[itemOf(n)] || null);
const watch = (n, G) => {
  n.act.from = { x: G.player.x, y: G.player.y, z: G.player.z };
};
/* auf den Spieler zugehen; false, sobald er näher als stop ist */
const L0 = [0, 0],
  L1 = [0, 0];
function approach(n, G, a, stop, pace) {
  const p = G.player,
    d = toward(n, G, p);
  if (d <= stop) {
    a.way = null;
    brake(n, G, a.dt);
    return false;
  }
  let to = Math.atan2(rel[0], rel[2]);
  if (G.nav) {
    G.nav.local(n.pos, L0);
    G.nav.local(p, L1);
    if (d > 1.6 && !G.nav.clear(L0[0], L0[1], L1[0], L1[1])) {
      // etwas ist im Weg: Weg suchen, alle anderthalb Sekunden neu
      if (!a.way || a.t > a.wayT) {
        const w = G.nav.path(L0[0], L0[1], L1[0], L1[1]);
        a.way = w && w.map(([x, z]) => G.nav.world(x, z, n.pos.y));
        a.wi = 0;
        a.wayT = a.t + 1.5;
      }
      if (a.way) {
        if (follow(n, G, a.dt, a.way, a.wi, pace, a.wi === a.way.length - 1) && a.wi < a.way.length - 1) a.wi++;
        to = null;
      }
    } else a.way = null;
  }
  if (to != null) steer(n, G, a.dt, to, Math.min(pace, 0.6 + (d - stop) * 2.4));
  n.mo.play(n.v > 2.3 ? 'run' : n.v > 0.12 ? 'walk' : 'idle');
  return true;
}

/* ---------- Handlungen ---------- */
export const REACTIONS = {
  /* Gespräch mit dem Spieler (player/social.js): stehen bleiben, ansehen, zuhören, antworten. heat: mitten im Streit */
  talk(n, a, G) {
    brake(n, G, a.dt);
    if (!G.player || toward(n, G, G.player) > 5) return done(n);
    watch(n, G);
    const m = n.mo,
      mood = moodOf(n),
      on = speaking(n),
      afraid = mood === 'aengstlich' || mood === 'panisch';
    if (a.point && on && n.s.do !== 'sitzen') {
      // zeigen, wo es langgeht: Körper halb mitdrehen, den Rest macht der Arm
      toward(n, G, G.player);
      const me = Math.atan2(rel[0], rel[2]);
      toward(n, G, a.point);
      const off = wrap(Math.atan2(rel[0], rel[2]) - me);
      turn(n, me + clamp(off * 0.55, -1.7, 1.7), a.dt, 6);
      m.ctx.point = wrap(me + off - n.yaw);
      n.turning = false;
      m.play('idle');
      m.layer('point');
      return;
    }
    face(n, G, G.player, a.dt);
    if (a.heat && mood === 'sauer') {
      m.play('guard');
      m.layer(on ? 'say' : null);
      return;
    }
    stand(n);
    const hand = free(n);
    if (hand && itemOf(n) === 'phone') lend(n, null); // Gerät weg, wenn jemand mit einem redet
    if (on)
      m.layer(
        !hand ? 'say' : afraid ? 'plead' : mood === 'sauer' ? 'scold' : itemOf(n) ? 'talkL' : 'talk',
        itemOf(n) === 'glass' ? 'serve' : keep(n),
      );
    else
      m.layer(
        'listen',
        !hand ? keep(n) : itemOf(n) === 'glass' ? 'serve' : mood === 'sauer' ? 'akimbo' : mood === 'genervt' ? 'crossed' : afraid ? 'plead' : null,
      );
  },
  /* Schimpfen (soft: ängstlich, mit erhobenen Händen), danach noch einen Moment böse schauen */
  scold(n, a, G) {
    brake(n, G, a.dt);
    if (!G.player) return done(n);
    watch(n, G);
    if (a.t === 0 && a.say) sayLine(n, a.say[0], a.say[1], a.soft ? 'angst' : 'sauer', { vars: a.vars });
    const d = toward(n, G, G.player);
    face(n, G, G.player, a.dt);
    stand(n);
    const on = speaking(n),
      hand = free(n);
    if (hand && itemOf(n)) lend(n, null);
    if (!hand) n.mo.layer(on ? 'say' : null, keep(n));
    else n.mo.layer(a.soft ? 'plead' : on ? 'scold' : moodOf(n) === 'sauer' ? 'akimbo' : 'crossed');
    if (a.t > (a.stay ?? 6) || d > 6) done(n);
  },
  /* Schubsen: hingehen, beide Hände, Luft ablassen */
  shove(n, a, G) {
    if (!G.player || G.me.down) return done(n);
    watch(n, G);
    if (!upright(n, a.dt)) return;
    if (a.hit == null) {
      lend(n, null);
      n.hunt = true;
      if (a.t < 4 && approach(n, G, a, 0.82, 2.1)) {
        n.mo.layer();
        return;
      }
      if (toward(n, G, G.player) > 1.4) return act(n, 'scold', G.player, null, { stay: 4 });
      a.hit = 0;
      n.mo.hit('shove', 0.75);
      sayLine(n, 'schubs', null, 'sauer');
    }
    brake(n, G, a.dt);
    face(n, G, G.player, a.dt, 10);
    n.mo.play('idle');
    n.mo.layer();
    a.hit += a.dt;
    if (!a.landed && a.hit > 0.27) {
      a.landed = true;
      if (toward(n, G, G.player) < 1.45) bus.emit('npc:hit', { n, kind: 'schubs', dmg: 3, dir: away(n, G), force: 6 });
    }
    if (a.hit > 0.95) {
      feel(n, { anger: -14 });
      act(n, 'scold', G.player, null, { stay: 5 });
    }
  },
  /* Angreifen: nachgehen, Fäuste hoch, zuschlagen – bis der Spieler flieht, die Hände hebt oder genug hat */
  attack(n, a, G) {
    if (!G.player) return done(n);
    watch(n, G);
    if (!upright(n, a.dt)) return;
    if (!a.on) {
      a.on = true;
      a.cd = 0.55;
      n.fight = n.fight && G.time - n.fight.at < 20 ? n.fight : { from: G.time };
      lend(n, null);
      n.hunt = true;
    }
    n.fight.at = G.time;
    const d = toward(n, G, G.player),
      me = G.me;
    const stop = me.hands ? 'ergeben' : me.down || me.health <= SPARE ? 'sieg' : d > 11 || G.time - n.fight.from > 32 ? 'abhauen' : null;
    if (stop) {
      feel(n, { anger: stop === 'ergeben' ? -75 : stop === 'sieg' ? -60 : -35 });
      n.fight = null;
      return act(n, 'scold', G.player, null, { say: [stop, null], stay: 4 });
    }
    // Schlag unterwegs: trifft erst, wenn die Faust vorn ist
    if (a.fist && (a.fist.t -= a.dt) <= 0) {
      const f = a.fist;
      a.fist = null;
      if (d < REACH + 0.15) bus.emit('npc:hit', { n, kind: 'schlag', dmg: f.dmg, dir: away(n, G), force: f.cross ? 3.4 : 1.8 });
    }
    if (approach(n, G, a, REACH - 0.25, d > 3 ? 4.6 : 2.4)) {
      n.mo.layer();
      if (d > REACH) return;
    }
    n.mo.play('guard');
    n.mo.layer();
    face(n, G, G.player, a.dt, 9);
    if ((a.cd -= a.dt) > 0 || a.fist) return;
    a.no = (a.no || 0) + 1;
    const r = n.h(60 + (a.no % 17)),
      cross = r < 0.42;
    n.mo.hit(cross ? 'cross' : 'jab', cross ? 0.62 : 0.45);
    a.fist = { t: cross ? 0.21 : 0.13, cross, dmg: (cross ? 15 : 9) * (TOUGH.has(n.s.job) ? 1.25 : 1) };
    a.cd = 0.95 + 0.9 * n.h(61 + (a.no % 13));
  },
  /* Wachen und Polizei: näher kommen, ermahnen, im Auge behalten */
  confront(n, a, G) {
    if (!G.player) return done(n);
    watch(n, G);
    if (!upright(n, a.dt)) return;
    n.hunt = true;
    if (!a.there) {
      if (a.t < 26 && approach(n, G, a, 2.1, toward(n, G, G.player) > 7 ? 3.4 : 1.7)) {
        n.mo.layer(itemOf(n) === 'staff' ? 'staff' : null);
        return;
      }
      a.there = a.t;
      sayLine(n, 'ermahnen', n.report || 'schlag', 'sauer');
    }
    const t = a.t - a.there,
      on = speaking(n);
    if (toward(n, G, G.player) > 9) return done(n);
    brake(n, G, a.dt);
    face(n, G, G.player, a.dt);
    n.mo.play(n.turning ? 'turn' : 'idle');
    n.mo.layer(!free(n) ? keep(n) : on ? 'scold' : 'akimbo', !free(n) && on ? 'say' : null);
    if (!a.last && (t > 7 || (G.me.hands && t > 2))) {
      a.last = t;
      sayLine(n, G.me.hands ? 'ergeben' : 'im_blick', null, 'ruhig');
    }
    if (a.last && t > a.last + 3) {
      feel(n, { anger: -40 });
      done(n);
    }
  },
  /* Zeuge: auf Abstand gehen, D-Phone zücken, wählen, sprechen. Wer ihm zu nahe kommt, verscheucht ihn */
  call(n, a, G) {
    if (!G.player) return done(n);
    const d = toward(n, G, G.player),
      m = n.mo,
      sits = n.s.do === 'sitzen';
    a.ph ??= 0;
    a.deed ??= n.report || 'schlag';
    if (a.ph === 0) {
      if (!sits && d < 6.5 && a.t < 3) {
        a.yaw ??= Math.atan2(-rel[0], -rel[2]) + (n.h(21) - 0.5) * 0.9;
        dash(n, G, a, 3.7);
        m.play('run');
        m.layer();
        return;
      }
      a.ph = 1;
      a.at = a.t;
      n.v = 0;
      lend(n, 'phone');
      if (!a.again) bus.emit('npc:call', { phase: 'start', deed: a.deed, n }); // again: Anruf war nur unterbrochen
    }
    watch(n, G);
    brake(n, G, a.dt);
    face(n, G, G.player, a.dt, 5);
    stand(n);
    const t = a.t - a.at;
    if (a.ph < 3) {
      // zu nah: wer nicht sehr mutig ist, legt auf und rennt
      a.near = d < 2.3 ? (a.near || 0) + a.dt * (G.me.speed > 5 ? 2 : 1) : 0;
      if (a.near > 0.55 + 1.6 * n.mind.nerve) {
        hangUp(n);
        sayLine(n, 'anruf_weg', null, 'angst');
        feel(n, { fear: 45 });
        return act(n, canStand(n) ? 'flee' : 'scold', G.player, null, { soft: true, stay: 3 });
      }
    }
    if (a.ph === 1) {
      m.layer('read');
      if (t > 1.35) {
        a.ph = 2;
        sayLine(n, 'anruf', a.deed, 'anruf', { dur: CALL - 1.6 });
      }
    } else if (a.ph === 2) {
      m.layer('tel');
      if (t > CALL) {
        a.ph = 3;
        a.at = a.t;
        n.report = null;
        bus.emit('npc:call', { phase: 'done', deed: a.deed, n });
        dispatch(G, n);
      }
    } else {
      m.layer('read');
      if (t > 0.5 && !a.said) {
        a.said = true;
        sayLine(n, 'anruf_ende', null, 'ruhig');
      }
      if (t > 2.6) done(n);
    }
  },
};
/* Anruf abgebrochen (verscheucht, geschlagen, beschwichtigt) */
export function hangUp(n) {
  if (n.act?.k !== 'call' || (n.act.ph || 0) > 2) return;
  if (n.act.ph) bus.emit('npc:call', { phase: 'break', deed: n.act.deed, n });
  n.report = null;
}
/* Nach einem Anruf kommt die nächste Wache oder Streife des Ortes nachsehen */
function dispatch(G) {
  let best = null;
  for (const n of G.list) {
    if (!TOUGH.has(n.s.job) || n.away || !n.mo || n.act || n.s.do === 'schlafen') continue;
    const d = toward(n, G, G.player);
    if (d < 45 && Math.abs(rel[1]) < 4 && (!best || d < best.d)) best = { n, d };
  }
  if (!best) return;
  best.n.report = 'anruf';
  act(best.n, 'confront', G.player);
}

/* ---------- Auslöser ---------- */
/* Wie weit geht n? Je nach Stimmung und Mut: 'flee' | 'attack' | 'shove' | 'scold' */
export function escalate(n) {
  const m = n.mind,
    mood = moodOf(n);
  if (!canStand(n)) return 'scold';
  if (mood === 'panisch') return 'flee';
  if (mood === 'aengstlich') return 'scold';
  if (m.anger >= 86 && m.nerve > 0.42) return 'attack';
  return mood === 'sauer' && m.nerve > 0.36 && n.h(90 + ((m.bumps + 3 * m.insults) % 9)) < 0.62 ? 'shove' : 'scold';
}
/* n ist betroffen und zeigt es: key = Anlass in lines.js */
export function provoke(n, G, key) {
  const what = escalate(n),
    mood = moodOf(n),
    soft = mood === 'panisch' || mood === 'aengstlich';
  if (what === 'flee') sayLine(n, key, 'aengstlich', 'angst');
  if (what === 'attack') sayLine(n, 'angriff', null, 'sauer');
  if (what !== 'scold') act(n, what, G.player);
  else
    act(n, 'scold', G.player, null, {
      say: [key, soft ? 'aengstlich' : mood === 'sauer' ? 'sauer' : 'genervt'],
      soft,
      stay: soft ? 4 : mood === 'sauer' ? 8 : 6,
    });
}
/* Der Spieler läuft in n hinein. v = Tempo (m/s), dir = Richtung im Rahmen des Bodens [x, z] */
export function bump(n, G, v, dir) {
  const m = n.mind;
  if (!n.mo || !m || G.time - (n.bumped ?? -9) < 1.5 || BUSY.has(n.act?.k) || n.act?.k === 'cower') return false;
  n.bumped = G.time;
  m.bumps++;
  feel(n, { anger: 21 + 4 * Math.max(0, v - 4) + 12 * Math.min(3, m.bumps - 1), like: -5 });
  m.anger = Math.max(m.anger, 27); // wenigstens genervt
  if (m.nerve < 0.2) feel(n, { fear: 24 });
  n.mo.hit('hit', 0.5);
  if (n.s.do !== 'sitzen') n.jolt = [dir[0] * v * 0.42, dir[1] * v * 0.42];
  hangUp(n);
  provoke(n, G, 'rempeln');
  witness(G, 'rempeln', n.pos, n);
  return true;
}
/* Rempler und Schubser schieben jemanden ein Stück weiter (nicht durch Wände) */
export function jolted(n, G, dt) {
  const j = n.jolt;
  if (!j) return;
  const { x, y, z } = n.pos,
    [a, , c] = G.B;
  n.pos.x += (a[0] * j[0] + c[0] * j[1]) * dt;
  n.pos.y += (a[1] * j[0] + c[1] * j[1]) * dt;
  n.pos.z += (a[2] * j[0] + c[2] * j[1]) * dt;
  if ((G.nav && !G.nav.free(...G.nav.local(n.pos, L0))) || (G.floor && G.floor(n.pos) == null)) Object.assign(n.pos, { x, y, z });
  const k = Math.exp(-7 * dt);
  j[0] *= k;
  j[1] *= k;
  if (Math.hypot(...j) < 0.05) n.jolt = null;
}
/* Jemand wird geschlagen: Mutige schlagen zurück, die andern gehen zu Boden und fliehen */
export function toughness(n) {
  const v = n.mind?.nerve ?? 0;
  return TOUGH.has(n.s.job) ? 4 : v > 0.72 ? 3 : v > 0.5 ? 2 : 1;
}
export function strike(n, G, from) {
  if (n.act?.k === 'fall') return false;
  hangUp(n);
  n.report = null;
  feel(n, { anger: 48, fear: 30, like: -35 });
  const brave = n.mind.nerve > 0.5,
    sits = n.s.do === 'sitzen';
  if (!canStand(n)) {
    n.mo.hit('hit', 0.6);
    return true;
  }
  n.hp--;
  n.trail.length = 0;
  if (n.hp > 0 || sits) {
    if (n.hp <= 0) n.hp = 1;
    if (brave) n.mind.fear = Math.min(n.mind.fear, 20);
    sayLine(n, 'treffer', brave ? 'sauer' : 'aengstlich', brave ? 'sauer' : 'angst');
    act(n, 'hit', from, brave ? 'attack' : 'flee');
  } else {
    feel(n, { anger: -40, fear: brave ? 20 : 60 });
    n.fight = null;
    act(n, 'fall', from, TOUGH.has(n.s.job) ? 'guard' : 'flee');
  }
  return true;
}
/* Etwas geschieht bei p: Wer es sieht oder hört, reagiert. deed wie in mind.js, victim = Betroffener */
export function witness(G, deed, p, victim = null) {
  const small = deed === 'rempeln' || deed === 'beleidigung',
    seen = [];
  let calling = false,
    count = 0;
  for (const n of G.list) {
    if (n.act?.k === 'call') calling = true;
    if (n === victim || n.away || !n.mo || !n.mind || n.s.do === 'schlafen' || n.s.do === 'kampf' || BUSY.has(n.act?.k)) continue;
    const s = senses(n, G, p, deed);
    if (!s) continue;
    n.gaze = { p: { x: p.x, y: p.y, z: p.z }, wait: 0.15 + 0.5 * n.h(33), t: 3 + 3 * n.h(34) };
    const pal = victim?.gang?.includes(n);
    if (!s.see) continue; // nur gehört: hinschauen
    count++;
    if (small) {
      feel(n, { anger: pal ? 14 : 0, like: pal ? -6 : -1 });
      continue;
    }
    if (n.act?.k === 'talk') continue;
    feel(n, { fear: deed === 'schlag' ? 24 + (s.d < 5 ? 14 : 0) : deed === 'waffe' ? 30 : 4, like: -14 });
    if (TOUGH.has(n.s.job)) {
      // zum zweiten Mal vor ihren Augen: jetzt greifen sie ein
      const again = n.act?.k === 'confront' && n.act.there != null && deed !== 'diebstahl';
      n.report = deed;
      if (again && s.d < 8) {
        sayLine(n, 'angriff', null, 'sauer');
        act(n, 'attack', p);
      } else if (n.act?.k !== 'confront') act(n, 'confront', p);
      continue;
    }
    if (n.act) continue;
    if (deed === 'diebstahl' && n.s.job === 'haendler') {
      // die eigene Ware! Das nimmt man persönlich
      feel(n, { anger: 55, like: -40 });
      act(n, 'scold', p, null, { say: ['dieb', null], stay: 9 });
      continue;
    }
    if (pal && deed === 'schlag' && n.mind.nerve > 0.5 && canStand(n)) {
      n.mind.fear = 0;
      feel(n, { anger: 60 });
      act(n, 'startle', p, 'attack');
      continue;
    }
    seen.push({ n, d: s.d });
  }
  if (small) return count;
  // Einer ruft an: am liebsten jemand mit etwas Abstand, der nicht gerade vor Angst vergeht
  if (!calling && G.time - (G.called ?? -99) > CALL_PAUSE) {
    let best = null;
    for (const q of seen) {
      const k = Math.abs(q.d - 6) + 5 * Math.abs(q.n.mind.nerve - 0.5) + (q.n.s.job === 'barkeeper' ? 2 : 0) + (q.d < 2 ? 4 : 0);
      if (q.n.model?.gear.phone && (!best || k < best.k)) best = { k, q };
    }
    if (best) {
      const { n, d } = best.q;
      seen.splice(seen.indexOf(best.q), 1);
      G.called = G.time;
      n.report = deed;
      if (n.s.do === 'sitzen') act(n, 'call', p, null, { deed });
      else {
        act(n, 'startle', p, 'call', { deed });
        n.act.t = -0.2 * n.h(32) - d * 0.02;
      }
    }
  }
  let loud = 2; // höchstens zwei rufen etwas
  for (const { n, d } of seen) {
    if (n.s.do === 'sitzen' || n.s.do === 'kampf' || (deed === 'diebstahl' && d > 4)) continue;
    n.trail.length = 0;
    const run = d < 4.8 && n.s.job !== 'barkeeper' && deed !== 'diebstahl' && n.mind.nerve < 0.75;
    act(n, 'startle', p, run ? 'flee' : deed !== 'diebstahl' && n.h(31) < 0.5 && n.mind.nerve < 0.5 ? 'cower' : null);
    n.act.t = -0.32 * n.h(32) - d * 0.03;
    if (loud-- > 0) sayLine(n, 'schreck', null, 'angst');
  }
  return count;
}
/* Der Laser zeigt auf n */
export function threaten(n, G) {
  if (!n.mind || n.away || !n.mo || n.s.do === 'schlafen' || BUSY.has(n.act?.k) || n.act?.k === 'cower') return;
  const first = n.act?.k !== 'scold' && n.act?.k !== 'confront';
  feel(n, { fear: 26, anger: 8, like: -8 });
  if (first) witness(G, 'waffe', G.player, n);
  if (TOUGH.has(n.s.job)) {
    n.report = 'waffe';
    if (n.act?.k !== 'confront') act(n, 'confront', G.player);
    else if (n.mind.anger > 70) act(n, 'attack', G.player);
  } else if (moodOf(n) === 'panisch' && canStand(n)) act(n, 'flee', G.player);
  else if (first) act(n, 'scold', G.player, null, { say: ['laser', null], soft: true, stay: 4 });
}
