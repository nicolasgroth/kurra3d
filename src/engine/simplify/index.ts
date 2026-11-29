/**
 * @file src/engine/simplify/index.ts
 * @description Punto de entrada de Simplificar con verificación (modos, informe, avisos, escala de error de
 * meshoptimizer y desviación muestreada).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

export * from './simplifyTypes';
export { bodyGenus, genusAndBodies } from './simplifyGenus';
export {
  destructiveReasons, destructiveDeviationMm, isUsefulSafeReduction, noticeDeviationMm, noticeReasons, partLimits,
  worldDiagonalMm, worldPartSize, type PartSize,
} from './simplifySafety';
export { SIMPLIFY_ERROR_GRID, SIMPLIFY_SEARCH_BUDGET, errorLevelMm, nearestErrorLevel } from './simplifyCandidates';
export { simplifyMeshDetailed, resolveTargetTriangles, reproducingToleranceMm, type SimplifyDetailedResult } from './simplifyDetailed';
export { sampledDeviation, manifoldMesh, bvhOf, maxDistanceTo, type SampledDeviation } from './simplifyDeviation';
