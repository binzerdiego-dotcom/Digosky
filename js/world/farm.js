/* Anbau in der Welt (Prompt 17c): zeichnet die Pflanzen aller Felder und Gewächshäuser einer Basis als Instanzen
   (je Art und Detailstufe ein Zeichenaufruf), lässt sie sichtbar wachsen und reifen und schickt die Gleiter der
   Erntemaschinen los: hinfliegen, Reihe für Reihe abernten, die Ernte fliegt in den Korb, zurück zur Station.
   Gerechnet wird in js/player/farm.js, hier steht nur die Anzeige.

   setCrop(u, { crop, g, dg, fed })  Zustand eines Felds: Pflanze, Wachstum 0..1, Wachstum je Sekunde, gedüngt
   setJob(u, { to, crop, k, load, fly, cut, all } | null)  Einsatz einer Erntemaschine: Ziel, Sekunden seit dem Start,
                                      Dauer von Hinflug und Ernte, was der Gleiter trägt; null = parkt auf der Station */
import * as THREE from 'three';
import { anchor, release } from '../core/origin.js';
import { cropGeometry, cropMaterial, cropDepth, CROP_FIELD, CROP_U } from '../models/crops.js';
import { harvestGlider, PAD } from '../models/farm.js';
import { RESOURCES } from './resources.js';

const FINE = 20, SEE = 170, SHADOW = 60;           // m: volle Form bis, sichtbar bis, Schatten bis
const BITS = 40;                                   // Früchte, die zum Gleiter fliegen (alle Gleiter zusammen)
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const hash = (n) => { const x = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };      // fester Zufall 0..1

/* Grösse der Pflanze, der Früchte und Reife bei Wachstum g */
const sizeAt = (g) => 0.13 + 0.87 * smooth(0, 0.78, g);
const fruitAt = (g) => smooth(0.42, 0.97, g);
const ripeAt = (g) => smooth(0.55, 1, g);

