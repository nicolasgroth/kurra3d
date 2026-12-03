/**
 * @file src/engine/zones/zoneSolid.ts
 * @description Sólido de Manifold de un objeto para el corte por zonas (diseño, sección 5, paso 1): la malla en mundo
 * soldada a 1e-4 mm (la misma tolerancia que la detección), con sus triángulos agrupados en un `runOriginalID` por zona
 * (reservados con `Manifold.reserveIDs`). La zona de cada triángulo sobrevive a `splitByPlane`, `decompose` y
 * `subtract`; la tapa de un corte trae otro id. `zoneAreas` lee de un sólido la superficie de cada zona y la del total
 * de la superficie original (sin tapas): con ella la ejecución elige la pieza con la misma regla que la simulación.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { MeshData } from '../../types/kura';
import { EngineError } from '../engineErrors';
import { weldVertices } from '../manifoldKernel';
import { ZONE_WELD_MM } from './zoneTopology';

export interface ZoneSolid {
  solid: Manifold;
  /** `runOriginalID` de la zona 0; la zona k usa `baseId + k`. */
  baseId: number;
  zoneCount: number;
}

/** Sólido de `mesh` (en mundo) con un grupo por zona; `zoneOfTri` da la zona (0…n−1) de cada triángulo de `mesh`. */
export function buildZoneSolid(wasm: ManifoldToplevel, mesh: MeshData, zoneOfTri: Int32Array, zoneCount: number): ZoneSolid {
  const welded = weldVertices(mesh.positions, mesh.indices, ZONE_WELD_MM);
  const T = welded.indices.length / 3;
  const counts = new Uint32Array(zoneCount + 1);
  for (let t = 0; t < T; t++) counts[zoneOfTri[welded.triangleSource[t]] + 1]++;
  for (let k = 0; k < zoneCount; k++) counts[k + 1] += counts[k];
  const runIndex = new Uint32Array(zoneCount + 1);
  for (let k = 0; k <= zoneCount; k++) runIndex[k] = 3 * counts[k];
  const fill = counts.slice(0, zoneCount);
  const triVerts = new Uint32Array(welded.indices.length);
  for (let t = 0; t < T; t++) {
    const at = 3 * fill[zoneOfTri[welded.triangleSource[t]]]++;
    triVerts[at] = welded.indices[3 * t];
    triVerts[at + 1] = welded.indices[3 * t + 1];
    triVerts[at + 2] = welded.indices[3 * t + 2];
  }
  const baseId = wasm.Manifold.reserveIDs(zoneCount);
  const runOriginalID = new Uint32Array(zoneCount);
  for (let k = 0; k < zoneCount; k++) runOriginalID[k] = baseId + k;
  const glMesh = new wasm.Mesh({ numProp: 3, vertProperties: welded.positions, triVerts, runIndex, runOriginalID });
  glMesh.merge();
  let solid: Manifold;
  try {
    solid = new wasm.Manifold(glMesh);
  } catch (err) {
    throw new EngineError('MESH_INVALID', { cause: err instanceof Error ? err.message : String(err) });
  }
  if (solid.status() !== 'NoError') {
    const cause = String(solid.status());
    solid.delete();
    throw new EngineError('MESH_INVALID', { cause });
  }
  return { solid, baseId, zoneCount };
}

/** Superficie de cada zona en `m` y superficie original total (sin tapas de corte). */
export function zoneAreas(m: Manifold, z: Pick<ZoneSolid, 'baseId' | 'zoneCount'>): { byZone: Float64Array; total: number } {
  const mesh = m.getMesh();
  const P = mesh.vertProperties;
  const np = mesh.numProp;
  const V = mesh.triVerts;
  const byZone = new Float64Array(z.zoneCount);
  let total = 0;
  const runs = mesh.runOriginalID?.length ?? 0;
  for (let r = 0; r < runs; r++) {
    const k = mesh.runOriginalID![r] - z.baseId;
    if (k < 0 || k >= z.zoneCount) continue;
    let area = 0;
    for (let i = mesh.runIndex![r]; i < mesh.runIndex![r + 1]; i += 3) {
      const a = np * V[i], b = np * V[i + 1], c = np * V[i + 2];
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      area += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    }
    byZone[k] += area;
    total += area;
  }
  return { byZone, total };
}
