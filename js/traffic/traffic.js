/* Schiffsverkehr (Prompt 21): hält alle Flüge zusammen – Fahrplan der Häfen (ports.js), Durchgangsverkehr (ambient.js) –, rechnet
   für die Schiffe in Sichtweite Lage, Schräglage, Schub und Fahrwerk aus und gibt sie zum Zeichnen weiter (draw.js):
     nah → volles Modell, mittel → einfaches Modell, fern → Lichtpunkte; was weiter weg ist, steht nur im Fahrplan.
   Dazu: dem Spieler ausweichen, Zusammenstösse, feste Körper gelandeter Schiffe, Ziel für den Funk (js/player/hail.js). */
import * as THREE from 'three';
import { bus } from '../core/bus.js';
import { origin } from '../core/origin.js';
import { rng, mixSeed, hashSeed } from '../core/rng.js';
import { ATMO } from '../render/atmosphere.js';
import { SHIPS } from '../models/ships/index.js';
import { createShipDraw } from './draw.js';
import { stationPort, outpostPort, createPort } from './ports.js';
import { skyFlight, gliderFlight, spaceFlight } from './ambient.js';
import { P, add, sub, mul, dot, norm, len, dist, Path, jumpOut, lookQuat, FAST, ZERO } from './path.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/* Schub je Abschnitt der Bahn */
const THRUST = { sprung: 1.5, weg: 1, steigen: 1.15, reise: 0.55, streife: 0.5, anflug: 0.3, landen: 0.22, aufsetzen: 0.3, abheben: 0.5, drehen: 0.3, pendeln: 0.6, warten: 0.04, laden: 0.1, parkt: 0.05, bohren: 0.12, steht: 0 };
const DOWN = new Set(['landen', 'aufsetzen', 'steht', 'abheben']);      // Fahrwerk draussen
const JUMPCOL = new THREE.Color(0.62, 0.8, 1), BEAM = new THREE.Color(1, 0.62, 0.2), trailCol = new THREE.Color();
const SPACE = 16000;                                                     // ab dieser Höhe (m) zieht der Verkehr mit dem Spieler mit

