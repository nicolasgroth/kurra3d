/**
 * @file src/engine/simplify/simplifyDetailed.ts
 * @description Simplificar con verificación (función pura, corre en el Worker y en el motor headless del MCP).
 * «Por cantidad» y «Por tolerancia» decimam con meshoptimizer (`simplifySearch`) y TODA salida pasa por la limpieza
 * y verificación de Manifold (estado NoError, sólido cerrado con volumen): si un intento no pasa, no se entrega.
 * «Sin pérdida» sigue con `Manifold.simplify` a 0,001 mm (forma idéntica: solo quita lo coplanar). El resultado se
 * mide contra el original: triángulos, volumen, género, cuerpos y desviación muestreada; el informe trae avisos
 * tipados, la regla destructiva y la versión segura. La tolerancia es en mm de mundo (dividida por la mayor escala en
 * la malla local).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import type { MeshData, SceneObject } from '../../types/kura';
import { createColorRegistry, initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../manifoldKernel';
import { EngineError, requireOperationRange } from '../engineErrors';
import { OPERATION_RANGES } from '../operationLimits';
import { dropFlatBodies, ensureMeshopt, meshoptInputOf, runMeshopt, type MeshoptInput } from './meshoptDecimate';
import { CandidatePool, SIMPLIFY_ERROR_GRID, throttleProgress, throwIfAborted, type Candidate } from './simplifyCandidates';
import { bvhOf, manifoldMesh, sampledDeviation } from './simplifyDeviation';
import { genusAndBodies } from './simplifyGenus';
import { findSafeOnLevels, searchByCount, searchByTolerance } from './simplifySearch';
import { destructiveDeviationMm, destructiveReasons, isUsefulSafeReduction, noticeReasons, partLimits, worldPartSize, type PartSize } from './simplifySafety';
import {
  LOSSLESS_LIMITS,
  onDestructiveOf,
  SIMPLIFY_HOLE_LOSS_MIN_DEVIATION_MM,
  SIMPLIFY_STALL_REDUCTION_REL,
  SIMPLIFY_WARN_LIMITS,
  type SimplifyReport,
  type SimplifySafeAlternative,
  type SimplifyRequest,
  type SimplifyRunOptions,
  type SimplifyTargetInfo,
  type SimplifyWarningCode,
} from './simplifyTypes';

export interface SimplifyDetailedResult {
  /** Malla simplificada en el mismo sistema local que la original, o null si no se aplica. */
  mesh: MeshData | null;
  report: SimplifyReport;
}

const R = OPERATION_RANGES.simplify;

/** Tope de intentos de «Por tolerancia» para el progreso (galope + bisección en 68 niveles). */
const TOLERANCE_PROGRESS_MAX = 14;

/** Triángulos pedidos por «Por cantidad» (`targetTriangles` manda sobre `targetPercent`). */
export function resolveTargetTriangles(request: Extract<SimplifyRequest, { mode: 'target' }>, before: number): number {
  if (request.targetTriangles !== undefined) return requireOperationRange('targetTriangles', request.targetTriangles, R.targetTriangles);
  if (request.targetPercent !== undefined) {
    const pct = requireOperationRange('targetPercent', request.targetPercent, R.targetPercent);
    return Math.max(R.targetTriangles.min, Math.round((before * pct) / 100));
  }
  throw new EngineError('INVALID_PARAMETER', { name: 'targetTriangles', value: 'undefined', min: R.targetTriangles.min, max: R.targetTriangles.max });
}

/**
 * Tolerancia de «Por tolerancia» que reproduce un resultado de desviación medida `deviationMm`: redondeada hacia
 * arriba a 0,0001 mm (sobrevive al redondeo a 6 decimales del bus) y nunca bajo la mínima del modo.
 */
export function reproducingToleranceMm(deviationMm: number): number {
  return Math.max(R.toleranceMm.min, Math.ceil(deviationMm * 1e4 - 1e-9) / 1e4);
}

