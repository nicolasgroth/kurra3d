/**
 * @file src/engine/measure/realVolume.ts
 * @description Volumen real de un modelo cuyas partes cerradas se cruzan (`docs/diseno/VOLUMEN_REAL_INSPECTOR.md`).
 * La suma de las partes cuenta dos veces lo que comparten; aquí se calcula el volumen de su unión con la misma
 * comprobación, los mismos topes y la misma unión que Dividir (`uniteCrossedShells`, `SHELL_UNION_LIMITS`). Es por
 * malla local: el volumen de mundo es el local por |sx·sy·sz| (`worldRealVolume`; el giro no cambia volumen).
 * Antes de tocar Manifold, un filtro lineal sobre la malla (cascos por vértices compartidos, volumen con signo y caja
 * de cada uno) descarta lo que no puede cruzarse: una parte, partes cuyas cajas no comparten volumen, una parte con su
 * cavidad (la cavidad tiene volumen negativo y no cuenta como parte) y una malla abierta. Una cavidad nunca se rellena:
 * la unión toma cada cuerpo con sus huecos restados (`bodiesWithCavities`).
 * Resultado: `none` (no hay cruce, la unión quita menos que `crossingThresholdMm3`, o no se comprueba: sale la suma,
 * como hoy), `united` (volumen de la unión), `limit` (sobre el tope: no se comprobó) o `failed` (la unión falló, o
 * hay una parte al revés suelta junto al cruce); en los dos últimos la suma es aproximada.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { MeshData, Vec3 } from '../../types/kura';
import { meshShells } from '../io/meshBodies';
import { initManifoldEngine, isEngineModuleBroken } from '../manifoldLifecycle';
import { weldVertices } from '../manifoldKernel';
import { isMeshClosed } from '../repair/meshTopology';
import type { EngineWarning } from '../engineErrors';
import { SPLIT_OVERLAP_EPS_MM3 } from '../split/splitOverlaps';
import { uniteCrossedShells, type ShellUnionOptions } from '../split/splitShellUnion';

type MeshLike = Pick<MeshData, 'positions' | 'indices'>;

/** Qué salió del cálculo: sin cruce, unidas, sobre el tope (sin comprobar) o la unión falló. */
export type RealVolumeKind = 'none' | 'united' | 'limit' | 'failed';

/** Volumen real de una malla local (mm³). */
export interface RealVolume {
  kind: RealVolumeKind;
  /** Suma de las partes: el volumen que informan hoy las estadísticas. */
  sumMm3: number;
  /** Volumen de la unión, solo con `united`. */
  realMm3?: number;
  /** Partes que se cruzan (`united`, `failed`) o que podrían cruzarse (`limit`). */
  count?: number;
}

/** Volumen bajo el que un casco es ruido (como `MIN_BODY_MM3` de Dividir). */
const MIN_PART_MM3 = 1e-6;
/** Soldadura del reintento cuando la malla solo cierra soldando vértices cercanos (como `meshDataToManifold`). */
const WELD_MM = 1e-4;
/** Parte relativa de la suma bajo la que la diferencia con la unión es ruido (`crossingThresholdMm3`). */
const CROSSING_REL = 1e-5;

interface Precheck {
  sumMm3: number;
  /** Hay dos partes cerradas cuyas cajas comparten volumen: hace falta Manifold para saber si se cruzan. */
  check: boolean;
}

/**
 * Filtro lineal (ver cabecera): suma con signo de la malla (la misma fórmula que `computeMeshStats`) y si dos cascos de
 * volumen positivo tienen cajas que comparten volumen en una malla cerrada.
 */
