/* Gehen und Ausweichen der Leute (Prompt 20a): Drehen, Beschleunigen, einem Weg folgen, neben jemandem hergehen.
   Ausweichen: Ein paar Mal je Sekunde prüft jede gehende Person rund zwanzig Möglichkeiten (etwas links, etwas rechts,
   langsamer) und nimmt die, bei der sie am längsten mit niemandem zusammenstösst und am wenigsten vom Weg abkommt.
   Alle gehen lieber rechts vorbei, darum gibt es kein Hin und Her. Wände kennt das Wegenetz des Ortes (nav.js).
   n und G wie in life.js. n.v = Tempo (m/s), n.yaw = Richtung im Rahmen des Bodens. */
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const rel = [0, 0, 0]; // Ergebnis von toward(): seitlich (links = +), hoch, vorn – im Rahmen des Bodens, nicht der Person

const BODY = 0.56, // so nah kommen sich zwei Leute beim Vorbeigehen (m)
  FRIEND = 0.5, // … wenn sie zusammengehören
  AHEAD = 2.6; // so weit schauen sie voraus (s)
const TRY = [
  [0, 1],
  [0, 0.55],
  [0, 0],
  ...[0.28, 0.58, 0.95, 1.35].flatMap((a) => [
    [-a, 1],
    [a, 1],
    [-a, 0.55],
    [a, 0.55],
  ]),
];

/* Richtung und Abstand von n zu einem Welt-Punkt */
export function toward(n, G, p) {
  const d = [p.x - n.pos.x, p.y - n.pos.y, p.z - n.pos.z];
  rel[0] = dot(d, G.B[0]);
  rel[1] = dot(d, G.B[1]);
  rel[2] = dot(d, G.B[2]);
  return Math.hypot(rel[0], rel[2]);
}
/* weich in eine Richtung drehen (gedämpfte Feder) */
export function turn(n, yaw, dt, y = 9) {
  const d = -wrap(yaw - n.yaw),
    j = n.yv + d * y,
    f = Math.exp(-y * dt),
    nd = (d + j * dt) * f;
  n.yv = (n.yv - j * y * dt) * f;
  n.yaw = wrap(yaw + nd);
}
export function turnTo(n, G, p, dt, y) {
  if (p && toward(n, G, p) > 0.15) turn(n, Math.atan2(rel[0], rel[2]), dt, y);
}
/* Schritt im Rahmen des Bodens: x seitlich, z vorn */
function shift(n, G, x, z) {
  const [a, , c] = G.B;
  n.pos.x += a[0] * x + c[0] * z;
  n.pos.y += a[1] * x + c[1] * z;
  n.pos.z += a[2] * x + c[2] * z;
}
export function advance(n, G, dt, dirYaw = n.yaw) {
  const k = n.v * dt;
  shift(n, G, Math.sin(dirYaw) * k, Math.cos(dirYaw) * k);
}
/* ausrollen, wenn etwas dazwischenkommt */
export function brake(n, G, dt) {
  if (n.v > 0) {
    n.v = Math.max(0, n.v - 6 * dt);
    move(n, G, dt);
  }
}
/* Höhe weich an den Boden angleichen */
export function settleY(n, G, up, dt) {
  const u = G.B[1],
    h = up * (1 - Math.exp(-dt * 14));
  n.pos.x += u[0] * h;
  n.pos.y += u[1] * h;
  n.pos.z += u[2] * h;
}

