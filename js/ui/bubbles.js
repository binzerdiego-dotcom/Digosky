/* Sprechblasen über den Köpfen (Prompt 20b): klein die Fantasiesprache, darunter die Übersetzung. Gemurmel anderer Gespräche
   zeigt nur die fremden Worte. Wer telefoniert, trägt ein leuchtendes D-Phone-Zeichen. Höchstens fünf Blasen gleichzeitig,
   nahe und laute zuerst; hinter Wänden und weit weg sieht man keine. */
import * as THREE from 'three';
import { toLocal } from '../core/origin.js';
import { MOODS, moodOf, openView } from '../npc/mind.js';

const MAX = 5, FAR = { leise: 8, ruhig: 14, froh: 14, sauer: 18, angst: 18, anruf: 24 };
const layer = document.getElementById('bubbles');
const pool = [], at = new THREE.Vector3(), up = new THREE.Vector3(), list = [];
const make = () => {
  const el = document.createElement('div');
  el.className = 'bub'; el.hidden = true;
  el.innerHTML = '<span class="bub-ico"><svg class="ic"><use/></svg></span><span class="bub-txt"><i></i><b></b></span>';
  layer.append(el);
  return { el, use: el.querySelector('use'), alien: el.querySelector('i'), text: el.querySelector('b'), key: 0, n: null };
};
for (let i = 0; i < MAX; i++) pool.push(make());

/* Kopfhöhe über den Füssen, auch im Sitzen und am Boden (m) */
export function headHeight(n) {
  const h = n.dna.size;
  if (n.act?.k === 'fall') return 0.5;
  if (n.act?.k === 'cower') return h * 0.66;
  return n.s.do === 'sitzen' ? (n.s.seat || 0.48) + h * 0.5 : h;
}
/* talking = Leute mit Worten (crowd.talking), eye = Augen des Spielers (Welt), camera; partner = Gesprächspartner */
export function bubbleTick(dt, talking, camera, eye, partner = null, off = false) {
  list.length = 0;
  if (!off) for (const n of talking) {
    const w = n.words, d = Math.hypot(n.pos.x - eye.x, n.pos.y - eye.y, n.pos.z - eye.z);
    if (d > (FAR[w.tone] || 14)) continue;
    if ((w.look = (w.look ?? 0) - dt) <= 0) { w.look = 0.3; w.open = n === partner || openView(n, n.G, eye, 0); }
    if (w.open) list.push({ n, w, d, k: d + (n === partner ? -50 : w.tone === 'leise' ? 9 : w.tone === 'anruf' ? -12 : 0) });
  }
  list.sort((a, b) => a.k - b.k);
  list.length = Math.min(MAX, list.length);
  for (const b of pool) if (b.n && !list.some((q) => q.n === b.n)) { b.n = null; b.el.hidden = true; b.key = 0; }
  const W = innerWidth, H = innerHeight;
  for (const { n, w, d } of list) {
    let b = pool.find((q) => q.n === n) || pool.find((q) => !q.n);
    if (!b) continue;
    b.n = n;
    up.set(...n.G.B[1]);
    toLocal(n.pos, at).addScaledVector(up, headHeight(n) + 0.17);
    at.project(camera);
    if (at.z > 1 || at.z < -1 || Math.abs(at.x) > 1.1 || Math.abs(at.y) > 1.2) { b.el.hidden = true; continue; }
    if (b.key !== w.key) {
      b.key = w.key;
      b.el.className = 'bub ' + w.tone;
      b.alien.textContent = w.alien; b.text.textContent = w.text;
      const mood = MOODS[moodOf(n)], ico = w.tone === 'anruf' ? 'dphone' : w.tone === 'sauer' ? 'sauer' : w.tone === 'angst' ? 'angst' : w.tone === 'leise' ? '' : mood.icon;
      b.el.classList.toggle('noico', !ico);
      if (ico) b.use.setAttribute('href', '#i-' + ico);
      b.el.style.setProperty('--mood', w.tone === 'anruf' ? '#7fd4ff' : w.tone === 'angst' ? MOODS.aengstlich.color : mood.color);
    }
    b.el.hidden = false;
    // im Bild halten; ferne Blasen kleiner, am Anfang und Ende weich
    const s = Math.max(0.74, Math.min(1, 1.14 - d * 0.034)), wd = b.el.offsetWidth * s, ht = b.el.offsetHeight * s;
    const x = Math.max(wd / 2 + 10, Math.min(W - wd / 2 - 10, (at.x * 0.5 + 0.5) * W)), y = Math.max(ht + 16, Math.min(H - 90, (0.5 - at.y * 0.5) * H));
    const a = Math.min(1, w.t / 0.14, (w.dur - w.t) / 0.3);
    b.el.style.opacity = Math.max(0, a).toFixed(2);
    b.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${(s * (0.9 + 0.1 * Math.min(1, w.t / 0.14))).toFixed(3)})`;
  }
}
