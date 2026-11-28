/**
 * @file src/engine/__tests__/simplifyMeshoptSupport.ts
 * @description Apoyo del banco que compara meshoptimizer (`MeshoptSimplifier.simplify`) con el Simplificar actual
 * (`Manifold.simplify` vía `simplifyMeshDetailed`). Corre meshoptimizer sobre una malla soldada y mide cualquier
 * resultado igual para los dos motores: triángulos, aristas con exactamente 2 caras (y orientación coherente),
 * estado de Manifold al reconstruirlo, volumen, género, cuerpos y desviación muestreada (`sampledDeviation`).
 * Solo medición de la exploración `spike/simplificar-meshoptimizer`: no es código de la app.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { MeshoptSimplifier, type SimplifierFlags } from 'meshoptimizer';
import type { MeshBVH } from 'three-mesh-bvh';
import type { MeshData } from '../../types/kura';
import { meshDataToManifold } from '../manifoldKernel';
import { isMeshClosed } from '../repair/meshTopology';
import { bodyGenus, sampledDeviation } from '../simplify';

export const DEVIATION_SAMPLES = 150_000;

export interface Reference {
  mesh: MeshData;
  bvh: MeshBVH;
  volume: number;
  genus: number;
  bodies: number;
  tris: number;
}

export interface Measured {
  tris: number;
  /** Toda arista con exactamente 2 caras y cada arista dirigida una sola vez. */
  twoManifold: boolean;
  /** `isMeshClosed` del proyecto (con soldadura). */
  closed: boolean;
  /** Estado de Manifold al construirlo ('NoError' o el error / excepción). */
  status: string;
  volPct: number;
  genus: number;
  bodies: number;
  devMm: number;
}

export interface MeshoptRun {
  mesh: MeshData;
  /** `result_error` que informa meshoptimizer (absoluto en mm si se pidió `ErrorAbsolute`). */
  resultError: number;
  ms: number;
}

/** Aristas: cada no dirigida con 2 caras y cada dirigida una vez (sólido cerrado orientable). */
export function edgeCheck(mesh: MeshData): boolean {
  const I = mesh.indices, n = mesh.positions.length / 3;
  const directed = new Map<number, number>();
  for (let t = 0; t < I.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = I[t + k], b = I[t + ((k + 1) % 3)];
      if (a === b) return false;
      const key = a * n + b;
      if (directed.has(key)) return false;
      directed.set(key, 1);
    }
  }
  for (const key of directed.keys()) {
    const a = Math.floor(key / n), b = key % n;
    if (!directed.has(b * n + a)) return false;
  }
  return directed.size > 0;
}

/**
 * Defectos de aristas: `dup` = aristas dirigidas repetidas (arista con más de 2 caras o pliegue de dos caras
 * opuestas), `unpaired` = dirigidas sin su opuesta (borde abierto). Ambas 0 en un sólido cerrado limpio.
 */
export function edgeDefects(mesh: MeshData): { dup: number; unpaired: number } {
  const I = mesh.indices, n = mesh.positions.length / 3;
  const seen = new Set<number>();
  let dup = 0, unpaired = 0;
  for (let t = 0; t < I.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const key = I[t + k] * n + I[t + ((k + 1) % 3)];
      if (seen.has(key)) dup++;
      seen.add(key);
    }
  }
  for (const key of seen) if (!seen.has((key % n) * n + Math.floor(key / n))) unpaired++;
  return { dup, unpaired };
}

/** Quita los vértices sin uso (meshoptimizer devuelve índices sobre el buffer original). */
export function compact(positions: Float32Array, indices: Uint32Array): MeshData {
  const remap = new Int32Array(positions.length / 3).fill(-1);
  let next = 0;
  const out = new Uint32Array(indices.length);
  for (let i = 0; i < indices.length; i++) {
    const v = indices[i];
    if (remap[v] < 0) remap[v] = next++;
    out[i] = remap[v];
  }
  const pos = new Float32Array(next * 3);
  for (let v = 0; v < remap.length; v++) {
    const r = remap[v];
    if (r >= 0) { pos[r * 3] = positions[v * 3]; pos[r * 3 + 1] = positions[v * 3 + 1]; pos[r * 3 + 2] = positions[v * 3 + 2]; }
  }
  return { positions: pos, indices: out };
}

/**
 * meshoptimizer: `targetTris` (0 = sin meta de cantidad) y `errorMm` (Infinity = sin límite de error), siempre con
 * `ErrorAbsolute` para que error y resultado estén en mm.
 */
export function runMeshopt(mesh: MeshData, targetTris: number, errorMm: number, extra: SimplifierFlags[] = []): MeshoptRun {
  const t0 = performance.now();
  const err = Number.isFinite(errorMm) ? errorMm : 3.4e38;
  const [idx, resultError] = MeshoptSimplifier.simplify(mesh.indices, mesh.positions, 3, targetTris * 3, err, ['ErrorAbsolute', ...extra]);
  const ms = performance.now() - t0;
  return { mesh: compact(mesh.positions, idx), resultError, ms };
}

/** `simplifySloppy` (no conserva topología; solo para ver si aporta). */
export function runSloppy(mesh: MeshData, targetTris: number): MeshoptRun {
  const t0 = performance.now();
  const scale = MeshoptSimplifier.getScale(mesh.positions, 3);
  const [idx, rel] = MeshoptSimplifier.simplifySloppy(mesh.indices, mesh.positions, 3, null, targetTris * 3, 1);
  return { mesh: compact(mesh.positions, idx), resultError: rel * scale, ms: performance.now() - t0 };
}

export function reference(wasm: ManifoldToplevel, mesh: MeshData, bvh: MeshBVH): Reference {
  const m = meshDataToManifold(wasm, mesh);
  try {
    const parts = m.decompose();
    const bodies = parts.length;
    parts.forEach((p) => p.delete());
    return { mesh, bvh, volume: m.volume(), genus: bodyGenus(m), bodies, tris: m.numTri() };
  } finally {
    m.delete();
  }
}

/** Mide un resultado contra la referencia (desviación en ambos sentidos, muestreada). */
export function measure(wasm: ManifoldToplevel, ref: Reference, mesh: MeshData): Measured {
  const tris = mesh.indices.length / 3;
  const base = {
    tris, twoManifold: tris > 0 && edgeCheck(mesh), closed: tris > 3 && isMeshClosed(mesh.positions, mesh.indices),
    devMm: tris > 0 ? sampledDeviation(ref.mesh, mesh, DEVIATION_SAMPLES, ref.bvh).maxMm : NaN,
  };
  let status = 'NoError', volPct = NaN, genus = -1, bodies = 0;
  try {
    const m = meshDataToManifold(wasm, mesh);
    try {
      status = m.status();
      if (status === 'NoError' && !m.isEmpty()) {
        volPct = ((m.volume() - ref.volume) / ref.volume) * 100;
        genus = bodyGenus(m);
        const parts = m.decompose();
        bodies = parts.length;
        parts.forEach((p) => p.delete());
      }
    } finally {
      m.delete();
    }
  } catch (e) {
    status = `throw:${(e as Error).message.slice(0, 40)}`;
  }
  return { ...base, status, volPct, genus, bodies };
}

/** ¿La secuencia es no creciente? */
export const nonIncreasing = (xs: readonly number[]) => xs.every((x, i) => i === 0 || x <= xs[i - 1]);
