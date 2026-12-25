/* Durchgangsverkehr (Prompt 21): Flüge, die mit keinem Hafen zu tun haben – Überflüge am Himmel, Starts in den Orbit,
   Konvois, Streifen, tiefe Gleiter über dem Land und Schiffe, die im Orbit vorbeiziehen oder warten. Sie entstehen rund um den
   Spieler am Rand der Sichtweite (dort sind sie nur ein Lichtpunkt) und verschwinden dort wieder.
   Im Orbit fliegt man viele Kilometer in der Sekunde; der Verkehr ringsum zieht darum mit (drift, siehe traffic.js) und bewegt
   sich nur mit seinem eigenen Tempo gegenüber dem Spieler. */
import { mixSeed } from '../core/rng.js';
import { shipOf, pickWeighted } from './fleet.js';
import { flight, places } from './ports.js';
import { P, add, mul, dot, norm, cross, len, frame, Path, jumpOut, ZERO } from './path.js';

export const SPEED = { jaeger: 215, shuttle: 135, polizei: 175, frachter: 78, jacht: 105, bergbau: 88, gleiter: 48, lastgleiter: 34 };
const SKY = [['shuttle', 5], ['jaeger', 2], ['polizei', 1.2], ['frachter', 1.7], ['jacht', 1.1], ['bergbau', 0.9]];
const WEDGE = [ZERO, P(17, -1, 13), P(-17, -1, 13), P(34, -2, 26), P(-34, -2, 26)];

/* Begleiter in Keilform */
function wing(seed, type, n, k = 1) { return WEDGE.slice(0, n).map((o, i) => ({ ship: shipOf(mixSeed(seed, i), type), o: mul(o, k) })); }
/* Wer fliegt: einzeln, als Rotte oder als Konvoi mit Begleitschutz */
function crew(seed, r, kinds) {
  const type = pickWeighted(r, kinds), q = r();
  if (type === 'jaeger' && q < 0.6) return wing(seed, type, q < 0.2 ? 5 : q < 0.42 ? 3 : 2);
  if (type === 'polizei' && q < 0.55) return wing(seed, type, 2);
  if (type === 'frachter' && q < 0.4) return [...wing(seed, type, 1), { ship: shipOf(mixSeed(seed, 9), 'jaeger'), o: P(38, 4, -6) }, { ship: shipOf(mixSeed(seed, 10), 'jaeger'), o: P(-38, 4, -6) }];
  if (type === 'jacht' && q < 0.3) return [...wing(seed, type, 1), { ship: shipOf(mixSeed(seed, 9), 'polizei'), o: P(26, 3, 10) }];
  return wing(seed, type, 1);
}

/* Punkt auf der Planetenkugel: von „oben“ u aus s Meter in Richtung d, Höhe h über dem Radius */
const onBall = (w, u, d, s, h) => { const R = w.R + h, a = s / R; return add(w.c, add(mul(u, Math.cos(a)), d, Math.sin(a)), R); };
/* Bahn so weit heben, dass sie überall mindestens h über dem Gelände bleibt */
function clearGround(w, pts, h) {
  let lift = 0;
  for (let i = 0; i < pts.length; i++) for (const k of i + 1 < pts.length ? [0, 0.12, 0.25, 0.37, 0.5, 0.62, 0.75, 0.87] : [0]) { const p = k ? add(mul(pts[i], 1 - k), pts[i + 1], k) : pts[i]; lift = Math.max(lift, h - w.terrain.altitude(p)); }
  if (lift > 0) for (let i = 0; i < pts.length; i++) { const u = norm(P(pts[i].x - w.c.x, pts[i].y - w.c.y, pts[i].z - w.c.z)); pts[i] = add(pts[i], u, lift); }
  return pts;
}

