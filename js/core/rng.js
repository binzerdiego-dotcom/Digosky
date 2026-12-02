/* Zufall mit Seed: gleicher Seed → immer dieselbe Folge. Für alles, was zur Welt gehört,
   NIE Math.random() benutzen (sonst sieht die Welt nach jedem Laden anders aus). */

/* Text oder Zahl → 32-Bit-Seed */
export function hashSeed(v) {
  const s = String(v);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/* Mehrere ganze Zahlen zu einem Seed mischen (z. B. Welt-Seed + Kachel-Koordinaten) */
export function mixSeed(...n) {
  let h = 0x9e3779b9;
  for (const v of n) { h = Math.imul(h ^ (v | 0), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; }
  return h >>> 0;
}

/* Zufallsgenerator (mulberry32). r() → 0..1, r.range(a,b), r.int(a,b), r.pick(liste) */
export function rng(seed) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  r.pick = (l) => l[Math.floor(r() * l.length)];
  return r;
}

/* Neuer Seed für eine neue Welt (darf zufällig sein, wird danach gespeichert) */
export function newWorldSeed() {
  const b = new Uint32Array(1);
  crypto.getRandomValues(b);
  return b[0] || 1;
}
