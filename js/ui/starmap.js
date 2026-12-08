/* Sternenkarte im UI-Stil: drei Ebenen Galaxie → System → Planet mit Steckbrief.
   Gezeichnet wird auf ein eigenes 2D-Canvas über dem Spiel (das 3D-Bild pausiert solange).
   Galaxie: weich zoomen (Mausrad, rechter Stick) und verschieben (ziehen, linker Stick), Stern anklicken.
   System: Planeten kreisen um ihren Stern, anklicken öffnet den Steckbrief. Planet: drehende Kugel und
   alle Daten aus dem Generator. Esc / B geht eine Ebene zurück, auf der Galaxie-Ebene schliesst es die Karte. */
import { STAR_TYPES, GALAXY_RADIUS } from '../world/galaxy.js';
import { paintPlanet, planetThumb, pumpPlanets, dropPlanetJobs } from './planetart.js';
import { padAxes, padPressed, device, label } from '../core/input.js';

const $ = (id) => document.getElementById(id);
const root = $('starmap'), cv = $('starmap-canvas'), ctx = cv.getContext('2d');
const info = $('sm-info'), crumbs = $('sm-crumbs'), keysEl = $('sm-keys');

let G = null, here = null, onClose = null, isOpen = false, opts = {};
let W = 0, H = 0, dpr = 1;
const v = { level: 'galaxy', sys: null, planet: null, hover: null, sel: null, fade: 1, t: 0, factions: false };
const cam = { x: 0, y: 0, z: 0.01, tx: 0, ty: 0, tz: 0.01 };
const mouse = { x: -1, y: -1, down: false, drag: 0, lx: 0, ly: 0, active: false };
let glow = null, factionLayer = null, byType = null, bigPlanet = null, planetRot = 0;
let sysHits = [];          // Trefferflächen der Systemansicht

const PANEL = () => (W > 900 ? Math.min(400, W * 0.34) : 0) * dpr;   // Breite des Info-Panels (Gerätepixel)
const fitZoom = () => Math.min(W * dpr - PANEL(), H * dpr) / (GALAXY_RADIUS * 2.3);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ---------- Öffnen / Schliessen ---------- */
/* options.jump (Prompt 10): Sprungziel für den Hyperraum. { get() → Ziel oder null, set(ziel|null),
   inShip (im Schiff geöffnet: Knopf springt sofort), now(ziel) } – Ziel = { system, name, station? } */
export function openStarmap(galaxy, where, close, options = {}) {
  if (G !== galaxy) { G = galaxy; buildLayers(); }
  here = where; onClose = close; isOpen = true; opts = options;
  root.hidden = false;
  resize();
  // Start: ganze Galaxie, dann sanft zum eigenen System hinein
  const h = G.systems[here.system];
  cam.x = 0; cam.y = 0; cam.z = fitZoom();
  cam.tx = h.x; cam.ty = h.y; cam.tz = fitZoom() * 9;
  setLevel('galaxy');
  v.sel = h;
  renderInfo();
}
export function closeStarmap() {
  if (!isOpen) return;
  isOpen = false; root.hidden = true;
  onClose?.();
}
export const starmapOpen = () => isOpen;

function setLevel(level, data) {
  v.level = level; v.fade = 0; v.hover = null;
  if (level === 'system') {
    v.sys = data; v.sel = null;
    const mine = new Set([...data.planets.flatMap((p) => [p, ...p.moons]), ...(data.belt?.rocks || []), ...(data.comets || [])]);
    dropPlanetJobs((p) => mine.has(p));       // Oberflächen anderer Systeme nicht weiterrechnen
  }
  if (level === 'planet') { v.planet = data; planetRot = 0.6; }
  renderCrumbs(); renderInfo(); renderKeys();
}
function back() {
  if (v.level === 'planet') setLevel('system', v.sys);
  else if (v.level === 'system') { const s = G.systems[v.sys.id]; setLevel('galaxy'); v.sel = s; cam.tx = s.x; cam.ty = s.y; renderInfo(); }
  else closeStarmap();
}

/* ---------- Vorberechnete Ebenen (einmal je Galaxie) ---------- */
function buildLayers() {
  // Leuchten der Galaxie: jedes System als weicher Fleck, danach weichgezeichnet
  const S = 1024, k = S / (GALAXY_RADIUS * 2.3), o = S / 2;
  const raw = document.createElement('canvas'); raw.width = raw.height = S;
  const g = raw.getContext('2d');
  g.globalCompositeOperation = 'lighter';
  const core = g.createRadialGradient(o, o, 0, o, o, S * 0.22);
  core.addColorStop(0, 'rgba(255,214,170,.55)'); core.addColorStop(0.4, 'rgba(255,170,120,.16)'); core.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = core; g.fillRect(0, 0, S, S);
  for (const s of G.systems) {
    g.fillStyle = STAR_TYPES[s.star].color;
    g.globalAlpha = 0.07;
    g.beginPath(); g.arc(o + s.x * k, o + s.y * k, 5, 0, 6.283); g.fill();
  }
  glow = document.createElement('canvas'); glow.width = glow.height = S;
  const gg = glow.getContext('2d');
  gg.filter = 'blur(10px)'; gg.drawImage(raw, 0, 0);
  gg.filter = 'blur(2px)'; gg.globalAlpha = 0.6; gg.globalCompositeOperation = 'lighter'; gg.drawImage(raw, 0, 0);
  // Fraktionsgebiete
  factionLayer = document.createElement('canvas'); factionLayer.width = factionLayer.height = 512;
  const f = factionLayer.getContext('2d'), kf = 512 / (GALAXY_RADIUS * 2.3);
  for (const s of G.systems) {
    if (s.faction < 0) continue;
    f.fillStyle = G.factions[s.faction].color; f.globalAlpha = 0.05;
    f.beginPath(); f.arc(256 + s.x * kf, 256 + s.y * kf, 9, 0, 6.283); f.fill();
  }
  // Sterne nach Typ gruppiert (weniger Farbwechsel beim Zeichnen)
  byType = Object.keys(STAR_TYPES).map((key) => ({ key, color: STAR_TYPES[key].color, size: STAR_TYPES[key].size, list: G.systems.filter((s) => s.star === key) }));
}

