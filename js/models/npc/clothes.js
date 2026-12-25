/* Schneiderei der NPCs (Prompt 19a): Kleidungsstücke als Hüllen über den Körperformen (body.js) – mit Falten an Ellbogen,
   Knien und Saum, umgeschlagenen Kanten, offenen Jacken mit Futter, Kragen, Revers, Röcken, Umhängen, Schuhen.
   Alle Teile landen im selben Netz (Mold); Farben und Oberflächen kommen als Zahlen, darum bleibt es EIN Zeichenaufruf. */
import { curve, mix, ss, clamp, blend, shade, noise, rgb, M } from './rig.js';
import { cell } from './atlas.js';

/* Falten: scharfe Grate statt weicher Wellen (0..1, Mittel ≈ 0,5) */
const ridge = (x, y, z) => { const n = 1 - Math.abs(noise(x, y, z)) * 1.7; return clamp(n) ** 1.6; };
const TAU = Math.PI * 2, wrapA = (a) => { a = ((a + Math.PI) % TAU + TAU) % TAU; return a - Math.PI; };
export class Tailor {
  constructor(mold, body, W, R) { this.m = mold; this.b = body; this.W = W; this.R = R; }

  /* Scharfe Borten (trim: Farbe, edge: Breite an den Kanten vorn, hem: Höhe am Saum, beides 0..1): Die Reihen des Rasters
     rücken links und rechts der Farbgrenze eng zusammen, damit sie nicht verschwimmt */
  #at(i, n, e, both = true) { if (!e) return i / n; if (i < 3) return [0, e - 0.003, e + 0.003][i]; if (!both) return mix(e + 0.003, 1, (i - 2) / (n - 2)); return i > n - 3 ? 1 - [0, e - 0.003, e + 0.003][n - i] : mix(e + 0.003, 1 - e - 0.003, (i - 2) / (n - 4)); }
  /* Oberteil / Hülle um den Rumpf. o: y0 (Saum), y1 (Halsausschnitt hinten), neck(a) Tiefe des Ausschnitts, off, loose (Faltenwurf),
     gap(y) halber Öffnungswinkel vorn (offene Jacke), lining (Futterfarbe), flare(y) zusätzlicher Abstand, w (Gewichte) */
  top(o) {
    const { y0 = 0.9, y1 = 1.492, off = 0.008, loose = 0.4, col, m = M.cloth, gap, lining, flare, seed = 1, w = this.W.torso } = o, B = this.b, nu = Math.round((o.nu ?? 40) * this.m.fine), nv = Math.round((o.nv ?? 34) * this.m.fine);
    const neck = o.neck || (o.closed ? () => -0.012 : (a) => 0.028 * Math.exp(-((wrapA(a) / 0.7) ** 2))), hang = y0 < 1.0 ? (o.tight ? (off > 0.015 ? 0.007 : 0) : 0.013) : 0;
    const fold = (a, y) => {
      const x = Math.sin(a), z = Math.cos(a), waist = Math.exp(-(((y - 1.06) / 0.07) ** 2)), pit = Math.exp(-(((y - 1.34) / 0.07) ** 2)) * Math.abs(x);
      return loose * (0.006 * noise(x * 2.6 + seed, y * 9, z * 2.6) + waist * 0.011 * ridge(x * 1.5 + y * 4 * x, y * 26 + seed, z * 1.5) + pit * 0.012 * ridge(x * 3 + y * 16, y * 17, z * 5 + seed) + 0.007 * noise(x * 4.4, y * 2.5, z * 4.4 + seed) * ss(1.2, 0.95, y));
    };
    const pt = (a, v, inner) => {
      const y = mix(y0, y1 - neck(a), v < 0 ? 0 : v > 1 ? 1 : v), rim = inner ? -0.004 : 0; let d = off + fold(a, y) + (flare ? flare(y, a) : 0) + rim + hang * ss(1.01, 0.93, y);
      if (hang && !o.tight) d = Math.max(d, 0.0185 * ss(1.09, 1.05, y));                 // lose Hemden liegen über dem Hosenbund
      const p = B.torso(a, y, Math.max(0.002, d)); if (v < 0) p[1] += 0.004; return p;
    };
    const c = (p, u, v) => { const q = typeof col === 'function' ? col(p, u, v) : col; return shade(q, 0.94 + 0.06 * v); };
    if (!gap) {
      this.m.grid(nu, nv + 2, (u, v, i, j) => { const a = u * TAU; return j === 0 ? pt(a, 0, true) : j === nv + 2 ? (() => { const y = y1 - neck(a); return B.torso(a, y - 0.003, Math.max(0.001, off - 0.005)); })() : pt(a, (j - 1) / nv); }, { w, m, col: c, uv: o.uv || ((u, v, p) => [u * 0.95, p[1]]) });
      return this;
    }
    // vorn offen: aussen herum und innen zurück
    const n = nu, tot = 2 * n + 2;
    this.m.grid(tot, nv, (u, v, i0) => { const i = i0 % tot, outer = i <= n, k = this.#at(outer ? i : tot - 1 - i, n, o.edge), y = mix(y0, y1, v), g = gap(y), a = mix(g, TAU - g, k); return pt(a, v, !outer); },
      { w, m: (p, u) => (u * tot > n + 0.5 && lining != null ? M.satin : typeof m === 'function' ? m(p, u) : m), flip: false, col: (p, u, v) => { const i = Math.round(u * tot) % tot; return i > n && lining != null ? rgb(lining) : o.edge && (i < 2 || (i > n - 2 && i <= n)) ? rgb(o.trim) : c(p, u, v); }, uv: o.uv || ((u, v, p) => [u * 1.9, p[1]]) });
    return this;
  }
  /* Ärmel links und rechts. to: Höhe des Saums; roll: aufgekrempelt; off; cuff: Farbe der Manschette */
  sleeves(o) {
    const { to = 0.92, from = 1.474, off = 0.008, loose = 0.5, col, m = M.cloth, cuff, flare = 0, seed = 3, puff = 0 } = o, B = this.b, nv = Math.round((from - to) * 82 * this.m.fine) + 4;
    this.m.both(() => {
      const f = (a, y) => {
        const x = Math.sin(a), z = Math.cos(a), el = Math.exp(-(((y - 1.158) / 0.055) ** 2)), end = ss(to + 0.12, to, y);
        return loose * (el * (0.015 * ridge(x * 1.2, y * 27 + seed + x * 0.8, z * 1.2) + 0.002) + 0.009 * ridge(x * 1.7 + seed, y * 13 + z, z * 1.7) - 0.003 + end * 0.011 * ridge(x, y * 30 + seed + z * 0.7, z)) * ss(1.46, 1.4, y) + flare * ss(to + 0.22, to, y) ** 2 + puff * Math.exp(-(((y - 1.38) / 0.05) ** 2));
      };
      this.m.grid(16, nv, (u, v, i, j) => { const a = u * TAU, k = clamp((j - 1) / (nv - 2)), y = mix(to, from, k), last = j === 0; const p = B.arm(a, y, last ? off - 0.005 : off + f(a, y)); if (last) p[1] += 0.006; return p; }, { w: this.W.armL, m, col: (p, u, v) => (typeof col === 'function' ? col(p, u, v) : col), uv: o.uv || ((u, v, p) => [u * 0.3, p[1]]) });
      if (cuff != null || o.roll) { const h = o.cuffH ?? (o.roll ? 0.045 : 0.05), c = cuff ?? shade(col, 1.06); this.band((a, y) => B.arm(a, y, 0), to - 0.004, to + h, off + (o.roll ? 0.009 : 0.004), c, this.W.armL, o.cuffM || m, 16); }
    });
    return this;
  }
  /* Band rund um ein Teil (Gürtel, Manschette, Streifen): fn(a, y) = Körperform */
  band(fn, y0, y1, off, col, w, m = M.leather, nu = 32, o = {}) {
    const P = [[0, -0.6], [0, 0.7], [0.12, 1], [0.5, 1.08], [0.88, 1], [1, 0.7], [1, -0.6]], t = Math.min(0.004, off * 0.6);
    this.m.grid(nu, P.length - 1, (u, v, i, j) => { const a = u * TAU, y = mix(y0, y1, P[j][0]) + (o.tilt ? o.tilt(a) : 0), p = fn(a, y), c = fn(a, y), k = off - t + t * P[j][1]; const x = Math.sin(a), z = Math.cos(a), cx = o.cx ?? 0; void c; void cx; return [p[0] + x * k, y, p[2] + z * k]; }, { w, m, col, uv: o.uv || ((u, v) => [u * 0.6, v * 0.1]) });
    return this;
  }
  belt(o = {}) { const y = o.y ?? 1.045, h = o.h ?? 0.04; return this.band((a, q) => this.b.torso(a, q), y - h / 2, y + h / 2, o.off ?? 0.018, o.col ?? 0x2a1c12, this.W.torso, o.m || M.leather, 40); }

  /* Hose. to: Saumhöhe; flare: Weite unten; stripe: Farbe des Seitenstreifens; tuck: in Stiefel gesteckt */
  pants(o) {
    const { to = 0.075, off = 0.009, loose = 0.6, col, m = M.cloth, flare = 0, stripe, seed = 5, knee, y1 = 1.05 } = o, B = this.b, W = this.W, c0 = (p) => (typeof col === 'function' ? col(p) : col);
    this.m.grid(Math.round(36 * this.m.fine), 11, (u, v, i, j) => {
      const a = u * TAU; if (j === 0) return [0, 0.793, 0]; const y = mix(0.797, y1, (j - 1) / 10), p = B.torso(a, y, off + 0.001 + 0.003 * ss(0.92, 0.98, y)); return p;
    }, { w: (p) => { const y = p[1], a = ss(0.96, 0.82, y) * 0.5 * ss(0.02, 0.1, Math.abs(p[0])); return y > 1 ? W.torso(p) : [['hips', 1 - a], [p[0] > 0 ? 'hipL' : 'hipR', a]]; }, m, col: (p) => c0(p), uv: (u, v, p) => [u * 0.95, p[1]] });
    const nv = Math.round((0.955 - to) * 62 * this.m.fine);
    this.m.both(() => {
      this.m.grid(20, nv, (u, v, i, j) => {
        const a = u * TAU, k = clamp((j - 1) / (nv - 1)), y = mix(to, 0.955, k), x = Math.sin(a), z = Math.cos(a), kn = Math.exp(-(((y - 0.5) / 0.07) ** 2)), br = ss(to + 0.17, to + 0.01, y), hp = ss(0.74, 0.9, y);
        const tk = o.tuck ? ss(to + 0.02, to + 0.24, y) : 1, f = (o.slim ? 0.35 : 1) * tk * loose * (kn * (knee != null ? 0.004 : 0.015) * ridge(x * 1.2, y * 24 + seed + x, z * 1.2) + br * (0.016 * ridge(x * 1.1 + seed, y * 27 + z, z * 1.1) + 0.002) + hp * 0.013 * ridge(x * 2 + y * 6, y * 14, z * 2 + seed) * ss(0.95, 0.9, y) + 0.006 * noise(x * 1.8, y * 8, z * 1.8 + seed));
        const crease = o.crease ? 0.004 * (Math.exp(-((wrapA(a) / 0.16) ** 2)) + Math.exp(-((wrapA(a - Math.PI) / 0.16) ** 2))) : 0, e = j === 0 ? -0.006 : 0;
        const p = B.leg(a, y, mix(0.002, off, tk) + f + crease + flare * ss(0.55, to, y) + e + 0.004 * ss(0.35, 0.1, y) * (o.tuck ? 0 : 1)); if (j === 0) p[1] += 0.006; return p;
      }, { w: W.legL, m, col: (p, u) => { const a = wrapA(u * TAU - Math.PI / 2); if (stripe != null && Math.abs(a) < 0.24) return rgb(stripe); return c0(p); }, uv: (u, v, p) => [u * 0.48, p[1]] });
      if (knee != null) this.m.grid(10, 8, (u, v) => { const a = (u - 0.5) * 1.9, y = mix(0.44, 0.585, v), e = Math.sin(u * Math.PI) ** 0.35 * Math.sin(v * Math.PI) ** 0.35; return B.leg(a, y, off + 0.004 + 0.017 * e); }, { wrap: false, w: W.legL, m: o.kneeM || M.rubber, col: knee });
    });
    return this;
  }
  /* Rock, Mantelschoss, Schürze, Kutte: von y1 (Taille) bis y0. a0/a1: Öffnung vorn, flare: Weite am Saum, folds: Faltenzahl */
  skirt(o) {
    const { y0 = 0.5, y1 = 1.06, off = 0.012, flare = 0.06, folds = 9, fold = 0.012, col, m = M.cloth, lining, a0 = 0, a1 = TAU, seed = 2, w = this.W.skirt } = o, B = this.b, open = a1 - a0 < TAU - 0.001, n = Math.round((open ? 40 : 52) * this.m.fine), nv = Math.round(((y1 - y0) * 24 + 4) * this.m.fine);
    const pt = (a, y, d) => {
      const k = ss(0.98, y0, y), q = Math.max(0.93, y), p = B.torso(a, q, off + d + 0.013 * ss(1.02, 0.94, y)), t = clamp((0.95 - y) / 0.6), leg = 0.018 * t;
      const wv = (fold * (0.25 + 0.75 * k)) * (Math.cos(a * folds + seed + 1.2 * noise(a * 1.3, y * 2, seed)) * 0.7 + 0.6 * noise(a * 2.3, y * 1.5, seed)) * ss(y1, y1 - 0.15, y), r = flare * k ** 1.15 + leg + wv; p[1] = y; p[0] += Math.sin(a) * r; p[2] += Math.cos(a) * r; return p;
    };
    const c = (p, u, v) => (typeof col === 'function' ? col(p, u, v) : col), tot = 2 * n + 2;
    if (!open) { this.m.grid(n, nv + 1, (u, v, i, j) => { const a = u * TAU, p = pt(a, mix(y0, y1, j < 1 ? 0 : this.#at(j - 1, nv, o.hem, false)), j === 0 ? -0.006 : 0); return p; }, { w, m, col: (p, u, v) => (o.hem && Math.round(v * (nv + 1)) < 3 ? rgb(o.trim) : c(p, u, v)), uv: o.uv || ((u, v, p) => [u * 1.4, p[1]]) }); this.m.grid(n, 3, (u, v) => pt(u * TAU, mix(y0, y0 + 0.3, v), -0.007), { w, m, flip: true, col: shade(lining ?? (typeof col === 'number' ? col : 0x222222), 0.35) }); return this; }
    this.m.grid(tot, nv, (u, v, i0, j) => { const i = i0 % tot, outer = i <= n, k = this.#at(outer ? i : tot - 1 - i, n, o.edge); return pt(mix(a0, a1, k), mix(y0, y1, this.#at(j, nv, o.hem, false)), outer ? 0 : -0.006); }, { w, m, flip: false, col: (p, u, v) => { const i = Math.round(u * tot) % tot; return i > n ? rgb(lining ?? shade(typeof col === 'number' ? col : 0x222222, 0.5)) : (o.edge && (i < 2 || i > n - 2)) || (o.hem && Math.round(v * nv) < 2) ? rgb(o.trim) : c(p, u, v); }, uv: o.uv });
    return this;
  }
  /* Umhang: hängt von den Schultern */
  cape(o) {
    const { y0 = 0.35, col, lining, m = M.cloth, flare = 0.12, w0 = 1.75, seed = 4 } = o, B = this.b, n = 34, nv = 24, tot = 2 * n + 2;
    const pt = (k, v, d) => { const s = k * 2 - 1, y = mix(1.475, y0, v), a = Math.PI + s * mix(w0 * 0.95, w0 * 0.72, ss(0, 0.5, v)), q = Math.max(1.12, y), p = B.torso(a, Math.min(1.47, q), 0.03 + 0.02 * ss(1.4, 1.1, y) + d), sh = Math.exp(-(((y - 1.42) / 0.07) ** 2)) * Math.abs(Math.sin(a)), wv = (0.006 + 0.03 * v) * Math.cos(k * 26 + seed + noise(k * 5, v * 2, seed)) * ss(0.05, 0.5, v);
      const r = flare * v ** 1.2 + 0.05 * sh + wv; p[0] = p[0] * (1 + 0.34 * ss(0, 0.16, v)) + Math.sin(a) * r; p[1] = y; p[2] += Math.cos(a) * r - 0.02 * v; return p; };
    this.m.grid(tot, nv, (u, v, i0) => { const i = i0 % tot, outer = i <= n, k = outer ? i / n : (tot - 1 - i) / n; return pt(k, v, outer ? 0.004 : -0.002); }, { flip: null, w: (p) => { const a = ss(1.3, 0.8, p[1]); return a < 0.01 ? [['chest', 1]] : [['chest', 1 - a], ['spine', a * 0.35], ['hips', a * 0.4], ['hipL', a * 0.125], ['hipR', a * 0.125]].slice(0, 4); }, m, col: (p, u) => (u * tot > n + 0.5 ? rgb(lining ?? shade(col, 0.5)) : rgb(col)) });
    return this;
  }
  /* Kragen. type: 'hemd' (umgelegt), 'steh', 'rippe' (T-Shirt-Bündchen), 'rolli', 'kapuze' */
  collar(o) {
    const { type = 'hemd', col, m = M.cloth, gap = 0.16, h = 0.042 } = o, B = this.b, nw = B.neckW, z0 = B.neckZ, w = this.W.torso, k = nw / 0.056;
    const el = (a, r, y) => [Math.sin(a) * (nw + r), y - 0.016 * Math.cos(a), z0 + Math.cos(a) * (nw * 1.04 + r)];
    if (type === 'rippe') { const nk = o.neck || ((a) => 0.028 * Math.exp(-((wrapA(a) / 0.7) ** 2))), y1 = o.y1 ?? 1.492; this.m.grid(36, 6, (u, v) => { const a = u * TAU, b = v * TAU, p = B.torso(a, y1 - nk(a) - 0.002, (o.off ?? 0.008) - 0.001), r = 0.0062; return [p[0] + Math.sin(a) * Math.cos(b) * r * 0.7, p[1] + Math.sin(b) * r * 1.35, p[2] + Math.cos(a) * Math.cos(b) * r * 0.7]; }, { w, m, col, flip: null }); return this; }
    if (type === 'steh' || type === 'rolli') { const g = type === 'rolli' ? 0 : gap, H = type === 'rolli' ? 0.055 : h, P = [[0.016, 1.478], [0.0095, 1.495], [0.008, 1.495 + H * 0.6], [0.0085, 1.495 + H], [0.004, 1.498 + H], [0.0025, 1.49 + H]];
      this.m.grid(34, P.length - 1, (u, v, i, j) => { const a = mix(g, TAU - g, u); return el(a, P[j][0] * k, P[j][1]); }, { wrap: g === 0, flip: g === 0 ? undefined : false, w, m, col, uv: (u, v) => [u * 0.4, v * 0.1] }); return this; }
    if (type === 'kapuze') { this.m.grid(30, 12, (u, v) => { const a = u * TAU, back = 0.5 - 0.5 * Math.cos(a), b = v * TAU, R = mix(0.013, 0.036, back), c = el(a, 0.018 + R * 0.75, 1.487 - 0.012 * back); return [c[0] + Math.sin(a) * Math.cos(b) * R, c[1] + Math.sin(b) * R * mix(1.1, 1.35, back) - 0.02 * back + 0.004 * noise(a * 3, b * 1.5, 1), c[2] + Math.cos(a) * Math.cos(b) * R * 1.15]; }, { w, m, col, flip: null }); return this; }
    if (type === 'blouson') { const off = o.off ?? 0.024, n = 30, tot = 2 * n + 2, P = [[-0.012, 0], [0.004, 0.001], [h * 0.5, 0.004], [h * 0.95, 0.007], [h, 0.005]];      // offener Stehkragen auf der Jackenkante
      this.m.grid(tot, P.length - 1, (u, v, i0, j) => { const i = i0 % tot, outer = i <= n, q = outer ? i / n : (tot - 1 - i) / n, a = mix(gap, TAU - gap, q), p = B.torso(a, 1.474, off), e = P[j][1] - (outer ? 0 : 0.0065) - 0.018 * ss(0, 1, v) * 0.6; return [p[0] + Math.sin(a) * e, p[1] + P[j][0] * (1 - 0.35 * Math.exp(-((Math.min(a, TAU - a) - gap) / 0.12))), p[2] + Math.cos(a) * e]; }, { flip: false, w, m, col, uv: (u, v) => [u * 0.8, v * 0.04] }); return this; }
    // Hemdkragen: Steg hoch, dann umgelegt mit Spitzen
    const P = [[0.005, 1.492, 0], [0.0035, 1.522, 0], [0.0045, 1.531, 0], [0.0085, 1.53, 0.2], [0.0145, 1.512, 0.7], [0.0205, 1.497, 1], [0.017, 1.494, 1]];
    this.m.grid(38, P.length - 1, (u, v, i, j) => { const a = mix(gap, TAU - gap, u), [r, y, tip] = P[j], e = Math.exp(-(((Math.min(a, TAU - a) - gap) / 0.42) ** 2)), p = el(a, (r + tip * 0.011 * e) * k, y - tip * 0.03 * e); return p; }, { wrap: false, flip: false, w, m, col });
    return this;
  }
  /* Revers eines Sakkos entlang der Öffnung gap(y); y0 = Knopf */
  lapels(o) {
    const { gap, y0 = 1.14, y1 = 1.478, off = 0.02, col, m = M.satin, wid = 0.36 } = o, B = this.b;
    this.m.both(() => {
      this.m.grid(5, 16, (u, v) => { const y = mix(y0, y1, v), notch = v > 0.7 && v < 0.78 ? 0.62 : 1, w = wid * ss(0, 0.25, v) * (0.55 + 0.45 * ss(0.05, 0.68, v)) * notch * (1 - 0.35 * ss(0.8, 1, v)), a = gap(y) - 0.03 + u * w, e = Math.sin(clamp(u * 1.1) * Math.PI) * 0.003; return B.torso(a, y, off + 0.005 + e - 0.004 * (u > 0.99 ? 1 : 0)); }, { wrap: false, flip: false, w: this.W.torso, m, col });
      this.m.grid(10, 4, (u, v) => { const a = mix(gap(y1) + 0.1, Math.PI, u), p = B.torso(a, 1.487 - 0.01 * v, 0.004); const q = B.torso(a, 1.47 - 0.012 * v * (1 - u * 0.4), off + 0.004), t = ss(0, 1, v); return [mix(p[0], q[0], t), mix(1.508 + 0.006 * u, q[1], t), mix(p[2], q[2], t)]; }, { wrap: false, flip: true, w: this.W.torso, m, col });
    });
    return this;
  }
  tie(o) {
    const { col, len = 0.3, wid = 0.032, off = 0.014 } = o, B = this.b, path = [], up = [];
    for (let i = 0; i <= 8; i++) { const t = i / 8, y = mix(1.478, 1.478 - len, t), p = B.torso(0, Math.min(1.45, y), off + 0.012 - 0.004 * t); path.push([0, y, i === 0 ? p[2] - 0.004 : p[2]]); up.push([0, 0.1, 1]); }
    this.m.lock(path, up, (v) => (v < 0.05 ? 0.011 : mix(0.011, wid, ss(0.03, 0.75, v)) * (v > 0.9 ? (1 - v) * 10 + 0.02 : 1)), () => 0.0035, { m: M.satin, col, w: this.W.torso, seg: 8 });
    this.m.grid(10, 5, (u, v) => { const a = u * TAU, r = [0.6, 1, 0.9, 0.75, 0.6, 0.3][Math.round(v * 5)]; const p = path[0]; return [Math.sin(a) * 0.0155 * r, p[1] + 0.02 - v * 0.034, p[2] + 0.004 + Math.cos(a) * 0.011 * r]; }, { m: M.satin, col: shade(col, 0.9), w: 'chest' });
    return this;
  }
  bow(o) { const p = this.b.torso(0, 1.455, 0.016), y = 1.484, z = p[2] + 0.004; this.m.both(() => { this.m.grid(10, 7, (u, v) => { const a = u * TAU, t = v, h = mix(0.006, 0.0215, ss(0.05, 0.8, t)) * (t > 0.97 ? 0.75 : 1), d = mix(0.004, 0.0085, ss(0, 0.6, t)) * (t > 0.97 ? 0.4 : 1); return [0.004 + t * 0.044, y + Math.sin(a) * h * (1 + 0.08 * Math.sin(t * 9)), z + Math.cos(a) * d - 0.012 * t * t]; }, { m: M.satin, col: o.col, w: 'chest' }); }); this.m.grid(8, 5, (u, v) => { const a = u * TAU, t = v * Math.PI; return [Math.sin(a) * Math.sin(t) * 0.008, y + Math.cos(t) * 0.0095, z + 0.003 + Math.cos(a) * Math.sin(t) * 0.0085]; }, { m: M.satin, col: shade(o.col, 0.85), w: 'chest' }); return this; }
  /* Knopfleiste, Reissverschluss */
  buttons(o) { const { y0, y1, n = 5, off = 0.012, col = 0xe8e2d4, r = 0.0055, x = 0, m = M.plastic } = o; for (let i = 0; i < n; i++) { const y = mix(y0, y1, n > 1 ? i / (n - 1) : 0), p = this.b.torso(x, y, off); this.m.grid(8, 3, (u, v) => { const a = u * TAU, q = [r, r * 0.95, r * 0.75, 0][Math.round(v * 3)]; return [p[0] + Math.cos(a) * q, p[1] + Math.sin(a) * q, p[2] + [0, 0.0018, 0.0026, 0.002][Math.round(v * 3)]]; }, { m, col, w: this.W.torso, flip: null }); } return this; }
  placket(o) { const { y0, y1, off = 0.011, wid = 0.0165, col, m = M.cloth } = o, path = [], up = [], N = 12; for (let i = 0; i <= N; i++) { const p = this.b.torso(0, mix(y0, y1, i / N), off); path.push(p); up.push([0, 0, 1]); } this.m.lock(path, up, () => wid, () => 0.0022, { m, col, w: this.W.torso, seg: 6 }); return this; }

  /* Fläche aus der Bildtafel (Abzeichen), aufs Kleid gelegt: Mitte (a, y) auf dem Rumpf oder Arm */
  decal(name, o) {
    const { on = 'torso', a = 0.5, y = 1.33, w = 0.05, h = 0.05, off = 0.014, col = 0xffffff, glow = 0, metal = 0, rough = 0.55, flat = false } = o, B = this.b, [u0, v0, u1, v1] = cell(name), fn = on === 'torso' ? B.torso : on === 'arm' ? B.arm : B.leg, c = fn(a, y, off), q = fn(a + 0.05, y, off), rr = Math.hypot(q[0] - c[0], q[2] - c[2]) / 0.05;
    this.m.grid(flat ? 2 : 10, 5, (u, v) => fn(a + (u - 0.5) * w / rr, y + (v - 0.5) * h, off), { wrap: false, flip: false, w: on === 'torso' ? this.W.torso : on === 'arm' ? this.W.armL : this.W.legL, m: [rough, metal, glow, 9], col, uv: (u, v) => [mix(u0, u1, u), mix(v0, v1, v)] });
    return this;
  }
  /* Tasche / Klappe auf dem Rumpf */
  pocket(o) { const { a = 0.5, y = 1.3, w = 0.085, h = 0.08, off = 0.012, d = 0.007, col, m = M.cloth, flap } = o, B = this.b, c = B.torso(a, y), q = B.torso(a + 0.05, y), rr = Math.hypot(q[0] - c[0], q[2] - c[2]) / 0.05;
    const box = (yy, ww, hh, dd, cc) => this.m.grid(8, 6, (u, v) => { const e = Math.min(1, 3.2 * Math.min(u, 1 - u)) ** 0.5 * Math.min(1, 4 * Math.min(v, 1 - v)) ** 0.5; return B.torso(a + (u - 0.5) * ww / rr, yy + (v - 0.5) * hh, off - 0.003 + (dd + 0.003) * e); }, { wrap: false, flip: false, w: this.W.torso, m, col: (p, u, v) => shade(cc, Math.min(u, 1 - u, v, 1 - v) < 0.02 ? 0.55 : 1) });
    box(y, w, h, d, col); if (flap != null) box(y + h * 0.36, w * 1.05, h * 0.34, d + 0.004, flap); return this; }
  /* Riemen über die Schulter: von Hüfte (a0, y0) über die Schulter zur anderen Hüfte */
  /* Senkrechter Streifen auf dem Oberteil (Reflexstreifen): x0..x1 seitlich, y0..y1, vorn oder hinten */
  stripe({ x0, x1, y0, y1, off, back = false, col, m = M.cloth }) {
    const B = this.b, at = (x, y) => { let a = Math.asin(clamp(x / 0.17)); for (let i = 0; i < 6; i++) a += (x - B.torso(a, y, off)[0]) * 5; const p = B.torso(back ? Math.PI - a : a, y, off); return p; };
    this.m.grid(3, 22, (u, v) => at(mix(x0, x1, u), mix(y0, y1, v)), { wrap: false, flip: back, w: this.W.torso, m, col }); return this;
  }
  strap(o) { const { a0 = -0.7, y0 = 1.08, side = 1, off = 0.018, wid = 0.018, col = 0x3a2616, m = M.leather, back = true, a1 = Math.PI + 0.7 } = o, path = [], up = [], B = this.b, S = 0.085 * side, add = (a, y) => { const p = B.torso(a, y, off), q = B.torso(a, y, off + 0.01); path.push(p); up.push([(q[0] - p[0]) * 100, (q[1] - p[1]) * 100, (q[2] - p[2]) * 100]); };
    const aS = Math.asin(clamp(S / B.dims(1.45)[0], -0.95, 0.95)); for (let i = 0; i <= 10; i++) { const t = i / 10; add(mix(a0, aS * 0.9, t), mix(y0, 1.44, t)); } add(side * Math.PI / 2 * 0.8, 1.468); if (back) for (let i = 0; i <= 10; i++) { const t = i / 10; add(mix(side * Math.PI - aS * 0.9, side > 0 ? a1 : -a1, t) , mix(1.45, y0, t)); }
    this.m.lock(path, up, () => wid, () => 0.003, { m, col, w: this.W.torso, seg: 6 }); return this; }

  /* Schuhe und Stiefel. type: 'schuh' | 'stiefel' | 'sneaker'; shaft: Höhe des Schafts */
  shoes(o) {
    const { col, sole = 0x1b1a19, m = M.leather, shaft = 0.1, off = 0.007, size = 1, trim, cuff } = o, B = this.b, k = size * mix(1, 0.9, B.fem);
    const zf = curve([[0, 0.172], [0.012, 0.18], [0.03, 0.178], [0.045, 0.165], [0.06, 0.128], [0.075, 0.085], [0.095, 0.056], [0.12, 0.046]]), zb = curve([[0, -0.072], [0.03, -0.079], [0.06, -0.077], [0.09, -0.068], [0.12, -0.062]]), hw = curve([[0, 0.044], [0.012, 0.049], [0.035, 0.0485], [0.06, 0.044], [0.09, 0.04], [0.12, 0.041]]);
    this.m.both(() => {
      const cx = 0.087 + (B.legK - 1) * 0.04, foot = (a, y, e) => { const f = zf(y) * k + e, b = zb(y) * k - e, c = Math.cos(a), s = Math.sin(a), mid = (f + b) / 2 + 0.016 * k, z = c > 0 ? mid + (f - mid) * Math.pow(c, 0.9) : mid + (b - mid) * Math.pow(-c, 0.75), t = clamp((z - b) / (f - b)), W = (hw(y) * k + e) * (0.82 + 0.2 * Math.sin(t * Math.PI * 0.9) + 0.06 * t); return [cx + s * W + 0.008 * t * t * (1 - t) * 4 * 0.4, y, z]; };
      const w = (p) => { const f = ss(0.07, 0.14, p[1]); return [['anL', 1 - f], ['knL', f]]; };
      this.m.grid(22, 6, (u, v, i, j) => { const q = [[0, 0], [0.0005, -0.012], [0.003, 0.001], [0.012, 0.0035], [0.02, 0.0035], [0.024, 0.002], [0.024, -0.004]][j], a = u * TAU; return j === 0 ? [cx, 0.0005, 0.045 * k] : foot(a, q[0], q[1]); }, { w: 'anL', m: M.rubber, col: sole });
      const n = shaft > 0.13 ? 18 : 11, top = shaft; this.m.grid(22, n, (u, v, i, j) => {
        const a = u * TAU, t = clamp(j / (n - 1)), y = mix(0.02, top, t ** 1.1), e = 0.0015 + (j === n ? -0.006 : 0); if (y < 0.1) return foot(a, y, e); const f = foot(a, 0.1, e), l = B.leg(a, y, off + 0.0065 + 0.002 * noise(Math.sin(a) * 2, y * 30, Math.cos(a) * 2) + (j === n ? -0.006 : 0)), g = ss(0.1, 0.17, y); return [mix(f[0], l[0], g), y - (j === n ? 0.004 : 0), mix(f[2], l[2], g)];
      }, { w, m, col: (p, u, v) => { const toe = p[2] > 0.12 * k && p[1] < 0.06; return trim != null && toe ? rgb(trim) : shade(col, 0.92 + 0.1 * ss(0.02, 0.06, p[1])); } });
      if (cuff != null) this.band((a, y) => B.leg(a, y, 0), top - 0.035, top + 0.004, off + 0.013, cuff, this.W.legL, m, 20);
      if (o.laces != null) for (let i = 0; i < 4; i++) { const y = 0.066 + i * 0.012, z = zf(y) * k + 0.004; this.m.lock([[cx - 0.018, y - 0.004, z - 0.009], [cx, y, z + 0.001], [cx + 0.018, y - 0.004, z - 0.009]], [[0, 0.7, 0.7], [0, 0.7, 0.7], [0, 0.7, 0.7]], () => 0.0028, () => 0.0018, { m: M.cloth, col: o.laces, w, seg: 4 }); }
      if (o.straps != null) for (const y of [0.13, shaft - 0.05]) this.band((a, q) => { const f = foot(a, 0.1, 0), l = B.leg(a, q, 0), g = ss(0.1, 0.17, q); return [mix(f[0], l[0], g), q, mix(f[2], l[2], g)]; }, y, y + 0.018, off + 0.012, o.straps, w, M.leather, 20);
    });
    return this;
  }
  /* Handschuhe: Stulpe; die Finger färbt die Hand selbst (npc.js) */
  gauntlet(o) { this.m.both(() => { this.band((a, y) => this.b.arm(a, y, 0), 0.9, o.to ?? 1.0, o.off ?? 0.016, o.col, this.W.armL, o.m || M.leather, 16); }); return this; }
}
export { wrapA, TAU, curve, mix, ss, clamp, blend, shade, noise, rgb, M };
