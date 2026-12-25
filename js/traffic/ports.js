/* Häfen (Prompt 21): Jeder Hafen hat Liegeplätze (slots) mit einem festen Fahrplan. Für Platz und Umlauf n stehen Schiff,
   Herkunft, Ziel und Flugbahn aus dem Seed fest; was gerade geschieht, ergibt sich allein aus der Uhrzeit. Ausser Sicht muss
   darum nichts simuliert werden.
   Häfen heute: Frachtdeck der Raumstationen (js/models/trafficdeck.js) und Landefeld der Aussenposten. Städte (Prompt 25)
   melden sich genauso an: createPort({ … slots }) – mehr braucht es nicht. */
import { rng, mixSeed, hashSeed } from '../core/rng.js';
import { SHIPS } from '../models/ships/index.js';
import { TRAFFIC } from '../models/trafficdeck.js';
import { shipOf, pickWeighted } from './fleet.js';
import { P, add, sub, mul, dot, norm, Path, jumpIn, jumpOut, ZERO } from './path.js';

/* Ein Flug: path + Schiffe (off = Platz in der Formation: rechts, oben, hinten) */
export const flight = (o) => ({ ships: [], off: 0, lag: 0, from: '', to: '', kind: 'flug', ...o, t0: o.path.t0, t1: o.path.end });

/* Ferne Ziele: Richtung am Himmel, nie durch den Boden (low = kleinste erlaubte Höhe über dem Horizont, als Sinus) */
export function places(w, r, up, low) {
  const list = w.bodies.filter((b) => b.name !== w.body.name), b = list.length ? r.pick(list) : null, away = b && w.dirTo(b.name);
  let d = away || norm(P(r() - 0.5, r() * 0.6, r() - 0.5));
  const k = dot(d, up); if (k < low) d = norm(add(d, up, low - k + 0.04));
  return { name: b ? (b.stations?.length && r() < 0.5 ? b.stations[0].name : b.name) : 'weit draussen', d };
}
/* Hinunter zum Planeten (Stadtnamen gibt es schon, die Städte selbst kommen mit Prompt 25) */
function ground(w, r, up, e, f) {
  const a = r() * 6.283, h = add(mul(e, Math.cos(a)), f, Math.sin(a)), c = w.body.cities || [];
  return { name: c.length ? r.pick(c) : w.body.name, d: norm(add(h, up, -0.5)), ground: true };
}
/* Kurs d von p aus so weit drehen, dass er mindestens m Meter an der Mitte c des Hafens vorbeiführt */
function around(p, d, c, m = 280) {
  const v = sub(c, p), s = dot(v, d); if (s <= 0) return d;
  const q = add(v, d, -s), l = Math.hypot(q.x, q.y, q.z); if (l >= m) return d;
  return norm(add(d, l > 5 ? mul(q, -1 / l) : P(0, 1, 0), (m - l) / Math.max(s, 60)));
}
const inbound = (g, from, t) => (from.ground ? new Path(add(g, from.d, 60000), mul(from.d, -2600), t).to(add(g, from.d, 4200), mul(from.d, -420), { tag: 'anflug' }) : jumpIn(g, from.d, t));
const outbound = (p, to) => (to.ground ? p.to(add(p.p, to.d, 5200), mul(to.d, 480), { tag: 'weg' }).to(add(p.p, to.d, 60000), mul(to.d, 2600), { tag: 'weg' }) : jumpOut(p, to.d));

