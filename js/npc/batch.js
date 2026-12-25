/* Sammelfigur (Prompt 19b): viele Leute in EINEM Zeichenaufruf. Jede Person hat eine Nummer (Zeile in der gemeinsamen
   Gelenk-Textur) und darf jedes Netz aus dem Vorrat zeigen – so kann jemand, der noch gebaut wird, von weitem schon mit
   dem Netz eines Berufskollegen dastehen. Alle Stufen benutzen dieselben Bewegungen (motion.js, skeleton.js).
   Grundlage ist THREE.BatchedMesh; welche Personen Schatten werfen, wird getrennt von der Sichtbarkeit geführt. */
import * as THREE from 'three';
import { batchMaterial, batchDepth } from '../models/npc/material.js';
import { BONES } from '../models/npc/rig.js';

const N = BONES.length,
  WIDTH = N * 3 + 1;

/* Gelenk-Textur für `max` Personen, dazu je Person die Überblendung der Detailstufen */
export function createBoneSheet(max) {
  const data = new Float32Array(WIDTH * max * 4),
    tex = new THREE.DataTexture(data, WIDTH, max, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true;
  return {
    tex,
    /* Gelenke der Person `row` aus ihrem Skelett übernehmen (Matrix 4×4 spaltenweise → 3 Zeilen) */
    write(row, M) {
      let o = row * WIDTH * 4;
      for (let b = 0, k = 0; b < N; b++, k += 16) {
        data[o++] = M[k];
        data[o++] = M[k + 4];
        data[o++] = M[k + 8];
        data[o++] = M[k + 12];
        data[o++] = M[k + 1];
        data[o++] = M[k + 5];
        data[o++] = M[k + 9];
        data[o++] = M[k + 13];
        data[o++] = M[k + 2];
        data[o++] = M[k + 6];
        data[o++] = M[k + 10];
        data[o++] = M[k + 14];
      }
    },
    /* a: Anteil der nahen Stufe, b: Anteil bis und mit der mittleren */
    fade(row, a, b) {
      const o = (row * WIDTH + N * 3) * 4;
      data[o] = a;
      data[o + 1] = b;
    },
    upload() {
      tex.needsUpdate = true;
    },
  };
}

/* kind: 'mittel' oder 'fern'; max: Personen; slots: Netze im Vorrat; verts/index: Platz je Netz */
export class NpcBatch extends THREE.BatchedMesh {
  constructor(kind, sheet, max, slots, verts, index) {
    super(max, slots * verts, slots * index, batchMaterial(kind, sheet.tex));
    this.name = 'npc-' + kind;
    this.frustumCulled = false;
    this.perObjectFrustumCulled = true;
    this.sortObjects = false;
    this.castShadow = this.receiveShadow = true;
    this.customDepthMaterial = batchDepth(sheet.tex);
    this.size = { verts, index, slots };
    this.used = 0;
    this.free = [];
    this.show = new Uint8Array(max);
    this.cast = new Uint8Array(max);
    this.ready = false;
  }
  /* Netz in den Vorrat legen → Nummer oder −1 (kein Platz oder zu gross) */
  put(geo) {
    if (geo.attributes.position.count > this.size.verts || geo.index.count > this.size.index) return -1;
    if (this.free.length) {
      const id = this.free.pop();
      this.setGeometryAt(id, geo);
      return id;
    }
    if (this.used >= this.size.slots) return -1;
    const id = this.addGeometry(geo, this.size.verts, this.size.index);
    this.used++;
    if (!this.ready) {
      this.ready = true;
      for (let i = 0; i < this.show.length; i++) this.addInstance(id);
    } // jede Person hat von Anfang an ihre Zeile
    return id;
  }
  drop(id) {
    this.free.push(id);
  }
  get full() {
    return !this.free.length && this.used >= this.size.slots;
  }
  /* Matrix der Person direkt schreiben (x, y, z lokal zum Ursprung; q Drehung, s Grösse) */
  place(i, m) {
    m.toArray(this._matricesTexture.image.data, i * 16);
  }
  placed() {
    this._matricesTexture.needsUpdate = true;
  }
  #use(list) {
    let any = 0;
    for (let i = 0; i < list.length; i++) {
      if (this.ready) this.setVisibleAt(i, !!list[i]);
      any += list[i];
    }
    return any;
  }
  onBeforeRender(renderer, scene, camera, geometry, material) {
    this.#use(this.show);
    super.onBeforeRender(renderer, scene, camera, geometry, material);
  }
  onBeforeShadow(renderer, object, camera, shadowCamera, geometry, depthMaterial) {
    this.#use(this.cast);
    super.onBeforeShadow(renderer, object, camera, shadowCamera, geometry, depthMaterial);
  }
  raycast() {}
}
