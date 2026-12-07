/* Web Worker für Gelände-Kacheln: rechnet Höhen, Normalen, Bodenanteile und Morph-Ziele abseits des
   Hauptprogramms, damit das Spiel beim Nachladen nicht ruckelt. Antwortet mit übertragbaren Arrays. */
import { createShape } from './planetshape.js';
import { buildTile } from './tilebuild.js';

let shape = null;
self.onmessage = (e) => {
  const job = e.data;
  if (!shape || shape.seed !== job.seed || shape.radius !== job.radius || shape.profile.key !== job.profile.key) shape = createShape(job.seed, job.radius, job.profile);
  const t = buildTile(shape, job);
  self.postMessage({ id: job.id, gen: job.gen, ...t }, [t.pos.buffer, t.nor.buffer, t.col.buffer, t.aw.buffer, t.aw2.buffer, t.bio.buffer, t.mph.buffer, t.mphN.buffer, t.rng.buffer, t.index.buffer]);
};
