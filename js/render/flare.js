/* Sonne: Blendung und Lens Flare (Prompt 08).
   Ein eigenes, flaches Bild über der Szene (orthografische Kamera, additiv, ohne Tiefentest): ein Strahlenkranz
   und weiches Glühen genau auf der Sonne (das ist das „Bloom“ der Sonne – ein Bloom über das ganze Bild würde den
   hellen Himmel als Schleier über die Landschaft legen, siehe Entscheidung 4.01), ein feiner waagrechter Streifen
   und farbige Geister-Bilder auf der Linie von der Sonne durch die Bildmitte.
   Wie stark es leuchtet, sagt der Aufrufer: Sichtbarkeit (Gelände davor, Wolken) und Licht der Sonne am Ort
   (in dichter Luft und bei tiefer Sonne schwächer und wärmer). Alle Texturen entstehen im Code. */
import * as THREE from 'three';

function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/* weiches Glühen */
const glowTex = () => canvasTex(256, (g, S) => {
  const r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.12, 'rgba(255,255,255,.55)'); r.addColorStop(0.4, 'rgba(255,255,255,.12)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, S, S);
});
/* Strahlenkranz: viele feine Strahlen unterschiedlicher Länge */
const burstTex = () => canvasTex(512, (g, S) => {
  g.translate(S / 2, S / 2);
  g.globalCompositeOperation = 'lighter';
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 90; i++) {
    const a = i / 90 * Math.PI * 2 + rnd() * 0.05, len = S * (0.18 + 0.32 * rnd() ** 2), w = 0.6 + rnd() * 1.6;
    const lg = g.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len);
    lg.addColorStop(0, `rgba(255,255,255,${0.35 + rnd() * 0.3})`); lg.addColorStop(1, 'rgba(255,255,255,0)');
    g.strokeStyle = lg; g.lineWidth = w;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * len, Math.sin(a) * len); g.stroke();
  }
});
/* Ring (Geister-Bild mit hellem Rand) */
const ringTex = () => canvasTex(256, (g, S) => {
  const r = g.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S / 2);
  r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.7, 'rgba(255,255,255,.18)'); r.addColorStop(0.86, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, S, S);
});
/* Sechseck (Blende der Kamera), innen weich */
const hexTex = () => canvasTex(256, (g, S) => {
  g.translate(S / 2, S / 2);
  const rg = g.createRadialGradient(0, 0, 0, 0, 0, S * 0.46);
  rg.addColorStop(0, 'rgba(255,255,255,.25)'); rg.addColorStop(0.85, 'rgba(255,255,255,.55)'); rg.addColorStop(1, 'rgba(255,255,255,.2)');
  g.fillStyle = rg; g.beginPath();
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * S * 0.46, Math.sin(a) * S * 0.46); }
  g.closePath(); g.fill();
});
/* waagrechter Streifen */
const streakTex = () => canvasTex(256, (g, S) => {
  const lg = g.createLinearGradient(0, 0, S, 0);
  lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,1)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = lg; g.fillRect(0, S * 0.47, S, S * 0.06);
  const r = g.createLinearGradient(0, 0, 0, S);
  r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.5, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = r; g.fillRect(0, 0, S, S);
});

export function createFlare() {
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const T = { glow: glowTex(), burst: burstTex(), ring: ringTex(), hex: hexTex(), streak: streakTex() };
  const geo = new THREE.PlaneGeometry(1, 1);
  /* k: Lage auf der Linie Sonne → Mitte (0 = Sonne, 1 = Mitte, 2 = gespiegelt), size: Anteil der Bildhöhe */
  const parts = [
    { t: 'glow', k: 0, size: 0.55, col: [1, 0.92, 0.8], a: 0.55 },
    { t: 'burst', k: 0, size: 0.62, col: [1, 0.95, 0.85], a: 0.3, spin: true },
    { t: 'glow', k: 0, size: 0.12, col: [1, 1, 1], a: 0.9 },
    { t: 'streak', k: 0, size: 0.9, w: 0.05, col: [0.75, 0.85, 1], a: 0.13 },
    { t: 'hex', k: 0.45, size: 0.07, col: [0.5, 0.9, 0.7], a: 0.16 },
    { t: 'ring', k: 0.72, size: 0.16, col: [0.6, 0.75, 1], a: 0.22 },
    { t: 'hex', k: 1.18, size: 0.11, col: [1, 0.6, 0.35], a: 0.14 },
    { t: 'glow', k: 1.35, size: 0.05, col: [0.7, 0.8, 1], a: 0.3 },
    { t: 'hex', k: 1.55, size: 0.2, col: [0.55, 0.7, 1], a: 0.1 },
    { t: 'ring', k: 1.85, size: 0.38, col: [1, 0.75, 0.5], a: 0.12 },
    { t: 'glow', k: 2.1, size: 0.09, col: [0.9, 0.6, 1], a: 0.16 },
  ].map((p) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      map: T[p.t], color: new THREE.Color(...p.col), transparent: true, blending: THREE.AdditiveBlending,
      depthTest: false, depthWrite: false, toneMapped: false, opacity: 0,
    }));
    m.frustumCulled = false;
    scene.add(m);
    return { ...p, m };
  });
  let level = 0;

  return {
    /* sx, sy: Sonne im Bild (−1…1), vis: 0…1 (schon geglättet), tint: Farbe des Sonnenlichts am Ort */
    update(sx, sy, vis, tint, aspect, time) {
      level = vis;
      if (vis <= 0.002) return;
      // nahe am Bildrand ausblenden
      const edge = Math.max(Math.abs(sx), Math.abs(sy));
      const fade = vis * (1 - THREE.MathUtils.smoothstep(edge, 0.95, 1.3));
      for (const p of parts) {
        const x = sx * (1 - p.k), y = sy * (1 - p.k);
        p.m.position.set(x, y, 0);
        const h = p.size * 2;
        p.m.scale.set(h * (p.t === 'streak' ? 1 : 1) / aspect, p.t === 'streak' ? h * p.w : h, 1);
        if (p.spin) p.m.rotation.z = sx * 0.6 + sy * 0.4;
        p.m.material.opacity = p.a * fade;
        p.m.material.color.setRGB(p.col[0] * tint.r, p.col[1] * tint.g, p.col[2] * tint.b);
      }
    },
    render(renderer) {
      if (level <= 0.002) return;
      const ac = renderer.autoClear;
      renderer.autoClear = false;
      renderer.render(scene, cam);
      renderer.autoClear = ac;
    },
  };
}