/** Medidas que deciden los avisos (desviación en mm de mundo). */
type Measured = Pick<SimplifyReport, 'genusBefore' | 'genusAfter' | 'volumeChangePct' | 'maxDeviationMm'>;

/** Avisos de «Sin pérdida» con sus límites estrictos (`LOSSLESS_LIMITS`). */
function thresholdWarnings(r: Measured, limits: { maxVolumePct: number; maxDeviationMm: number }): SimplifyWarningCode[] {
  const out: SimplifyWarningCode[] = [];
  if (r.genusAfter !== r.genusBefore) out.push('genus_changed');
  if (Math.abs(r.volumeChangePct) > limits.maxVolumePct) out.push('volume_changed');
  if (r.maxDeviationMm > limits.maxDeviationMm) out.push('deviation_high');
  return out;
}

/** Avisos del nivel «aviso» (modos con pérdida) para una pieza de tamaño `size`. */
function noticeWarnings(r: Measured, size: PartSize): SimplifyWarningCode[] {
  const out: SimplifyWarningCode[] = r.genusAfter !== r.genusBefore ? ['genus_changed'] : [];
  return [...out, ...noticeReasons(r, size.diagMm)];
}

/**
 * Informe de la versión segura aplicada en lugar de lo pedido: las medidas pasan a ser las de la segura y lo pedido
 * queda en `requested`. Los avisos se recalculan con la segura (sin `target_not_reached`: el informe ya dice que se
 * aplicó otra cantidad y por qué).
 */
function withSafeApplied(r: SimplifyReport, safe: SimplifySafeAlternative, size: PartSize): SimplifyReport {
  const measured = {
    genusBefore: r.genusBefore,
    genusAfter: safe.genusAfter,
    volumeChangePct: safe.volumeChangePct,
    maxDeviationMm: safe.maxDeviationMm,
  };
  return {
    ...r,
    appliedVariant: 'safe',
    requested: {
      toleranceMm: r.toleranceMm, triangles: r.trianglesAfter, volumeAfterMm3: r.volumeAfterMm3,
      volumeChangePct: r.volumeChangePct, genusAfter: r.genusAfter, maxDeviationMm: r.maxDeviationMm,
    },
    toleranceMm: safe.toleranceMm,
    trianglesAfter: safe.triangles,
    volumeAfterMm3: safe.volumeAfterMm3,
    ...(safe.bodiesAfter !== undefined ? { bodiesAfter: safe.bodiesAfter } : {}),
    ...measured,
    warnings: [
      ...noticeWarnings(measured, size),
      ...(safe.bodiesAfter !== undefined && r.bodiesBefore !== undefined && safe.bodiesAfter > r.bodiesBefore ? ['bodies_split' as const] : []),
    ],
  };
}

/**
 * «Por tolerancia» casi sin reducción (bajo la reducción mínima útil) aunque la malla sí admite reducirse: el aviso
 * `tolerance_stalled` sugiere «Por cantidad». La comprobación es un intento crudo de meshoptimizer a la mitad.
 */
function toleranceStalled(input: MeshoptInput, trianglesBefore: number, trianglesAfter: number): boolean {
  if (isUsefulSafeReduction(trianglesAfter, trianglesBefore, SIMPLIFY_STALL_REDUCTION_REL)) return false;
  const raw = runMeshopt(input, Math.ceil(trianglesBefore / 2), Infinity).indices.length / 3;
  return isUsefulSafeReduction(raw, trianglesBefore, SIMPLIFY_STALL_REDUCTION_REL);
}

/**
 * Simplifica `obj` según `request` y verifica el resultado. Lanza `INVALID_PARAMETER`/`OUT_OF_RANGE` con parámetros
 * fuera de rango y `AbortError` si se cancela. Si ningún intento pasa la verificación, no aplica (`no_reduction`).
 */
