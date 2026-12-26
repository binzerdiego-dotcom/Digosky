/* Form eines Planeten: Höhe und Bodenanteile an jedem Punkt der Kugel.
   Eingabe ist eine Richtung vom Planetenmittelpunkt (Einheitsvektor); gerechnet wird mit 3D-Rauschen an
   der Stelle Richtung × Radius (in Metern), dadurch gibt es keine Nähte und keine verzerrten Pole.
   Läuft ohne three.js: im Hauptprogramm (Physik, Pflanzen) und im Web Worker (Gelände-Kacheln) gleich.
   Dieselbe Funktion gilt für jede Entfernung – was man aus dem Orbit sieht, steht beim Landen genau dort.
   Prompt 05b: Kontinente und Ozeane, Gebirgsketten, Hochebenen mit Stufen, Flusstäler (in der Ebene mit
   Wasser), Einschlagkrater, Schneegrenze nach Breite und Höhe, Polkappen. Das Startgebiet ist immer Land.
   Prompt 05c: Regeln je Planetentyp aus dem Profil (js/world/planettypes.js): Dünenmeere, Canyons,
   Eisschollen, Vulkane mit Lava im Krater und Lavaflüssen, Inselketten, Kegelkarst, Kristallgrate,
   Pilzhut-Hügel, Terrassen, Kraterfelder; Flüssigkeit Wasser, Lava, Säure oder keine. */
import { makeNoise } from '../core/noise.js';
import { mixSeed } from '../core/rng.js';
import { terrainProfile } from './planettypes.js';

export const MAX_RELIEF = 6500;    // grösste Höhe über dem Radius (für Hüllkugeln der Kacheln); Wasser liegt auf 0
/* Drehachse des Planeten: der Startpunkt (Richtung +Y) liegt damit auf etwa 45° Breite */
export const PLANET_AXIS = [0, Math.SQRT1_2, Math.SQRT1_2];

