/* Form eines Planeten: Höhe und Bodenanteile an jedem Punkt der Kugel.
   Eingabe ist eine Richtung vom Planetenmittelpunkt (Einheitsvektor); gerechnet wird mit 3D-Rauschen an
   der Stelle Richtung × Radius (in Metern), dadurch gibt es keine Nähte und keine verzerrten Pole.
   Läuft ohne three.js: im Hauptprogramm (Physik, Pflanzen) und im Web Worker (Gelände-Kacheln) gleich.
   Dieselbe Funktion gilt für jede Entfernung – was man aus dem Orbit sieht, steht beim Landen genau dort.
   Prompt 05b: Kontinente und Ozeane, Gebirgsketten, Hochebenen mit Stufen, Flusstäler (in der Ebene mit
   Wasser), Einschlagkrater, Schneegrenze nach Breite und Höhe, Polkappen. Das Startgebiet ist immer Land. */
import { makeNoise } from '../core/noise.js';
import { mixSeed } from '../core/rng.js';

export const MAX_RELIEF = 6500;    // grösste Höhe über dem Radius (für Hüllkugeln der Kacheln); Wasser liegt auf 0
/* Drehachse des Planeten: der Startpunkt (Richtung +Y) liegt damit auf etwa 45° Breite */
export const PLANET_AXIS = [0, Math.SQRT1_2, Math.SQRT1_2];

