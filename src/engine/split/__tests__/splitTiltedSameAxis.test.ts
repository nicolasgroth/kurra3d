/**
 * @file src/engine/split/__tests__/splitTiltedSameAxis.test.ts
 * @description Cortes a mano: un plano inclinado junto a otro plano del MISMO eje (recto o inclinado, no paralelo)
 * no se cruza con él dentro del modelo (eso se bloquea), así que la pieza del medio arma en cadena (primero con una
 * vecina, después la otra entra por su propia cara). La unión inclinada conserva su conector, el plan no avisa
 * «irá para pegar» y el resultado arma, con piezas cerradas y volumen = original − holgura.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { SceneObject } from '../../../types/kura';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../../manifoldKernel';
import { normalizeMeshToBed } from '../../primitives';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { executeBedSplitGeometry, planBedSplit, type BedSplitResult, type SplitBed, type SplitConnectorOptions, type SplitManualCut } from '..';

type Wasm = Awaited<ReturnType<typeof initManifoldEngine>>;
let wasm: Wasm;
const BED: SplitBed = { widthMm: 250, depthMm: 250, heightMm: 250 };
const DOWEL: SplitConnectorOptions = { type: 'dowel', size: 3, depth: 6, tolerance: 0.25, count: 1 };

beforeAll(async () => {
  wasm = await initManifoldEngine();
});

function objFrom(m: Manifold, name: string): SceneObject {
  const mesh = manifoldToMeshData(m);
  const bb = m.boundingBox();
  const obj = makeObject(name, normalizeMeshToBed(mesh), { position: [(bb.min[0] + bb.max[0]) / 2, bb.min[1], (bb.min[2] + bb.max[2]) / 2] });
  m.delete();
  return obj;
}

/** Piezas cerradas (manifold sin error, género 0) y volumen total. */
function closedVolume(res: BedSplitResult): number {
  let total = 0;
  for (const p of res.parts) {
    const m = meshDataToManifold(wasm, p.mesh);
    expect(m.status()).toBe('NoError');
    expect(m.genus()).toBe(0);
    total += m.volume();
    m.delete();
  }
  return total;
}

const CASES: Array<[string, SplitManualCut[]]> = [
  ['inclinado + recto en X', [{ axis: 'x', positionMm: -40, tiltDeg: [20, 0] }, { axis: 'x', positionMm: 50 }]],
  ['dos inclinados no paralelos en X', [{ axis: 'x', positionMm: -40, tiltDeg: [15, 10] }, { axis: 'x', positionMm: 50, tiltDeg: [-10, 0] }]],
];

describe('plano inclinado junto a otro plano del mismo eje', () => {
  it.each(CASES)('%s: la unión inclinada conserva su conector, sin aviso de pegar, y el resultado arma', async (_name, manualCuts) => {
    const obj = objFrom(wasm.Manifold.cube([200, 60, 60], true).translate([0, 30, 0]), 'bar');
    const plan = await planBedSplit(obj, BED, { connector: DOWEL, manualCuts });
    expect((plan.warnings ?? []).map((w) => w.code)).not.toContain('SPLIT_MANUAL_TILT_GLUE');
    const res = await executeBedSplitGeometry(obj, plan, { connector: DOWEL });
    expect(res.parts).toHaveLength(3);
    expect(res.joints).toHaveLength(2);
    expect(res.warnings.map((w) => w.code)).not.toContain('SPLIT_MANUAL_TILT_GLUED');
    for (const j of res.joints) {
      expect(j.kind).toBe('connector');
      expect(j.connectorCenters.length).toBeGreaterThan(0);
      expect(j.strength?.level).not.toBe('glue');
    }
    expect(res.glueJoints).toBe(0);
    expect(res.assembly?.ok).toBe(true);
    // Piezas cerradas; volumen = original − holgura
    expect(closedVolume(res)).toBeCloseTo(res.sourceVolumeMm3 - res.clearanceVolumeMm3, 0);
    expect(res.sourceVolumeMm3).toBeCloseTo(200 * 60 * 60, 0);
  }, 120_000);
});
