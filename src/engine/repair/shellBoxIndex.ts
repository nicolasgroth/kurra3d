/**
 * @file src/engine/repair/shellBoxIndex.ts
 * @description Qué cajas de cáscara contienen a cada caja, sin comparar todas contra todas: una grilla 3D uniforme
 * sobre las cajas. Toda caja que contiene a otra contiene su esquina mínima, así que basta mirar la celda de esa
 * esquina (más las cajas demasiado grandes para la grilla, que se revisan siempre). Lo usa el anidamiento de Reparar
 * (`shellContainers.ts`) para el filtro barato antes de los rayos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { boxInside, type ShellBox } from '../shellNesting';

/** Una caja que toca más celdas que esto va a la lista de grandes (se revisa en cada consulta). */
const MAX_CELLS_PER_BOX = 64;
/** Celdas por caja como máximo en toda la grilla. */
const CELLS_PER_BOX = 4;

/**
 * Para cada índice de `ids`, los otros índices de `ids` cuya caja contiene la suya (`boxInside`), en orden
 * ascendente. Devuelve un arreglo indexado como `boxes` (vacío para los índices que no están en `ids`). Costo
 * aproximadamente lineal en la cantidad de cajas cuando las cajas chicas no se apilan unas sobre otras.
 */
export function boxContainerCandidates(boxes: readonly ShellBox[], ids: readonly number[]): number[][] {
  const out = Array.from({ length: boxes.length }, () => [] as number[]);
  const n = ids.length;
  if (n < 2) return out;
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  const sizes = new Float64Array(n);
  ids.forEach((s, i) => {
    const b = boxes[s];
    let size = 0;
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], b.min[k]);
      hi[k] = Math.max(hi[k], b.max[k]);
      size = Math.max(size, b.max[k] - b.min[k]);
    }
    sizes[i] = size;
  });
  const extent = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  sizes.sort();
  // Celda del tamaño de la caja mediana, agrandada hasta que la grilla no pase de CELLS_PER_BOX celdas por caja.
  let h = sizes[n >> 1] > 0 ? sizes[n >> 1] : extent > 0 ? extent / 16 : 1;
  const dimsOf = (c: number) => [0, 1, 2].map((k) => Math.max(1, Math.floor((hi[k] - lo[k]) / c) + 1));
  let dims = dimsOf(h);
  while (dims[0] * dims[1] * dims[2] > CELLS_PER_BOX * n + 64) {
    h *= 1.5;
    dims = dimsOf(h);
  }
  const cellOf = (x: number, k: number) => Math.min(dims[k] - 1, Math.max(0, Math.floor((x - lo[k]) / h)));
  const total = dims[0] * dims[1] * dims[2];
  const large: number[] = [];
  const counts = new Int32Array(total + 1);
  const ranges = ids.map((s) => {
    const b = boxes[s];
    const r = [0, 1, 2].flatMap((k) => [cellOf(b.min[k], k), cellOf(b.max[k], k)]);
    return r;
  });
  const visit = (r: number[], fn: (cell: number) => void) => {
    for (let x = r[0]; x <= r[1]; x++) for (let y = r[2]; y <= r[3]; y++) for (let z = r[4]; z <= r[5]; z++) fn((x * dims[1] + y) * dims[2] + z);
  };
  const isLarge = ranges.map((r) => (r[1] - r[0] + 1) * (r[3] - r[2] + 1) * (r[5] - r[4] + 1) > MAX_CELLS_PER_BOX);
  ids.forEach((s, i) => {
    if (isLarge[i]) large.push(s);
    else visit(ranges[i], (c) => counts[c + 1]++);
  });
  for (let c = 0; c < total; c++) counts[c + 1] += counts[c];
  const items = new Int32Array(counts[total]);
  const fill = counts.slice(0, total);
  ids.forEach((s, i) => {
    if (!isLarge[i]) visit(ranges[i], (c) => (items[fill[c]++] = s));
  });
  for (const s of ids) {
    const b = boxes[s];
    const c = (cellOf(b.min[0], 0) * dims[1] + cellOf(b.min[1], 1)) * dims[2] + cellOf(b.min[2], 2);
    const list = out[s];
    for (let j = counts[c]; j < counts[c + 1]; j++) {
      const o = items[j];
      if (o !== s && boxInside(b, boxes[o])) list.push(o);
    }
    for (const o of large) if (o !== s && boxInside(b, boxes[o])) list.push(o);
    list.sort((a, z) => a - z);
  }
  return out;
}
