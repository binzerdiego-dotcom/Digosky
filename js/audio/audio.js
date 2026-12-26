/* Klang (Prompt 06b): Wetter-Geräusche, im Browser erzeugt (WebAudio, keine Dateien).
   - Regen: Rauschen, hoch und tief gefiltert (Prasseln + dumpfes Rauschen)
   - Wind: tiefes Rauschen durch einen Bandpass, Böen durch langsames Schwanken von Lautstärke und Tonhöhe
   - Sand: Wind plus helles Zischen
   - Donner: Krachen (nah) und langes Grollen, leiser und dumpfer mit der Entfernung
   Der Browser erlaubt Klang erst nach der ersten Taste oder dem ersten Klick; vorher bleibt alles still.
   Lautstärke aus den Einstellungen (0..1), in Pause und Hauptmenü leise. */

let ctx = null, master = null, beds = null;
let volume = 0.81, active = false;
const pending = [];

function noiseBuffer(seconds, brown) {
  const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  let last = 0, seed = 12345;
  // eigener kleiner Zufall (Klang gehört nicht zur Welt, soll aber bei jedem Start gleich klingen)
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
  for (let i = 0; i < n; i++) {
    const w = rnd();
    if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
  }
  return buf;
}
function loop(buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; }
function filter(type, freq, q = 0.7) { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; }
function gain(v = 0) { const g = ctx.createGain(); g.gain.value = v; return g; }

function start() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = gain(0);
  master.connect(ctx.destination);
  const white = noiseBuffer(4, false), brown = noiseBuffer(6, true);
  // Regen
  const rainG = gain(), rainHi = filter('highpass', 900), rainLo = filter('lowpass', 7500);
  loop(white).connect(rainHi); rainHi.connect(rainLo); rainLo.connect(rainG);
  const rumbleG = gain(), rumbleF = filter('lowpass', 500);
  loop(brown).connect(rumbleF); rumbleF.connect(rumbleG);
  rainG.connect(master); rumbleG.connect(master);
  // Wind mit Böen
  const windG = gain(), windF = filter('bandpass', 420, 0.8);
  loop(brown).connect(windF); windF.connect(windG); windG.connect(master);
  // Sand-Zischen
  const hissG = gain(), hissF = filter('bandpass', 3800, 0.6);
  loop(white).connect(hissF); hissF.connect(hissG); hissG.connect(master);
  beds = { rainG, rumbleG, windG, windF, hissG, white, brown };
  for (const f of pending.splice(0)) f();
}

/* Beim ersten Klick oder Tastendruck starten (Regel des Browsers) */
export function initAudio() {
  const go = () => { start(); ctx?.resume(); };
  addEventListener('pointerdown', go, { once: false });
  addEventListener('keydown', go, { once: false });
}

/* Lautstärke aus den Einstellungen: Regler 0..1. Das Ohr hört nicht gleichmässig, darum wächst die Stärke mit
   dem Quadrat des Reglers (so ändert sich auch im unteren Bereich hörbar etwas). 90 % sind die 0,8 von früher. */
export const DEFAULT_VOLUME = 0.9;
export function setVolume(v) { const k = Math.max(0, Math.min(1, v)); volume = k * k; }

/* Kurzer Probeton für den Regler in den Einstellungen. Er geht am Hauptregler vorbei, denn der ist in der Pause
   und im Hauptmenü zu – sonst hörte man beim Einstellen nichts. */
export function volumeBlip() {
  if (!ctx) return;
  const now = ctx.currentTime, o = ctx.createOscillator(), g = gain(0);
  o.type = 'sine';
  o.frequency.setValueAtTime(660, now); o.frequency.setValueAtTime(990, now + 0.08);
  o.connect(g); g.connect(ctx.destination);
  g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.1 * volume, now + 0.012); g.gain.setTargetAtTime(0, now + 0.13, 0.06);
  o.start(now); o.stop(now + 0.6);
}

/* Pro Bild: Stärke der Geräusche (0..1). on = im Spiel und nicht pausiert */
let gustT = 0;
export function updateAudio(dt, w, on) {
  active = on;
  if (!ctx || !beds) return;
  const now = ctx.currentTime, T = 0.25;
  master.gain.setTargetAtTime(on ? volume : 0, now, 0.3);
  gustT += dt;
  const gust = 0.65 + 0.35 * Math.sin(gustT * 0.7) * Math.sin(gustT * 0.23 + 1.3);
  beds.rainG.gain.setTargetAtTime(w.rain * 0.32 + w.snow * 0.0, now, T);
  beds.rumbleG.gain.setTargetAtTime(w.rain * 0.22, now, T);
  beds.windG.gain.setTargetAtTime((0.04 + w.wind * 0.3 + w.sand * 0.35 + w.snow * 0.08) * gust, now, T);
  beds.windF.frequency.setTargetAtTime(260 + 380 * gust * (0.5 + w.wind * 0.5), now, T);
  beds.hissG.gain.setTargetAtTime(w.sand * 0.12 * gust, now, T);
}

