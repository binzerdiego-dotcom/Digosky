/* Licht und Glanz für Pflanzen (Laub, Nadeln, Gras, Blumen).
   matteFoliage(): Laub glänzt in echt kaum. Standard-PBR spiegelt bei flachem Blickwinkel den hellen Himmel
   (Fresnel) – das macht Pflanzen in der Ferne weisslich. Der Glanzanteil wird gedämpft.
   leafLight(): Licht im Laub von Bäumen und Büschen (seit 4.42). Ohne das sind Kronen fast schwarz. */
import * as THREE from 'three';

export function matteFoliage(sh, keep = 0.2) {
  sh.fragmentShader = sh.fragmentShader.replace(
    'vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;',
    `vec3 totalSpecular = (reflectedLight.directSpecular + reflectedLight.indirectSpecular) * ${keep.toFixed(2)};`);
}

/* Drei Dinge, die ein Blatt von einer festen Fläche unterscheiden:
   1. Vorder- und Rückseite sind gleich hell. Die Normalen der Blatt-Karten zeigen vom Kronen-Mittelpunkt weg; three.js
      dreht sie auf Rückseiten um, dann zeigen sie in die Krone hinein und die Hälfte des Laubs ist schwarz.
   2. Schatten in der Krone sind nie ganz dunkel: Ein Teil des Sonnenlichts (leak) kommt durch die Lücken.
   3. Blätter lassen Licht durch: Auch die abgewandte Seite bekommt weiches, gelbgrünes Licht, und gegen die Sonne
      leuchtet das Laub auf (through).
   flip = false für geschlossene Formen (ferne Kronen), deren Rückseiten man nie sieht. */
export function leafLight(sh, { leak = 0.36, through = 0.7, flip = true } = {}) {
  const shadow = /directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]*);/;
  const lights = THREE.ShaderChunk.lights_fragment_begin.replace(shadow, `directLight.color *= mix(${leak.toFixed(3)}, 1.0, $1);`);
  if (flip) sh.fragmentShader = sh.fragmentShader
    .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', `${lights}
    #if NUM_DIR_LIGHTS > 0
    { // directLight ist hier das Hauptlicht (Sonne oder Mond) mit Baum- und Wolkenschatten
      float nl = dot(geometryNormal, directLight.direction);
      float around = max(0.0, (nl + 0.7) / 1.7) - max(0.0, nl);
      float glow = pow(max(dot(-geometryViewDir, directLight.direction), 0.0), 5.0);
      reflectedLight.directDiffuse += directLight.color * BRDF_Lambert(material.diffuseColor) * vec3(1.12, 1.1, 0.6)
        * (around * ${through.toFixed(3)} + glow * ${(through * 1.1).toFixed(3)});
    }
    #endif`);
}