export function createShape(seed, radius) {
  const R = radius;
  const nz = makeNoise(seed), nz2 = makeNoise(mixSeed(seed, 7)), nz3 = makeNoise(mixSeed(seed, 13));
  const nzC = makeNoise(mixSeed(seed, 31)), nzW = makeNoise(mixSeed(seed, 37)), nzM = makeNoise(mixSeed(seed, 41));
  const nzP = makeNoise(mixSeed(seed, 43)), nzR = makeNoise(mixSeed(seed, 47));
  const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const fbm = (n, x, y, z, oct) => { let a = 1, f = 1, s = 0, norm = 0; for (let o = 0; o < oct; o++) { s += a * n.n3(x * f, y * f, z * f); norm += a; a *= 0.5; f *= 2; } return s / norm; };
  const CRATER_CELL = 500e3;
  /* Hash aus Seed und vier ganzen Zahlen (wie mixSeed, aber ohne Array) */
  function hash4(a, b, c, e) {
    let h = Math.imul(0x9e3779b9 ^ seed, 0x85ebca6b);
    h = Math.imul(h ^ (a | 0), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    h = Math.imul(h ^ (b | 0), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    h = Math.imul(h ^ (c | 0), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    h = Math.imul(h ^ (e | 0), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
    return h >>> 0;
  }

  /* Kontinent-Wert: > 0 Land, < 0 Meer. Verzerrtes Rauschen (domain warp) gibt unregelmässige Küsten. */
  function continent(x, y, z, dy) {
    const s = 1 / 3.2e6, wx = fbm(nzW, x * s, y * s, z * s, 3), wz = fbm(nzW, x * s + 5.2, y * s - 1.3, z * s, 3);
    const k = 1 / 2.4e6;
    let c = fbm(nzC, x * k + wx * 0.55, y * k, z * k + wz * 0.55, 8) - 0.03;
    // Startgebiet (Richtung +Y): bis ~80 km sicher Land, bis 400 km weich auslaufend
    const boost = 1 - sstep(80e3, 400e3, Math.acos(Math.min(1, dy)) * R);
    if (boost > 0) c += (Math.max(c, 0.09) - c) * boost;
    contBoost = boost;
    return c;
  }
  let contBoost = 0;

  /* Einschlagkrater: höchstens einer je 500-km-Würfel, ganz in seinem Würfel (dann reicht ein Nachschlagen) */
  function crater(x, y, z) {
    const ix = Math.floor(x / CRATER_CELL), iy = Math.floor(y / CRATER_CELL), iz = Math.floor(z / CRATER_CELL);
    const hs = hash4(ix, iy, iz, 31);
    if ((hs & 1023) / 1024 > 0.45) return 0;
    // Zufallszahlen aus dem Hash, ohne Hilfsobjekte (läuft für jede Ecke jeder Kachel)
    const rad = 6e3 + 36e3 * hash4(hs, 1, 0, 0) / 4294967296;
    let cx = (ix + hash4(hs, 2, 0, 0) / 4294967296) * CRATER_CELL, cy = (iy + hash4(hs, 3, 0, 0) / 4294967296) * CRATER_CELL, cz = (iz + hash4(hs, 4, 0, 0) / 4294967296) * CRATER_CELL;
    const l = Math.hypot(cx, cy, cz) / R; cx /= l; cy /= l; cz /= l;          // auf die Kugel
    const m = rad * 1.7;
    if (cx - ix * CRATER_CELL < m || (ix + 1) * CRATER_CELL - cx < m || cy - iy * CRATER_CELL < m || (iy + 1) * CRATER_CELL - cy < m || cz - iz * CRATER_CELL < m || (iz + 1) * CRATER_CELL - cz < m) return 0;
    const q = Math.hypot(x - cx, y - cy, z - cz) / rad;
    if (q > 1.6) return 0;
    const depth = rad * (0.012 + 0.008 * hash4(hs, 5, 0, 0) / 4294967296);
    const bowl = q < 1 ? q * q - 1 : 0, rim = Math.exp(-(((q - 1) / 0.22) ** 2));
    const peak = rad > 22e3 ? Math.exp(-((q / 0.12) ** 2)) * 0.55 : 0;
    return (bowl + rim * 0.45 + peak) * depth;
  }

  /* Höhe in Metern über dem Radius (unter 0 = Meeresboden). dx,dy,dz: Richtung (Länge 1).
     detail: 0 lässt die feinsten Wellen weg (für weit entfernte, grobe Kacheln). */
  function height(dx, dy, dz, detail = 1) {
    const x = dx * R, y = dy * R, z = dz * R;
    const c = continent(x, y, z, dy), boost = contBoost;
    // Grundform: flache Küstenebenen, die ins Landesinnere ansteigen; Schelf und Tiefsee
    // (an der Küste steigt es zügig an, sonst entstehen kilometerbreite Sandflächen)
    const cu = Math.min(1, Math.abs(c) / 0.005), coast = 1 - (1 - cu) * (1 - cu);
    let h = c >= 0 ? 1150 * sstep(0, 0.42, c) + 55 * coast : -3800 * sstep(0, 0.28, -c) - 45 * coast;
    const land = sstep(-0.005, 0.03, c);

    // Hügel, Täler und Bergrücken der Gegend (wie bisher im Startgebiet)
    const big = fbm(nz, x / 1800, y / 1800, z / 1800, 4) * 60;
    const hills = fbm(nz, x / 360 + 11.3, y / 360, z / 360 - 4.1, 5) * 18;
    const rv0 = fbm(nz3, x / 2600, y / 2600, z / 2600, 4), rr = 1 - Math.sqrt(rv0 * rv0 + 0.0016);   // runde Bergrücken
    const ridge = rr * rr * rr * 220 * sstep(0.1, 0.45, nz3.n3(x / 6000 + 3, y / 6000, z / 6000));
    const fine = detail ? fbm(nz2, x / 30, y / 30, z / 30, 3) * 0.9 : 0;
    const valley = Math.abs(fbm(nz2, x / 900, y / 900, z / 900, 3));
    h += land * (big + hills * (0.4 + valley) + ridge - (1 - Math.min(1, valley * 3)) * 7) + fine;

    // Gebirgsketten: entlang der Null-Linien eines groben Rauschens (lange, schmale Bänder), darin Grate
    const cn = fbm(nzM, x / 1.7e6 + 3, y / 1.7e6, z / 1.7e6 - 2, 4);
    const chain = (1 - sstep(0, 0.1, Math.abs(cn))) * sstep(0.015, 0.1, c) * (1 - boost * 0.6);
    if (chain > 0.001) {
      let s = 0, a = 1, f = 1 / 42000, w = 1, norm = 0;
      const oct = detail ? 8 : 6;
      for (let o = 0; o < oct; o++) {
        // weicher Betrag (sqrt(n² + k)) statt |n|: runde Grate statt messerscharfer Kanten
        const nv = nzM.n3(x * f + o * 7.1, y * f - o * 3.3, z * f);
        let n = 1.05 - Math.sqrt(nv * nv + 0.0025);
        n *= n * w; w = Math.min(1, n * 1.7);
        s += n * a; norm += a; a *= 0.5; f *= 2.03;
      }
      h += chain * Math.pow(s / norm, 1.7) * 5200 + chain * chain * 250;     // hohe Grate, tiefe Täler dazwischen
    }

    // Hochebenen mit Stufen (Tafelberge) im Landesinneren
    const pm = sstep(0.3, 0.5, nzP.n3(x / 1.1e6, y / 1.1e6, z / 1.1e6)) * sstep(0.08, 0.16, c) * (1 - chain) * (1 - boost);
    if (pm > 0.001) {
      h += pm * 650;
      const st = 140, k = h / st, fl = Math.floor(k);
      h += ((fl + sstep(0.28, 0.72, k - fl)) * st - h) * pm * 0.7;     // Stufen mit gerundeter Kante und Hang statt Wand
    }

    // Flüsse: schmale Täler entlang der Null-Linien eines Rauschens; in der Ebene bis unter den Meeresspiegel (Wasser)
    const rv = 1 - Math.abs(fbm(nzR, x / 160e3, y / 160e3, z / 160e3, 4));
    if (rv > 0.85 && land > 0) {
      h -= sstep(0.85, 0.99, rv) * land * Math.min(Math.max(h, 0), 160) * 0.4;
      h -= sstep(0.972, 0.99, rv) * land * (Math.max(h, 0) + 4) * (1 - sstep(25, 60, h));
    }

    h += crater(x, y, z) * (1 - boost);
    return h;
  }

  /* Sichtbarer Boden: über dem Meer liegt die Wasseroberfläche auf Höhe 0 */
  function ground(dx, dy, dz, detail = 1) { return Math.max(0, height(dx, dy, dz, detail)); }

  /* Breite als Sinus (0 = Äquator, 1 = Pol) und Schneegrenze (m) */
  function snowLine(dx, dy, dz) {
    const lat = Math.abs(dx * PLANET_AXIS[0] + dy * PLANET_AXIS[1] + dz * PLANET_AXIS[2]);
    return 3300 - 3500 * sstep(0.74, 0.985, lat);
  }
  /* Meereis an den Polen */
  function ice(dx, dy, dz) {
    const lat = Math.abs(dx * PLANET_AXIS[0] + dy * PLANET_AXIS[1] + dz * PLANET_AXIS[2]);
    return sstep(0.968, 0.978, lat + nz.n3(dx * 40, dy * 40, dz * 40) * 0.008);
  }

  /* Anteile Gras / Erde / Fels / Sand / Schnee (out[0..4]); slope 0 = flach, 1 = senkrecht.
     spacing: Eckenabstand der Kachel (m). Flecken, die kleiner sind als dieser Abstand, würden aus der
     Höhe nur als Sprenkel flimmern – sie gehen in grobem Gitter in ihren Mittelwert über. */
  function weights(dx, dy, dz, slope, h, out = [0, 0, 0, 0, 0], spacing = 0) {
    const x = dx * R, y = dy * R, z = dz * R;
    const f = 1 - sstep(25, 220, spacing), fp = 1 - sstep(120, 900, spacing);
    const sl = snowLine(dx, dy, dz), tree = sl - 900;
    const wd = Math.min(spacing * 0.6, 1200);          // grobe Kacheln: weiche Übergänge (sonst Treppen zwischen den Ecken)
    const nH = nz.n3(x / 80, y / 80, z / 80) * f + nz2.n3(x / 2000, y / 2000, z / 2000) * (1 - f) * 0.6;
    let rock = sstep(0.42, 0.72, slope + nz2.n3(x / 40, y / 40, z / 40) * 0.12 * f) + sstep(tree - 300, tree + 500 + wd, h + nH * 120) * 0.75;
    rock = Math.min(1, rock);
    const patch = f ? sstep(0.35, 0.75, fbm(nz3, x / 70, y / 70, z / 70, 3) + 0.1 * nz2.n3(x / 9, y / 9, z / 9)) * f + 0.22 * (1 - f) : 0.22;
    const path = fp ? sstep(0.93, 0.985, 1 - Math.abs(nz.n3(x / 520, y / 520, z / 520))) * fp : 0;    // Trampelpfade
    const alpine = sstep(tree - 400, sl, h) * 0.5;
    let dirt = Math.min(1, Math.max(patch * 0.85, path) + alpine) * (1 - rock);
    let grass = Math.max(0, 1 - dirt - rock);
    // Sand an flachen Ufern
    const sand = (1 - sstep(2, 7 + wd * 0.02, h + nH * 2.5)) * (1 - sstep(0.12, 0.3, slope));
    grass *= 1 - sand; dirt *= 1 - sand; rock *= 1 - sand;
    // Schnee über der Schneegrenze (an steilen Wänden bleibt Fels), Meereis an den Polen
    // Ab etwa 40° Neigung hält sich kaum noch Schnee – dort zeigen sich die Felswände (mit etwas Rauschen, damit die Kante nicht glatt verläuft)
    let snow = sstep(sl - 160, sl + 160 + wd, h + nH * 140) * (1 - sstep(0.2, 0.36, slope + nH * 0.05));
    if (h < 0) snow = Math.max(snow, ice(dx, dy, dz));
    const k = 1 - snow;
    out[0] = grass * k; out[1] = dirt * k; out[2] = rock * k; out[3] = sand * k; out[4] = snow;
    return out;
  }

  /* Wasser an dieser Stelle (0/1, Meer ohne Eis) */
  function water(dx, dy, dz, h) { return h < 0 ? 1 - ice(dx, dy, dz) : 0; }

  /* Grossflächige Farbschwankung (Wiesen mal satter, mal trockener) */
  function tint(dx, dy, dz, out, spacing = 0) {
    const x = dx * R, y = dy * R, z = dz * R;
    const v = nz2.n3(x / 260, y / 260, z / 260) * (1 - sstep(150, 900, spacing)), v2 = spacing < 200 ? nz.n3(x / 55, y / 55, z / 55) * (1 - sstep(25, 200, spacing)) : 0;
    const v3 = nzW.n3(x / 90e3, y / 90e3, z / 90e3) * 0.12;      // ganze Landstriche etwas anders
    out[0] = 1 + v * 0.1 + v2 * 0.04 + v3; out[1] = 1 + v * 0.06 + v2 * 0.05 + v3 * 0.3; out[2] = 1 - v * 0.05 - v3 * 0.5;
    return out;
  }

  return { seed, radius, height, ground, weights, water, tint, snowLine, nz, nz2, nz3 };
}

/* ---------- Würfel-Kugel ----------
   6 Würfelseiten, jede mit Achsen U und V (V = U × N, damit die Dreiecke nach aussen zeigen). */
export const FACES = [
  { n: [1, 0, 0], u: [0, 1, 0] }, { n: [-1, 0, 0], u: [0, 1, 0] },
  { n: [0, 1, 0], u: [1, 0, 0] }, { n: [0, -1, 0], u: [1, 0, 0] },
  { n: [0, 0, 1], u: [1, 0, 0] }, { n: [0, 0, -1], u: [1, 0, 0] },
].map((f) => ({ ...f, v: [f.u[1] * f.n[2] - f.u[2] * f.n[1], f.u[2] * f.n[0] - f.u[0] * f.n[2], f.u[0] * f.n[1] - f.u[1] * f.n[0]] }));

/* Würfelpunkt (Seite, u, v in -1..1) → Richtung auf der Kugel (gleichmässig verteilt, „spherified cube“) */
export function cubeToSphere(face, u, v, out) {
  const F = FACES[face];
  const x = F.n[0] + u * F.u[0] + v * F.v[0], y = F.n[1] + u * F.u[1] + v * F.v[1], z = F.n[2] + u * F.u[2] + v * F.v[2];
  const x2 = x * x, y2 = y * y, z2 = z * z;
  out[0] = x * Math.sqrt(1 - y2 / 2 - z2 / 2 + y2 * z2 / 3);
  out[1] = y * Math.sqrt(1 - z2 / 2 - x2 / 2 + z2 * x2 / 3);
  out[2] = z * Math.sqrt(1 - x2 / 2 - y2 / 2 + x2 * y2 / 3);
  return out;
}
