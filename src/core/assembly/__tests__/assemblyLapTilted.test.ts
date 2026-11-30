/**
 * @file src/core/assembly/__tests__/assemblyLapTilted.test.ts
 * @description Solape de borde («lap») en dividir para imprimir, con Manifold real: la unión con solape sale con
 * firmeza «regular» (no «para pegar / sin conector»), recta o en un plano inclinado; las instrucciones de armado la
 * nombran como solape y, en el plano inclinado, dan la entrada por la normal de la cara. Y la geometría lo confirma:
 * la pieza alta se separa de la baja a lo largo de la normal sin tocarla, mientras que moverla por el eje base del
 * corte choca con la lengüeta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { Manifold } from 'manifold-3d';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../../../engine/manifoldKernel';
import { normalizeMeshToBed } from '../../../engine/primitives';
import { makeObject } from '../../../engine/__tests__/geometryTestUtils';
import { executeBedSplitGeometry, jointRecord, planBedSplit, type BedSplitResult, type SplitConnectorOptions, type SplitManualCut } from '../../../engine/split';
import type { SceneObject, Vec3 } from '../../../types/kura';
import { toUserVector } from '../../scene/displayAxes';
import { computeAssemblyInstructions } from '../assemblyInstructions';
import type { InstructionPartInput } from '../assemblyInstructionsTypes';

type Wasm = Awaited<ReturnType<typeof initManifoldEngine>>;
let wasm: Wasm;
const BED = { widthMm: 250, depthMm: 250, heightMm: 250 };
const LAP: SplitConnectorOptions = { type: 'lap', size: 4, depth: 6, tolerance: 0.2, count: 1, lapHeightMm: 6 };

beforeAll(async () => {
  wasm = await initManifoldEngine();
});

/** Tubo cuadrado de 200 mm en X, 60 × 60 de sección y pared de 6 mm (base en Y = 0). */
function tube(): SceneObject {
  const outer = wasm.Manifold.cube([200, 60, 60], true);
  const inner = wasm.Manifold.cube([210, 48, 48], true);
  const m = outer.subtract(inner).translate([0, 30, 0]);
  outer.delete();
  inner.delete();
  const obj = makeObject('tubo', normalizeMeshToBed(manifoldToMeshData(m)), { position: [0, 0, 0] });
  m.delete();
  return obj;
}

async function splitLap(manualCuts: SplitManualCut[]): Promise<BedSplitResult> {
  const obj = tube();
  const plan = await planBedSplit(obj, BED, { connector: LAP, manualCuts });
  return executeBedSplitGeometry(obj, plan, { connector: LAP });
}

/** Pieza armada en mundo (malla local + transformación de armado). */
function worldPart(res: BedSplitResult, code: string): Manifold {
  const p = res.parts.find((x) => x.code === code)!;
  const m = meshDataToManifold(wasm, p.mesh);
  const r = p.assembly.rotation.map((v) => (v * 180) / Math.PI) as Vec3;
  const out = m.rotate(r).translate(p.assembly.position);
  m.delete();
  return out;
}

function overlap(a: Manifold, b: Manifold, move: Vec3): number {
  const moved = b.translate(move);
  const hit = a.intersect(moved);
  const v = hit.volume();
  moved.delete();
  hit.delete();
  return v;
}

describe('solape de borde', () => {
  it('recto: la unión queda con solape y firmeza regular, no para pegar', async () => {
    const res = await splitLap([{ axis: 'x', positionMm: 0 }]);
    expect(res.joints).toHaveLength(1);
    const j = res.joints[0];
    expect(j.kind).toBe('lap');
    expect(j.strength?.level).toBe('fair');
    expect(j.strength?.reasons).not.toContain('no-connector');
  }, 60_000);

  it('inclinado: firmeza regular, instrucciones «solape» con entrada por la normal, y separa por la normal sin chocar', async () => {
    const res = await splitLap([{ axis: 'x', positionMm: 0, tiltDeg: [20, 0] }]);
    expect(res.joints).toHaveLength(1);
    const j = res.joints[0];
    expect(j.kind).toBe('lap');
    expect(j.normal).toBeDefined();
    expect(j.strength?.level).toBe('fair');
    expect(res.assembly?.ok).toBe(true);

    // Instrucciones: la pieza que entra se mueve por la normal (a: +n, b: −n), en ejes del usuario
    const record = jointRecord(j);
    const parts: InstructionPartInput[] = res.parts.map((p) => ({
      id: p.code, code: p.code, name: p.code, volumeMm3: 1, bottomMm: 0, joints: [record],
      ...(p.assemblyStep !== undefined ? { assemblyStep: p.assemblyStep, insertDirection: p.insertDirection } : {}),
    }));
    const steps = computeAssemblyInstructions({ parts }).steps;
    const second = steps.find((s) => !s.base)!;
    expect(second.joins[0].method).toBe('lap');
    const n = j.normal!;
    const sign = second.code === j.a.code ? 1 : -1;
    const expected = toUserVector([n[0] * sign, n[1] * sign, n[2] * sign]);
    for (let i = 0; i < 3; i++) expect(second.direction!.vector[i]).toBeCloseTo(expected[i], 6);

    // Geometría: la alta sale por la normal sin tocar a la baja; por el eje base (X) choca con la lengüeta
    const low = worldPart(res, j.a.code);
    const high = worldPart(res, j.b.code);
    try {
      for (const t of [0, 0.5, 1, 2, 4, 6, 8]) expect(overlap(low, high, [n[0] * t, n[1] * t, n[2] * t])).toBeLessThan(1e-3);
      expect(overlap(low, high, [1, 0, 0])).toBeGreaterThan(1e-2);
    } finally {
      low.delete();
      high.delete();
    }
  }, 60_000);
});
