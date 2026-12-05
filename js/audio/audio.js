/* Klang (Prompt 06b): Wetter-Geräusche, im Browser erzeugt (WebAudio, keine Dateien).
   - Regen: Rauschen, hoch und tief gefiltert (Prasseln + dumpfes Rauschen)
   - Wind: tiefes Rauschen durch einen Bandpass, Böen durch langsames Schwanken von Lautstärke und Tonhöhe
   - Sand: Wind plus helles Zischen
   - Donner: Krachen (nah) und langes Grollen, leiser und dumpfer mit der Entfernung
   Der Browser erlaubt Klang erst nach der ersten Taste oder dem ersten Klick; vorher bleibt alles still.
   Lautstärke aus den Einstellungen (0..1), in Pause und Hauptmenü leise. */

let ctx = null, master = null, beds = null;
let volume = 0.8, active = false;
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

export function setVolume(v) { volume = Math.max(0, Math.min(1, v)); }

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
