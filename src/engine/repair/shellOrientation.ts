/**
 * @file src/engine/repair/shellOrientation.ts
 * @description Qué cáscaras cerradas da vuelta Reparar (y cuenta el diagnóstico como invertidas). Regla decidida por el
 * autor el 13-dic-2026: se conserva la orientación relativa que trae el archivo entre una parte y las que tiene dentro.
 * Solo se da vuelta una cáscara negativa que queda «en un vacío» (sin contenedor, o con su contenedor inmediato
 * convertido en cavidad), y con ella todo lo que contiene. Así una pieza que viene entera al revés se endereza, el
 * sólido que viene al revés dentro de un hueco se endereza, y una parte positiva nunca se da vuelta por estar dentro de
 * otra (un sólido entero dentro de otro sigue siendo sólido; una cavidad bien orientada sigue siendo cavidad).
 * Una cáscara negativa sin contenedor cerrado cuya caja cabe en la de una cáscara abierta no se juzga: puede ser la
 * cavidad de una parte con un agujero (el diagnóstico de una malla abierta no la marca como invertida).
 * Una cáscara cuyo anidamiento quedó sin decidir por el tope de trabajo (`shellContainers.ts`), o que está dentro de una
 * así, no se juzga: no se da vuelta ni cuenta como invertida, y se informa como «sin verificar».
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { boxInside } from '../shellNesting';
import type { NestingOptions } from './nestingDefaults';
import { shellContainers } from './shellContainers';

/** Qué se da vuelta y qué quedó sin verificar (por cáscara). */
export interface ShellOrientation {
  flip: boolean[];
  /** Cáscaras cerradas que no se juzgaron porque su anidamiento (o el de una que la contiene) quedó sin decidir. */
  unverified: boolean[];
}

/**
 * Para cada cáscara, si hay que darla vuelta (solo cáscaras cerradas). `closed[s]` dice cuáles se juzgan; `open[s]`,
 * cuáles están abiertas (sus cajas pueden albergar una cavidad que no se juzga). `vol` es el volumen con signo.
 * `nesting`: opciones internas del anidamiento (solo pruebas).
 */
export function shellsToFlip(
  p: ArrayLike<number>,
  tris: ArrayLike<number>,
  shell: Int32Array,
  vol: ArrayLike<number>,
  closed: boolean[],
  open: boolean[],
  nesting?: NestingOptions,
): ShellOrientation {
  const count = closed.length;
  const { containers, boxes, undecided } = shellContainers(p, tris, shell, count, closed, nesting);
  const unverified = closed.map((c, s) => c && (undecided[s] || containers[s].some((o) => undecided[o])));
  // Contenedor inmediato: el más profundo de los que la contienen (con empate, el de menor volumen absoluto).
  const parent = containers.map((list) => {
    let best = -1;
    for (const o of list) {
      if (best < 0 || containers[o].length > containers[best].length
        || (containers[o].length === containers[best].length && Math.abs(vol[o]) < Math.abs(vol[best]))) best = o;
    }
    return best;
  });
  const order = Array.from({ length: count }, (_, s) => s).filter((s) => closed[s]).sort((a, b) => containers[a].length - containers[b].length);
  const flip = new Array<boolean>(count).fill(false);
  const sign = (s: number) => (flip[s] ? -vol[s] : vol[s]);
  const openBoxes = boxes.filter((_, s) => open[s]);
  for (const s of order) {
    if (unverified[s]) continue;
    const par = parent[s];
    // Lo que contiene una cáscara dada vuelta se da vuelta con ella (la familia conserva su orientación relativa)
    if (par >= 0) flip[s] = flip[par];
    const inVoid = par < 0 || sign(par) < 0;
    if (!inVoid || !(sign(s) < 0)) continue;
    if (par < 0 && openBoxes.some((box) => boxInside(boxes[s], box))) continue;
    flip[s] = !flip[s];
  }
  return { flip, unverified };
}
