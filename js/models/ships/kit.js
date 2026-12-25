/* Schiffs-Baukasten (Prompt 21): Bauteile für alle Schiffe im Verkehr. Ein Hull sammelt die Teile eines Schiffs in EIN Netz;
   Farbe und Oberfläche stehen in den Ecken, so braucht ein ganzes Schiff (und jeder weitere vom gleichen Typ) nur einen
   Zeichenaufruf (js/models/ships/material.js).
     body(schnitte)   → weicher Rumpf aus Querschnitten entlang der Längsachse
     patch(rumpf, …)  → Ausschnitt der Rumpf-Oberfläche, leicht angehoben: Fenster, Türen, Streifen
     wing(schnitte)   → Tragfläche oder Flosse mit echtem Flügelprofil
     engine(…)        → Triebwerksgondel mit Düse und Leuchten
   Nase zeigt nach -Z, Meter, Rumpfmitte nahe dem Ursprung. fine < 1 baut das einfachere Netz für die Ferne. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* Oberfläche eines Teils: c = feste Farbe; hull/trim = Anteil der beiden Lackfarben des Schiffs (0..1)
   m Metall, r Rauheit, glow Art des Leuchtens, k Stärke, pat Muster, gear = gehört zum Fahrwerk */
export const GLOW = { none: 0, engine: 1, window: 2, nav: 3, strobe: 4, police: 5, lamp: 6, hover: 7 };
export const PAT = { plain: 0, panel: 1, check: 2, ribs: 3, hazard: 4, tech: 5 };
const base = { c: 0xffffff, hull: 0, trim: 0, m: 0.1, r: 0.45, glow: 0, k: 0, pat: PAT.plain, gear: 0 };
export const SKIN = {
  hull: { ...base, hull: 1, m: 0.18, r: 0.38, pat: PAT.panel },
  trim: { ...base, trim: 1, m: 0.18, r: 0.34, pat: PAT.panel },
  gloss: { ...base, hull: 1, m: 0.1, r: 0.2 },
  dark: { ...base, c: 0x2e343b, m: 0.45, r: 0.52 },
  tech: { ...base, c: 0x3a4149, m: 0.6, r: 0.48, pat: PAT.tech },
  metal: { ...base, c: 0xa9aeb4, m: 1, r: 0.34 },
  steel: { ...base, c: 0x858b92, m: 0.7, r: 0.42 },
  gold: { ...base, c: 0xd9a650, m: 1, r: 0.24 },
  glass: { ...base, c: 0x0c1a26, m: 0.35, r: 0.05 },
  rubber: { ...base, c: 0x17191c, m: 0, r: 0.9 },
  check: { ...base, c: 0xffffff, m: 0.05, r: 0.4, pat: PAT.check },
  box: { ...base, hull: 0, m: 0.3, r: 0.55, pat: PAT.ribs },
  hazard: { ...base, c: 0xf2b21c, m: 0.2, r: 0.5, pat: PAT.hazard },
  gear: { ...base, c: 0xa9aeb4, m: 0.95, r: 0.38, gear: 1 },
  foot: { ...base, c: 0x17191c, m: 0, r: 0.9, gear: 1 },
  window: { ...base, c: 0x0b141c, m: 0.2, r: 0.1, glow: GLOW.window, k: 1 },
};
export const glow = (kind, color, k = 1) => ({ ...base, c: color, m: 0, r: 0.4, glow: GLOW[kind], k });

const boxes = new Map(), V = () => new THREE.Vector3(), a = V(), b = V(), q = V(), tmpC = new THREE.Color();
const mix = (x, y, t) => x + (y - x) * t;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

