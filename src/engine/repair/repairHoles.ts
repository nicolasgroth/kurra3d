/**
 * @file src/engine/repair/repairHoles.ts
 * @description Cierre de agujeros de Reparar: cada bucle de borde que no supera `maxHoleMm` se cose si es una grieta sin
 * área (`holeStitch.ts`) o, si no, se tapa triangulando el bucle (`holeFill.ts`). Cada tapa y costura se registra con sus
 * triángulos en `holeLedger.ts`, para que el informe cuente al final solo lo que queda.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { triangulateLoop } from './holeFill';
import { HoleLedger, NO_HOLE } from './holeLedger';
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
 * triangulando (no las grietas cosidas). Los conteos devueltos son de lo hecho en esta llamada, aunque después se quite;
 * con `ledger` (y `w.hole`), cada tapa y costura queda registrada y sus triángulos marcados para contar al final solo lo que
 * quedó (`holeLedger.ts`).
 */
export function fillHoles(
  w: RepairWork,
  maxHoleMm: number,
  crackTolMm: number,
  ledger?: HoleLedger,
): { filled: number; added: number; stitched: number; cappedSizesMm: number[]; unfilled: MeshHole[] } {
  const total = { filled: 0, added: 0, stitched: 0, cappedSizesMm: [] as number[], unfilled: [] as MeshHole[] };
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const r = fillRound(w, maxHoleMm, crackTolMm, round === MAX_ROUNDS - 1, ledger);
    total.filled += r.filled;
    total.added += r.added;
    total.stitched += r.stitched;
    total.cappedSizesMm.push(...r.cappedSizesMm);
    total.unfilled = r.unfilled;
    if (r.deferred === 0) break;
  }
  return total;
}

/** Marca con `id` los triángulos recién agregados (los que faltan en `w.hole` para igualar a `w.src`). */
function tagAdded(w: RepairWork, id: number): void {
  const hole = w.hole;
  if (!hole) return;
  while (hole.length < w.src.length) hole.push(id);
}

/** Ids de agujero de los triángulos de borde del bucle (`NO_HOLE` en los originales). */
function borderHoles(w: RepairWork, loop: readonly number[], boundaryHe: ReadonlyMap<string, number>): number[] {
  const hole = w.hole;
  if (!hole) return [];
  return loop.map((u, i) => {
    const h = boundaryHe.get(`${u},${loop[(i + 1) % loop.length]}`);
    return h === undefined ? NO_HOLE : hole[(h / 3) | 0];
  });
}

/** Una ronda de `fillHoles`. Con `last`, los bucles que esperarían se informan en `unfilled`. */
function fillRound(w: RepairWork, maxHoleMm: number, crackTolMm: number, last: boolean, ledger?: HoleLedger) {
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
      tagAdded(w, ledger ? ledger.openStitch(loop.vertices) : NO_HOLE);
      for (const v of loop.vertices) touched.add(v);
      filled++;
      stitched++;
      added += sewn;
      continue;
    }
    // Una tapa junto a lo que queda de otra (se quitaron triángulos de ella) es el mismo agujero.
    const id = ledger ? ledger.openCap(ext.size, borderHoles(w, loop.vertices, boundaryHe)) : NO_HOLE;
    // La tapa recorre el borde al revés que las caras vecinas.
    const cap = triangulateLoop(w.p, [...loop.vertices].reverse(), addVertex);
    for (let i = 0; i < cap.length; i += 3) {
      for (let c = 0; c < 3; c++) vt.index?.add(cap[i + c], w.src.length);
      w.tris.push(cap[i], cap[i + 1], cap[i + 2]);
      w.src.push(w.src[loop.triangle]);
    }
    tagAdded(w, id);
    filled++;
    added += cap.length / 3;
    cappedSizesMm.push(ext.size);
  }
  return { filled, added, stitched, cappedSizesMm, unfilled, deferred };
}
