/* Menschen (Prompt 19a): Kopfform mit vielen Reglern (Breite, Kiefer, Kinn, Nase, Wangen, Brauen, Lippen, Alter),
   Gesichtsfarbe mit Wangenröte, Bartschatten und Lippenfarbe. Die Regler F liegen meist in −1..1 (0 = Durchschnitt). */
import { ell, sph, cap, su, sc, headMesh, eye, mouth, humanEar, brow, clamp, ss, mix, blend, noise, rgb } from './sculpt.js';

export const FACE0 = { fem: 0, wide: 0, long: 0, jaw: 0, chin: 0, cheek: 0, brow: 0, noseL: 0, noseW: 0, noseB: 0, eye: 0, eyeGap: 0, tilt: 0, lip: 0, mouthW: 0, smile: 0.95, age: 0, full: 0 };

/* Abstandsfunktion des Kopfes (x ≥ 0, gespiegelt). Alles in Metern. */
export function humanShape(F0) {
  const F = { ...FACE0, ...F0 }, m = 1 - F.fem;                    // m = 1 Mann, 0 Frau
  const wd = 1 + 0.05 * F.wide, ly = 0.006 * F.long;
  const jawX = (0.0395 + 0.004 * F.jaw + 0.005 * m + 0.003 * F.full) * wd, jawY = 0.004 - ly - 0.002 * F.jaw, chinY = -0.0305 - ly - 0.002 * m;
  const chinW = 0.010 + 0.004 * m + 0.004 * F.jaw, chinZ = 0.071 + 0.003 * F.chin, chinR = 0.0165 + 0.0012 * m;
  const browR = 0.0088 + 0.0016 * m + 0.0012 * F.brow, browZ = 0.0795 + 0.0022 * m + 0.0014 * F.brow;
  const chX = (0.0445 + 0.001 * F.fem) * wd, chR = 0.0205 + 0.003 * F.cheek + 0.003 * F.full;
  const nW = 0.0089 + 0.0016 * F.noseW + 0.0015 * m, nR = 0.86 + 0.14 * m, tipY = 0.0305 - 0.0025 * F.noseL - ly * 0.3 + 0.0015 * F.fem, tipZ = 0.1032 + 0.0022 * F.noseL + 0.0026 * m, bz = 0.0868 + 0.0022 * F.noseB + 0.001 * m;
  const E = { c: [0.0318 + 0.001 * F.eyeGap, 0.0695, 0.0722], r: 0.0147 + 0.0007 * F.eye + 0.0006 * F.fem };
  const f = (x, y, z) => {
    let d = ell(x, y, z, 0, 0.0985, -0.0125, 0.0755 * wd, 0.0865, 0.0955);                                 // Schädel
    d = su(d, ell(x, y, z, 0, 0.115, 0.022, 0.058 * wd, 0.055, 0.0655), 0.03);                             // Stirn
    d = su(d, ell(x, y, z, 0, 0.044, 0.024, 0.0595 * wd, 0.068, 0.0605), 0.035);                           // Mittelgesicht
    d = su(d, cap(x, y, z, jawX, jawY, 0.012, chinW, chinY, chinZ - 0.004, 0.0165, chinR), 0.034);         // Unterkiefer
    d = su(d, cap(x, y, z, jawX + 0.001, jawY, 0.01, 0.0515 * wd, 0.05, -0.002, 0.0155), 0.03);          // Kieferast
    d = su(d, ell(x, y, z, 0, 0.002, 0.057, 0.031, 0.036, 0.0365), 0.024);                                   // Mundbereich
    d = su(d, sph(x, y, z, chX, 0.0425, 0.0445, chR), 0.026);                                              // Jochbein
    d = su(d, sph(x, y, z, 0.033, 0.02, 0.053, 0.0185 + 0.004 * F.full), 0.028);                           // Wange
    d = su(d, cap(x, y, z, 0.007, 0.0845, browZ, 0.0455 * wd, 0.0865, 0.0585, browR, browR * 0.95), 0.016); // Brauenbogen
    d = sc(d, ell(x, y, z, 0.0335 + 0.001 * F.eyeGap, 0.069, 0.0985, 0.0195, 0.0145, 0.0205), 0.0135);     // Augenhöhle
    d = sc(d, sph(x, y, z, 0.092 * wd, 0.094, 0.05, 0.021), 0.03);                                         // Schläfe
    d = su(d, cap(x, y, z, 0, 0.079, bz, 0, tipY + 0.003, tipZ - 0.0015, 0.0062 * nR, 0.0088 * nR), 0.0125);         // Nasenrücken
    d = su(d, ell(x, y, z, 0, 0.049, 0.086, 0.0125 + 0.001 * F.noseW, 0.025, 0.0165), 0.014);                 // Nasenwurzel, zum Gesicht hin breit
    d = su(d, sph(x, y, z, 0, tipY, tipZ, (0.0092 + 0.0008 * F.noseW) * nR), 0.006);                              // Nasenspitze
    d = su(d, ell(x, y, z, nW, tipY - 0.0015, 0.0985, 0.0076 * nR, 0.0068 * nR, 0.0098), 0.006);                     // Nasenflügel
    d = sc(d, ell(x, y, z, nW * 0.62, tipY - 0.0078, 0.1025, 0.0036, 0.0042, 0.0056), 0.0022);             // Nasenloch
    d = sc(d, cap(x, y, z, 0.0, 0.0205 - ly * 0.6, 0.0975, 0, 0.0125 - ly, 0.096, 0.0032), 0.006);         // Rinne unter der Nase
    d = sc(d, cap(x, y, z, 0, -0.0145 - ly, 0.0985, 0.012, -0.0155 - ly, 0.0945, 0.0045), 0.01);           // unter der Unterlippe
    d = su(d, sph(x, y, z, chinW * 0.4, chinY - 0.001, chinZ + 0.001, 0.0135), 0.012);                     // Kinn
    if (F.age > 0) d = sc(d, cap(x, y, z, 0.0205, 0.026, 0.0915, 0.0305, 0.0, 0.0815, 0.0014 * F.age + 0.0006), 0.007);   // Nasolabialfalte
    d = su(d, sph(x, y, z, E.c[0], E.c[1], E.c[2], E.r - 0.0004), 0.0042);                                 // Augenkugel unter den Lidern
    d = su(d, cap(x, y, z, 0, 0.03, -0.022, 0, -0.16, -0.03, 0.043 + 0.008 * m, 0.045 + 0.013 * m), 0.022); // Hals
    d = su(d, cap(x, y, z, 0.046, 0.034, -0.026, 0.012, -0.12, 0.012, 0.0095), 0.02);                      // Halsmuskel
    if (m > 0.5) d = su(d, sph(x, y, z, 0, -0.075, 0.0205, 0.0095), 0.016);                                // Adamsapfel
    return d;
  };
  return { f, C: [0, 0.04, 0.0], bottom: -0.105, E, F, ear: [0.0665 * wd, 0.062, -0.005], tipY, ly, jaw: [0, 0.03, 0.002], eye: E.c, mouthY: 0.0025 - ly, top: 0.185, hair: 1 };
}

