/* Himmelskörper am Himmel (Prompt 08): Was sieht man von dem Körper aus, auf dem man gerade ist?
   Aus den Bahnen (js/world/orbits.js) entsteht für jeden anderen Körper des Systems eine Richtung, eine Grösse
   am Himmel und eine Phase. Die grössten (bis 8) werden im Himmels-Shader als echte Kugeln gezeichnet
   (Gestein mit Maria, belebte Welten mit Meeren und Wolken, Gasriesen mit Bändern, Sturm und Ringen, Eis, Lava),
   ferne als helle Punkte. Kometen bekommen Koma, Gas- und Staubschweif; auf einem Kometen zieht der eigene
   Schweif über den Himmel, auf einem Asteroiden liegt das Gürtelband quer über dem Himmel.
   Der hellste Begleiter (z. B. Luna von der Erde, die Erde von Luna, Jovaris von Vitra) ist das Nachtlicht.
   Rahmen: Die Ekliptik des Systems wird so in den Himmelsrahmen gelegt, dass die Sonne dort steht, wo sie der
   Tageszyklus hinstellt (SUN_SKY); danach dreht der Tageszyklus alles mit dem Himmel. */
import * as THREE from 'three';
import { SKYB, MAX_DISCS, MAX_POINTS, MAX_COMETS } from '../render/atmosphere.js';
import { SUN_SKY, ECLIPTIC_N } from './daycycle.js';
import { bodyPos, AU_KM, cometActivity, cometVelocityDir, moonPeriod } from './orbits.js';
import { hexToLinear } from './planettypes.js';
import { systemBodies } from './galaxy.js';
import { hashSeed, rng } from '../core/rng.js';

const LUNA_R = 0.0105;              // Luna von der Erde (Winkel-Radius) = Nachtlicht 1
const DISC_MIN = 0.0009;            // ab dieser Grösse eine Scheibe, sonst ein Punkt

/* Farbe auf eine Helligkeit (Luminanz) bringen */
function lum(c, L) {
  const l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722 || 1e-4;
  return [c[0] * L / l, c[1] * L / l, c[2] * L / l];
}
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/* Aussehen eines Körpers am Himmel (einmal je Körper) */
function lookOf(b) {
  const c = b.colors, L = hexToLinear, r = rng(hashSeed(b.name + ':look'));
  const seed = (hashSeed(b.name) % 997) / 31;
  const t = b.type;
  const kind = t === 'gas' ? 2 : t === 'eis' ? 3 : t === 'vulkan' ? 4 : t === 'tot' || t === 'asteroid' || t === 'komet' ? 0 : 1;
  const atmK = b.atmosphere === 'keine' ? 0 : /dünn/.test(b.atmosphere) ? 0.45 : 1;
  const look = {
    kind, seed, c1: [0.3, 0.3, 0.3], c2: [0.1, 0.1, 0.1], c3: [0.8, 0.8, 0.8], atm: lum(L(c.sky[1]), 0.55), par: [0, 0, atmK, 0],
    ring: null, ringC: lum(L(c.rock[0]), 0.4), albedo: 0.14, point: lum(mix3(L(c.ground[0]), [1, 1, 1], 0.4), 1),
    // Drehachse: aus dem Bahn-Norden um 0–28° gekippt
    tilt: t === 'gas' ? r.range(0.32, 0.5) : r.range(0, 0.45), tiltDir: r.range(0, Math.PI * 2),
    spinDays: Math.max(0.35, (b.dayH || 24) / 24) * (t === 'gas' ? 2.5 : 1),
  };
  if (kind === 0) {
    look.c1 = lum(mix3(L(c.ground[1]), [0.5, 0.5, 0.5], 0.4), t === 'komet' ? 0.12 : 0.46);
    look.c2 = lum(look.c1, t === 'komet' ? 0.07 : 0.2);
    look.c3 = [0.78, 0.84, 0.9];
    look.par = [b.radiusKm >= 500 ? 1 : 0.35, t === 'komet' ? 0.7 : 0, 0, 0];
    look.albedo = 0.14;
  } else if (kind === 1) {
    look.c1 = c.water ? lum(L(c.water), 0.05) : lum(L(c.ground[2]), 0.08);
    look.c2 = lum(mix3(mix3(L(c.flora[0]), L(c.ground[1]), t === 'wueste' || t === 'kristall' ? 0.8 : 0.45), [0.3, 0.28, 0.22], 0.3), 0.16);
    look.c3 = lum(L(c.cloud), 0.75);
    // Die Erde hat ihr eigenes Gelände (05b, etwa 60 % Meer) – so sieht sie auch vom Mond aus
    const earth = b.name === 'Erde' && t === 'gemaessigt';
    look.par = [c.water ? (earth ? 0.6 : b.waterCover) : 0.02, earth ? 0.5 : b.clouds, atmK, b.tempC < 25 ? 1 : 0];
    look.albedo = 0.3;
  } else if (kind === 2) {
    look.c1 = lum(mix3(L(c.ground[0]), [1, 0.97, 0.9], 0.25), 0.55);
    look.c2 = lum(L(c.ground[2]), 0.25);
    look.c3 = lum(mix3(L(c.accent), L(c.ground[1]), 0.35), 0.3);
    look.par = [r.range(15, 24), r.range(0.11, 0.17), 0.7, 0];
    look.atm = lum(mix3(L(c.sky[0]), [1, 1, 1], 0.4), 0.5);
    look.albedo = 0.45;
  } else if (kind === 3) {
    look.c1 = [0.62, 0.7, 0.8];
    look.c2 = lum(L(c.rock[1]), 0.2);
    look.albedo = 0.6;
  } else {
    look.c1 = [0.045, 0.04, 0.038];
    look.c2 = [3.2, 0.9, 0.15];
    look.par = [0, 0, atmK * 0.6, 1];
    look.atm = [0.6, 0.3, 0.15];
    look.albedo = 0.06;
  }
  if (b.rings) look.ring = [1.45, 2.4, 0.75];
  return look;
}

