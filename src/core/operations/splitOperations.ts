/**
 * @file src/core/operations/splitOperations.ts
 * @description Operaciones puras de "dividir para imprimir": plan (solo lectura) y ejecución, que
 * reemplaza el objeto por sus piezas armadas en su lugar (`assembly`), con nombre por código de
 * rejilla (`ResultNaming.splitPart`), y deja en `metadata.split` la transformación de armado, la de
 * impresión con su placa virtual (`layoutSplitParts`) y las etiquetas de sus uniones. El paso a la escena
 * (`splitPartsToScene`) lo comparte Dividir por zonas, con otro nombre por pieza.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as engine from '../../engine';
import { engineWarning } from '../../engine/engineErrors';
import { OPERATION_DEFAULTS } from '../../engine/operationLimits';
import type { SceneObject, SplitDowelMetadata, SplitPartMetadata } from '../../types/kura';
import { buildWith, change, type OperationContext, type SceneChange } from './operationTypes';

/** Opciones de la ejecución en la escena. */
export interface ExecuteBedSplitOptions extends Omit<engine.BedSplitExecuteOptions, 'onProgress'> {
  /** Cama para la disposición de impresión (placas virtuales). */
  bed: engine.SplitBed;
  layout?: engine.SplitLayoutOptions;
}

/** Resultado de la ejecución (además del `SceneChange`). */
export interface ExecuteBedSplitResult {
  parts: SceneObject[];
  joints: engine.SplitJoint[];
  /** Lotes de tarugos sueltos (objetos aparte en la escena, nombrados con `ResultNaming.looseDowel`). */
  looseDowels: Array<{ id: string; name: string; diameterMm: number; lengthMm: number; count: number }>;
  plateCount: number;
  sourceVolumeMm3: number;
  /** Solo si la malla se cruza consigo misma: el sólido real, contra el que se comparan las piezas (mm³). */
  solidVolumeMm3?: number;
  clearanceVolumeMm3: number;
  engravedVolumeMm3: number;
  /** Resumen de la validación de armado (orden, bloqueos, choques, firmeza, uniones pegadas por el arreglo). */
  assembly?: engine.AssemblySummary;
  elapsedMs: number;
}

/** Plan de división (no cambia la escena). */
export async function planSplitForBed(
  _ctx: OperationContext,
  obj: SceneObject,
  bed: engine.SplitBed,
  options: engine.BedSplitPlanOptions = {},
  assemblyPreview?: Omit<engine.BedSplitExecuteOptions, 'onProgress'>,
): Promise<engine.BedSplitPlan> {
  const planned = await engine.planBedSplit(obj, bed, options);
  // Modelos muy pesados: dividir tarda minutos; se propone simplificar antes (no se hace solo).
  const tris = obj.mesh.indices.length / 3;
  const plan = !planned.fitsWithoutCuts && tris >= OPERATION_DEFAULTS.heavyMesh.warnTriangles
    ? { ...planned, warnings: [...(planned.warnings ?? []), engineWarning('SPLIT_HEAVY_MESH', { tris })] }
    : planned;
  if (!assemblyPreview) return plan;
  const skip = previewSkip(obj, plan, assemblyPreview);
  if (skip === 'not-applicable') return plan;
  if (skip) return { ...plan, warnings: [...(plan.warnings ?? []), ...engine.previewSkippedWarnings(plan, skip, tris, PREVIEW_LIMITS)] };
  // Previa fiel: corre la división completa (sin tocar la escena) para contar las uniones que el
  // cierre de armado deja para pegar por orden de montaje o choque de conectores.
  const res = await engine.executeBedSplitGeometry(obj, plan, assemblyPreview);
  return { ...plan, assemblyPreview: { joints: res.joints.length, glueJoints: res.glueJoints }, jointPreview: engine.previewJoints(res) };
}

/** Celdas y triángulos hasta los que la previa ejecuta el plan (en estos casos corre en < 2 s). */
export const ASSEMBLY_PREVIEW_MAX_CELLS = 27;
export const ASSEMBLY_PREVIEW_MAX_TRIANGLES = 50_000;
const PREVIEW_LIMITS = { cells: ASSEMBLY_PREVIEW_MAX_CELLS, triangles: ASSEMBLY_PREVIEW_MAX_TRIANGLES };

/**
 * Por qué la previa no ejecuta el plan: `not-applicable` si no hay nada que medir (sin conector, cabe sin cortes,
 * validación apagada o sin ocupación medida); `cells` o `triangles` si el plan pasa el tope de la previa en vivo
 * (con aviso); `null` si corre.
 */
function previewSkip(obj: SceneObject, plan: engine.BedSplitPlan, exec: Omit<engine.BedSplitExecuteOptions, 'onProgress'>): 'not-applicable' | 'cells' | 'triangles' | null {
  const connector = exec.connector === undefined ? plan.connector : exec.connector;
  if (!connector || plan.fitsWithoutCuts || exec.validateAssembly === false) return 'not-applicable';
  const cells = plan.counts.x * plan.counts.y * plan.counts.z;
  if (cells > ASSEMBLY_PREVIEW_MAX_CELLS) return 'cells';
  // Con planos inclinados la ocupación nunca es exacta (no funde fragmentos), por diseño y no por tamaño: el
  // tope de celdas y triángulos decide igual que con planos rectos.
  const measured = plan.occupancy !== undefined && (plan.occupancy.exact || plan.planes.some((p) => p.normal));
  if (!measured) return 'not-applicable';
  return obj.mesh.indices.length / 3 > ASSEMBLY_PREVIEW_MAX_TRIANGLES ? 'triangles' : null;
}

