/* Web Worker für die Bodenpflanzen (Prompt 07a): rechnet für mehrere 8-m-Zellen auf einmal Gras, Schilf,
   Blumen, Farne, Bodendecker und Moos (js/world/florabuild.js) – abseits des Hauptprogramms, damit beim
   Laufen nichts ruckelt. Antwortet mit übertragbaren Arrays. */
import { createShape } from './planetshape.js';
import { buildFloraCell } from './florabuild.js';

let shape = null;
self.onmessage = (e) => {
  const job = e.data;
  if (!shape || shape.seed !== job.seed || shape.radius !== job.radius || shape.profile.key !== job.profile.key) shape = createShape(job.seed, job.radius, job.profile);
  const cells = [], transfer = [];
  for (const c of job.cells) {
    const res = buildFloraCell(shape, c.face, c.i, c.j, job.N, job.opt);
    for (const k of res.kinds) transfer.push(k.mats.buffer, k.cols.buffer);
    cells.push({ key: c.key, ...res });
  }
  self.postMessage({ id: job.id, cells }, transfer);
};