/* Flug am Himmel über dem Land. o = { focus, vel, up } */
export function skyFlight(w, r, T, o) {
  const seed = mixSeed(w.seed, Math.floor(r() * 1e9)), u = o.up, [e, f] = frame(u), a = r() * 6.283, d = add(mul(e, Math.cos(a)), f, Math.sin(a)), side = cross(u, d), q = r();
  const ships = crew(seed, r, SKY), type = ships[0].ship.type, sp = SPEED[type] * (0.85 + 0.3 * r()), base = w.terrain.altitude(o.focus), g = len(P(o.focus.x - w.c.x, o.focus.y - w.c.y, o.focus.z - w.c.z)) - w.R - base;   // Höhe des Bodens hier
  const ahead = add(o.focus, o.vel, 6), n = norm(P(ahead.x - w.c.x, ahead.y - w.c.y, ahead.z - w.c.z)), near = r() < 0.55, b = (r() < 0.5 ? -1 : 1) * (near ? 60 + 520 * r() : 700 + 2600 * r());
  const mid = norm(add(n, side, b / w.R)), dir = norm(add(d, mid, -dot(d, mid)));
  const H = g + (near ? 170 + 520 * r() : 600 + 3400 * r() * r()) * (type === 'frachter' ? 1.4 : 1);
  if (q < 0.24) {                                        // Start in den Orbit (oder Landung): schräg hinauf und davon
    const to = places(w, r, mid, 0.42), start = onBall(w, mid, dir, -9000, H * 0.5 + 120), [s0, s1] = clearGround(w, [start, onBall(w, mid, dir, -2500, H)], 130);
    const p = new Path(s0, mul(dir, sp), T).to(s1, mul(dir, sp * 1.1), { tag: 'reise' }).to(onBall(w, mid, dir, 900, H + 700), mul(norm(add(dir, to.d, 0.8)), sp * 1.6), { tag: 'steigen' });
    return flight({ path: jumpOut(p, to.d, 9000, 700), ships, from: w.body.name, to: to.name, kind: 'start' });
  }
  const pts = clearGround(w, [-10500, -5200, -1500, 1500, 5200, 10500].map((s) => onBall(w, mid, dir, s, H)), type === 'frachter' ? 170 : 110), p = new Path(pts[0], mul(dir, sp), T);
  for (let i = 1; i < pts.length; i++) { const t = norm(add(pts[Math.min(i + 1, pts.length - 1)], pts[i - 1], -1)); p.to(pts[i], mul(t, sp), { tag: 'reise', slack: 1 }); }
  const c = w.body.cities || [], A = c.length ? r.pick(c) : w.body.name, B = r() < 0.5 || c.length < 2 ? places(w, r, mid, 0).name : r.pick(c.filter((x) => x !== A));
  return flight({ path: p, ships, from: A, to: B, kind: 'reise', siren: type === 'polizei' && r() < 0.35 });
}

/* Gleiter dicht über dem Land: folgt Hügeln und weicht Wasser nicht aus (er schwebt) */
export function gliderFlight(w, r, T, o) {
  const seed = mixSeed(w.seed, Math.floor(r() * 1e9)), u = o.up, [e, f] = frame(u), a = r() * 6.283, d = add(mul(e, Math.cos(a)), f, Math.sin(a)), side = cross(u, d), type = r() < 0.8 ? 'gleiter' : 'lastgleiter', sp = SPEED[type] * (0.85 + 0.35 * r());
  const b = (r() < 0.5 ? -1 : 1) * (45 + 330 * r()), bend = (r() - 0.5) * 500, h = 24 + 16 * r(), N = 18, L = 1500, pts = [];
  const n = norm(add(P(o.focus.x - w.c.x, o.focus.y - w.c.y, o.focus.z - w.c.z), o.vel, 4));
  for (let i = 0; i <= N; i++) { const s = -L + 2 * L * i / N, m = norm(add(add(n, d, s / w.R), side, (b + bend * (s / L) ** 2) / w.R)), q = onBall(w, m, d, 0, 0); pts.push(add(q, m, h - w.terrain.altitude(q))); }
  // Kuppen abrunden: nie tiefer als die Nachbarn verlangen
  for (let k = 0; k < 2; k++) for (let i = 1; i < N; i++) { const m = norm(P(pts[i].x - w.c.x, pts[i].y - w.c.y, pts[i].z - w.c.z)), y = (q) => len(P(q.x - w.c.x, q.y - w.c.y, q.z - w.c.z)), want = (y(pts[i - 1]) + y(pts[i + 1])) / 2, dy = want - y(pts[i]); if (dy > 0) pts[i] = add(pts[i], m, dy * 0.7); }
  const tan = (i) => norm(add(pts[Math.min(N, i + 1)], pts[Math.max(0, i - 1)], -1)), p = new Path(pts[0], mul(tan(0), sp), T);
  for (let i = 1; i <= N; i++) p.to(pts[i], mul(tan(i), sp), { tag: 'reise', slack: 1.01 });
  const two = r() < 0.3, c = w.body.cities || [];
  return flight({ path: p, ships: [{ ship: shipOf(seed, type) }, ...(two ? [{ ship: shipOf(mixSeed(seed, 1), 'gleiter'), o: P(-6, 0.5, 16) }] : [])], from: c[0] || w.body.name, to: c.length ? r.pick(c) : w.body.name, kind: 'gleiter' });
}