export function createSkyBodies() {
  let sys = null, host = null, others = [], hostLook = null;
  const looks = new Map();
  const look = (b) => looks.get(b) || (looks.set(b, lookOf(b)), looks.get(b));
  // Ekliptik → Himmelsrahmen (wird je Bild aus der Lage zur Sonne gebaut)
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), e3 = new THREE.Vector3(0, 0, 1), f2 = new THREE.Vector3();
  const tmp = new THREE.Vector3(), sunW = new THREE.Vector3();
  const H = [0, 0, 0], P = [0, 0, 0], V = [0, 0, 0];
  let rot = null, lastDay = 0;
  const P2 = [0, 0, 0];
  /* Vektor im Ekliptik-Rahmen → Welt-Richtung (normiert) */
  function toWorld(x, y, z, out) {
    const a = x * e1.x + y * e1.y + z * e1.z, b = x * e2.x + y * e2.y + z * e2.z, c = x * e3.x + y * e3.y + z * e3.z;
    out.copy(SUN_SKY).multiplyScalar(a).addScaledVector(f2, b).addScaledVector(ECLIPTIC_N, c).normalize();
    return out.applyQuaternion(rot);
  }
  const axisOf = (lk, out) => {
    // Drehachse im Ekliptik-Rahmen: Norden, gekippt
    const s = Math.sin(lk.tilt);
    return toWorld(Math.cos(lk.tiltDir) * s, Math.sin(lk.tiltDir) * s, Math.cos(lk.tilt), out);
  };

  const state = {
    hostAU: 1, hostIsComet: false, hostIsAsteroid: false, hostIsGas: false,
    /* Aktuellen Ort setzen: volles System und der Körper, auf dem man ist */
    setHere(system, body) {
      sys = system; host = body;
      others = systemBodies(system).filter((b) => b !== host);
      hostLook = host ? look(host) : null;
      state.hostIsComet = host?.type === 'komet';
      state.hostIsAsteroid = host?.type === 'asteroid';
      state.hostIsGas = host?.type === 'gas';
      const G = SKYB;
      if (state.hostIsGas) {
        G.gas.value.set(1, hostLook.seed, hostLook.par[0], hostLook.par[1]);
        G.gasC1.value.set(...hostLook.c1); G.gasC2.value.set(...hostLook.c2); G.gasC3.value.set(...hostLook.c3);
      } else G.gas.value.set(0, 0, 0, 0);
      // Sternfarbe (sanft): Scheibe, Korona, Lens Flare
      const sc = hexToLinear(system.starInfo?.color || '#fff3dc'), m = Math.max(...sc);
      const tint = mix3([1, 1, 1], [sc[0] / m, sc[1] / m, sc[2] / m], system.home ? 0.15 : 0.55);
      G.sun.value.y = tint[0]; G.sun.value.z = tint[1]; G.sun.value.w = tint[2];
      state.starSize = (system.starInfo?.size || 1.1) / 1.1;
    },
    starSize: 1,
    /* Pro Bild: Richtungen, Grössen und Phasen aus der Uhr des Tageszyklus */
    update(dc) {
      if (!sys || !host) return;
      rot = dc.rot;
      const day = lastDay = dc.day;
      bodyPos(sys, host, day, H);
      const hd = Math.hypot(H[0], H[1], H[2]) || 1;
      state.hostAU = hd / AU_KM;
      // Rahmen: e1 = zur Sonne, e3 = Bahn-Norden (senkrecht dazu), e2 = e3 × e1
      e1.set(-H[0] / hd, -H[1] / hd, -H[2] / hd);
      e3.set(0, 0, 1).addScaledVector(e1, -e1.z).normalize();
      e2.crossVectors(e3, e1);
      f2.crossVectors(ECLIPTIC_N, SUN_SKY);
      sunW.copy(dc.sunDir);
      const G = SKYB;
      // Sonne: je näher, desto grösser
      G.sun.value.x = Math.min(0.03, Math.max(0.0009, 0.0055 * state.starSize / Math.max(0.05, state.hostAU)));
      G.time.value = performance.now() / 1000;

      // Alle anderen Körper: Richtung, Grösse, Abstand
      const cand = [], points = [], comets = [];
      for (const b of others) {
        bodyPos(sys, b, day, P);
        const dx = P[0] - H[0], dy = P[1] - H[1], dz = P[2] - H[2], dist = Math.hypot(dx, dy, dz);
        if (b.comet) { comets.push({ b, P: [...P], dist }); continue; }
        const ang = b.radiusKm / dist;
        if (ang > DISC_MIN) cand.push({ b, dx, dy, dz, dist, ang });
        else {
          // Helligkeit wie ein Stern: Fläche × Rückstrahlung × Phase
          const lk = look(b);
          toWorld(dx, dy, dz, tmp);
          const phase = 0.5 * (1 - tmp.dot(sunW));
          const f = ang * ang * lk.albedo * (0.15 + phase) * 1.2e9;
          if (f > 0.002) points.push({ dir: tmp.clone(), col: lk.point, bright: Math.min(1.4, Math.sqrt(f)) });
        }
      }
      // Scheiben: die grössten 8, gezeichnet von fern nach nah
      cand.sort((a, b) => b.ang - a.ang);
      const discs = cand.slice(0, MAX_DISCS).sort((a, b) => b.dist - a.dist);
      G.n.value = discs.length;
      let best = null, bestScore = -1;
      discs.forEach((c, i) => {
        const lk = look(c.b);
        toWorld(c.dx, c.dy, c.dz, G.dir.value[i]);
        const spin = 2 * Math.PI * day / lk.spinDays;
        G.geo.value[i].set(c.ang, lk.kind, lk.seed, spin % (Math.PI * 2));
        G.c1.value[i].set(...lk.c1); G.c2.value[i].set(...lk.c2); G.c3.value[i].set(...lk.c3); G.atm.value[i].set(...lk.atm);
        G.par.value[i].set(...lk.par);
        axisOf(lk, G.axis.value[i]);
        if (lk.ring) { G.ring.value[i].set(lk.ring[0], lk.ring[1], lk.ring[2], 1); G.ringC.value[i].set(...lk.ringC); } else G.ring.value[i].set(0, 0, 0, 0);
        const phase = 0.5 * (1 - G.dir.value[i].dot(sunW));
        const score = c.ang * c.ang * lk.albedo * (0.2 + phase);
        if (score > bestScore) { bestScore = score; best = { i, ang: c.ang, phase, albedo: lk.albedo }; }
      });
      // Nachtlicht: hellster Begleiter
      if (best && best.ang > 0.0025) {
        dc.moonDir.copy(G.dir.value[best.i]);
        dc.moonPhase = best.phase;
        dc.moonLight = Math.min(2.4, Math.sqrt((best.ang / LUNA_R) ** 2 * best.albedo / 0.14));
      } else { dc.moonDir.copy(sunW).negate(); dc.moonPhase = 0; dc.moonLight = 0; }
      // Punkte
      points.sort((a, b) => b.bright - a.bright);
      for (let i = 0; i < MAX_POINTS; i++) {
        const p = points[i];
        if (p) { G.ptDir.value[i].copy(p.dir); G.ptCol.value[i].set(p.col[0] * p.bright, p.col[1] * p.bright, p.col[2] * p.bright); } else G.ptCol.value[i].set(0, 0, 0);
      }
      // Kometen in der Ferne: Kopf, Gasschweif (genau weg von der Sonne), Staubschweif (bleibt hinter der Bahn zurück)
      comets.sort((a, b) => a.dist - b.dist);
      for (let i = 0; i < MAX_COMETS; i++) {
        const c = comets[i], cp = G.cPar.value[i];
        if (!c) { cp.set(0, 0, 0, 0); continue; }
        const act = cometActivity(sys, c.b, day);
        if (act < 0.02) { cp.set(0, 0, 0, 0); continue; }
        const [x, y, z] = c.P, r = Math.hypot(x, y, z);
        const len = act * 0.32 * AU_KM;
        cometVelocityDir(sys, c.b, day, V);
        const ax = x / r, ay = y / r, az = z / r;
        let ddx = ax * 0.75 - V[0] * 0.55, ddy = ay * 0.75 - V[1] * 0.55, ddz = az * 0.75 - V[2] * 0.55;
        const dl = Math.hypot(ddx, ddy, ddz); ddx /= dl; ddy /= dl; ddz /= dl;
        toWorld(x - H[0], y - H[1], z - H[2], G.cHead.value[i]);
        toWorld(x + ax * len - H[0], y + ay * len - H[1], z + az * len - H[2], G.cIon.value[i]);
        toWorld(x + ddx * len * 0.75 - H[0], y + ddy * len * 0.75 - H[1], z + ddz * len * 0.75 - H[2], G.cDust.value[i]);
        const dAU = c.dist / AU_KM;
        const bright = act * Math.min(1.6, Math.max(0.05, 0.9 / Math.max(0.15, dAU)));
        const coma = Math.min(0.03, Math.max(0.0012, 3.5e6 / c.dist)) * (0.4 + act);
        cp.set(bright, coma, Math.min(0.05, Math.max(0.004, len * 0.05 / c.dist)), 1);
      }
      // Auf einem Kometen: eigener Schweif über den ganzen Himmel
      if (state.hostIsComet) {
        const act = cometActivity(sys, host, day);
        cometVelocityDir(sys, host, day, V);
        G.here.value.set(act, 0, 0, 1);
        G.hereIon.value.copy(sunW).negate();
        toWorld(-e1.x * 0.75 - V[0] * 0.55, -e1.y * 0.75 - V[1] * 0.55, -e1.z * 0.75 - V[2] * 0.55, G.hereDust.value);
        state.cometActivity = act;
      } else { G.here.value.set(0, 0, 0, 0); state.cometActivity = 0; }
      // Auf einem Asteroiden: Gürtelband entlang der Bahnebene
      if (state.hostIsAsteroid) {
        tmp.copy(ECLIPTIC_N).applyQuaternion(rot);
        G.belt.value.set(tmp.x, tmp.y, tmp.z, 1);
      } else G.belt.value.set(0, 0, 0, 0);
      state.eclipticN = state.eclipticN || new THREE.Vector3();
      state.eclipticN.copy(ECLIPTIC_N).applyQuaternion(rot);
    },
    cometActivity: 0,
    eclipticN: null,
    /* Für die Anzeige (F3): was gerade am Himmel steht */
    describe() {
      return `Sonne ${state.hostAU.toFixed(2)} AE · Scheiben ${SKYB.n.value}` + (state.hostIsComet ? ` · Schweif ${(state.cometActivity * 100).toFixed(0)} %` : '');
    },
    moonPeriodOf: (b) => moonPeriod(b),
    /* Hyperraum (Prompt 10): Welt-Richtung zu einem anderen Sternsystem. dx, dy = Abstand in der Galaxie-Ebene;
       die Galaxie-Ebene ist um 60° gegen die Bahnebene gekippt. Rückgabe false, solange der Himmel nicht steht. */
    dirToGalaxy(dx, dy, out) {
      if (!rot) return false;
      const l = Math.hypot(dx, dy) || 1;
      toWorld(dx / l, dy / l * 0.5, dy / l * 0.866, out);
      return true;
    },
    /* Wegpunkt (09a): Welt-Richtung zu einem anderen Körper des Systems in out, Rückgabe Abstand in km (−1 = unbekannt) */
    dirTo(name, out) {
      if (!sys || !host || !rot) return -1;
      const b = others.find((o) => o.name === name);
      if (!b) return -1;
      bodyPos(sys, b, lastDay, P2);
      const dx = P2[0] - H[0], dy = P2[1] - H[1], dz = P2[2] - H[2];
      toWorld(dx, dy, dz, out);
      return Math.hypot(dx, dy, dz);
    },
  };
  return state;
}
