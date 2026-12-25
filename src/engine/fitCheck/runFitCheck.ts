/**
 * @file src/engine/fitCheck/runFitCheck.ts
 * @description "Comprobar encaje" de punta a punta (solo lectura): cuerpos efectivos con las restas
 * pendientes aplicadas en copia, fase ancha por cajas, fase fina por par (choque exacto con Manifold, medido por su
 * espesor real y que bajo `FIT_MIN_OVERLAP_MM` es contacto, o aproximado por BVH si una malla no cierra; holgura por
 * distancia mínima acotada, 0 si hay volumen en común sin choque), clasificación (dos piezas que solo se tocan en una
 * arista o un punto no son un encaje justo: salen bien, con el consejo que lo dice),
 * recomendaciones (sin ofrecer mover una pieza encerrada: `tightEscape.ts`) e informe en ejes del usuario. Cancelable
 * (cooperativo en proceso; en el Worker se termina el Worker) y con progreso. Nunca modifica los objetos de entrada.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type * as THREE from 'three';
import { toUserBox, toUserVector } from '../../core/scene/displayAxes';
import type { Vec3 } from '../../types/kura';
import { initManifoldEngine } from '../manifoldKernel';
import { requireOperationRange } from '../engineErrors';
import { OPERATION_DEFAULTS, OPERATION_RANGES } from '../operationLimits';
import { broadPhasePairs, possiblePairCount } from './broadPhase';
import { contactHasArea, standApart } from './cutContact';
import { areCutJointPartners, CUT_JOINT_MAX_OVERLAP_MM, sameCutAssembled } from './cutJoint';
import { disposeBodies, FIT_SIMPLIFY_TOLERANCE_MM, manifoldForPair, prepareBodies, surfaceForPair, type PreparedBody } from './fitBodies';
import type {
  FitCheckHooks, FitCheckInput, FitCheckOptions, FitCheckReport, FitMessage, FitPairResult, FitPairStatus, ResolvedFitCheckOptions,
} from './fitCheckTypes';
import { edgeContactRecommendation, interferenceRecommendation, isEdgeContact, r2, summaryMessage, tightRecommendation, worstPair } from './fitRecommendations';
import { dominantDirection, estimateResolution } from './fitResolution';
import { approximateInterference } from './pairApprox';
import { tightEscape } from './tightEscape';
import { closestPoints, exactInterference, minSide, type InternalInterference } from './pairGeometry';

/** Cancelación de una comprobación en proceso. */
export class FitCheckCancelledError extends Error {
  readonly code = 'cancelled' as const;
  constructor() {
    super('Fit check cancelled');
    this.name = 'FitCheckCancelledError';
  }
}

const D = OPERATION_DEFAULTS.fitCheck;
const R = OPERATION_RANGES.fitCheck;

/** Opciones con defaults y rangos de la fuente única (`operationLimits`). */
export function resolveFitCheckOptions(o: FitCheckOptions = {}): ResolvedFitCheckOptions {
  const clearanceTargetMm = requireOperationRange('clearanceTargetMm', o.clearanceTargetMm, R.clearanceTargetMm, D.clearanceTargetMm);
  return {
    applyPendingSubtractions: o.applyPendingSubtractions ?? true,
    clearanceTargetMm,
    searchMm: requireOperationRange('searchMm', o.searchMm, R.searchMm, Math.max(D.searchFactor * clearanceTargetMm, D.minSearchMm)),
    maxPairs: requireOperationRange('maxPairs', o.maxPairs, R.maxPairs, D.maxPairs),
    maxTrianglesPerPair: requireOperationRange('maxTrianglesPerPair', o.maxTrianglesPerPair, R.maxTrianglesPerPair, D.maxTrianglesPerPair),
    timeBudgetMs: requireOperationRange('timeBudgetMs', o.timeBudgetMs, R.timeBudgetMs, D.timeBudgetMs),
  };
}

const r3 = (v: number) => Math.round(v * 1000) / 1000 + 0;
/** Volumen informado: 3 decimales, o 2 cifras significativas si es menor que 0,001 mm³ (nunca «0» en un choque). */
const reportedVolume = (v: number) => (v >= 0.001 ? r3(v) : Number(v.toPrecision(2)));
const vec = (v: THREE.Vector3): Vec3 => toUserVector([v.x, v.y, v.z]).map(r2) as Vec3;
const userBox = (b: THREE.Box3) => {
  const u = toUserBox({ min: [b.min.x, b.min.y, b.min.z], max: [b.max.x, b.max.y, b.max.z] });
  return { min: u.min.map(r2) as Vec3, max: u.max.map(r2) as Vec3 };
};

