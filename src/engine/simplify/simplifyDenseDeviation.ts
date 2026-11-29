/**
 * @file src/engine/simplify/simplifyDenseDeviation.ts
 * @description Desviación densa entre la original y el resultado de Simplificar, para verificar el candidato elegido:
 * en ambos sentidos, TODOS los vértices de cada malla más puntos de superficie repartidos por área (cantidad
 * proporcional a los triángulos, entre `surfaceMin` y `surfaceMax` por malla, con una secuencia determinista). La
 * medición muestreada de la búsqueda (25 mil vértices y centroides) subestimaba: frieren a 0,1 mm daba 0,080 y a
 * 200 mil muestras 0,119. Cada consulta corta en cuanto halla un punto más cerca que el máximo ya hallado, así que el
 * máximo es exacto para esos puntos y medir cuesta poco más que la muestra rala.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { Vector3 } from 'three';
import type { MeshBVH } from 'three-mesh-bvh';
import type { MeshData } from '../../types/kura';

/**
 * Verificación densa:
 * - `perTriangle` 2, `surfaceMin` 50 000, `surfaceMax` 200 000 puntos de superficie por malla (además de sus vértices);
 * - `searchMargin` 0,9: la búsqueda (medición rala) apunta al 90 % de la tolerancia para que la densa, que mide más,
 *   quede bajo ella en el primer intento casi siempre;
 * - `adjustRounds` 3: rondas de la búsqueda con la meta ajustada por lo que midió la densa (frieren: la densa daba
 *   1,4–1,8× la rala);
 * - `verifyRetries` 6: niveles que se baja, después de esas rondas, si la densa aún se pasa.
 */
export const SIMPLIFY_DENSE = { perTriangle: 2, surfaceMin: 50_000, surfaceMax: 200_000, searchMargin: 0.9, adjustRounds: 3, verifyRetries: 6 } as const;

export interface DenseDeviation {
  /** Mayor distancia hallada (unidades de las mallas). */
  maxMm: number;
  /** Puntos medidos en total (ambos sentidos). */
  samples: number;
}

/** Máximo de distancia de los vértices y de `surface` puntos por área de `from` a la superficie `to`. */
function denseOneWay(from: MeshData, to: MeshBVH, surface: number, start: number): { max: number; samples: number } {
  const P = from.positions, I = from.indices;
  const p = new Vector3();
  const hit = { point: new Vector3(), distance: 0, faceIndex: 0 };
  let worst = start, samples = 0;
  const probe = () => {
    const h = to.closestPointToPoint(p, hit, worst);
    if (h && h.distance > worst) worst = h.distance;
    samples++;
  };
  for (let v = 0; v < P.length; v += 3) { p.set(P[v], P[v + 1], P[v + 2]); probe(); }
  const tris = I.length / 3;
  const area = new Float64Array(tris);
  let total = 0;
  const e1 = new Vector3(), e2 = new Vector3();
  for (let t = 0; t < tris; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    e1.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]);
    e2.set(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]);
    area[t] = e1.cross(e2).length() / 2;
    total += area[t];
  }
  if (!(total > 0)) return { max: worst, samples };
  // Reparto por área con arrastre del resto (determinista) y puntos baricéntricos de una secuencia R2.
  let carry = 0, seq = 0;
  for (let t = 0; t < tris; t++) {
    carry += (area[t] / total) * surface;
    const n = Math.floor(carry);
    carry -= n;
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    for (let k = 0; k < n; k++, seq++) {
      let r1 = (0.5 + 0.7548776662 * seq) % 1, r2 = (0.5 + 0.5698402910 * seq) % 1;
      if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
      const w = 1 - r1 - r2;
      p.set(w * P[a] + r1 * P[b] + r2 * P[c], w * P[a + 1] + r1 * P[b + 1] + r2 * P[c + 1], w * P[a + 2] + r1 * P[b + 2] + r2 * P[c + 2]);
      probe();
    }
  }
  return { max: worst, samples };
}

/** Puntos de superficie por malla según su cantidad de triángulos. */
export function denseSurfaceSamples(triangles: number): number {
  const D = SIMPLIFY_DENSE;
  return Math.min(D.surfaceMax, Math.max(D.surfaceMin, Math.round(D.perTriangle * triangles)));
}

/** Desviación densa en ambos sentidos entre `a` (con su BVH) y `b` (con el suyo). */
export function denseDeviation(a: MeshData, aBvh: MeshBVH, b: MeshData, bBvh: MeshBVH): DenseDeviation {
  const ab = denseOneWay(a, bBvh, denseSurfaceSamples(a.indices.length / 3), 0);
  const ba = denseOneWay(b, aBvh, denseSurfaceSamples(b.indices.length / 3), ab.max);
  return { maxMm: Math.max(ab.max, ba.max), samples: ab.samples + ba.samples };
}