/* Donner in dist Metern: Krachen (nur nah) und Grollen; je weiter, desto leiser und dumpfer */
export function thunder(dist) {
  if (!ctx) return;
  if (!active) return;
  const now = ctx.currentTime;
  const near = Math.max(0, 1 - dist / 4000), loud = Math.min(1, 1800 / Math.max(dist, 300));
  const src = ctx.createBufferSource(); src.buffer = beds.brown;
  const lp = filter('lowpass', 180 + 900 * near), g = gain(0);
  src.connect(lp); lp.connect(g); g.connect(master);
  const dur = 4 + dist / 1500;
  g.gain.setValueAtTime(0, now);
  g.gain.linearRampToValueAtTime(0.9 * loud, now + 0.08 + (1 - near) * 0.5);
  g.gain.setTargetAtTime(0.5 * loud, now + 0.4, 0.6);
  g.gain.setTargetAtTime(0, now + 1.2, dur * 0.3);
  src.start(now, Math.random() * 4);      // Startstelle im Rauschen: nur Klang, kein Welt-Inhalt
  src.stop(now + dur + 2);
  if (near > 0.1) {
    const c = ctx.createBufferSource(); c.buffer = beds.white;
    const hp = filter('highpass', 300), cg = gain(0);
    c.connect(hp); hp.connect(cg); cg.connect(master);
    cg.gain.setValueAtTime(0.5 * near, now);
    cg.gain.setTargetAtTime(0, now + 0.02, 0.12);
    c.start(now); c.stop(now + 1);
  }
}

/* ---------- Abbauen (Prompt 07c) ----------
   Abbau-Laser: zwei leicht verstimmte Sägezähne (Summen mit Schwebung) durch einen Tiefpass, dazu Knistern
   (Rauschen durch einen Bandpass, im Takt wackelnd). Härteres Gestein und Metall klingen heller.
   Dazu Einmal-Klänge: Zerbröseln (Fels), Rascheln (Pflanze) und ein kurzes Klingeln beim Aufsammeln. */
let laser = null;
function makeLaser() {
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = filter('lowpass', 900, 2), g = gain(0);
  o1.type = 'sawtooth'; o2.type = 'sawtooth'; o1.frequency.value = 92; o2.frequency.value = 138.6;
  o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(master);
  o1.start(); o2.start();
  const crackle = ctx.createBufferSource(); crackle.buffer = beds.white; crackle.loop = true;
  const bp = filter('bandpass', 2600, 1.2), cg = gain(0);
  crackle.connect(bp); bp.connect(cg); cg.connect(master); crackle.start();
  laser = { o1, o2, lp, g, bp, cg, t: 0 };
}
/* level 0..1 (0 = aus), bright 0..1 (Härte/Metall), dt für das Knistern */
export function setMining(level, bright = 0.3, dt = 0) {
  if (!ctx || !beds) return;
  if (!laser) { if (level <= 0) return; makeLaser(); }
  const now = ctx.currentTime, L = laser;
  L.t += dt;
  L.g.gain.setTargetAtTime(level * 0.07, now, 0.05);
  L.o1.frequency.setTargetAtTime(88 + bright * 40 + Math.sin(L.t * 9) * 3, now, 0.05);
  L.o2.frequency.setTargetAtTime((88 + bright * 40) * 1.505, now, 0.05);
  L.lp.frequency.setTargetAtTime(700 + bright * 1400 + Math.sin(L.t * 23) * 200, now, 0.04);
  const crack = 0.5 + 0.5 * Math.sin(L.t * 31) * Math.sin(L.t * 13.7);
  L.cg.gain.setTargetAtTime(level * (0.05 + crack * 0.09), now, 0.03);
  L.bp.frequency.setTargetAtTime(1800 + bright * 2600, now, 0.05);
}
/* Fels zerfällt (size: Grösse in m) */
export function crumble(size = 1) {
  if (!ctx || !active) return;
  const now = ctx.currentTime, k = Math.min(1, 0.5 + size * 0.25);
  const src = ctx.createBufferSource(); src.buffer = beds.brown;
  const lp = filter('lowpass', 700 - size * 120), g = gain(0);
  src.connect(lp); lp.connect(g); g.connect(master);
  g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.75 * k, now + 0.03); g.gain.setTargetAtTime(0, now + 0.1, 0.35);
  src.start(now, 1.3); src.stop(now + 2);
  // einzelne Brocken: kurze, helle Klacker
  for (let i = 0; i < 6; i++) {
    const c = ctx.createBufferSource(); c.buffer = beds.white;
    const bp = filter('bandpass', 900 + i * 310, 3), cg = gain(0), t = now + 0.05 + i * 0.07 + (i % 2) * 0.03;
    c.connect(bp); bp.connect(cg); cg.connect(master);
    cg.gain.setValueAtTime(0, t); cg.gain.linearRampToValueAtTime(0.25 * k, t + 0.005); cg.gain.setTargetAtTime(0, t + 0.01, 0.03);
    c.start(t, i * 0.37); c.stop(t + 0.3);
  }
}
/* Pflanze geerntet: Rascheln */
export function rustle() {
  if (!ctx || !active) return;
  const now = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = beds.white;
  const bp = filter('bandpass', 3200, 0.8), g = gain(0);
  src.connect(bp); bp.connect(g); g.connect(master);
  g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.22, now + 0.06); g.gain.setTargetAtTime(0, now + 0.25, 0.18);
  src.start(now, 0.7); src.stop(now + 1.2);
}
/* Faustschlag, der trifft: dumpfer Schlag und Rascheln von Stoff (19b) */
export function punchSound() {
  if (!ctx || !active) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), og = gain(0);
  o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.1);
  o.connect(og); og.connect(master);
  og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.42, t + 0.004); og.gain.setTargetAtTime(0, t + 0.012, 0.04);
  o.start(t); o.stop(t + 0.35);
  const c = ctx.createBufferSource(), bp = filter('bandpass', 900, 0.9), cg = gain(0);
  c.buffer = beds.white; c.connect(bp); bp.connect(cg); cg.connect(master);
  cg.gain.setValueAtTime(0, t); cg.gain.linearRampToValueAtTime(0.2, t + 0.003); cg.gain.setTargetAtTime(0, t + 0.01, 0.035);
  c.start(t, 0.7); c.stop(t + 0.3);
}
/* Hütte repariert (Prompt 14): ein paar dumpfe Hammerschläge auf Holz, danach ein heller Abschluss-Ton */
export function hammer(n = 5) {
  if (!ctx || !active) return;
  const now = ctx.currentTime;
  for (let i = 0; i < n; i++) {
    const t = now + i * 0.21 + (i % 2) * 0.03;
    const o = ctx.createOscillator(), og = gain(0);
    o.type = 'sine'; o.frequency.setValueAtTime(190 + (i % 3) * 25, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
    o.connect(og); og.connect(master);
    og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.32, t + 0.004); og.gain.setTargetAtTime(0, t + 0.01, 0.045);
    o.start(t); o.stop(t + 0.35);
    const c = ctx.createBufferSource(); c.buffer = beds.white;
    const bp = filter('bandpass', 1500 + (i % 2) * 400, 2.5), cg = gain(0);
    c.connect(bp); bp.connect(cg); cg.connect(master);
    cg.gain.setValueAtTime(0, t); cg.gain.linearRampToValueAtTime(0.16, t + 0.003); cg.gain.setTargetAtTime(0, t + 0.008, 0.025);
    c.start(t, i * 0.41); c.stop(t + 0.2);
  }
  const end = now + n * 0.21 + 0.15;
  [[660, 0], [990, 0.09], [1320, 0.18]].forEach(([f, d]) => {
    const o = ctx.createOscillator(), g = gain(0);
    o.type = 'sine'; o.frequency.value = f;
    o.connect(g); g.connect(master);
    g.gain.setValueAtTime(0, end + d); g.gain.linearRampToValueAtTime(0.07, end + d + 0.01); g.gain.setTargetAtTime(0, end + d + 0.04, 0.1);
    o.start(end + d); o.stop(end + d + 0.6);
  });
}

