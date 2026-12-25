/* Bild der Pilotin oder des Piloten im Funk (Prompt 21): dieselbe Figur wie in der Welt (js/models/npc), einmal vor einem
   Cockpit aufgenommen. Gebaut wird in kleinen Schritten über mehrere Bilder, damit nichts ruckelt; bis dahin zeigt der Funk
   Rauschen. Fertige Bilder bleiben gemerkt. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { npcSteps } from '../models/npc/npc.js';
import { castNpc } from '../npc/cast.js';

const W = 348, H = 232, BUDGET = 3;                    // Bildgrösse (px), Rechenzeit je Bild (ms)
const JOB = { polizei: 'polizei', frachter: 'pilot', bergbau: 'arbeiter', jacht: 'haendler', shuttle: 'pilot', jaeger: 'pilot', gleiter: 'zivil', lastgleiter: 'arbeiter' };

export function createPilotView(renderer) {
  const cache = new Map(), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(16.5, W / H, 0.1, 12), rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType });
  const px = new Uint16Array(W * H * 4), pic = document.createElement('canvas'); pic.width = W; pic.height = H;
  let job = null, stage = null, warm = false;
  function build() {
    scene.background = new THREE.Color(0x0a121b);
    const mat = (c, r = 0.6, m = 0.2, e = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: e, emissiveIntensity: 1 });
    const box = (w, h, d, x, y, z, M, rz = 0) => { const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * 0.3), M); o.position.set(x, y, z); o.rotation.z = rz; scene.add(o); return o; };
    const seat = mat(0x20262c, 0.75, 0), wall = mat(0x39434d, 0.5, 0.5), rib = mat(0x6d7780, 0.4, 0.7);
    // Sitz mit Kopfstütze, gewölbte Rückwand mit Spanten, zwei Anzeigen
    box(0.62, 0.95, 0.16, 0, 1.12, -0.3, seat); box(0.34, 0.2, 0.13, 0, 1.68, -0.28, seat);
    box(2.6, 2.4, 0.1, 0, 1.4, -1.25, wall); for (const x of [-0.92, -0.46, 0.46, 0.92]) box(0.07, 2.4, 0.12, x, 1.4, -1.16, rib, x * -0.14);
    box(0.44, 0.28, 0.03, -0.55, 1.72, -1.1, rib); box(0.32, 0.38, 0.03, 0.56, 1.62, -1.1, rib);
    display(0.38, 0.22, -0.55, 1.72, '#5fd6e6'); display(0.26, 0.32, 0.56, 1.62, '#ffab5e'); box(1.4, 0.03, 0.03, 0, 2.02, -1.1, mat(0x000000, 0.4, 0, 0xdfeaff));
    const key = new THREE.DirectionalLight(0xffe9d2, 3.4), rim = new THREE.DirectionalLight(0x59c8ff, 2.2), fill = new THREE.HemisphereLight(0xa8c4dc, 0x3a3026, 2.1);
    key.position.set(-1.2, 1.1, 2); rim.position.set(1.8, 0.7, -1.2); scene.add(key, rim, fill);
    stage = { key };
  }
  /* Kleine Anzeige an der Rückwand: Kurve, Balken und Zeilen auf dunklem Glas */
  function display(w, h, x, y, color) {
    const c = document.createElement('canvas'), K = 260; c.width = w * K; c.height = h * K; const g = c.getContext('2d'), X = c.width, Y = c.height;
    g.fillStyle = '#06131b'; g.fillRect(0, 0, X, Y); g.strokeStyle = g.fillStyle = color; g.lineWidth = 2; g.globalAlpha = 0.9;
    g.beginPath(); for (let i = 0; i <= 24; i++) g.lineTo(6 + i / 24 * (X - 12), Y * 0.38 + Math.sin(i * 0.9) * Math.cos(i * 0.31) * Y * 0.2); g.stroke();
    for (let i = 0; i < 7; i++) { const b = Y * (0.08 + 0.17 * Math.abs(Math.sin(i * 2.3))); g.fillRect(7 + i * (X - 14) / 7, Y * 0.92 - b, (X - 14) / 7 - 4, b); }
    g.globalAlpha = 0.18; for (let i = 1; i < 5; i++) g.fillRect(4, Y * i / 5, X - 8, 1);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t })); o.position.set(x, y, -1.075); scene.add(o);
  }
  /* Halbe Genauigkeit → Bildschirmfarbe */
  function shoot() {
    const old = renderer.getRenderTarget(), shadow = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = shadow;
    const c = pic.getContext('2d'), img = c.createImageData(W, H), f = THREE.DataUtils.fromHalfFloat, tone = (x) => { x *= 1.05; x = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); return 255 * Math.pow(Math.min(1, Math.max(0, x)), 1 / 2.2); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = ((H - 1 - y) * W + x) * 4, b = (y * W + x) * 4; for (let k = 0; k < 3; k++) img.data[b + k] = tone(f(px[a + k])); img.data[b + 3] = 255; }
    c.putImageData(img, 0, 0); return pic.toDataURL('image/jpeg', 0.86);
  }
  const html = (url) => `<span class="pv${url ? '' : ' wait'}"${url ? ` style="background-image:url(${url})"` : ''}></span>`;
  return {
    /* Bild als HTML; ready(html) meldet sich, sobald es fertig ist */
    get(ship, ready) {
      const id = ship.pilot.seed, url = cache.get(id);
      if (url) return html(url);
      if (job?.id !== id) {
        if (!stage) build();
        const J = JOB[ship.type], dna = castNpc(id, { job: J, species: ship.pilot.species, fem: ship.pilot.fem });
        job?.npc?.dispose(); job = { id, ready, it: npcSteps({ ...dna, fine: 1 }), npc: null };
      } else job.ready = ready;
      return html(null);
    },
    /* Jedes Bild: ein Stück weiter bauen */
    tick() {
      if (!job) return;
      const t = performance.now(), j = job;
      if (!j.npc) { while (performance.now() - t < BUDGET) { const r = j.it.next(); if (r.done) { j.npc = r.value; return; } } return; }
      const n = j.npc, g = n.g; scene.add(g);
      if (j.warm) { job = null; const done = () => { scene.remove(g); n.dispose(); }; const old = renderer.getRenderTarget();
        renderer.setRenderTarget(rt); renderer.compileAsync(scene, cam).then(done, done); renderer.setRenderTarget(old); return;
      }
      g.rotation.y = 0.16 * (j.id % 2 ? 1 : -1); g.updateMatrixWorld(true); n.skeleton.update?.();
      const y = n.eyeY; g.position.y = 1.62 - y; cam.position.set(0.05, 1.64, 1.75); cam.lookAt(0, 1.6, 0); g.updateMatrixWorld(true); cam.updateMatrixWorld();
      const url = shoot(); scene.remove(g); n.dispose(); job = null;
      if (cache.size > 30) cache.delete(cache.keys().next().value);
      cache.set(j.id, url); j.ready?.(html(url));
    },
    /* Früh im Hintergrund: eine Person bauen und die Shader für diese Szene vorbereiten, sonst ruckelt der erste Funkspruch */
    warm() { if (warm || job) return; warm = true; if (!stage) build(); job = { id: 0, it: npcSteps({ ...castNpc(1, { job: 'pilot', species: 'mensch' }), fine: 1 }), npc: null, warm: true }; },
    scene, cam, busy: () => !!job,
  };
}
