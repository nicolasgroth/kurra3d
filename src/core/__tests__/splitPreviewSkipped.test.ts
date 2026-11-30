/**
 * @file src/core/__tests__/splitPreviewSkipped.test.ts
 * @description Cuando la previa de armado de "dividir para imprimir" no se ejecuta por el tope de celdas o de
 * triángulos, el plan lo dice (`SPLIT_PREVIEW_SKIPPED`, con el motivo y las medidas) en vez de quedar sin
 * `jointPreview` en silencio, y anticipa con la sección de cada plano las uniones que pueden quedar para pegar por
 * sección angosta (`SPLIT_PREVIEW_NARROW_JOINTS`): una cáscara de 4 mm de más de 50 mil triángulos lo avisa antes de
 * dividir, igual que la misma cáscara liviana lo anticipa con la previa.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import { createPrimitiveMesh, initManifoldEngine, manifoldToMeshData } from '../../engine';
import type { SplitConnectorOptions } from '../../engine';
import * as ops from '../operations';
import { ASSEMBLY_PREVIEW_MAX_CELLS, ASSEMBLY_PREVIEW_MAX_TRIANGLES } from '../operations/splitOperations';
import { createKeyedNaming } from '../scene/resultNames';
import { APP_BUILD_POLICY, buildSceneObject } from '../scene/sceneObjects';

const naming = createKeyedNaming((key) => key, { color: (hex) => hex, structure: (_r, id) => id });
let counter = 0;
const ctx: ops.OperationContext = { policy: APP_BUILD_POLICY, newId: () => `s_${++counter}`, naming };
const DOWEL: SplitConnectorOptions = { type: 'dowel', size: 3, depth: 6, tolerance: 0.25, count: 2 };
const exec = { connector: DOWEL, labels: 'none' as const };

beforeAll(async () => {
  await initManifoldEngine();
}, 60_000);

describe('previa de armado omitida por el tope', () => {
  it('muchas celdas (caja de 12 triángulos en cama chica): aviso con motivo «cells», sin firmeza prevista', async () => {
    const mesh = await createPrimitiveMesh('box', { width: 160, height: 80, depth: 160 });
    const box = buildSceneObject({ id: 'caja', name: 'Caja', source: 'primitive', mesh });
    const plan = await ops.planSplitForBed(ctx, box, { widthMm: 60, depthMm: 60, heightMm: 60 }, { connector: DOWEL }, exec);
    expect(plan.counts.x * plan.counts.y * plan.counts.z).toBeGreaterThan(ASSEMBLY_PREVIEW_MAX_CELLS);
    expect(plan.jointPreview).toBeUndefined();
    const w = (plan.warnings ?? []).find((x) => x.code === 'SPLIT_PREVIEW_SKIPPED');
    expect(w?.params.reason).toBe('cells');
    expect(w?.params.maxCells).toBe(ASSEMBLY_PREVIEW_MAX_CELLS);
    // Caja maciza: todas las secciones admiten conector, nada que anticipar
    expect((plan.warnings ?? []).map((x) => x.code)).not.toContain('SPLIT_PREVIEW_NARROW_JOINTS');
  }, 120_000);

  it('cáscara de 4 mm sobre el tope de triángulos: aviso con motivo «triangles» y uniones de sección angosta anticipadas', async () => {
    const wasm = await initManifoldEngine();
    const outer = wasm.Manifold.sphere(60, 240);
    const inner = wasm.Manifold.sphere(56, 240);
    const shell = outer.subtract(inner).translate([0, 60, 0]);
    const mesh = manifoldToMeshData(shell);
    for (const m of [outer, inner, shell]) m.delete();
    const obj = buildSceneObject({ id: 'cascara', name: 'Cáscara', source: 'primitive', mesh });
    expect(mesh.indices.length / 3).toBeGreaterThan(ASSEMBLY_PREVIEW_MAX_TRIANGLES);
    const plan = await ops.planSplitForBed(ctx, obj, { widthMm: 100, depthMm: 100, heightMm: 100 }, { connector: DOWEL }, exec);
    expect(plan.counts.x * plan.counts.y * plan.counts.z).toBeLessThanOrEqual(ASSEMBLY_PREVIEW_MAX_CELLS);
    expect(plan.jointPreview).toBeUndefined();
    const codes = (plan.warnings ?? []).map((x) => x.code);
    expect(codes).toContain('SPLIT_PREVIEW_SKIPPED');
    expect(plan.warnings!.find((x) => x.code === 'SPLIT_PREVIEW_SKIPPED')!.params.reason).toBe('triangles');
    const narrow = plan.warnings!.find((x) => x.code === 'SPLIT_PREVIEW_NARROW_JOINTS');
    expect(narrow).toBeDefined();
    expect(Number(narrow!.params.count)).toBe(plan.occupancy!.joints);
  }, 180_000);
});
