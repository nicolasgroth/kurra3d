/**
 * @file src/engine/split/splitExecute.ts
 * @description Ejecución de "dividir para imprimir": corta el sólido mundial por los planos del plan
 * (`splitByPlane` en secuencia, X → Y → Z), separa cada celda en piezas de un solo cuerpo y funde los
 * fragmentos diminutos (`splitBodies.ts`), y arma una unión por cada par de piezas con contacto real a
 * través de un plano (`splitJoints.ts`: conectores, solape de borde en pared delgada y marca de
 * pareja). Machos y lengüetas van en la pieza baja; alojamientos y ranuras con holgura en la alta.
 * Todo en Manifold. La parte final (armado, mallas cerradas en `splitFinish.ts`, avisos y tarugos
 * sueltos) es `completeSplit` (`splitComplete.ts`), compartida con la división por zonas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { SceneObject } from '../../types/kura';
import { engineWarning, type EngineWarning } from '../engineErrors';
import { initManifoldEngine } from '../manifoldKernel';
import { applyTransformToMesh } from '../primitives';
import { buildBodies, cellKey, contactSection, MIN_CONTACT_MM2, type Cell } from './splitBodies';
import { cutGridKey, cutIntoCells, gridOf, hasTiltedPlanes, planeSpecsOf, SPLIT_AXES } from './splitCells';
import { buildTiltedJoint, TiltRooms } from './splitTiltedJoint';
import { buildJoint } from './splitJoints';
import { completeSplit, markJoint, recordJoint, type CompletedJointInput } from './splitComplete';
import { ConnectorRoom } from './splitConnectorRoom';
import { cutKey, recallCut, releaseCutCache, type CutCells } from './splitCutCache';
import { splitSourceSolid, unionKey, type ShellUnionInfo } from './splitShellUnion';
import { StageClock } from './splitStageClock';
import { forgetVoxelCache } from './validateAssembly';
import { SPLIT_DEFAULTS, splitPartCode } from './splitPlan';
import type { BedSplitExecuteOptions, BedSplitPlan, BedSplitResult } from './splitTypes';
import { ASSEMBLY_LIMITS, OPERATION_DEFAULTS } from '../operationLimits';

const AXES = SPLIT_AXES;

/**
 * Divide `obj` según `plan`. Devuelve piezas (malla local + transformación de armado), uniones con
 * etiqueta y conectores o solape aplicados, volúmenes de control y avisos tipados.
 */
