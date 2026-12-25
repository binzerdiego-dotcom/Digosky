/* Schau-Gruppen zum Testen (F9, Prompt 19b):
   show20  – 20 Leute, die alle Bewegungen vorführen: reden, trinken, telefonieren, sitzen, tanzen, gehen, rennen, kämpfen,
             erschrecken, hinfallen und aufstehen,
   show100 – ein Platz mit 100 Leuten für die Leistung.
   at(seite, voraus) rechnet einen Platz vor der Spielfigur in die Welt um (Füsse am Boden). Blickrichtungen gelten im Rahmen
   der Spielfigur: yaw = Blickrichtung der Spielfigur, 0 = gleiche Richtung, Math.PI = ihr entgegen. */
import * as THREE from 'three';
import { mixSeed, rng } from '../core/rng.js';
import { anchor } from '../core/origin.js';
import { bake } from '../render/shapes.js';
import { buildCrate } from '../models/outpost.js';

/* Weg in Schritte von höchstens 1,2 m teilen (damit er dem Boden folgt) */
function steps(path) {
  const out = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1],
      [bx, bz] = path[i],
      n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2);
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}

const back = Math.PI,
  rect = (x0, z0, x1, z1) => [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];

function maker(at, yaw, q, seed) {
  const spots = [],
    props = [];
  let i = 0;
  const put = (side, ahead, turn, o) => {
    spots.push({ ...at(side, ahead), yaw: yaw + turn, seed: mixSeed(seed, i++), job: 'zivil', ...o });
  };
  return {
    spots,
    props,
    put,
    /* Runde mit Gesicht zur Mitte */
    circle(side, ahead, r, n, a0, o) {
      for (let k = 0; k < n; k++) {
        const a = a0 + (k / n) * Math.PI * 2;
        put(side + Math.sin(a) * r, ahead + Math.cos(a) * r, a + Math.PI, typeof o === 'function' ? o(k) : o);
      }
    },
    walk(path, o, dir = 1) {
      const p = dir > 0 ? path : [...path].reverse(),
        l = steps([...p, p[0]])
          .slice(0, -1)
          .map(([a, b]) => at(a, b));
      spots.push({ ...l[0], yaw, seed: mixSeed(seed, i++), job: 'zivil', do: 'gehen', path: l, loop: true, ...o });
    },
    /* Kiste zum Sitzen, eine Person darauf */
    seat(side, ahead, turn, o) {
      const w = at(side, ahead),
        crate = bake(buildCrate(0x5a6470, 0.62, 0.52, 0.56));
      crate.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw + turn));
      anchor(crate, w.x, w.y, w.z);
      props.push({ obj: crate });
      put(side + Math.sin(turn) * 0.08, ahead + Math.cos(turn) * 0.08, turn, { do: 'sitzen', seat: 0.515, ...o });
    },
  };
}

export function show20(at, yaw, q, seed) {
  const m = maker(at, yaw, q, seed);
  m.circle(-3.2, 5.4, 0.72, 3, 0.4, (k) => ({ mates: 'rede', job: ['haendler', 'zivil', 'pilot'][k], hold: null }));
  m.put(-1.35, 4.7, back, { do: 'winken', hold: null });
  m.put(0.15, 4.9, back + 0.3, { hold: 'glass' });
  m.put(1.55, 4.7, back - 0.4, { do: 'telefonieren', hold: 'phone' });
  m.seat(3.1, 5.2, back + 0.35, { mates: 'sitz', hold: null });
  m.seat(4.35, 5.35, back - 0.35, { mates: 'sitz', hold: null, job: 'arbeiter' });
  for (const [a, b] of [
    [-5.2, 8.9],
    [-3.9, 9.5],
    [-4.7, 10.7],
    [-3, 8.5],
  ])
    m.put(a, b, back + a * 0.1 + 0.4, { do: 'tanzen', job: a < -4 ? 'tanz' : 'zivil', hold: null });
  m.put(-0.6, 8.7, Math.PI / 2, { do: 'kampf', mates: 'kampf', job: 'tuersteher' });
  m.put(0.5, 8.7, -Math.PI / 2, { do: 'kampf', mates: 'kampf', job: 'polizei' });
  m.put(3, 8.8, back, { do: 'sturz', hold: null });
  m.put(4.9, 8.4, back - 0.3, { do: 'angst', hold: null });
  const l = rect(-6.6, 3.3, 6.6, 12.4);
  m.walk(l, { job: 'polizei' });
  m.walk(l, { job: 'kabine' });
  m.walk(l, { hold: 'bag' }, -1);
  m.walk(rect(-8, 2.4, 8, 14), { do: 'rennen', hold: null });
  return m;
}

export function show100(at, yaw, q, seed) {
  const m = maker(at, yaw, q, seed),
    r = rng(mixSeed(seed, 77)),
    J = ['zivil', 'zivil', 'zivil', 'pilot', 'haendler', 'arbeiter', 'kabine', 'polizei'],
    job = () => J[Math.floor(r() * J.length)],
    ANY = { hold: undefined };
  // 16 Grüppchen zwischen den Wegen: reden, tanzen, sitzen, allein stehen
  [-12, -4, 4, 12].forEach((x, i) =>
    [7, 14, 21, 28].forEach((z, j) => {
      const k = (i * 3 + j * 5) % 8,
        id = 'g' + i + j;
      if (k === 3) m.circle(x, z, 1.5, 6, r(), () => ({ do: 'tanzen', job: r() < 0.4 ? 'tanz' : 'zivil', hold: null }));
      else if (k === 6) {
        for (const s of [-1.3, 0, 1.3]) m.seat(x + s, z + 0.8, back, { mates: id, hold: r() < 0.4 ? 'glass' : null });
        m.put(x - 0.7, z - 0.9, 0.3, { mates: id, hold: null });
        m.put(x + 0.8, z - 0.8, -0.3, { mates: id, hold: 'glass' });
      } else {
        const n = 2 + Math.floor(r() * 2.6);
        m.circle(x - 1, z, 0.42 + n * 0.1, n, r() * 6, () => ({ mates: id, job: job(), ...ANY }));
        m.put(x + 1.7, z - 0.7, r() * 6, { do: r() < 0.5 ? 'telefonieren' : 'stehen', hold: 'phone' });
        if (r() < 0.6) m.put(x + 1.3, z + 1.5, r() * 6, { hold: 'glass' });
      }
    }),
  );
  // Wer noch fehlt, ist auf den Wegen dazwischen unterwegs
  const X = [-16, -8, 0, 8, 16],
    Z = [3.6, 10.5, 17.5, 24.5, 31.5];
  while (m.spots.length < 100) {
    const a = Math.floor(r() * 4),
      b = a + 1 + Math.floor(r() * (4 - a)),
      c = Math.floor(r() * 4),
      d = c + 1 + Math.floor(r() * (4 - c)),
      o = r() * 1.6 - 0.8,
      dir = r() < 0.5 ? 1 : -1,
      f = r() < 0.08;
    m.walk(rect(X[a] + o, Z[c] + o, X[b] - o, Z[d] - o), { do: f ? 'rennen' : 'gehen', job: job(), ...ANY }, dir);
  }
  m.spots.length = 100;
  return m;
}
