/**
 * @file src/engine/detail/detailProtect.ts
 * @description Protección por región de «Detallar»: tras la subdivisión única, **aplana** las caras originales marcadas.
 * Antes de suavizar, cada vértice lleva su propia posición como propiedad (`withFlatPositions`); Manifold interpola las
 * propiedades de forma lineal al subdividir, así cada vértice nuevo trae, además de su posición curva, el punto que le
 * corresponde sobre el triángulo original plano (sobre la cuerda recta si cae en una arista original). Aplanar es usar
 * ese punto en todo vértice que toca una cara marcada:
 * - la cara marcada queda geométricamente como estaba (cada punto en su triángulo original, sin deslizarse fuera de él,
 *   como pasaría al proyectar la posición curva a su plano);
 * - la vecina no marcada conserva su interior curvo y sus vértices de borde quedan en la cuerda de la arista común, con
 *   altura cero sobre su plano: su flecha no puede crecer y no aparecen caras infladas nuevas. Es convergente por
 *   construcción y no rehace tangentes ni subdivisión;
 * - un vértice original no se mueve (su punto plano es él mismo).
 *
 * Historia (medida el 6-dic-2026): proteger rehaciendo tangentes (`Manifold.smooth` con lista de aristas, o normales de
 * cara con `smoothByNormals`) creaba caras infladas nuevas en el borde de cada región protegida (663 → 671 → 78 caras en
 * un modelo real) y los modelos orgánicos reales terminaban siempre en `DETAIL_OVERSHOOT`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import type { RawMesh } from './detailEdges';
import type { FaceGroups } from './detailGuard';

/** Canal de propiedades (después de la posición) donde va la posición plana. */
const FLAT_CHANNEL = 3;
/** Propiedades por vértice con la posición plana: xyz + xyz plano. */
export const FLAT_NUM_PROP = FLAT_CHANNEL + 3;

/** Malla refinada: posiciones curvas compactas (xyz) y `faceID` de cada triángulo. */
export interface RefinedMesh extends RawMesh {
  faceID: Uint32Array;
}

/**
 * Copia de `solid` con su posición repetida como propiedad (canales 3–5 de la malla). `setProperties` cuenta las
 * propiedades sin la posición: sus 3 primeras son los canales 3–5. Quien llama libera el resultado.
 */
export function withFlatPositions(solid: Manifold): Manifold {
  return solid.setProperties(FLAT_NUM_PROP - FLAT_CHANNEL, (prop, pos) => {
    prop[0] = pos[0];
    prop[1] = pos[1];
    prop[2] = pos[2];
  });
}

/** Separa una malla refinada con `FLAT_NUM_PROP` propiedades en posiciones curvas y planas (xyz compactas). */
export function splitFlatPositions(vertProperties: Float32Array, numProp: number): { curved: Float32Array; flat: Float32Array } {
  const n = vertProperties.length / numProp;
  const curved = new Float32Array(n * 3), flat = new Float32Array(n * 3);
  const src = numProp >= FLAT_NUM_PROP ? FLAT_CHANNEL : 0;
  for (let v = 0; v < n; v++) {
    for (let k = 0; k < 3; k++) {
      curved[v * 3 + k] = vertProperties[v * numProp + k];
      flat[v * 3 + k] = vertProperties[v * numProp + src + k];
    }
  }
  return { curved, flat };
}

/**
 * Posiciones (xyz compactas) de `refined` con las caras de los grupos marcados en `marked` aplanadas: todo vértice que
 * toca un triángulo de una cara marcada toma su posición plana, y también sus copias (`merge`: vértices de propiedades
 * de una misma posición), para que no queden dos posiciones en un mismo punto. No modifica `refined` ni `flat`.
 */
export function flattenProtected(
  refined: RefinedMesh,
  flat: Float32Array,
  groups: FaceGroups,
  marked: Uint8Array,
  merge?: { from: Uint32Array; to: Uint32Array },
): Float32Array {
  const I = refined.triVerts;
  const touched = new Uint8Array(refined.vertProperties.length / 3);
  for (let t = 0; t < I.length / 3; t++) {
    const g = groups.byFaceId.get(refined.faceID[t]);
    if (g !== undefined && marked[g]) touched[I[t * 3]] = touched[I[t * 3 + 1]] = touched[I[t * 3 + 2]] = 1;
  }
  if (merge) {
    for (let i = 0; i < merge.from.length; i++) touched[merge.to[i]] ||= touched[merge.from[i]];
    for (let i = 0; i < merge.from.length; i++) touched[merge.from[i]] = touched[merge.to[i]];
  }
  const out = refined.vertProperties.slice();
  for (let v = 0; v < touched.length; v++) {
    if (!touched[v]) continue;
    for (let k = 0; k < 3; k++) out[v * 3 + k] = flat[v * 3 + k];
  }
  return out;
}