function precheck(mesh: MeshLike): Precheck {
  const tris = Math.floor(mesh.indices.length / 3);
  if (tris === 0) return { sumMm3: 0, check: false };
  const P = mesh.positions, idx = mesh.indices;
  const { count, shellOfTri } = meshShells(mesh, tris);
  const volumes = new Float64Array(count);
  const ref = new Int32Array(count).fill(-1);
  const lo = new Float64Array(3 * count).fill(Infinity), hi = new Float64Array(3 * count).fill(-Infinity);
  let total6 = 0;
  for (let t = 0; t < tris; t++) {
    const s = shellOfTri[t];
    const a = 3 * idx[3 * t], b = 3 * idx[3 * t + 1], c = 3 * idx[3 * t + 2];
    total6 += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) + P[a + 1] * (P[b + 2] * P[c] - P[b] * P[c + 2])
      + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
    if (count < 2) continue;
    if (ref[s] < 0) ref[s] = a;
    // Volumen de cada casco respecto de su primer vértice (precisión lejos del origen), y su caja.
    const r = ref[s];
    const ax = P[a] - P[r], ay = P[a + 1] - P[r + 1], az = P[a + 2] - P[r + 2];
    const bx = P[b] - P[r], by = P[b + 1] - P[r + 1], bz = P[b + 2] - P[r + 2];
    const cx = P[c] - P[r], cy = P[c + 1] - P[r + 1], cz = P[c + 2] - P[r + 2];
    volumes[s] += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    for (let k = 0; k < 3; k++) {
      const v = 3 * idx[3 * t + k];
      for (let d = 0; d < 3; d++) {
        const x = P[v + d];
        if (x < lo[3 * s + d]) lo[3 * s + d] = x;
        if (x > hi[3 * s + d]) hi[3 * s + d] = x;
      }
    }
  }
  const sumMm3 = Math.abs(total6 / 6);
  if (count < 2) return { sumMm3, check: false };
  const parts: number[] = [];
  for (let s = 0; s < count; s++) if (volumes[s] > MIN_PART_MM3) parts.push(s);
  if (!anyBoxesShareVolume(parts, lo, hi)) return { sumMm3, check: false };
  return { sumMm3, check: isMeshClosed(P, idx) };
}

/** Barrido por X: ¿algún par de cajas comparte volumen? (más laxo que `boxesOverlap`: nunca deja fuera un par). */
function anyBoxesShareVolume(parts: number[], lo: Float64Array, hi: Float64Array): boolean {
  parts.sort((p, q) => lo[3 * p] - lo[3 * q]);
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    for (let j = i + 1; j < parts.length && lo[3 * parts[j]] < hi[3 * p]; j++) {
      const q = parts[j];
      if (lo[3 * q + 1] < hi[3 * p + 1] && lo[3 * p + 1] < hi[3 * q + 1] && lo[3 * q + 2] < hi[3 * p + 2] && lo[3 * p + 2] < hi[3 * q + 2]) {
        return true;
      }
    }
  }
  return false;
}

/** Si la malla necesita Manifold para saber si sus partes se cruzan (falso: `none` sin cálculo caro). */
export function realVolumeNeedsCheck(mesh: MeshLike): boolean {
  return precheck(mesh).check;
}

/**
 * Sólido de Manifold de una malla cerrada, sin el contador de soldaduras implícitas de `meshDataToManifold` (esta
 * medición es de solo lectura y no debe dejar avisos a la operación siguiente). Null si Manifold la rechaza.
 */
function solidOf(wasm: ManifoldToplevel, mesh: MeshLike): Manifold | null {
  const exact = isMeshClosed(mesh.positions, mesh.indices, 0);
  const welded = exact ? null : weldVertices(Float32Array.from(mesh.positions), Uint32Array.from(mesh.indices), WELD_MM);
  const m = new wasm.Mesh({
    numProp: 3,
    vertProperties: Float32Array.from(welded?.positions ?? mesh.positions),
    triVerts: Uint32Array.from(welded?.indices ?? mesh.indices),
  });
  m.merge();
  const solid = new wasm.Manifold(m);
  if (solid.status() === 'NoError' && !solid.isEmpty()) return solid;
  solid.delete();
  return null;
}

