/**
 * @file src/engine/repair/index.ts
 * @description Punto de entrada de diagnóstico y reparación de mallas. `repairMeshVerified` repara y
 * exige que Manifold acepte el resultado (sin la soldadura de respaldo de `meshDataToManifold`); si no,
 * lanza `MESH_REPAIR_FAILED` con el diagnóstico (o `MESH_REPAIR_EMPTY` si no quedaría ninguna parte, desde
 * `repairMeshData`). Una malla limpia que Manifold acepta tal cual sale igual; si no la acepta, se repara por el camino
 * completo (`repairMeshFull`), con el diagnóstico de la entrada ya hecho (no se diagnostica dos veces). Devuelve avisos para lo que no se pudo cerrar, para los agujeros grandes tapados y para un cambio de
 * volumen de más de 1 % en una malla que ya era un sólido confiable (`REPAIR_VOLUME_CHANGED`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';
import { EngineError, engineWarning, type EngineWarning } from '../engineErrors';
import { initManifoldEngine } from '../manifoldKernel';
import { signedVolumeMm3 } from '../meshOrientation';
import { repairMeshFull, repairWithDiagnosis, type MeshRepairOptions, type MeshRepairReport } from './meshRepair';
import { reliableVolumeMm3 } from './repairChoice';
import { takesCleanPath } from './repairClean';

export { diagnoseMesh, type MeshDiagnosis, type MeshHole } from './meshDiagnose';
export { repairMeshData, type MeshRepairOptions, type MeshRepairReport, type MeshDiagnosisSummary } from './meshRepair';
export { CLOSURE_WELD_MM, closureCounts, isMeshClosed, type ClosureCounts } from './meshTopology';

/** Agujeros cerrados que superan esta fracción del modelo se avisan (tapa plana visible). */
const LARGE_HOLE_FRACTION = 0.1;
/** Cambio de volumen (fracción) sobre el cual se avisa, si la malla de entrada ya era un sólido confiable. */
const VOLUME_CHANGE_WARN = 0.01;

/** Indica si Manifold acepta la malla tal cual (fusión de vértices coincidentes, sin soldadura extra). */
export async function manifoldAccepts(mesh: Pick<MeshData, 'positions' | 'indices'>): Promise<boolean> {
  if (mesh.indices.length === 0) return false;
  const wasm = await initManifoldEngine();
  const m = new wasm.Mesh({ numProp: 3, vertProperties: new Float32Array(mesh.positions), triVerts: new Uint32Array(mesh.indices) });
  m.merge();
  try {
    const solid = new wasm.Manifold(m);
    const ok = solid.status() === 'NoError';
    solid.delete();
    return ok;
  } catch {
    return false;
  }
}

/** Resultado de una reparación verificada. */
export interface VerifiedRepair {
  mesh: MeshData;
  report: MeshRepairReport;
  warnings: EngineWarning[];
}

/** Repara y verifica con Manifold; lanza `MESH_REPAIR_FAILED` si el resultado no es un sólido válido. */
export function repairMeshVerified(mesh: MeshData, options: MeshRepairOptions = {}): Promise<VerifiedRepair> {
  return repairVerifiedWith(mesh, options, manifoldAccepts);
}

/** `repairMeshVerified` con el comprobador de Manifold inyectado (las pruebas lo reemplazan para cubrir el reintento). */
export async function repairVerifiedWith(
  mesh: MeshData,
  options: MeshRepairOptions,
  accepts: (mesh: Pick<MeshData, 'positions' | 'indices'>) => Promise<boolean>,
): Promise<VerifiedRepair> {
  const first = repairWithDiagnosis(mesh, options);
  let { mesh: out, report } = first;
  options.onProgress?.('repair:verify');
  let accepted = report.after.closed && (await accepts(out));
  // Una malla limpia sale igual, si Manifold la acepta tal cual; si no, se repara por el camino completo.
  // Mismo criterio que `repairMeshData` para no tocar una malla limpia (aunque haya perdido restos o partes diminutas).
  if (!accepted && takesCleanPath(report.before, options)) {
    // El diagnóstico de la entrada ya está hecho: el reintento lo reutiliza.
    ({ mesh: out, report } = repairMeshFull(mesh, options, first.diagnosis));
    accepted = report.after.closed && (await accepts(out));
  }
  const after = report.after;
  if (!accepted) {
    throw new EngineError('MESH_REPAIR_FAILED', {
      holes: after.holeCount,
      boundary: after.boundaryEdges,
      nonManifold: after.nonManifoldEdges,
      sizeMm: after.holes[0]?.sizeMm ?? 0,
    });
  }
  const warnings: EngineWarning[] = [];
  if (report.unfilledHoles.length > 0) {
    const biggest = Math.max(...report.unfilledHoles.map((h) => h.sizeMm));
    warnings.push(engineWarning('REPAIR_HOLES_LEFT', { count: report.unfilledHoles.length, sizeMm: biggest }));
  }
  const modelSize = Math.max(1e-9, ...modelExtent(out));
  // Solo los agujeros tapados triangulando: una grieta cosida o cerrada soldando no deja tapa.
  const large = report.cappedHoleSizesMm.filter((s) => s > LARGE_HOLE_FRACTION * modelSize);
  if (large.length > 0) {
    warnings.push(engineWarning('REPAIR_LARGE_HOLES_FILLED', { count: large.length, sizeMm: Math.max(...large) }));
  }
  // Con la malla ya cerrada y sin partes al revés ni sin verificar, su volumen es confiable: un cambio grande se avisa.
  const before = report.changed ? reliableVolumeMm3(report.before, mesh) : null;
  if (before !== null) {
    const after = signedVolumeMm3(out);
    const change = before !== 0 ? (after - before) / Math.abs(before) : 0;
    if (Math.abs(change) > VOLUME_CHANGE_WARN) {
      warnings.push(engineWarning('REPAIR_VOLUME_CHANGED', { beforeMm3: Math.round(before * 100) / 100, afterMm3: Math.round(after * 100) / 100, pct: Math.round(change * 1000) / 10 }));
    }
  }
  return { mesh: out, report, warnings };
}

function modelExtent(mesh: Pick<MeshData, 'positions'>): number[] {
  const mn = [Infinity, Infinity, Infinity];
  const mx = [-Infinity, -Infinity, -Infinity];
  const p = mesh.positions;
  for (let i = 0; i < p.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      if (p[i + k] < mn[k]) mn[k] = p[i + k];
      if (p[i + k] > mx[k]) mx[k] = p[i + k];
    }
  }
  return [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
}