/* Rohstoff aufgesammelt: zwei kurze Töne nach oben */
export function pickupSound() {
  if (!ctx || !active) return;
  const now = ctx.currentTime;
  [[880, 0], [1320, 0.07]].forEach(([f, d]) => {
    const o = ctx.createOscillator(), g = gain(0);
    o.type = 'sine'; o.frequency.value = f;
    o.connect(g); g.connect(master);
    g.gain.setValueAtTime(0, now + d); g.gain.linearRampToValueAtTime(0.08, now + d + 0.01); g.gain.setTargetAtTime(0, now + d + 0.03, 0.07);
    o.start(now + d); o.stop(now + d + 0.5);
  });
}

/* ---------- Fliegen (Prompt 09a) ----------
   Triebwerk: zwei tiefe, leicht verstimmte Sägezähne durch einen Tiefpass (Brummen) und Rauschen (Fauchen),
   lauter und heller mit dem Schub. Fahrtwind: Rauschen durch einen Bandpass, Tonhöhe mit dem Tempo, nur in Luft.
   Eintritt: tiefes Grollen und Knistern, je heisser, desto lauter. */
let fly = null;
function makeFlight() {
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = filter('lowpass', 300, 1.2), eg = gain(0);
  o1.type = 'sawtooth'; o2.type = 'sawtooth'; o1.frequency.value = 48; o2.frequency.value = 48.7;
  o1.connect(lp); o2.connect(lp); lp.connect(eg); eg.connect(master); o1.start(); o2.start();
  const hiss = ctx.createBufferSource(); hiss.buffer = beds.white; hiss.loop = true;
  const hf = filter('bandpass', 1400, 0.5), hg = gain(0);
  hiss.connect(hf); hf.connect(hg); hg.connect(master); hiss.start();
  const rush = ctx.createBufferSource(); rush.buffer = beds.brown; rush.loop = true;
  const rf = filter('bandpass', 500, 0.6), rg = gain(0);
  rush.connect(rf); rf.connect(rg); rg.connect(master); rush.start(0, 2.1);
  const roar = ctx.createBufferSource(); roar.buffer = beds.brown; roar.loop = true;
  const of = filter('lowpass', 260, 0.8), og = gain(0);
  roar.connect(of); of.connect(og); og.connect(master); roar.start(0, 3.7);
  const crack = ctx.createBufferSource(); crack.buffer = beds.white; crack.loop = true;
  const cf = filter('bandpass', 2400, 1.5), cg = gain(0);
  crack.connect(cf); cf.connect(cg); cg.connect(master); crack.start(0, 1.1);
  fly = { o1, o2, lp, eg, hf, hg, rf, rg, of, og, cf, cg, t: 0 };
}
/* st = { on, thrust 0..1, speed m/s, air 0..1, heat 0..1 } – on = im Schiff und nicht pausiert */
export function setFlight(st, dt = 0) {
  if (!ctx || !beds) return;
  if (!fly) { if (!st.on) return; makeFlight(); }
  const now = ctx.currentTime, F = fly, T = 0.12;
  F.t += dt;
  const on = st.on ? 1 : 0, th = st.thrust || 0, sp = st.speed || 0, air = st.air || 0, hot = st.heat || 0;
  F.eg.gain.setTargetAtTime(on * (0.05 + th * 0.09), now, T);
  F.o1.frequency.setTargetAtTime(44 + th * 30, now, T);
  F.o2.frequency.setTargetAtTime((44 + th * 30) * 1.012, now, T);
  F.lp.frequency.setTargetAtTime(180 + th * 700, now, T);
  F.hg.gain.setTargetAtTime(on * th * 0.06, now, T);
  F.hf.frequency.setTargetAtTime(900 + th * 1800, now, T);
  const wind = on * air * Math.min(1, sp / 250);
  F.rg.gain.setTargetAtTime(wind * 0.22, now, 0.2);
  F.rf.frequency.setTargetAtTime(300 + Math.min(1, sp / 600) * 900, now, 0.2);
  const heat = on * hot, crackle = 0.5 + 0.5 * Math.sin(F.t * 29) * Math.sin(F.t * 11.3);
  F.og.gain.setTargetAtTime(heat * 0.55, now, 0.15);
  F.of.frequency.setTargetAtTime(160 + heat * 380, now, 0.15);
  F.cg.gain.setTargetAtTime(heat * (0.04 + crackle * 0.1), now, 0.03);
}

