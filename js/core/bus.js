/* Ereignis-Bus: Systeme reden über Ereignisse miteinander statt sich direkt aufzurufen.
   bus.on('name', fn) → gibt eine Abmelde-Funktion zurück, bus.emit('name', daten). */
const handlers = new Map();

export const bus = {
  on(name, fn) {
    if (!handlers.has(name)) handlers.set(name, new Set());
    handlers.get(name).add(fn);
    return () => handlers.get(name).delete(fn);
  },
  once(name, fn) {
    const off = bus.on(name, (d) => { off(); fn(d); });
    return off;
  },
  emit(name, data) {
    const set = handlers.get(name);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(data); } catch (e) { console.error('Fehler im Ereignis „' + name + '“:', e); }
    }
  },
};
