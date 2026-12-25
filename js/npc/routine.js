/* Der Alltag (Prompt 20a): bringt die Leute eines Ortes durch den Tag. Was sie vorhaben, steht in day.js; wo sie es tun,
   in places.js; hier steht, wie sie von einem zum nächsten kommen.
   Zustände (n.mode):  be = am Platz · rise = aufstehen · go = unterwegs · settle = sich setzen oder hinlegen ·
   wait/enter = vor der Tür warten und hineingehen · home = zu Hause, nicht zu sehen (n.away) · leave = tritt aus der Tür.
   Jeder Platz gehört höchstens einer Person (place.by). Gruppen (gang) haben eine Leitperson (n.boss der andern): Sie wählt
   das Ziel für alle, die andern gehen neben ihr her.
   Ist niemand in der Nähe, ruht alles; beim Zurückkommen sitzen und stehen alle dort, wo sie um diese Uhrzeit hingehören. */
import { hash } from './moves.js';
import { DUTIES, dutyAt, hoursBetween } from './day.js';
import { wrap, clamp, rel, toward, turn, turnTo, brake, follow, escort, steer } from './walk.js';

const RANGE = 250; // so nah muss die Kamera sein, damit der Alltag läuft (m)
const SIT = 1.25,
  LIE = 2.5; // so lange dauert hinsetzen, hinlegen (s)
const ease = (t) => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = (a, b, k) => a + (b - a) * k;