/* ---------- Verkehr (Prompt 21) ----------
   Das nächste fremde Schiff: Rauschen und Brummen, Tonhöhe steigt beim Näherkommen und fällt danach. Dazu das Martinshorn
   der Space Police. level, sir 0..1, pitch um 1, pan −1..1 */
let traf = null;
function makeTraffic() {
  const o1 = ctx.createOscillator(), n = ctx.createBufferSource(), bp = filter('bandpass', 700, 0.7), lp = filter('lowpass', 420, 0.9), ng = gain(0.8), g = gain(0), pan = ctx.createStereoPanner(), si = ctx.createOscillator(), sf = filter('bandpass', 900, 0.8), sg = gain(0);
  o1.type = 'sawtooth'; o1.frequency.value = 62; o1.connect(lp); lp.connect(g); n.buffer = beds.white; n.loop = true; n.connect(bp); bp.connect(ng); ng.connect(g); g.connect(pan); pan.connect(master);
  si.type = 'square'; si.connect(sf); sf.connect(sg); sg.connect(pan); o1.start(); n.start(0, 0.7); si.start();
  traf = { o1, bp, lp, g, pan, si, sg, t: 0 };
}
export function setTraffic(level, pitch = 1, pan = 0, sir = 0, dt = 0) {
  if (!ctx || !beds) return;
  if (!traf) { if (level < 0.01 && sir < 0.01) return; makeTraffic(); }
  const now = ctx.currentTime, F = traf; F.t += dt;
  F.g.gain.setTargetAtTime(level * 0.3, now, 0.12); F.o1.frequency.setTargetAtTime(62 * pitch, now, 0.1); F.bp.frequency.setTargetAtTime(500 + 900 * level * pitch, now, 0.1); F.lp.frequency.setTargetAtTime(260 + 420 * level, now, 0.1);
  F.pan.pan.setTargetAtTime(pan, now, 0.08); F.si.frequency.setTargetAtTime((F.t % 1.3 < 0.65 ? 587 : 440) * pitch, now, 0.012); F.sg.gain.setTargetAtTime(sir * 0.045, now, 0.1);
}

