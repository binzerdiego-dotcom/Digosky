/* Leute in der Welt (Prompt 19a, Detailstufen und Leben 19b): stellt Gruppen von NPCs auf (Stationen, Aussenposten,
   Schau-Gruppen zum Testen), baut sie nach und nach und zeichnet sie in drei Stufen:
   - NAH:    das volle Modell, ein eigenes Netz je Person (nur die nächsten, Anzahl nach Grafik-Stufe),
   - MITTEL: vereinfachtes Netz, alle zusammen ein Zeichenaufruf (js/npc/batch.js),
   - FERN:   sehr einfaches Netz, alle zusammen ein Zeichenaufruf. Wer noch nicht gebaut ist, steht hier schon mit dem Netz
             eines Berufskollegen da und wird beim Näherkommen er selbst.
   Alle Stufen einer Person teilen sich ein Skelett, darum passt die Haltung beim Überblenden genau. Weit entfernte Leute
   werden seltener bewegt. Was sie tun, steht in life.js, wie sie sich bewegen in moves.js; wer wo wohnt und arbeitet in
   places.js, was wann dran ist in day.js und routine.js (20a). Stimmung und Reaktionen auf den Spieler: mind.js, react.js (20b). */
import * as THREE from 'three';
import { origin, release } from '../core/origin.js';
import { bus } from '../core/bus.js';
import { quality } from '../render/renderer.js';
import { npcSteps, modelSteps } from '../models/npc/npc.js';
import { NpcSkeleton } from '../models/npc/skeleton.js';
import { MID, FAR } from '../models/npc/detail.js';
import { createMotion } from './motion.js';
import { createBoneSheet, NpcBatch } from './batch.js';
import { start, think, behave } from './life.js';
import { bump, strike, threaten, witness } from './react.js';
import { cool, openView } from './mind.js';
import { speechTick } from './speech.js';
import { castNpc } from './cast.js';
import { createRoutine } from './routine.js';

const MAX = 160; // so viele Leute können gleichzeitig zu sehen sein
const NEAR = 13,
  MIDDLE = 46; // bis hier höchstens volles / mittleres Modell (m)
const BUILD_AT = 75,
  SHOW_AT = 240,
  DROP_AT = 420; // eigenes Modell bauen, zeigen, wieder freigeben (Abstand zur Kamera, m)
const SHADOW = 50; // bis hier werfen sie Schatten (m)
const BUDGET = 3; // so viele Millisekunden je Bild darf das Bauen dauern
const FINE = 0.78,
  COARSE = 0.5; // Feinheit der Netze: nah, Ausgangspunkt für mittel und fern
const FADE = 1 / 0.35; // Überblenden der Stufen (1/s)
const BODY = 0.6; // Abstand, den die Spielfigur zu einem NPC hält (m)

const RUNS = 2.6; // ab diesem Tempo ist es kein Vorbeidrücken mehr, sondern ein Rempler (m/s)
const IDLE = { hands: false, down: false, health: 200, speed: 0 }; // Zustand des Spielers, wenn keiner da ist

const Y = new THREE.Vector3(0, 1, 0),
  qa = new THREE.Quaternion(),
  qb = new THREE.Quaternion(),
  pos = new THREE.Vector3(),
  size = new THREE.Vector3(),
  mat = new THREE.Matrix4(),
  fwd = new THREE.Vector3(),
  v = new THREE.Vector3(),
  up = new THREE.Vector3();