/** `checkCancel` lanza `FitCheckCancelledError` si se pidió cancelar (se revisa entre las pruebas de «separa»). */
function evaluatePair(a: PreparedBody, b: PreparedBody, opts: ResolvedFitCheckOptions, notes: FitMessage[], checkCancel: () => void): FitPairResult {
  const names = { a: a.name, b: b.name };
  const exact = Boolean(a.manifold && b.manifold);
  const simplify = exact && a.triangles + b.triangles > opts.maxTrianglesPerPair;
  let inter: InternalInterference | null;
  // Volumen en común sin choque (contacto bajo el mínimo): la holgura es 0 aunque las superficies no se crucen.
  let overlaps = false;
  // Contacto cuya intersección es hueca (pieza encerrada en una cavidad cerrada): el consejo no ofrece moverla.
  let enclosed = false;
  const surfaces = () => [surfaceForPair(a, simplify), surfaceForPair(b, simplify)] as const;
  const solids = exact ? { a: manifoldForPair(a, simplify)!, b: manifoldForPair(b, simplify)!, surfaces, beforeProbe: checkCancel } : undefined;
  if (solids) {
    ({ clash: inter, overlaps, enclosed } = exactInterference(solids.a, solids.b, surfaces));
    if (simplify) notes.push({ key: 'fitCheck.note.simplified', params: { a: a.name, b: b.name, toleranceMm: FIT_SIMPLIFY_TOLERANCE_MM } });
  } else {
    inter = approximateInterference(a, b);
  }
  const base = {
    aId: a.id, bId: b.id, aName: a.name, bName: b.name,
    kind: a.reference || b.reference ? 'reference-solid' as const : 'solid-solid' as const,
    approximate: !exact, simplified: simplify,
  };
  const partners = areCutJointPartners(a.cut, b.cut);
  // Mismo corte y en armado sin ser pareja (diagonal de una rejilla): es contacto del corte si no se tocan con área.
  const crossing = !partners && sameCutAssembled(a.cut, b.cut);
  let edgeOnly: boolean | undefined;
  const cutEdgeContact = () => (edgeOnly ??= !contactHasArea(a, b, opts.clearanceTargetMm, CUT_JOINT_MAX_OVERLAP_MM));
  // Profundidad: espesor real en el cálculo exacto; lado menor de la zona en el aproximado (mallas que no cierran).
  const depthMm = inter ? (inter.depthMm ?? minSide(inter.zone)) : null;
  const thin = depthMm !== null && depthMm <= CUT_JOINT_MAX_OVERLAP_MM;
  const faceContact = thin && (partners || (crossing && cutEdgeContact()));
  if (inter && !faceContact) {
    const center = inter.zone.getCenter(inter.zone.min.clone());
    const point = vec(center);
    const resolution = estimateResolution(a, b, inter.zone, { depthMm: depthMm!, pushA: inter.pushA }, opts.clearanceTargetMm, solids);
    return {
      ...base, status: 'interferes', clearanceMm: 0, closest: null,
      interference: {
        volumeMm3: reportedVolume(inter.volumeMm3), zoneBox: userBox(inter.zone), point, approximate: inter.approximate,
        ...(inter.crossingTriangles !== undefined ? { crossingTriangles: inter.crossingTriangles } : {}),
        // Espesor real con 3 decimales (el mínimo de contacto es 0,01 mm); la ruta aproximada sigue con 2.
        depthMm: inter.approximate ? r2(depthMm!) : r3(depthMm!),
      },
      recommendation: interferenceRecommendation(names, inter.volumeMm3, point, resolution),
    };
  }
  const near = closestPoints(a, b, opts.searchMm);
  if (faceContact) return { ...base, status: 'cutJoint', interference: null, clearanceMm: 0, closest: null, recommendation: null };
  if (!near) return { ...base, status: 'far', interference: null, clearanceMm: null, closest: null, recommendation: null };
  // Pareja del mismo corte en posición de armado (o del mismo corte tocándose solo en una arista o un punto): se tocan
  // a propósito, no es un problema de holgura.
  const gap = overlaps ? 0 : near.distance;
  const close = gap < opts.clearanceTargetMm;
  // Se tocan, o casi, solo en una arista o un punto y nada las traba: no hay cara de contacto, así que no es un encaje.
  const edgeTouch = close && !partners && !crossing && solids !== undefined && cutEdgeContact() && standApart(solids.a, solids.b);
  const status: FitPairStatus = !close || edgeTouch ? 'ok' : partners || (crossing && cutEdgeContact()) ? 'cutJoint' : 'tight';
  const mid = near.onA.clone().add(near.onB).multiplyScalar(0.5);
  const tightDirection = () => {
    const away = near.onA.clone().sub(near.onB);
    if (enclosed) return null;
    // En contacto no hay holgura que repartir: el consejo de siempre.
    if (r3(gap) === 0) return dominantDirection(away);
    checkCancel();
    return tightEscape(a, b, away, gap, opts.clearanceTargetMm);
  };
  return {
    ...base, status, interference: null, clearanceMm: r3(gap),
    closest: { onA: vec(near.onA), onB: vec(near.onB) },
    recommendation: status === 'tight'
      ? tightRecommendation(names, gap, opts.clearanceTargetMm, vec(mid), tightDirection())
      : edgeTouch ? edgeContactRecommendation(names, opts.clearanceTargetMm, vec(mid)) : null,
  };
}