/* ---------- Landen (Prompt 09b) ---------- */
/* Aufsetzen: dumpfer Schlag, bei harten Landungen dazu Knirschen von Metall; Wasser klatscht */
export function touchdown(k = 0.3, kind = 'fest') {
  if (!ctx || !active) return;
  const now = ctx.currentTime;
  const src = ctx.createBufferSource(); src.buffer = beds.brown;
  const lp = filter('lowpass', kind === 'wasser' ? 900 : 260 + k * 300), g = gain(0);
  src.connect(lp); lp.connect(g); g.connect(master);
  g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.25 + k * 0.7, now + 0.012); g.gain.setTargetAtTime(0, now + 0.05, 0.12 + k * 0.3);
  src.start(now, 0.4); src.stop(now + 2.5);
  // Federbeine: tiefer Ton, der kurz absinkt
  const o = ctx.createOscillator(), og = gain(0);
  o.type = 'sine'; o.frequency.setValueAtTime(70, now); o.frequency.exponentialRampToValueAtTime(38, now + 0.25);
  o.connect(og); og.connect(master);
  og.gain.setValueAtTime(0, now); og.gain.linearRampToValueAtTime(0.18 + k * 0.3, now + 0.01); og.gain.setTargetAtTime(0, now + 0.04, 0.09);
  o.start(now); o.stop(now + 0.6);
  if (kind === 'wasser') {
    const w = ctx.createBufferSource(); w.buffer = beds.white;
    const bp = filter('bandpass', 1600, 0.5), wg = gain(0);
    w.connect(bp); bp.connect(wg); wg.connect(master);
    wg.gain.setValueAtTime(0, now); wg.gain.linearRampToValueAtTime(0.35 * (0.4 + k), now + 0.03); wg.gain.setTargetAtTime(0, now + 0.08, 0.3);
    w.start(now, 2.2); w.stop(now + 2);
  } else if (k > 0.35) {
    // Metall knirscht: mehrere schmale, resonante Bänder
    for (let i = 0; i < 4; i++) {
      const c = ctx.createBufferSource(); c.buffer = beds.white;
      const bp = filter('bandpass', 620 + i * 470, 14), cg = gain(0), t = now + 0.02 + i * 0.05;
      c.connect(bp); bp.connect(cg); cg.connect(master);
      cg.gain.setValueAtTime(0, t); cg.gain.linearRampToValueAtTime(0.5 * k, t + 0.01); cg.gain.setTargetAtTime(0, t + 0.05, 0.25);
      c.start(t, i * 0.53); c.stop(t + 1.5);
    }
  }
}
/* Fahrwerk: Surren des Antriebs, am Ende ein Klacken */
export function gearSound(down) {
  if (!ctx || !active) return;
  const now = ctx.currentTime, o = ctx.createOscillator(), lp = filter('lowpass', 900), g = gain(0);
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(down ? 150 : 120, now); o.frequency.linearRampToValueAtTime(down ? 115 : 165, now + 0.7);
  o.connect(lp); lp.connect(g); g.connect(master);
  g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.05, now + 0.06); g.gain.setValueAtTime(0.05, now + 0.62); g.gain.linearRampToValueAtTime(0, now + 0.72);
  o.start(now); o.stop(now + 0.8);
  const c = ctx.createBufferSource(); c.buffer = beds.white;
  const bp = filter('bandpass', 2400, 4), cg = gain(0), t = now + 0.72;
  c.connect(bp); bp.connect(cg); cg.connect(master);
  cg.gain.setValueAtTime(0, t); cg.gain.linearRampToValueAtTime(0.22, t + 0.004); cg.gain.setTargetAtTime(0, t + 0.01, 0.025);
  c.start(t, 0.9); c.stop(t + 0.3);
}
/* Warnton im Cockpit (z. B. Fahrwerk drinnen kurz vor dem Boden): zwei kurze Töne */
export function warnBeep() {
  if (!ctx || !active) return;
  const now = ctx.currentTime;
  [0, 0.16].forEach((d) => {
    const o = ctx.createOscillator(), g = gain(0);
    o.type = 'square'; o.frequency.value = 1180;
    const lp = filter('lowpass', 2600);
    o.connect(lp); lp.connect(g); g.connect(master);
    g.gain.setValueAtTime(0, now + d); g.gain.linearRampToValueAtTime(0.035, now + d + 0.005); g.gain.setValueAtTime(0.035, now + d + 0.09); g.gain.linearRampToValueAtTime(0, now + d + 0.1);
    o.start(now + d); o.stop(now + d + 0.12);
  });
}

/* ---------- Hyperraum (Prompt 10) ----------
   Aufladen: ansteigendes Heulen (Sägezahn durch sich öffnenden Tiefpass) mit schneller werdendem Pulsieren und
   anschwellendem Rauschen. Sprung: Knall mit tiefem Fall und Rauschstoss. Tunnel: Dröhnen aus zwei tiefen,
   verstimmten Tönen, wogendem Rauschen und hellem Schimmern. Austritt: fallendes Rauschen und ein dumpfer Schlag. */
