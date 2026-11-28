/**
 * @file src/engine/simplify/simplifyCandidates.ts
 * @description Candidatos de Simplificar con meshoptimizer: cada intento (por cantidad de triángulos o por un nivel
 * de la escala fija de error) corre meshoptimizer, limpia y verifica con Manifold (`solidFromMeshopt`) y guarda solo
 * sus índices y medidas (triángulos, volumen, género y cuerpos; la desviación muestreada se mide cuando hace falta).
 * El sólido vive lo que dura la medición: no queda memoria WASM viva entre intentos y el elegido se rehace al final
 * (meshoptimizer es determinista). Un intento que la limpieza rechaza vale null.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { MeshBVH } from 'three-mesh-bvh';
import type { MeshData } from '../../types/kura';
import { runMeshopt, solidFromMeshopt, type MeshoptInput } from './meshoptDecimate';
import { manifoldMesh, sampledDeviation } from './simplifyDeviation';
import { genusAndBodies } from './simplifyGenus';
import { SIMPLIFY_WARN_LIMITS, type SimplifyRunOptions } from './simplifyTypes';

/** Lanza `AbortError` si la señal ya se abortó. */
export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('Simplify cancelled', 'AbortError');
}

/**
 * Escala fija de error de meshoptimizer en mm de mundo: 0,001 mm · 2^(k/4), k = 0…67 (hasta ~110 mm). Fija y sin
 * depender de la malla, para que «Por tolerancia» y la versión segura elijan en los mismos niveles (la segura se
 * reproduce con «Por tolerancia»). Razón 2^(1/4) ≈ 1,19 entre niveles: la desviación medida queda a menos de un
 * 19 % de la tolerancia pedida cuando el error es lo que limita.
 */
export const SIMPLIFY_ERROR_GRID = { minMm: 0.001, stepsPerOctave: 4, levels: 68 } as const;

/** Error en mm de mundo del nivel `k` de la escala. */
export function errorLevelMm(k: number): number {
  return SIMPLIFY_ERROR_GRID.minMm * 2 ** (k / SIMPLIFY_ERROR_GRID.stepsPerOctave);
}

/** Nivel de la escala más cercano a `mm` (acotado a la escala). */
export function nearestErrorLevel(mm: number): number {
  const k = Math.round(SIMPLIFY_ERROR_GRID.stepsPerOctave * Math.log2(Math.max(mm, 1e-12) / SIMPLIFY_ERROR_GRID.minMm));
  return Math.min(SIMPLIFY_ERROR_GRID.levels - 1, Math.max(0, k));
}

/** Un intento válido: índices de meshoptimizer y medidas del sólido limpio (volumen en unidades locales). */
export interface Candidate {
  indices: Uint32Array;
  /** `result_error` de meshoptimizer en mm de mundo (subestima la desviación medida 2–4×). */
  resultErrorMm: number;
  triangles: number;
  volume: number;
  genus: number;
  bodies: number;
  /** Desviación muestreada contra la original en mm de mundo (se mide la primera vez que se pide). */
  deviationMm?: number;
  deviationSamples?: number;
}

export interface PoolContext {
  wasm: ManifoldToplevel;
  input: MeshoptInput;
  /** Malla soldada de la original (para la desviación) y su BVH (perezoso, se reutiliza). */
  originalMesh: MeshData;
  originalBvh: () => MeshBVH;
  /** Mayor escala absoluta: error local = mm / maxScale; desviación de mundo = local · maxScale. */
  maxScale: number;
  opts: SimplifyRunOptions;
  /** Tope de intentos para el progreso `simplify:<i>/<máx>`. */
  progressMax: number;
}

/** Intentos cacheados de meshoptimizer sobre una misma original. */
export class CandidatePool {
  private readonly byCountCache = new Map<number, Candidate | null>();
  private readonly byLevelCache = new Map<number, Candidate | null>();
  /** Llamadas a meshoptimizer hechas (las cacheadas no cuentan). */
  evaluations = 0;
  /** Fase de progreso: `attempt` (`simplify:i/n`) o `safe` (`simplify:safe:i/n`). */
  phase: 'attempt' | 'safe' = 'attempt';
  private safeSteps = 0;
  /** Tope mostrado del progreso de la segura (cada paso de la bisección son varios intentos cacheados). */
  private readonly safeMax = 4 * SIMPLIFY_WARN_LIMITS.safeSearchSteps;

  constructor(private readonly ctx: PoolContext) {}

  /** Intento por cantidad de triángulos (sin límite de error). */
  byCount(count: number, withDeviation = false): Candidate | null {
    const c = Math.max(4, Math.round(count));
    if (!this.byCountCache.has(c)) this.byCountCache.set(c, this.evaluate(c, Infinity, withDeviation));
    return this.byCountCache.get(c)!;
  }

  /** Intento por nivel `k` de la escala de error (sin meta de cantidad). */
  byLevel(k: number, withDeviation = false): Candidate | null {
    if (!this.byLevelCache.has(k)) this.byLevelCache.set(k, this.evaluate(0, errorLevelMm(k) / this.ctx.maxScale, withDeviation));
    return this.byLevelCache.get(k)!;
  }

  /** Desviación muestreada del candidato en mm de mundo (la mide una vez). */
  deviation(c: Candidate): number {
    if (c.deviationMm === undefined) {
      const solid = this.build(c);
      try {
        this.measureDeviation(c, solid);
      } finally {
        solid.delete();
      }
    }
    return c.deviationMm!;
  }

  /** Rehace el sólido de un candidato (lo libera quien llama). */
  build(c: Candidate): Manifold {
    const solid = solidFromMeshopt(this.ctx.wasm, this.ctx.input, c.indices);
    if (!solid) throw new Error('simplify: candidate no longer rebuilds');
    return solid;
  }

  private measureDeviation(c: Candidate, solid: Manifold): void {
    const dev = sampledDeviation(this.ctx.originalMesh, manifoldMesh(solid), SIMPLIFY_WARN_LIMITS.maxDeviationSamples, this.ctx.originalBvh());
    c.deviationMm = dev.maxMm * this.ctx.maxScale;
    c.deviationSamples = dev.samples;
  }

  private evaluate(targetTriangles: number, errorLocal: number, withDeviation: boolean): Candidate | null {
    const { opts } = this.ctx;
    throwIfAborted(opts.signal);
    this.evaluations++;
    opts.onProgress?.(this.phase === 'safe'
      ? `simplify:safe:${Math.min(++this.safeSteps, this.safeMax)}/${this.safeMax}`
      : `simplify:${Math.min(this.evaluations, this.ctx.progressMax)}/${this.ctx.progressMax}`);
    const out = runMeshopt(this.ctx.input, targetTriangles, errorLocal);
    const solid = solidFromMeshopt(this.ctx.wasm, this.ctx.input, out.indices);
    if (!solid) return null;
    try {
      const { genus, bodies } = genusAndBodies(solid);
      const c: Candidate = {
        indices: out.indices, resultErrorMm: out.resultError * this.ctx.maxScale,
        triangles: solid.numTri(), volume: solid.volume(), genus, bodies,
      };
      if (withDeviation) this.measureDeviation(c, solid);
      return c;
    } finally {
      solid.delete();
    }
  }
}
