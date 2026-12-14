/**
 * @file src/engine/repair/repairHoles.ts
 * @description Cierre de agujeros de Reparar: cada bucle de borde que no supera `maxHoleMm` se cose si es una grieta sin
 * área (`holeStitch.ts`) o, si no, se tapa triangulando el bucle (`holeFill.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { triangulateLoop } from './holeFill';
import { stitchCrack, type LazyVertexTriangles } from './holeStitch';
import { extentOf, type MeshHole } from './meshDiagnose';
import { boundaryLoops } from './meshShells';
import { buildEdgeTable, heFrom, heTo } from './meshTopology';
import type { RepairWork } from './repairShells';

/** Rondas de `fillHoles`: un bucle que comparte un vértice con una grieta cosida en la misma ronda espera a la siguiente. */
const MAX_ROUNDS = 8;

/**
 * Cierra los bucles de borde que no superan `maxHoleMm`. `crackTolMm`: cuánto puede apartarse de la recta un vértice de
 * una grieta sin área (`coincidentFaceMm`). Un bucle que comparte un vértice con una grieta ya cosida en la misma ronda
 * (la costura pudo fundir ese vértice) se cierra en una ronda siguiente, con los bordes recalculados; si tras
 * `MAX_ROUNDS` rondas aún queda alguno, se informa en `unfilled`. `cappedSizesMm`: el tamaño de cada bucle tapado
 * triangulando (no las grietas cosidas).
 */
export function fillHoles(
  w: RepairWork,
  maxHoleMm: number,
  crackTolMm: number,
): { filled: number; added: number; stitched: number; cappedSizesMm: number[]; unfilled: MeshHole[] } {
  const total = { filled: 0, added: 0, stitched: 0, cappedSizesMm: [] as number[], unfilled: [] as MeshHole[] };
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const r = fillRound(w, maxHoleMm, crackTolMm, round === MAX_ROUNDS - 1);
    total.filled += r.filled;
    total.added += r.added;
    total.stitched += r.stitched;
    total.cappedSizesMm.push(...r.cappedSizesMm);
    total.unfilled = r.unfilled;
    if (r.deferred === 0) break;
  }
  return total;
}

/** Una ronda de `fillHoles`. Con `last`, los bucles que esperarían se informan en `unfilled`. */
function fillRound(w: RepairWork, maxHoleMm: number, crackTolMm: number, last: boolean) {
  const edges = buildEdgeTable(w.tris);
  const loops = boundaryLoops(w.tris, edges);
  let filled = 0;
  let added = 0;
  let stitched = 0;
  const cappedSizesMm: number[] = [];
  const unfilled: MeshHole[] = [];
  const touched = new Set<number>();
  let deferred = 0;
  const boundaryHe = new Map<string, number>();
  for (let e = 0; e < edges.numEdges; e++) {
    if (edges.count[e] !== 1) continue;
    const h = edges.he0[e];
    boundaryHe.set(`${heFrom(w.tris, h)},${heTo(w.tris, h)}`, h);
  }
  const vt: LazyVertexTriangles = { index: null };
  const addVertex = (x: number, y: number, z: number) => {
    w.p.push(x, y, z);
    return w.p.length / 3 - 1;
  };
  for (const loop of loops) {
    const ext = extentOf(w.p, loop.vertices);
    if (!loop.closed || ext.size > maxHoleMm || loop.vertices.length < 3) {
      unfilled.push({ vertices: loop.vertices.length, perimeterMm: 0, sizeMm: ext.size, center: ext.center });
      continue;
    }
    if (touched.size > 0 && loop.vertices.some((v) => touched.has(v))) {
      deferred++;
      if (last) unfilled.push({ vertices: loop.vertices.length, perimeterMm: 0, sizeMm: ext.size, center: ext.center });
      continue;
    }
    // Grieta sin área: se cose (la tapa solo podría tener área cero).
    const sewn = stitchCrack(w, loop.vertices, crackTolMm, boundaryHe, vt);
    if (sewn >= 0) {
      for (const v of loop.vertices) touched.add(v);
      filled++;
      stitched++;
      added += sewn;
      continue;
    }
    // La tapa recorre el borde al revés que las caras vecinas.
    const cap = triangulateLoop(w.p, [...loop.vertices].reverse(), addVertex);
    for (let i = 0; i < cap.length; i += 3) {
      for (let c = 0; c < 3; c++) vt.index?.add(cap[i + c], w.src.length);
      w.tris.push(cap[i], cap[i + 1], cap[i + 2]);
      w.src.push(w.src[loop.triangle]);
    }
    filled++;
    added += cap.length / 3;
    cappedSizesMm.push(ext.size);
  }
  return { filled, added, stitched, cappedSizesMm, unfilled, deferred };
}