export function createRoutine(G, o) {
  const { places, nav, home, center } = o,
    kinds = new Map(),
    sets = new Map(); // Art → Plätze; Set → Leute, die gerade dort sind
  for (const p of places) {
    if (!kinds.has(p.kind)) kinds.set(p.kind, []);
    kinds.get(p.kind).push(p);
  }
  let hour = 12,
    asleep = true,
    budget = 0,
    beat = 0,
    time = 0;
  G.nav = nav;

  /* ---------- Vorbereitung ---------- */
  for (const n of G.list) {
    n.who = n.s;
    Object.assign(n, {
      mode: 'home',
      away: true,
      goal: null,
      place: null,
      t: 0,
      until: 0,
      visit: 0,
      way: null,
      wi: 0,
      up: 0,
      item: undefined,
      ghost: 0,
      slot: null,
      duty: '',
      last: null,
      chat: null,
      slow: 0,
      jams: 0,
    });
    n.lane = 0.12 - 0.42 * n.h(42);
    n.step = n.who.step || 0; // Streife: Punkt der Runde
    n.sociable = n.h(43);
    n.chatted = 0;
  }
  for (const n of G.list) {
    const g = n.s.gang && G.list.filter((q) => q.s.gang === n.s.gang);
    n.gang = g && g.length > 1 ? g : null;
    n.boss = n.gang && g[0] !== n ? g[0] : null;
  }
  const lead = (n) => n.boss || n,
    team = (n) => n.gang || [n],
    rnd = (n, k) => hash(n.h(50 + k) * 91 + n.visit * 7.31 + k * 3.7);

  /* ---------- Plätze ---------- */
  function join(n, p) {
    n.place = p;
    p.by = n;
    if (p.set == null) return;
    if (!sets.has(p.set)) sets.set(p.set, []);
    const l = sets.get(p.set);
    if (!l.includes(n)) l.push(n);
    n.mates = l;
  }
  /* Platz verlassen (er bleibt bis jetzt besetzt) */
  function part(n) {
    const p = n.place;
    if (!p) return;
    if (p.by === n) p.by = null;
    const l = p.set != null && sets.get(p.set);
    if (l) l.splice(l.indexOf(n), 1);
    n.mates = null;
    n.place = null;
  }
  function book(n, p) {
    if (n.goal && n.goal !== p && n.goal.by === n && n.goal !== n.place) n.goal.by = null;
    n.goal = p;
    if (p) p.by = n;
  }
  const HOME = { home: true, do: 'gehen' };
  /* Was tun: n.s ist der Platz, wie ihn life.js liest (do, yaw, Sitzhöhe …) */
  const doing = (n, d, p = null) => {
    n.s = { ...n.who, do: d, yaw: p ? p.yaw : n.yaw, seat: p?.seat || 0, prop: p?.prop || 0, work: p?.work || null };
  };
  /* Gerät in der Hand: Name, null = nichts, undefined = was zur Person gehört (Arbeitsgerät, Tasche) */
  const hold = (n, item) => {
    n.item = item;
  };
  const usual = (n) => (n.box ? 'box' : undefined);
  const CARGO = [{ at: ['lager'], stay: [1, 2], cargo: true }];

  /* ---------- Entscheiden ---------- */
  const dutyOf = (n) => dutyAt(lead(n).who.plan, hour, lead(n).who.shift);
  /* Tätigkeit und Plätze für n (und alle, die mitkommen) wählen: { act, spots } oder null */
  function choose(n, duty) {
    const l = team(n),
      acts = n.box ? CARGO : DUTIES[duty]; // wer eine Kiste trägt, stellt sie zuerst ab
    let best = null;
    for (const act of acts) {
      if (act.at[0] === 'zuhause' || act.at[0] === 'draussen') {
        return { act, spots: l.map((q) => (act.at[0] === 'zuhause' && q.who.bed != null && bedOf(q)) || HOME) };
      }
      const pool = [];
      for (const k of act.at) for (const p of kinds.get(k) || []) if (!p.by || l.includes(p.by)) pool.push(p);
      if (act.route) {
        // Streife: immer der nächste Punkt der Runde
        const r = kinds.get('runde') || [];
        for (let i = 1; i <= r.length; i++) {
          const p = r[(n.step + i) % r.length];
          if (!p.by || l.includes(p.by)) {
            n.step = (n.step + i) % r.length;
            return { act, spots: l.map((_, i) => (i ? { ...HOME, home: false, beside: true } : p)) };
          }
        }
        continue;
      }
      if (act.cargo) {
        // Fracht: aufheben, woanders abstellen, dort oder nebenan das Nächste holen
        const s = pool.filter((p) => (n.box ? !n.last || Math.hypot(p.x - n.last.x, p.z - n.last.z) > 6 : p !== n.last || rnd(n, 4) < 0.6));
        if (!s.length) continue;
        const score = 0.3 + rnd(n, 1) * (act.w || 1);
        if (n.box || !best || score > best.score)
          best = { act, spots: [!n.box && s.includes(n.last) ? n.last : s[Math.floor(rnd(n, 2) * s.length)]], score: n.box ? 9 : score };
        continue;
      }
      if (n.who.spot != null && act.at[0] === 'stand') {
        const p = kinds.get('stand')[n.who.spot];
        if (p) return { act, spots: [p] };
      }
      // Gruppen brauchen Plätze beieinander
      const groups = new Map();
      for (const p of pool) {
        const k = p.set ?? p.id;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(p);
        if (l.length > 1 && p.set == null) {
          // ohne festes Set (Fenster, Tanzfläche): die nächsten freien Plätze daneben
          const by = pool
            .filter((q) => q !== p && q.kind === p.kind && Math.hypot(q.x - p.x, q.z - p.z) < 2.6)
            .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
          groups.get(k).push(...by.slice(0, l.length - 1));
        }
      }
      for (const [k, g] of groups) {
        if (g.length < l.length) continue;
        const here = n.last && (n.last.set ?? n.last.id) === k,
          d = Math.hypot(g[0].pos.x - n.pos.x, g[0].pos.z - n.pos.z),
          crowded = sets.get(k)?.length || 0, // lieber zu andern dazu, wenn es ums Reden geht
          score = (act.w || 1) * (0.35 + rnd(n, 3 + (g[0].id % 23))) - d * 0.022 - (here ? 1.4 : 0) + (crowded ? 0.35 * n.sociable : 0);
        if (!best || score > best.score) best = { act, spots: g, score };
      }
    }
    if (!best) return null;
    const s = best.spots.slice();
    // jeder bekommt einen Platz, die Leitperson zuerst (den, der ihr am besten passt)
    const out = l.map((q, i) => s.splice(s.length > l.length - i ? Math.floor(rnd(q, 30) * (s.length - (l.length - i) + 1)) : 0, 1)[0]);
    return { act: best.act, spots: out };
  }
  const bedOf = (n) => {
    const p = kinds.get('bett')?.[n.who.bed];
    return p && (!p.by || p.by === n) ? p : null;
  };
  const stay = (n, act) => (act.stay ? mix(act.stay[0], act.stay[1], rnd(n, 31)) : Infinity);

  /* Neues Vorhaben für n und seine Gruppe */
  function decide(n) {
    const duty = dutyOf(n),
      c = choose(n, duty);
    n.visit++;
    if (!c) {
      for (const q of team(n)) q.until = time + 6 + 6 * rnd(n, 40);
      return;
    }
    team(n).forEach((q, i) => {
      const p = c.spots[i];
      q.duty = duty;
      q.act2 = c.act;
      if (p.home && (q.mode === 'home' || q.mode === 'enter' || q.mode === 'wait')) {
        q.until = time + 5;
        return;
      }
      if (p === q.place) {
        if (c.act.cargo) stoop(q);
        else q.until = time + stay(q, c.act);
        return;
      }
      depart(q, p);
    });
  }
  /* losgehen (aufstehen, wenn nötig) */
  function depart(n, p) {
    book(n, p.home || p.beside ? null : p);
    n.goal = p;
    n.jams = 0;
    n.chat = null;
    if (n.mode === 'home') {
      n.mode = p.home ? 'home' : 'leave';
      n.slot = null;
      return;
    }
    if (n.mode === 'settle' || n.mode === 'rise' || n.mode === 'enter' || n.mode === 'wait') return; // erst fertig machen, dann n.goal
    n.t = 0;
    const d = n.s.do;
    if (n.place && (d === 'sitzen' || d === 'schlafen')) n.mode = 'rise';
    else set_off(n);
  }
  function set_off(n) {
    part(n);
    n.mode = 'go';
    n.way = null;
    n.t = 0;
    n.up = 0;
    n.slow = 0;
    doing(n, 'gehen');
    hold(n, usual(n));
  }
  /* angekommen */
  function arrive(n) {
    const p = n.goal,
      a = n.act2;
    n.last = p;
    join(n, p);
    n.goal = null;
    n.t = 0;
    n.way = null;
    if (p.a && p.do !== 'stehen') {
      n.mode = 'settle';
      return;
    }
    n.mode = 'be';
    doing(n, p.do, p);
    if (a.cargo) stoop(n);
    else begin(n);
  }
  function stoop(n) {
    n.mode = 'stoop';
    n.t = 0;
    doing(n, 'heben', n.place);
  }
  /* am Platz: Gerät in die Hand, Zeit läuft */
  function begin(n) {
    const a = n.act2;
    n.mode = 'be';
    n.t = 0;
    if (n.goal) {
      // inzwischen gilt schon ein neues Ziel
      depart(n, n.goal);
      return;
    }
    n.until = time + stay(n, a);
    const d = n.s.do;
    if (d === 'heben') doing(n, 'stehen', n.place);
    if (d === 'tanzen' || d === 'schlafen' || n.place.work?.clip) hold(n, null);
    else if (n.box) hold(n, 'box');
    else if (a.hold) hold(n, a.hold);
    else if (!n.gang && n.who.job === 'zivil' && (n.place.kind === 'aussicht' || n.place.kind === 'bank') && rnd(n, 34) < 0.5) {
      // allein: aufs D-Phone schauen oder telefonieren
      hold(n, 'phone');
      if (d === 'stehen' && rnd(n, 35) < 0.5) n.s.do = 'telefonieren';
    } else hold(n, undefined);
  }

  /* ---------- Schritte je Zustand ---------- */
  const face = (n, yaw, dt, y = 6) => {
    turn(n, yaw, dt, y);
    n.turning = Math.abs(wrap(yaw - n.yaw)) > 0.35;
    return Math.abs(wrap(yaw - n.yaw));
  };
  const lerpPos = (n, a, b, k) => {
    n.pos.x = mix(a.x, b.x, k);
    n.pos.y = mix(a.y, b.y, k);
    n.pos.z = mix(a.z, b.z, k);
  };
  const STEP = {
    be(n, dt) {
      n.t += dt;
      if (n.v > 0) brake(n, G, dt);
      const s = n.s,
        p = n.place,
        scan = p?.scan ? p.scan * (hash(Math.floor(time / 4.3 + n.h(44) * 9) * 1.7 + n.h(45) * 60) * 2 - 1) : 0;
      if (s.do !== 'schlafen') {
        const d = Math.abs(wrap(s.yaw + scan - n.yaw));
        n.turning = d > (n.turning ? 0.12 : 0.5);
        if (d > 0.01) turn(n, s.yaw + scan, dt, 4);
      }
    },
    /* Kiste aufheben oder abstellen */
    stoop(n, dt) {
      const p = n.place;
      if (n.t === 0 && face(n, p.yaw, dt) > 0.2) return;
      const was = n.t;
      n.t += dt;
      if (was < 0.95 && n.t >= 0.95) {
        n.box = !n.box;
        hold(n, n.box ? 'box' : null);
        n.last = p;
      }
      if (n.t > 1.9) begin(n);
    },
    settle(n, dt) {
      const p = n.place,
        bed = p.do === 'schlafen',
        seat = bed ? p.side : p.pos,
        yaw = bed ? p.sideYaw : p.yaw;
      if (n.t === 0) {
        brake(n, G, dt);
        if (face(n, yaw, dt, 5) > 0.3) return;
        n.v = 0;
        n.start = { ...n.pos };
        doing(n, 'sitzen', { ...p, yaw });
        hold(n, null);
        n.up = 1;
        n.turning = false;
      }
      n.t += dt;
      face(n, n.t > SIT ? p.yaw : yaw, dt, n.t > SIT ? 2.2 : 6);
      n.turning = false;
      if (n.t <= SIT || !bed) {
        const k = ease(n.t / SIT);
        lerpPos(n, n.start, seat, ease(n.t / SIT / 0.8));
        n.up = 1 - k;
        if (n.t >= SIT && !bed) begin(n);
        return;
      }
      // Bett: von der Kante auf den Rücken drehen, Decke darüber
      const t = n.t - SIT - 0.5;
      n.up = 0;
      if (t < 0) return;
      if (n.s.do !== 'schlafen') doing(n, 'schlafen', p);
      lerpPos(n, p.side, p.pos, ease(t / 1.6));
      o.cover?.(p.bed, ease((t - 0.9) / 1.5));
      if (t > LIE) begin(n);
    },
    rise(n, dt) {
      const p = n.place,
        bed = p.do === 'schlafen',
        seat = bed ? p.side : p.pos,
        yaw = bed ? p.sideYaw : p.yaw;
      if (n.t === 0) hold(n, null);
      n.t += dt;
      let t = n.t;
      n.turning = false;
      if (bed) {
        // Decke zur Seite, aufrichten, kurz auf der Kante sitzen
        o.cover?.(p.bed, 1 - ease(t / 0.9));
        if (t < 0.7) return;
        if (n.s.do !== 'sitzen') doing(n, 'sitzen', { ...p, yaw });
        n.up = 0;
        lerpPos(n, p.pos, p.side, ease((t - 0.7) / 1.5));
        face(n, yaw, dt, 2.6);
        n.turning = false;
        t -= 3;
      }
      if (t < 0) return;
      n.up = ease(t / SIT);
      lerpPos(n, seat, p.from, ease((t / SIT - 0.2) / 0.8));
      if (t < SIT) return;
      if (bed && t < SIT + 2.4) {
        if (n.s.do !== 'stehen') {
          doing(n, 'stehen', { yaw });
          n.up = 0;
          n.mo?.hit('stretch', 2.3);
        }
        return;
      }
      set_off(n);
    },
    go(n, dt) {
      const p = n.goal;
      n.t += dt;
      if (n.chat) {
        chatting(n, dt);
        return;
      }
      if (!p) {
        n.mode = 'be';
        n.until = time;
        doing(n, 'stehen');
        return;
      }
      const boss = n.boss,
        far = boss ? toward(n, G, boss.pos) : 0;
      // In der Gruppe: neben der Leitperson her, bis sie fast da ist
      if (boss && !boss.away && !n.way && far < 9 && (p.beside || (boss.mode === 'go' && (!boss.way || rest(boss) > 2.8)))) {
        escort(n, G, dt, boss, (n.gang.indexOf(n) % 2 ? -1 : 1) * (n.gang.length > 3 ? 0.8 : 1));
        n.slow = 0;
        if (p.beside && boss.mode !== 'go') turn(n, boss.yaw + 0.5, dt, 3);
        return;
      }
      if (p.beside) {
        if (boss.away || boss.mode === 'home') {
          n.mode = 'be';
          n.until = time + 2;
          return;
        }
        // weit zurückgefallen: selbst einen Weg suchen
        if (!n.way || n.t > 4) {
          if (!route(n, boss.pos)) {
            brake(n, G, dt);
            return;
          }
          n.t = 0;
        }
      }
      // Leitperson wartet, bis alle stehen
      if (
        n.gang &&
        !boss &&
        !n.way &&
        n.t < 7 &&
        !n.gang.every((q) => q === n || q.away || (q.mode === 'go' && toward(q, G, n.pos) < 4.5) || q.goal?.home)
      ) {
        brake(n, G, dt);
        return;
      }
      if (!n.way && !route(n, p.home ? waiting(n).pos : p.from)) {
        brake(n, G, dt);
        return;
      }
      const last = n.wi === n.way.length - 1,
        pace = (n.item === 'box' ? 0.92 : 1) * n.pace * (n.who.job === 'polizei' || n.who.job === 'wache' ? 0.85 : 1);
      hallway(n);
      if (follow(n, G, dt, n.way, n.wi, pace, last)) {
        if (!last) n.wi++;
        else if (p.beside) n.way = null;
        else if (p.home) {
          n.mode = 'wait';
          n.t = 0;
          n.way = null;
        } else arrive(n);
        return;
      }
      stuck(n, dt, last);
    },
    /* vor der Tür: auf einen Platz in der Kabine warten */
    wait(n, dt) {
      n.t += dt;
      const p = n.goal;
      if (p && !p.home) {
        // Vorhaben hat sich geändert
        n.mode = 'be';
        doing(n, 'stehen');
        depart(n, p);
        return;
      }
      brake(n, G, dt);
      const out = G.list.some((q) => q.slot && q.mode !== 'enter' && q.mode !== 'home'),
        s = !out && home.slots.find((q) => !q.by);
      turn(n, home.yaw + Math.PI + (n.h(47) - 0.5) * 0.6, dt, 4);
      if (!s) return;
      s.by = n;
      n.slot = s;
      n.mode = 'enter';
      n.t = 0;
    },
    enter(n, dt) {
      n.t += dt;
      const d = toward(n, G, n.slot.pos);
      if (d > 0.16 && n.t < 25) {
        home.door.call();
        if (!home.door.open || (!n.way && !route(n, n.slot.pos))) {
          brake(n, G, dt);
          return;
        }
        const last = n.wi === n.way.length - 1;
        if (follow(n, G, dt, n.way, n.wi, Math.min(n.pace, 1.1), last) && !last) n.wi++;
        return;
      }
      brake(n, G, dt);
      n.turning = false;
      face(n, home.yaw, dt, 4);
      if (home.door.closed) vanish(n);
    },
    /* tritt aus der Kabine */
    leave(n, dt) {
      if (!n.slot) {
        if (!home.door.closed || G.list.some((q) => q.mode === 'enter')) return;
        const s = home.slots.find((q) => !q.by);
        if (!s) return;
        s.by = n;
        n.slot = s;
        n.pos = { ...s.pos };
        n.yaw = home.yaw;
        n.v = 0;
        n.away = false;
        n.t = 0;
        doing(n, 'stehen');
        hold(n, undefined);
        return;
      }
      n.t += dt;
      home.door.call();
      if (home.door.open) set_off(n);
    },
    home(n) {
      if (time < n.until) return;
      n.until = time + 2 + 2 * n.h(48);
      if (!n.boss && !DUTIES[dutyOf(n)][0].at[0].match(/zuhause|draussen/)) decide(n);
    },
  };
  function vanish(n) {
    if (n.slot) n.slot.by = null;
    n.slot = null;
    n.way = null;
    n.away = true;
    if (n.goal && !n.goal.home && !n.goal.beside) {
      n.mode = 'leave';
      return;
    }
    n.mode = 'home';
    n.goal = null;
    n.v = 0;
    n.box = false;
    n.until = time + 3;
  }
  /* Warteplatz vor der Tür: ein freier, sonst irgendeiner */
  function waiting(n) {
    const l = home.wait;
    for (const w of l) if (w.by && (w.by.away || !w.by.goal?.home || w.by.mode === 'enter')) w.by = null;
    const w = l.find((q) => q.by === n) || l.find((q) => !q.by) || l[Math.floor(n.h(46) * l.length)];
    w.by ??= n;
    return w;
  }
  /* geradeaus zu einem nahen Punkt */
  function straight(n, dt, p, d) {
    toward(n, G, p);
    steer(n, G, dt, Math.atan2(rel[0], rel[2]), Math.min(n.pace, 0.25 + d * 1.4));
  }
  /* Wer in der Kabine steht oder gleich durch die Tür geht, hält sie offen */
  const L = [0, 0];
  function hallway(n) {
    if (!home) return;
    nav.local(n.pos, L);
    const z = home.zone,
      inside = L[0] > z.x0 && L[0] < z.x1 && L[1] > z.z0 && L[1] < z.z1;
    if (inside) home.door.call(0.9);
    else if (n.slot) {
      n.slot.by = null;
      n.slot = null;
    }
  }
  const rest = (n) => {
    // Reststrecke auf dem Weg
    if (!n.way) return Infinity;
    let d = toward(n, G, n.way[n.wi]);
    for (let i = n.wi + 1; i < n.way.length; i++) d += Math.hypot(n.way[i].x - n.way[i - 1].x, n.way[i].z - n.way[i - 1].z);
    return d;
  };
  /* Weg suchen (höchstens einer je Bild). Gibt true zurück, wenn n.way steht */
  const A = [0, 0],
    B = [0, 0];
  function route(n, to, crowd = null) {
    if (budget <= 0) return false;
    budget--;
    nav.local(n.pos, A);
    nav.local(to, B);
    const w = nav.path(A[0], A[1], B[0], B[1], crowd);
    if (!w) {
      fail(n);
      return false;
    }
    n.way = w.map(([x, z]) => nav.world(x, z, n.pos.y));
    n.wi = 0;
    n.slow = 0;
    n.best = Infinity;
    return true;
  }
  /* kein Weg: etwas anderes vornehmen */
  function fail(n) {
    n.fails = (n.fails || 0) + 1;
    if (n.goal && !n.goal.home && !n.goal.beside && n.goal.by === n) n.goal.by = null;
    n.goal = null;
    n.last = null;
    n.way = null;
    n.mode = 'be';
    doing(n, 'stehen');
    n.act2 = { stay: [3, 6] };
    n.until = time + 3;
  }
  /* Kommt sie nicht voran? Erst einen Bogen um die Herumstehenden suchen, dann kurz drängeln, dann etwas anderes tun */
  function stuck(n, dt, last) {
    const d = rest(n);
    if (d < n.best - 0.2) {
      n.best = d;
      n.slow = 0;
      return;
    }
    n.slow += dt;
    if (n.slow < 2.6) return;
    n.slow = 0;
    n.best = Infinity;
    if (last && toward(n, G, n.goal.home ? n.way[n.wi] : n.goal.from || n.way[n.wi]) < 0.55) {
      if (n.goal.home) {
        n.mode = 'wait';
        n.t = 0;
        n.way = null;
      } else if (!n.goal.beside) arrive(n);
      return;
    }
    const l = [];
    for (const q of G.list) if (q !== n && !q.away && q.v < 0.15) l.push([...nav.local(q.pos, B)]);
    if (G.player && toward(n, G, G.player) < 6) l.push([...nav.local(G.player, B)]);
    n.jams++;
    if (n.jams === 3) n.ghost = 1.6;
    if (n.jams > 5 && !n.goal.home) {
      fail(n);
      return;
    }
    if (n.jams > 2) n.ghost = 1.6;
    budget = Math.max(budget, 1);
    route(n, n.way[n.way.length - 1], l);
  }

  /* ---------- Unterwegs jemanden treffen ---------- */
  function meet() {
    const l = G.list.filter(
      (n) => !n.away && n.mode === 'go' && !n.act && !n.gang && !n.chat && n.way && !n.box && time - n.chatted > 45 && rest(n) > 4 && !n.goal?.home,
    );
    for (const a of l)
      for (const b of l) {
        if (a === b || a.chat || b.chat || a.sociable + b.sociable < 0.75) continue;
        const d = toward(a, G, b.pos);
        if (d > 3 || d < 1.1 || Math.cos(a.yaw - b.yaw) > -0.4) continue;
        nav.local(a.pos, A);
        nav.local(b.pos, B);
        a.chatted = b.chatted = time;
        if (nav.room(A[0], A[1]) < 0.95 || nav.room(B[0], B[1]) < 0.95 || hash(a.visit * 3.1 + b.h(49) * 50) > 0.6) continue;
        const t = 7 + 9 * hash(a.visit * 1.7 + a.h(49) * 40),
          mates = [a, b];
        for (const [n, q] of [
          [a, b],
          [b, a],
        ]) {
          n.chat = { with: q, t: t + 0.3 * n.h(48), hi: false };
          n.mates = mates;
        }
      }
  }
  function chatting(n, dt) {
    const c = n.chat,
      q = c.with,
      d = toward(n, G, q.pos);
    c.t -= dt;
    if (c.t <= 0 || q.act || q.away || d > 4 || !q.chat) {
      n.chat = null;
      n.mates = null;
      n.chatted = time;
      n.way = null; // von hier aus neu suchen
      return;
    }
    if (d > 1.15) straight(n, dt, q.pos, d - 0.9);
    else {
      brake(n, G, dt);
      n.turning = false;
    }
    if (d < 1.9 && !c.hi) {
      c.hi = true;
      if (n.h(49) < 0.5 && !n.item) n.wave = time + 1.6;
    }
    if (d <= 1.15) {
      turnTo(n, G, q.pos, dt, 5);
    }
  }

  /* ---------- Alle an ihren Platz setzen (beim Ankommen oder wenn die Uhr weit springt) ---------- */
  function seat() {
    for (const p of places) p.by = null;
    for (const s of home?.slots || []) s.by = null;
    sets.clear();
    if (o.cover) for (const p of kinds.get('bett') || []) o.cover(p.bed, 0);
    for (const n of G.list) {
      Object.assign(n, {
        place: null,
        goal: null,
        slot: null,
        mates: null,
        chat: null,
        act: null,
        way: null,
        v: 0,
        up: 0,
        t: 0,
        box: false,
        ghost: 0,
        jams: 0,
        mode: 'home',
        away: true,
        last: null,
      });
      n.until = time + 2 + 8 * n.h(48);
    }
    for (const n of G.list) {
      if (n.boss) continue;
      const duty = dutyOf(n),
        c = choose(n, duty);
      n.visit++;
      team(n).forEach((q, i) => {
        q.duty = duty;
        const p = c?.spots[i];
        if (!p || p.home) return;
        q.act2 = c.act;
        q.away = false;
        q.fresh = true;
        if (p.beside) {
          q.pos = { x: n.pos.x + 0.7, y: n.pos.y, z: n.pos.z + 0.3 };
          q.yaw = n.yaw;
          q.goal = p;
          q.mode = 'go';
          doing(q, 'gehen');
          hold(q, undefined);
          return;
        }
        q.pos = { ...p.pos };
        q.yaw = p.yaw;
        q.last = p;
        join(q, p);
        doing(q, p.do, p);
        begin(q);
        q.until = time + (q.until - time) * (0.1 + 0.9 * rnd(n, 33)); // nicht alle gleichzeitig aufbrechen
        if (p.do === 'schlafen') o.cover?.(p.bed, 1);
        q.snap = true;
      });
    }
  }

  /* ---------- jedes Bild ---------- */
  function update(dt, T, h, eye) {
    time = T;
    const d = Math.hypot(eye.x - center.x, eye.y - center.y, eye.z - center.z);
    if (d > RANGE) {
      asleep = true;
      return false;
    }
    const jump = hoursBetween(h, hour) > 0.35;
    hour = h;
    if (asleep || (jump && d > 60)) {
      seat();
      asleep = false;
    }
    budget = 1;
    beat += dt;
    if (beat > 0.5) {
      beat = 0;
      o.obstacles?.(nav);
      meet();
      for (const n of G.list) {
        if (n.boss || n.act) continue;
        // Uhr sagt: etwas anderes tun (jeder ein paar Sekunden früher oder später)
        const duty = dutyOf(n);
        if (duty !== n.duty && n.mode === 'be') {
          n.duty = duty;
          n.until = Math.min(n.until, time + 1 + 14 * rnd(n, 32));
        }
      }
    }
    for (const n of G.list) {
      if (n.act) continue; // erschrocken, auf der Flucht … (life.js)
      if (n.lost) recover(n);
      if (n.mode === 'be' && time > n.until && !n.boss) {
        // mit der Gruppe erst los, wenn alle sitzen oder stehen
        if (!n.gang || n.gang.every((q) => q.mode === 'be' || q.mode === 'home' || q.mode === 'go') || time > n.until + 12) decide(n);
      }
      if (n.mode === 'be' && n.boss && !n.place && time > n.until && n.boss.mode === 'go' && n.boss.goal?.home)
        depart(n, (n.who.bed != null && bedOf(n)) || HOME);
      STEP[n.mode](n, dt);
    }
    return true;
  }
  /* nach Schreck, Flucht oder Sturz: zurück an den alten Platz, sonst etwas Neues */
  function recover(n) {
    n.lost = false;
    const p = n.place || (n.goal && !n.goal.home && !n.goal.beside ? n.goal : null);
    if (n.away) return;
    if (n.mode === 'be' && n.place && Math.hypot(n.pos.x - n.place.pos.x, n.pos.z - n.place.pos.z) < 0.3) return;
    const g = n.goal;
    part(n);
    n.goal = p || g || HOME;
    if (p) p.by = n;
    if (n.slot) {
      n.slot.by = null;
      n.slot = null;
    }
    n.mode = 'go';
    n.way = null;
    n.t = 0;
    n.up = 0;
    doing(n, 'gehen');
    hold(n, usual(n));
  }
  return {
    update,
    places,
    nav,
    /* für die F3-Anzeige und Tests */
    count() {
      const c = { da: 0, weg: 0, unterwegs: 0, schlafen: 0 };
      for (const n of G.list) {
        if (n.away) c.weg++;
        else c.da++;
        if (!n.away && n.mode === 'go') c.unterwegs++;
        if (n.s.do === 'schlafen') c.schlafen++;
      }
      return c;
    },
  };
}
