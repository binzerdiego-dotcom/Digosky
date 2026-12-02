/* Spielschleife mit festem Physik-Takt (60 Hz) und freiem Zeichnen.
   fixed(dt) läuft immer mit genau STEP Sekunden, egal wie schnell der Bildschirm ist.
   frame(dt, alpha) läuft einmal pro Bild; alpha (0..1) sagt, wie weit wir zwischen zwei Physik-Schritten sind. */
export const STEP = 1 / 60;
const MAX_STEPS = 5;   // nach einem Hänger (Tab im Hintergrund) nicht endlos nachrechnen

export function startLoop({ fixed, frame }) {
  let last = performance.now(), acc = 0;
  const stats = { fps: 0, frameMs: 0, steps: 0 };
  let fpsT = 0, fpsN = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    step(now);
  }
  function step(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < MAX_STEPS) { fixed(STEP); acc -= STEP; n++; }
    if (n === MAX_STEPS) acc = 0;
    stats.steps = n;
    const t0 = performance.now();
    frame(dt, acc / STEP);
    stats.frameMs = performance.now() - t0;
    fpsT += dt; fpsN++;
    if (fpsT >= 0.5) { stats.fps = fpsN / fpsT; fpsT = 0; fpsN = 0; }
  }
  requestAnimationFrame(tick);
  // Für Tests (?dev): einzelne Bilder von Hand auslösen, auch wenn das Fenster im Hintergrund ist
  stats.tick = (ms = 1000 / 60) => step(last + ms);
  return stats;
}
