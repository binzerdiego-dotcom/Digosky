/* Rezepte der Fabriken (Prompt 17b): was Schmelze, Raffinerie, Montagehalle und Kristall-Veredler herstellen.
   Schlüssel = hergestellte Ware (aus js/world/resources.js).
   at: Gebäude (js/player/buildings.js), in: Zutaten aus dem Lager, n: Stück je Durchgang, time: Sekunden je Durchgang
   (Grundstufe; höhere Stufen arbeiten schneller), manual: nur wenn ausdrücklich gewählt („Automatisch“ lässt es aus).
   Gerechnet wird in js/player/factory.js. */
import { RESOURCES } from '../world/resources.js';

export const RECIPES = {
  eisenbarren: { at: 'schmelze', in: { eisen: 2 }, n: 1, time: 8 },
  kupferbarren: { at: 'schmelze', in: { kupfer: 2 }, n: 1, time: 8 },
  goldbarren: { at: 'schmelze', in: { gold: 2 }, n: 1, time: 12 },
  titanbarren: { at: 'schmelze', in: { titan: 2 }, n: 1, time: 14 },
  glas: { at: 'schmelze', in: { sand: 2 }, n: 1, time: 6 },
  treibstoff: { at: 'raffinerie', in: { gas: 2 }, n: 1, time: 8 },
  kunststoff: { at: 'raffinerie', in: { gas: 2, fasern: 1 }, n: 1, time: 10 },
  naehrloesung: { at: 'raffinerie', in: { wasser: 3, moos: 1 }, n: 1, time: 8 },
  proviant: { at: 'raffinerie', in: { korn: 3, beeren: 2 }, n: 1, time: 10 },
  bauteile: { at: 'montage', in: { eisenbarren: 2 }, n: 1, time: 12 },
  elektronik: { at: 'montage', in: { kupferbarren: 1, glas: 1 }, n: 1, time: 14 },
  waren: { at: 'montage', in: { holz: 2, fasern: 2, eisenbarren: 1 }, n: 1, time: 14 },
  schmuck: { at: 'montage', in: { goldbarren: 1, glas: 1 }, n: 1, time: 18 },
  delikatessen: { at: 'montage', in: { melone: 2, safran: 1, glas: 1 }, n: 1, time: 18 },
  schiffsteile: { at: 'montage', in: { bauteile: 2, elektronik: 1, kunststoff: 1 }, n: 1, time: 30, manual: true },
  linse: { at: 'veredler', in: { quarz: 3 }, n: 1, time: 12 },
  energiezelle: { at: 'veredler', in: { kristall: 2, kupferbarren: 1 }, n: 1, time: 18 },
  brillant: { at: 'veredler', in: { edelstein: 2 }, n: 1, time: 20 },
  leuchtkern: { at: 'veredler', in: { lumen: 2 }, n: 1, time: 18 },
};
/* Alle Rezepte eines Gebäudes (Liste der Waren) */
const lists = {};
export const recipesOf = (type) => lists[type] || (lists[type] = Object.keys(RECIPES).filter((id) => RECIPES[id].at === type));

/* Vorgabe des Handelsterminals: fertige Waren und die Ernte werden verkauft (SELL_KEEP Stück bleiben im Lager),
   Rohstoffe, Barren und Schiffsteile nicht – die werden in der Basis gebraucht. */
export const SELL_KEEP = 10, KEEP_STEPS = [0, 10, 25, 50, 100];
export const sellsByDefault = (id) => (RESOURCES[id]?.group === 'Bauteile und Waren' && id !== 'schiffsteile') || RESOURCES[id]?.group === 'Früchte und Ernte';

/* Zeitplan eines Flugs der Fracht-Drohne (Anteile des Takts): bis land landet sie, bis load lädt sie (dann wird
   verkauft), bis start hebt sie ab und fliegt davon, danach ist sie unterwegs. */
export const FLIGHT = { land: 0.16, load: 0.6, start: 0.78 };
