/* Skelett der NPCs (Prompt 19b): rechnet die Gelenke direkt in die Knochen-Textur der Grafikkarte, ohne einzelne
   THREE.Bone-Objekte in der Szene. Das ist rund zehnmal billiger und macht 100 bewegte Figuren möglich.
   In Ruhe haben alle Gelenke keine Drehung (rig.js), darum genügt je Gelenk eine Drehung (Quaternion q) und die
   Verschiebung des Beckens (root). Nah- und Mittelstufe einer Figur teilen sich dasselbe Skelett.
   Ein zusätzlicher „Knochen“ (FX) trägt keine Drehung, sondern Werte für den Shader: x = Anteil der Nahstufe,
   y = Anteil bis und mit Mittelstufe (weiches Überblenden der Detailstufen, siehe material.js). */
import * as THREE from 'three';
import { BONES, PARENT } from './rig.js';

export const BONE_ID = Object.fromEntries(BONES.map((n, i) => [n, i]));
export const FX = BONES.length;
const COUNT = BONES.length,
  UP = BONES.map((n) => (PARENT[n] ? BONE_ID[PARENT[n]] : -1));
const DUMMY = Array.from({ length: COUNT + 1 }, () => new THREE.Bone()),
  REST = DUMMY.map(() => new THREE.Matrix4());
const W = new Float64Array(COUNT * 9),
  P = new Float64Array(COUNT * 3); // Zwischenwerte einer Rechnung (für alle gemeinsam)

export class NpcSkeleton extends THREE.Skeleton {
  /* R: Lage der Gelenke in Ruhe (rig.js, joints) oder die Ruhelage eines andern Skeletts (Float32Array) */
  constructor(R) {
    super(DUMMY, REST);
    this.rest = new Float32Array(COUNT * 3);
    this.rel = new Float32Array(COUNT * 3);
    this.q = new Float32Array(COUNT * 4);
    BONES.forEach((n, i) => {
      const at = (k) => (R.length ? R.subarray(BONE_ID[k] * 3, BONE_ID[k] * 3 + 3) : R[k]),
        a = at(n),
        b = PARENT[n] ? at(PARENT[n]) : [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        this.rest[i * 3 + k] = a[k];
        this.rel[i * 3 + k] = a[k] - b[k];
      }
      this.q[i * 4 + 3] = 1;
    });
    this.root = new Float32Array(this.rest.subarray(0, 3));
    this.fx = [1, 1];
    this.off = new Uint8Array(COUNT); // 1 = Gerät an diesem Gelenk ist weggesteckt
    this.dirty = true;
    this.update();
  }
  /* Gelenk um eine einzelne Achse drehen (Finger, Lider, Kiefer) */
  turn(i, axis, a) {
    const q = this.q,
      k = i * 4;
    q[k] = q[k + 1] = q[k + 2] = 0;
    q[k + axis] = Math.sin(a / 2);
    q[k + 3] = Math.cos(a / 2);
  }

  /* Gelenke → Matrizen im Rahmen der Figur. Ruft auch der Renderer auf; gerechnet wird nur nach einer Änderung. */
  update() {
    if (!this.dirty) return;
    this.dirty = false;
    const q = this.q,
      rest = this.rest,
      rel = this.rel,
      M = this.boneMatrices;
    for (let i = 0; i < COUNT; i++) {
      const u = UP[i],
        w = i * 9,
        p = i * 3,
        k = i * 4,
        x = q[k],
        y = q[k + 1],
        z = q[k + 2],
        s = q[k + 3];
      if (u < 0) {
        P[p] = this.root[0];
        P[p + 1] = this.root[1];
        P[p + 2] = this.root[2];
      } else {
        const a = u * 9,
          b = u * 3,
          rx = rel[p],
          ry = rel[p + 1],
          rz = rel[p + 2];
        P[p] = P[b] + W[a] * rx + W[a + 1] * ry + W[a + 2] * rz;
        P[p + 1] = P[b + 1] + W[a + 3] * rx + W[a + 4] * ry + W[a + 5] * rz;
        P[p + 2] = P[b + 2] + W[a + 6] * rx + W[a + 7] * ry + W[a + 8] * rz;
      }
      if (x === 0 && y === 0 && z === 0) {
        if (u < 0) {
          W.fill(0, w, w + 9);
          W[w] = W[w + 4] = W[w + 8] = 1;
        } else W.copyWithin(w, u * 9, u * 9 + 9);
      } else {
        const xx = x * x * 2,
          yy = y * y * 2,
          zz = z * z * 2,
          xy = x * y * 2,
          xz = x * z * 2,
          yz = y * z * 2,
          sx = s * x * 2,
          sy = s * y * 2,
          sz = s * z * 2;
        const r0 = 1 - yy - zz,
          r1 = xy - sz,
          r2 = xz + sy,
          r3 = xy + sz,
          r4 = 1 - xx - zz,
          r5 = yz - sx,
          r6 = xz - sy,
          r7 = yz + sx,
          r8 = 1 - xx - yy;
        if (u < 0) {
          W[w] = r0;
          W[w + 1] = r1;
          W[w + 2] = r2;
          W[w + 3] = r3;
          W[w + 4] = r4;
          W[w + 5] = r5;
          W[w + 6] = r6;
          W[w + 7] = r7;
          W[w + 8] = r8;
        } else {
          for (let c = 0, a = u * 9; c < 9; c += 3, a += 3) {
            const A = W[a],
              B = W[a + 1],
              C = W[a + 2];
            W[w + c] = A * r0 + B * r3 + C * r6;
            W[w + c + 1] = A * r1 + B * r4 + C * r7;
            W[w + c + 2] = A * r2 + B * r5 + C * r8;
          }
        }
      }
      if (this.off[i]) {
        // alle Ecken in einen Punkt (in der Hand) zusammenziehen: unsichtbar
        M.fill(0, i * 16, i * 16 + 12);
        M[i * 16 + 12] = P[p];
        M[i * 16 + 13] = P[p + 1];
        M[i * 16 + 14] = P[p + 2];
        M[i * 16 + 15] = 1;
        continue;
      }
      const m = i * 16,
        ox = rest[p],
        oy = rest[p + 1],
        oz = rest[p + 2];
      M[m] = W[w];
      M[m + 1] = W[w + 3];
      M[m + 2] = W[w + 6];
      M[m + 4] = W[w + 1];
      M[m + 5] = W[w + 4];
      M[m + 6] = W[w + 7];
      M[m + 8] = W[w + 2];
      M[m + 9] = W[w + 5];
      M[m + 10] = W[w + 8];
      M[m + 12] = P[p] - W[w] * ox - W[w + 1] * oy - W[w + 2] * oz;
      M[m + 13] = P[p + 1] - W[w + 3] * ox - W[w + 4] * oy - W[w + 5] * oz;
      M[m + 14] = P[p + 2] - W[w + 6] * ox - W[w + 7] * oy - W[w + 8] * oz;
      M[m + 15] = 1;
    }
    M[FX * 16] = this.fx[0];
    M[FX * 16 + 1] = this.fx[1];
    if (this.boneTexture) this.boneTexture.needsUpdate = true;
  }
}
