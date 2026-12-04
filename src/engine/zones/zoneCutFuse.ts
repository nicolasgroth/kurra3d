/**
 * @file src/engine/zones/zoneCutFuse.ts
 * @description Comprobación de que el resto de un corte por zonas quedó fundido (`zoneCutExecute.ts`). El resto es la
 * otra mitad del corte unida (`Manifold.add`) a los cuerpos del lado de la hoja que no son de la pieza; se tocan solo
 * por tapas del mismo `splitByPlane`. Si el plano pasa justo por vértices de la malla (un plano ajustado a una frontera
 * que sigue un anillo de vértices, como la pierna del muñeco), cada mitad arma su tapa con vértices distintos y `add`
 * puede dejarlas pegadas por caras coincidentes y opuestas sin fundirlas: Manifold da `NoError`, pero la malla trae
 * vértices repetidos y, al exportarla y soldarla, aristas sin pareja. `unfusedAtPlane` reconoce ese resultado (aristas
 * sobre el plano sin pareja al soldar sus vértices por posición exacta); entonces el corte se repite con el plano corrido
 * `ZONE_CUT_NUDGE_MM` hacia la pieza (`nudgedPlane`), que ya no pasa por vértices y deja tapas idénticas que `add` funde.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import type { Plane } from './zoneLinalg';

/**
 * Corrimiento (mm) del plano al repetir un corte cuyas tapas no se fundieron: muy por encima de la tolerancia de
 * Manifold (~1e-5 mm) y de la soldadura del cierre (1e-4 mm), para no dejar aristas que se colapsen; invisible al
 * imprimir.
 */
export const ZONE_CUT_NUDGE_MM = 1e-3;

/** Distancia (mm) al plano bajo la cual un vértice está sobre él (la de la soldadura del cierre). */
const ON_PLANE_MM = 1e-4;

/**
 * La unión no fundió las tapas: soldando por posición exacta los vértices de `m` sobre `plane`, alguna arista sobre el
 * plano queda sin su gemela opuesta o repetida (las caras coincidentes y opuestas repiten las aristas de su borde). Un
 * vértice compartido por dos hojas (pellizco) no cuenta: sus aristas siguen con pareja.
 */
export function unfusedAtPlane(m: Manifold, plane: Plane): boolean {
  const g = m.getMesh();
  const P = g.vertProperties;
  const T = g.triVerts;
  const [nx, ny, nz] = plane.normal;
  // Vértice soldado (por posición exacta) de cada vértice sobre el plano; −1 fuera del plano.
  const welded = new Int32Array(g.numVert).fill(-1);
  const ids = new Map<string, number>();
  for (let v = 0, i = 0; v < g.numVert; v++, i += g.numProp) {
    if (Math.abs(nx * P[i] + ny * P[i + 1] + nz * P[i + 2] - plane.offset) > ON_PLANE_MM) continue;
    const key = `${P[i]},${P[i + 1]},${P[i + 2]}`;
    let id = ids.get(key);
    if (id === undefined) ids.set(key, (id = ids.size));
    welded[v] = id;
  }
  const count = new Map<string, number>();
  for (let i = 0; i < T.length; i += 3) {
    for (let c = 0; c < 3; c++) {
      const a = welded[T[i + c]], b = welded[T[i + ((c + 1) % 3)]];
      if (a < 0 || b < 0 || a === b) continue;
      const key = `${a}|${b}`;
      count.set(key, (count.get(key) ?? 0) + 1);
    }
  }
  for (const [key, n] of count) {
    const [a, b] = key.split('|');
    if (n !== 1 || count.get(`${b}|${a}`) !== 1) return true;
  }
  return false;
}

/** El plano corrido `ZONE_CUT_NUDGE_MM` hacia el lado `side` (el de la pieza). */
export function nudgedPlane(plane: Plane, side: 1 | -1): Plane {
  return { normal: plane.normal, offset: plane.offset + side * ZONE_CUT_NUDGE_MM };
}
