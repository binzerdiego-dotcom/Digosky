/* Bildtafel der NPCs: alle Abzeichen, Aufnäher und Schriften der Berufskleidung in EINER Textur (Muster „decal“).
   cell(name) gibt das Rechteck [u0, v0, u1, v1]; Hintergrund durchsichtig → dort zeigt sich die Farbe der Ecke. */
import * as THREE from 'three';

const S = 1024, CELLS = {
  police: [0, 0, 512, 128], star: [0, 128, 128, 128], wings: [128, 128, 256, 128], crew: [384, 128, 128, 128],
  guard: [512, 0, 128, 128], work: [640, 0, 128, 128], phone: [512, 128, 128, 256], bar: [640, 128, 128, 128],
  stripes: [768, 0, 256, 128], badge: [768, 128, 128, 128], trade: [896, 128, 128, 128], ornament: [0, 256, 512, 128],
};
let tex = null;
export function cell(name) { const [x, y, w, h] = CELLS[name], e = 1.5; return [(x + e) / S, 1 - (y + h - e) / S, (x + w - e) / S, 1 - (y + e) / S]; }

const DRAW = {
  police(g, w, h) { g.fillStyle = '#eaf4ff'; g.font = '900 76px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(w / 2, h / 2 + 4); g.scale(0.86, 1); g.fillText('SPACE POLICE', 0, 0); g.restore(); },
  star(g, w, h) {
    const c = w / 2; g.translate(c, c); const gr = g.createLinearGradient(0, -c, 0, c); gr.addColorStop(0, '#fff2b8'); gr.addColorStop(0.5, '#e0aa3a'); gr.addColorStop(1, '#8a5a14');
    g.fillStyle = gr; g.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? c * 0.62 : c * 0.95; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill();
    g.fillStyle = '#1d3f73'; g.beginPath(); g.arc(0, 0, c * 0.46, 0, 7); g.fill(); g.strokeStyle = '#fff2b8'; g.lineWidth = 4; g.stroke();
    g.beginPath(); g.ellipse(0, 0, c * 0.62, c * 0.17, -0.5, 0, 7); g.strokeStyle = '#ffe9a0'; g.lineWidth = 5; g.stroke(); g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(0, 0, c * 0.2, 0, 7); g.fill();
  },
  wings(g, w, h) {
    g.translate(w / 2, h / 2); const gr = g.createLinearGradient(0, -40, 0, 50); gr.addColorStop(0, '#fff6d6'); gr.addColorStop(1, '#b98a34'); g.fillStyle = gr;
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(s * 18, -20 + k * 11); g.quadraticCurveTo(s * 70, -44 + k * 15, s * (118 - k * 20), -30 + k * 18); g.quadraticCurveTo(s * 66, -20 + k * 15, s * 18, -10 + k * 11); g.closePath(); g.fill(); }
    g.beginPath(); g.arc(0, 0, 25, 0, 7); g.fill(); g.fillStyle = '#c8502a'; g.beginPath(); g.arc(0, 0, 17, 0, 7); g.fill();
  },
  crew(g, w) { ring(g, w, '#e8f2ff', '#24598f'); g.fillStyle = '#e8f2ff'; g.beginPath(); g.moveTo(0, -34); g.lineTo(26, 26); g.lineTo(0, 12); g.lineTo(-26, 26); g.closePath(); g.fill(); },
  guard(g, w) { g.translate(w / 2, w / 2); g.fillStyle = '#e6c477'; g.beginPath(); g.moveTo(-42, -46); g.lineTo(42, -46); g.quadraticCurveTo(46, 20, 0, 56); g.quadraticCurveTo(-46, 20, -42, -46); g.fill(); g.fillStyle = '#5a1f1a'; g.beginPath(); g.moveTo(-32, -36); g.lineTo(32, -36); g.quadraticCurveTo(34, 14, 0, 42); g.quadraticCurveTo(-34, 14, -32, -36); g.fill(); g.fillStyle = '#e6c477'; g.fillRect(-4, -30, 8, 60); g.fillRect(-22, -14, 44, 8); },
  work(g, w) { ring(g, w, '#20242a', '#f2b51d'); g.fillStyle = '#20242a'; for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * Math.PI / 4); g.fillRect(-6, -34, 12, 16); g.restore(); } g.beginPath(); g.arc(0, 0, 23, 0, 7); g.fill(); g.fillStyle = '#f2b51d'; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill(); },
  bar(g, w) { ring(g, w, '#f4e3c0', '#7a2232'); g.strokeStyle = '#f4e3c0'; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(-26, -24); g.lineTo(26, -24); g.lineTo(0, 6); g.closePath(); g.moveTo(0, 6); g.lineTo(0, 30); g.moveTo(-14, 30); g.lineTo(14, 30); g.stroke(); },
  trade(g, w) { ring(g, w, '#f0d48a', '#2e5a4c'); g.fillStyle = '#f0d48a'; g.beginPath(); g.arc(-10, 6, 17, 0, 7); g.arc(12, -6, 17, 0, 7); g.fill(); g.strokeStyle = '#2e5a4c'; g.lineWidth = 4; g.beginPath(); g.arc(12, -6, 17, 0, 7); g.stroke(); },
  badge(g, w) { g.translate(w / 2, w / 2); g.fillStyle = '#f2f4f2'; rr(g, -40, -54, 80, 108, 10); g.fill(); g.fillStyle = '#ff7a2f'; g.fillRect(-40, -44, 80, 16); g.fillStyle = '#8fa3b5'; rr(g, -24, -18, 48, 42, 8); g.fill(); g.fillStyle = '#5a6470'; g.fillRect(-26, 32, 52, 6); g.fillRect(-26, 42, 34, 5); },
  stripes(g, w, h) { for (let i = -1; i < 9; i++) { g.fillStyle = i % 2 ? '#1c2025' : '#f2b51d'; g.beginPath(); g.moveTo(i * 36, h); g.lineTo(i * 36 + 36, h); g.lineTo(i * 36 + 100, 0); g.lineTo(i * 36 + 64, 0); g.fill(); } },
  phone(g, w, h) {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2b5f9c'); gr.addColorStop(1, '#0e2038'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#cfeaff'; g.fillRect(12, 14, 46, 10); g.fillStyle = '#ffb066'; g.fillRect(96, 14, 20, 10);
    ['#6fd0ff', '#ff9a5a', '#8ce08a', '#f0d060', '#c59aff', '#ff7f9a'].forEach((c, i) => { g.fillStyle = c; rr(g, 14 + (i % 3) * 36, 120 + Math.floor(i / 3) * 40, 28, 30, 8); g.fill(); });
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(w / 2, 74, 26, 0, 7); g.lineWidth = 5; g.strokeStyle = '#bfe6ff'; g.stroke(); g.fillRect(w / 2 - 2, 56, 4, 20);
  },
  ornament(g, w, h) { g.strokeStyle = '#f0d48a'; g.lineWidth = 7; for (let i = 0; i < 8; i++) { const x = 32 + i * 64; g.save(); g.translate(x, h / 2); g.beginPath(); g.moveTo(0, -34); g.lineTo(26, 0); g.lineTo(0, 34); g.lineTo(-26, 0); g.closePath(); g.stroke(); g.fillStyle = i % 2 ? '#d9663a' : '#4fb0a4'; g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#f0d48a'; g.fillRect(0, 8, w, 8); g.fillRect(0, h - 16, w, 8); },
};
function ring(g, w, a, b) { g.translate(w / 2, w / 2); g.fillStyle = a; g.beginPath(); g.arc(0, 0, w * 0.46, 0, 7); g.fill(); g.fillStyle = b; g.beginPath(); g.arc(0, 0, w * 0.4, 0, 7); g.fill(); }
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

export function atlas() {
  if (tex) return tex;
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  for (const n in CELLS) { const [x, y, w, h] = CELLS[n]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); DRAW[n](g, w, h); g.restore(); }
  tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.name = 'npc-atlas';
  return tex;
}
