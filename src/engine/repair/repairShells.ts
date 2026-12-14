/**
 * @file src/engine/repair/repairShells.ts
 * @description Último paso de Reparar: quita los restos que no se pueden imprimir (partes de menos de 4 triángulos,
 * partes sin volumen y partes diminutas que quedaron abiertas; las diminutas cerradas solo con `removeTiny`) y orienta
 * cada parte cerrada hacia fuera (o hacia dentro si es cavidad). «Sin volumen» es un volumen menor que el piso de
 * `minShellVolume`: una milmillonésima del cubo del lado mayor de la parte más grande (el de un cubo de la milésima parte
 * de ese lado), así que con un modelo de 1 000 mm se quita un cubo cerrado suelto de 0,5 mm. También el estado de trabajo compartido de la reparación.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { extentOf } from './meshDiagnose';
import { labelShells, shellVolumes } from './meshShells';
import { buildEdgeTable } from './meshTopology';
import type { NestingOptions } from './nestingDefaults';
import { minShellVolume, tinyShellFlags } from './repairScale';
import { shellsToFlip } from './shellOrientation';

/** Estado de trabajo: posiciones crecientes, triángulos y triángulo original de cada uno. */
export interface RepairWork {
  p: number[];
  tris: number[];
  src: number[];
}

/** Quita los triángulos marcados en `drop`. */
export function compactWork(w: RepairWork, drop: Uint8Array): void {
  const tris: number[] = [];
  const src: number[] = [];
  for (let t = 0; t < w.src.length; t++) {
    if (drop[t]) continue;
    tris.push(w.tris[t * 3], w.tris[t * 3 + 1], w.tris[t * 3 + 2]);
    src.push(w.src[t]);
  }
  w.tris = tris;
  w.src = src;
}

/**
 * Quita restos (ver cabecera) y orienta cada parte cerrada hacia fuera (cavidades hacia dentro). `removed` cuenta todas
 * las partes quitadas; `removedTiny`, las diminutas cerradas que se quitaron solo por `removeTiny`.
 */
export function finishShells(
  w: RepairWork,
  removeTiny: boolean,
  nesting?: NestingOptions,
): { removed: number; removedTiny: number; reoriented: number; unverified: number } {
  const edges = buildEdgeTable(w.tris);
  const { shell, count } = labelShells(w.tris, edges);
  const nT = w.src.length;
  const open = new Array<boolean>(count).fill(false);
  const tri = new Int32Array(count);
  const verts = Array.from({ length: count }, () => new Set<number>());
  for (let t = 0; t < nT; t++) {
    const s = shell[t];
    tri[s]++;
    for (let c = 0; c < 3; c++) {
      verts[s].add(w.tris[t * 3 + c]);
      if (edges.count[edges.edgeOfHe[t * 3 + c]] !== 2) open[s] = true;
    }
  }
  const sizes = verts.map((v) => extentOf(w.p, v).size);
  const tiny = tinyShellFlags(sizes);
  const vol = shellVolumes(w.p, w.tris, shell, count);
  const minVol = minShellVolume(sizes.reduce((a, b) => Math.max(a, b), 0));
  const remove = new Array<boolean>(count).fill(false);
  let removed = 0;
  let removedTiny = 0;
  if (count > 1) {
    for (let s = 0; s < count; s++) {
      const leftover = tri[s] < 4 || Math.abs(vol[s]) < minVol || (tiny[s] && open[s]);
      if (leftover || (tiny[s] && removeTiny)) {
        remove[s] = true;
        removed++;
        if (!leftover) removedTiny++;
      }
    }
  }
  const closed = open.map((o, s) => !o && !remove[s]);
  // Qué partes se dan vuelta: `shellOrientation.ts` (la misma regla que cuenta el diagnóstico)
  const orientation = shellsToFlip(w.p, w.tris, shell, vol, closed, open.map((o, s) => o && !remove[s]), nesting);
  const invert = orientation.flip;
  const reoriented = invert.filter(Boolean).length;
  const unverified = orientation.unverified.filter(Boolean).length;
  const drop = new Uint8Array(nT);
  for (let t = 0; t < nT; t++) {
    const s = shell[t];
    if (remove[s]) drop[t] = 1;
    else if (invert[s]) {
      const b = w.tris[t * 3 + 1];
      w.tris[t * 3 + 1] = w.tris[t * 3 + 2];
      w.tris[t * 3 + 2] = b;
    }
  }
  if (removed > 0) compactWork(w, drop);
  return { removed, removedTiny, reoriented, unverified };
}