export function createShape(seed, radius, profile = null) {
  const R = radius;
  const P = profile || terrainProfile(null);
  const SNOW = Number.isFinite(P.snow) ? P.snow : 1e7;
  const nz = makeNoise(seed), nz2 = makeNoise(mixSeed(seed, 7)), nz3 = makeNoise(mixSeed(seed, 13));
  const nzC = makeNoise(mixSeed(seed, 31)), nzW = makeNoise(mixSeed(seed, 37)), nzM = makeNoise(mixSeed(seed, 41));
  const nzP = makeNoise(mixSeed(seed, 43)), nzR = makeNoise(mixSeed(seed, 47));
  // Rauschen für die Formen der Planetentypen (nur benutzt, wenn der Typ sie hat)
  const nzX = makeNoise(mixSeed(seed, 53)), nzY = makeNoise(mixSeed(seed, 59));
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
  const U = 1 / 4294967296;

  /* Nach jedem height(): Liegt die Stelle in Lava ausserhalb des Meeres (Vulkankrater, Lavafluss)? */
  const info = { liquid: 0 };

  /* Kontinent-Wert: > 0 Land, < 0 Meer. Verzerrtes Rauschen (domain warp) gibt unregelmässige Küsten. */
  const [SL0, SL1] = P.startLand;
  function continent(x, y, z, dy) {
    const s = 1 / 3.2e6, wx = fbm(nzW, x * s, y * s, z * s, 3), wz = fbm(nzW, x * s + 5.2, y * s - 1.3, z * s, 3);
    const k = 1 / 2.4e6;
    let c = fbm(nzC, x * k + wx * 0.55, y * k, z * k + wz * 0.55, 8) - P.sea;
    // Inselketten: kleine Inseln entlang langer Bögen (Ozeanwelten)
    if (P.islands) {
      const arc = 1 - sstep(0, 0.18, Math.abs(fbm(nzY, x / 900e3, y / 900e3, z / 900e3, 3)));
      const isl = fbm(nzX, x / 60e3, y / 60e3, z / 60e3, 6);
      c = Math.max(c, (isl * 0.9 + arc * 0.42 - 0.5) * 0.5 * P.islands);
    }
    // Startgebiet (Richtung +Y): sicher Land, weich auslaufend
    const boost = 1 - sstep(SL0, SL1, Math.acos(Math.min(1, dy)) * R);
    if (boost > 0) c += (Math.max(c, 0.09) - c) * boost;
    contBoost = boost;
    return c;
  }
  let contBoost = 0;

  /* Einschlagkrater: höchstens einer je Würfel (Kantenlänge cell), ganz in seinem Würfel (dann reicht ein Nachschlagen) */
  function crater(x, y, z, cell, chance, r0, r1, salt) {
    const ix = Math.floor(x / cell), iy = Math.floor(y / cell), iz = Math.floor(z / cell);
    const hs = hash4(ix, iy, iz, salt);
    if ((hs & 1023) / 1024 > chance) return 0;
    // Zufallszahlen aus dem Hash, ohne Hilfsobjekte (läuft für jede Ecke jeder Kachel)
    const rad = r0 + (r1 - r0) * hash4(hs, 1, 0, 0) * U;
    let cx = (ix + hash4(hs, 2, 0, 0) * U) * cell, cy = (iy + hash4(hs, 3, 0, 0) * U) * cell, cz = (iz + hash4(hs, 4, 0, 0) * U) * cell;
    const l = Math.hypot(cx, cy, cz) / R; cx /= l; cy /= l; cz /= l;          // auf die Kugel
    const m = rad * 1.7;
    if (cx - ix * cell < m || (ix + 1) * cell - cx < m || cy - iy * cell < m || (iy + 1) * cell - cy < m || cz - iz * cell < m || (iz + 1) * cell - cz < m) return 0;
    const q = Math.hypot(x - cx, y - cy, z - cz) / rad;
    if (q > 1.6) return 0;
    const depth = rad * (0.012 + 0.008 * hash4(hs, 5, 0, 0) * U) * (salt !== 31 ? 2.5 : 1);    // kleine Krater (Kraterfelder) sind steiler
    const bowl = q < 1 ? q * q - 1 : 0, rim = Math.exp(-(((q - 1) / 0.22) ** 2));
    const peak = rad > 22e3 ? Math.exp(-((q / 0.12) ** 2)) * 0.55 : 0;
    return (bowl + rim * 0.45 + peak) * depth;
  }

  /* Vulkan: Kegel mit eingesenktem Krater, darin Lava (setzt info.liquid) */
  const VOLC_CELL = 300e3;
  function volcano(x, y, z) {
    const ix = Math.floor(x / VOLC_CELL), iy = Math.floor(y / VOLC_CELL), iz = Math.floor(z / VOLC_CELL);
    const hs = hash4(ix, iy, iz, 77);
    if ((hs & 1023) / 1024 > 0.6) return 0;
    const rad = 22e3 + 30e3 * hash4(hs, 1, 0, 0) * U, H = 1800 + 2600 * hash4(hs, 6, 0, 0) * U;
    let cx = (ix + hash4(hs, 2, 0, 0) * U) * VOLC_CELL, cy = (iy + hash4(hs, 3, 0, 0) * U) * VOLC_CELL, cz = (iz + hash4(hs, 4, 0, 0) * U) * VOLC_CELL;
    const l = Math.hypot(cx, cy, cz) / R; cx /= l; cy /= l; cz /= l;
    const m = rad * 1.3;
    if (cx - ix * VOLC_CELL < m || (ix + 1) * VOLC_CELL - cx < m || cy - iy * VOLC_CELL < m || (iy + 1) * VOLC_CELL - cy < m || cz - iz * VOLC_CELL < m || (iz + 1) * VOLC_CELL - cz < m) return 0;
    let q = Math.hypot(x - cx, y - cy, z - cz) / rad;
    if (q > 1.2) return 0;
    // Rinnen an den Flanken (Lavarinnen) brechen den glatten Kegel auf
    q *= 1 + 0.06 * nzY.n3(x / 2500, y / 2500, z / 2500);
    const cone = H * Math.pow(1 - sstep(0.08, 1.15, q), 1.7);
    const crater = 0.12;
    if (q < crater) {
      // Kraterboden: flach, mit Lava gefüllt
      const floor = H * Math.pow(1 - sstep(0.08, 1.15, crater), 1.7) - 260;
      const k = sstep(crater * 0.65, crater, q);
      if (k < 0.5) info.liquid = 1;
      return floor + (cone - floor) * k;
    }
    return cone;
  }

  /* Dünen-Gebiete (Sandmeere): 0..1 */
  function duneMask(x, y, z) { return sstep(0.02, 0.22, fbm(nzX, x / 450e3 + 3, y / 450e3, z / 450e3, 3)); }
  /* Maria (tote Welten ab ~500 km Radius): grosse, glatte, dunkle Basalt-Ebenen – aus dem All das Gesicht des Mondes */
  function mariaMask(x, y, z) {
    if (!P.maria) return 0;
    return sstep(0.06, 0.32, fbm(nzW, x / 320e3 + 5.3, y / 320e3, z / 320e3 - 1.7, 4)) * P.maria;
  }

  /* Höhe in Metern über dem Radius (unter 0 = Meeresboden). dx,dy,dz: Richtung (Länge 1).
     detail: 0 lässt die feinsten Wellen weg (für weit entfernte, grobe Kacheln). */
  function height(dx, dy, dz, detail = 1) {
    info.liquid = 0;
    if (P.noGround) return P.gasFloor;
    const x = dx * R, y = dy * R, z = dz * R;
    const c = continent(x, y, z, dy), boost = contBoost;
    // Grundform: flache Küstenebenen, die ins Landesinnere ansteigen; Schelf und Tiefsee
    // (an der Küste steigt es zügig an, sonst entstehen kilometerbreite Sandflächen)
    const cu = Math.min(1, Math.abs(c) / 0.005), coast = 1 - (1 - cu) * (1 - cu);
    let h = c >= 0 ? P.landH * sstep(0, 0.42, c) + 55 * coast : -P.deepH * sstep(0, 0.28, -c) - 45 * coast;
    const land = sstep(-0.005, 0.03, c);

    // Hügel, Täler und Bergrücken der Gegend (wie bisher im Startgebiet)
    const big = fbm(nz, x / 1800, y / 1800, z / 1800, 4) * 60;
    const hills = fbm(nz, x / 360 + 11.3, y / 360, z / 360 - 4.1, 5) * 18;
    const rv0 = fbm(nz3, x / 2600, y / 2600, z / 2600, 4), rr = 1 - Math.sqrt(rv0 * rv0 + 0.0016);   // runde Bergrücken
    const ridge = rr * rr * rr * 220 * sstep(0.1, 0.45, nz3.n3(x / 6000 + 3, y / 6000, z / 6000));
    const fine = detail ? fbm(nz2, x / 30, y / 30, z / 30, 3) * 0.9 : 0;
    const valley = Math.abs(fbm(nz2, x / 900, y / 900, z / 900, 3));
    h += land * (big + hills * (0.4 + valley) + ridge - (1 - Math.min(1, valley * 3)) * 7) * P.hills + fine;

    // Gebirgsketten: entlang der Null-Linien eines groben Rauschens (lange, schmale Bänder), darin Grate
    const cn = fbm(nzM, x / 1.7e6 + 3, y / 1.7e6, z / 1.7e6 - 2, 4);
    const chain = (1 - sstep(0, 0.1, Math.abs(cn))) * sstep(0.015, 0.1, c) * (1 - boost * 0.6) * Math.min(1, P.chains * 1.5);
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
      h += (chain * Math.pow(s / norm, 1.7) * 5200 + chain * chain * 250) * Math.min(1, P.chains);     // hohe Grate, tiefe Täler dazwischen
    }

    // Kegelkarst: runde, steile Türme in Gruppen (Dschungel)
    if (P.karst && land > 0) {
      const zone = sstep(-0.1, 0.25, nzY.n3(x / 40e3, y / 40e3, z / 40e3));
      if (zone > 0) {
        const t = sstep(0.2, 0.62, fbm(nzX, x / 650, y / 650, z / 650, 2));
        h += land * zone * Math.pow(t, 0.6) * 240 * P.karst;
      }
    }
    // Kristallgrate: scharfe, kantige Kämme (Kristallwelten), dazwischen glatte Ebenen
    if (P.spikes && land > 0) {
      const zone = sstep(-0.15, 0.3, nzY.n3(x / 70e3, y / 70e3, z / 70e3));
      if (zone > 0) {
        let s = 0, a = 1, f = 1 / 1400;
        const oct = detail ? 4 : 3;
        for (let o = 0; o < oct; o++) { let n = 1 - Math.abs(nzX.n3(x * f + o * 3.7, y * f, z * f - o * 1.9)); n = n * n * n * n; s += n * a; a *= 0.45; f *= 2.3; }
        h += land * zone * s * 420 * P.spikes;
      }
    }
    // Pilzhut-Hügel: runde Kuppen mit flachem Dach und steilem Rand, dazwischen weiche Buckel
    if (P.domes && land > 0) {
      const v = fbm(nzX, x / 1500, y / 1500, z / 1500, 3);
      h += land * P.domes * (sstep(0.12, 0.26, v) * 150 + sstep(-0.3, 0.5, nzY.n3(x / 300, y / 300, z / 300)) * 18);
    }

    // Hochebenen mit Stufen (Tafelberge) im Landesinneren
    const pk = P.plateaus > 1 ? (P.plateaus - 1) * 0.2 : 0;
    const pm = sstep(0.3 - pk, 0.5 - pk, nzP.n3(x / 1.1e6, y / 1.1e6, z / 1.1e6)) * sstep(0.08, 0.16, c) * (1 - chain) * (1 - boost) * Math.min(1, P.plateaus);
    if (pm > 0.001) {
      h += pm * 650;
      const st = P.step, k = h / st, fl = Math.floor(k);
      h += ((fl + sstep(0.28, 0.72, k - fl)) * st - h) * pm * 0.7;     // Stufen mit gerundeter Kante und Hang statt Wand
    }
    // Terrassen überall auf dem Land (exotische Welten)
    if (P.terraces && h > 0) {
      const st = 70 + 40 * nzY.n3(x / 20e3, y / 20e3, z / 20e3), k = h / st, fl = Math.floor(k);
      h += ((fl + sstep(0.35, 0.65, k - fl)) * st - h) * 0.8 * land * P.terraces;
    }

    // Dünenmeere: lange Dünenkämme quer zum Wind (Ebenen parallel durch die Kugel → am Ort parallele Kämme)
    if (P.dunes && land > 0) {
      const dm = duneMask(x, y, z) * land * (1 - chain);
      if (dm > 0.001) {
        const warp = fbm(nzY, x / 3000, y / 3000, z / 3000, 2) * 2.2;
        const ph = (x * 0.62 + y * 0.18 + z * 0.76) / 650 + warp;
        const f = ph - Math.floor(ph);
        const dune = f < 0.72 ? sstep(0, 0.72, f) : 1 - sstep(0.72, 1, f);       // flache Luvseite, steile Leeseite
        const ripple = detail ? Math.sin((x * 0.7 - z * 0.71) / 9) * 0.25 : 0;
        h += dm * (dune * 38 * (0.6 + 0.5 * nzX.n3(x / 5000, y / 5000, z / 5000)) + ripple) * P.dunes;
      }
    }

    // Flüsse: schmale Täler entlang der Null-Linien eines Rauschens; in der Ebene bis unter den Meeresspiegel (Wasser)
    if (P.rivers) {
      const rv = 1 - Math.abs(fbm(nzR, x / 160e3, y / 160e3, z / 160e3, 4));
      if (rv > 0.85 && land > 0) {
        h -= sstep(0.85, 0.99, rv) * land * Math.min(Math.max(h, 0), 160) * 0.4;
        h -= sstep(0.972, 0.99, rv) * land * (Math.max(h, 0) + 4) * (1 - sstep(25, 60, h));
      }
    }
    // Canyons: tiefe Schluchten mit Stufen in den Wänden
    if (P.canyons && h > 0) {
      const cv = 1 - Math.abs(fbm(nzY, x / 240e3 + 9, y / 240e3, z / 240e3, 4));
      if (cv > 0.9) {
        const depth = sstep(0.9, 0.975, cv) * 620 * P.canyons, st = 55, k = depth / st, fl = Math.floor(k);
        h -= (fl + sstep(0.15, 0.4, k - fl)) * st * Math.min(1, land * 2) * (1 - boost);
      }
    }
    // Lavaflüsse: schmale, flache Rinnen voller Lava, die über das ganze Land ziehen
    if (P.lavaRivers && land > 0) {
      const lv = 1 - Math.abs(fbm(nzR, x / 120e3, y / 120e3, z / 120e3, 4));
      if (lv > 0.94) {
        const bed = sstep(0.94, 0.975, lv);
        h -= bed * 12 * land;
        if (lv > 0.968) info.liquid = 1;
      }
    }

    // Maria: tiefer und glatter als das Hochland (Hügel werden flach geflossen)
    const mare = mariaMask(x, y, z);
    if (mare > 0) h = h * (1 - 0.8 * mare) - 650 * mare * (1 - boost);
    // Einschlagbecken (tote Welten): wenige, sehr grosse Krater, aus dem All gut zu sehen
    if (P.smallCraters) h += crater(x, y, z, 600e3, 0.9 * P.smallCraters, 30e3, 95e3, 43) * 0.45 * (1 - boost);
    const cr = P.craters ? crater(x, y, z, CRATER_CELL, Math.min(0.95, 0.45 * P.craters), 6e3, 42e3, 31) : 0;
    h += (cr + (P.smallCraters ? crater(x, y, z, 70e3, 0.85 * P.smallCraters, 2e3, 10e3, 37) + crater(x, y, z, 17e3, 0.7 * P.smallCraters, 400, 2800, 41) : 0)) * (1 - boost);
    // Kleine Körper (Komet, Asteroid): unregelmässige Form aus grobem Rauschen über die Richtung (nicht über Meter –
    // die Beulen sind so gross wie der Körper), dazu Krater, deren Grösse zum Radius passt
    if (P.lumpy) {
      const amp = Math.min(MAX_RELIEF * 0.9, R * 0.12) * P.lumpy;
      const lump = fbm(nzX, dx * 1.1 + 4.1, dy * 1.1, dz * 1.1 - 2.3, 4) * 1.4 + 0.35 * nzY.n3(dx * 3.1, dy * 3.1, dz * 3.1);
      h += amp * lump * (1 - boost * 0.85);
      // zerklüftete Oberfläche: Blöcke, Rinnen und Abbrüche (gratiges Rauschen) in zwei Grössen
      const rg = 1 - Math.abs(fbm(nzY, x / 1400 + 7, y / 1400, z / 1400, 4)), rg2 = 1 - Math.abs(nz2.n3(x / 220, y / 220, z / 220));
      h += (rg * rg * rg * 260 + rg2 * rg2 * 22) * (1 - boost * 0.6);
      h += crater(x, y, z, R * 0.55, 0.85, R * 0.05, R * 0.14, 43) * 0.5 * (1 - boost);
      h += (crater(x, y, z, 2600, 0.75, 140, 800, 37) + crater(x, y, z, 600, 0.6, 25, 180, 41)) * (1 - boost * 0.7);
    }
    if (P.volcanoes) {
      const v = volcano(x, y, z);
      if (v) h = Math.max(h, 0) + v * (1 - boost);
    }
    if (boost > 0.5) info.liquid = 0;           // am Startpunkt keine Lava
    return h;
  }

  /* Sichtbarer Boden zu einer schon bekannten Höhe: über dem Meer die Flüssigkeit auf Höhe 0, auf Eisschollen
     das Eis etwas darüber; ohne Flüssigkeit der Grund selbst */
  function surface(dx, dy, dz, h) {
    if (P.liquid === 'none') return h;
    if (h >= 0) return h;
    if (P.floes) return 1.1 * ice(dx, dy, dz);
    return 0;
  }
  function ground(dx, dy, dz, detail = 1) { return surface(dx, dy, dz, height(dx, dy, dz, detail)); }

  /* Breite als Sinus (0 = Äquator, 1 = Pol) und Schneegrenze (m) */
  function snowLine(dx, dy, dz) {
    const lat = Math.abs(dx * PLANET_AXIS[0] + dy * PLANET_AXIS[1] + dz * PLANET_AXIS[2]);
    return SNOW - 3500 * sstep(0.74, 0.985, lat);
  }
  /* Eis auf dem Meer: an den Polen (Erde), auf Eiswelten überall als Schollen mit Rissen und offenen Stellen */
  function ice(dx, dy, dz) {
    if (P.floes) {
      const x = dx * R, y = dy * R, z = dz * R;
      const crack = 1 - Math.abs(fbm(nzX, x / 900, y / 900, z / 900, 3)), crack2 = 1 - Math.abs(nzY.n3(x / 260, y / 260, z / 260));
      const open = sstep(-0.42, -0.3, fbm(nzY, x / 40e3, y / 40e3, z / 40e3, 3));
      return open * (1 - sstep(0.93, 0.975, crack)) * (1 - sstep(0.95, 0.985, crack2));
    }
    if (!P.polarIce) return 0;
    const lat = Math.abs(dx * PLANET_AXIS[0] + dy * PLANET_AXIS[1] + dz * PLANET_AXIS[2]);
    return sstep(0.968, 0.978, lat + nz.n3(dx * 40, dy * 40, dz * 40) * 0.008);
  }

  /* ---------- Biome (Prompt 07a) ----------
     Klima am Ort: Wärme aus Breite und Höhe, Feuchte aus grossräumigem Rauschen und der Nähe zu Küste und
     Flüssen, dazu das Wald-Rauschen. Daraus die Anteile der Biome (Summe 1) in bio[0..6]:
     0 Küste (Dünengras hinter dem Strand), 1 Wiese, 2 Wald, 3 Hochland (Heide an der Baumgrenze),
     4 Steppe (trocken), 5 Tundra (kalt), 6 Sumpf (nass, flach, tief gelegen).
     Grosse Massstäbe (Kilometer): von nahem ändert sich das Biom nicht plötzlich, aus dem All sieht man die
     Flecken von Wald, Steppe und Heide. */
  const nzB = makeNoise(mixSeed(seed, 61));
  /* Grossräumige Feuchte (ohne Höhe) und Wald-Rauschen: dasselbe Rauschen wie bisher für die Bäume,
     feuchte Gegenden haben mehr Wald. forestAt() braucht keine Höhe (schnell genug für jeden Baum-Versuch). */
  const baseMoist = (x, y, z) => 0.5 + 0.62 * fbm(nzB, x / 160e3 + 3.1, y / 160e3, z / 160e3, 3) + 0.16 * nzB.n3(x / 11e3 - 2, y / 11e3, z / 11e3) + P.moist;
  const forestOf = (x, y, z, m0) => fbm(nz3, x / 700 + 5, y / 700, z / 700, 4) + (m0 - 0.5) * 0.15;
  function forestAt(dx, dy, dz) { const x = dx * R, y = dy * R, z = dz * R; return forestOf(x, y, z, baseMoist(x, y, z)); }
  const bio = [0, 0, 0, 0, 0, 0, 0];
  const climate = { temp: 0, moist: 0, forest: 0 };
  function biome(dx, dy, dz, h, slope, out = bio) {
    const x = dx * R, y = dy * R, z = dz * R;
    const lat = Math.abs(dx * PLANET_AXIS[0] + dy * PLANET_AXIS[1] + dz * PLANET_AXIS[2]);
    const lat2 = lat * lat, temp = 1 - 0.8 * lat2 * lat2 - Math.max(0, h) / 4200 + P.temp + 0.08 * nzB.n3(x / 300e3, y / 300e3, z / 300e3);
    const moist0 = baseMoist(x, y, z);
    let moist = moist0 + (1 - sstep(4, 90, h)) * 0.14;                     // nahe am Wasser feuchter
    if (P.rivers) {
      const rv = 1 - Math.abs(fbm(nzR, x / 160e3, y / 160e3, z / 160e3, 4));
      moist += sstep(0.9, 0.985, rv) * 0.3;                                   // Flusstäler
    }
    const forest = forestOf(x, y, z, moist0);
    climate.temp = temp; climate.moist = moist; climate.forest = forest;
    const sl = snowLine(dx, dy, dz), tree = sl - 900;
    const liquidSea = P.liquid === 'water' || P.liquid === 'acid';
    let rem = 1;
    const take = (v) => { const w = Math.max(0, Math.min(1, v)) * rem; rem -= w; return w; };
    const tundra = take(1 - sstep(0.15, 0.35, temp));
    const high = take(Number.isFinite(sl) ? sstep(tree - 700, tree - 120, h + nzB.n3(x / 900, y / 900, z / 900) * 160) : 0);
    const coast = take(liquidSea && P.sandBand ? 1 - sstep(9 * P.sandBand, 26 * P.sandBand, h) : 0);
    const swamp = take(P.liquid === 'none' ? 0 : sstep(0.7, 0.86, moist) * (1 - sstep(50, 180, h)) * (1 - sstep(0.03, 0.1, slope)));
    const steppe = take(1 - sstep(0.2, 0.36, moist));
    const wood = take(sstep(0.02, 0.2, forest));
    out[0] = coast; out[1] = rem; out[2] = wood; out[3] = high; out[4] = steppe; out[5] = tundra; out[6] = swamp;
    return out;
  }

  /* Anteile Gras / Erde / Fels / Sand / Schnee (out[0..4]); slope 0 = flach, 1 = senkrecht.
     spacing: Eckenabstand der Kachel (m). Flecken, die kleiner sind als dieser Abstand, würden aus der
     Höhe nur als Sprenkel flimmern – sie gehen in grobem Gitter in ihren Mittelwert über.
     Rechnet nebenbei die Biome (in bio, siehe oben). */
  function weights(dx, dy, dz, slope, h, out = [0, 0, 0, 0, 0], spacing = 0) {
    const x = dx * R, y = dy * R, z = dz * R;
    const f = 1 - sstep(25, 220, spacing), fp = 1 - sstep(120, 900, spacing);
    const sl = snowLine(dx, dy, dz), tree = sl - 900;
    const wd = Math.min(spacing * 0.6, 1200);          // grobe Kacheln: weiche Übergänge (sonst Treppen zwischen den Ecken)
    const nH = nz.n3(x / 80, y / 80, z / 80) * f + nz2.n3(x / 2000, y / 2000, z / 2000) * (1 - f) * 0.6;
    const B = biome(dx, dy, dz, h, slope);
    // Hochland: mehr Fels zwischen der Heide
    let rock = sstep(0.42 - B[3] * 0.1, 0.72, slope + nz2.n3(x / 40, y / 40, z / 40) * 0.12 * f) + sstep(tree - 300, tree + 500 + wd, h + nH * 120) * 0.75;
    rock = Math.min(1, rock + B[3] * sstep(0.5, 0.85, nz2.n3(x / 25, y / 25, z / 25) * f + 0.3) * 0.3);
    const patch = f ? sstep(0.35, 0.75, fbm(nz3, x / 70, y / 70, z / 70, 3) + 0.1 * nz2.n3(x / 9, y / 9, z / 9)) * f + 0.22 * (1 - f) : 0.22;
    const path = fp ? sstep(0.93, 0.985, 1 - Math.abs(nz.n3(x / 520, y / 520, z / 520))) * fp : 0;    // Trampelpfade
    const alpine = sstep(tree - 400, sl, h) * 0.5;
    // Waldboden (Laub und Nadeln), Tundra und Sumpf (Schlamm) zeigen mehr offenen Boden
    const litter = (B[2] * 0.45 + B[5] * 0.3 + B[6] * 0.35) * (f ? sstep(0.1, 0.6, nz3.n3(x / 14, y / 14, z / 14) + 0.45) : 0.55);
    let dirt = Math.min(1, Math.max(patch * 0.85, path, litter) + alpine) * (1 - rock);
    let grass = Math.max(0, 1 - dirt - rock);
    // Karge Welten: statt Bewuchs nackter Boden (bei teilweise kargen bleiben Flecken mit Bewuchs)
    if (P.barren) {
      const keep = P.barren < 1 ? sstep(0.25, 0.6, nz3.n3(x / 900, y / 900, z / 900) * (1 - P.barren) * 2.5 + nH * 0.2) : 0;
      const moved = grass * (1 - keep);
      grass -= moved; dirt += moved;
    }
    // Sand an flachen Ufern (bei Welten ohne Flüssigkeit nicht)
    let sand = P.sandBand ? (1 - sstep(2 * P.sandBand, (7 + wd * 0.02) * P.sandBand, h + nH * 2.5)) * (1 - sstep(0.12, 0.3, slope)) : 0;
    // Dünen und Sandmeere
    if (P.dunes) sand = Math.max(sand, sstep(0.25, 0.7, duneMask(x, y, z)) * (1 - sstep(0.2, 0.4, slope)) * (1 - sstep(600, 1100, h)));
    // Kristallwelten: glitzernde Salz- und Glasflächen in den Senken
    if (P.spikes) sand = Math.max(sand, sstep(0.2, 0.5, -nzY.n3(x / 70e3, y / 70e3, z / 70e3)) * (1 - sstep(0.1, 0.3, slope)) * (1 - sstep(200, 500, h)));
    grass *= 1 - sand; dirt *= 1 - sand; rock *= 1 - sand;
    // Schnee über der Schneegrenze (an steilen Wänden bleibt Fels), Meereis an den Polen
    // Ab etwa 40° Neigung hält sich kaum noch Schnee – dort zeigen sich die Felswände (mit etwas Rauschen, damit die Kante nicht glatt verläuft)
    let snow = sstep(sl - 160, sl + 160 + wd, h + nH * 140) * (1 - sstep(0.2, 0.36, slope + nH * 0.05));
    // Kometen: Eis in Flecken auf der dunklen Kruste, an steilen Abbrüchen frisch freigelegt, in Senken gesammelt
    if (P.iceSpots) {
      const spot = sstep(0.4, 0.58, fbm(nzY, x / 420, y / 420, z / 420, 3) + nH * 0.12) * sstep(-0.2, 0.3, nzX.n3(x / 3000, y / 3000, z / 3000));
      const cliff = sstep(0.5, 0.8, slope) * sstep(0.25, 0.5, nz3.n3(x / 140, y / 140, z / 140));
      snow = Math.max(snow, Math.min(0.9, spot * 0.8 + cliff * 0.6) * P.iceSpots);
    }
    if (h < 0 && P.liquid !== 'none') snow = Math.max(snow, ice(dx, dy, dz));
    const k = 1 - snow;
    out[0] = grass * k; out[1] = dirt * k; out[2] = rock * k; out[3] = sand * k; out[4] = snow;
    return out;
  }

  /* Flüssigkeit an dieser Stelle (0/1, Meer ohne Eis); Lava in Kratern und Rinnen zählt nur über info.liquid */
  function water(dx, dy, dz, h) { return h < 0 && P.liquid !== 'none' ? 1 - ice(dx, dy, dz) : 0; }

  /* Grossflächige Farbschwankung (Wiesen mal satter, mal trockener) */
  function tint(dx, dy, dz, out, spacing = 0) {
    const x = dx * R, y = dy * R, z = dz * R;
    const v = nz2.n3(x / 260, y / 260, z / 260) * (1 - sstep(150, 900, spacing)), v2 = spacing < 200 ? nz.n3(x / 55, y / 55, z / 55) * (1 - sstep(25, 200, spacing)) : 0;
    const v3 = nzW.n3(x / 90e3, y / 90e3, z / 90e3) * 0.12;      // ganze Landstriche etwas anders
    out[0] = 1 + v * 0.1 + v2 * 0.04 + v3; out[1] = 1 + v * 0.06 + v2 * 0.05 + v3 * 0.3; out[2] = 1 - v * 0.05 - v3 * 0.5;
    if (P.maria) {
      // Maria dunkel und leicht bläulich, Hochland heller (wie die hellen und dunklen Flecken eines Mondes)
      const m = mariaMask(x, y, z), hi = 1 + 0.18 * (1 - m);
      out[0] *= (1 - 0.5 * m) * hi; out[1] *= (1 - 0.48 * m) * hi; out[2] *= (1 - 0.42 * m) * hi;
    }
    return out;
  }

  /* Wiesen-Ton an einer Stelle: -1 = saftig und dunkel, +1 = trocken und gelblich. Drei Massstäbe (ganze Hänge,
     Flecken von 100 m, kleine Flecken von 20 m), damit eine Wiese weder aus der Nähe noch vom Berg gegenüber
     einfarbig wirkt. Boden (tilebuild.js) und Gras (florabuild.js) fragen dieselbe Funktion, darum passen ihre
     Flecken genau aufeinander. spacing wie bei weights(): Flecken unter dem Eckenabstand gehen in den Mittelwert. */
  function meadow(dx, dy, dz, spacing = 0) {
    const x = dx * R, y = dy * R, z = dz * R;
    let v = nzW.n3(x / 430, y / 430, z / 430) * 0.5 * (1 - sstep(250, 1500, spacing));
    if (spacing < 400) v += nz2.n3(x / 95, y / 95, z / 95) * 0.42 * (1 - sstep(60, 400, spacing));
    if (spacing < 80) v += nz3.n3(x / 19, y / 19, z / 19) * 0.34 * (1 - sstep(10, 80, spacing));
    return Math.max(-1, Math.min(1, v * 1.25));
  }

  return { seed, radius, profile: P, info, height, ground, surface, weights, biome, bio, climate, forestAt, water, ice, tint, meadow, snowLine, nz, nz2, nz3, nzB };
}

