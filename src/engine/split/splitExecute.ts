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
import type { EngineWarning } from '../engineErrors';
import { initManifoldEngine, meshDataToManifold } from '../manifoldKernel';
import { applyTransformToMesh } from '../primitives';
import { buildBodies, cellKey, contactSection, MIN_CONTACT_MM2, type Cell } from './splitBodies';
import { cutGridKey, cutIntoCells, gridOf, hasTiltedPlanes, planeSpecsOf, SPLIT_AXES } from './splitCells';
import { buildTiltedJoint, TiltRooms } from './splitTiltedJoint';
import { buildJoint } from './splitJoints';
import { completeSplit, type CompletedJointInput } from './splitComplete';
import { ConnectorRoom } from './splitConnectorRoom';
import { cutKey, recallCut, releaseCutCache, type CutCells } from './splitCutCache';
import { StageClock } from './splitStageClock';
import { forgetVoxelCache } from './validateAssembly';
import { SPLIT_DEFAULTS, splitPartCode } from './splitPlan';
import type { BedSplitExecuteOptions, BedSplitPlan, BedSplitResult } from './splitTypes';
import { OPERATION_DEFAULTS } from '../operationLimits';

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
  const recalled = recallCut(cutKey(world, obj.color, cutGridKey(plan)));
  let sourceVolume: number;
  let cells: CutCells;
  if (recalled) {
    sourceVolume = recalled.sourceVolume;
    cells = recalled.cells;
    // El avance por corte se informa igual (los cortes ya están hechos)
    for (let i = 0; i < totalCuts; i++) tick();
  } else {
    const source = meshDataToManifold(wasm, world, undefined, obj.color);
    sourceVolume = source.volume();
    cells = cutIntoCells(source, tilted ? specs : planesBy, tick);
  }
  releaseCutCache();
  clock.lap('cut');
  const { bodies, byCell, cache } = buildBodies(wasm, cells, bounds, { minFragmentMm3: minFragment, usable: plan.usableMm, codeOf }, warnings);
  clock.lap('bodies');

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
            const addsBefore = low.adds.length;
            const subsBefore = high.subs.length;
            const lowSubsBefore = low.subs.length;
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
            // Sólidos de conector o solape (sin la marca, que va al final de `high.subs`)
            const subsEnd = high.subs.length - (out.labelPlacement !== null ? 1 : 0);
            const lowSubsEnd = low.subs.length - (out.labelPlacement !== null ? 1 : 0);
            const solids = { adds: low.adds.slice(addsBefore), subs: high.subs.slice(subsBefore, subsEnd), lowSubs: low.subs.slice(lowSubsBefore, lowSubsEnd) };
            low.labels.push(label);
            high.labels.push(label);
            joints.push({
              label, axis, position: coord, low: low.id, high: hid, connector: out.used, connectorCenters: out.centers,
              kind: out.kind, lap: out.lap, islands: out.islands, contactAreaMm2: area, labelEngraved: out.labelPlacement !== null,
              labelPlacement: out.labelPlacement, labelHeightMm: out.labelHeightMm, strength: out.strength, clearance: out.clearance, solids,
              ...(out.magnets ? { magnets: out.magnets } : {}),
              ...(tiltSpec ? { normal: tiltSpec.normal } : {}),
            });
          } finally {
            contact?.delete();
          }
        }
      }
    }

    clock.lap('joints');
    return completeSplit({
      wasm, order, bodies, joints, connector, options, tilted, volumes: { source: sourceVolume, clearance, engraved }, warnings, clock, t0,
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
