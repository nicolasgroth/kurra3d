/**
 * @file src/engine/split/__tests__/splitDovetailPath.test.ts
 * @description Cola de milano en dividir para imprimir, con recorrido real en Manifold: ninguna unión queda con una
 * cola de milano en una ranura ciega (no puede entrar ni deslizar) dada por armable. Sin «cola de milano pasante»
 * (o en un plano inclinado) la unión pasa a espiga en los mismos centros con `SPLIT_DOVETAIL_BLIND`; con la opción, la
 * ranura atraviesa la pieza a lo largo del deslizamiento y la cola se conserva. En todos los casos cada pieza llega
 * por su camino de entrada (por la normal si entra por una cara inclinada con conector; si no, por la dirección del
 * orden) sin tocar las piezas ya puestas.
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

type Wasm = Awaited<ReturnType<typeof initManifoldEngine>>;
let wasm: Wasm;
const BED = { widthMm: 220, depthMm: 220, heightMm: 250 };
const DOVETAIL: SplitConnectorOptions = { type: 'dovetail', size: 3, depth: 6, tolerance: 0.25, count: 1 };

beforeAll(async () => {
  wasm = await initManifoldEngine();
});

const box = (x: number, y: number, z: number): SceneObject => {
  const m = wasm.Manifold.cube([x, y, z], true);
  const obj = makeObject('caja', normalizeMeshToBed(manifoldToMeshData(m)), { position: [0, 0, 0] });
  m.delete();
  return obj;
};

function worldPart(res: BedSplitResult, index: number): Manifold {
  const p = res.parts[index];
  const m = meshDataToManifold(wasm, p.mesh);
  const out = m.rotate(p.assembly.rotation.map((v) => (v * 180) / Math.PI) as Vec3).translate(p.assembly.position);
  m.delete();
  return out;
}

/** Cada pieza llega desde lejos por su camino real sin tocar lo ya puesto (> 0,01 mm³ es choque). */
function expectRealOrder(res: BedSplitResult): void {
  const order = res.assembly!.order;
  const solids = res.parts.map((_, i) => worldPart(res, i));
  try {
    const placed = new Set<number>([order[0].part]);
    for (const step of order.slice(1)) {
      const tilted = res.joints.find((j) => j.normal && j.kind !== 'glue' && j.connector?.type !== 'dovetail'
        && (j.a.part === step.part || j.b.part === step.part) && placed.has(j.a.part === step.part ? j.b.part : j.a.part));
      let motion: Vec3 = [0, 0, 0];
      if (tilted) {
        const s = tilted.a.part === step.part ? 1 : -1;
        motion = [tilted.normal![0] * s, tilted.normal![1] * s, tilted.normal![2] * s];
      } else motion['xyz'.indexOf(step.direction[1])] = step.direction[0] === '+' ? 1 : -1;
      for (const t of [0.3, 1, 2, 4, 8, 16, 32, 64, 128, 300]) {
        const moved = solids[step.part].translate([-motion[0] * t, -motion[1] * t, -motion[2] * t]);
        for (const q of placed) {
          const hit = moved.intersect(solids[q]);
          expect(hit.volume(), `${res.parts[step.part].code} a ${t} mm de su lugar toca ${res.parts[q].code}`).toBeLessThan(1e-2);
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

async function split(obj: SceneObject, manualCuts: SplitManualCut[], surface = false): Promise<BedSplitResult> {
  const plan = await planBedSplit(obj, BED, { connector: DOVETAIL, manualCuts });
  return executeBedSplitGeometry(obj, plan, { connector: DOVETAIL, assemblyAllowSurfaceChange: surface });
}

const BLIND: Array<[string, () => SceneObject, SplitManualCut[]]> = [
  ['recto, caja de 200', () => box(200, 60, 200), [{ axis: 'x', positionMm: 0 }]],
  ['recto, caja de 300', () => box(300, 60, 200), [{ axis: 'x', positionMm: 0 }]],
  ['inclinado 45/45', () => box(200, 80, 120), [{ axis: 'x', positionMm: 0, tiltDeg: [45, 45] }]],
  ['inclinado 20/0', () => box(200, 80, 120), [{ axis: 'x', positionMm: 0, tiltDeg: [20, 0] }]],
];

describe('cola de milano: nunca en ranura ciega', () => {
  it.each(BLIND)('%s, sin «pasante»: pasa a espiga con aviso verdadero y arma de verdad', async (_name, make, cuts) => {
    const res = await split(make(), cuts);
    expect(res.joints).toHaveLength(1);
    const j = res.joints[0];
    expect(j.connector?.type).not.toBe('dovetail');
    expect(j.kind).toBe('connector');
    expect(j.connector?.type).toBe('dowel');
    expect(res.warnings.map((w) => w.code)).toContain('SPLIT_DOVETAIL_BLIND');
    expect(res.warnings.map((w) => w.code)).not.toContain('ASSEMBLY_JOINT_GLUED_FOR_ORDER');
    expect(res.assembly?.ok).toBe(true);
    expectRealOrder(res);
  }, 120_000);

  it('recto con «cola de milano pasante»: la ranura atraviesa y la cola desliza sin chocar', async () => {
    const res = await split(box(200, 60, 200), [{ axis: 'x', positionMm: 0 }], true);
    const j = res.joints[0];
    expect(j.kind).toBe('connector');
    expect(j.connector?.type).toBe('dovetail');
    expect(res.warnings.map((w) => w.code)).not.toContain('SPLIT_DOVETAIL_BLIND');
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

  it('caja con dos cortes en X (uno inclinado) y uno en Z: ninguna cola ciega y el orden es real', async () => {
    const res = await split(box(200, 60, 200), [
      { axis: 'x', positionMm: -40 }, { axis: 'x', positionMm: 40, tiltDeg: [20, 10] }, { axis: 'z', positionMm: 10 },
    ]);
    for (const j of res.joints) expect(j.connector?.type ?? 'none').not.toBe('dovetail');
    expect(res.assembly?.ok).toBe(true);
    expectRealOrder(res);
  }, 120_000);
});
