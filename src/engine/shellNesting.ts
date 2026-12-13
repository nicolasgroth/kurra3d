/**
 * @file src/engine/shellNesting.ts
 * @description Qué casco encierra a cada cavidad, sin depender del motor de sólidos: un casco de volumen negativo
 * (orientado hacia adentro) pertenece al casco de volumen positivo más chico que contiene de verdad un punto suyo
 * (paridad de cruces de un rayo con su superficie, mayoría en tres direcciones oblicuas; la caja solo descarta
 * candidatos). Un vecino cuya caja también contiene la cavidad no la encierra, y con cascos anidados (un sólido dentro
 * de la cavidad de otro) el más chico que la contiene es el que la rodea de cerca. Lo usan las cavidades de los
 * sólidos de Manifold (`meshCavities.ts`) y la cuenta de cuerpos de una malla importada (`io/meshBodies.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

export type ShellBox = { min: ArrayLike<number>; max: ArrayLike<number> };

/** Si la caja `inner` cabe en la caja `outer` (condición necesaria para que una cáscara esté dentro de otra). */
export const boxInside = (inner: ShellBox, outer: ShellBox): boolean => [0, 1, 2].every((k) => outer.min[k] <= inner.min[k] && inner.max[k] <= outer.max[k]);

/** Direcciones de los rayos: oblicuas, para no rozar aristas ni caras alineadas con los ejes. */
export const NESTING_RAYS: ReadonlyArray<readonly [number, number, number]> = [[0.5377, 0.6213, 0.5702], [-0.6871, 0.2311, 0.6889], [0.3109, -0.7953, 0.5204]];

/** Cruces del rayo `p + t·d` (t > 0) con los triángulos `T` (índices de vértice de `P`, de a `stride`). Möller–Trumbore. */
function crossings(P: ArrayLike<number>, stride: number, T: ArrayLike<number>, p: ArrayLike<number>, d: readonly number[]): number {
  let n = 0;
  for (let i = 0; i < T.length; i += 3) {
    const a = stride * T[i], b = stride * T[i + 1], c = stride * T[i + 2];
    const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
    const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
    const hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x;
    const det = e1x * hx + e1y * hy + e1z * hz;
    if (Math.abs(det) < 1e-15) continue;
    const sx = p[0] - P[a], sy = p[1] - P[a + 1], sz = p[2] - P[a + 2];
    const u = (sx * hx + sy * hy + sz * hz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (v < 0 || u + v > 1) continue;
    if ((e2x * qx + e2y * qy + e2z * qz) / det > 0) n++;
  }
  return n;
}

/** Si el punto `p` está dentro de la superficie cerrada (mayoría de tres rayos con un número impar de cruces). */
export function pointInsideShell(P: ArrayLike<number>, stride: number, T: ArrayLike<number>, p: ArrayLike<number>): boolean {
  return NESTING_RAYS.filter((d) => crossings(P, stride, T, p, d) % 2 === 1).length >= 2;
}

export interface ShellNestingInput {
  /** Volumen con signo de cada casco (negativo = orientado hacia adentro). */
  volumes: readonly number[] | Float64Array;
  boxes: readonly ShellBox[];
  /** Un punto sobre el casco (un vértice suyo). */
  pointOf: (shell: number) => ArrayLike<number>;
  /** Si el casco `shell` contiene el punto. */
  contains: (shell: number, point: ArrayLike<number>) => boolean;
  /** Si el casco de volumen negativo puede ser cavidad (p. ej. solo si cierra). Por defecto, todos. */
  canBeCavity?: (shell: number) => boolean;
  /**
   * Se consulta antes de cada cavidad candidata con el número de cascos positivos que revisará; si devuelve true se
   * deja de clasificar y las cavidades que faltan se llevan a sí mismas (tope de trabajo de quien llama).
   */
  shouldStop?: (positives: number) => boolean;
}

/**
 * Para cada casco, el índice del casco que lo lleva: él mismo si su volumen no es negativo (o no puede ser cavidad), o
 * el de volumen positivo más chico que lo encierra. Una cavidad sin casco que la encierre se lleva a sí misma.
 */
export function enclosingShells({ volumes, boxes, pointOf, contains, canBeCavity, shouldStop }: ShellNestingInput): Int32Array {
  const n = volumes.length;
  const host = Int32Array.from({ length: n }, (_, i) => i);
  const positives: number[] = [];
  for (let i = 0; i < n; i++) if (volumes[i] > 0) positives.push(i);
  for (let h = 0; h < n; h++) {
    if (!(volumes[h] < 0) || (canBeCavity && !canBeCavity(h))) continue;
    if (shouldStop?.(positives.length)) break;
    let point: ArrayLike<number> | null = null;
    let best = -1;
    for (const i of positives) {
      if (!boxInside(boxes[h], boxes[i]) || (best >= 0 && volumes[i] >= volumes[best])) continue;
      point ??= pointOf(h);
      if (contains(i, point)) best = i;
    }
    if (best >= 0) host[h] = best;
  }
  return host;
}