/**
 * Diferencia mínima suma − unión (mm³) para que el cruce cuente en esta medición y en `PARTS_OVERLAP`: el umbral de
 * Dividir o 1e-5 de la suma, lo mayor. Bajo eso son partes que solo se tocan (caras enfrentadas con ruido numérico,
 * como en modelos importados) y sale la suma de siempre. No cambia Dividir, que sigue con `SPLIT_OVERLAP_EPS_MM3`.
 */
export function crossingThresholdMm3(sumMm3: number): number {
  return Math.max(SPLIT_OVERLAP_EPS_MM3, CROSSING_REL * Math.abs(sumMm3));
}

/** `count` del aviso de la unión, solo si es un número (nunca NaN en el resultado). */
function countOf(warning: EngineWarning | undefined): { count?: number } {
  const n = Number(warning?.params.count);
  return Number.isFinite(n) && n > 0 ? { count: n } : {};
}

/**
 * Cálculo tras el filtro. Un fallo de Manifold deja la suma como aproximada (`failed`), salvo uno que deja el módulo
 * inservible (`isEngineModuleBroken`): ese se relanza, como en cualquier otra operación del motor.
 */
function afterPrecheck(wasm: ManifoldToplevel, mesh: MeshLike, pre: Precheck, opts: ShellUnionOptions): RealVolume {
  const { sumMm3 } = pre;
  if (!pre.check) return { kind: 'none', sumMm3 };
  let source: Manifold | null = null;
  try {
    source = solidOf(wasm, mesh);
    if (!source) return { kind: 'failed', sumMm3 };
    const r = uniteCrossedShells(wasm, source, opts);
    if (r.solid !== source) r.solid.delete();
    const count = countOf(r.warning);
    if (r.warning?.code === 'SPLIT_SHELLS_UNITED' && r.realVolume !== undefined) {
      // Una parte al revés suelta resta en la suma pero no entra en la unión: dos bases distintas, solo aproximado.
      if (r.invertedWarning) return { kind: 'failed', sumMm3, ...count };
      if (sumMm3 - r.realVolume <= crossingThresholdMm3(sumMm3)) return { kind: 'none', sumMm3 };
      return { kind: 'united', sumMm3, realMm3: r.realVolume, ...count };
    }
    if (r.warning?.code === 'SPLIT_SHELLS_NOT_UNITED') {
      return { kind: r.warning.params.reason === 'limit' ? 'limit' : 'failed', sumMm3, ...count };
    }
    return { kind: 'none', sumMm3 };
  } catch (err) {
    // Un módulo inservible (memoria del WASM o error fatal) se relanza para que el guardia lo descarte.
    if (isEngineModuleBroken(err)) throw err;
    return { kind: 'failed', sumMm3 };
  } finally {
    source?.delete();
  }
}

/** Volumen real de la malla local con el módulo de Manifold dado (síncrono; no lo toca si no hace falta). */
export function realVolumeWith(wasm: ManifoldToplevel, mesh: MeshLike, opts: ShellUnionOptions = {}): RealVolume {
  return afterPrecheck(wasm, mesh, precheck(mesh), opts);
}

/** Volumen real de la malla local; carga Manifold solo si hay partes que podrían cruzarse. */
export async function computeRealVolume(mesh: MeshLike, opts: ShellUnionOptions = {}): Promise<RealVolume> {
  const pre = precheck(mesh);
  if (!pre.check) return { kind: 'none', sumMm3: pre.sumMm3 };
  return afterPrecheck(await initManifoldEngine(), mesh, pre, opts);
}

/** El volumen local llevado a mundo: por |sx·sy·sz| (positivo también con espejo por escala negativa). */
export function worldRealVolume(r: RealVolume, scale: Vec3): RealVolume {
  const k = Math.abs(scale[0] * scale[1] * scale[2]);
  return { ...r, sumMm3: r.sumMm3 * k, ...(r.realMm3 !== undefined ? { realMm3: r.realMm3 * k } : {}) };
}