/* Weiche Kurve durch Stützwerte (Catmull-Rom, ohne Überschwingen): list = [[t, …Werte]] */
function curve(list) {
  const n = list.length, w = list[0].length;
  return (t) => {
    if (t <= list[0][0]) return list[0];
    if (t >= list[n - 1][0]) return list[n - 1];
    let i = 0;
    while (t > list[i + 1][0]) i++;
    const A = list[i], B = list[i + 1], P = list[i - 1] || A, N = list[i + 2] || B, h = B[0] - A[0], u = (t - A[0]) / h, out = [t];
    for (let k = 1; k < w; k++) {
      const d = (B[k] - A[k]) / h, dp = P === A ? d : (A[k] - P[k]) / (A[0] - P[0]), dn = N === B ? d : (N[k] - B[k]) / (N[0] - B[0]);
      const m0 = P === A ? d : dp * d <= 0 ? 0 : 2 * dp * d / (dp + d), m1 = N === B ? d : dn * d <= 0 ? 0 : 2 * dn * d / (dn + d);
      const u2 = u * u, u3 = u2 * u;
      out[k] = A[k] * (2 * u3 - 3 * u2 + 1) + m0 * h * (u3 - 2 * u2 + u) + B[k] * (3 * u2 - 2 * u3) + m1 * h * (u3 - u2);
    }
    return out;
  };
}

/* Rumpf: Querschnitte [z, halbe Breite, Höhe oben, Höhe unten, Mitte y, Kantigkeit (2 = rund, 4 = kastig)].
   at(z, Winkel, Abstand) → Punkt auf der Oberfläche; Winkel 0 = rechts, 90° = oben */
export function body(sections) {
  const f = curve(sections), z0 = sections[0][0], z1 = sections.at(-1)[0], len = z1 - z0;
  const raw = (z, ang, out) => {
    const [, w, t, d, y, n] = f(z), c = Math.cos(ang), s = Math.sin(ang), e = 2 / n;
    return out.set(Math.sign(c) * Math.abs(c) ** e * w, y + Math.sign(s) * Math.abs(s) ** e * (s > 0 ? t : d), z);
  };
  const p1 = V(), p2 = V(), p3 = V(), p4 = V();
  const normal = (z, ang, out) => {
    const e = len * 0.002, g = 0.012;
    raw(Math.min(z1, z + e), ang, p1); raw(Math.max(z0, z - e), ang, p2); raw(z, ang + g, p3); raw(z, ang - g, p4);
    return out.crossVectors(p3.sub(p4), p1.sub(p2)).normalize();
  };
  return { z0, z1, f, raw, normal, at(z, ang, off, out) { raw(z, ang, out); if (off) out.addScaledVector(normal(z, ang, q), off); return out; } };
}

export class Hull {
  constructor(fine = 1) {
    this.fine = fine; this.pos = []; this.nor = []; this.col = []; this.paint = []; this.surf = []; this.idx = [];
    this.lights = [];          // Lichtpunkte { x, y, z, color, kind, size } für die Ferne und den Lichthof
    this.engines = [];         // Düsen { x, y, z, r } für den Abgasstrahl
    this.m = null;             // aktuelle Verschiebung (Matrix) für alle folgenden Teile
  }
  get low() { return this.fine < 0.7; }
  n(k, min = 4) { return Math.max(min, Math.round(k * this.fine)); }