export function createTraffic(scene, renderer, camera) {
  const draw = createShipDraw(scene, renderer), frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere(), one = new THREE.Vector3(1, 1, 1);
  const q1 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  let w = null, ports = [], T = 0, wall = 0, ambient = [], count = 0, spawnT = 0, first = true, list = [], warmT = 0, cpu = 0, siren = 0;
  const tp = P(), tv = P(), drift = { p: P(), v: P() }, box = [];
  let ctx = null;

  /* ---------- Welt ---------- */
  function setWorld(o) {
    clear();
    const b = o.body || {}, st = o.stations || [];
    const lived = b.inhabitants ? 0.42 + 0.14 * (b.cities?.length || 0) : 0.05;
    w = {
      seed: mixSeed(o.seed, hashSeed('verkehr')), body: b, bodies: o.bodies || [], terrain: o.terrain, R: o.terrain.radius, c: P(0, -o.terrain.radius, 0),
      busy: clamp(lived + (st.length ? 0.16 : 0)), air: o.air ?? 1,
      dirTo(name) { return o.sky.dirTo(name, v1) >= 0 ? norm(P(v1.x, v1.y, v1.z)) : null; },
    };
    T = o.time;
    ports = st.map((s) => stationPort(s, mixSeed(w.seed, hashSeed(s.def.name)), w));
    if (o.outpost) ports.push(outpostPort(o.outpost, mixSeed(w.seed, 5), w, !!o.mining));
  }
  function clear() { w = null; ports = []; ambient = []; list = []; first = true; drift.p = P(); drift.v = P(); ctx = null; draw.begin(wall, camera, 0); draw.end(); }

  /* ---------- Durchgangsverkehr nachfüllen ---------- */
  function refill(dt, c) {
    ambient = ambient.filter((f) => (f.free || T < f.t1 + f.lag) && !f.gone);
    if ((spawnT -= dt) > 0 && !first) return;
    spawnT = 0.35;
    const port = ports.find((p) => p.station && dist(p.center, c.focus) < 4000), space = c.alt > SPACE || !!port;
    const n = { sky: 0, low: 0, space: 0, gast: 0 }; for (const f of ambient) n[f.zone]++;
    const want = { sky: space ? 0 : Math.round(3 + 6 * w.busy), low: c.alt < 900 && !space && w.busy > 0.3 ? Math.round(3.4 * w.busy) : 0, space: space ? Math.round((port ? 2.5 : 4) + 5 * w.busy) : 0 };
    for (const zone of ['space', 'sky', 'low']) for (let k = n[zone]; k < want[zone]; k++) {
      const r = rng(mixSeed(w.seed, Math.floor(T), ++count)), o = { focus: c.focus, vel: c.vel, up: c.up, keep: port ? 230 : 0 }, t0 = first ? T - r() * 75 : T;
      const f = zone === 'space' ? freeFlight(r, t0, o, port) : zone === 'sky' ? skyFlight(w, r, t0, o) : gliderFlight(w, r, first ? T - r() * 40 : T, o);
      f.zone = zone; f.key = zone + count; f.up = null;
      if (zone === 'space') f.base = sub(c.focus, drift.p);
      if (T < f.t1) ambient.push(f);
      if (!first) return;
    }
    first = false;
  }

  /* Flug im freien Raum, der einer Station in der Nähe nicht zu nahe kommt */
  function freeFlight(r, t0, o, port) {
    for (let k = 0; ; k++) {
      const f = spaceFlight(w, r, t0, o); if (!port || k > 5) return f;
      let near = 1e9; for (let t = f.t0; t < f.t1; t += 0.4) { f.path.at(t, tp, tv); near = Math.min(near, Math.hypot(tp.x + o.focus.x - port.center.x, tp.y + o.focus.y - port.center.y, tp.z + o.focus.z - port.center.z)); }
      if (near > 260) return f;
    }
  }

  /* ---------- Ein Schiff ---------- */
  function upAt(p) { return norm(P(p.x - w.c.x, p.y - w.c.y, p.z - w.c.z)); }
  function make(f, i) {
    const m = f.ships[i], s = m.ship;
    return { f, i, o: m.o || ZERO, ship: s, type: s.type, S: SHIPS[s.type], hull: s.hull, trim: s.trim, tone: s.tone, p: P(), v: P(), w: P(), q: new THREE.Quaternion(), m: new THREE.Matrix4(), pos: new THREE.Vector3(), thrust: 0, gear: 0, roll: 0, siren: 0, dev: P(), push: P(), d: 1e9, tag: '', fresh: true, fwd: P(0, 0, -1) };
  }
  /* Verspätung eines Flugs: eigene und die seines Liegeplatzes (dort rückt der ganze Fahrplan nach) */
  const lagOf = (f) => f.lag + (f.slot?.hold || 0), hold = (f, s) => { if (f.slot) f.slot.hold = (f.slot.hold || 0) + s; else f.lag += s; };
  function move(a, dt, c) {
    const f = a.f, t = T - lagOf(f), free = f.free, L = a.i ? f.live[0] : a;
    let leg = null, tag, face;
    if (free) {
      if (!a.i) steer(f, a, dt, c);
      if (f.free) { const F = f.free; tag = F.tag; if (a.i) { tp.x = L.p.x - L.dev.x; tp.y = L.p.y - L.dev.y; tp.z = L.p.z - L.dev.z; } else { tp.x = F.p.x; tp.y = F.p.y; tp.z = F.p.z; } tv.x = F.v.x - drift.v.x; tv.y = F.v.y - drift.v.y; tv.z = F.v.z - drift.v.z; }
    }
    if (!f.free) {
      leg = f.path.at(T - lagOf(f), tp, tv); tag = leg.tag; face = leg.face;
      if (f.stop > 0) { const k = 1 - f.stop; tv.x *= k; tv.y *= k; tv.z *= k; }
      if (f.base) { tp.x += drift.p.x + f.base.x; tp.y += drift.p.y + f.base.y; tp.z += drift.p.z + f.base.z; }
    }
    const up = f.up || upAt(tp), sp = len(tv);
    if (f.hail && sp < 14 && c.ship && !f.pad) face = flat(sub(c.ship.wp, tp), up) || face;      // im Gespräch: Nase zur Libelle
    // Platz in der Formation (dreht mit dem Führungsschiff)
    if (a.i) { v1.set(a.o.x, a.o.y, a.o.z).applyQuaternion(L.q); const b = Math.sin(wall * 0.7 + a.i * 2.1) * 0.5; tp.x += v1.x + up.x * b; tp.y += v1.y + up.y * b; tp.z += v1.z + up.z * b; }
    // Ausweichen: weiche Verschiebung neben die Bahn
    if (!a.fresh) for (const k of ['x', 'y', 'z']) { a.dev[k] += (a.push[k] - a.dev[k]) * (1 - Math.exp(-dt * 1.6)); a.push[k] *= Math.exp(-dt * 0.35); tp[k] += a.dev[k]; }
    // Schräglage aus der Querbeschleunigung
    let bank = 0;
    if (!a.fresh && dt > 0 && sp > 10 && sp < FAST) {
      const ax = (tv.x - a.v.x) / dt, ay = (tv.y - a.v.y) / dt, az = (tv.z - a.v.z) / dt; v1.set(1, 0, 0).applyQuaternion(a.q);
      bank = -Math.atan2(ax * v1.x + ay * v1.y + az * v1.z, 11) * (a.type === 'frachter' ? 0.35 : 0.95);
    }
    a.roll += (clamp(bank, -1.15, 1.15) - a.roll) * (1 - Math.exp(-dt * 2));
    const k = smooth(4, 15, sp), h = face || a.fwd, vx = sp > 0.01 ? tv.x / sp : 0, vy = sp > 0.01 ? tv.y / sp : 0, vz = sp > 0.01 ? tv.z / sp : 0;
    const fw = norm(P(h.x * (1 - k) + vx * k, h.y * (1 - k) + vy * k, h.z * (1 - k) + vz * k)); if (len(fw) < 0.5) Object.assign(fw, a.fwd);
    let wag = 0; if (a.wag > 0) { a.wag -= dt; wag = Math.sin((2.2 - a.wag) * 7.1) * 0.42 * smooth(0, 0.5, a.wag) * smooth(2.2, 1.9, a.wag); }     // Gruss mit den Flügeln
    lookQuat(fw, up, a.roll + wag, q1);
    if (a.fresh) a.q.copy(q1); else a.q.slerp(q1, 1 - Math.exp(-dt * (a.type === 'frachter' ? 1 : 2.4)));
    if (sp > 15) { const l = dot(fw, up), u = norm(P(fw.x - up.x * l, fw.y - up.y * l, fw.z - up.z * l)); if (len(u) > 0.5) a.fwd = u; } else if (face) a.fwd = face;
    let th = THRUST[tag] ?? 0.4; if (tag === 'anflug' && sp < 12) th = 0.12;
    a.thrust += (th - a.thrust) * (a.fresh ? 1 : 1 - Math.exp(-dt * 1.8));
    const g = (DOWN.has(tag) && f.kind === 'hafen') || tag === 'parkt' || tag === 'laden' ? 1 : 0;   // Fahrwerk und Feldlampen a.gear = a.fresh ? g : clamp(a.gear + Math.sign(g - a.gear) * Math.min(Math.abs(g - a.gear), dt * 0.7));
    a.spot = f.stop || 0; a.siren = (f.siren || L.angry > 0) && a.type === 'polizei' ? 1 : 0;
    a.p.x = tp.x; a.p.y = tp.y; a.p.z = tp.z; a.v.x = tv.x; a.v.y = tv.y; a.v.z = tv.z; const m = f.base || f.free ? 1 : 0; a.w.x = tv.x + drift.v.x * m; a.w.y = tv.y + drift.v.y * m; a.w.z = tv.z + drift.v.z * m; a.speed = sp;   // v im mitziehenden Rahmen, w in der Welt
    a.tag = tag; a.up = up; a.fresh = false;
    a.d = Math.hypot(tp.x - c.eye.x, tp.y - c.eye.y, tp.z - c.eye.z);
  }

  const flat = (d, up) => { const l = dot(d, up), u = P(d.x - up.x * l, d.y - up.y * l, d.z - up.z * l), n = len(u); return n > 0.5 ? mul(u, 1 / n) : null; };

  /* ---------- Freie Steuerung (Scheinangriff, Verfolgung) ----------
     o = { speed (gegenüber dem Spieler), turn (Wendigkeit), tag, goal(ort, dt) → Zielpunkt oder null (fertig), done() } */
  function free(a, o) {
    const f = detach(a.f); f.free = { ...o, p: { ...a.p }, v: { ...a.w } }; f.live[0].dev = P(); f.live[0].push = P(); f.hail = false; f.stop = 0;
  }
  /* Aus dem Fahrplan des Hafens lösen: Der Platz wird frei, das Schiff fliegt für sich weiter */
  function detach(f) {
    if (!f.slot) return f;
    const g = { ...f, slot: null, pad: null, up: null, zone: 'gast', lag: lagOf(f), key: f.key + '*' };
    f.gone = true; for (const a of g.live) a.f = g; ambient.push(g); return g;
  }
  function steer(f, a, dt, c) {
    const F = f.free, goal = f.hail ? F.p : F.goal(F.p, dt);
    if (!goal) { f.free = null; F.done?.(); leave(f, a); return; }
    const to = sub(goal, F.p), l = len(to) || 1, sp = f.hail ? 0 : Math.min(F.speed, l * 1.2), k = 1 - Math.exp(-dt * F.turn);
    for (const x of ['x', 'y', 'z']) { F.v[x] += (c.vel[x] + to[x] / l * sp - F.v[x]) * k; F.p[x] += F.v[x] * dt; }
    const low = 14 - w.terrain.altitude(F.p); if (low > 0) F.p = add(F.p, upAt(F.p), Math.min(low, dt * 40));
  }

  /* ---------- Rücksicht auf den Spieler ---------- */
  function blocked(f, c) {
    const L = f.pad; if (!L) return false;
    const hit = (p, r, h) => p && Math.hypot(p.x - L.x, p.z - L.z) < r && Math.abs(p.y - L.y) < h;
    return hit(c.ship?.wp, 10, 13) || hit(c.foot, 6.6, 5);
  }
  /* Das Schiff bricht ab und fliegt davon (weit oben im Rahmen, der mit dem Spieler zieht) */
  function leave(g, a, dir = null, near = 5200) {
    const f = detach(g), up = a.up, d = dir || norm(add(a.fwd, up, 0.35)), e = norm(add(a.fwd, up, 0.3)), p = new Path({ ...a.p }, { ...a.v }, T);
    p.to(add(p.p, e, 190), mul(e, 62), { tag: 'weg' }); f.path = jumpOut(p, d, near, 560);
    f.base = ctx?.alt > SPACE ? mul(drift.p, -1) : null; f.zone ??= 'gast'; f.free = null; f.hail = false; f.stop = f.lag = 0; f.t0 = T; f.t1 = p.end; f.pad = null; f.up = null; a.dev = P(); a.push = P();
  }
  function manners(f, dt, c) {
    const a = f.live[0], t = T - lagOf(f);
    if (f.pad && !f.big) {
      if (f.shy && t - f.t0 < 1.5 && blocked(f, c)) { f.gone = true; return; }
      if (a.tag === 'aufsetzen' && t < f.land && f.land - t > 4.4 && blocked(f, c)) {
        hold(f, dt); f.held = (f.held || 0) + dt;
        if (f.held > 24) leave(f, a);
        else if (!f.told && c.foot && f.held > 1) { f.told = true; bus.emit('traffic:blocked', a); }
      }
      // Landefeld des Aussenpostens: Platz machen, wenn der Spieler landen will
      if (f.shy && c.flying && t > f.land + 2 && t < f.leave - 1 && dist(c.ship.wp, f.pad) < 420) f.lag -= f.leave - t;
    }
  }
  /* Kapsel gegen Punkt: kürzester Abstand der Schiffsachse zu p, Richtung in v2 */
  function axisDist(a, p, scale = 1) {
    const [h, r] = a.S.cap; v1.set(0, 0, 1).applyQuaternion(a.q);
    const dx = p.x - a.p.x, dy = p.y - a.p.y, dz = p.z - a.p.z, k = clamp(dx * v1.x + dy * v1.y + dz * v1.z, -h * scale, h * scale);
    v2.set(dx - v1.x * k, dy - v1.y * k, dz - v1.z * k); return v2.length() - r;
  }
  function dodge(a, c) {
    const s = c.ship; if (!s || a.d > 1500 || a.f.free || a.f.hail || a.tag === 'steht' || a.tag === 'aufsetzen' || a.speed > 700) return;
    const px = s.wp.x - a.p.x, py = s.wp.y - a.p.y, pz = s.wp.z - a.p.z, vx = s.vel.x - a.w.x, vy = s.vel.y - a.w.y, vz = s.vel.z - a.w.z, vv = vx * vx + vy * vy + vz * vz;
    const tc = vv > 1 ? clamp(-(px * vx + py * vy + pz * vz) / vv, 0, 4.5) : 0, mx = px + vx * tc, my = py + vy * tc, mz = pz + vz * tc, m = Math.hypot(mx, my, mz), safe = a.S.r + 15;
    if (a.d < a.S.r + 38 && vv > 500 && !(a.scare > 0)) { a.scare = 20; bus.emit('traffic:close', a); }
    if (m > safe) return;
    const k = (safe - m + 7) / Math.max(m, 0.5); let nx = -mx * k, ny = -my * k, nz = -mz * k;
    if (m < 1.5) { nx = a.up.x * safe; ny = a.up.y * safe; nz = a.up.z * safe; }
    // nicht in den Boden ausweichen
    const dn = nx * a.up.x + ny * a.up.y + nz * a.up.z; if (dn < 0) { nx -= a.up.x * dn * 1.6; ny -= a.up.y * dn * 1.6; nz -= a.up.z * dn * 1.6; }
    a.push.x = nx; a.push.y = ny; a.push.z = nz;
  }
  /* Zusammenstoss mit dem Schiff des Spielers: hinausschieben, abprallen, Schaden nach Aufprall */
  function collide(s) {
    let worst = 0;
    for (const a of list) {
      if (a.d > 400 || a.speed > 2000) continue;
      const gap = axisDist(a, s.wp) - 2.4; if (gap > 0) continue;
      const l = v2.length() || 1, nx = l > 0.01 ? v2.x / l : 0, ny = l > 0.01 ? v2.y / l : 1, nz = l > 0.01 ? v2.z / l : 0, rv = (s.vel.x - a.w.x) * nx + (s.vel.y - a.w.y) * ny + (s.vel.z - a.w.z) * nz;
      if (a.f.free) { a.f.free.p = add(a.f.free.p, P(nx, ny, nz), gap); continue; }                         // Scheinangriff: weicht immer noch knapp aus
      s.wp.x -= nx * gap; s.wp.y -= ny * gap; s.wp.z -= nz * gap;
      if (rv < 0) { const j = rv * 1.45; s.vel.x -= nx * j; s.vel.y -= ny * j; s.vel.z -= nz * j; }
      const hit = Math.max(0, -rv); if (hit > 1.5 && !(a.bump > 0)) { a.bump = 2.5; worst = Math.max(worst, hit); a.push = add(a.push, P(nx, ny, nz), -Math.min(12, 2 + hit * 0.3)); bus.emit('traffic:hit', { a, hit }); }
    }
    return worst;
  }

  /* ---------- Jedes Bild ---------- */
  function update(dt, c) {
    const t0 = performance.now(); wall += dt;
    if ((warmT -= dt) < 0 && dt > 0) { warmT = 0.3; draw.warm(); }
    if (!w) return;
    ctx = c; T += dt; c.up = upAt(c.focus);
    const sp = len(c.vel), kd = c.alt > SPACE ? smooth(250, 1400, sp) : 0, e = 1 - Math.exp(-dt * 1.4);
    for (const k of ['x', 'y', 'z']) { drift.v[k] += (c.vel[k] * kd - drift.v[k]) * e; drift.p[k] += drift.v[k] * dt; }
    if (dt > 0 || first) refill(dt, c);
    const flights = [];
    for (const p of ports) if (dist(p.center, c.eye) < p.range) p.at(T, flights);
    for (const f of ambient) flights.push(f);
    list = [];
    for (const f of flights) {
      f.live ??= f.ships.map((_, i) => make(f, i));
      // angefunkt: abbremsen und warten (Durchreisende rollen langsam weiter), danach wieder in Fahrt kommen
      if (f.hail || f.stop > 0) { const k = f.hail ? (f.zone && !f.pad ? 0.82 : 1) : 0; f.stop = (f.stop || 0) + (k - (f.stop || 0)) * (1 - Math.exp(-dt * 0.9)); if (!f.hail && f.stop < 0.004) f.stop = 0; if (!f.free) hold(f, f.stop * dt); }
      for (const a of f.live) { if (a.lost) continue; move(a, dt, c); list.push(a); if (a.scare > 0 && (a.scare -= dt) <= 0) a.scare = 0; if (a.bump > 0) a.bump -= dt; if (a.angry > 0) a.angry -= dt; }
      if (f.pad) manners(f, dt, c);
      if (c.flying && dt > 0) for (const a of f.live) dodge(a, c);
      // zu weit weg: Durchgangsverkehr hinter dem Spieler vergessen
      if (f.zone && !f.free && !f.hail) { const L = f.live[0]; if (L.d > (f.zone === 'low' ? 3200 : f.zone === 'sky' ? 26000 : 60000) && L.speed < 2000 && (L.w.x - c.vel.x) * (L.p.x - c.eye.x) + (L.w.y - c.vel.y) * (L.p.y - c.eye.y) + (L.w.z - c.vel.z) * (L.p.z - c.eye.z) > 0) f.gone = true; }
    }
    cpu += (performance.now() - t0 - cpu) * 0.05;
  }

  /* Zeichnen: nach allem anderen im Bild, wenn die Kamera steht */
  function render() {
    const day = ATMO.camDay ?? 1, t0 = performance.now();
    if (!w || !ctx) return;
    const air = w.air * (1 - smooth(8000, 60000, ctx.alt));
    draw.begin(wall, camera, air * 0.00006);
    camera.updateMatrixWorld(); pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv);
    trailCol.setRGB(1, 1, 1).multiplyScalar(0.02 + 2.1 * day);
    siren = 0;
    for (const a of list) {
      a.pos.set(a.p.x - origin.x, a.p.y - origin.y, a.p.z - origin.z); const d = a.d = a.pos.distanceTo(camera.position), R = a.S.r;
      if (a.speed > FAST) {                               // Sprung: Lichtstreif und Blitz
        const L = Math.min(9000, a.speed * 0.07) / a.speed, r = Math.max(5, d * 0.0011);
        draw.jet(a.pos, -a.v.x * L, -a.v.y * L, -a.v.z * L, JUMPCOL, r, 1.6, a.tone); if (d > 1500) draw.flash(a.pos, JUMPCOL, 1.6, d * 0.012);
        continue;
      }
      if (a.siren) siren = Math.max(siren, 1 - d / 900);
      ball.center.copy(a.pos); ball.radius = R * 1.6 + 6; const seen = frustum.intersectsSphere(ball), level = d < R * 12 + 40 ? 'hoch' : d < R * 150 + 500 ? 'fern' : 'punkt';
      if (seen || d < 130) { a.m.compose(a.pos, a.q, one); draw.add(a, level, seen); }
      if (a.tag === 'bohren' && d < 2500) { v1.set(0, -0.9, -7.7).applyMatrix4(a.m.compose(a.pos, a.q, one)); const h = 14 + Math.sin(wall * 1.3 + a.tone * 9) * 0.6; draw.jet(v1, -a.up.x * h + a.fwd.x * -4, -a.up.y * h, -a.up.z * h + a.fwd.z * -4, BEAM, 0.55, 1.5, a.tone); }
      // Kondensstreifen in kalter, dünner Höhe
      if (air > 0.3 && a.f.zone === 'sky' && a.speed > 70 && d > 300) {
        const h = Math.hypot(a.p.x - w.c.x, a.p.y - w.c.y, a.p.z - w.c.z) - w.R, k = smooth(1500, 2400, h) * (1 - smooth(14000, 22000, h));
        if (k > 0.02) { const L = Math.min(2600, a.speed * 11) / a.speed, b = a.S.len * 0.5 / a.speed; v1.set(a.pos.x - a.v.x * b, a.pos.y - a.v.y * b, a.pos.z - a.v.z * b); draw.trail(v1, -a.v.x * L, -a.v.y * L, -a.v.z * L, 1.6 + R * 0.22, 0.75 * k, a.tone, trailCol); }
      }
    }
    draw.end();
    cpu += (performance.now() - t0) * 0.05;
  }

  /* Feste Kästen gelandeter Schiffe in der Nähe von p (für die Figur) */
  function solids(p) {
    box.length = 0;
    for (const a of list) {
      if (a.tag !== 'steht' || !a.S.boxes || a.d > 90 || Math.abs(p.x - a.p.x) > 24 || Math.abs(p.z - a.p.z) > 24) continue;
      const th = Math.atan2(-a.fwd.x, -a.fwd.z), cs = Math.cos(th), sn = Math.sin(th);
      for (const [x, z, hw, hd, y0, y1] of a.S.boxes) box.push({ x: a.p.x + x * cs + z * sn, z: a.p.z - x * sn + z * cs, c: cs, s: sn, hw, hd, bottom: a.p.y + y0, top: a.p.y + y1, deck: false });
    }
    return box;
  }

  /* Bestes Schiff zum Anfunken: nah und möglichst in Blickrichtung. from = Welt-Ort, dir = Blick */
  function target(from, dir, max = 1500) {
    let best = null, top = 0;
    for (const a of list) {
      if (a.i || (a.S.low && a.d > 300) || a.speed > 900 || a.tag === 'sprung') continue;
      const dx = a.p.x - from.x, dy = a.p.y - from.y, dz = a.p.z - from.z, d = Math.hypot(dx, dy, dz); if (d > max) continue;
      const cos = (dx * dir.x + dy * dir.y + dz * dir.z) / (d || 1); if (cos < 0.5) continue;
      const k = (cos - 0.5) * 2 * (1.25 - d / max) * (a === best0 ? 1.25 : 1); if (k > top) { top = k; best = a; }
    }
    return (best0 = best);
  }
  let best0 = null;

  /* Liegt p näher als r an einer Station? (dort nicht herumfliegen) */
  const crowded = (p, r) => ports.some((q) => q.station && dist(q.center, p) < r);

  return {
    setWorld, clear, update, render, solids, collide, target, leave, free, crowded, axisDist, createPort,
    addPort: (o) => ports.push(createPort(o)),
    drift: () => drift, list: () => list, ports: () => ports, time: () => T, setTime: (t) => { T = t; for (const p of ports) p.clear(); }, world: () => w, draw,
    siren: () => clamp(siren),
    info() { const s = draw.shown(); return { all: list.length, nah: s.hoch, mittel: s.fern, punkte: s.punkte, cpu }; },
  };
}