/* Hafen mit Fahrplan. slot = { key, period, phase, make(n, t0, r) → Flug oder null } */
export function createPort(o) {
  const cache = new Map();
  /* Flug n des Platzes s: einmal aus dem Seed gebaut, dann gemerkt */
  function one(s, n) {
    const key = s.key + ':' + n; let f = cache.get(key);
    if (f === undefined) { const r = rng(mixSeed(o.seed, hashSeed(s.key), n)); f = s.make(n, s.phase + n * s.period + r() * 9, r) || null; if (f) { f.key = o.id + '/' + key; f.slot = s; f.port = o; } cache.set(key, f); }
    return f;
  }
  /* Ein Umlauf kann in den nächsten hineinreichen (das eine Schiff fliegt weg, das andere kommt schon) */
  const inside = (s, now, out) => { const T = now - (s.hold || 0), n0 = Math.floor((T - s.phase) / s.period); for (const n of [n0 - 1, n0]) { const f = one(s, n); if (f && !f.gone && T >= f.t0 && T < f.t1 + f.lag) out.push(f); } return out; };
  return {
    ...o,
    /* Verspätung eines Platzes (js/traffic/traffic.js): Dann rückt sein ganzer Fahrplan nach. Flüge, die zur Zeit T unterwegs sind oder am Platz stehen */
    at(T, out) {
      for (const s of o.slots) inside(s, T, out);
      if (cache.size > o.slots.length * 5) for (const k of cache.keys()) { const n = +k.slice(k.lastIndexOf(':') + 1), s = o.slots.find((x) => k.startsWith(x.key + ':')); if (n < Math.floor((T - (s.hold || 0) - s.phase) / s.period) - 1) cache.delete(k); }
      return out;
    },
    /* Flüge eines Platzes zur Zeit T; land und leave gelten in dessen eigener Zeit (T − hold) */
    slot: (key) => o.slots.find((s) => s.key === key),
    slotAt: (s, T) => inside(s, T, []),
    clear() { cache.clear(); for (const s of o.slots) s.hold = 0; },
  };
}

/* Schiff eines Stammgasts: Jeder Platz wird reihum von einer Handvoll Schiffe angeflogen */
const guest = (seed, key, r, kinds) => { const type = pickWeighted(r, kinds); return shipOf(mixSeed(seed, hashSeed(key + type), r.int(0, 5)), type); };