function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
}
addEventListener('resize', () => { if (isOpen) resize(); });

/* ---------- Umrechnung Galaxie ↔ Bildschirm (Gerätepixel) ---------- */
const centerX = () => (W * dpr - PANEL()) / 2, centerY = () => (H * dpr) / 2;
const toScreen = (x, y) => [(x - cam.x) * cam.z + centerX(), (y - cam.y) * cam.z + centerY()];
const toGalaxy = (sx, sy) => [(sx - centerX()) / cam.z + cam.x, (sy - centerY()) / cam.z + cam.y];

function zoomAt(f, sx, sy) {
  const minZ = fitZoom() * 0.8, maxZ = 0.6 * dpr;
  const nz = Math.min(maxZ, Math.max(minZ, cam.tz * f));
  // Punkt unter dem Mauszeiger bleibt stehen
  const [gx, gy] = [(sx - centerX()) / cam.tz + cam.tx, (sy - centerY()) / cam.tz + cam.ty];
  cam.tx = gx - (sx - centerX()) / nz; cam.ty = gy - (sy - centerY()) / nz; cam.tz = nz;
}

/* ---------- Pro Bild ---------- */
export function starmapTick(dt) {
  if (!isOpen) return;
  v.t += dt; v.fade = Math.min(1, v.fade + dt * 4);
  padInput(dt);
  pumpPlanets(6);             // Planeten-Oberflächen in kleinen Häppchen weiterrechnen
  // weiches Nachziehen der Kamera (unabhängig von der Bildrate)
  const k = 1 - Math.exp(-dt * 7);
  cam.x += (cam.tx - cam.x) * k; cam.y += (cam.ty - cam.y) * k;
  cam.z = Math.exp(Math.log(cam.z) + (Math.log(cam.tz) - Math.log(cam.z)) * k);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  const bg = ctx.createRadialGradient(centerX(), centerY(), 0, centerX(), centerY(), Math.max(W, H) * dpr * 0.75);
  bg.addColorStop(0, '#0d1b2e'); bg.addColorStop(1, '#03070e');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.globalAlpha = v.fade;
  if (v.level === 'galaxy') drawGalaxy();
  else if (v.level === 'system') drawSystem(dt);
  else drawPlanet(dt);
  ctx.globalAlpha = 1;
}

