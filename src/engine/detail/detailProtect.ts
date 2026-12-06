/**
 * @file src/engine/detail/detailProtect.ts
 * @description Protección por región de «Detallar»: tangentes por normales de vértice (`calculateNormals` con el ángulo
 * de arista viva y `smoothByNormals`, que en una malla sin protección da lo mismo que `smoothOut`) en las que cada
 * esquina de un triángulo protegido lleva la normal de su cara, en un vértice de propiedades propio. Así sus tangentes
 * quedan en su plano (la región no se curva) y su borde es una costura de normales, que Manifold trata como arista viva;
 * el resto de la malla conserva las tangentes de `smoothOut`.
 *
 * Por qué no `Manifold.smooth(malla, aristas)` con lista propia, como proponía el diseño: medido el 6-dic-2026, con la
 * lista vacía la esfera 24×12 queda a 0,088 mm del radio (con `smoothOut`, 0,037); con la caja con chaflán en la misma
 * malla, proteger la caja así sacaba a la esfera del criterio 1. Con las normales, 0,008 en los vértices.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { FaceGroups } from './detailGuard';

/** Primer canal de propiedades (después de la posición) donde van las normales. */
const NORMAL_CHANNEL = 0;

/**
 * Sólido con tangentes en el que los triángulos de los grupos marcados en `protectedGroups` no se curvan. Registra en
 * `own` todo lo que crea (también el resultado); quien llama lo libera.
 */
export function protectedTangents(
  wasm: ManifoldToplevel,
  base: Manifold,
  sharpAngleDeg: number,
  groups: FaceGroups,
  protectedGroups: Uint8Array,
  own: <T extends Manifold>(m: T) => T,
): Manifold {
  const withNormals = own(base.calculateNormals(NORMAL_CHANNEL, sharpAngleDeg));
  const src = withNormals.getMesh();
  const np = src.numProp, nCh = 3 + NORMAL_CHANNEL;
  const T = new Uint32Array(src.triVerts);
  const triCount = T.length / 3;
  const mergeRoot = new Map<number, number>();
  const from = Array.from(src.mergeFromVert ?? []), to = Array.from(src.mergeToVert ?? []);
  for (let i = 0; i < from.length; i++) mergeRoot.set(from[i], to[i]);

  let extra = 0;
  for (let t = 0; t < triCount; t++) {
    const g = groups.byFaceId.get(src.faceID[t]);
    if (g !== undefined && protectedGroups[g]) extra += 3;
  }
  const oldCount = src.vertProperties.length / np;
  const V = new Float32Array((oldCount + extra) * np);
  V.set(src.vertProperties);
  let next = oldCount;
  for (let t = 0; t < triCount; t++) {
    const g = groups.byFaceId.get(src.faceID[t]);
    if (g === undefined || !protectedGroups[g]) continue;
    const a = T[t * 3] * np, b = T[t * 3 + 1] * np, c = T[t * 3 + 2] * np;
    const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2];
    const vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    for (let k = 0; k < 3; k++) {
      const old = T[t * 3 + k];
      V.copyWithin(next * np, old * np, old * np + np);
      V[next * np + nCh] = nx / l;
      V[next * np + nCh + 1] = ny / l;
      V[next * np + nCh + 2] = nz / l;
      from.push(next);
      to.push(mergeRoot.get(old) ?? old);
      T[t * 3 + k] = next++;
    }
  }
  const mesh = new wasm.Mesh({
    numProp: np,
    vertProperties: V,
    triVerts: T,
    mergeFromVert: new Uint32Array(from),
    mergeToVert: new Uint32Array(to),
    runIndex: src.runIndex,
    runOriginalID: src.runOriginalID,
    faceID: src.faceID,
    // La tolerancia de la base (`DETAIL_COPLANAR_TOLERANCE_MM`): con la que Manifold deduce, los cuadriláteros de una
    // esfera corrida del origen dejan de verse coplanares y se curvan peor.
    tolerance: src.tolerance,
  });
  const solid = own(new wasm.Manifold(mesh));
  return own(solid.smoothByNormals(NORMAL_CHANNEL));
}

/** Quita las propiedades (normales) de un sólido refinado: la malla vuelve a tener un vértice por posición. */
export function dropProperties(m: Manifold, own: <T extends Manifold>(x: T) => T): Manifold {
  return own(m.setProperties(0, () => undefined));
}