export async function executeBedSplitGeometry(
  obj: SceneObject,
  plan: BedSplitPlan,
  options: BedSplitExecuteOptions = {},
): Promise<BedSplitResult> {
  const t0 = performance.now();
  const wasm = await initManifoldEngine();
  const connector = options.connector === undefined ? plan.connector : options.connector;
  const labels = options.labels ?? 'none';
  const labelPlacement = options.labelPlacement ?? 'auto';
  const labelDepth = options.labelDepthMm ?? SPLIT_DEFAULTS.labelDepthMm;
  const labelMin = options.labelMinHeightMm ?? SPLIT_DEFAULTS.labelMinHeightMm;
  const lapHeight = connector?.lapHeightMm ?? SPLIT_DEFAULTS.lapHeightMm;
  const minFragment = options.minFragmentMm3 ?? SPLIT_DEFAULTS.minFragmentMm3;
  const warnings: EngineWarning[] = [];
  const clock = new StageClock();
  const world = applyTransformToMesh(obj.mesh, obj.position, obj.rotation, obj.scale);
  const counts = [plan.counts.x, plan.counts.y, plan.counts.z];
  const { planesBy, bounds } = gridOf(plan);
  const totalCuts = planesBy[0].length + planesBy[1].length * counts[0] + planesBy[2].length * counts[0] * counts[1];
  let done = 0;
  const tick = () => options.onProgress?.(++done, totalCuts);
  const codeOf = (c: Cell) => splitPartCode(c, counts[2]);

  // 1. Cortes en secuencia (o los del plan, si es el mismo sólido y la misma rejilla) y piezas de un solo cuerpo
  const tilted = hasTiltedPlanes(plan);
  const specs = planeSpecsOf(plan);
  const unionPart = unionKey(obj.mesh, obj.color, options.shellUnionLimits, options.shellUnionOp);
  const recalled = recallCut(cutKey(world, obj.color, cutGridKey(plan), unionPart));
  let sourceVolume: number;
  let cells: CutCells;
  let union: ShellUnionInfo;
  if (recalled) {
    ({ sourceVolume, cells, union } = recalled);
    // El avance por corte se informa igual (los cortes ya están hechos)
    for (let i = 0; i < totalCuts; i++) tick();
  } else {
    // Las cáscaras que se cruzan se unen antes de cortar (`splitShellUnion.ts`). Sin corte guardado (plan con
    // `countOccupancy: false`, sin cortes, de otro tope, o ejecución sin el plan de esta sesión) la unión se repite
    // aquí: el plan ya la hizo para medir. Cuesta unos 2,3 µs por triángulo de las cáscaras que se tocan (1,9 M: 4,3 s)
    // y solo cuando hay cajas que se cruzan; guardar el sólido unido además de las celdas duplicaría la memoria.
    const source = splitSourceSolid(wasm, world, obj.color, obj.mesh, options.shellUnionLimits, options.shellUnionOp);
    sourceVolume = source.originalVolume;
    union = { realVolume: source.realVolume, warning: source.warning, invertedWarning: source.invertedWarning, paint: source.paint };
    cells = cutIntoCells(source.solid, tilted ? specs : planesBy, tick);
  }
  if (union.warning) warnings.push(union.warning);
  if (union.invertedWarning) warnings.push(union.invertedWarning);
  releaseCutCache();
  clock.lap('cut');
  const bodyOpts = { minFragmentMm3: minFragment, usable: plan.usableMm, codeOf };
  const { bodies, byCell, cache, cutVolumeMm3, overlapMm3 } = buildBodies(wasm, cells, bounds, bodyOpts, warnings);
  clock.lap('bodies');
  // Con las cáscaras unidas, lo cortado se compara con el sólido unido, que es el real
  const solidVolume = solidVolumeOf(union.realVolume ?? sourceVolume, cutVolumeMm3, overlapMm3, warnings) ?? union.realVolume;

  try {
    // 2. Uniones entre piezas con contacto real
    const joints: CompletedJointInput[] = [];
    // Planos inclinados: cada familia de planos paralelos registra sus conectores en su propio marco girado
    const tiltRooms = new TiltRooms();
    let clearance = 0;
    let engraved = 0;
    // Registro global: un conector nuevo deja la pared mínima a los de las demás uniones y al exterior
    const room = new ConnectorRoom();
    const order = [...bodies.values()].sort((p, q) => p.cell[2] - q.cell[2] || p.cell[1] - q.cell[1] || p.cell[0] - q.cell[0] || p.id - q.id);
    for (const low of order) {
      for (let a = 0; a < 3; a++) {
        const axis = AXES[a];
        const hc = [...low.cell] as Cell;
        hc[a]++;
        const coord = bounds[a][hc[a]];
        const spec = specs[a][hc[a] - 1];
        const tiltSpec = spec && (spec.normal[a] < 1 - 1e-12) ? spec : null;
        for (const hid of byCell.get(cellKey(hc)) ?? []) {
          const high = bodies.get(hid)!;
          const contact = tiltSpec ? null : contactSection(cache, low.id, hid, axis, coord);
          try {
            const label = String(joints.length + 1);
            const before = markJoint(low, high);
            const common = {
              low, high, axis, label, connector, lapHeightMm: lapHeight, labels, labelPlacement, labelDepthMm: labelDepth, labelMinHeightMm: labelMin,
              reinforce: options.reinforceWeakJoints ?? OPERATION_DEFAULTS.split.reinforceWeakJoints,
              dovetailThrough: options.assemblyAllowSurfaceChange === true,
            };
            let area: number;
            let out: Awaited<ReturnType<typeof buildJoint>>;
            if (tiltSpec) {
              const made = await buildTiltedJoint(wasm, common, tiltSpec, tiltRooms, warnings);
              if (!made) continue;
              ({ area, out } = made);
            } else {
              area = contact!.area();
              if (area <= MIN_CONTACT_MM2) continue;
              out = await buildJoint(wasm, { ...common, coord, span: bounds[a][hc[a] + 1] - coord, contact: contact!, bounds, room }, warnings);
            }
            clearance += out.clearance;
            engraved += out.engraved;
            joints.push(recordJoint(low, high, before, out, { label, axis, position: coord, contactAreaMm2: area, normal: tiltSpec?.normal }));
          } finally {
            contact?.delete();
          }
        }
      }
    }

    clock.lap('joints');
    return completeSplit({
      wasm, order, bodies, joints, connector, options, tilted, volumes: { source: sourceVolume, solid: solidVolume, clearance, engraved }, warnings, clock, t0,
      paint: union.paint,
    });
  } finally {
    forgetVoxelCache();
    cache.dispose();
    for (const b of bodies.values()) {
      b.m.delete();
      for (const h of [...b.adds, ...b.subs]) h.delete();
    }
  }
}

/**
 * Sólido real según lo que `buildBodies` encontró dos veces en las celdas (`overlapMm3`): lo cortado menos ese doble
 * conteo, o `undefined` si no hubo solape en las celdas. `source` es el volumen de referencia del corte: el del modelo
 * original, o el de la unión de sus cáscaras si se unieron antes de cortar (`splitShellUnion.ts`). Solo si hubo solape,
 * lo cortado se compara con `source` con la tolerancia de siempre: si el corte perdió o ganó material, avisa
 * `ASSEMBLY_VOLUME_MISMATCH`.
 */
function solidVolumeOf(source: number, cut: number, overlapMm3: number, warnings: EngineWarning[]): number | undefined {
  if (!(overlapMm3 > 0)) return undefined;
  const pct = source > 0 ? (100 * (cut - source)) / source : 0;
  if (Math.abs(pct) > ASSEMBLY_LIMITS.volumeTolerancePct) warnings.push(engineWarning('ASSEMBLY_VOLUME_MISMATCH', { pct }));
  return cut - overlapMm3;
}