const RANK: Record<FitPairStatus, number> = { interferes: 0, tight: 1, cutJoint: 2, ok: 3, far: 4 };
function comparePairs(p: FitPairResult, q: FitPairResult): number {
  if (RANK[p.status] !== RANK[q.status]) return RANK[p.status] - RANK[q.status];
  if (p.status === 'interferes') return q.interference!.volumeMm3 - p.interference!.volumeMm3;
  return (p.clearanceMm ?? Infinity) - (q.clearanceMm ?? Infinity);
}

/** Comprueba el encaje de `input.objects` (solo lectura). */
export async function runFitCheck(input: FitCheckInput, hooks: FitCheckHooks = {}): Promise<FitCheckReport> {
  const started = Date.now();
  const opts = resolveFitCheckOptions(input.options);
  const checkCancel = () => {
    if (hooks.shouldCancel?.()) throw new FitCheckCancelledError();
  };
  const step = (phase: string) => {
    hooks.onProgress?.(phase);
    checkCancel();
  };
  const wasm = await initManifoldEngine();
  const notes: FitMessage[] = [];
  const { bodies, subtractions } = prepareBodies(
    wasm, input.objects, input.negatives ?? [], opts.applyPendingSubtractions, notes, (i, n) => step(`prepare:${i + 1}/${n}`),
  );
  try {
    const possiblePairs = possiblePairCount(bodies);
    const candidates = broadPhasePairs(bodies, opts.searchMm);
    const pairs: FitPairResult[] = [];
    const limit = Math.min(candidates.length, opts.maxPairs);
    let timedOut = false;
    for (let c = 0; c < limit; c++) {
      step(`pair:${c + 1}/${limit}`);
      if (Date.now() - started > opts.timeBudgetMs) {
        timedOut = true;
        break;
      }
      const [i, j] = candidates[c];
      // A es la referencia si la hay; si no, el primero de la entrada.
      const [a, b] = bodies[j].reference && !bodies[i].reference ? [bodies[j], bodies[i]] : [bodies[i], bodies[j]];
      pairs.push(evaluatePair(a, b, opts, notes, checkCancel));
    }
    const evaluated = pairs.length;
    const skipped = candidates.length - evaluated;
    if (skipped > 0 && !timedOut) notes.push({ key: 'fitCheck.note.truncated', params: { evaluated, candidates: candidates.length } });
    if (timedOut) notes.push({ key: 'fitCheck.note.timeBudget', params: { evaluated, candidates: candidates.length, seconds: r2(opts.timeBudgetMs / 1000) } });
    pairs.sort(comparePairs);
    const count = (s: FitPairStatus) => pairs.filter((p) => p.status === s).length;
    return {
      version: 1,
      objectIds: bodies.map((b) => b.id),
      options: opts,
      pairs,
      summary: {
        objects: bodies.length,
        possiblePairs,
        broadPhaseCandidates: candidates.length,
        evaluatedPairs: evaluated,
        interferes: count('interferes'),
        tight: count('tight'),
        ok: count('ok'),
        cutJoints: count('cutJoint'),
        edgeContacts: pairs.filter(isEdgeContact).length,
        far: possiblePairs - candidates.length + count('far'),
        skipped,
        worst: worstPair(pairs),
        message: summaryMessage(bodies.length, possiblePairs, evaluated, pairs),
      },
      subtractions,
      truncated: skipped > 0,
      notes: dedupeNotes(notes),
      durationMs: Date.now() - started,
    };
  } finally {
    disposeBodies(bodies);
  }
}

function dedupeNotes(notes: FitMessage[]): FitMessage[] {
  const seen = new Set<string>();
  return notes.filter((n) => {
    const k = `${n.key}|${JSON.stringify(n.params)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