export function createCrowd(scene, renderer, camera) {
  const groups = new Map(); // Name → { list, B, q, floor, collide, props }
  const all = [],
    rows = [],
    library = []; // alle Personen; freie Zeilen der Gelenk-Textur; Fern-Netze { id, model, n }
  let sheet = null,
    mid = null,
    far = null,
    work = null,
    frame = 0,
    time = 0,
    ready = 0,
    readyNear = 0; // ready: 0 nichts, 1 wird übersetzt, 2 fertig
  const stat = { cpu: 0, near: 0, mid: 0, far: 0 };

  function setup() {
    sheet = createBoneSheet(MAX);
    const slots = quality.npc[1] + 8;
    mid = new NpcBatch('mittel', sheet, MAX, slots, MID.verts, MID.index);
    far = new NpcBatch('fern', sheet, MAX, MAX, FAR.verts, FAR.index);
    mid.visible = far.visible = false;
    scene.add(mid, far);
    for (let i = MAX - 1; i >= 0; i--) rows.push(i);
  }

  /* Gruppe aufstellen. spots: [{ x, y, z (Welt, Füsse), yaw, job, species?, fem?, seed, do, … }] (places.js)
     o.life: Tagesablauf eines Ortes aus places.js; dann sind spots die Bewohner (o.life.people).
     o.solids: feste Kästen (versperren die Sicht), o.place/o.label: Name des Ortes im Satz und in Listen,
     o.q: Lage des Bodens (sonst „oben“ = +Y), o.floor(p): Höhe des Bodens über p oder null, o.collide(p): aus Wänden schieben, o.props: Gegenstände */
  function add(name, spots, o = {}) {
    remove(name);
    if (!sheet) setup();
    const q = o.q ? o.q.clone() : new THREE.Quaternion(),
      B = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ].map((a) => {
        const w = new THREE.Vector3(...a).applyQuaternion(q);
        return [w.x, w.y, w.z];
      });
    const G = {
      name,
      q,
      B,
      floor: o.floor || null,
      collide: o.collide || null,
      solids: o.solids || null,
      place: o.place || '',
      label: o.label || o.place || '',
      signs: o.life?.signs || [],
      stalls: o.life?.stalls || [],
      home: o.life?.home || null,
      player: null,
      me: IDLE,
      time: 0,
      pv: [0, 0],
      was: null,
      life: null,
      props: o.props || [],
    };
    G.list = spots.map((s) => ({
      s,
      G,
      dna: castNpc(s.seed, s),
      own: null,
      model: null,
      skeleton: null,
      mo: null,
      fig: null,
      row: -1,
      midId: -1,
      farId: -1,
      libId: null,
      d: Infinity,
      a: 0,
      b: 0,
      late: null,
      wait: 0,
      clock: 0,
      eye: 1.6,
      tag: '',
    }));
    for (const n of G.list) {
      start(n);
      n.eye = n.dna.size * 0.92;
      if (n.s.mates != null) n.mates = G.list.filter((k) => k.s.mates === n.s.mates);
      all.push(n);
    }
    if (o.life) G.life = createRoutine(G, o.life);
    groups.set(name, G);
    for (const p of G.props) scene.add(p.obj);
  }
  function hide(n) {
    if (n.row >= 0) {
      mid.show[n.row] = mid.cast[n.row] = far.show[n.row] = far.cast[n.row] = 0;
      rows.push(n.row);
      n.row = -1;
    }
    if (n.midId >= 0) {
      mid.drop(n.midId);
      n.midId = -1;
    }
    n.a = n.b = 0;
    n.fresh = true;
    n.shown = false;
  }
  function drop(n) {
    if (work?.n === n) work = null;
    hide(n);
    if (n.fig) {
      scene.remove(n.fig.g);
      n.fig.dispose();
      n.fig = null;
    }
    if (n.farId >= 0) {
      far.drop(n.farId);
      library.splice(
        library.findIndex((l) => l.n === n),
        1,
      );
      for (const o of all)
        if (o.libId === n.farId) {
          hide(o);
          o.libId = o.model = null;
        }
      n.farId = -1;
    }
    if (n.own) {
      n.own.mid.dispose();
      n.own.far.dispose();
      n.own.skeleton.dispose();
    }
    n.own = n.model = n.skeleton = n.mo = n.act = null;
    n.libId = null;
  }
  function remove(name) {
    const G = groups.get(name);
    if (!G) return;
    for (const n of G.list) {
      drop(n);
      all.splice(all.indexOf(n), 1);
    }
    for (const p of G.props) {
      scene.remove(p.obj);
      release(p.obj);
      p.obj.traverse((m) => m.geometry?.dispose());
    }
    groups.delete(name);
  }

  /* ---------- Bauen ---------- */
  /* Körper geben: eigenes Modell oder das eines Berufskollegen. Die laufende Bewegung geht weiter. */
  function embody(n, model) {
    const R = model.skeleton.rest,
      sk = model === n.own ? model.skeleton : new NpcSkeleton(R),
      old = n.mo;
    n.model = { ...model, skeleton: sk, scale: model === n.own ? model.scale : (n.dna.size / model.height) * model.scale };
    n.skeleton = sk;
    n.mo = createMotion(n.model, n.s.seed);
    if (old) n.mo.take(old);
    else {
      behave(n, n.G, 0, time);
      n.mo.settle();
    }
    n.clock = 9;
    n.heldBy = null;
    n.eye = (n.model.eyeY * n.model.scale) / model.scale;
  }
  function ghost(n) {
    let best = null;
    for (const l of library) {
      const k = (l.n.s.job === n.s.job ? 0 : 4) + (l.n.dna.species === n.dna.species ? 0 : 2) + (l.n.dna.fem === n.dna.fem ? 0 : 1);
      if (!best || k < best.k) best = { k, l };
    }
    if (best) {
      n.libId = best.l.n.farId;
      embody(n, best.l.n.own);
    }
  }
  function compile(obj, set) {
    set(1);
    const done = () => set(2);
    renderer.compileAsync(obj, camera, scene).then(done, done);
  }
  function finish(n, r, kind) {
    if (kind === 'nah') {
      n.fig = r;
      r.mesh.castShadow = false;
      r.g.visible = false;
      scene.add(r.g);
      if (!readyNear) {
        r.g.visible = true;
        compile(r.g, (k) => {
          readyNear = k;
        });
      }
      return;
    }
    n.own = r;
    n.farId = far.put(r.far);
    if (n.farId >= 0) library.push({ n });
    n.libId = null;
    embody(n, r);
    if (!ready) {
      mid.put(r.mid);
      mid.drop(0);
      mid.visible = far.visible = true;
      compile(mid, () => {});
      compile(far, (k) => {
        ready = k;
      });
    }
  }
  /* Was fehlt am dringendsten? Zuerst das einfache Modell der Nächsten, dann das volle; weit weg nur ein Vertreter je Beruf */
  function build() {
    if (!work) {
      let best = null,
        bd = Infinity;
      for (const n of all) {
        if (n.d > SHOW_AT) continue;
        let d = n.d,
          kind = 'einfach';
        if (n.own) {
          if (!n.wantNear || n.fig || n.farId < 0) continue;
          kind = 'nah';
          d += 4;
        } else if (n.d > BUILD_AT) {
          if (library.some((l) => l.n.s.job === n.s.job)) continue;
          d += 100;
        }
        if (d < bd) {
          bd = d;
          best = { n, kind };
        }
      }
      if (!best) return;
      work = {
        ...best,
        steps: best.kind === 'nah' ? npcSteps({ ...best.n.dna, fine: FINE }, best.n.own.skeleton) : modelSteps({ ...best.n.dna, fine: COARSE }),
      };
    }
    const t0 = performance.now(),
      limit = library.length < 12 ? BUDGET * 1.6 : BUDGET;
    while (performance.now() - t0 < limit) {
      const r = work.steps.next();
      if (r.done) {
        const w = work;
        work = null;
        finish(w.n, r.value, w.kind);
        return;
      }
    }
  }

  /* ---------- Zeichnen ---------- */
  function place(n) {
    const s = n.model.scale;
    qa.copy(n.G.q).multiply(qb.setFromAxisAngle(Y, n.yaw));
    pos.set(n.pos.x - origin.x, n.pos.y - origin.y, n.pos.z - origin.z);
    if (n.row >= 0) {
      mat.compose(pos, qa, size.setScalar(s));
      mid.place(n.row, mat);
      far.place(n.row, mat);
    }
    if (n.fig && n.a > 0) {
      n.fig.g.position.copy(pos);
      n.fig.g.quaternion.copy(qa);
    }
  }
  bus.on('originShift', () => {
    if (!sheet) return;
    for (const n of all) if (n.row >= 0) place(n);
    mid.placed();
    far.placed();
  });

  const order = [];
  /* Tempo der Spielfigur im Rahmen des Bodens (die Leute weichen voraus aus) */
  function track(G, player, dt) {
    G.player = player;
    if (player && G.was && dt > 0) {
      const d = [player.x - G.was.x, player.y - G.was.y, player.z - G.was.z],
        [a, , c] = G.B,
        k = 1 - Math.exp(-dt * 10);
      if (Math.hypot(...d) / dt < 15) {
        G.pv[0] += ((d[0] * a[0] + d[1] * a[1] + d[2] * a[2]) / dt - G.pv[0]) * k;
        G.pv[1] += ((d[0] * c[0] + d[1] * c[1] + d[2] * c[2]) / dt - G.pv[1]) * k;
      }
    } else G.pv[0] = G.pv[1] = 0;
    G.was = player && { x: player.x, y: player.y, z: player.z };
  }
  /* eye: Kamera (Welt), player: Füsse der Spielfigur (Welt) oder null, hour: Uhrzeit am Ort (0..24),
     me: Zustand des Spielers { hands (ergeben), down, health, speed } */
  function update(dt, eye, player = null, hour = 12, me = IDLE) {
    if (!all.length) return;
    const t0 = performance.now();
    frame++;
    time += dt;
    order.length = 0;
    fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    for (const G of groups.values()) {
      track(G, player, dt);
      G.me = me;
      G.time = time;
      G.life?.update(dt, time, hour, eye);
    }
    for (const n of all) {
      const dx = n.pos.x - eye.x,
        dy = n.pos.y - eye.y,
        dz = n.pos.z - eye.z;
      n.d = Math.hypot(dx, dy, dz);
      n.behind = dx * fwd.x + dy * fwd.y + dz * fwd.z < -2.5;
      if (n.d > DROP_AT) {
        if (n.own || n.model) drop(n);
        continue;
      }
      if (n.d > SHOW_AT || n.away) {
        if (n.row >= 0) hide(n);
        if (n.away) n.d = Infinity; // zu Hause oder hinter der Tür
        continue;
      }
      n.rank = n.d * (n.behind ? 1.5 : 1) - (n.a > 0 ? 1.2 : n.b > 0 ? 2 : 0);
      order.push(n);
    }
    // Rangliste: die nächsten bekommen das volle Modell, die folgenden das mittlere
    order.sort((a, b) => a.rank - b.rank);
    const [N, M] = quality.npc;
    let upload = false;
    stat.near = stat.mid = stat.far = 0;
    for (let i = 0; i < order.length; i++) {
      const n = order[i];
      n.wantNear = i < N && n.rank < NEAR;
      const wantMid = i < Math.min(M, mid.size.slots) && n.rank < MIDDLE;
      if (!n.model) {
        if (!n.own && library.length) ghost(n);
        if (!n.model) continue;
      }
      if (n.row < 0) {
        if (!rows.length) continue;
        n.row = rows.pop();
        n.clock = 9;
        n.a = n.b = 0;
      }
      cool(n, dt);
      speechTick(n, dt);
      think(n, n.G, dt, time);
      if (n.own && wantMid && n.midId < 0) {
        if (mid.full) {
          const o = order.findLast((q) => q.midId >= 0 && q.b === 0);
          if (o) {
            mid.drop(o.midId);
            o.midId = -1;
          }
        }
        n.midId = mid.put(n.own.mid);
        if (n.midId >= 0) mid.setGeometryIdAt(n.row, n.midId);
      }
      // Stufen überblenden (ohne Übergang, wenn die Person gerade erst erscheint)
      const toB = wantMid && n.midId >= 0 ? 1 : 0,
        toA = toB && n.wantNear && n.fig && readyNear === 2 ? 1 : 0,
        k = n.fresh === false ? dt * FADE : 1,
        a = n.a,
        b = n.b;
      n.fresh = false;
      n.b += Math.max(-k, Math.min(k, toB - n.b));
      n.a += Math.max(-k, Math.min(k, toA - n.a));
      if (n.a > n.b) n.b = n.a;
      if (n.midId >= 0 && !wantMid && n.b === 0) {
        mid.drop(n.midId);
        n.midId = -1;
      }
      // Haltung: nah jedes Bild, weiter weg und hinter der Kamera seltener
      n.clock += 1;
      n.since = (n.since || 0) + dt;
      const every = n.behind ? 10 : n.d < 16 ? 1 : n.d < 34 ? 2 : n.d < 70 ? 4 : 8;
      if (n.clock >= every + (n.row % 2 && every > 1 ? 1 : 0)) {
        n.clock = 0;
        behave(n, n.G, Math.min(0.5, n.since), time);
        n.since = 0;
        n.skeleton.fx[0] = n.a;
        n.skeleton.dirty = true;
        n.skeleton.update();
        sheet.write(n.row, n.skeleton.boneMatrices);
        upload = true;
      }
      if (n.a !== a && n.skeleton.fx[0] !== n.a) {
        n.skeleton.fx[0] = n.a;
        n.skeleton.dirty = true;
      }
      if (n.a !== a || n.b !== b || !n.shown) {
        sheet.fade(n.row, n.a, n.b);
        upload = true;
        n.shown = true;
      }
      if (n.fig) n.fig.g.visible = n.a > 0;
      const farId = n.own ? n.farId : n.libId,
        r = n.row,
        on = ready === 2 && farId != null && farId >= 0,
        near = n.midId >= 0 && n.d < 20;
      if (on && far.getGeometryIdAt(r) !== farId) far.setGeometryIdAt(r, farId);
      mid.show[r] = on && n.b > n.a ? 1 : 0;
      far.show[r] = on && n.b < 1 ? 1 : 0;
      mid.cast[r] = on && near ? 1 : 0;
      far.cast[r] = on && !near && n.d < SHADOW ? 1 : 0;
      if (n.a > 0.5) stat.near++;
      else if (n.b > 0.5) stat.mid++;
      else if (on) stat.far++;
      place(n);
    }
    mid.placed();
    far.placed();
    if (upload) sheet.upload();
    // Volle Modelle, die lange niemand braucht, wieder freigeben
    if (frame % 90 === 0)
      for (const n of all)
        if (n.fig && n.a === 0 && n.d > NEAR * 2.5) {
          scene.remove(n.fig.g);
          n.fig.dispose();
          n.fig = null;
        }
    stat.cpu += (performance.now() - t0 - stat.cpu) * 0.05;
    build();
  }

  /* Spielfigur nicht durch die Leute laufen lassen: p (Welt, Füsse) wird zur Seite geschoben. Wer schnell in jemanden
     hineinläuft, rempelt ihn an (react.js). Gibt den Angerempelten zurück. */
  const dir = [0, 0];
  function push(p) {
    let hit = null;
    for (const n of all) {
      if (!n.model || n.away || n.d > 40) continue;
      up.set(...n.G.B[1]);
      v.set(p.x - n.pos.x, p.y - n.pos.y, p.z - n.pos.z);
      const low = n.act?.k === 'fall',
        h = v.dot(up);
      if (h < -1 || h > (low ? 0.5 : n.dna.size)) continue;
      v.addScaledVector(up, -h);
      const d = v.length();
      if (d >= BODY) continue;
      if (d < 1e-3) v.set(Math.sin(n.yaw), 0, Math.cos(n.yaw)).applyQuaternion(n.G.q);
      else v.divideScalar(d);
      // Tempo aufeinander zu (nur der Anteil des Spielers zählt), dann erst auseinanderschieben
      const [A, , C] = n.G.B;
      dir[0] = -(v.x * A[0] + v.y * A[1] + v.z * A[2]);
      dir[1] = -(v.x * C[0] + v.y * C[1] + v.z * C[2]);
      const speed = n.G.pv[0] * dir[0] + n.G.pv[1] * dir[1];
      if (!low && speed > RUNS && bump(n, n.G, speed, dir)) hit = n;
      const k = BODY - d;
      p.x += v.x * k;
      p.y += v.y * k;
      p.z += v.z * k;
    }
    return hit;
  }

  /* der Nächste vor p in Richtung dir (THREE.Vector3), der ok(n) erfüllt; cone = Kosinus des halben Winkels */
  function ahead(p, dir, reach, cone, ok) {
    let best = null;
    for (const n of all) {
      if (!n.mo || n.away || n.d > 60 || !ok(n)) continue;
      v.set(n.pos.x - p.x, n.pos.y - p.y, n.pos.z - p.z);
      const d = v.length();
      if (d > reach || v.dot(dir) < d * cone) continue;
      const k = d * (1.6 - v.dot(dir) / d);
      if (!best || k < best.k) best = { n, d, k };
    }
    return best;
  }
  /* Faustschlag des Spielers: p = Füsse (Welt), dir = Richtung. Trifft den Nächsten vor ihm; wer es sieht, reagiert */
  function punch(p, dir) {
    const best = ahead(p, dir, 1.35, 0.55, (n) => n.act?.k !== 'fall');
    if (!best || !strike(best.n, best.n.G, p)) return null;
    witness(best.n.G, 'schlag', best.n.pos, best.n);
    return best.n;
  }
  /* Laser im Anschlag: wer im Strahl steht, bekommt Angst; alle andern im Blickfeld merken es auch */
  function aim(p, dir) {
    const best = ahead(p, dir, 9, 0.94, (n) => n.s.do !== 'schlafen' && openView(n, n.G, p));
    if (best) threaten(best.n, best.n.G);
    return best?.n || null;
  }

  return {
    add,
    remove,
    update,
    push,
    punch,
    aim,
    ahead,
    /* Etwas geschieht bei p (Prompt 20b): alle Leute dort nehmen es wahr. deed siehe mind.js.
       Rückgabe: wie viele es gesehen haben */
    notice(deed, p, victim = null) {
      let n = 0;
      for (const G of groups.values()) if (G.player) n += witness(G, deed, p, victim);
      return n;
    },
    /* Wer sagt gerade etwas? (Sprechblasen) */
    talking: (out = []) => {
      out.length = 0;
      for (const n of all) if (n.words && !n.away && n.row >= 0) out.push(n);
      return out;
    },
    all,
    /* Person an ihrem Seed finden (Aufträge) */
    find: (seed) => all.find((n) => n.s.seed === seed) || null,
    near: (p, r) => all.some((n) => !n.away && n.mo && Math.hypot(n.pos.x - p.x, n.pos.y - p.y, n.pos.z - p.z) < r),
    groups,
    stat,
    clear() {
      for (const k of [...groups.keys()]) remove(k);
    },
    count() {
      let built = 0;
      for (const n of all) if (n.own) built++;
      const day = { da: 0, weg: 0, unterwegs: 0, schlafen: 0 };
      for (const G of groups.values()) if (G.life) for (const [k, v] of Object.entries(G.life.count())) day[k] += v;
      return { built, all: all.length, ...stat, day };
    },
    /* Noch offene Arbeit in der Nähe? (Tests, Vorschaubilder) */
    busy: () => !!work || (all.length > 0 && ready !== 2) || all.some((n) => (!n.own && n.d < BUILD_AT) || (n.wantNear && n.own && !n.fig)),
  };
}