/* ---------- Farbe des Bewuchses je Biom ----------
   Faktor auf die Bewuchs-Farbe (Boden und Gras gleich, damit das Gras in den Boden übergeht) und Nässe
   des Bodens. Reihenfolge wie bio[]: Küste, Wiese, Wald, Hochland, Steppe, Tundra, Sumpf. */
const BIOME_TINT = [
  [1.3, 1.18, 0.9],     // Küste: helles, graugrünes Dünengras
  [1.2, 1.12, 0.93],    // Wiese: helles, leicht gelbliches Grün (passt zum Gras am Rand der Gras-Fläche)
  [0.66, 0.8, 0.7],     // Wald: dunkler, kühler Waldboden
  [1.12, 0.84, 0.78],   // Hochland: olivbraune Heide
  [1.95, 1.3, 0.52],    // Steppe: trockenes, strohiges Gelbgrün
  [1.25, 1.02, 0.9],    // Tundra: blasses Braungrün
  [0.68, 0.86, 0.5],    // Sumpf: dunkles, sattes Grün
];
const BIOME_WET = [0.15, 0, 0.25, 0, 0, 0.2, 0.85];
/* Biom-Anteile → Farb-Faktor (out[0..2]) und Nässe (out[3]). Auf fremden Planeten nur halb so stark umgefärbt
   (deren Bewuchs hat eine eigene Farbe; die Biome ändern dort vor allem die Helligkeit). */
