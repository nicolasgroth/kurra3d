/**
 * @file src/engine/simplify/simplifyDenseDeviation.ts
 * @description Desviación densa entre la original y el resultado de Simplificar, para verificar el candidato elegido:
 * en ambos sentidos, TODOS los vértices y centroides de cada malla más puntos de superficie repartidos por área (cantidad
 * proporcional a los triángulos, entre `surfaceMin` y `surfaceMax` por malla, con una secuencia determinista). La
 * medición muestreada de la búsqueda (25 mil vértices y centroides) subestimaba: frieren a 0,1 mm daba 0,080 y a
 * 200 mil muestras 0,119. Cada consulta corta en cuanto halla un punto más cerca que el máximo ya hallado, así que el
 * máximo es exacto para esos puntos y medir cuesta poco más que la muestra rala. `denseExceeds` decide «¿pasa del
 * límite?» con los mismos puntos y corte en el límite: es lo que usa la búsqueda «Por tolerancia».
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
 * - `startRel` 1/8: «Por tolerancia» parte del nivel de error de tolerancia/8 (lado seguro: la desviación medida
 *   queda 2–4× sobre el error de meshoptimizer) y sube desde ahí.
 */
export const SIMPLIFY_DENSE = { perTriangle: 2, surfaceMin: 50_000, surfaceMax: 200_000, startRel: 1 / 8 } as const;

export interface DenseDeviation {
  /** Mayor distancia hallada (unidades de las mallas). */
  maxMm: number;
  /** Puntos medidos en total (ambos sentidos). */
  samples: number;
}

/**
 * Recorre los vértices y centroides de `from` y `surface` puntos repartidos por área (deterministas); `visit` devuelve true para
 * cortar. Devuelve los puntos visitados.
 */
function forEachDensePoint(from: MeshData, surface: number, visit: (p: Vector3) => boolean): number {
  const P = from.positions, I = from.indices;
  const p = new Vector3();
  let samples = 0;
  for (let v = 0; v < P.length; v += 3) {
    p.set(P[v], P[v + 1], P[v + 2]);
    samples++;
    if (visit(p)) return samples;
  }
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
  // Los centroides de todos los triángulos (los triángulos chicos casi no reciben puntos por área).
  for (let t = 0; t < tris; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
    p.set((P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3);
    samples++;
    if (visit(p)) return samples;
  }
  if (!(total > 0)) return samples;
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
      samples++;
      if (visit(p)) return samples;
    }
  }
  return samples;
}

/** Máximo de distancia de los vértices y de `surface` puntos por área de `from` a la superficie `to`. */
function denseOneWay(from: MeshData, to: MeshBVH, surface: number, start: number): { max: number; samples: number } {
  const hit = { point: new Vector3(), distance: 0, faceIndex: 0 };
  let worst = start;
  const samples = forEachDensePoint(from, surface, (p) => {
    const h = to.closestPointToPoint(p, hit, worst);
    if (h && h.distance > worst) worst = h.distance;
    return false;
  });
  return { max: worst, samples };
}

/** true si algún punto denso de `from` queda a más de `limit` de `to` (corta en el primero). */
function exceedsOneWay(from: MeshData, to: MeshBVH, surface: number, limit: number): boolean {
  const hit = { point: new Vector3(), distance: 0, faceIndex: 0 };
  let over = false;
  forEachDensePoint(from, surface, (p) => {
    const h = to.closestPointToPoint(p, hit, limit);
    over = h !== null && h.distance > limit;
    return over;
  });
  return over;
}

/**
 * ¿La desviación densa entre `a` y `b` pasa de `limit`? Mismos puntos que `denseDeviation`, pero cada consulta corta
 * apenas halla la superficie dentro del límite y todo termina en el primer punto que lo pasa: decide «sí / no» por
 * poco más de lo que cuesta la muestra rala.
 */
export function denseExceeds(a: MeshData, aBvh: MeshBVH, b: MeshData, bBvh: MeshBVH, limit: number): boolean {
  return exceedsOneWay(b, aBvh, denseSurfaceSamples(b.indices.length / 3), limit)
    || exceedsOneWay(a, bBvh, denseSurfaceSamples(a.indices.length / 3), limit);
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
