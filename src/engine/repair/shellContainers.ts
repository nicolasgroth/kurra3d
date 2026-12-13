/**
 * @file src/engine/repair/shellContainers.ts
 * @description Qué cáscaras cerradas contienen a cada cáscara cerrada de una malla (caja contenida y varios puntos por
 * rayos), con un tope de trabajo de los rayos en vez de un tope de cantidad de cáscaras. Las que no se alcanzan a
 * probar quedan «sin decidir», un estado propio: no es lo mismo que «no está dentro de nada». Base de
 * `shellOrientation.ts` (qué da vuelta Reparar y qué cuenta el diagnóstico como invertido).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { pointInsideShell } from '../shellNesting';

/** Puntos de prueba por cáscara: centros de triángulos repartidos por toda ella. */
const NESTING_PROBES = 8;
/** Rayos por punto (`pointInsideShell`, mayoría de tres). */
const RAYS_PER_PROBE = 3;

/**
 * Tope del trabajo de los rayos por llamada, en pruebas rayo-triángulo: cada punto probado contra una cáscara candidata
 * cuesta `RAYS_PER_PROBE × triángulos de la candidata`. Medido el 13-dic-2026 en el equipo de desarrollo: unas 33 pruebas
 * por microsegundo, así que 40 millones son alrededor de 1,2 s; Reparar llama tres veces (diagnóstico antes, la
 * orientación y el diagnóstico después), y así el peor caso queda bajo 5 s. Alcanza para decidir, por ejemplo, 400 huecos
 * dentro de un cuerpo de 4 000 triángulos o 16 dentro de uno de 100 000. Cien cubos sueltos y un hueco gastan 288.
 *
 * El presupuesto de una malla es el mayor entre `workBudget` y `workPerTriangle × triángulos de la malla`. Con
 * `workPerTriangle = NESTING_PROBES × RAYS_PER_PROBE` (24) siempre alcanza para decidir al menos un par completo, sea
 * cual sea el tamaño del cuerpo: un hueco dentro de un cuerpo de 2 millones de triángulos se decide (como antes del tope
 * por trabajo), y el tiempo sigue acotado en proporción al tamaño de la malla (unos 0,7 µs por triángulo y llamada).
 * Mutable solo para que las pruebas lo achiquen; no se expone en `repair/index.ts`.
 */
export const nestingLimits = { workBudget: 40_000_000, workPerTriangle: NESTING_PROBES * RAYS_PER_PROBE };

/** Caja de una cáscara. */
export interface ShellBoxes {
  min: number[];
  max: number[];
}

/** Resultado del anidamiento. */
export interface ShellNesting {
  /** Índices de las cáscaras cerradas que contienen a cada una (vacío también si quedó sin decidir). */
  containers: number[][];
  /** Caja de cada cáscara (también de las abiertas). */
  boxes: ShellBoxes[];
  /** Cáscaras cerradas con candidatas que no se alcanzaron a probar dentro del tope de trabajo. */
  undecided: boolean[];
}

const fits = (inner: ShellBoxes, outer: ShellBoxes): boolean =>
  outer.min[0] <= inner.min[0] && inner.max[0] <= outer.max[0]
  && outer.min[1] <= inner.min[1] && inner.max[1] <= outer.max[1]
  && outer.min[2] <= inner.min[2] && inner.max[2] <= outer.max[2];

/**
 * Qué cáscaras cerradas contienen a cada cáscara cerrada. Una cáscara está dentro de otra solo si su caja cabe en la de
 * la otra Y los `NESTING_PROBES` centros de triángulo repartidos por ella dan «dentro» todos (cada uno por mayoría de
 * tres rayos oblicuos, `pointInsideShell`, el mismo criterio que usan Dividir y Separar). Dos partes cerradas que se
 * cruzan no se toman por cavidad una de la otra aunque un punto de una caiga dentro de la otra. Los puntos se toman por
 * posición en la lista de triángulos de la cáscara, así que cuáles salen depende del orden; lo que no depende de él es
 * el resultado mientras la cáscara esté entera dentro (los ocho dan «dentro») o asome lo bastante como para que algún
 * punto caiga fuera.
 *
 * Tope: las cajas descartan casi todos los pares (barato); las cáscaras con candidatas se prueban de la más barata a la
 * más cara (cota de su trabajo; empate por caja), y la que ya no cabe en lo que queda del presupuesto (`nestingLimits`)
 * queda sin decidir junto con todas las siguientes. Una sin candidatas está decidida: no está dentro de nada.
 */
