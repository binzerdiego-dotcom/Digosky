/* Sektor-Instanzen: verteilt viele Instanzen (Bäume, Gras) nach Richtung auf Tortenstücke rund um einen
   Mittelpunkt, dazu optional einen runden Kern. Jedes Stück ist ein eigenes InstancedMesh mit passender
   Hüllkugel – so kann three.js alles hinter der Kamera wegschneiden (Frustum-Culling), statt die ganze
   Umgebung jedes Bild zu zeichnen. Mehrere Teile (z. B. Rinde und Laub) teilen sich dieselben Plätze. */
import * as THREE from 'three';

export function createSectored(parent, parts, { sectors = 4, perSector, core = 0, coreMax = 0, castShadow = false, receiveShadow = true }) {
  const list = [];
  const make = (cap) => {
    const meshes = parts.map((p) => {
      const m = new THREE.InstancedMesh(p.geo, p.mat, cap);
      m.count = 0;
      m.castShadow = castShadow && p.shadow !== false;
      m.receiveShadow = receiveShadow;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (p.color) m.setColorAt(0, new THREE.Color());
      if (p.noAO) m.userData.noAO = true;
      m.visible = false;
      parent.add(m);
      return m;
    });
    const s = { meshes, count: 0, cap };
    list.push(s);
    return s;
  };
  for (let i = 0; i < sectors; i++) make(perSector);
  const coreSet = core > 0 ? make(coreMax || perSector) : null;
  let cx = 0, cz = 0;
  const step = sectors / (Math.PI * 2);

  return {
    list,
    /* Neu befüllen; Mittelpunkt in den lokalen Koordinaten der Instanzen */
    begin(x, z) { cx = x; cz = z; for (const s of list) s.count = 0; },
    /* Sektor für eine Stelle (lokal) */
    pick(x, z) {
      const dx = x - cx, dz = z - cz;
      if (coreSet && dx * dx + dz * dz < core * core) return coreSet;
      return list[Math.min(sectors - 1, Math.floor((Math.atan2(dz, dx) + Math.PI) * step))];
    },
    /* Eine Instanz mit Matrix (und optional Farbe für die Teile mit Farbe) eintragen */
    add(x, z, m4, color) {
      const s = this.pick(x, z);
      if (s.count >= s.cap) return false;
      for (const m of s.meshes) { m.setMatrixAt(s.count, m4); if (color && m.instanceColor) m.setColorAt(s.count, color); }
      s.count++;
      return true;
    },
    /* Fertig: Zähler setzen, hochladen, Hüllkugeln neu */
    finish() {
      for (const s of list) for (const m of s.meshes) {
        m.count = s.count;
        m.visible = s.count > 0;
        // nur den belegten Teil hochladen (sonst jedes Mal der ganze, meist halb leere Puffer → Ruckler)
        if (s.count) {
          m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, s.count * 16);
          m.instanceMatrix.needsUpdate = true;
          if (m.instanceColor) { m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, s.count * 3); m.instanceColor.needsUpdate = true; }
        }
        m.boundingSphere = null;
        if (s.count) m.computeBoundingSphere();
      }
    },
    total() { let n = 0; for (const s of list) n += s.count; return n; },
    dispose() { for (const s of list) for (const m of s.meshes) { parent.remove(m); m.dispose(); } },
  };
}
