/* Bahnen (Prompt 08): wo jeder Körper eines Sternsystems zu einer Spielzeit steht.
   Koordinaten: Ekliptik-Rahmen des Systems in Kilometern, Stern in der Mitte, z = Norden der Bahnebene.
   - Planeten und Gürtel-Brocken: Kreisbahnen, Umlauf 60 Spieltage × (Abstand in AE)^1,5, Startwinkel aus dem Generator.
   - Monde: Kreisbahn um ihren Planeten, leicht geneigt (Luna: 8 Tage wie bisher).
   - Kometen: lange Ellipsen (Kepler-Gleichung), gekürzte Umlaufzeit, damit man sie durchs System ziehen sieht.
   Die Zeit ist dieselbe Zahl wie die Uhr der Welt (Tage seit Beginn, js/world/daycycle.js).
   Läuft ohne three.js. */

export const AU_KM = 1.5e8;
const YEAR_DAYS = 60;                     // ein Umlauf der Erde in Spieltagen
const RAD = Math.PI / 180;

export const planetPeriod = (au) => YEAR_DAYS * Math.pow(Math.max(0.05, au), 1.5);
export const moonPeriod = (m) => Math.min(32, Math.max(2, 8 * Math.pow((m.orbitKm || 67000) / 67000, 0.75)));

/* Kepler: Lage auf der Ellipse zur mittleren Anomalie M (Newton-Verfahren, auch für sehr lange Ellipsen) */
function kepler(M, e) {
  let E = e > 0.8 ? Math.PI : M;
  for (let i = 0; i < 12; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return E;
}

/* Kometen-Bahn: Lage (km) zur Zeit day */
function cometPos(c, day, out) {
  const o = c.comet, a = (o.peri + o.apo) / 2 * AU_KM, e = (o.apo - o.peri) / (o.apo + o.peri);
  const M = 2 * Math.PI * (day / o.period + o.phase);
  const E = kepler(((M % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), e);
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const w = o.argDeg * RAD, i = o.incDeg * RAD;
  const xr = x * Math.cos(w) - y * Math.sin(w), yr = x * Math.sin(w) + y * Math.cos(w);
  out[0] = xr; out[1] = yr * Math.cos(i); out[2] = yr * Math.sin(i);
  return out;
}

/* Lage eines Körpers (km, Ekliptik-Rahmen). sys = volles System (galaxy.getSystem) */
export function bodyPos(sys, b, day, out = [0, 0, 0]) {
  if (b.comet) return cometPos(b, day, out);
  if (b.moon) {
    const p = sys.planets.find((x) => x.name === b.parentName);
    bodyPos(sys, p, day, out);
    const a = (b.orbitDeg || 0) * RAD + 2 * Math.PI * day / moonPeriod(b), tilt = 5 * RAD, r = b.orbitKm || 67000;
    out[0] += Math.cos(a) * r; out[1] += Math.sin(a) * r * Math.cos(tilt); out[2] += Math.sin(a) * r * Math.sin(tilt);
    return out;
  }
  const au = b.orbitAU || 1, a = (b.orbitDeg || 0) * RAD + 2 * Math.PI * day / planetPeriod(au);
  out[0] = Math.cos(a) * au * AU_KM; out[1] = Math.sin(a) * au * AU_KM; out[2] = 0;
  return out;
}

/* Abstand zum Stern in AE */
export function sunDistanceAU(sys, b, day) {
  const p = bodyPos(sys, b, day);
  return Math.hypot(p[0], p[1], p[2]) / AU_KM;
}

/* Aktivität eines Kometen (0 = ruhig, 1 = voller Schweif): beginnt innerhalb von ~4 AE */
export function cometActivity(sys, c, day) {
  const r = sunDistanceAU(sys, c, day);
  const k = Math.min(1, Math.max(0, (4.2 - r) / 3.4));
  return k * k * (3 - 2 * k);
}

/* Flugrichtung des Kometen (Einheitsvektor, Ekliptik) – der Staubschweif bleibt etwas zurück */
export function cometVelocityDir(sys, c, day, out = [0, 0, 0]) {
  const a = cometPos(c, day, [0, 0, 0]), b = cometPos(c, day + 0.02, [0, 0, 0]);
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1;
  out[0] = dx / l; out[1] = dy / l; out[2] = dz / l;
  return out;
}