/**
 * Divide `obj` según `plan`. Las piezas quedan armadas en su lugar; su ubicación de impresión va en
 * `metadata.split.print`. Avisa el avance por corte con `ctx.onProgress('cut:i/n')`.
 */
export async function executeBedSplit(
  ctx: OperationContext,
  obj: SceneObject,
  plan: engine.BedSplitPlan,
  options: ExecuteBedSplitOptions,
): Promise<{ result: ExecuteBedSplitResult; change: SceneChange }> {
  const { bed, layout, ...exec } = options;
  const res = await engine.executeBedSplitGeometry(obj, plan, {
    ...exec,
    onProgress: (done, total) => ctx.onProgress?.(`cut:${done}/${total}`),
  });
  return splitPartsToScene(ctx, obj, res, { bed, layout, warnings: plan.warnings ?? [], name: (part) => ctx.naming.splitPart(obj, part.code) });
}

/** Cómo pasar a la escena el resultado de una división (la de Dividir y la de Dividir por zonas). */
export interface SplitSceneOptions {
  bed: engine.SplitBed;
  layout?: engine.SplitLayoutOptions;
  /** Avisos previos a la ejecución (los del plan), antes de los de la ejecución. */
  warnings: readonly engine.EngineWarning[];
  /** Nombre de cada pieza. */
  name: (part: engine.SplitPart, index: number) => string;
}

/**
 * Piezas armadas en su lugar con `metadata.split` (código, armado, impresión en su placa virtual, uniones), tarugos
 * sueltos al costado y el `SceneChange` que reemplaza `obj` por todo eso.
 */
export function splitPartsToScene(
  ctx: OperationContext,
  obj: SceneObject,
  res: engine.BedSplitResult,
  options: SplitSceneOptions,
): { result: ExecuteBedSplitResult; change: SceneChange } {
  const { bed, layout: layoutOptions } = options;
  const layout = engine.layoutSplitParts(res.parts, bed, layoutOptions);
  const parts = res.parts.map((part, i) => {
    const print = layout.placements[i];
    const split: SplitPartMetadata = {
      groupId: obj.id,
      code: part.code,
      cell: part.cell,
      assembly: part.assembly,
      print: { position: print.position, rotation: print.rotation, plate: print.plate, downFace: print.downFace },
      jointLabels: part.jointLabels,
      jointPartners: res.joints
        .filter((j) => j.a.code === part.code || j.b.code === part.code)
        .map((j) => ({ label: j.label, code: j.a.code === part.code ? j.b.code : j.a.code })),
      ...(part.assemblyStep !== undefined ? { assemblyStep: part.assemblyStep, insertDirection: part.insertDirection } : {}),
      joints: res.joints.filter((j) => j.a.code === part.code || j.b.code === part.code).map(engine.jointRecord),
    };
    const built = buildWith(ctx, {
      name: options.name(part, i),
      source: 'cut_part',
      mesh: part.mesh,
      position: part.assembly.position,
      rotation: part.assembly.rotation,
      color: obj.color,
      materialPreset: obj.materialPreset,
    });
    return { ...built, metadata: { split } };
  });
  // Tarugos sueltos: un objeto por medida, de pie y al costado del modelo armado
  let x = Math.max(...res.parts.map((p) => p.bounds.max[0]), obj.position[0]) + 10;
  const dowels = res.looseDowels.map((d) => {
    const built = buildWith(ctx, {
      name: ctx.naming.looseDowel(d.diameterMm, d.lengthMm, d.count),
      source: 'cut_part',
      mesh: d.mesh,
      position: [x + Math.sqrt(d.count) * (d.diameterMm + 3) / 2, Math.min(...res.parts.map((p) => p.bounds.min[1])), obj.position[2]],
      rotation: [0, 0, 0],
      color: obj.color,
      materialPreset: obj.materialPreset,
    });
    x += Math.sqrt(d.count) * (d.diameterMm + 3) + 10;
    const splitDowel: SplitDowelMetadata = { groupId: obj.id, diameterMm: d.diameterMm, lengthMm: d.lengthMm, count: d.count };
    return { ...built, metadata: { splitDowel } };
  });
  return {
    result: {
      parts,
      joints: res.joints,
      looseDowels: dowels.map((o) => ({ id: o.id, name: o.name, ...o.metadata.splitDowel })),
      plateCount: layout.plateCount,
      sourceVolumeMm3: res.sourceVolumeMm3,
      ...(res.solidVolumeMm3 !== undefined ? { solidVolumeMm3: res.solidVolumeMm3 } : {}),
      clearanceVolumeMm3: res.clearanceVolumeMm3,
      engravedVolumeMm3: res.engravedVolumeMm3,
      assembly: res.assembly ? engine.summarizeAssembly(res.assembly) : undefined,
      elapsedMs: res.elapsedMs,
    },
    change: change({ added: [...parts, ...dowels], removedIds: parts.length > 0 ? [obj.id] : [], warnings: [...options.warnings, ...res.warnings] }),
  };
}
