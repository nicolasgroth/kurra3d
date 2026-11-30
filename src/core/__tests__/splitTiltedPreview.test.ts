/**
 * @file src/core/__tests__/splitTiltedPreview.test.ts
 * @description La previa de armado de "dividir para imprimir" también corre con planos a mano inclinados cuando el
 * caso es barato (pocas celdas y triángulos): una caja de 12 triángulos trae `jointPreview` y `assemblyPreview` (la
 * firmeza en vivo existe antes de dividir, no el aviso de «modelo grande») y la previa cuenta las mismas uniones para
 * pegar que la ejecución, también cuando un plano inclinado se cruza con otro corte (el aviso previo de «para pegar»).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import { createPrimitiveMesh, initManifoldEngine } from '../../engine';
import type { SplitConnectorOptions, SplitManualCut } from '../../engine';
import type { SceneObject } from '../../types/kura';
import * as ops from '../operations';
import { createKeyedNaming } from '../scene/resultNames';
import { APP_BUILD_POLICY, buildSceneObject } from '../scene/sceneObjects';

const naming = createKeyedNaming((key) => key, { color: (hex) => hex, structure: (_r, id) => id });
let counter = 0;
const ctx: ops.OperationContext = { policy: APP_BUILD_POLICY, newId: () => `t_${++counter}`, naming };
const BED = { widthMm: 250, depthMm: 250, heightMm: 250 };
const DOWEL: SplitConnectorOptions = { type: 'dowel', size: 3, depth: 6, tolerance: 0.25, count: 1 };
let box: SceneObject;

beforeAll(async () => {
  await initManifoldEngine();
  const mesh = await createPrimitiveMesh('box', { width: 200, height: 200, depth: 60 });
  box = buildSceneObject({ id: 'box', name: 'Caja', source: 'primitive', mesh });
}, 60_000);

const CASES: Array<[string, SplitManualCut[], number]> = [
  ['un plano inclinado', [{ axis: 'x', positionMm: 0, tiltDeg: [20, 0] }], 0],
  // Anillo de 4 piezas: el orden de montaje obliga a pegar una sola
  ['inclinado que se cruza con un corte recto en otro eje', [{ axis: 'x', positionMm: 0, tiltDeg: [15, 0] }, { axis: 'y', positionMm: 100 }], 1],
];

describe('previa de armado con planos inclinados', () => {
  it.each(CASES)('%s: la caja de 12 triángulos trae la firmeza en vivo y la previa coincide con la ejecución', async (_name, manualCuts, glue) => {
    expect(box.mesh.indices.length / 3).toBe(12);
    const exec = { connector: DOWEL, labels: 'engraved' as const };
    const plan = await ops.planSplitForBed(ctx, box, BED, { connector: DOWEL, manualCuts }, exec);
    expect(plan.planes.some((p) => p.normal)).toBe(true);
    expect(plan.jointPreview).toBeDefined();
    expect(plan.assemblyPreview).toBeDefined();
    const { result } = await ops.executeBedSplit(ctx, box, plan, { ...exec, bed: BED });
    const glueJoints = result.joints.filter((j) => j.kind === 'glue').length;
    expect(glueJoints).toBe(glue);
    expect(plan.assemblyPreview).toEqual({ joints: result.joints.length, glueJoints });
    expect(plan.jointPreview!.map((j) => [j.label, j.kind, j.strength.level])).toEqual(
      result.joints.map((j) => [j.label, j.kind, j.strength?.level ?? 'glue']),
    );
  }, 120_000);
});