/* world = Gebäude der Basis (js/world/base.js, createBaseScene) */
export function createFarmScene(scene, world) {
  const root = new THREE.Group(); scene.add(root);
  const fields = new Map(), gliders = new Map(), sets = new Map();        // u → Feld, u → Gleiter, 'art:fern' → Instanzen
  let C = null, dirty = false, time = 0, lodT = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const local = (x, y, z) => [x - C.x, y - C.y, z - C.z];
  function place(it) { if (!C) { C = { x: it.rec.x, y: it.site.floor, z: it.rec.z }; anchor(root, C.x, C.y, C.z); } }

  /* Pflanzen eines Felds: Lage, Drehung und Grösse je Pflanze (fester Zufall aus Nummer und Platz) */
  function plantsOf(f) {
    const it = world.get(f.u), F = CROP_FIELD[f.crop], out = [];
    if (!it?.plots) return out;
    place(it);
    const list = it.plots.list, n = list.length, seed = f.u * 977;
    list.forEach(([x, y, z], i) => {
      for (let k = 0; k < F.per; k++) {
        const h = (j) => hash(seed + i * 31 + k * 7 + j * 131), a = k / F.per * 6.283 + h(1) * 0.9, r = F.per > 1 ? F.gap : 0;
        const lx = x + Math.cos(a) * r * 1.35 + (h(2) - 0.5) * 0.1, lz = z + Math.sin(a) * r + (h(3) - 0.5) * 0.08, w = it.site.F.toW(lx, lz);
        out.push({ p: local(w.x, it.site.floor + y, w.z), ry: h(4) * 6.283, s: F.s * (0.88 + h(5) * 0.26) * (it.plots.door ? 0.86 : 1), late: h(6) * 0.09, at: (i + 0.5) / n });
      }
    });
    return out;
  }
  function setOf(crop, far, need) {
    const key = crop + ':' + far; let S = sets.get(key);
    if (S && S.cap >= need) return S;
    const cap = Math.ceil(need * 1.25 / 32) * 32;
    if (S) { root.remove(S.im); S.im.geometry.dispose(); S.im.dispose(); }
    const src = cropGeometry(crop, far), geo = new THREE.BufferGeometry();
    for (const k in src.attributes) geo.setAttribute(k, src.attributes[k]);
    geo.setIndex(src.index);
    const grow = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); grow.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aGrow', grow);
    const im = new THREE.InstancedMesh(geo, cropMaterial(), cap); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.customDepthMaterial = cropDepth(); im.receiveShadow = true; im.boundingSphere = new THREE.Sphere();
    root.add(im);
    S = { im, grow, cap, n: 0 }; sets.set(key, S);
    return S;
  }
  /* Alle Instanzen neu schreiben (nur wenn sich ein Feld sichtbar geändert hat) */
  const box = new THREE.Box3();
  function rewrite() {
    dirty = false;
    const want = new Map();
    for (const f of fields.values()) if (f.lod >= 0) { const key = f.crop + ':' + (f.lod > 0); want.set(key, (want.get(key) || 0) + f.plants.length); }
    for (const [key, S] of sets) { S.n = 0; if (!want.has(key)) S.im.visible = false; }
    for (const [key, n] of want) {
      const [crop, far] = key.split(':'), S = setOf(crop, far === 'true', n);
      let i = 0, near = false; box.makeEmpty();
      for (const f of fields.values()) {
        if (f.lod < 0 || f.crop !== crop || (f.lod > 0) !== (far === 'true')) continue;
        near ||= f.near;
        for (const p of f.plants) {
          // abgeerntet: steht schon als Setzling da
          const cut = f.cut > p.at ? 1 : 0, g = cut ? 0 : Math.max(0, Math.min(1, f.g * (1 + p.late) - p.late)), k = sizeAt(g) * p.s;
          m4.compose(v.set(...p.p), q.setFromAxisAngle(UP, p.ry), s.set(k, k, k));
          S.im.setMatrixAt(i, m4); S.grow.setXY(i, fruitAt(g), ripeAt(g)); i++;
          box.expandByPoint(v);
        }
      }
      S.n = S.im.count = i; S.im.visible = i > 0; S.im.castShadow = near;
      S.im.instanceMatrix.needsUpdate = true; S.grow.needsUpdate = true;
      box.getBoundingSphere(S.im.boundingSphere); S.im.boundingSphere.radius += 1.5;
    }
  }

  /* ---------- Gleiter ---------- */
  const bitGeo = new THREE.SphereGeometry(0.05, 8, 6), bitMat = new THREE.MeshStandardMaterial({ roughness: 0.4 });
  const bits = new THREE.InstancedMesh(bitGeo, bitMat, BITS); bits.count = 0; bits.frustumCulled = false; bits.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(bits);
  const fly = [], tint = new THREE.Color();
  const colorOf = (id) => RESOURCES[id]?.color || '#c9952e';
  function gliderOf(u) {
    const it = world.get(u);
    if (!it) return null;
    let G = gliders.get(u);
    if (G && G.tier === it.rec.tier) return G;
    if (G) dropGlider(u);
    place(it);
    const M = harvestGlider(it.rec.tier), p = it.site.F.toW(PAD[0], PAD[2]);
    root.add(M.root);
    G = { u, tier: it.rec.tier, M, home: [...local(p.x, it.site.floor + PAD[1], p.z), it.rec.r], pos: null, yaw: it.rec.r, job: null, k: 0, cutAt: -1, roll: 0, pitch: 0, spit: 0 };
    G.pos = G.home.slice(0, 3);
    gliders.set(u, G);
    return G;
  }
  function dropGlider(u) {
    const G = gliders.get(u);
    if (!G) return;
    root.remove(G.M.root); G.M.root.traverse((o) => o.geometry?.dispose()); G.M.load.material.dispose();
    gliders.delete(u);
  }
  /* Punkt über dem Feld nach dem Anteil c der Ernte: je zwei Reihen auf einmal, hin und zurück */
  function sweepAt(it, c) {
    const P = it.plots, xs = P.list.map((l) => l[0]), x0 = Math.min(...xs) - 0.5, x1 = Math.max(...xs) + 0.5, rows = P.rows || 2;
    const t = c * rows, r = Math.min(rows - 1, Math.floor(t)), k = smooth(0, 1, t - r), x = r % 2 ? lerp(x1, x0, k) : lerp(x0, x1, k), row = P.list[r * P.list.length / rows][2];
    const next = P.list[Math.min(rows - 1, r + 1) * P.list.length / rows][2], turn = smooth(0.86, 1, t - r) * 0.5 + (r ? 0.5 * (smooth(0, 0.14, t - r) - 1) : 0), prev = r ? P.list[(r - 1) * P.list.length / rows][2] : row;
    const z = turn >= 0 ? lerp(row, next, turn) : lerp(row, prev, -turn);
    return { x, z, dir: r % 2 ? -1 : 1 };
  }
  const near = (a, b, k) => { let d = (b - a) % 6.28318; if (d > Math.PI) d -= 6.28318; if (d < -Math.PI) d += 6.28318; return a + d * k; };
  function moveGlider(G, dt) {
    const J = G.job, M = G.M; let to = G.home, yaw = G.home[3], lift = 0, hum = 0, cutting = false;
    if (J) {
      G.k = Math.min(J.all, G.k + dt);
      const it = world.get(J.to);
      if (it?.plots) {
        const P = it.plots, W = (x, y, z) => { const w = it.site.F.toW(x, z); return local(w.x, it.site.floor + y, w.z); };
        const cut = Math.max(0, Math.min(1, (G.k - J.fly) / J.cut)), out = G.k < J.fly, back = G.k > J.fly + J.cut;
        const spot = (c) => { if (P.door) return { p: W(...P.door), yaw: it.rec.r + Math.PI }; const a = sweepAt(it, c); return { p: W(a.x, P.hover, a.z), yaw: it.rec.r + a.dir * Math.PI / 2 }; };
        const A = spot(back ? 1 : cut);
        hum = 1;
        if (out || back) {
          // Bogen zwischen Station und Feld: steigen, fliegen, sinken
          const t = out ? G.k / J.fly : 1 - (G.k - J.fly - J.cut) / Math.max(0.01, J.all - J.fly - J.cut), e = smooth(0.08, 0.94, t), H = G.home;
          const h = 1.5 + Math.min(2.2, Math.hypot(A.p[0] - H[0], A.p[2] - H[2]) * 0.09);
          to = [lerp(H[0], A.p[0], e), lerp(H[1], A.p[1], smooth(0.1, 0.95, t)) + h * Math.sin(Math.PI * smooth(0, 1, t)) ** 0.7, lerp(H[2], A.p[2], e)];
          const dir = Math.atan2(A.p[0] - H[0], A.p[2] - H[2]) + (out ? 0 : Math.PI), w = smooth(0, 0.25, t) * (1 - smooth(0.78, 1, t));
          yaw = near(t < 0.5 ? H[3] : A.yaw, dir, w);
        } else { to = A.p; yaw = A.yaw; cutting = true; lift = Math.sin(time * 2.3) * 0.05; }
        const f = fields.get(J.to);
        if (f) { const c = back ? 1 : out ? 0 : cut; if (c !== f.cut && f.g >= 1) { f.cut = c; dirty = true; } if (cutting) spit(G, f, it, cut, dt); }
      }
    }
    const px = G.pos[0], pz = G.pos[2], K = 1 - Math.exp(-dt * 9);
    G.pos = [lerp(px, to[0], K), lerp(G.pos[1], to[1] + lift, K), lerp(pz, to[2], K)]; G.yaw = near(G.yaw, yaw, 1 - Math.exp(-dt * 4));
    // in Flugrichtung neigen
    const vx = (G.pos[0] - px) / Math.max(dt, 0.001), vz = (G.pos[2] - pz) / Math.max(dt, 0.001), sn = Math.sin(G.yaw), cs = Math.cos(G.yaw), f = vx * sn + vz * cs, r = vx * cs - vz * sn;
    G.pitch = lerp(G.pitch, Math.max(-0.3, Math.min(0.3, f * 0.035)), 1 - Math.exp(-dt * 4)); G.roll = lerp(G.roll, Math.max(-0.35, Math.min(0.35, -r * 0.05)), 1 - Math.exp(-dt * 4));
    M.root.position.set(...G.pos); M.root.rotation.set(G.pitch, G.yaw, G.roll, 'YXZ');
    M.jets.visible = hum > 0; M.beam.visible = cutting;
    const full = J && (J.load || G.k > J.fly + 0.2) ? (J.load ? 1 : Math.min(1, (G.k - J.fly) / J.cut)) : 0;
    M.load.visible = full > 0.05; if (M.load.visible) { M.load.scale.set(1, 0.3 + 0.7 * full, 1); M.load.material.color.set(colorOf(J.load || J.crop)).lerp(tint.set('#ffffff'), 0.08); }
  }
  /* Früchte lösen sich von den Pflanzen und fliegen in den Korb */
  function spit(G, f, it, cut, dt) {
    G.spit += dt * 11;
    while (G.spit >= 1) {
      G.spit--;
      if (fly.length >= BITS) continue;
      const list = f.plants, i = Math.min(list.length - 1, Math.floor(cut * list.length + hash(time * 977 + G.spit) * 3));
      fly.push({ from: list[i].p, G, k: 0, crop: f.crop, dy: 0.25 + hash(time * 331) * 0.4, w: hash(time * 71) - 0.5 });
    }
  }
  function moveBits(dt) {
    let n = 0;
    for (let i = fly.length - 1; i >= 0; i--) { fly[i].k += dt * 1.9; if (fly[i].k >= 1) fly.splice(i, 1); }
    for (const b of fly) {
      const e = b.k * b.k * (3 - 2 * b.k), p = b.G.pos;
      v.set(lerp(b.from[0], p[0], e) + b.w * 0.8 * Math.sin(b.k * 3.14), lerp(b.from[1] + b.dy, p[1] + 0.6, e) + Math.sin(b.k * 3.14) * 0.35, lerp(b.from[2], p[2], e));
      m4.compose(v, q.identity(), s.setScalar(1.1 - 0.5 * e)); bits.setMatrixAt(n, m4); bits.setColorAt(n, tint.set(colorOf(b.crop))); n++;
    }
    bits.count = n; bits.visible = n > 0;
    if (n) { bits.instanceMatrix.needsUpdate = true; if (bits.instanceColor) bits.instanceColor.needsUpdate = true; }
  }

  return {
    setCrop(u, o) {
      let f = fields.get(u);
      if (!f) { f = { u, crop: '', g: 0, cut: 0, plants: [], lod: -1, near: false, tier: -1 }; fields.set(u, f); lodT = 0; }
      const it = world.get(u);
      if (!it) return;
      if (f.crop !== o.crop || f.tier !== it.rec.tier) { f.crop = o.crop; f.tier = it.rec.tier; f.plants = plantsOf(f); dirty = true; }
      if (Math.abs(o.g - f.g) > 0.004 || (o.g >= 1) !== (f.g >= 1)) { if (o.g < f.g) f.cut = 0; f.g = o.g; dirty = true; }
    },
    setJob(u, job) {
      const G = gliderOf(u);
      if (!G) return;
      if (G.job && (!job || job.to !== G.job.to)) { const f = fields.get(G.job.to); if (f?.cut) { f.cut = 0; dirty = true; } }
      G.job = job; G.k = job ? job.k : 0;
    },
    remove(u) { if (fields.delete(u)) dirty = true; dropGlider(u); },
    /* glow = wie stark Leuchtsaft und Kristalle strahlen (nachts mehr), focus = Figur (Welt) */
    tick(dt, focus, night = 0) {
      if (!C) return;
      time += dt; CROP_U.time.value = time; CROP_U.glow.value = 0.35 + 0.65 * night;
      if ((lodT -= dt) <= 0) {
        lodT = 0.35;
        for (const f of fields.values()) {
          const it = world.get(f.u), d = it ? Math.hypot(it.rec.x - focus.x, it.rec.z - focus.z) : 1e9, far = f.lod === 1 ? FINE - 2 : FINE + 2;
          const lod = !it || d > SEE || (it.anim && !it.anim.bounce) ? -1 : d > far ? 1 : 0, close = d < SHADOW;
          if (lod !== f.lod || close !== f.near) { f.lod = lod; f.near = close; dirty = true; }
        }
      }
      for (const G of gliders.values()) {
        const it = world.get(G.u), show = !!it && !(it.anim && !it.anim.bounce) && Math.hypot(it.rec.x - focus.x, it.rec.z - focus.z) < SEE;
        G.M.root.visible = show;
        if (show) moveGlider(G, dt);
      }
      if (fly.length || bits.visible) moveBits(dt);
      if (dirty) rewrite();
    },
    /* für Tests: Zahl der Instanzen und Dreiecke */
    stats: () => [...sets].filter(([, S]) => S.im.visible).map(([k, S]) => [k, S.n, S.n * S.im.geometry.index.count / 3]),
    dispose() {
      for (const u of [...gliders.keys()]) dropGlider(u);
      for (const S of sets.values()) { S.im.geometry.dispose(); S.im.dispose(); }
      sets.clear(); fields.clear(); fly.length = 0; bitGeo.dispose(); bitMat.dispose(); bits.dispose();
      scene.remove(root); release(root);
    },
  };
}