export function hyperCharge(dur) {
  if (!ctx || !active) return;
  const now = ctx.currentTime, end = now + dur;
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = filter('lowpass', 260, 3), g = gain(0), trem = gain(1);
  o.type = 'sawtooth'; o2.type = 'square';
  o.frequency.setValueAtTime(55, now); o.frequency.exponentialRampToValueAtTime(460, end);
  o2.frequency.setValueAtTime(27.5, now); o2.frequency.exponentialRampToValueAtTime(115, end);
  lp.frequency.setValueAtTime(240, now); lp.frequency.exponentialRampToValueAtTime(3400, end);
  // Pulsieren: Lautstärke schwankt immer schneller
  const lfo = ctx.createOscillator(), lg = gain(0.45);
  lfo.frequency.setValueAtTime(5, now); lfo.frequency.exponentialRampToValueAtTime(24, end);
  lfo.connect(lg); lg.connect(trem.gain);
  o.connect(lp); o2.connect(lp); lp.connect(trem); trem.connect(g); g.connect(master);
  g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(0.1, end); g.gain.setTargetAtTime(0, end, 0.06);
  // Rauschen schwillt an und wird heller
  const n = ctx.createBufferSource(); n.buffer = beds.white;
  const bp = filter('bandpass', 700, 0.9), ng = gain(0);
  bp.frequency.setValueAtTime(700, now); bp.frequency.exponentialRampToValueAtTime(5200, end);
  n.connect(bp); bp.connect(ng); ng.connect(master);
  ng.gain.setValueAtTime(0, now); ng.gain.linearRampToValueAtTime(0.11, end); ng.gain.setTargetAtTime(0, end, 0.08);
  for (const s of [o, o2, lfo, n]) { s.start(now); s.stop(end + 0.6); }
}
export function hyperJump() {
  if (!ctx || !active) return;
  const now = ctx.currentTime;
  const o = ctx.createOscillator(), og = gain(0);
  o.type = 'sine'; o.frequency.setValueAtTime(150, now); o.frequency.exponentialRampToValueAtTime(26, now + 0.9);
  o.connect(og); og.connect(master);
  og.gain.setValueAtTime(0, now); og.gain.linearRampToValueAtTime(0.55, now + 0.015); og.gain.setTargetAtTime(0, now + 0.1, 0.35);
  o.start(now); o.stop(now + 2);
  const b = ctx.createBufferSource(); b.buffer = beds.brown;
  const lp = filter('lowpass', 3200, 0.8), bg = gain(0);
  lp.frequency.setValueAtTime(3200, now); lp.frequency.exponentialRampToValueAtTime(180, now + 1.2);
  b.connect(lp); lp.connect(bg); bg.connect(master);
  bg.gain.setValueAtTime(0, now); bg.gain.linearRampToValueAtTime(0.9, now + 0.01); bg.gain.setTargetAtTime(0, now + 0.08, 0.4);
  b.start(now, 1.3); b.stop(now + 2.5);
  const w = ctx.createBufferSource(); w.buffer = beds.white;
  const hp = filter('bandpass', 900, 0.8), wg = gain(0);
  hp.frequency.setValueAtTime(900, now); hp.frequency.exponentialRampToValueAtTime(7000, now + 0.35);
  w.connect(hp); hp.connect(wg); wg.connect(master);
  wg.gain.setValueAtTime(0, now); wg.gain.linearRampToValueAtTime(0.3, now + 0.05); wg.gain.setTargetAtTime(0, now + 0.2, 0.15);
  w.start(now, 0.7); w.stop(now + 1.5);
}
let drone = null;
function makeDrone() {
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = filter('lowpass', 240, 1.5), og = gain(0);
  o1.type = 'sawtooth'; o2.type = 'sawtooth'; o1.frequency.value = 38; o2.frequency.value = 38.9;
  o1.connect(lp); o2.connect(lp); lp.connect(og); og.connect(master); o1.start(); o2.start();
  const r = ctx.createBufferSource(); r.buffer = beds.brown; r.loop = true;
  const rf = filter('bandpass', 380, 0.7), rg = gain(0);
  r.connect(rf); rf.connect(rg); rg.connect(master); r.start(0, 0.5);
  const s = ctx.createBufferSource(); s.buffer = beds.white; s.loop = true;
  const sf = filter('bandpass', 4600, 4), sg = gain(0);
  s.connect(sf); sf.connect(sg); sg.connect(master); s.start(0, 2.9);
  drone = { og, lp, rf, rg, sf, sg, t: 0 };
}
/* Dröhnen im Tunnel, level 0..1 (0 = aus) */
export function setHyperDrone(level, dt = 0) {
  if (!ctx || !beds) return;
  if (!drone) { if (level <= 0) return; makeDrone(); }
  const now = ctx.currentTime, D = drone;
  D.t += dt;
  const on = active ? level : 0, sw = 0.5 + 0.5 * Math.sin(D.t * 1.7) * Math.sin(D.t * 0.63 + 0.8);
  D.og.gain.setTargetAtTime(on * 0.16, now, 0.15);
  D.lp.frequency.setTargetAtTime(170 + sw * 160, now, 0.2);
  D.rg.gain.setTargetAtTime(on * (0.18 + sw * 0.22), now, 0.15);
  D.rf.frequency.setTargetAtTime(260 + sw * 700, now, 0.2);
  D.sg.gain.setTargetAtTime(on * (0.025 + 0.03 * (0.5 + 0.5 * Math.sin(D.t * 9.3))), now, 0.05);
  D.sf.frequency.setTargetAtTime(3800 + sw * 1800, now, 0.2);
}
export function hyperExit() {
  if (!ctx || !active) return;
  const now = ctx.currentTime;
  const w = ctx.createBufferSource(); w.buffer = beds.white;
  const bp = filter('bandpass', 5000, 0.9), wg = gain(0);
  bp.frequency.setValueAtTime(5000, now); bp.frequency.exponentialRampToValueAtTime(260, now + 1.1);
  w.connect(bp); bp.connect(wg); wg.connect(master);
  wg.gain.setValueAtTime(0, now); wg.gain.linearRampToValueAtTime(0.32, now + 0.04); wg.gain.setTargetAtTime(0, now + 0.3, 0.35);
  w.start(now, 1.9); w.stop(now + 2.5);
  const o = ctx.createOscillator(), og = gain(0);
  o.type = 'sine'; o.frequency.setValueAtTime(95, now); o.frequency.exponentialRampToValueAtTime(36, now + 0.6);
  o.connect(og); og.connect(master);
  og.gain.setValueAtTime(0, now); og.gain.linearRampToValueAtTime(0.4, now + 0.02); og.gain.setTargetAtTime(0, now + 0.08, 0.25);
  o.start(now); o.stop(now + 1.5);
}

/* ---------- Jetpack (Prompt 11) ----------
   Fauchen (Rauschen durch einen Bandpass) und ein tiefes Brummen; beim Gleiten nur leise, bei vollem Schub
   lauter und heller. k = Stärke 0..1 (0 = aus). */
let jet = null;
function makeJet() {
  const hiss = ctx.createBufferSource(); hiss.buffer = beds.white; hiss.loop = true;
  const hf = filter('bandpass', 900, 0.7), hg = gain(0);
  hiss.connect(hf); hf.connect(hg); hg.connect(master); hiss.start(0, 0.7);
  const roar = ctx.createBufferSource(); roar.buffer = beds.brown; roar.loop = true;
  const rf = filter('lowpass', 220, 0.9), rg = gain(0);
  roar.connect(rf); rf.connect(rg); rg.connect(master); roar.start(0, 1.9);
  jet = { hf, hg, rf, rg, t: 0 };
}
export function setJetpack(k, dt = 0) {
  if (!ctx || !beds) return;
  if (!jet) { if (k <= 0.01) return; makeJet(); }
  const now = ctx.currentTime, on = active ? 1 : 0;
  jet.t += dt;
  const flick = 0.9 + 0.1 * Math.sin(jet.t * 37) * Math.sin(jet.t * 13.7);
  jet.hg.gain.setTargetAtTime(on * k * k * 0.11 * flick, now, 0.05);
  jet.hf.frequency.setTargetAtTime(600 + k * 1300, now, 0.08);
  jet.rg.gain.setTargetAtTime(on * k * 0.34, now, 0.06);
  jet.rf.frequency.setTargetAtTime(140 + k * 200, now, 0.08);
}