export function shellContainers(
  p: ArrayLike<number>,
  tris: ArrayLike<number>,
  shell: Int32Array,
  count: number,
  closedShell: boolean[],
): ShellNesting {
  const boxes: ShellBoxes[] = Array.from({ length: count }, () => ({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }));
  const triCount = new Int32Array(count);
  for (let t = 0; t < shell.length; t++) {
    const s = shell[t];
    if (s < 0) continue;
    triCount[s]++;
    const box = boxes[s];
    for (let c = 0; c < 3; c++) {
      const v = tris[t * 3 + c] * 3;
      for (let k = 0; k < 3; k++) {
        if (p[v + k] < box.min[k]) box.min[k] = p[v + k];
        if (p[v + k] > box.max[k]) box.max[k] = p[v + k];
      }
    }
  }
  let triangles = 0;
  for (let s = 0; s < count; s++) triangles += triCount[s];
  const budget = Math.max(nestingLimits.workBudget, nestingLimits.workPerTriangle * triangles);
  const containers = Array.from({ length: count }, () => [] as number[]);
  const undecided = new Array<boolean>(count).fill(false);
  if (count < 2) return { containers, boxes, undecided };
  const closedIds: number[] = [];
  for (let s = 0; s < count; s++) if (closedShell[s]) closedIds.push(s);
  const candidates = Array.from({ length: count }, () => [] as number[]);
  const cost = new Float64Array(count);
  for (const s of closedIds) {
    for (const o of closedIds) {
      if (o === s || !fits(boxes[s], boxes[o])) continue;
      candidates[s].push(o);
      cost[s] += NESTING_PROBES * RAYS_PER_PROBE * triCount[o];
    }
  }
  const probed = closedIds.filter((s) => candidates[s].length > 0);
  if (probed.length === 0) return { containers, boxes, undecided };
  const byBox = (a: number, b: number) => boxes[a].min[0] - boxes[b].min[0] || boxes[a].min[1] - boxes[b].min[1] || boxes[a].min[2] - boxes[b].min[2] || a - b;
  probed.sort((a, b) => cost[a] - cost[b] || byBox(a, b));
  // Las que caben en el tope; el resto queda sin decidir (con su cota, ya se sabe sin tirar un rayo)
  let left = budget;
  const run: number[] = [];
  for (const s of probed) {
    if (cost[s] > left) undecided[s] = true;
    else {
      run.push(s);
      left -= cost[s];
    }
  }
  if (run.length === 0) return { containers, boxes, undecided };
  // Índices de los triángulos de las cáscaras que se prueban (para repartir sus puntos) y vértices de los de sus
  // candidatas (para los rayos); las demás no se arman.
  const isRun = new Array<boolean>(count).fill(false);
  const container = new Array<boolean>(count).fill(false);
  for (const s of run) {
    isRun[s] = true;
    for (const o of candidates[s]) container[o] = true;
  }
  const triIds = Array.from({ length: count }, (_, s) => new Int32Array(isRun[s] ? triCount[s] : 0));
  const shellTris = Array.from({ length: count }, (_, s) => new Uint32Array(container[s] ? triCount[s] * 3 : 0));
  const fill = new Int32Array(count);
  for (let t = 0; t < shell.length; t++) {
    const s = shell[t];
    if (s < 0 || !(isRun[s] || container[s])) continue;
    const i = fill[s]++;
    if (isRun[s]) triIds[s][i] = t;
    if (container[s]) {
      const out = shellTris[s];
      out[i * 3] = tris[t * 3];
      out[i * 3 + 1] = tris[t * 3 + 1];
      out[i * 3 + 2] = tris[t * 3 + 2];
    }
  }
  for (const s of run) {
    let inside = candidates[s];
    const ids = triIds[s];
    for (let k = 0; k < NESTING_PROBES && inside.length > 0 && ids.length > 0; k++) {
      const t = ids[Math.floor(((k + 0.5) * ids.length) / NESTING_PROBES)];
      const a = tris[t * 3] * 3;
      const b = tris[t * 3 + 1] * 3;
      const c = tris[t * 3 + 2] * 3;
      const probe = [0, 1, 2].map((q) => (p[a + q] + p[b + q] + p[c + q]) / 3);
      inside = inside.filter((o) => pointInsideShell(p, 3, shellTris[o], probe));
    }
    containers[s] = inside;
  }
  return { containers, boxes, undecided };
}