export function biomeTint(B, earth, out) {
  let r = 0, g = 0, b = 0, w = 0;
  for (let i = 0; i < 7; i++) { const t = BIOME_TINT[i], k = B[i]; r += t[0] * k; g += t[1] * k; b += t[2] * k; w += BIOME_WET[i] * k; }
  if (!earth) {
    const l = r * 0.2126 + g * 0.7152 + b * 0.0722;
    r = (r + l) / 2; g = (g + l) / 2; b = (b + l) / 2;
  }
  out[0] = r; out[1] = g; out[2] = b; out[3] = w;
  return out;
}

/* Wiesen-Ton (shape.meadow, -1 saftig … +1 trocken) → Farb-Faktor auf den Bewuchs: trockene Flecken heller und
   gelblich, saftige dunkler und kühler. Auf fremden Planeten schwächer (ihr Bewuchs hat eine eigene Farbe). */
export function meadowTint(d, earth, out) {
  const k = earth ? 1 : 0.6, dry = Math.max(0, d) * k, lush = Math.max(0, -d) * k;
  out[0] = 1 + dry * 0.62 - lush * 0.24;
  out[1] = 1 + dry * 0.2 - lush * 0.13;
  out[2] = 1 + dry * 0.12 - lush * 0.1;
  return out;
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