/* ---------- Galaxie ---------- */
function drawGalaxy() {
  const S = GALAXY_RADIUS * 2.3, [gx, gy] = toScreen(-S / 2, -S / 2), size = S * cam.z;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = v.fade * 0.95;
  ctx.drawImage(glow, gx, gy, size, size);
  if (v.factions) { ctx.globalAlpha = v.fade; ctx.drawImage(factionLayer, gx, gy, size, size); }
  ctx.globalAlpha = v.fade;
  // Sterne: Grösse wächst sanft mit dem Zoom
  const zf = Math.max(0, Math.log2(cam.z / fitZoom()));
  const w = cv.width, h = cv.height;
  for (const t of byType) {
    ctx.fillStyle = t.color;
    const r = Math.min(5 * dpr, t.size * dpr * (0.55 + zf * 0.32));
    for (const s of t.list) {
      const sx = (s.x - cam.x) * cam.z + centerX(), sy = (s.y - cam.y) * cam.z + centerY();
      if (sx < -10 || sy < -10 || sx > w + 10 || sy > h + 10) continue;
      if (r < 1.6) ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
      else { ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.283); ctx.fill(); if (s.binary) { ctx.beginPath(); ctx.arc(sx + r * 1.6, sy - r * 0.6, r * 0.7, 0, 6.283); ctx.fill(); } }
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  // Namen, wenn weit genug hineingezoomt (nahe der Mitte zuerst, ohne Überlappung)
  if (zf > 2.2) {
    const cx = centerX(), cy = centerY(), cand = [];
    for (const s of G.systems) {
      const [sx, sy] = toScreen(s.x, s.y);
      if (sx < 0 || sy < 0 || sx > w - PANEL() || sy > h) continue;
      cand.push([(sx - cx) ** 2 + (sy - cy) ** 2, s, sx, sy]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    const used = [], max = Math.min(70, Math.floor((zf - 2) * 18));
    ctx.font = `600 ${12 * dpr}px Nunito, system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(220,232,245,.72)';
    for (const [, s, sx, sy] of cand) {
      if (used.length >= max) break;
      const bw = ctx.measureText(s.name).width, bx = sx + 8 * dpr, by = sy - 6 * dpr;
      if (used.some((u) => bx < u[2] && bx + bw > u[0] && by - 12 * dpr < u[3] && by + 4 * dpr > u[1])) continue;
      used.push([bx, by - 12 * dpr, bx + bw, by + 4 * dpr]);
      ctx.fillText(s.name, bx, by + 4 * dpr);
    }
  }
  // Heimat, Auswahl und Zeiger
  const hm = G.systems[here.system];
  marker(hm, '#ff8a3d', 'Hier · ' + hm.name, true);
  if (v.sel && v.sel !== hm) marker(v.sel, '#7fd4ff', v.sel.name, true);
  if (v.hover && v.hover !== v.sel && v.hover !== hm) marker(v.hover, 'rgba(255,255,255,.85)', v.hover.name, false);
  if (device.last === 'pad') crosshair();
  scaleBar();
}

function marker(s, color, text, ring) {
  const [sx, sy] = toScreen(s.x, s.y), r = (ring ? 11 : 8) * dpr + Math.sin(v.t * 3) * dpr;
  ctx.strokeStyle = color; ctx.lineWidth = 2 * dpr;
  ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.283); ctx.stroke();
  ctx.font = `800 ${13 * dpr}px Nunito, system-ui, sans-serif`;
  const tw = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(8,16,28,.7)';
  roundRect(sx + r + 6 * dpr, sy - 11 * dpr, tw + 16 * dpr, 22 * dpr, 11 * dpr); ctx.fill();
  ctx.fillStyle = color; ctx.fillText(text, sx + r + 14 * dpr, sy + 4.5 * dpr);
}
function crosshair() {
  const x = centerX(), y = centerY(), a = 9 * dpr;
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.5 * dpr;
  ctx.beginPath(); ctx.moveTo(x - a * 2, y); ctx.lineTo(x - a, y); ctx.moveTo(x + a, y); ctx.lineTo(x + a * 2, y);
  ctx.moveTo(x, y - a * 2); ctx.lineTo(x, y - a); ctx.moveTo(x, y + a); ctx.lineTo(x, y + a * 2); ctx.stroke();
}
function scaleBar() {
  const target = 160 * dpr / cam.z;   // Lichtjahre für ca. 160 px
  const pow = Math.pow(10, Math.floor(Math.log10(target)));
  const ly = [1, 2, 5, 10].map((m) => m * pow).filter((x) => x <= target).pop();
  const px = ly * cam.z, x = 28 * dpr, y = cv.height - 70 * dpr;
  ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2 * dpr;
  ctx.beginPath(); ctx.moveTo(x, y - 5 * dpr); ctx.lineTo(x, y); ctx.lineTo(x + px, y); ctx.lineTo(x + px, y - 5 * dpr); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = `700 ${12 * dpr}px Nunito, system-ui, sans-serif`;
  ctx.fillText(ly.toLocaleString('de-CH') + ' Lichtjahre', x, y - 10 * dpr);
}
function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

function pickSystem(sx, sy, radius) {
  let best = null, bd = radius * radius;
  for (const s of G.systems) {
    const [x, y] = toScreen(s.x, s.y), d = (x - sx) ** 2 + (y - sy) ** 2;
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

/* ---------- System ---------- */
function systemLayout() {
  const sys = v.sys, n = sys.planets.length;
  const cx = centerX(), cy = centerY();
  const maxR = Math.min(cx - 40 * dpr, cy - 50 * dpr), minR = 70 * dpr;
  return { cx, cy, orbit: (i) => minR + (maxR - minR) * (n === 1 ? 0.5 : i / (n - 1)) };
}
const planetSize = (p) => (p.type === 'gas' ? 38 : 11 + Math.sqrt(p.radiusKm / 1000) * 7) * dpr;

function drawSystem() {
  const sys = v.sys, L = systemLayout(), st = sys.starInfo;
  sysHits = [];
  // Stern(e) mit Glühen
  const star = (x, y, r, color) => {
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 5);
    g.addColorStop(0, color); g.addColorStop(0.18, color + 'aa'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 5, 0, 6.283); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r * 0.75, 0, 6.283); ctx.fill();
  };
  const sr = (16 + st.size * 8) * dpr;
  if (sys.binary) {
    const a = v.t * 0.5, d = sr * 0.9, b = STAR_TYPES[sys.binary];
    star(L.cx + Math.cos(a) * d, L.cy + Math.sin(a) * d * 0.6, sr * 0.8, st.color);
    star(L.cx - Math.cos(a) * d, L.cy - Math.sin(a) * d * 0.6, sr * 0.6, b.color);
  } else star(L.cx, L.cy, sr, st.color);
  // Bahnen und Planeten
  sys.planets.forEach((p, i) => {
    const r = L.orbit(i), hov = v.hover === p || v.sel === p;
    ctx.strokeStyle = hov ? 'rgba(127,212,255,.5)' : 'rgba(255,255,255,.09)'; ctx.lineWidth = (hov ? 1.6 : 1) * dpr;
    ctx.beginPath(); ctx.ellipse(L.cx, L.cy, r, r * 0.62, 0, 0, 6.283); ctx.stroke();
  });
  drawBelt(sys, L);
  drawComets(sys, L);
  sys.planets.forEach((p, i) => {
    const r = L.orbit(i), a = i * 2.39 + v.t * 0.12 / Math.pow(i + 1, 0.9);
    const x = L.cx + Math.cos(a) * r, y = L.cy + Math.sin(a) * r * 0.62, s = planetSize(p);
    const img = planetThumb(p, s);
    ctx.drawImage(img, x - img.width / 2, y - img.width / 2);
    sysHits.push([p, x, y, s * 0.7 + 6 * dpr]);
    p.moons.forEach((m, j) => {
      const mr = s * 0.9 + (8 + j * 7) * dpr, ma = v.t * (0.6 - j * 0.1) + j * 2, ms = Math.max(6 * dpr, s * 0.32);
      const mx = x + Math.cos(ma) * mr, my = y + Math.sin(ma) * mr * 0.6;
      const mi = planetThumb(m, ms);
      ctx.drawImage(mi, mx - mi.width / 2, my - mi.width / 2);
      sysHits.push([m, mx, my, ms * 0.6 + 4 * dpr]);
    });
    const hov = v.hover === p || v.sel === p, hereP = isHere(p);
    ctx.font = `${hov ? 800 : 700} ${13 * dpr}px Nunito, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = hereP ? '#ffb26a' : hov ? '#fff' : 'rgba(220,232,245,.75)';
    ctx.fillText(p.name + (hereP ? ' · Hier' : ''), x, y + s * 0.5 + 18 * dpr);
    ctx.textAlign = 'start';
  });
  if (v.hover && v.hover.moon) {
    const hit = sysHits.find((h) => h[0] === v.hover);
    if (hit) { ctx.font = `800 ${12 * dpr}px Nunito, system-ui, sans-serif`; ctx.fillStyle = '#fff'; ctx.fillText(v.hover.name, hit[1] + 10 * dpr, hit[2] - 8 * dpr); }
  }
}
/* Bahnradius in der Darstellung für einen Abstand in AE (zwischen den Planetenbahnen eingepasst) */
function orbitForAU(sys, L, au) {
  const P = sys.planets, n = P.length;
  if (au <= P[0].orbitAU) return L.orbit(0) * Math.max(0.45, au / P[0].orbitAU);
  for (let i = 1; i < n; i++) if (au <= P[i].orbitAU) {
    const t = (au - P[i - 1].orbitAU) / (P[i].orbitAU - P[i - 1].orbitAU);
    return L.orbit(i - 1) + (L.orbit(i) - L.orbit(i - 1)) * t;
  }
  return L.orbit(n - 1) * Math.min(1.25, au / P[n - 1].orbitAU);
}
/* Asteroidengürtel: Band aus vielen Punkten (fest aus dem Seed), die grossen, landbaren Brocken als Bildchen */
function drawBelt(sys, L) {
  const b = sys.belt;
  if (!b) return;
  const r0 = orbitForAU(sys, L, b.inner), r1 = orbitForAU(sys, L, b.outer);
  let seed = (b.seed || 7) >>> 0;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  ctx.fillStyle = 'rgba(205,190,170,.42)';
  for (let i = 0; i < 520; i++) {
    const a = rnd() * 6.283 + v.t * 0.02, r = r0 + (r1 - r0) * (rnd() + rnd()) / 2, s = (0.6 + rnd() * 1.1) * dpr;
    ctx.fillRect(L.cx + Math.cos(a) * r, L.cy + Math.sin(a) * r * 0.62, s, s);
  }
  b.rocks.forEach((p, k) => {
    const a = (p.orbitDeg || k * 120) * Math.PI / 180 + v.t * 0.02, r = orbitForAU(sys, L, p.orbitAU);
    const x = L.cx + Math.cos(a) * r, y = L.cy + Math.sin(a) * r * 0.62, s = 9 * dpr;
    const img = planetThumb(p, s);
    ctx.drawImage(img, x - img.width / 2, y - img.width / 2);
    sysHits.push([p, x, y, 9 * dpr]);
    if (v.hover === p || v.sel === p || isHere(p)) bodyLabel(p, x, y + 16 * dpr);
  });
}
/* Kometen: lange, gestrichelte Ellipse um den Stern, Kopf mit Schweif weg vom Stern */
function drawComets(sys, L) {
  (sys.comets || []).forEach((c, k) => {
    const o = c.comet, a = orbitForAU(sys, L, o.apo), p = orbitForAU(sys, L, o.peri);
    const sa = (a + p) / 2, f = (a - p) / 2, sb = Math.sqrt(a * p), w = (o.argDeg || 0) * Math.PI / 180;
    // Mittelpunkt der Ellipse liegt gegenüber dem Perihel
    const cx = L.cx - Math.cos(w) * f, cy = L.cy - Math.sin(w) * f * 0.62;
    const hov = v.hover === c || v.sel === c;
    ctx.setLineDash([4 * dpr, 6 * dpr]);
    ctx.strokeStyle = hov ? 'rgba(150,220,255,.55)' : 'rgba(150,200,255,.16)'; ctx.lineWidth = dpr;
    ctx.beginPath();
    for (let i = 0; i <= 96; i++) {
      const e = i / 96 * 6.283, ex = Math.cos(e) * sa, ey = Math.sin(e) * sb;
      const x = cx + ex * Math.cos(w) - ey * Math.sin(w), y = cy + (ex * Math.sin(w) + ey * Math.cos(w)) * 0.62;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke(); ctx.setLineDash([]);
    // Lage auf der Bahn (Darstellung: gleichmässig in der exzentrischen Anomalie, am Stern schneller)
    const M = (o.phase + v.t * 0.01 + k * 0.37) * 6.283;
    let E = M; for (let j = 0; j < 6; j++) E = M + (f / sa) * Math.sin(E);
    const ex = Math.cos(E) * sa, ey = Math.sin(E) * sb;
    const x = cx + ex * Math.cos(w) - ey * Math.sin(w), y = cy + (ex * Math.sin(w) + ey * Math.cos(w)) * 0.62;
    const dx = x - L.cx, dy = y - L.cy, dl = Math.hypot(dx, dy) || 1, near = Math.max(0, 1 - dl / (orbitForAU(sys, L, 4.2)));
    const tail = (14 + 70 * near) * dpr;
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(x, y, x + dx / dl * tail, y + dy / dl * tail);
    g.addColorStop(0, 'rgba(170,215,255,.75)'); g.addColorStop(1, 'rgba(170,215,255,0)');
    ctx.strokeStyle = g; ctx.lineWidth = 3 * dpr; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx / dl * tail, y + dy / dl * tail); ctx.stroke();
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 8 * dpr);
    glow.addColorStop(0, 'rgba(230,245,255,1)'); glow.addColorStop(1, 'rgba(160,210,255,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, 8 * dpr, 0, 6.283); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    sysHits.push([c, x, y, 10 * dpr]);
    if (hov || isHere(c)) bodyLabel(c, x, y + 18 * dpr);
  });
}
function bodyLabel(p, x, y) {
  const hereP = isHere(p);
  ctx.font = `800 ${12 * dpr}px Nunito, system-ui, sans-serif`; ctx.textAlign = 'center';
  ctx.fillStyle = hereP ? '#ffb26a' : '#fff';
  ctx.fillText(p.name + (hereP ? ' · Hier' : ''), x, y);
  ctx.textAlign = 'start';
}
const isHere = (p) => here && v.sys && v.sys.id === here.system && (p.name === here.planet);
/* Hyperraum (Prompt 10): begehbare Körper und Stationen (Gasriesen über ihre Plattform) sind Sprungziele */
const jumpRef = (p, station = null) => {
  const st = station || (!p.landable && p.stations?.length ? p.stations[0].name : null);
  return { system: v.sys.id, name: p.name, ...(st ? { station: st } : {}) };
};
const canJump = (p, station = null) => {
  if (!opts.jump || !v.sys) return false;
  const r = jumpRef(p, station);
  if (!p.landable && !r.station) return false;
  return !(isHere(p) && (here.station || null) === (r.station || null));
};
const isJumpTarget = (p, station = null) => {
  const t = opts.jump?.get(), r = v.sys && jumpRef(p, station);
  return !!t && !!r && t.system === r.system && t.name === r.name && (t.station || null) === (r.station || null);
};
const hyperKey = () => label('hyper');
function jumpAction(p, station = null) {
  if (!canJump(p, station)) return;
  const r = jumpRef(p, station);
  if (opts.jump.inShip) { opts.jump.now(r); return; }
  opts.jump.set(isJumpTarget(p, station) ? null : r);
  renderInfo();
}
function jumpBtn(p, station = null, attr = 'id="sm-jump"', small = false) {
  const tgt = isJumpTarget(p, station), pad = device.last === 'pad' && !small ? ' · Ⓐ' : '';
  const what = station ? 'zur Station' : '';
  const [t, sub] = opts.jump.inShip
    ? [`Hyperraum-Sprung ${what}`.trim(), `Ausrichten, aufladen, springen${pad}`]
    : tgt ? ['Sprungziel gewählt', `Im Schiff mit ${hyperKey()} springen · Klick entfernt das Ziel${pad}`]
      : [station ? 'Station als Sprungziel' : 'Als Sprungziel wählen', `Springen im Schiff mit ${hyperKey()}${pad}`];
  return `<button class="btn ${small ? 'sm' : 'primary'}${tgt && !opts.jump.inShip ? ' on' : ''}" ${attr}><svg class="ic"><use href="#i-planet"/></svg><span class="lbl">${esc(t)}<small>${esc(sub)}</small></span></button>`;
}
/* Wegpunkt (09a): nur im eigenen System. station = Name einer Station oder null (dann der Körper selbst) */
const canMark = (p) => !!opts.waypoint && v.sys && here && v.sys.id === here.system && (!isHere(p) || p.landable);
const isMarked = (p, station = null) => { const w = opts.waypoint?.get(); return !!w && w.system === v.sys.id && w.name === p.name && (w.station || null) === station; };
function toggleMark(p, station = null) {
  opts.waypoint.set(isMarked(p, station) ? null : { system: v.sys.id, name: p.name, ...(station ? { station } : {}) });
  renderInfo();
}
const markBtn = (p, attr, station = null) => `<button class="btn sm" ${attr}><svg class="ic"><use href="#i-pin"/></svg><span class="lbl">${isMarked(p, station) ? 'Wegpunkt entfernen' : isHere(p) && !station ? 'Ankunftsort als Wegpunkt' : 'Als Wegpunkt markieren'}</span></button>`;

function pickPlanet(sx, sy) {
  let best = null, bd = Infinity;
  for (const [p, x, y, r] of sysHits) { const d = Math.hypot(x - sx, y - sy); if (d < r && d < bd) { bd = d; best = p; } }
  return best;
}

/* ---------- Planet ---------- */
function drawPlanet(dt) {
  const p = v.planet;
  planetRot += dt * 0.12;
  const size = Math.min((W * dpr - PANEL()) * 0.62, H * dpr * 0.6);
  const inner = Math.min(280, Math.round(size / dpr));     // Rechengrösse (wird hochskaliert)
  // Die Drehung ist langsam: nur neu malen, wenn sie sichtbar weitergekommen ist (spart ~2/3 der Rechenzeit)
  if (!bigPlanet || bigPlanet._for !== p || !bigPlanet._done || Math.abs(planetRot - bigPlanet._rot) > 0.006) {
    bigPlanet = paintPlanet(p, inner, planetRot, bigPlanet);
    bigPlanet._for = p; bigPlanet._rot = planetRot;
  }
  const scale = size / inner, w = bigPlanet.width * scale;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bigPlanet, centerX() - w / 2, centerY() - w / 2 - 10 * dpr, w, w);
  ctx.font = `800 ${30 * dpr}px Nunito, system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  ctx.fillText(p.name, centerX(), centerY() + size / 2 + 50 * dpr);
  ctx.font = `700 ${13 * dpr}px Nunito, system-ui, sans-serif`; ctx.fillStyle = 'rgba(255,178,106,.95)';
  ctx.fillText((p.moon ? 'Mond · ' : '') + p.typeLabel.toUpperCase(), centerX(), centerY() + size / 2 + 74 * dpr);
  ctx.textAlign = 'start';
}

/* ---------- Info-Panel und Kopfzeile ---------- */
function renderCrumbs() {
  const parts = [['galaxy', 'Galaxie']];
  if (v.level !== 'galaxy') parts.push(['system', v.sys.name]);
  if (v.level === 'planet') parts.push(['planet', v.planet.name]);
  crumbs.innerHTML = parts.map(([lv, t], i) => `<button class="crumb${i === parts.length - 1 ? ' on' : ''}" data-lv="${lv}">${esc(t)}</button>`).join('<span class="sep">›</span>');
}
crumbs.addEventListener('click', (e) => {
  const b = e.target.closest('.crumb'); if (!b) return;
  if (b.dataset.lv === 'galaxy' && v.level !== 'galaxy') { setLevel('system', v.sys); back(); }
  else if (b.dataset.lv === 'system' && v.level === 'planet') back();
});

const row = (k, val) => `<div class="kv"><span>${k}</span><b>${val}</b></div>`;
const chips = (list) => list.length ? `<div class="chips">${list.map((x) => `<span class="chip">${esc(x)}</span>`).join('')}</div>` : '<p class="hint">–</p>';
const swatch = (c, t) => c ? `<span class="sw" style="--c:${c}" title="${t}"><i></i>${t}</span>` : '';
const fmt = (n) => Math.round(n).toLocaleString('de-CH');

function renderInfo() {
  if (!G) return;
  if (v.level === 'galaxy') {
    const s = v.sel;
    const fac = s && s.faction >= 0 ? G.factions[s.faction] : null;
    const hm = G.systems[here.system];
    info.innerHTML = s ? `
      <p class="eyebrow">${s.home ? 'Heimatsystem' : 'Sternsystem'}</p>
      <h2>${esc(s.name)}</h2>
      ${row('Stern', STAR_TYPES[s.star].label + (s.binary ? ' + ' + STAR_TYPES[s.binary].label : ''))}
      ${row('Planeten', G.getSystem(s.id).planets.length)}
      ${row('Fraktion', fac ? `<span class="dot" style="--c:${fac.color}"></span>${esc(fac.name)}` : 'Freies Gebiet')}
      ${row('Entfernung', s === hm ? 'Du bist hier' : fmt(Math.hypot(s.x - hm.x, s.y - hm.y)) + ' Lichtjahre')}
      <button class="btn primary" id="sm-enter"><svg class="ic"><use href="#i-planet"/></svg><span class="lbl">System ansehen<small>Klick auf den Stern oder ${esc(enterKey())}</small></span></button>
      ${legend()}` : `<p class="eyebrow">Galaxie</p><h2>Sternenkarte</h2><p class="hint">Wähle einen Stern aus.</p>${legend()}`;
    $('sm-enter')?.addEventListener('click', () => enterSystem(s));
  } else if (v.level === 'system') {
    const sys = v.sys, fac = sys.faction >= 0 ? G.factions[sys.faction] : null;
    info.innerHTML = `
      <p class="eyebrow">${sys.home ? 'Heimatsystem' : 'Sternsystem'}</p>
      <h2>${esc(sys.name)}</h2>
      ${row('Stern', (sys.starName ? sys.starName + ' · ' : '') + sys.starInfo.label + (sys.binary ? ' + ' + STAR_TYPES[sys.binary].label : ''))}
      ${row('Fraktion', fac ? `<span class="dot" style="--c:${fac.color}"></span>${esc(fac.name)}` : 'Freies Gebiet')}
      <h3>Planeten und Monde</h3>
      <div class="plist">${sys.planets.map((p, i) => `<button class="btn sm pl" data-i="${i}"><span class="lbl">${esc(p.name)}<small>${p.typeLabel}${p.moons.length ? ' · ' + p.moons.length + (p.moons.length === 1 ? ' Mond' : ' Monde') : ''}</small></span>${isHere(p) ? '<span class="tag">Hier</span>' : ''}</button>`).join('')}</div>`;
    info.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => setLevel('planet', sys.planets[+b.dataset.i])));
    const small = [...(sys.belt?.rocks || []), ...(sys.comets || [])];
    if (small.length) {
      info.insertAdjacentHTML('beforeend', `<h3>Gürtel und Kometen</h3>
        ${sys.belt ? `<p class="hint">${esc(sys.belt.name)} · ${String(sys.belt.inner).replace('.', ',')}–${String(sys.belt.outer).replace('.', ',')} AE</p>` : ''}
        <div class="plist">${small.map((p, i) => `<button class="btn sm pl" data-s="${i}"><span class="lbl">${esc(p.name)}<small>${p.typeLabel}${p.ore ? ' · ' + esc(p.ore) : ''}</small></span>${isHere(p) ? '<span class="tag">Hier</span>' : ''}</button>`).join('')}</div>`);
      info.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => setLevel('planet', small[+b.dataset.s])));
    }
  } else {
    const p = v.planet, c = p.colors;
    info.innerHTML = `
      <p class="eyebrow">${p.moon ? 'Mond · ' + p.typeLabel : p.comet || p.type === 'asteroid' ? 'Kleiner Körper · ' + p.typeLabel : 'Planet · ' + p.typeLabel}</p>
      <h2>${esc(p.name)}</h2>
      <p class="story">${esc(p.history)}</p>
      ${canJump(p) ? jumpBtn(p) : isHere(p) ? '<p class="hint">Du bist hier.</p>' : ''}
      ${canMark(p) ? markBtn(p, 'id="sm-mark"') : ''}
      <div class="grid2">
        ${row('Radius', fmt(p.radiusKm) + ' km')}${row('Schwerkraft', p.gravity.toFixed(2).replace('.', ',') + ' g')}
        ${row('Tag', String(p.dayH).replace('.', ',') + ' h')}${row('Temperatur', p.tempC + ' °C')}
        ${row('Wasser', Math.round(p.waterCover * 100) + ' %')}${row('Wolken', Math.round(p.clouds * 100) + ' %')}
      </div>
      ${row('Luft', esc(p.atmosphere))}
      ${p.comet ? row('Bahn', `${String(p.comet.peri).replace('.', ',')} bis ${String(p.comet.apo).replace('.', ',')} AE · ${p.comet.period} Tage`) : ''}
      ${p.ore ? row('Erz', esc(p.ore)) : ''}
      ${row('Begehbar', p.landable ? 'ja' : p.stations?.length ? 'nur die Plattform' : 'nein (Gasriese)')}
      <h3>Farben</h3>
      <div class="sws">${swatch(c.sky[0], 'Himmel')}${swatch(c.ground[1], 'Boden')}${swatch(c.rock[1], 'Gestein')}${swatch(c.flora[0], 'Pflanzen')}${swatch(c.water, 'Wasser')}${swatch(c.accent, 'Akzent')}</div>
      <h3>Besonderheiten</h3>${chips(p.specials)}
      <h3>Pflanzen</h3>${chips(p.flora.length ? p.flora : ['keine'])}
      <h3>Wetter</h3>${chips(p.weather)}
      <h3>Bewohner</h3><p class="txt">${esc(p.inhabitants)}${p.faction ? ' · ' + esc(p.faction) : ''}</p>
      ${p.cities.length ? `<h3>Orte</h3>${chips([...p.cities, ...p.places])}` : `<h3>Orte</h3>${chips(p.places)}`}
      ${p.stations?.length ? `<h3>Stationen</h3>${p.stations.map((st, i) => `<div class="station"><p class="txt"><b>${esc(st.name)}</b> · ${st.kind === 'orbital' ? 'Raumstation, ' + fmt(st.altKm) + ' km hoch' : 'Andock-Plattform über den Wolken'}</p><p class="hint">${esc(st.text)}</p>${p.landable && canJump(p, st.name) ? jumpBtn(p, st.name, `data-st="${i}"`, true) : ''}${opts.waypoint && isHere(p) ? markBtn(p, `data-stm="${i}"`, st.name) : ''}</div>`).join('')}` : ''}
      ${p.moons.length ? `<h3>Monde</h3><div class="plist">${p.moons.map((m, i) => `<button class="btn sm pl" data-m="${i}"><span class="lbl">${esc(m.name)}<small>${m.typeLabel}</small></span></button>`).join('')}</div>` : ''}`;
    info.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => setLevel('planet', p.moons[+b.dataset.m])));
    $('sm-jump')?.addEventListener('click', () => jumpAction(p));
    $('sm-mark')?.addEventListener('click', () => toggleMark(p));
    info.querySelectorAll('[data-stm]').forEach((b) => b.addEventListener('click', () => toggleMark(p, p.stations[+b.dataset.stm].name)));
    info.querySelectorAll('[data-st]').forEach((b) => b.addEventListener('click', () => jumpAction(p, p.stations[+b.dataset.st].name)));
  }
  info.scrollTop = 0;
}
function legend() {
  return `<h3>Sterntypen</h3><div class="legend">${Object.values(STAR_TYPES).map((t) => `<span><i style="--c:${t.color}"></i>${t.label}</span>`).join('')}</div>
    <label class="field"><span>Fraktionen zeigen</span><input type="checkbox" class="switch" id="sm-fac" ${v.factions ? 'checked' : ''}></label>`;
}
info.addEventListener('change', (e) => { if (e.target.id === 'sm-fac') v.factions = e.target.checked; });

const enterKey = () => (device.last === 'pad' ? 'Ⓐ' : 'Enter');
function renderKeys() {
  const pad = device.last === 'pad';
  const k = (a, b) => `<span><kbd>${a}</kbd> ${b}</span>`;
  const list = v.level === 'galaxy'
    ? (pad ? [k('L', 'Verschieben'), k('R', 'Zoomen'), k('A', 'Auswählen'), k('B', 'Schliessen')] : [k('Mausrad', 'Zoomen'), k('Ziehen', 'Verschieben'), k('Klick', 'Auswählen'), k('Esc', 'Schliessen')])
    : v.level === 'system'
      ? (pad ? [k('LB/RB', 'Planet wählen'), k('A', 'Steckbrief'), k('B', 'Zurück')] : [k('Klick', 'Steckbrief'), k('Esc', 'Zurück')])
      : (pad ? [k('LB/RB', 'Nächster'), k('B', 'Zurück')] : [k('Esc', 'Zurück')]);
  list.push(`<span><kbd>${esc(label('map'))}</kbd> Karte zu</span>`);
  keysEl.innerHTML = list.join('');
}

function enterSystem(s) {
  if (!s) return;
  cam.tz = Math.max(cam.tz, fitZoom() * 20); cam.tx = s.x; cam.ty = s.y;
  setLevel('system', G.getSystem(s.id));
}

/* ---------- Maus und Tastatur ---------- */
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (v.level !== 'galaxy') return;
  zoomAt(Math.exp(-e.deltaY * 0.0016), e.clientX * dpr, e.clientY * dpr);
}, { passive: false });
cv.addEventListener('pointerdown', (e) => { mouse.down = true; mouse.drag = 0; mouse.lx = e.clientX; mouse.ly = e.clientY; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', (e) => {
  mouse.x = e.clientX * dpr; mouse.y = e.clientY * dpr; mouse.active = true; device.last = 'kb';
  if (mouse.down && v.level === 'galaxy') {
    const dx = e.clientX - mouse.lx, dy = e.clientY - mouse.ly;
    mouse.drag += Math.abs(dx) + Math.abs(dy);
    cam.tx -= dx * dpr / cam.tz; cam.ty -= dy * dpr / cam.tz;
    cam.x -= dx * dpr / cam.z; cam.y -= dy * dpr / cam.z;
  }
  mouse.lx = e.clientX; mouse.ly = e.clientY;
  updateHover(mouse.x, mouse.y);
});
cv.addEventListener('pointerup', (e) => {
  mouse.down = false;
  if (mouse.drag > 6) return;
  click(e.clientX * dpr, e.clientY * dpr);
});
function updateHover(x, y) {
  if (v.level === 'galaxy') v.hover = pickSystem(x, y, 14 * dpr);
  else if (v.level === 'system') v.hover = pickPlanet(x, y);
  cv.style.cursor = v.hover ? 'pointer' : v.level === 'galaxy' ? 'grab' : 'default';
}
function click(x, y) {
  if (v.level === 'galaxy') {
    const s = pickSystem(x, y, 14 * dpr);
    if (!s) return;
    if (v.sel === s) enterSystem(s);
    else { v.sel = s; cam.tx = s.x; cam.ty = s.y; renderInfo(); }
  } else if (v.level === 'system') {
    const p = pickPlanet(x, y);
    if (p) setLevel('planet', p);
  }
}
addEventListener('keydown', (e) => {
  if (!isOpen) return;
  if (e.code === 'Escape' || e.code === 'Backspace') { e.preventDefault(); e.stopPropagation(); back(); }
  else if (e.code === 'Enter' && v.level === 'galaxy' && v.sel) { e.preventDefault(); enterSystem(v.sel); }
}, true);

/* ---------- Gamepad ---------- */
function padInput(dt) {
  const [lx, ly, , ry] = padAxes();
  const used = Math.abs(lx) + Math.abs(ly) + Math.abs(ry) > 0.2 || padPressed(0) || padPressed(1) || padPressed(4) || padPressed(5);
  if (used && device.last !== 'pad') { device.last = 'pad'; renderKeys(); renderInfo(); }
  if (padPressed(1)) { back(); return; }
  if (v.level === 'galaxy') {
    const sp = 700 * dpr * dt / cam.tz;
    cam.tx += lx * sp; cam.ty += ly * sp;
    if (Math.abs(ry) > 0.15) zoomAt(Math.exp(-ry * dt * 2.2), centerX(), centerY());
    if (device.last === 'pad') {
      v.hover = pickSystem(centerX(), centerY(), 40 * dpr);
      if (padPressed(0)) { if (v.hover && v.hover !== v.sel) { v.sel = v.hover; renderInfo(); } else if (v.sel) enterSystem(v.sel); }
    }
  } else if (v.level === 'system') {
    const list = [...v.sys.planets, ...(v.sys.belt?.rocks || []), ...(v.sys.comets || [])];
    if (padPressed(4) || padPressed(5)) {
      const i = list.indexOf(v.sel), d = padPressed(5) ? 1 : -1;
      v.sel = list[(i + d + list.length) % list.length] || list[0];
    }
    if (padPressed(0) && v.sel) setLevel('planet', v.sel);
  } else if (padPressed(4) || padPressed(5)) {
    // im Steckbrief: zum nächsten Planeten des Systems blättern
    const list = [...v.sys.planets.flatMap((p) => [p, ...p.moons]), ...(v.sys.belt?.rocks || []), ...(v.sys.comets || [])], i = list.indexOf(v.planet), d = padPressed(5) ? 1 : -1;
    setLevel('planet', list[(i + d + list.length) % list.length]);
  } else if (padPressed(0)) jumpAction(v.planet);
}