/* ---------- Raumstation ---------- */
export function stationPort(st, seed, w) {
  const c = st.local(0, 0, 0), dir = (x, z) => norm(sub(st.local(x, 0, z), c)), e = dir(1, 0), f = dir(0, 1), up = P(0, 1, 0), at = st.local, orbital = st.def.altKm > 100, low = orbital ? -0.18 : 0.06, id = 'st:' + st.def.name;
  const busy = w.busy, slots = [];
  const past = (o, p) => ({ ...o, d: around(p, o.d, c) }), target = (r, k = 0.3) => (orbital && r() < k ? ground(w, r, up, e, f) : places(w, r, up, low));

  // Drei Landefelder: anfliegen, manchmal in der Warteschleife kreisen, senkrecht aufsetzen, stehen, abheben, drehen, weg
  TRAFFIC.pads.forEach((pd, i) => {
    const period = 205 + i * 23;
    slots.push({
      key: 'feld' + i, pad: i, period, phase: i * 71 + (seed % 60),
      make(n, t0, r) {
        const ship = guest(seed, 'feld' + i, r, [['shuttle', 5], ['jaeger', 2.2], ['bergbau', 1.6], ['polizei', 1.1]]), S = SHIPS[ship.type], L = at(pd.x, S.foot, pd.z), back = mul(e, -1);
        const from = target(r), to = target(r), A = add(add(add(L, e, 380), up, 72 + i * 24), f, (i - 1) * 90), G = add(add(add(L, e, 74), up, 19), f, (i - 1) * 12), H = add(L, up, 11);
        const p = inbound(A, past(from, A), t0);
        if (r() < 0.4) { const k = i - 1 || 1, R = 95; p.to(A, mul(e, -30), { tag: 'anflug' }).circle(add(A, f, k * R), R, mul(f, -k), back, 0, 30, (1 + Math.round(r() * 2)) * 6.2831853 * R / 30, 'warten'); p.p = A; } else p.to(A, mul(norm(sub(G, A)), 52), { tag: 'anflug' });
        p.to(G, mul(e, -13), { tag: 'landen' }).to(H, ZERO, { tag: 'landen', face: back }).to(L, ZERO, { tag: 'aufsetzen', speed: 1.9, face: back });
        const land = p.end, leave = Math.max(land + 34, t0 + period - 24 - r() * 12);
        p.wait(leave - land, 'steht', back);
        const dh0 = P(to.d.x, 0, to.d.z), dh = dot(dh0, e) > -0.1 * Math.hypot(dh0.x, dh0.z) ? norm(dh0) : norm(add(e, f, dot(dh0, f) > 0 ? 0.8 : -0.8));
        p.to(add(L, up, 15), ZERO, { tag: 'abheben', speed: 2.6, face: back }).wait(2.4, 'drehen', dh).to(add(add(L, up, 40), dh, 95), add(mul(dh, 34), up, 9), { tag: 'weg' });
        return flight({ path: outbound(p, past(to, p.p)), ships: [{ ship }], from: from.name, to: to.name, land, leave, pad: L, up, kind: 'hafen' });
      },
    });
  });

  // Andockarm: ein Frachter legt längsseits an und wird entladen
  slots.push({
    key: 'arm', period: 560, phase: -230 - (seed % 40),
    make(n, t0, r) {
      const ship = guest(seed, 'arm', r, [['frachter', 1]]), a = TRAFFIC.arm, L = at(a.x, a.y, a.z), fwd = mul(f, -1), from = target(r, 0.15), to = target(r, 0.15);
      const A = add(add(add(L, f, 820), up, 95), e, -70), G = add(add(add(L, f, 150), up, 9), e, -13);
      const p = inbound(A, past(from, A), t0).to(A, mul(norm(sub(G, A)), 44), { tag: 'anflug' }).to(G, mul(fwd, 9), { tag: 'landen' }).to(L, ZERO, { tag: 'aufsetzen', face: fwd });
      const land = p.end, leave = t0 + 560 - 60;
      p.wait(leave - land, 'steht', fwd).to(add(add(L, e, -24), up, 13), ZERO, { tag: 'abheben', speed: 3, face: fwd }).to(add(add(add(L, e, -34), up, 26), f, -190), mul(fwd, 24), { tag: 'weg' });
      return flight({ path: outbound(p, past(to, p.p)), ships: [{ ship }], from: from.name, to: to.name, land, leave, pad: L, up, kind: 'hafen', big: true });
    },
  });
  // Zwei Lastengleiter pendeln zwischen Frachter und Frachtdeck; ohne Frachter schweben sie an ihrem Platz
  for (const s of [-1, 1]) slots.push({
    key: 'last' + s, period: 104, phase: s * 26,
    make(n) {
      const t0 = 104 * n + s * 26, ship = shipOf(mixSeed(seed, 31, s), 'lastgleiter'), a = TRAFFIC.arm, S = at(40, 0.4, s * 29.8), F = at(a.x, a.y + 5.1, a.z + s * 6.9), dockS = port.slot('arm'), now = t0 + (this.hold || 0), dockT = now - (dockS.hold || 0), arm = port.slotAt(dockS, now).find((x) => dockT >= x.land && dockT + 100 < x.leave);
      const face = mul(e, -1), p = new Path(S, ZERO, t0);
      if (!arm) p.wait(104, 'parkt', face);
      else p.wait(6, 'parkt', face).to(add(add(S, up, 15), e, -14), mul(e, -9), { tag: 'pendeln' }).to(add(add(F, up, 9), e, 12), mul(e, -7), { tag: 'pendeln' }).to(F, ZERO, { tag: 'pendeln', face }).wait(9, 'laden', face).to(add(add(F, up, 8), e, 8), mul(e, 7), { tag: 'pendeln' }).to(add(add(S, up, 14), e, -16), mul(e, 9), { tag: 'pendeln' }).to(S, ZERO, { tag: 'pendeln', face: e }).wait(Math.max(0.5, t0 + 104 - p.end), 'parkt', face);
      const fl = flight({ path: p, ships: [{ ship }], from: st.def.name, to: st.def.name, up, kind: 'lader' }); fl.t1 = t0 + 104; return fl;
    },
  });
  // Reede: Schiffe warten antriebslos auf einen Platz
  const spots = [at(330, 46, -260), at(-280, 70, 330), at(210, -58, 420), at(-460, 24, -190)].slice(0, 2 + Math.round(2 * busy));
  spots.forEach((W, i) => slots.push({
    key: 'reede' + i, period: 380 + i * 47, phase: -i * 97 - (seed % 80),
    make(n, t0, r) {
      const lead = guest(seed, 'reede' + i, r, i % 2 ? [['jacht', 3], ['frachter', 2], ['bergbau', 1]] : [['frachter', 3], ['shuttle', 2], ['jacht', 1], ['jaeger', 1]]), from = target(r, 0.2), to = target(r, 0.35), a = r() * 6.283, h = add(mul(e, Math.cos(a)), f, Math.sin(a)), o = norm(sub(P(W.x, c.y, W.z), c)), face = norm(add(h, o, 0.5 - Math.min(0, dot(h, o)) * 1.6)), B = add(W, face, -160);   // vom Hafen weg gedreht
      const p = inbound(B, past(from, B), t0).to(add(W, face, -160), mul(face, 24), { tag: 'anflug' }).to(W, ZERO, { tag: 'anflug', face });
      p.to(add(W, face, 26), mul(face, 0.2), { tag: 'warten', speed: 26 / Math.max(120, t0 + 380 + i * 47 - 45 - p.end), slack: 1, face }).to(add(W, face, 190), mul(face, 30), { tag: 'weg' });
      const ships = [{ ship: lead }]; if (lead.type === 'jaeger') ships.push({ ship: shipOf(mixSeed(seed, 77, i, n), 'jaeger'), o: P(17, 1, 11) });
      return flight({ path: outbound(p, past(to, p.p)), ships, from: from.name, to: to.name, up, kind: 'reede' });
    },
  }));
  // Streife: zwei oder drei Schiffe der Space Police umrunden die Station in Formation
  slots.push({
    key: 'streife', period: 290, phase: 40 + (seed % 90),
    make(n, t0, r) {
      const R = 640 + r() * 140, h = 38 + r() * 60, s = r() < 0.5 ? -1 : 1, C = add(c, up, h), from = places(w, r, up, low), to = places(w, r, up, low), a0 = r() * 6.283, sp = 46, ff = mul(f, s), a1 = a0 + sp / R * 165;
      const pt = (a, k = 1) => add(add(C, e, Math.cos(a) * R * k), ff, Math.sin(a) * R * k), tan = (a) => add(mul(e, -Math.sin(a)), ff, Math.cos(a));
      const B = add(pt(a0), tan(a0), -500), p = inbound(B, past(from, B), t0).to(pt(a0), mul(tan(a0), sp), { tag: 'streife' }).circle(C, R, e, ff, a0, sp, 165, 'streife').to(add(pt(a1), tan(a1), 420), mul(tan(a1), 90), { tag: 'weg' });
      const ships = [0, 1, 2].slice(0, r() < 0.5 ? 2 : 3).map((k) => ({ ship: shipOf(mixSeed(seed, 501, k), 'polizei'), o: k ? P(k === 1 ? 15 : -15, 1.5, 13) : ZERO }));
      return flight({ path: outbound(p, past(to, p.p)), ships, from: from.name, to: to.name, up, kind: 'streife', siren: r() < 0.3 });
    },
  });
  const port = createPort({ id, name: st.def.name, seed, center: c, up, e, f, range: 160000, slots, station: st });
  return port;
}