/* Kurze Melodie aus Sinustönen mit weichem Ausklang: [[Frequenz, Startzeit s, Lautstärke]] */
function notes(list, decay = 0.25, type = 'sine') {
  if (!ctx || !active) return;
  const now = ctx.currentTime;
  for (const [f, d, v = 0.08] of list) {
    const o = ctx.createOscillator(), g = gain(0);
    o.type = type; o.frequency.value = f;
    o.connect(g); g.connect(master);
    g.gain.setValueAtTime(0, now + d); g.gain.linearRampToValueAtTime(v, now + d + 0.012); g.gain.setTargetAtTime(0, now + d + 0.03, decay);
    o.start(now + d); o.stop(now + d + decay * 6);
  }
}
/* Level aufgestiegen (Prompt 15): aufsteigender Dur-Akkord mit Glanz */
export function levelUp() {
  notes([[523, 0], [659, 0.1], [784, 0.2], [1047, 0.32, 0.1], [1319, 0.32, 0.05], [1568, 0.46, 0.04]], 0.35);
}
/* Münzen bekommen: helles Klimpern, mehr Münzen = mehr Töne */
export function coinSound(n = 1) {
  const k = Math.min(6, 2 + Math.floor(Math.log2(1 + n)));
  notes(Array.from({ length: k }, (_, i) => [1900 + (i % 3) * 260, i * 0.055, 0.05]), 0.09, 'triangle');
}
/* Tutorial-Schritt geschafft: zwei sanfte Töne */
export function stepDone() { notes([[784, 0, 0.06], [1175, 0.09, 0.06]], 0.18); }
/* Neue Mission: tiefer, feierlicher Dreiklang */
export function missionSound() { notes([[392, 0, 0.07], [494, 0.18, 0.07], [587, 0.36, 0.08], [784, 0.56, 0.07]], 0.5); }

/* Etwas gefunden oder entdeckt (Prompt 18): zwei helle, offene Quinten */
export function findSound() { notes([[659, 0, 0.05], [988, 0.1, 0.06], [1319, 0.22, 0.05], [1976, 0.24, 0.02]], 0.4); }
/* Funk (Prompt 18): Knacken und kurzes Rauschen beim Öffnen des Kanals */
export function radioOpen() {
  if (!ctx || !active) return;
  const now = ctx.currentTime, s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = gain(0);
  s.buffer = beds.white; s.loop = true; bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 0.8;
  s.connect(bp); bp.connect(g); g.connect(master);
  g.gain.setValueAtTime(0.11, now); g.gain.setTargetAtTime(0.03, now + 0.03, 0.03); g.gain.setTargetAtTime(0, now + 0.26, 0.04);
  s.start(now); s.stop(now + 0.6);
  notes([[1480, 0.02, 0.035], [1110, 0.1, 0.035]], 0.04, 'triangle');
}
/* Stimme im Funk: kurze, gefilterte Silben statt Sprache; Nara wärmer, der Bordcomputer klar und gleichmässig */
export function radioBlip(who) {
  if (!ctx || !active) return;
  const now = ctx.currentTime, lib = who === 'libelle', o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = gain(0);
  const f = lib ? 520 * Math.pow(2, Math.floor(Math.random() * 3) * 2 / 12) : 215 + Math.random() * 75;
  o.type = lib ? 'sine' : 'sawtooth'; o.frequency.setValueAtTime(f, now); if (!lib) o.frequency.linearRampToValueAtTime(f * (0.86 + Math.random() * 0.3), now + 0.07);
  bp.type = 'bandpass'; bp.frequency.value = lib ? 900 : 750 + Math.random() * 900; bp.Q.value = lib ? 0.5 : 2.2;
  o.connect(bp); bp.connect(g); g.connect(master);
  g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(lib ? 0.035 : 0.075, now + 0.012); g.gain.setTargetAtTime(0, now + 0.04, 0.018);
  o.start(now); o.stop(now + 0.18);
}

/* Fantasiesprache der Leute (Prompt 20b): Silben aus einem Ton und zwei Vokal-Filtern, je Volk mit eigenem Klang.
   v = Stimme aus js/npc/names.js { f, up, kind, rate }, o = { dur, tone, vol 0..1, pan −1..1, high (weibliche Stimme), seed 0..1 } */