/* Schiffe im freien Raum, gerechnet im Rahmen, der mit dem Spieler zieht (Ort 0 = Mitte dieses Rahmens) */
export function spaceFlight(w, r, T, o) {
  const seed = mixSeed(w.seed, Math.floor(r() * 1e9)), u = o.up, fwd = len(o.vel) > 60 ? norm(o.vel) : null, [e0, f0] = frame(u), a = r() * 6.283, e = fwd || add(mul(e0, Math.cos(a)), f0, Math.sin(a)), q = r();
  const s = norm(cross(u, e)), v = cross(e, s), ships = crew(seed, r, SKY), type = ships[0].ship.type, sp = SPEED[type] * (1 + 0.7 * r());
  const side = r() < 0.5 ? -1 : 1, b = (r() < 0.5 ? 110 + 320 * r() : 500 + 1900 * r()) + (o.keep || 0), h = (r() - 0.45) * b * 0.8 + (o.keep ? 140 : 0), near = add(mul(s, side * b), v, h), to = places(w, r, u, -0.1), from = places(w, r, u, -0.1);
  if (q < 0.3) {                                         // wartet: liegt still und dreht sich langsam, dann springt es davon
    const W = add(near, e, fwd ? 900 + 1500 * r() : (r() - 0.5) * 1600), face = norm(add(e, s, r() - 0.5)), p = new Path(add(W, face, -5200), mul(face, 420), T).to(W, ZERO, { tag: 'anflug', face }).to(add(W, face, 20), mul(face, 0.3), { tag: 'warten', speed: 0.22, face, slack: 1 }).to(add(W, face, 260), mul(face, 60), { tag: 'weg' });
    return flight({ path: jumpOut(p, to.d), ships, from: from.name, to: to.name, kind: 'warten' });
  }
  if (q < 0.5) {                                         // kommt aus dem Sprung, zieht vorbei, springt wieder
    const p0 = add(near, e, side * 700), dir = norm(add(mul(e, -side), v, 0.15 * (r() - 0.5))), p = new Path(add(p0, dir, -5200), mul(dir, sp * 2), T).to(p0, mul(dir, sp), { tag: 'reise' }).to(add(p0, dir, 1900), mul(dir, sp * 1.1), { tag: 'reise' });
    return flight({ path: jumpOut(p, to.d), ships, from: from.name, to: to.name, kind: 'durchreise' });
  }
  const dir = norm(add(add(mul(e, r() < 0.6 ? -1 : 1), s, (r() - 0.5) * 1.1), v, (r() - 0.5) * 0.3)), L = 7000, n = add(near, dir, -dot(near, dir));
  return flight({ path: new Path(add(n, dir, -L), mul(dir, sp), T).to(n, mul(dir, sp), { tag: 'reise', slack: 1 }).to(add(n, dir, L), mul(dir, sp), { tag: 'reise', slack: 1 }), ships, from: from.name, to: to.name, kind: 'reise', siren: type === 'polizei' && r() < 0.3 });
}