/* ---------- Ausweichen ---------- */
const near = []; // [seitlich, vorn, vx, vz, r]
function look(n, G, want) {
  near.length = 0;
  const p = G.player;
  if (p && !n.hunt && toward(n, G, p) < 3 && Math.abs(rel[1]) < 1.7) near.push([rel[0], rel[2], G.pv?.[0] || 0, G.pv?.[1] || 0, 0.78]);
  if (n.ghost > 0) return; // steckt fest: einen Moment lang drängelt sie sich durch
  for (const o of G.list) {
    if (o === n || o.away || !o.pos) continue;
    const dx = o.pos.x - n.pos.x,
      dz = o.pos.z - n.pos.z;
    if (dx * dx + dz * dz > 12 || toward(n, G, o.pos) > 3.2 || Math.abs(rel[1]) > 1.5) continue;
    const ahead = rel[0] * Math.sin(want) + rel[2] * Math.cos(want);
    if (ahead < -0.4) continue;
    near.push([
      rel[0],
      rel[2],
      Math.sin(o.yaw) * o.v,
      Math.cos(o.yaw) * o.v,
      o.boss === n || n.boss === o || (n.boss && n.boss === o.boss) ? FRIEND : BODY,
    ]);
  }
}
/* Zeit bis zum Zusammenstoss, wenn n mit (vx, vz) geht */
function impact(vx, vz) {
  let best = AHEAD;
  for (const [x, z, ox, oz, r] of near) {
    const wx = vx - ox,
      wz = vz - oz,
      b = x * wx + z * wz,
      c = x * x + z * z - r * r;
    if (b <= 0) continue; // entfernt sich
    if (c < 0) {
      best = Math.min(best, 0.08);
      continue;
    }
    const a = wx * wx + wz * wz,
      q = b * b - a * c;
    if (q <= 0) continue;
    const t = (b - Math.sqrt(q)) / a;
    if (t < best) best = t;
  }
  return best;
}
const L = [0, 0];
function avoid(n, G, want, pace) {
  look(n, G, want);
  const av = n.av,
    nav = G.nav;
  if (!near.length) {
    av.a = 0;
    av.s = 1;
    return;
  }
  let best = Infinity,
    ba = 0,
    bs = 1;
  for (const [a, s] of TRY) {
    const y = want + a,
      sx = Math.sin(y),
      cz = Math.cos(y),
      v = Math.max(pace, 0.5) * s;
    if (nav && a) {
      // im Rahmen des Ortes nachsehen, ob dort überhaupt Platz ist
      const [A, , C] = G.B,
        px = n.pos.x + (A[0] * sx + C[0] * cz) * 0.55,
        pz = n.pos.z + (A[2] * sx + C[2] * cz) * 0.55;
      nav.local({ x: px, z: pz }, L);
      if (!nav.free(L[0], L[1])) continue;
    }
    const t = impact(sx * v, cz * v),
      cost =
        Math.abs(a) * 0.85 +
        (1 - s) * 1.15 +
        (a > 0 ? 0.12 : 0) +
        Math.abs(a - av.a) * 0.22 +
        (t < AHEAD ? 1.9 * (1 / (t + 0.18) - 1 / (AHEAD + 0.18)) : 0);
    if (cost < best) {
      best = cost;
      ba = a;
      bs = s;
    }
  }
  av.a = ba;
  av.s = bs;
}

/* In Richtung want gehen (Winkel), Tempo pace; weicht aus, bleibt auf freien Feldern */
export function steer(n, G, dt, want, pace) {
  const av = (n.av ??= { a: 0, s: 1, t: 0, k: 0 });
  if ((av.t -= dt) <= 0) {
    avoid(n, G, want, pace);
    av.t = 0.1 + 0.06 * n.h(41);
  }
  av.k += (av.a - av.k) * (1 - Math.exp(-dt * 7));
  const y = want + av.k,
    err = Math.abs(wrap(y - n.yaw)),
    goal = pace * av.s * clamp(1.25 - err * 0.9, 0.08, 1);
  n.turning = err > 0.5 && n.v < 0.15;
  n.v += clamp(goal - n.v, -4.5 * dt, 2.2 * dt);
  if (n.v < 0.02 && goal < 0.02) n.v = 0;
  turn(n, y, dt, 7);
  move(n, G, dt);
  if (n.ghost > 0) n.ghost -= dt;
}
/* Schritt ausführen: nicht in andere hinein, nicht in Wände, Füsse auf den Boden */
const A0 = [0, 0],
  A1 = [0, 0];
export function move(n, G, dt) {
  const ox = n.pos.x,
    oy = n.pos.y,
    oz = n.pos.z,
    nav = G.nav;
  advance(n, G, dt);
  if (!(n.ghost > 0))
    for (const o of G.list) {
      if (o === n || o.away || !o.pos) continue;
      const dx = o.pos.x - n.pos.x,
        dz = o.pos.z - n.pos.z;
      if (dx * dx + dz * dz > 0.3) continue;
      const d = toward(n, G, o.pos);
      if (d < 0.44 && d > 1e-3 && Math.abs(rel[1]) < 1.2) {
        const k = (-(0.44 - d) / d) * Math.min(1, dt * 6) * (o.v > 0 ? 0.6 : 1);
        shift(n, G, rel[0] * k, rel[2] * k);
      }
    }
  if (nav) {
    nav.local(n.pos, A1);
    if (!nav.free(A1[0], A1[1])) {
      nav.local({ x: ox, z: oz }, A0);
      if (nav.free(A0[0], A0[1])) {
        // an der Wand entlang rutschen
        const w = nav.free(A1[0], A0[1]) ? [A1[0], A0[1]] : nav.free(A0[0], A1[1]) ? [A0[0], A1[1]] : A0,
          q = nav.world(w[0], w[1], oy);
        n.pos.x = q.x;
        n.pos.z = q.z;
        n.v = Math.min(n.v, Math.hypot(w[0] - A0[0], w[1] - A0[1]) / Math.max(dt, 1e-3) + 0.25); // nicht auf der Stelle weiterlaufen
      }
    }
  }
  if (G.floor) {
    const y = G.floor(n.pos);
    if (y == null) {
      n.pos.x = ox;
      n.pos.y = oy;
      n.pos.z = oz;
    } else settleY(n, G, y, dt);
  }
}