const VOWELS = [[700, 1150], [480, 1900], [330, 2300], [500, 880], [340, 760], [600, 1500]];
const TONE = { ruhig: [1, 1, 1], froh: [1.08, 1.05, 1.05], sauer: [1.16, 1.12, 1.5], angst: [1.32, 1.3, 0.95], anruf: [1.12, 1.15, 1], leise: [0.97, 0.92, 0.45] };   // Tonhöhe, Tempo, Lautstärke
let voices = 0;
export function npcVoice(v, o) {
  if (!ctx || !active || voices >= 4 || o.vol < 0.02) return;
  const [kf, kt, kv] = TONE[o.tone] || TONE.ruhig, now = ctx.currentTime + 0.02, base = (v.f + (o.high ? v.up : 0)) * kf * (0.9 + 0.2 * o.seed);
  const bell = v.kind === 'glocke', bird = v.kind === 'vogel', water = v.kind === 'wasser', rock = v.kind === 'stein';
  const osc = ctx.createOscillator(), env = gain(0), out = gain(0.3 * kv * o.vol), pan = ctx.createStereoPanner();
  osc.type = bell ? 'sine' : bird || water ? 'triangle' : 'sawtooth'; osc.frequency.value = base;
  pan.pan.value = o.pan || 0;
  // zwei Resonanzen formen den Vokal, dazu etwas vom rohen Ton
  const f1 = filter('bandpass', 600, rock ? 3 : 5), f2 = filter('bandpass', 1500, rock ? 4 : 8), g2 = gain(bird ? 0.9 : 0.55), raw = gain(bell ? 0.32 : bird ? 0.16 : water ? 0.22 : 0.035);
  osc.connect(env); env.connect(f1); env.connect(f2); env.connect(raw); f2.connect(g2);
  f1.connect(out); g2.connect(out); raw.connect(out); pan.connect(master);
  // über Funk (Prompt 21): schmales Band wie aus einem kleinen Lautsprecher
  if (o.radio) { const hp = filter('highpass', 520, 0.7), lp = filter('lowpass', 2600, 1.1); out.connect(hp); hp.connect(lp); lp.connect(pan); } else out.connect(pan);
  const more = [];
  if (bell) { const o2 = ctx.createOscillator(), g = gain(0.35); o2.type = 'sine'; o2.frequency.value = base * 2.76; o2.connect(g); g.connect(env); more.push(o2); }
  if (water || o.tone === 'angst') { const l = ctx.createOscillator(), g = gain(base * (water ? 0.05 : 0.035)); l.frequency.value = water ? 9 : 13; l.connect(g); g.connect(osc.frequency); more.push(l); }
  const end = now + o.dur;
  for (let t = now, i = 0; t < end - 0.05; i++) {
    const L = (0.7 + Math.random() * 0.7) / (v.rate * kt), [a, b] = VOWELS[Math.floor(Math.random() * VOWELS.length)], k = rock ? 0.72 : bird ? 1.5 : o.high ? 1.14 : 1;
    // Sprachmelodie: fällt zum Satzende ab, jede Silbe mit eigenem Schwung
    const f = base * (1.1 - 0.2 * (t - now) / o.dur) * (0.86 + Math.random() * 0.32);
    osc.frequency.setValueAtTime(f * (bird ? 1.35 : 1.04), t); osc.frequency.linearRampToValueAtTime(f * (bird ? 0.8 : 0.94), t + L * 0.8);
    f1.frequency.setTargetAtTime(a * k, t, 0.018); f2.frequency.setTargetAtTime(b * k, t, 0.018);
    const v1 = 0.75 + Math.random() * 0.35;
    env.gain.setTargetAtTime(v1, t, 0.012); env.gain.setTargetAtTime(bell ? 0.18 : 0.02, t + L * (bell ? 0.4 : 0.62), bell ? 0.09 : 0.022);
    t += L * (Math.random() < 0.16 ? 1.7 : 1);              // ab und zu eine kleine Pause zwischen zwei Wörtern
  }
  env.gain.setTargetAtTime(0, end, 0.03);
  voices++;
  for (const x of [osc, ...more]) { x.start(now); x.stop(end + 0.3); }
  osc.onended = () => { voices--; pan.disconnect(); };
}

/* ---------- Maschinen (Prompt 17a) ----------
   Brummen der nächsten laufenden Maschine: tiefer Motor (zwei Sägezähne durch einen Tiefpass) und Mahlen
   (braunes Rauschen, im Takt der Bohrschnecke lauter und leiser). level 0..1 (Nähe × Laufen). */
let machine = null;
function makeMachine() {
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = filter('lowpass', 260, 1.5), g = gain(0);
  o1.type = 'sawtooth'; o2.type = 'square'; o1.frequency.value = 48; o2.frequency.value = 72.4;
  const g2 = gain(0.35); o2.connect(g2); g2.connect(lp);
  o1.connect(lp); lp.connect(g); g.connect(master); o1.start(); o2.start();
  const grind = ctx.createBufferSource(); grind.buffer = beds.brown; grind.loop = true;
  const bp = filter('bandpass', 380, 0.9), gg = gain(0);
  grind.connect(bp); bp.connect(gg); gg.connect(master); grind.start();
  machine = { g, gg, lp, t: 0 };
}
export function setMachineHum(level, dt = 0) {
  if (!ctx || !beds) return;
  if (!machine) { if (level <= 0.001) return; makeMachine(); }
  const now = ctx.currentTime, Mc = machine;
  Mc.t += dt;
  const beat = 0.6 + 0.4 * Math.sin(Mc.t * 2 * Math.PI * 2.6);
  Mc.g.gain.setTargetAtTime(level * 0.09, now, 0.15);
  Mc.gg.gain.setTargetAtTime(level * 0.11 * beat, now, 0.05);
  Mc.lp.frequency.setTargetAtTime(220 + 60 * beat, now, 0.08);
}
