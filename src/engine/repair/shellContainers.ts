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
import { NESTING_DEFAULTS, type NestingOptions } from './nestingDefaults';
import { boxContainerCandidates } from './shellBoxIndex';
import { ShellRayIndex } from './shellRayIndex';

/** Puntos de prueba por cáscara: centros de triángulos repartidos por toda ella. */
const NESTING_PROBES = 8;
/** Rayos por punto (mayoría de tres, como `pointInsideShell`). */
const RAYS_PER_PROBE = 3;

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

/**
 * Qué cáscaras cerradas contienen a cada cáscara cerrada. Una cáscara está dentro de otra solo si su caja cabe en la de
 * la otra Y los `NESTING_PROBES` centros de triángulo repartidos por ella dan «dentro» todos (cada uno por mayoría de
 * tres rayos oblicuos, `pointInsideShell`, el mismo criterio que usan Dividir y Separar). Dos partes cerradas que se
 * cruzan no se toman por cavidad una de la otra aunque un punto de una caiga dentro de la otra. Los puntos se toman por
 * posición en la lista de triángulos de la cáscara, así que cuáles salen depende del orden; lo que no depende de él es
 * el resultado mientras la cáscara esté entera dentro (los ocho dan «dentro») o asome lo bastante como para que algún
 * punto caiga fuera.
 *
 * Tope (`nestingDefaults.ts`): las cajas descartan casi todos los pares con una grilla (`shellBoxIndex.ts`); las cáscaras
 * con candidatas se prueban de la más barata a la más cara (cota de su trabajo; empate por caja), descontando el trabajo
 * real. Cuando se agota, la que estaba en prueba y todas las siguientes quedan sin decidir. Un contenedor que van a usar
 * dos o más cáscaras se prueba con rayos acelerados (`shellRayIndex.ts`, mismo resultado que `pointInsideShell`); uno
 * que usa una sola, sin índice (armarlo cuesta más que las 24 consultas). Una sin candidatas está decidida: no está
 * dentro de nada.
 */
export function shellContainers(
  p: ArrayLike<number>,
  tris: ArrayLike<number>,
  shell: Int32Array,
  count: number,
  closedShell: boolean[],
  options: NestingOptions = {},
): ShellNesting {
  const limits = { ...NESTING_DEFAULTS, ...options };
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
  const budget = Math.max(limits.workBudget, limits.workPerTriangle * triangles);
  const containers = Array.from({ length: count }, () => [] as number[]);
  const undecided = new Array<boolean>(count).fill(false);
  if (count < 2) return { containers, boxes, undecided };
  const closedIds: number[] = [];
  for (let s = 0; s < count; s++) if (closedShell[s]) closedIds.push(s);
  // Filtro de cajas con grilla (`shellBoxIndex.ts`): casi lineal, no todas contra todas.
  const candidates = boxContainerCandidates(boxes, closedIds);
  const cost = new Float64Array(count);
  for (const s of closedIds) for (const o of candidates[s]) cost[s] += NESTING_PROBES * RAYS_PER_PROBE * triCount[o];
  const probed = closedIds.filter((s) => candidates[s].length > 0);
  if (probed.length === 0) return { containers, boxes, undecided };
  const byBox = (a: number, b: number) => boxes[a].min[0] - boxes[b].min[0] || boxes[a].min[1] - boxes[b].min[1] || boxes[a].min[2] - boxes[b].min[2] || a - b;
  probed.sort((a, b) => cost[a] - cost[b] || byBox(a, b));
  // Índices de los triángulos de las cáscaras que se prueban (para repartir sus puntos) y vértices de los de sus
  // candidatas (para los rayos); las demás no se arman.
  const isProbed = new Array<boolean>(count).fill(false);
  const users = new Int32Array(count);
  for (const s of probed) {
    isProbed[s] = true;
    for (const o of candidates[s]) users[o]++;
  }
  const triIds = Array.from({ length: count }, (_, s) => new Int32Array(isProbed[s] ? triCount[s] : 0));
  const shellTris = Array.from({ length: count }, (_, s) => new Uint32Array(users[s] > 0 ? triCount[s] * 3 : 0));
  const fill = new Int32Array(count);
  for (let t = 0; t < shell.length; t++) {
    const s = shell[t];
    if (s < 0 || !(isProbed[s] || users[s] > 0)) continue;
    const i = fill[s]++;
    if (isProbed[s]) triIds[s][i] = t;
    if (users[s] > 0) {
      const out = shellTris[s];
      out[i * 3] = tris[t * 3];
      out[i * 3 + 1] = tris[t * 3 + 1];
      out[i * 3 + 2] = tris[t * 3 + 2];
    }
  }
  let left = budget;
  const indexes = new Map<number, ShellRayIndex>();
  const inside = (o: number, probe: number[]): boolean => {
    if (users[o] < 2) {
      left -= RAYS_PER_PROBE * triCount[o];
      return pointInsideShell(p, 3, shellTris[o], probe);
    }
    let index = indexes.get(o);
    if (!index) {
      indexes.set(o, (index = new ShellRayIndex(p, 3, shellTris[o])));
      left -= index.buildWork;
    }
    const r = index.inside(probe);
    left -= r.tests;
    return r.inside;
  };
  for (const s of probed) {
    let list = candidates[s];
    const ids = triIds[s];
    let exhausted = left <= 0;
    for (let k = 0; k < NESTING_PROBES && list.length > 0 && ids.length > 0 && !exhausted; k++) {
      const t = ids[Math.floor(((k + 0.5) * ids.length) / NESTING_PROBES)];
      const a = tris[t * 3] * 3;
      const b = tris[t * 3 + 1] * 3;
      const c = tris[t * 3 + 2] * 3;
      const probe = [0, 1, 2].map((q) => (p[a + q] + p[b + q] + p[c + q]) / 3);
      list = list.filter((o) => inside(o, probe));
      // Se agotó antes de terminar con esta cáscara: queda sin decidir (lo ya gastado no se devuelve)
      if (left < 0 && k < NESTING_PROBES - 1 && list.length > 0) exhausted = true;
    }
    if (exhausted) undecided[s] = true;
    else containers[s] = list;
  }
  return { containers, boxes, undecided };
}