/* Einem Weg folgen: pts = Welt-Punkte, i = nächster Punkt. Gibt true zurück, wenn er erreicht ist.
   last: dort bleibt sie stehen (abbremsen, genau hinstellen) */
export function follow(n, G, dt, pts, i, pace, last) {
  const t = pts[i],
    d = toward(n, G, t);
  let x = rel[0],
    z = rel[2],
    ok = !last && d < 0.7 && pts.length > 1;
  const q = ok && pts[(i + (n.dir ?? 1) + pts.length) % pts.length];
  if (ok && G.nav) {
    // Ecke nur abkürzen, wenn von hier aus nichts im Weg ist
    G.nav.local(n.pos, A0);
    G.nav.local(q, A1);
    ok = G.nav.clear(A0[0], A0[1], A1[0], A1[1]);
  }
  if (ok) {
    // Kurve weich nehmen: schon ein Stück zum übernächsten Punkt schauen
    const e = toward(n, G, q),
      k = e > 0.01 ? (0.7 - d) / Math.max(e, 0.7) : 0;
    x += (rel[0] - x) * k;
    z += (rel[2] - z) * k;
  } else if (n.lane && d > 1.4) {
    // jede Person geht etwas versetzt, eher rechts
    const k = (n.lane * Math.min(1, (d - 1.4) / 1.5)) / d,
      sx = -z * k,
      sz = x * k;
    let wide = true;
    if (G.nav) {
      const [A, , C] = G.B;
      G.nav.local(
        {
          x: n.pos.x + ((A[0] * (x + sx) + C[0] * (z + sz)) / d) * 0.9 + A[0] * sx + C[0] * sz,
          z: n.pos.z + ((A[2] * (x + sx) + C[2] * (z + sz)) / d) * 0.9 + A[2] * sx + C[2] * sz,
        },
        L,
      );
      wide = G.nav.room(L[0], L[1]) > 0.5;
    }
    if (wide) {
      x += sx;
      z += sz;
    }
  }
  if (last) pace = Math.min(pace, 0.22 + d * 1.5);
  if (d > 0.04) steer(n, G, dt, Math.atan2(x, z), pace);
  return d < (last ? 0.1 : ok ? 0.4 : 0.14);
}

/* Kopflos in Richtung a.yaw rennen; an Wänden wechselt die Richtung. a = Handlung (Zeit dt, a.way zählt die Strecke) */
export function dash(n, G, a, pace) {
  a.way ??= 0;
  a.jam ??= 0;
  n.v += clamp(pace - n.v, -8 * a.dt, 7 * a.dt);
  turn(n, a.yaw, a.dt, 8);
  const o = { ...n.pos };
  advance(n, G, a.dt);
  G.collide?.(n.pos);
  const y = G.floor ? G.floor(n.pos) : 0;
  if (y == null) Object.assign(n.pos, o);
  else settleY(n, G, y, a.dt);
  const w = Math.hypot(n.pos.x - o.x, n.pos.z - o.z);
  a.way += w;
  a.jam = w < n.v * a.dt * 0.55 ? a.jam + a.dt : Math.max(0, a.jam - a.dt);
  if (a.jam > 0.18) {
    a.jam = 0;
    a.yaw += (n.h(24 + Math.floor(a.t * 7)) > 0.5 ? 1 : -1) * 1.15;
  }
}

/* Neben (oder hinter) jemandem hergehen: side = +1 links, −1 rechts von ihm */
const spot = { x: 0, y: 0, z: 0 };
export function escort(n, G, dt, boss, side, gap = 0.74) {
  const s = Math.sin(boss.yaw),
    c = Math.cos(boss.yaw),
    [A, , C] = G.B,
    put = (left, fwd) => {
      const x = c * left + s * fwd,
        z = -s * left + c * fwd;
      spot.x = boss.pos.x + A[0] * x + C[0] * z;
      spot.y = boss.pos.y + A[1] * x + C[1] * z;
      spot.z = boss.pos.z + A[2] * x + C[2] * z;
    };
  put(side * gap, boss.v * 0.25);
  if (G.nav) {
    G.nav.local(spot, L);
    if (G.nav.room(L[0], L[1]) < 0.35) put(side * 0.2, -0.95); // eng: hintereinander
  }
  const d = toward(n, G, spot),
    x = rel[0],
    z = rel[2],
    ahead = x * s + z * c; // wie weit der Platz in Gehrichtung voraus ist
  if (d < 0.3 && boss.v < 0.1) {
    brake(n, G, dt);
    return d;
  }
  // Ziel etwas voraus, damit beide in dieselbe Richtung schauen
  const lead = 0.7 + boss.v * 0.7,
    pace = boss.v < 0.1 ? Math.min(1.3, 0.2 + d * 1.5) : clamp(boss.v + ahead * 1.3, 0.15, 1.75);
  if (boss.v < 0.1) steer(n, G, dt, Math.atan2(x, z), pace);
  else steer(n, G, dt, Math.atan2(x + s * lead, z + c * lead), pace);
  return d;
}