/* ---------- Aussenposten ---------- */
export function outpostPort(o, seed, w, mining) {
  const pd = o.pad, c = P(pd.x, pd.top, pd.z), up = P(0, 1, 0), slots = [], a = (seed % 628) / 100, e = P(Math.cos(a), 0, Math.sin(a)), f = P(-e.z, 0, e.x);
  const H = (x, z) => w.terrain.heightAt(x, z);
  // Landefeld: Shuttles und Bergbauschiffe kommen vorbei, wenn es frei ist
  slots.push({
    key: 'feld', pad: 0, period: 236, phase: seed % 100,
    make(n, t0, r) {
      const ship = guest(seed, 'feld', r, mining ? [['bergbau', 3], ['shuttle', 2]] : [['shuttle', 4], ['jaeger', 1]]), S = SHIPS[ship.type], L = add(c, up, S.foot), from = places(w, r, up, 0.25), to = places(w, r, up, 0.25);
      const q = norm(P(from.d.x, 0, from.d.z)), back = mul(q, -1), A = add(add(L, q, 420), up, 150), G = add(add(L, q, 80), up, 34), dh = norm(P(to.d.x, 0, to.d.z));
      const p = jumpIn(A, from.d, t0, 4200, 420).to(A, mul(norm(sub(G, A)), 44), { tag: 'anflug' }).to(G, mul(q, -12), { tag: 'landen' }).to(add(L, up, 14), ZERO, { tag: 'landen', face: back }).to(L, ZERO, { tag: 'aufsetzen', speed: 1.9, face: back });
      const land = p.end, leave = Math.max(land + 40, t0 + 236 - 40 - r() * 30);
      p.wait(leave - land, 'steht', back).to(add(L, up, 20), ZERO, { tag: 'abheben', speed: 3, face: back }).wait(2.2, 'drehen', dh).to(add(add(L, up, 70), dh, 110), add(mul(dh, 36), up, 14), { tag: 'weg' });
      return flight({ path: jumpOut(p, to.d), ships: [{ ship }], from: from.name, to: to.name, land, leave, pad: L, up, kind: 'hafen', shy: true });
    },
  });
  // Bergbauschiffe schweben über dem Gestein und schneiden Erz heraus
  if (mining) for (let i = 0; i < 2; i++) slots.push({
    key: 'erz' + i, period: 310 + i * 60, phase: -i * 140 - (seed % 70),
    make(n, t0, r) {
      const ship = guest(seed, 'erz' + i, r, [['bergbau', 1]]), b = a + 2 + i * 2.1 + r() * 0.7, R = 95 + r() * 120, x = c.x + Math.cos(b) * R, z = c.z + Math.sin(b) * R, W = P(x, H(x, z) + 13, z), from = places(w, r, up, 0.3), to = places(w, r, up, 0.3), face = norm(P(from.d.x, 0, from.d.z)), back = mul(face, -1);
      const p = jumpIn(add(add(W, face, 300), up, 120), from.d, t0, 4200, 380).to(add(add(W, face, 60), up, 26), mul(face, -10), { tag: 'anflug' }).to(W, ZERO, { tag: 'landen', face: back });
      for (let k = 0; k < 3; k++) { const wx = W.x + (r() - 0.5) * 26, wz = W.z + (r() - 0.5) * 26; p.wait(46, 'bohren', back).to(P(wx, H(wx, wz) + 13, wz), ZERO, { speed: 3, tag: 'landen', face: back }); }
      p.wait(30, 'bohren', back).to(add(W, up, 40), mul(up, 5), { tag: 'abheben', face: back, speed: 6 }).to(add(add(W, up, 110), norm(P(to.d.x, 0, to.d.z)), 160), mul(to.d, 45), { tag: 'weg' });
      return flight({ path: jumpOut(p, to.d), ships: [{ ship }], from: from.name, to: to.name, up, kind: 'bergbau' });
    },
  });
  return createPort({ id: 'ap:' + (o.name || 'Aussenposten'), name: o.name || 'Aussenposten', seed, center: c, up, e, f, range: 14000, slots, outpost: o });
}
