/**
 * @file src/engine/repair/repairShells.ts
 * @description Último paso de Reparar: quita los restos que no se pueden imprimir (partes de menos de 4 triángulos,
 * partes sin volumen y partes diminutas que quedaron abiertas; las diminutas cerradas solo con `removeTiny`) y orienta
 * cada parte cerrada hacia fuera (o hacia dentro si es cavidad). «Sin volumen» es un volumen menor que el piso de
 * `minShellVolume`: una milmillonésima del cubo del lado mayor de la parte más grande (el de un cubo de la milésima parte
 * de ese lado), así que con un modelo de 1 000 mm se quita un cubo cerrado suelto de 0,5 mm. En una parte abierta el
 * volumen se mide respecto del centro de su caja, así no depende de dónde esté: una lámina plana da 0 y una caja sin
 * tapa, su volumen real. También el estado de trabajo compartido de la reparación, con el id de agujero de cada
 * triángulo de tapa o de costura (`holeLedger.ts`).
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

/**
 * Estado de trabajo: posiciones crecientes, triángulos y triángulo original de cada uno. `hole`, si está, es paralelo a
 * `src`: el id del agujero cuya tapa o costura agregó el triángulo (`holeLedger.ts`), o `NO_HOLE`; todo lo que agrega o
 * quita triángulos lo mantiene.
 */
export interface RepairWork {
  p: number[];
  tris: number[];
  src: number[];
  hole?: number[];
}

/**
 * Volumen de cada parte para el piso de «sin volumen»: el de `vol` en las cerradas (no depende del origen) y, en las
 * abiertas, el medido con el centro de su caja como origen, para que el trato no dependa de dónde esté la parte.
 */
function openVolumesAboutCenter(
  w: RepairWork,
  shell: ArrayLike<number>,
  open: readonly boolean[],
  centers: readonly number[][],
  vol: ArrayLike<number>,
): number[] {
  const out = Array.from(vol);
  for (let s = 0; s < out.length; s++) if (open[s]) out[s] = 0;
  const p = w.p;
  for (let t = 0; t < w.src.length; t++) {
    const s = shell[t];
    if (!open[s]) continue;
    const c = centers[s];
    const [a, b, d] = [w.tris[t * 3] * 3, w.tris[t * 3 + 1] * 3, w.tris[t * 3 + 2] * 3];
    const ax = p[a] - c[0], ay = p[a + 1] - c[1], az = p[a + 2] - c[2];
    const bx = p[b] - c[0], by = p[b + 1] - c[1], bz = p[b + 2] - c[2];
    const dx = p[d] - c[0], dy = p[d + 1] - c[1], dz = p[d + 2] - c[2];
    out[s] += (ax * (by * dz - bz * dy) - ay * (bx * dz - bz * dx) + az * (bx * dy - by * dx)) / 6;
  }
  return out;
}

/** Quita los triángulos marcados en `drop` (también de `hole`, si está). */
export function compactWork(w: RepairWork, drop: Uint8Array): void {
  const tris: number[] = [];
  const src: number[] = [];
  const hole: number[] | undefined = w.hole ? [] : undefined;
  for (let t = 0; t < w.src.length; t++) {
    if (drop[t]) continue;
    tris.push(w.tris[t * 3], w.tris[t * 3 + 1], w.tris[t * 3 + 2]);
    src.push(w.src[t]);
    hole?.push(w.hole![t]);
  }
  w.tris = tris;
  w.src = src;
  if (hole) w.hole = hole;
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
  const boxes = verts.map((v) => extentOf(w.p, v));
  const sizes = boxes.map((b) => b.size);
  const tiny = tinyShellFlags(sizes);
  const vol = shellVolumes(w.p, w.tris, shell, count);
  // El volumen con signo de una parte abierta depende del origen: se mide respecto del centro de su caja.
  const restVol = openVolumesAboutCenter(w, shell, open, boxes.map((b) => b.center), vol);
  const minVol = minShellVolume(sizes.reduce((a, b) => Math.max(a, b), 0));
  const remove = new Array<boolean>(count).fill(false);
  let removed = 0;
  let removedTiny = 0;
  if (count > 1) {
    for (let s = 0; s < count; s++) {
      const leftover = tri[s] < 4 || Math.abs(restVol[s]) < minVol || (tiny[s] && open[s]);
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
