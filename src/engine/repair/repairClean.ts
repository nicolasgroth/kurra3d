/**
 * @file src/engine/repair/repairClean.ts
 * @description Reparar sobre una malla que el diagnóstico da por limpia (cerrada, sin aristas con más de dos caras, sin
 * degeneradas ni duplicadas, sin partes al revés ni sin verificar): no se suelda ni se separa nada. Se devuelve la misma
 * malla, o, con `removeTinyShells`, la malla sin sus partes diminutas (regla única de `repairScale.ts`, medida sobre las
 * mismas partes que cuenta el diagnóstico); los demás triángulos y sus vértices quedan idénticos, en el mismo orden.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';
import { EngineError } from '../engineErrors';
import { weldedTriangles } from './boundaryEdges';
import { diagnoseMesh, diagnosisSummary, extentOf, type MeshDiagnosis } from './meshDiagnose';
import { labelShells, shellVolumes } from './meshShells';
import { buildEdgeTable, CLOSURE_WELD_MM } from './meshTopology';
import type { MeshRepairReport } from './meshRepair';
import type { NestingOptions } from './nestingDefaults';
import { minShellVolume, tinyShellFlags } from './repairScale';

/**
 * Triángulos a quitar (`1`) de una malla limpia, con las partes que cuenta `diagnoseMesh`: los restos que Reparar quita
 * siempre (`repairShells.ts`: menos de 4 triángulos o volumen bajo el piso; en una malla limpia todas las partes están
 * cerradas) y, con `removeTiny`, las partes diminutas.
 */
function cleanShellDrops(mesh: Pick<MeshData, 'positions' | 'indices'>, removeTiny: boolean): { drop: Uint8Array; removed: number; removedTiny: number } {
  const { tris, skip, first, unique } = weldedTriangles(mesh.positions, mesh.indices, CLOSURE_WELD_MM);
  const p = new Float64Array(unique * 3);
  for (let u = 0; u < unique; u++) for (let k = 0; k < 3; k++) p[u * 3 + k] = mesh.positions[first[u] * 3 + k];
  const { shell, count } = labelShells(tris, buildEdgeTable(tris, skip), skip);
  const nT = Math.floor(mesh.indices.length / 3);
  const drop = new Uint8Array(nT);
  if (count < 2) return { drop, removed: 0, removedTiny: 0 };
  const verts = Array.from({ length: count }, () => new Set<number>());
  const triCount = new Int32Array(count);
  for (let t = 0; t < nT; t++) {
    if (shell[t] < 0) continue;
    triCount[shell[t]]++;
    for (let c = 0; c < 3; c++) verts[shell[t]].add(tris[t * 3 + c]);
  }
  const sizes = verts.map((vs) => extentOf(p, vs).size);
  const tiny = tinyShellFlags(sizes);
  const vol = shellVolumes(p, tris, shell, count);
  const minVol = minShellVolume(sizes.reduce((a, b) => Math.max(a, b), 0));
  const remove = new Array<boolean>(count).fill(false);
  let removed = 0;
  let removedTiny = 0;
  for (let s = 0; s < count; s++) {
    const leftover = triCount[s] < 4 || Math.abs(vol[s]) < minVol;
    if (!leftover && !(removeTiny && tiny[s])) continue;
    remove[s] = true;
    removed++;
    if (!leftover) removedTiny++;
  }
  for (let t = 0; t < nT; t++) if (shell[t] >= 0 && remove[shell[t]]) drop[t] = 1;
  return { drop, removed, removedTiny };
}

/** La malla sin los triángulos marcados; los vértices que quedan conservan su posición, su normal y su orden. */
function withoutTriangles(mesh: MeshData, drop: Uint8Array): MeshData {
  const nV = mesh.positions.length / 3;
  const remap = new Int32Array(nV).fill(-1);
  const kept: number[] = [];
  for (let t = 0; t < drop.length; t++) if (!drop[t]) for (let c = 0; c < 3; c++) remap[mesh.indices[t * 3 + c]] = 0;
  let next = 0;
  for (let v = 0; v < nV; v++) if (remap[v] === 0) remap[v] = next++;
  const positions = new Float32Array(next * 3);
  const normals = mesh.normals ? new Float32Array(next * 3) : undefined;
  for (let v = 0; v < nV; v++) {
    if (remap[v] < 0) continue;
    for (let k = 0; k < 3; k++) {
      positions[remap[v] * 3 + k] = mesh.positions[v * 3 + k];
      if (normals) normals[remap[v] * 3 + k] = mesh.normals![v * 3 + k];
    }
  }
  for (let t = 0; t < drop.length; t++) if (!drop[t]) kept.push(t);
  const indices = new Uint32Array(kept.length * 3);
  kept.forEach((t, i) => {
    for (let c = 0; c < 3; c++) indices[i * 3 + c] = remap[mesh.indices[t * 3 + c]];
  });
  const out: MeshData = { positions, indices };
  if (normals) out.normals = normals;
  if (mesh.faceColors) out.faceColors = kept.map((t) => mesh.faceColors![t]);
  return out;
}

/** La malla sale por el camino de malla limpia (`keepCleanMesh`): limpia según el diagnóstico y sin `weldMm` explícito. */
export function takesCleanPath(before: Pick<MeshDiagnosis, 'clean'>, options: { weldMm?: number }): boolean {
  return before.clean && options.weldMm === undefined;
}

/**
 * Reparar de una malla limpia (`before.clean`): la misma malla con `changed: false`, o sin sus restos y, si `removeTiny`,
 * sin sus partes diminutas (entonces `changed`). Si no quedaría ninguna parte lanza `MESH_REPAIR_EMPTY`.
 */
export function keepCleanMesh(
  mesh: MeshData,
  before: MeshDiagnosis,
  removeTiny: boolean,
  nesting?: NestingOptions,
): { mesh: MeshData; report: MeshRepairReport } {
  const { drop, removed, removedTiny } = cleanShellDrops(mesh, removeTiny);
  // Nunca se borra todo (igual que el camino completo).
  if (removed > 0 && drop.every((d) => d === 1)) throw new EngineError('MESH_REPAIR_EMPTY');
  const out = removed > 0 ? withoutTriangles(mesh, drop) : mesh;
  const after = out === mesh ? before : diagnoseMesh(out, undefined, nesting);
  const report: MeshRepairReport = {
    before: diagnosisSummary(before),
    after: diagnosisSummary(after),
    mergedVertices: 0,
    removedDegenerate: 0,
    removedDuplicate: 0,
    removedLoose: 0,
    splitVertices: 0,
    droppedFaces: 0,
    flippedFaces: 0,
    filledHoles: 0,
    addedTriangles: 0,
    removedShells: removed,
    removedTinyShells: removedTiny,
    reorientedShells: 0,
    unverifiedShells: after.unverifiedShells,
    cappedHoleSizesMm: [],
    unfilledHoles: [],
    changed: removed > 0,
  };
  return { mesh: out, report };
}
