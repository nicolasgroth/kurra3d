/**
 * @file src/engine/split/__tests__/splitShellUnionPaths.test.ts
 * @description Dividir une las cáscaras que se cruzan antes de cortar, por cama y con cortes a mano
 * (`splitShellUnion.ts`). Primero, las tres geometrías de `splitSliverOverlap.test.ts` que allí corren con el tope de la
 * unión en 0 (camino «no se unió»), ahora por el camino normal: el diente o la cáscara anidada desaparecen en la unión,
 * así que no hay astillas descartadas ni `ASSEMBLY_VOLUME_MISMATCH`, sale `SPLIT_SHELLS_UNITED`, `sourceVolumeMm3`
 * sigue siendo el original y `solidVolumeMm3` es el real. Después, las dos esferas solapadas con cortes a mano.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData, Vec3 } from '../../../types/kura';
import { initManifoldEngine, manifoldToMeshData } from '../../manifoldKernel';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { executeBedSplitGeometry, planBedSplit, type BedSplitResult } from '..';
import { disposeShells, meshOfShells, realVolume, twoSpheres } from './crossedShellsFixtures';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

type Box = { min: Vec3; max: Vec3 };
const BLOCK: Box = { min: [-50, 0, -50], max: [50, 200, 50] };
const CUT_Y = 100;
const BED = { widthMm: 250, depthMm: 250, heightMm: 120 };
const boxVolume = (b: Box) => (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2]);

/** El bloque y el diente como dos cáscaras sin unir en una sola malla. */
function blockWithTooth(tooth: Box): MeshData {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const b of [BLOCK, tooth]) {
    const m = w.Manifold.cube([0, 1, 2].map((a) => b.max[a] - b.min[a]) as Vec3, false).translate(b.min);
    const d = manifoldToMeshData(m);
    m.delete();
    const n0 = positions.length / 3;
    positions.push(...d.positions);
    indices.push(...Array.from(d.indices, (i) => i + n0));
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
}

const codesOf = (res: BedSplitResult, ...codes: string[]) => res.warnings.filter((x) => codes.includes(x.code));
const partsVolume = (res: BedSplitResult) => res.parts.reduce((s, p) => s + p.volumeMm3, 0);
const rel = (a: number, b: number) => Math.abs(a - b) / b;

async function splitAtY(mesh: MeshData): Promise<BedSplitResult> {
  const obj = makeObject('bloque-diente', mesh);
  const plan = await planBedSplit(obj, BED, { axes: ['y'], planePositions: { y: [CUT_Y] }, connector: null, allowRotation: false });
  const res = await executeBedSplitGeometry(obj, plan, { labels: 'none' });
  expect(plan.occupancy?.pieces).toBe(res.parts.length);
  return res;
}

/** Con la unión: sin astillas ni desajuste, aviso «se unió» (2 cáscaras), original en `source` y real en `solid`. */
function expectUnited(res: BedSplitResult, original: number, real: number) {
  expect(codesOf(res, 'SPLIT_FRAGMENTS_DISCARDED', 'SPLIT_FRAGMENT_MERGED', 'SPLIT_FRAGMENT_KEPT', 'ASSEMBLY_VOLUME_MISMATCH')).toEqual([]);
  expect(codesOf(res, 'SPLIT_PIECES_OVERLAP', 'ASSEMBLY_INTERFERENCE', 'SPLIT_SHELLS_NOT_UNITED')).toEqual([]);
  expect(codesOf(res, 'SPLIT_SHELLS_UNITED').map((x) => x.params)).toEqual([{ count: 2 }]);
  expect(rel(res.sourceVolumeMm3, original)).toBeLessThan(1e-6);
  expect(rel(res.solidVolumeMm3!, real)).toBeLessThan(1e-6);
  expect(rel(partsVolume(res), real)).toBeLessThan(1e-6);
  expect(res.parts.map((p) => p.code).sort()).toEqual(['A1', 'A2']);
}

describe('Dividir con la unión de cáscaras: las geometrías del respaldo de astillas', () => {
  it('una astilla metida en su pieza desaparece en la unión: nada que descartar', async () => {
    const tooth: Box = { min: [-2, CUT_Y - 0.5, -0.5], max: [2, CUT_Y + 0.6, 0.5] };
    const res = await splitAtY(blockWithTooth(tooth));
    expectUnited(res, boxVolume(BLOCK) + boxVolume(tooth), boxVolume(BLOCK));
  }, 60_000);

  it('una astilla metida a medias queda pegada a su pieza: los 2 mm³ de afuera no se pierden', async () => {
    const tooth: Box = { min: [49.5, CUT_Y + 10, 0], max: [50.5, CUT_Y + 11, 4] };
    const res = await splitAtY(blockWithTooth(tooth));
    expectUnited(res, boxVolume(BLOCK) + boxVolume(tooth), boxVolume(BLOCK) + 2);
  }, 60_000);

  it('una cáscara anidada desaparece en la unión: el corte ya no pierde material ni avisa', async () => {
    const inner: Box = { min: [-45, 5, -45], max: [45, 195, 45] };
    const res = await splitAtY(blockWithTooth(inner));
    expectUnited(res, boxVolume(BLOCK) + boxVolume(inner), boxVolume(BLOCK));
    for (const p of res.parts) expect(p.volumeMm3).toBeCloseTo(boxVolume(BLOCK) / 2, 3);
  }, 60_000);
});

describe('Dividir con cortes a mano: dos esferas solapadas', () => {
  it('corta la unión: piezas = volumen real, aviso «se unió» y el plan cuenta las mismas piezas', async () => {
    const shells = twoSpheres(w);
    try {
      const real = realVolume(w, shells);
      const obj = makeObject('esferas-a-mano', meshOfShells(shells));
      const plan = await planBedSplit(obj, BED, {
        connector: null, manualCuts: [{ axis: 'x', positionMm: 10 }, { axis: 'y', positionMm: 5 }, { axis: 'z', positionMm: 0 }],
      });
      const res = await executeBedSplitGeometry(obj, plan, { labels: 'none' });
      expect(plan.occupancy?.pieces).toBe(res.parts.length);
      expect(codesOf(res, 'SPLIT_SHELLS_UNITED').map((x) => x.params)).toEqual([{ count: 2 }]);
      expect(rel(partsVolume(res) + Number(codesOf(res, 'SPLIT_FRAGMENTS_DISCARDED')[0]?.params.volume ?? 0), real)).toBeLessThan(1e-6);
      expect(rel(res.solidVolumeMm3!, real)).toBeLessThan(1e-6);
    } finally {
      disposeShells(shells);
    }
  }, 120_000);
});
