/* Anzeige für Tutorial, Ziele und Fortschritt (Prompt 15):
   - Karte am linken Rand: Schritt x von y, Titel, kurzer Text mit Tasten, Rohstoff-Kosten als Chips, Fortschritt.
     Ist ein Schritt geschafft, leuchtet sie grün mit Haken auf, dann gleitet der nächste herein.
   - Zielmarkierung in der Welt (Ring mit Name und Entfernung, am Bildrand als Pfeil).
   - Banner in der Bildmitte für Level-Aufstieg und neue Missionen.
   - Level (Ring mit Fortschritt) und Münzen oben links neben dem Ortsnamen. */
import { resourceIcon } from './inventory.js';
import { count } from '../player/inventory.js';
import { RESOURCES } from '../world/resources.js';

const $ = (id) => document.getElementById(id);
const keys = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/\[([^\]]+)\]([.,:;!?]?)/g, '<span class="kb"><kbd>$1</kbd>$2</span>');
const card = $('hud-tut');
let shown = false, cardKey = '', chipKey = '', doneT = 0, nextCard = null;

/* c = { key, eye, n, total, count, title, text, cost, have, k, foot, main } oder null (ausblenden). have(id) = Vorrat (sonst Inventar). Wechselt der Schritt, während
   die Haken-Animation läuft, kommt der neue erst danach. */
export function setCard(c) {
  if (doneT > 0) { nextCard = c; return; }
  const on = !!c;
  if (on !== shown) { shown = on; card.classList.toggle('on', on); }
  if (!c) return;
  if (c.key !== cardKey) {
    cardKey = c.key; chipKey = null;
    $('tut-eye').textContent = c.eye;
    $('tut-dots').innerHTML = c.total ? Array.from({ length: c.total }, (_, i) => `<i class="${i < c.n - 1 ? 'ok' : i === c.n - 1 ? 'now' : ''}"></i>`).join('') : '';
    $('tut-title').textContent = c.title;
    card.classList.toggle('mission', !c.total); card.classList.toggle('story', !!c.main);
    card.classList.remove('done', 'enter'); void card.offsetWidth; card.classList.add('enter');
  }
  const cnt = c.total ? `${c.n} / ${c.total}` : c.count || '', stock = c.have || count;
  if ($('tut-count').textContent !== cnt) $('tut-count').textContent = cnt;
  const txt = keys(c.text);
  const ft = keys(c.foot || '');
  if ($('tut-foot').dataset.t !== ft) { $('tut-foot').dataset.t = ft; $('tut-foot').innerHTML = ft; }
  if ($('tut-text').dataset.t !== txt) { $('tut-text').dataset.t = txt; $('tut-text').innerHTML = txt; }
  // Kosten: Chips mit Symbol und „Vorrat / gebraucht“, grün sobald genug da ist
  const ck = c.cost ? Object.entries(c.cost).map(([id, n]) => id + Math.min(stock(id), n) + '/' + n).join(',') : '';
  if (ck !== chipKey) {
    chipKey = ck;
    $('tut-chips').innerHTML = c.cost ? Object.entries(c.cost).map(([id, n]) => {
      const have = Math.min(stock(id), n);
      return `<span class="chip-res${have >= n ? ' ok' : ''}" title="${RESOURCES[id].name}">${resourceIcon(id, 20)}<b>${have}/${n}</b></span>`;
    }).join('') : '';
  }
  const bar = c.k != null;
  card.classList.toggle('bar', bar);
  if (bar) $('tut-fill').style.width = (Math.max(0, Math.min(1, c.k)) * 100).toFixed(1) + '%';
}
/* Schritt geschafft: grüner Haken, dann der nächste Schritt */
export function cardDone() {
  if (!shown) return;
  $('tut-fill').style.width = '100%';
  card.classList.remove('enter'); card.classList.add('done');
  doneT = 1.1; nextCard = undefined;
}
export function tutTick(dt) {
  if (doneT > 0 && (doneT -= dt) <= 0) {
    doneT = 0; cardKey = '';
    card.classList.remove('done');
    if (nextCard !== undefined) setCard(nextCard);
  }
}

/* Zielmarkierung: g = { x, y, off, angle, name, dist } oder null */
let goalOn = false, goalName = '';
const fmt = (m) => (m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km');
export function setGoal(g) {
  const el = $('hud-goal');
  if (!g) { if (goalOn) { el.hidden = true; goalOn = false; } return; }
  if (!goalOn) { el.hidden = false; goalOn = true; }
  if (g.name !== goalName) { goalName = g.name; $('goal-name').textContent = g.name; }
  $('goal-dist').textContent = fmt(g.dist);
  // Läge die Markierung hinter der Karte, rückt sie als Pfeil an deren rechten Rand
  if (card.classList.contains('on')) {
    const c = card.getBoundingClientRect();
    if (g.x < c.right + 14 && g.y > c.top - 12 && g.y < c.bottom + 16) g = { ...g, x: c.right + 34, off: true, angle: 180 };
  }
  el.classList.toggle('off', !!g.off);
  // ganz nah: Markierung wird durchsichtig, damit sie das Ding nicht verdeckt
  el.style.opacity = g.dist < 3.5 && !g.off ? Math.max(0.25, (g.dist - 1.5) / 2).toFixed(2) : '';
  if (g.off) el.style.setProperty('--goal-rot', g.angle.toFixed(1) + 'deg');
  el.style.transform = `translate(${g.x.toFixed(1)}px, ${g.y.toFixed(1)}px)`;
}

/* Banner in der Mitte (Level, Mission). Mehrere kommen nacheinander. */
const queue = [];
let banT = 0;
export function banner(eye, title, sub = '', kind = 'level') { queue.push({ eye, title, sub, kind }); if (banT <= 0) nextBanner(); }
function nextBanner() {
  const b = queue.shift(), el = $('hud-banner');
  if (!b) { el.classList.remove('on'); return; }
  $('ban-eye').textContent = b.eye; $('ban-title').textContent = b.title; $('ban-sub').textContent = b.sub;
  el.dataset.kind = b.kind;
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  banT = 3.4;
}
export function bannerTick(dt) { if (banT > 0 && (banT -= dt) <= 0) nextBanner(); }

/* Level-Ring und Münzen. info = xpInfo(), coins = Anzahl. bump = kurz aufleuchten ('xp' | 'coins') */
let lastLvl = -1, lastK = -1, lastCoins = -1;
export function setProgress(info, coins, bump = null) {
  if (info.level !== lastLvl) { lastLvl = info.level; $('lvl-n').textContent = info.level; }
  const k = Math.round(info.k * 200) / 200;
  if (k !== lastK) { lastK = k; $('lvl-ring').style.strokeDashoffset = (100 - k * 100).toFixed(1); }
  if (coins !== lastCoins) { lastCoins = coins; $('coin-n').textContent = coins.toLocaleString('de-CH'); }
  const el = bump === 'coins' ? $('hud-coins') : bump === 'xp' ? $('hud-lvl') : null;
  if (el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  $('hud-lvl').title = `Level ${info.level} · ${info.have} / ${info.need} EP`;
}
