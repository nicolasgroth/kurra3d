/**
 * @file src/engine/zones/zoneSolid.ts
 * @description Sólido de Manifold de un objeto para el corte por zonas (diseño, sección 5, paso 1): la malla en mundo
 * soldada a 1e-4 mm (la misma tolerancia que la detección), con sus triángulos agrupados en un `runOriginalID` por zona
 * (reservados con `Manifold.reserveIDs`). La zona de cada triángulo sobrevive a `splitByPlane`, `decompose` y
 * `subtract`; la tapa de un corte trae otro id. `zoneAreas` lee de un sólido la superficie de cada zona y la del total
 * de la superficie original (sin tapas): con ella la ejecución elige la pieza con la misma regla que la simulación.
 * Con pintura por cara (color base `color`), un grupo por cada par de zona y color: el de la zona k y el color c es
 * `baseId + k·colorCount + c` (el color 0 es el base), y `paint` traduce cada grupo a su color (`../split/splitPaint.ts`).
 * Sin pintura, `colorCount` es 1 y los grupos son los de siempre.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { MeshData } from '../../types/kura';
import { EngineError } from '../engineErrors';
import { weldVertices } from '../manifoldKernel';
import { isPainted, type SplitPaint } from '../split/splitPaint';
import { ZONE_WELD_MM } from './zoneTopology';

export interface ZoneSolid {
  solid: Manifold;
  /** `runOriginalID` de la zona 0; la zona k (y el color c) usa `baseId + k·colorCount + c`. */
  baseId: number;
  zoneCount: number;
  /** Colores por zona (1 sin pintura). */
  colorCount: number;
  /** Registro de colores de los grupos, solo con pintura. */
  paint?: SplitPaint;
}

/** Paleta de `mesh` (el color base primero) y el color de cada triángulo; sin pintura, `null`. */
function paletteOf(mesh: MeshData, color: string | undefined): { colors: string[]; colorOfTri: Uint32Array } | null {
  if (color === undefined || !isPainted(mesh, color)) return null;
  const base = color.toLowerCase();
  const index = new Map<string, number>([[base, 0]]);
  const fc = mesh.faceColors!;
  const colorOfTri = new Uint32Array(mesh.indices.length / 3);
  for (let t = 0; t < colorOfTri.length; t++) {
    const c = (fc[t] ?? base).toLowerCase();
    let k = index.get(c);
    if (k === undefined) index.set(c, (k = index.size));
    colorOfTri[t] = k;
  }
  return { colors: [...index.keys()], colorOfTri };
}

/**
 * Sólido de `mesh` (en mundo) con un grupo por zona (y por color, si está pintada con base `color`); `zoneOfTri` da
 * la zona (0…n−1) de cada triángulo de `mesh`.
 */
export function buildZoneSolid(wasm: ManifoldToplevel, mesh: MeshData, zoneOfTri: Int32Array, zoneCount: number, color?: string): ZoneSolid {
  const welded = weldVertices(mesh.positions, mesh.indices, ZONE_WELD_MM);
  const T = welded.indices.length / 3;
  const palette = paletteOf(mesh, color);
  const colorCount = palette?.colors.length ?? 1;
  const groupCount = zoneCount * colorCount;
  const groupOf = (src: number) => zoneOfTri[src] * colorCount + (palette ? palette.colorOfTri[src] : 0);
  const counts = new Uint32Array(groupCount + 1);
  for (let t = 0; t < T; t++) counts[groupOf(welded.triangleSource[t]) + 1]++;
  for (let k = 0; k < groupCount; k++) counts[k + 1] += counts[k];
  const runIndex = new Uint32Array(groupCount + 1);
  for (let k = 0; k <= groupCount; k++) runIndex[k] = 3 * counts[k];
  const fill = counts.slice(0, groupCount);
  const triVerts = new Uint32Array(welded.indices.length);
  for (let t = 0; t < T; t++) {
    const at = 3 * fill[groupOf(welded.triangleSource[t])]++;
    triVerts[at] = welded.indices[3 * t];
    triVerts[at + 1] = welded.indices[3 * t + 1];
    triVerts[at + 2] = welded.indices[3 * t + 2];
  }
  const baseId = wasm.Manifold.reserveIDs(groupCount);
  const runOriginalID = new Uint32Array(groupCount);
  for (let k = 0; k < groupCount; k++) runOriginalID[k] = baseId + k;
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
  return { solid, baseId, zoneCount, colorCount, ...(palette ? { paint: zonePaint(baseId, zoneCount, palette.colors) } : {}) };
}

/** Registro de colores de los grupos (zona, color): cada grupo da su color; el color c vuelve al grupo de la zona 0. */
function zonePaint(baseId: number, zoneCount: number, colors: string[]): SplitPaint {
  const idToColor = new Map<number, string>();
  // El color base primero: lo que no tiene grupo (tapas, conectores) sale de él
  for (let c = 0; c < colors.length; c++) for (let k = 0; k < zoneCount; k++) idToColor.set(baseId + k * colors.length + c, colors[c]);
  const colorToId = new Map(colors.map((c, i) => [c, baseId + i]));
  return { colorToId, idToColor, base: colors[0] };
}

/** Superficie de cada zona en `m` y superficie original total (sin tapas de corte). */
export function zoneAreas(m: Manifold, z: Pick<ZoneSolid, 'baseId' | 'zoneCount' | 'colorCount'>): { byZone: Float64Array; total: number } {
  const mesh = m.getMesh();
  const P = mesh.vertProperties;
  const np = mesh.numProp;
  const V = mesh.triVerts;
  const byZone = new Float64Array(z.zoneCount);
  let total = 0;
  const runs = mesh.runOriginalID?.length ?? 0;
  for (let r = 0; r < runs; r++) {
    const g = mesh.runOriginalID![r] - z.baseId;
    if (g < 0 || g >= z.zoneCount * z.colorCount) continue;
    const k = Math.floor(g / z.colorCount);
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
