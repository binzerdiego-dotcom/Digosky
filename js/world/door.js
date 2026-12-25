/* Automatische Tür (Prompt 20a), z. B. am Aufzug der Station oder an der Schleuse des Aussenpostens: geht auf, solange
   jemand hinein oder hinaus will (call), und schliesst danach von selbst. solid ist der feste Körper in der Türöffnung;
   offen reicht er nur bis low (Bodenhöhe), geschlossen bis high. move(k) bewegt die Türblätter: 0 = zu, 1 = offen. */
/* near() für eine Kabine: Die Tür bleibt offen, solange die Spielfigur in der Türöffnung oder in der Kabine steht. Wer nur in der
   Nähe wartet, hält sie nicht auf, sonst kämen die Leute nicht mehr nach Hause. solid = Türblatt, d = Tiefe der Kabine dahinter. */
export const atCabin = (solid, d) => (p) => {
  const x = p.x - solid.x,
    z = p.z - solid.z,
    u = Math.abs(x * solid.c - z * solid.s),
    v = x * solid.s + z * solid.c; // vor der Tür positiv
  return Math.abs(p.y - solid.bottom) < 2.5 && v < 1.05 && v > -d && u < solid.hw + (v < 0 ? 0.9 : 0.15);
};
export function createDoor({ solid, low, high, move, near = null }) {
  let k = 0,
    hold = 0;
  const set = () => {
    move(k * k * (3 - 2 * k));
    solid.top = k > 0.6 ? low : high;
  };
  set();
  return {
    solid,
    get k() {
      return k;
    },
    /* offen genug zum Durchgehen? */
    get open() {
      return k > 0.85;
    },
    get closed() {
      return k === 0;
    },
    /* Tür anfordern: bleibt t Sekunden offen */
    call(t = 1.2) {
      hold = Math.max(hold, t);
    },
    /* player: Füsse der Spielfigur (Welt) oder null */
    update(dt, player = null) {
      if (player && near?.(player)) hold = Math.max(hold, 0.8);
      const to = hold > 0 ? 1 : 0;
      hold -= dt;
      if (k === to) return;
      k = to ? Math.min(1, k + dt / 0.8) : Math.max(0, k - dt / 0.95);
      set();
    },
  };
}