/* Kopf ins Netz setzen. look: Hautfarbe, Augenfarbe, Brauenfarbe, Lippen, Bartschatten, Schminke, Sommersprossen */
export function humanHead(mold, S, W, at, k, look) {
  const F = S.F, skin = look.skin, put = (p) => [p[0] * k + at[0], p[1] * k + at[1], p[2] * k + at[2]], dark = look.dark ?? 0;
  const q0 = rgb(skin), red = [q0[0] * 1.08, q0[1] * 0.62, q0[2] * 0.6], under = [q0[0] * 0.72, q0[1] * 0.55, q0[2] * 0.62], beard = blend(skin, look.hair ?? 0x2a2320, 0.55), make = look.makeup || 0;
  const jawW = (p, q) => {
    const j = ss(0.004 - S.ly, -0.004 - S.ly, q[1]) * ss(0.02, 0.055, q[2]) * ss(-0.062, -0.045, q[1]);
    const l = W.headskin(p); return j > 0.01 ? [...l.map(([b, w]) => [b, w * (1 - j)]), ['jaw', j]] : l;
  };
  headMesh(mold, S, at, k, {
    w: jawW, m: (p) => [p[1] > 0.0 && p[2] > 0.06 && Math.abs(p[0]) < 0.03 ? 0.5 : 0.58, 0, 0, 3],
    col: (p, n, occ) => {
      const x = Math.abs(p[0]), y = p[1], z = p[2];
      const cheek = Math.exp(-(((x - 0.043) / 0.018) ** 2) - (((y - 0.033) / 0.016) ** 2)) * (z > 0.02 ? 1 : 0), nose = Math.exp(-((x / 0.014) ** 2) - (((y - S.tipY) / 0.012) ** 2)) * ss(0.09, 0.1, z);
      let c = blend(skin, red, clamp(cheek * (0.5 + 0.5 * make) + nose * 0.45 + 0.12 * ss(-0.01, -0.04, y)));
      const e = Math.exp(-(((x - 0.033) / 0.016) ** 2) - (((y - 0.058) / 0.006) ** 2)) * (z > 0.05 ? 1 : 0); c = blend(c, under, e * (0.26 + 0.5 * F.age));
      if (make) { const l = Math.exp(-(((x - 0.036) / 0.016) ** 2) - (((y - 0.08) / 0.0065) ** 2)) * (z > 0.05 ? 1 : 0); c = blend(c, look.shadow ?? 0x7a4a5a, l * make * 0.8); }
      if (look.stubble) {                                                                                    // Bartschatten
        const line = 0.012 + 0.045 * ss(0.035, 0.066, x), b = ss(line + 0.008, line - 0.006, y) * ss(-0.075, -0.045, y + 0.25 * ss(0.05, 0.0, z) * 0.1) * ss(-0.012, 0.012, z);
        const lipz = Math.exp(-((x / 0.022) ** 2) - (((y - S.mouthY) / 0.009) ** 2)); c = blend(c, beard, look.stubble * b * (1 - 0.8 * lipz) * (0.75 + 0.35 * noise(p[0] * 300, y * 300, z * 300)));
      }
      if (look.freckles) { const q = noise(p[0] * 520, y * 520, z * 520), a = ss(0.52, 0.72, q) * Math.exp(-(((y - 0.042) / 0.017) ** 2)) * ss(0.055, 0.075, z); c = blend(c, 0x6a3018, a * look.freckles); }
      const nos = Math.exp(-(((x - 0.0062) / 0.0034) ** 2) - (((y - (S.tipY - 0.0072)) / 0.0032) ** 2)) * ss(0.092, 0.098, z); c = blend(c, 0x2a0e0a, nos * 0.8);
      return [c[0] * mix(1, occ, 0.75), c[1] * mix(1, occ, 0.95), c[2] * mix(1, occ, 0.95)];
    },
  });
  mold.both(() => {
    eye(mold, { ...S.E, skin: blend(skin, red, 0.12), iris: look.iris, up: 0.345 + 0.03 * F.eye + 0.04 * F.fem - 0.03 * F.age, low: 0.25 + 0.02 * F.eye, tilt: 0.1 + 0.05 * F.tilt, lashLen: F.fem > 0.5 ? 0.0042 : 0.0016, lashUp: F.fem > 0.5 ? 0.09 : 0.03, wide: 0.98 }, { put: (p) => put(p) });
    humanEar(mold, { at: S.ear, size: 0.92 + 0.06 * (1 - F.fem) + 0.08 * F.age, col: skin, put });
    if (look.brow !== null) brow(mold, S, { put, x0: 0.0115, x1: 0.0475, y: 0.0822 + 0.0012 * F.fem, arch: 0.0078 + 0.0012 * F.fem, drop: 0.0014, len: 0.0105, th: 0.0023 + 0.0008 * (1 - F.fem) + 0.0008 * F.brow, col: look.brow });
  });
  mouth(mold, S, { y: S.mouthY, w: 0.0258 + 0.0018 * F.mouthW, up: 0.0062 + 0.0014 * F.lip + 0.0008 * F.fem, low: 0.0086 + 0.0018 * F.lip + 0.0008 * F.fem, full: 0.0036 + 0.0009 * F.lip, smile: 0.0048 * F.smile, col: look.lips ?? [q0[0] * 0.8, q0[1] * 0.46, q0[2] * 0.44], gloss: look.gloss ?? 0.42 }, put, skin);
}
