/* Flugbahnen (Prompt 21). Eine Bahn besteht aus Stücken mit Anfangs- und Endzeit; an jeder Stelle lassen sich Ort und
   Geschwindigkeit ausrechnen, ohne vorher etwas zu simulieren. So kostet ein Schiff ausser Sicht fast nichts, und nach
   einem Sprung (Laden, Zurückkommen) steht jedes sofort am richtigen Ort.
     to(ort, geschwindigkeit)  → weiche Kurve (Hermite) vom letzten Punkt dorthin; Dauer aus Weg und Tempo
     wait(s)                   → schweben
     circle(mitte, …)          → Warteschleife
   Orte sind Welt-Koordinaten { x, y, z } (64 Bit). */
import * as THREE from 'three';

export const P = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const add = (a, b, k = 1) => P(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k);
export const sub = (a, b) => P(a.x - b.x, a.y - b.y, a.z - b.z);
export const mul = (a, k) => P(a.x * k, a.y * k, a.z * k);
export const len = (a) => Math.hypot(a.x, a.y, a.z);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const norm = (a) => { const l = len(a) || 1; return P(a.x / l, a.y / l, a.z / l); };
export const cross = (a, b) => P(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const ZERO = P();

export class Path {
  constructor(p, v = ZERO, t0 = 0) { this.t0 = t0; this.t = t0; this.p = p; this.v = v; this.legs = []; }
  /* Kurve zum Punkt p, Ankunft mit Geschwindigkeit v. tag beschreibt den Abschnitt, face = Blickrichtung beim Schweben */
  to(p, v = ZERO, o = {}) {
    const d = dist(this.p, p), s = (len(this.v) + len(v)) / 2, dt = Math.max(o.min ?? 0.4, d / Math.max(o.speed ?? 3, s) * (o.slack ?? 1.04));
    this.legs.push({ k: 'h', t0: this.t, t1: this.t + dt, a: this.p, b: p, va: this.v, vb: v, tag: o.tag, face: o.face });
    this.t += dt; this.p = p; this.v = v;
    return this;
  }
  wait(s, tag, face) { this.legs.push({ k: 'w', t0: this.t, t1: this.t + s, a: this.p, tag, face }); this.t += s; this.v = ZERO; return this; }
  /* Kreis um c in der Ebene (e, f): beginnt am Winkel a0, Tempo sp, Dauer s; weicht am Anfang nicht ab, wenn man am Rand ankommt */
  circle(c, r, e, f, a0, sp, s, tag) {
    const w = sp / r;
    this.legs.push({ k: 'c', t0: this.t, t1: this.t + s, c, r, e, f, a0, w, tag });
    this.t += s; const a = a0 + w * s;
    this.p = circleAt(c, r, e, f, a); this.v = mul(add(mul(e, -Math.sin(a)), f, Math.cos(a)), sp);
    return this;
  }
  get end() { return this.t; }
  leg(t) {
    const L = this.legs; let i = this.i ?? 0;
    if (i >= L.length || t < L[i].t0) i = 0;
    while (i < L.length - 1 && t >= L[i].t1) i++;
    this.i = i; return L[i];
  }
  /* Ort und Geschwindigkeit zur Zeit t in out = { p, v } */
  at(t, p, v) {
    const l = this.leg(t), dt = l.t1 - l.t0, u = Math.min(1, Math.max(0, (t - l.t0) / dt));
    if (l.k === 'w') { p.x = l.a.x; p.y = l.a.y; p.z = l.a.z; v.x = v.y = v.z = 0; return l; }
    if (l.k === 'c') { const a = l.a0 + l.w * u * dt, c = Math.cos(a), s = Math.sin(a), q = l.r * l.w; for (const k of ['x', 'y', 'z']) { p[k] = l.c[k] + (l.e[k] * c + l.f[k] * s) * l.r; v[k] = (l.f[k] * c - l.e[k] * s) * q; } return l; }
    const u2 = u * u, u3 = u2 * u, h1 = 2 * u3 - 3 * u2 + 1, h2 = u3 - 2 * u2 + u, h3 = 3 * u2 - 2 * u3, h4 = u3 - u2;
    const g1 = (6 * u2 - 6 * u) / dt, g2 = 3 * u2 - 4 * u + 1, g4 = 3 * u2 - 2 * u;
    // Abstand zu a rechnen: grosse Welt-Koordinaten verlieren sonst Stellen
    for (const k of ['x', 'y', 'z']) { const D = l.b[k] - l.a[k]; p[k] = l.a[k] + D * h3 + (l.va[k] * h2 + l.vb[k] * h4) * dt; v[k] = -D * g1 + l.va[k] * g2 + l.vb[k] * g4; }
    return l;
  }
}
const circleAt = (c, r, e, f, a) => add(add(c, e, Math.cos(a) * r), f, Math.sin(a) * r);

/* Sprung herein und hinaus: aus 40 km Entfernung in gut einer Sekunde (oder umgekehrt); d = Richtung zum fernen Ziel */
export const JUMP = 38000, FAST = 6000;                                   // ab FAST (m/s) sieht man nur noch einen Lichtstreif
export function jumpIn(gate, d, t0, near = 4200, v = 620) {
  const p1 = add(gate, d, near);
  return new Path(add(p1, d, JUMP), mul(d, -JUMP * 1.55), t0).to(p1, mul(d, -v), { tag: 'sprung', slack: 1 });
}
export function jumpOut(path, d, near = 4200, v = 520) {
  return path.to(add(path.p, d, near), mul(d, v), { tag: 'weg' }).to(add(path.p, d, near + JUMP), mul(d, JUMP * 1.55), { tag: 'sprung', slack: 1 });
}

/* Zwei Achsen quer zu „oben“ */
export function frame(up) {
  const a = Math.abs(up.y) > 0.9 ? P(1, 0, 0) : P(0, 1, 0), e = norm(add(a, up, -dot(a, up)));
  return [e, cross(up, e)];
}
/* Blickrichtung f (und „oben“) → Drehung; Nase ist -Z */
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
export function lookQuat(f, up, roll, out) {
  Z.set(-f.x, -f.y, -f.z).normalize(); X.crossVectors(Y.set(up.x, up.y, up.z), Z);
  if (X.lengthSq() < 1e-6) X.set(1, 0, 0);
  X.normalize(); Y.crossVectors(Z, X);
  if (roll) { const c = Math.cos(roll), s = Math.sin(roll), x = X.x, y = X.y, z = X.z; X.set(x * c + Y.x * s, y * c + Y.y * s, z * c + Y.z * s); Y.set(Y.x * c - x * s, Y.y * c - y * s, Y.z * c - z * s); }
  return out.setFromRotationMatrix(M.makeBasis(X, Y, Z));
}
