/**
 * @file src/engine/split/__tests__/splitTiltedCrossOrder.test.ts
 * @description Plano inclinado que se cruza con un corte de otro eje: se pegan solo las uniones que el orden de
 * montaje obliga (en una losa o un marco de 4 piezas basta una: uniones − (piezas − 1)), no todas las inclinadas; el
 * plan avisa antes que alguna puede quedar para pegar. Y el orden es real: cada pieza recorre su camino de entrada
 * (por la normal si entra por una cara inclinada con conector; si no, por su eje) sin tocar las piezas ya puestas,
 * medido con Manifold. Sin validación de armado queda la regla conservadora (todas las inclinadas para pegar).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { SceneObject, Vec3 } from '../../../types/kura';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../../manifoldKernel';
import { normalizeMeshToBed } from '../../primitives';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { executeBedSplitGeometry, planBedSplit, type BedSplitResult, type SplitConnectorOptions, type SplitManualCut } from '..';
import { localizeEngineWarning } from '../../engineErrors';

type Wasm = Awaited<ReturnType<typeof initManifoldEngine>>;
let wasm: Wasm;
const BED = { widthMm: 250, depthMm: 250, heightMm: 250 };
const DOWEL: SplitConnectorOptions = { type: 'dowel', size: 3, depth: 6, tolerance: 0.25, count: 1 };

beforeAll(async () => {
  wasm = await initManifoldEngine();
});

function objFrom(m: Manifold): SceneObject {
  const obj = makeObject('m', normalizeMeshToBed(manifoldToMeshData(m)), { position: [0, 0, 0] });
  m.delete();
  return obj;
}
const slab = () => objFrom(wasm.Manifold.cube([200, 200, 60], true).translate([0, 100, 0]));
function frame(): SceneObject {
  const o = wasm.Manifold.cube([200, 200, 40], true);
  const i = wasm.Manifold.cube([150, 150, 50], true);
  const m = o.subtract(i).translate([0, 100, 0]);
  o.delete();
  i.delete();
  return objFrom(m);
}

function worldPart(res: BedSplitResult, index: number): Manifold {
  const p = res.parts[index];
  const m = meshDataToManifold(wasm, p.mesh);
  const out = m.rotate(p.assembly.rotation.map((v) => (v * 180) / Math.PI) as Vec3).translate(p.assembly.position);
  m.delete();
  return out;
}

/** Recorre el orden de montaje: cada pieza llega desde lejos por su camino real sin tocar lo ya puesto. */
function expectRealOrder(res: BedSplitResult): void {
  const order = res.assembly!.order;
  const solids = res.parts.map((_, i) => worldPart(res, i));
  try {
    const placed = new Set<number>([order[0].part]);
    for (const step of order.slice(1)) {
      const code = res.parts[step.part].code;
      const tilted = res.joints.find((j) => j.normal && j.kind !== 'glue' && (j.a.part === step.part || j.b.part === step.part)
        && placed.has(j.a.part === step.part ? j.b.part : j.a.part));
      let motion: Vec3;
      if (tilted) {
        const s = tilted.a.part === step.part ? 1 : -1;
        motion = [tilted.normal![0] * s, tilted.normal![1] * s, tilted.normal![2] * s];
      } else {
        motion = [0, 0, 0];
        motion['xyz'.indexOf(step.direction[1])] = step.direction[0] === '+' ? 1 : -1;
      }
      for (const t of [0.5, 1, 2, 4, 8, 16, 32, 64, 128, 256]) {
        const moved = solids[step.part].translate([-motion[0] * t, -motion[1] * t, -motion[2] * t]);
        for (const q of placed) {
          const hit = moved.intersect(solids[q]);
          expect(hit.volume(), `${code} a ${t} mm de su lugar toca ${res.parts[q].code}`).toBeLessThan(1e-2);
          hit.delete();
        }
        moved.delete();
      }
      placed.add(step.part);
    }
  } finally {
    for (const s of solids) s.delete();
  }
}

const CASES: Array<[string, () => SceneObject, SplitManualCut[]]> = [
  ['losa, inclinado hacia +Y', slab, [{ axis: 'x', positionMm: 0, tiltDeg: [15, 0] }, { axis: 'y', positionMm: 100 }]],
  ['losa, inclinado hacia −Y', slab, [{ axis: 'x', positionMm: 0, tiltDeg: [-15, 0] }, { axis: 'y', positionMm: 100 }]],
  ['marco, inclinado en X y recto en altura', frame, [{ axis: 'x', positionMm: 10, tiltDeg: [20, 0] }, { axis: 'y', positionMm: 90 }]],
];

describe('plano inclinado cruzado con un corte de otro eje', () => {
  it.each(CASES)('%s: pega solo la unión que el orden obliga y el orden es real', async (_name, make, manualCuts) => {
    const obj = make();
    const plan = await planBedSplit(obj, BED, { connector: DOWEL, manualCuts });
    expect((plan.warnings ?? []).map((w) => w.code)).toContain('SPLIT_MANUAL_TILT_GLUE');
    // El aviso no afirma cuáles uniones: la que queda para pegar puede ser recta (la decide el orden de montaje)
    const text = localizeEngineWarning('es', plan.warnings!.find((w) => w.code === 'SPLIT_MANUAL_TILT_GLUE')!);
    expect(text).toContain('alguna unión de esas piezas');
    expect(text).not.toMatch(/sus uniones/);
    const res = await executeBedSplitGeometry(obj, plan, { connector: DOWEL });
    expect(res.parts).toHaveLength(4);
    expect(res.joints).toHaveLength(4);
    // Mínimo para armar 4 piezas en anillo: uniones − (piezas − 1) = 1
    expect(res.glueJoints).toBe(1);
    expect(res.joints.filter((j) => j.normal && j.kind === 'connector').length).toBeGreaterThanOrEqual(1);
    expect(res.warnings.map((w) => w.code)).not.toContain('SPLIT_MANUAL_TILT_GLUED');
    expect(res.assembly?.ok).toBe(true);
    let total = 0;
    for (const p of res.parts) {
      const m = meshDataToManifold(wasm, p.mesh);
      expect(m.status()).toBe('NoError');
      total += m.volume();
      m.delete();
    }
    expect(total).toBeCloseTo(res.sourceVolumeMm3 - res.clearanceVolumeMm3, 0);
    expectRealOrder(res);
  }, 120_000);

  it('sin validación de armado queda la regla conservadora: todas las inclinadas para pegar, con aviso', async () => {
    const obj = slab();
    const manualCuts = CASES[0][2];
    const plan = await planBedSplit(obj, BED, { connector: DOWEL, manualCuts });
    const res = await executeBedSplitGeometry(obj, plan, { connector: DOWEL, validateAssembly: false });
    expect(res.warnings.map((w) => w.code)).toContain('SPLIT_MANUAL_TILT_GLUED');
    for (const j of res.joints) if (j.normal) expect(j.kind).toBe('glue');
  }, 120_000);
});
