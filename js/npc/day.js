/* Tagesablauf (Prompt 20a), nur Daten und Uhr: wer wann was vorhat.
   PLANS: je Lebenslauf eine Liste [ab Uhr, Vorhaben]; der letzte Eintrag gilt über Mitternacht bis zum ersten.
   DUTIES: was zu einem Vorhaben gehört – eine Liste von Tätigkeiten { at: Arten von Plätzen (places.js), stay: [von, bis]
   Sekunden (ohne: bis zum nächsten Vorhaben), hold: Gerät in der Hand, w: Gewicht bei der Auswahl }. Hat ein Vorhaben mehrere
   Tätigkeiten, wechseln die Leute zwischen ihnen. 'zuhause' = eigenes Bett oder hinter der Tür (Aufzug, Schleuse).
   Eine Spielstunde dauert am Tag eine Minute. Jede Person ist ein paar Minuten früher oder später dran (n.shift). */
export const PLANS = {
  /* ---------- Gäste und Bewohner der Station ---------- */
  frueh: [
    [5.4, 'kaffee'],
    [7, 'bummeln'],
    [8.6, 'einkaufen'],
    [10.4, 'pause'],
    [12, 'essen'],
    [13.4, 'bummeln'],
    [15.4, 'einkaufen'],
    [17, 'bar'],
    [20.8, 'heim'],
  ],
  normal: [
    [6.6, 'kaffee'],
    [8.2, 'einkaufen'],
    [9.8, 'bummeln'],
    [12.4, 'essen'],
    [13.8, 'pause'],
    [15.2, 'bummeln'],
    [17.4, 'essen'],
    [19.2, 'bar'],
    [22.8, 'heim'],
  ],
  pendler: [
    [6.9, 'kaffee'],
    [8.1, 'weg'],
    [12.1, 'essen'],
    [13.2, 'weg'],
    [16.6, 'einkaufen'],
    [18.2, 'essen'],
    [19.6, 'bar'],
    [23.4, 'heim'],
  ],
  spaet: [
    [10.2, 'kaffee'],
    [11.8, 'bummeln'],
    [14.4, 'einkaufen'],
    [16.2, 'pause'],
    [18, 'essen'],
    [20, 'ausgehen'],
    [2.4, 'heim'],
  ],
  taenzer: [
    [15.8, 'bummeln'],
    [18, 'essen'],
    [19.6, 'tanzen'],
    [2.6, 'heim'],
  ],
  /* ---------- Berufe ---------- */
  bar_tag: [
    [6.6, 'theke'],
    [15.2, 'einkaufen'],
    [16.4, 'heim'],
  ],
  bar_nacht: [
    [14.7, 'theke'],
    [2.9, 'heim'],
  ],
  handel: [
    [7.6, 'stand'],
    [19.4, 'bar'],
    [21.6, 'heim'],
  ],
  tuersteher: [
    [17.6, 'tuer'],
    [2.8, 'heim'],
  ],
  wache_tag: [
    [6, 'wache'],
    [18.2, 'essen'],
    [19.6, 'heim'],
  ],
  wache_nacht: [
    [17.9, 'wache'],
    [6.3, 'heim'],
  ],
  streife_frueh: [
    [5.6, 'streife'],
    [11.6, 'essen'],
    [12.6, 'streife'],
    [14.4, 'heim'],
  ],
  streife_spaet: [
    [13.8, 'streife'],
    [18.6, 'essen'],
    [19.6, 'streife'],
    [22.6, 'heim'],
  ],
  streife_nacht: [
    [22, 'streife'],
    [6, 'kaffee'],
    [7, 'heim'],
  ],
  fracht_frueh: [
    [6, 'fracht'],
    [11.8, 'essen'],
    [12.8, 'fracht'],
    [16, 'pause'],
    [17.4, 'heim'],
  ],
  fracht_spaet: [
    [12.6, 'fracht'],
    [17.8, 'essen'],
    [18.8, 'fracht'],
    [21.4, 'bar'],
    [23.6, 'heim'],
  ],
  technik_tag: [
    [7, 'reparieren'],
    [12.6, 'essen'],
    [13.6, 'reparieren'],
    [17, 'bar'],
    [19.6, 'heim'],
  ],
  technik_nacht: [
    [21.2, 'reparieren'],
    [2, 'pause'],
    [2.8, 'reparieren'],
    [5.8, 'kaffee'],
    [7, 'heim'],
  ],
  crew: [
    [7.4, 'kaffee'],
    [8.6, 'besprechen'],
    [10.6, 'weg'],
    [15, 'besprechen'],
    [17, 'essen'],
    [18.8, 'bar'],
    [21.4, 'heim'],
  ],
  /* ---------- Aussenposten ---------- */
  posten_frueh: [
    [6, 'pause'],
    [7, 'arbeit'],
    [12, 'pause'],
    [13, 'arbeit'],
    [18, 'pause'],
    [20.6, 'heim'],
  ],
  posten_spaet: [
    [8.6, 'pause'],
    [9.4, 'arbeit'],
    [12.6, 'pause'],
    [13.6, 'arbeit'],
    [18.6, 'pause'],
    [21.8, 'heim'],
  ],
  posten_pilot: [
    [7.4, 'pause'],
    [8.6, 'besprechen'],
    [11.4, 'weg'],
    [14, 'besprechen'],
    [18.2, 'pause'],
    [21, 'heim'],
  ],
  posten_nacht: [
    [20, 'runde'],
    [6.6, 'heim'],
  ],
};

