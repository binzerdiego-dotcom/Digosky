/* Leben und Ausdauer der Figur (Prompt 11). Der Raumanzug lässt überall atmen – es gibt keinen Sauerstoff,
   keine Lebenserhaltung und keinen Treibstoff fürs Jetpack.
   - Leben: 200 Punkte. Nach 5 s ohne Schaden erholt es sich (erst langsam, dann schneller).
   - Ausdauer: 0..1. Sprinten leert sie in ~9 s, Erholung von leer auf voll in ~5,5 s (kurze Pause nach dem
     Sprint). Ist sie ganz leer, geht Sprinten erst wieder ab 25 %.
   Schaden kommt über damage(); fällt das Leben auf 0, meldet der Bus „player:down“. */
import { bus } from '../core/bus.js';

export const HEALTH_MAX = 200;
const REGEN_DELAY = 5;           // s ohne Schaden, bis das Leben zurückkommt
const REGEN_RATE = 26;           // Punkte pro s bei voller Erholung
const SPRINT_TIME = 9;           // s Sprint mit voller Ausdauer
const RECOVER_TIME = 5;          // s von leer auf voll (plus kurze Pause ≈ 5,6 s)
const RECOVER_DELAY = 0.6;       // s Pause nach dem Sprinten, bevor die Erholung beginnt
const SPRINT_AGAIN = 0.25;       // nach „leer“ wieder sprinten ab diesem Anteil

export function createVitals() {
  const v = {
    health: HEALTH_MAX,
    stamina: 1,
    exhausted: false,            // Ausdauer war leer und ist noch nicht wieder über 25 %
    sinceHit: 99,                // s seit dem letzten Schaden
    sinceSprint: 99,
    lastCause: '',
    down: false,                 // Leben 0 (bis revive())
  };

  /* Schaden in Lebenspunkten; cause für die Meldung (z. B. „Sturz“, „Lava“) */
  function damage(amount, cause = '') {
    if (v.down || amount <= 0) return;
    v.health = Math.max(0, v.health - amount);
    v.sinceHit = 0;
    v.lastCause = cause;
    bus.emit('player:hurt', { amount, cause, health: v.health });
    if (v.health <= 0) { v.down = true; bus.emit('player:down', { cause }); }
  }

  /* Darf jetzt gesprintet werden? (nicht, solange die Ausdauer nach „leer“ unter 25 % ist) */
  const canSprint = () => !v.exhausted && v.stamina > 0;

  /* Pro Physik-Schritt. sprinting = die Figur rennt gerade wirklich (Taste gehalten und in Bewegung) */
  function tick(dt, sprinting) {
    if (v.down) return;
    v.sinceHit += dt;
    if (v.sinceHit > REGEN_DELAY && v.health < HEALTH_MAX) {
      // weicher Anlauf: die erste Sekunde der Erholung steigt die Rate an
      const ramp = Math.min(1, v.sinceHit - REGEN_DELAY);
      v.health = Math.min(HEALTH_MAX, v.health + REGEN_RATE * ramp * dt);
    }
    if (sprinting && canSprint()) {
      v.sinceSprint = 0;
      v.stamina = Math.max(0, v.stamina - dt / SPRINT_TIME);
      if (v.stamina <= 0) { v.exhausted = true; bus.emit('player:exhausted'); }
    } else {
      v.sinceSprint += dt;
      if (v.sinceSprint > RECOVER_DELAY) v.stamina = Math.min(1, v.stamina + dt / RECOVER_TIME);
      if (v.exhausted && v.stamina >= SPRINT_AGAIN) v.exhausted = false;
    }
  }

  /* Nach dem Aufwachen: volles Leben und volle Ausdauer */
  function revive() {
    v.health = HEALTH_MAX; v.stamina = 1; v.exhausted = false; v.down = false; v.sinceHit = 99;
  }

  return { v, damage, tick, canSprint, revive };
}
