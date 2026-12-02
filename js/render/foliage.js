/* Laub, Gras und Blumen glänzen in echt kaum. Standard-PBR spiegelt bei flachem Blickwinkel den hellen
   Himmel (Fresnel) – das macht Pflanzen in der Ferne weisslich. matteFoliage() dämpft den Glanzanteil. */
export function matteFoliage(sh, keep = 0.2) {
  sh.fragmentShader = sh.fragmentShader.replace(
    'vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;',
    `vec3 totalSpecular = (reflectedLight.directSpecular + reflectedLight.indirectSpecular) * ${keep.toFixed(2)};`);
}