export async function simplifyMeshDetailed(
  obj: SceneObject,
  request: SimplifyRequest,
  runOpts: SimplifyRunOptions = {},
): Promise<SimplifyDetailedResult> {
  const now = runOpts.now ?? (() => performance.now());
  const opts: SimplifyRunOptions = { ...runOpts, onProgress: throttleProgress(runOpts.onProgress, now) };
  const t0 = now();
  const userTol = request.mode === 'tolerance' ? requireOperationRange('toleranceMm', request.toleranceMm, R.toleranceMm) : null;
  const lossless = request.mode === 'lossless';
  const wasm = await initManifoldEngine();
  if (!lossless) await ensureMeshopt();
  throwIfAborted(opts.signal);
  const registry = obj.mesh.faceColors?.length
    ? createColorRegistry(wasm, [{ color: obj.color, faceColors: obj.mesh.faceColors }])
    : null;
  // Tolerancia y desviación en mm de mundo: en la malla local se divide / multiplica por la mayor escala.
  const maxScale = Math.max(...obj.scale.map((s) => Math.abs(s))) || 1;
  // Volumen en mm³ de mundo: el de la malla local por |sx·sy·sz| (el porcentaje de cambio no depende de esto).
  const volumeScale = Math.abs(obj.scale[0] * obj.scale[1] * obj.scale[2]) || 1;
  let original: Manifold | null = null;
  let simplified: Manifold | null = null;
  try {
    original = meshDataToManifold(wasm, obj.mesh, registry?.colorToId, obj.color);
    const trianglesBefore = original.numTri();
    // Género por cuerpo: `Manifold.genus()` da 1 − n + Σ gᵢ con n cuerpos (dos esferas: −1).
    const { genus: genusBefore, bodies: bodiesBefore } = genusAndBodies(original);
    const volumeBefore = original.volume();
    const volumeBeforeMm3 = volumeBefore * volumeScale;
    const pctOf = (volumeLocal: number) => (volumeBefore > 0 ? (100 * (volumeLocal - volumeBefore)) / volumeBefore : 0);
    const size = worldPartSize(original, obj.scale);
    // La malla de la original y su BVH se calculan una sola vez y sirven a todas las mediciones.
    let originalMeshCache: MeshData | undefined;
    let originalBvhCache: ReturnType<typeof bvhOf> | undefined;
    const originalMesh = () => (originalMeshCache ??= manifoldMesh(original!));
    const originalBvh = () => (originalBvhCache ??= bvhOf(originalMesh()));

    let toleranceMm: number;
    let target: SimplifyTargetInfo | undefined;
    let trianglesAfter: number, volumeAfterLocal: number, genusAfter: number, bodiesAfter: number;
    let deviation = { maxMm: 0, samples: 0 };
    let chosen: Candidate | null = null;
    let pool: CandidatePool | null = null;
    let input: MeshoptInput | null = null;
    let chosenLevel: number = SIMPLIFY_ERROR_GRID.levels;
    /** «Por tolerancia» sin resultado porque ni el nivel más fino cumple: la tolerancia mínima que sí da resultado. */
    let floorMm: number | undefined;
    if (lossless) {
      toleranceMm = LOSSLESS_LIMITS.toleranceMm;
      opts.onProgress?.('simplify:1/1');
      // Las astillas de volumen ~0 que deja un cuello cerrado (pelusa: 6 triángulos con volumen negativo) se descartan
      // antes de contar cuerpos y de medir, con el umbral de la vía con pérdida tomado en valor absoluto.
      simplified = dropFlatBodies(wasm, original.simplify(toleranceMm / maxScale), true);
      if (simplified.isEmpty() || simplified.numTri() === 0 || !(simplified.volume() > 0)) {
        throw new EngineError('MESH_EMPTY', { operation: 'simplify_mesh' });
      }
      trianglesAfter = simplified.numTri();
      volumeAfterLocal = simplified.volume();
      ({ genus: genusAfter, bodies: bodiesAfter } = genusAndBodies(simplified));
      throwIfAborted(opts.signal);
      opts.onProgress?.('simplify:verify');
      throwIfAborted(opts.signal);
      if (trianglesAfter < trianglesBefore) {
        const dev = sampledDeviation(originalMesh(), manifoldMesh(simplified), SIMPLIFY_WARN_LIMITS.maxDeviationSamples, originalBvh());
        deviation = { maxMm: dev.maxMm * maxScale, samples: dev.samples };
      }
    } else {
      input = meshoptInputOf(original, registry !== null);
      pool = new CandidatePool({
        wasm, input, originalMesh: originalMesh(), originalBvh, maxScale, opts,
        progressMax: request.mode === 'target' ? SIMPLIFY_WARN_LIMITS.targetMaxIterations : TOLERANCE_PROGRESS_MAX,
      });
      if (request.mode === 'target') {
        const wanted = resolveTargetTriangles(request, trianglesBefore);
        if (wanted >= trianglesBefore) {
          // Ya tiene esa cantidad o menos: nada que reducir (`no_reduction`), sin intentos ni «meta no alcanzada».
          target = { triangles: wanted, reached: false, iterations: 0, stoppedBy: 'range' };
        } else {
          const found = searchByCount(pool, wanted, trianglesBefore, genusBefore);
          chosen = found.best;
          target = found.info;
        }
      } else {
        const found = searchByTolerance(pool, userTol!, { trianglesBefore });
        chosen = found.best;
        chosenLevel = found.level;
        floorMm = found.floorMm;
      }
      throwIfAborted(opts.signal);
      opts.onProgress?.('simplify:verify');
      throwIfAborted(opts.signal);
      if (chosen) {
        // Lo informado es la desviación densa (todos los vértices y puntos por área, en ambos sentidos).
        pool.dense(chosen);
        throwIfAborted(opts.signal);
        deviation = { maxMm: chosen.denseMm!, samples: chosen.denseSamples ?? 0 };
      }
      trianglesAfter = chosen?.triangles ?? trianglesBefore;
      volumeAfterLocal = chosen?.volume ?? volumeBefore;
      genusAfter = chosen?.genus ?? genusBefore;
      bodiesAfter = chosen?.bodies ?? bodiesBefore;
      toleranceMm = request.mode === 'tolerance' ? userTol! : reproducingToleranceMm(deviation.maxMm);
    }
    const noReduction = !(trianglesAfter < trianglesBefore);
    const measured = {
      genusBefore,
      genusAfter,
      volumeChangePct: pctOf(volumeAfterLocal),
      maxDeviationMm: deviation.maxMm,
    };
    const warnings = noReduction ? [] : lossless
      ? thresholdWarnings(measured, opts.losslessLimits ?? LOSSLESS_LIMITS)
      : noticeWarnings(measured, size);
    if (noReduction) warnings.push('no_reduction');
    if (target && !target.reached && target.triangles < trianglesBefore) warnings.push('target_not_reached');
    // Con piso, un solo mensaje con la cifra (sin el intento extra que decide `tolerance_stalled`).
    if (floorMm !== undefined) warnings.push('tolerance_floor');
    else if (request.mode === 'tolerance' && input && toleranceStalled(input, trianglesBefore, trianglesAfter)) warnings.push('tolerance_stalled');
    if (!noReduction && bodiesAfter > bodiesBefore) warnings.push('bodies_split');
    // «Sin pérdida»: lo que pasó sus límites es a la vez aviso y motivo de rechazo (los mismos números).
    const rejectedBy = lossless && !noReduction ? warnings.filter((c) => c !== 'target_not_reached') : [];
    // Resultado destructivo (agujeros perdidos, volumen o desviación sobre el tope severo, o menos triángulos que el
    // mínimo): según `onDestructive` se aplica la versión segura útil en su lugar (por defecto), no se aplica nada o se
    // aplica igual. Lo que solo pasa los topes de aviso se aplica tal cual, con `warnings`.
    const destructive = noReduction || lossless ? [] : destructiveReasons({ ...measured, triangles: trianglesAfter }, size);
    const limits = lossless ? undefined : partLimits(size, measured.genusAfter);
    const policy = onDestructiveOf(request);
    const force = destructive.length > 0 && policy === 'force';
    let safe: SimplifySafeAlternative | null | undefined;
    let safeCandidate: Candidate | null = null;
    if (destructive.length > 0 && !force && pool) {
      // La segura sale de la escala fija (bajo el nivel pedido en «Por tolerancia») y se reproduce con «Por tolerancia»
      // a su `toleranceMm`.
      // Lo barato (género, volumen, triángulos) con desviación 0, y el tope de desviación densa sobre el que el
      // candidato pasa a ser destructivo: los mismos números (densos) que se informan.
      const cheapDestructive = (c: Candidate) => destructiveReasons({
        genusBefore, genusAfter: c.genus, volumeChangePct: pctOf(c.volume), maxDeviationMm: 0, triangles: c.triangles,
      }, size).length > 0;
      const deviationLimit = (c: Candidate) => Math.min(
        destructiveDeviationMm(size), c.genus < genusBefore ? SIMPLIFY_HOLE_LOSS_MIN_DEVIATION_MM : Infinity,
      );
      const below = request.mode === 'tolerance' ? chosenLevel : SIMPLIFY_ERROR_GRID.levels;
      const found = findSafeOnLevels(pool, below, trianglesBefore, cheapDestructive, deviationLimit, reproducingToleranceMm, trianglesAfter);
      safeCandidate = found && isUsefulSafeReduction(found.candidate.triangles, trianglesBefore) ? found.candidate : null;
      safe = found && safeCandidate ? {
        toleranceMm: found.toleranceMm,
        triangles: safeCandidate.triangles,
        volumeAfterMm3: safeCandidate.volume * volumeScale,
        volumeChangePct: pctOf(safeCandidate.volume),
        genusAfter: safeCandidate.genus,
        maxDeviationMm: pool.dense(safeCandidate),
        bodiesAfter: safeCandidate.bodies,
      } : null;
    }
    const useSafe = destructive.length > 0 && policy === 'safe' && safe != null;
    const blocked = destructive.length > 0 && !force && !useSafe;
    const applied = !noReduction && rejectedBy.length === 0 && !blocked;
    let report: SimplifyReport = {
      mode: request.mode,
      applied,
      appliedVariant: applied ? 'requested' : 'none',
      toleranceMm,
      ...(request.mode === 'tolerance' ? { askedToleranceMm: userTol! } : {}),
      ...(floorMm !== undefined ? { toleranceFloorMm: floorMm } : {}),
      trianglesBefore,
      trianglesAfter,
      volumeBeforeMm3,
      volumeAfterMm3: volumeAfterLocal * volumeScale,
      ...measured,
      bodiesBefore,
      bodiesAfter,
      deviationSamples: deviation.samples,
      warnings,
      rejectedBy,
      ...(target ? { target } : {}),
      destructive,
      ...(limits ? { limits } : {}),
      ...(destructive.length > 0 && limits ? { destructiveLimitMm: limits.destructiveDeviationMm } : {}),
      ...(safe !== undefined ? { safe } : {}),
      ...(force ? { forced: true } : {}),
      engine: lossless ? 'manifold' : 'meshoptimizer',
      ms: 0,
    };
    if (useSafe && safe) report = withSafeApplied(report, safe, size);
    // La búsqueda se cortó por su presupuesto: lo entregado es lo mejor válido que alcanzó a hallar.
    if (pool?.exhausted) report.warnings.push('search_budget');
    // El sólido entregado se rehace del candidato elegido (meshoptimizer es determinista) y ya pasó la verificación.
    if (applied && pool) simplified = pool.build(useSafe && safeCandidate ? safeCandidate : chosen!);
    // Mismo sistema local que la original (sin recentrar ni apoyar en la cama): la pieza queda donde estaba en el
    // mundo con la misma posición, giro y escala.
    const mesh = applied && simplified ? manifoldToMeshData(simplified, registry?.idToColor) : null;
    report.ms = Math.round(now() - t0);
    return { mesh, report };
  } finally {
    original?.delete();
    simplified?.delete();
  }
}
