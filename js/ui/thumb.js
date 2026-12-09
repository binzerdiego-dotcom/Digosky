/* Vorschaubild einer Welt (Prompt 12): verkleinerte Aufnahme des Spielbilds für die Weltenliste im Hauptmenü.
   Muss direkt nach dem Zeichnen aufgerufen werden, solange der WebGL-Zeichenpuffer noch das Bild enthält.
   Ergebnis ist ein kleines JPEG als Data-URL (etwa 10 KB), das mit der Welt gespeichert wird. */
const W = 256, H = 144;
const pic = document.createElement('canvas');
pic.width = W; pic.height = H;
const g = pic.getContext('2d');

export function grabThumb(src) {
  const sw = src.width, sh = src.height;
  if (!sw || !sh) return null;
  // Mitte ausschneiden, damit das Seitenverhältnis 16:9 bleibt
  const k = Math.min(sw / W, sh / H), cw = W * k, ch = H * k;
  g.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, H);
  try { return pic.toDataURL('image/jpeg', 0.72); } catch (_) { return null; }
}
