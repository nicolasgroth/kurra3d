/**
 * @file src/engine/split/splitJointPreview.ts
 * @description Firmeza prevista de cada unión para el resumen de "dividir para imprimir": reduce el resultado
 * de la ejecución (`BedSplitResult`) a los datos que la interfaz muestra antes de dividir. No calcula nada nuevo:
 * copia `SplitJoint.strength` y las uniones débiles del informe de armado. Si la previa no se ejecuta por el tope de
 * celdas o triángulos, `previewSkippedWarnings` lo dice en el plan (con el motivo) y anticipa, con la sección de
 * cada plano ya medida, las uniones que pueden quedar para pegar por sección angosta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { engineWarning, type EngineWarning } from '../engineErrors';
import type { BedSplitPlan, BedSplitResult, SplitPreviewJoint } from './splitTypes';

/** Datos por unión (en el orden de `res.joints`) para `BedSplitPlan.jointPreview`. */
export function previewJoints(res: Pick<BedSplitResult, 'joints' | 'assembly'>): SplitPreviewJoint[] {
  const weak = new Map((res.assembly?.weak ?? []).map((w) => [w.joint, w]));
  return res.joints.map((j) => {
    const w = weak.get(j.label);
    return {
      label: j.label,
      a: j.a.code,
      b: j.b.code,
      axis: j.axis,
      position: j.position,
      kind: j.kind,
      // El solape no guarda conector aplicado (`connector: null`), pero la unión es de solape
      connectorType: j.connector?.type ?? (j.kind === 'lap' ? 'lap' : null),
      strength: j.strength ?? {
        level: 'glue', reasons: ['no-connector'], count: 0, sizeMm: 0, depthMm: 0, areaRatio: 0,
        islands: j.islands.length, islandsCovered: 0, shrunk: [], discarded: [],
      },
      widthMm: j.islands.reduce((m, i) => Math.max(m, i.minWidthMm), 0),
      weak: w && j.kind === 'connector' ? { measuredMm: w.measuredMm, recommendedMm: w.recommendedMm } : null,
    };
  });
}

/**
 * Avisos del plan cuando la firmeza por unión no se previó: `SPLIT_PREVIEW_SKIPPED` con el motivo (`cells` o
 * `triangles`, medida y tope) y, si hay planos cuya sección no admite el conector (`admitsConnectors`, la misma medida
 * que el resumen), `SPLIT_PREVIEW_NARROW_JOINTS` con cuántas uniones caen en ellos (pueden quedar para pegar; se
 * confirma al dividir). Sin ejecutar la división: solo datos del plan.
 */
export function previewSkippedWarnings(
  plan: BedSplitPlan, reason: 'cells' | 'triangles', triangles: number, max: { cells: number; triangles: number },
): EngineWarning[] {
  const cells = plan.counts.x * plan.counts.y * plan.counts.z;
  const out = [engineWarning('SPLIT_PREVIEW_SKIPPED', { reason, cells, maxCells: max.cells, triangles, maxTriangles: max.triangles })];
  const c = plan.connector;
  if (!c || c.type === 'lap') return out;
  const narrow = plan.planes.map((p, i) => ({ p, i })).filter(({ p }) => !p.admitsConnectors);
  const joints = narrow.reduce((n, { i }) => n + (plan.occupancy?.jointsPerPlane[i] ?? 0), 0);
  if (narrow.length > 0 && joints > 0) out.push(engineWarning('SPLIT_PREVIEW_NARROW_JOINTS', { count: joints, planes: narrow.length }));
  return out;
}