export const DUTIES = {
  heim: [{ at: ['zuhause'] }],
  weg: [{ at: ['draussen'] }],
  kaffee: [
    { at: ['tisch', 'hocker'], stay: [61, 122], hold: 'glass', w: 3 },
    { at: ['aussicht'], stay: [24, 52], hold: 'glass' },
  ],
  bummeln: [
    { at: ['aussicht'], stay: [18, 42], w: 3 },
    { at: ['plausch'], stay: [38, 79], w: 2.4 },
    { at: ['bank'], stay: [38, 79], w: 1.6 },
    { at: ['markt'], stay: [14, 28], w: 1 },
  ],
  einkaufen: [
    { at: ['markt'], stay: [21, 46], w: 3 },
    { at: ['plausch', 'bank'], stay: [21, 42], w: 1 },
  ],
  pause: [
    { at: ['bank', 'sitz'], stay: [52, 114], w: 3 },
    { at: ['tisch'], stay: [52, 105], hold: 'glass', w: 1.6 },
    { at: ['plausch'], stay: [32, 60], w: 0.8 },
  ],
  essen: [
    { at: ['tisch'], stay: [79, 158], hold: 'glass', w: 4 },
    { at: ['hocker'], stay: [70, 140], hold: 'glass', w: 1.5 },
    { at: ['bank', 'plausch'], stay: [35, 70], w: 0.8 },
  ],
  bar: [
    { at: ['hocker'], stay: [88, 175], hold: 'glass', w: 2 },
    { at: ['halltisch'], stay: [88, 175], hold: 'glass', w: 3 },
    { at: ['steh'], stay: [44, 88], hold: 'glass', w: 1.5 },
    { at: ['tisch'], stay: [61, 122], hold: 'glass', w: 1 },
    { at: ['tanz'], stay: [35, 70], w: 0.7 },
  ],
  ausgehen: [
    { at: ['tanz'], stay: [61, 122], w: 2.4 },
    { at: ['hocker', 'halltisch'], stay: [52, 105], hold: 'glass', w: 2 },
    { at: ['steh'], stay: [35, 70], hold: 'glass', w: 1 },
  ],
  tanzen: [
    { at: ['tanz'], stay: [122, 228], w: 5 },
    { at: ['hocker', 'halltisch', 'steh'], stay: [35, 61], hold: 'glass', w: 1 },
  ],
  besprechen: [
    { at: ['crew'], stay: [88, 158], w: 3 },
    { at: ['aussicht'], stay: [8, 16], w: 1 },
  ],
  theke: [{ at: ['theke'] }],
  stand: [{ at: ['stand'] }],
  tuer: [{ at: ['tuer'] }],
  wache: [{ at: ['wache'] }],
  streife: [{ at: ['runde'], stay: [4, 10], route: true }],
  runde: [{ at: ['runde'], stay: [18, 46], route: true }],
  fracht: [{ at: ['lager'], stay: [1, 5], cargo: true }],
  reparieren: [
    { at: ['technik'], stay: [52, 105], w: 3 },
    { at: ['terminal'], stay: [32, 60], w: 1 },
  ],
  arbeit: [
    { at: ['lager'], stay: [1, 4], cargo: true, w: 2 },
    { at: ['technik', 'terminal'], stay: [44, 88], w: 2.4 },
  ],
};

const day = (h) => ((h % 24) + 24) % 24;
/* Was steht um h Uhr an? shift = so viele Stunden ist diese Person später dran */
export function dutyAt(plan, h, shift = 0) {
  const l = PLANS[plan],
    t = day(h - shift);
  // der Eintrag, dessen Anfang am kürzesten zurückliegt
  let best = null,
    bd = 25;
  for (const e of l) {
    const d = day(t - e[0]);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best[1];
}
/* Kürzester Abstand zweier Uhrzeiten (h) */
export const hoursBetween = (a, b) => Math.abs(day(a - b + 12) - 12);