  /* Ecke anhängen; s = Oberfläche (SKIN), hull/trim überschreibbar */
  vert(p, n, s) {
    const c = tmpC.set(s.c);
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z);
    this.col.push(c.r, c.g, c.b);
    this.paint.push(s.hull, s.trim, s.gear, s.pat / 16);
    this.surf.push(s.m, s.r, s.glow / 16, Math.min(1, s.k / 8));
  }
  /* Gitter-Fläche: f(u, v, p, n) schreibt Punkt und Normale; paint(u, v) darf die Oberfläche je Ecke ändern */
  grid(nu, nv, f, s, paint = null, flip = false) {
    const start = this.pos.length / 3;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv;
      f(u, v, a, b);
      if (this.m) { a.applyMatrix4(this.m); b.transformDirection(this.m); }
      this.vert(a, b, paint ? { ...s, ...paint(u, v) } : s);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const p = start + i * (nv + 1) + j, o = p + nv + 1;
      if (flip) this.idx.push(p, o, p + 1, o, o + 1, p + 1); else this.idx.push(p, p + 1, o, o, p + 1, o + 1);
    }
    return this;
  }
  /* Fertige three.js-Form einsetzen */
  geo(g, s, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
    if (this.m) M.premultiply(this.m);
    const P = g.attributes.position, N = g.attributes.normal, start = this.pos.length / 3;
    for (let i = 0; i < P.count; i++) this.vert(a.fromBufferAttribute(P, i).applyMatrix4(M), b.fromBufferAttribute(N, i).transformDirection(M), s);
    const turn = M.determinant() < 0;
    const id = g.index ? (i) => g.index.getX(i) : (i) => i, n = g.index ? g.index.count : P.count;
    for (let i = 0; i < n; i += 3) this.idx.push(start + id(i), start + id(i + (turn ? 2 : 1)), start + id(i + (turn ? 1 : 2)));
    return this;
  }
  /* Teile links und rechts: f(seite) mit seite = -1, 1 */
  both(f) { for (const s of [-1, 1]) f(s); return this; }

  /* Rumpf zeichnen. paint(z, winkel) → z. B. { hull: 0, trim: 1 } für einen Streifen */
  hull(B, s = SKIN.hull, nz = 44, na = 44, paint = null) {
    const L = B.z1 - B.z0, e = 0.0004;
    // zu den Enden hin enger abtasten, damit Nase und Heck rund werden
    const zAt = (u) => B.z0 + L * (0.5 - 0.5 * Math.cos(Math.PI * clamp(u, e, 1 - e))) * 0.55 + L * u * 0.45;
    return this.grid(this.n(nz, 10), this.n(na, 10), (u, v, p, n) => { const z = zAt(u); B.raw(z, v * Math.PI * 2, p); B.normal(z, v * Math.PI * 2, n); }, s, paint && ((u, v) => paint(zAt(u), v * Math.PI * 2)), false);
  }
  /* Deckel am Ende des Rumpfs (flach, nach hinten oder vorn) */
  cap(B, z, s = SKIN.dark, dir = 1, k = 1) {
    return this.grid(2, this.n(36, 10), (u, v, p, n) => { const [, , , , y] = B.f(z); B.raw(z, v * Math.PI * 2, p); p.x *= u * k; p.y = y + (p.y - y) * u * k; n.set(0, 0, dir); }, s, null, dir > 0);
  }
  /* Ausschnitt der Rumpf-Oberfläche: z0..z1, Winkel lo(z)..hi(z) (rad), um off angehoben, Kanten leicht eingezogen */
  patch(B, z0, z1, lo, hi, s, off = 0.02, nz = 14, na = 12) {
    const L = typeof lo === 'function' ? lo : () => lo, H = typeof hi === 'function' ? hi : () => hi;
    const nu = this.n(nz, 3) + 2, nv = this.n(na, 3) + 2;
    // äusserste Reihe liegt im Rumpf: so entsteht ein kleiner Rand mit Fase statt einer schwebenden Karte
    const warp = (t, n) => clamp((t * n - 1) / (n - 2));
    return this.grid(nu, nv, (u, v, p, n) => {
      const zu = mix(z0, z1, warp(u, nu)), av = mix(L(zu), H(zu), warp(v, nv)), rim = u === 0 || u === 1 || v === 0 || v === 1;
      B.at(zu, av, rim ? -off * 0.6 : off, p); B.normal(zu, av, n);
    }, s, null, false);
  }
  /* Tragfläche: Schnitte { x, y, z (Vorderkante), c (Tiefe), h (Dicke) } von der Wurzel zur Spitze; side spiegelt */
  wing(sections, side = 1, s = SKIN.hull, paint = null, nu = 16, nv = 22) {
    const S = curve(sections.map((o, i) => [i, o.x, o.y, o.z, o.c, o.h])), n1 = sections.length - 1, p1 = V(), p2 = V(), p3 = V(), p4 = V(), up = V(), along = V();
    const at = (u, v, out) => {
      const tip = 1 - 0.9 * Math.max(0, (u - 0.96) / 0.04) ** 2, [, x, y, z, c, h] = S(u * n1), ang = v * Math.PI * 2;
      const k = 0.5 + 0.5 * Math.cos(ang), t = (1.4845 * Math.sqrt(k) - 0.63 * k - 1.758 * k * k + 1.4215 * k ** 3 - 0.5075 * k ** 4) * h * tip;
      const e = 0.01, A = S(Math.max(0, u - e) * n1), C = S(Math.min(1, u + e) * n1);
      along.set(C[1] - A[1], C[2] - A[2], 0).normalize(); up.set(-along.y, along.x, 0);
      out.set(x, y, z + c * (0.5 - 0.5 * tip) + c * k * tip).addScaledVector(up, Math.sin(ang) >= 0 ? t : -t);
      out.x *= side;
      return out;
    };
    const norm = (u, v, out) => {
      const e = 0.006, g = 0.006;
      at(Math.min(1, u + e), v, p1); at(Math.max(0, u - e), v, p2); at(u, v + g, p3); at(u, v - g, p4);
      out.crossVectors(p1.sub(p2), p3.sub(p4)); if (side < 0) out.negate();
      return out.lengthSq() < 1e-14 ? out.set(side, 0, 0) : out.normalize();
    };
    return this.grid(this.n(nu, 4), this.n(nv, 8), (u, v, p, n) => { at(u, v, p); norm(u, v, n); }, s, paint, side > 0);
  }
  /* Drehkörper entlang der Längsachse: Profil [[radius, z], …] von vorn nach hinten; von hinten nach vorn zeigt er nach innen */
  turn(profile, s, x = 0, y = 0, z = 0, seg = 28, sy = 1) {
    const f = curve(profile.map(([r, t], i) => [i, r, t])), n1 = profile.length - 1, e = 0.02;
    return this.grid(this.n(Math.min(40, n1 * 5), n1), this.n(seg, 8), (u, v, p, n) => {
      const [, r, t] = f(u * n1), A = f(Math.max(0, u - e) * n1), C = f(Math.min(1, u + e) * n1), ang = v * Math.PI * 2, c = Math.cos(ang), d = Math.sin(ang);
      p.set(x + c * r, y + d * r * sy, z + t);
      const dr = C[1] - A[1], dz = C[2] - A[2], l = Math.hypot(dr, dz) || 1;
      n.set(c * dz / l, d * dz / l, -dr / l);
    }, s);
  }
  /* Rohr oder Strebe zwischen Punkten */
  tube(points, r, s = SKIN.metal, seg = 8) {
    const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    return this.geo(new THREE.TubeGeometry(c, Math.max(1, Math.round((points.length - 1) * (points.length > 2 ? 6 : 1) * Math.max(0.5, this.fine))), r, this.n(seg, 4), false), s);
  }
  /* Kasten mit weichen Kanten */
  box(w, h, d, s, x, y, z, r = Math.min(w, h, d) * 0.28, rx = 0, ry = 0, rz = 0) { const n = this.low ? 1 : 2, key = [w, h, d, r, n].join(); let g = boxes.get(key); if (!g) boxes.set(key, g = new RoundedBoxGeometry(w, h, d, n, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3))); return this.geo(g, s, x, y, z, rx, ry, rz); }
  /* Kapsel (Tank, Lampe) entlang x, y oder z */
  pill(r, len, s, x, y, z, axis = 'z', seg = 16) { return this.geo(new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), this.n(6, 2), this.n(seg, 6)), s, x, y, z, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0); }
  ball(r, s, x, y, z, sx = 1, sy = 1, sz = 1, seg = 16) { return this.geo(new THREE.SphereGeometry(r, this.n(seg, 6), this.n(seg * 0.7, 5)).scale(sx, sy, sz), s, x, y, z); }
  /* Triebwerk: Gondel mit Lippe, Düse mit Innenseite, glühende Scheibe. r = Radius, len = Länge, z = Vorderkante */
  engine(x, y, z, r, len, o = {}) {
    const S = o.skin || SKIN.hull, open = o.open ?? true;
    this.turn([[r * 0.72, 0.02 * len], [r * 0.86, 0], [r * 0.96, 0.05 * len], [r, 0.22 * len], [r * 0.98, 0.6 * len], [r * 0.86, 0.86 * len], [r * 0.8, 0.88 * len]], S, x, y, z, 30);
    if (open) { this.turn([[0.001, 0.1 * len], [r * 0.2, 0.17 * len], [r * 0.66, 0.2 * len], [r * 0.72, 0.02 * len]], SKIN.dark, x, y, z, 24); } else this.ball(r * 0.8, S, x, y, z + 0.06 * len, 1, 1, 0.5);
    if (!this.low) this.turn([[r * 1.0, 0], [r * 1.05, 0.012 * len], [r * 1.05, 0.05 * len], [r * 1.0, 0.062 * len]], o.ring || SKIN.trim, x, y, z + 0.2 * len, 30);
    this.nozzle(x, y, z + 0.86 * len, r * 0.8, len * 0.2, o.color ?? 0xffa050);
    return this;
  }
  /* Nur die Düse: äusserer Kranz, heisse Innenseite, Leuchtscheibe */
  nozzle(x, y, z, r, len, color = 0xffa050, sy = 1) {
    this.turn([[r * 0.98, 0], [r, len * 0.2], [r * 0.9, len], [r * 0.84, len * 1.02]], SKIN.steel, x, y, z, 28, sy);
    this.turn([[r * 0.84, len * 1.02], [r * 0.8, len * 0.6], [r * 0.7, len * 0.3]], { ...SKIN.dark, c: 0x4a3a34, glow: GLOW.engine, k: 0.35 }, x, y, z, 24, sy);
    this.grid(1, this.n(24, 8), (u, v, p, n) => { p.set(x + Math.cos(v * 6.2832) * r * 0.72 * u, y + Math.sin(v * 6.2832) * r * 0.72 * u * sy, z + len * 0.32); n.set(0, 0, 1); }, glow('engine', color, 5), null, true);
    this.engines.push({ x, y, z: z + len, r: r * 0.8 });
    return this;
  }
  /* Kleine Lampe mit Lichthof. kind: nav | strobe | police | lamp */
  light(x, y, z, color, kind = 'nav', size = 0.09, k = 5) {
    if (!this.low) this.ball(size, glow(kind, color, k), x, y, z, 1, 1, 1.5, 8);
    this.lights.push({ x, y, z, color, kind: GLOW[kind], size });
    return this;
  }
  /* Fahrwerksbein: von (x, y) nach unten bis foot, eingefahren verschwindet es im Rumpf */
  leg(x, y, z, foot, r = 0.08, pad = 0.26) {
    const lean = Math.sign(x) * 0.12;
    this.tube([[x, y, z], [x + lean, foot + 0.12, z]], r, SKIN.gear);
    if (!this.low) this.tube([[x, y - 0.05, z - 0.45], [x + lean * 0.6, mix(y, foot, 0.6), z]], r * 0.6, SKIN.gear);
    this.geo(new THREE.CylinderGeometry(pad * 0.9, pad, 0.1, this.n(18, 8)), SKIN.foot, x + lean, foot + 0.05, z);
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), u8 = (l, n) => new THREE.BufferAttribute(Uint8Array.from(l, (v) => Math.round(clamp(v) * 255)), n, true);
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    // Farben brauchen im Dunkeln mehr Stufen als 8 Bit: als Wurzel speichern, der Shader quadriert
    g.setAttribute('aCol', u8(this.col.map((v) => Math.sqrt(v)), 3));
    g.setAttribute('aPaint', u8(this.paint, 4)); g.setAttribute('aSurf', u8(this.surf, 4));
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
export const deg = (d) => d * Math.PI / 180;
