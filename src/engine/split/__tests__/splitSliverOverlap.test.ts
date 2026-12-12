/**
 * @file src/engine/split/__tests__/splitSliverOverlap.test.ts
 * @description Dividir no deja piezas que se solapan, con Manifold real y piezas generadas que reproducen lo visto en
 * modelos reales. Una malla que se cruza consigo misma (aquí, cáscaras metidas en el sólido) deja al cortarla cuerpos
 * de una misma celda que ocupan el mismo espacio.
 * - Bajo el umbral de descarte se descartan antes de intentar fundirlos, y el aviso informa solo el material perdido
 *   (la parte metida en otro cuerpo no se pierde).
 * - Sobre el umbral se unen con el cuerpo de su celda: un diente, una cáscara anidada entera, un diente en la pared de
 *   un modelo ahuecado (el hueco y lo que hay dentro de él no cuentan como solape).
 * - Volumen: `sourceVolumeMm3` es el modelo original; si la malla se cruza consigo misma, `solidVolumeMm3` es el
 *   sólido real y piezas + descartado cuadra con él (1e-6). Si el corte perdió material frente al original, lo dice
 *   `ASSEMBLY_VOLUME_MISMATCH`.
 * - El plan cuenta las mismas piezas que la ejecución.
 * Los casos con un diente o una cáscara metidos en el bloque son cáscaras que se cruzan: Dividir las uniría antes de
 * cortar (`splitShellUnion.ts`). Aquí corren con el tope de esa unión en 0 (aviso `SPLIT_SHELLS_NOT_UNITED`), para
 * probar el camino de respaldo; con la unión están en `splitShellUnionPaths.test.ts`.
 * Ningún par de piezas se solapa más de `SPLIT_OVERLAP_EPS_MM3` (intersección exacta). Los casos de `buildBodies` solo
 * están en `splitOverlaps.test.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData, Vec3 } from '../../../types/kura';
import { initManifoldEngine, manifoldToMeshData } from '../../manifoldKernel';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { executeBedSplitGeometry, planBedSplit, type BedSplitResult } from '..';
import { worldPositions } from '../assemblyVoxels';
import { SPLIT_DISCARD_FRAGMENT_MM3, SPLIT_DISCARD_FRAGMENT_REL } from '../splitBodies';
import { SPLIT_OVERLAP_EPS_MM3 } from '../splitOverlaps';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

type Box = { min: Vec3; max: Vec3 };
const cubeAt = (b: Box) => w.Manifold.cube([0, 1, 2].map((a) => b.max[a] - b.min[a]) as Vec3, false).translate(b.min);
const boxVolume = (b: Box) => (b.max[0] - b.min[0]) * (b.max[1] - b.min[1]) * (b.max[2] - b.min[2]);

/** Bloque de 100 × 200 × 100 mm (Y de 0 a 200) cortado en Y = 100. */
const BLOCK: Box = { min: [-50, 0, -50], max: [50, 200, 50] };
const CUT_Y = 100;
const BED = { widthMm: 250, depthMm: 250, heightMm: 120 };

/** Varios sólidos cerrados en una sola malla, sin unir (pueden solaparse, como una malla que se cruza consigo misma). */
function shellsMesh(solids: Array<Box | Manifold>): MeshData {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const b of solids) {
    const m = 'min' in b ? cubeAt(b) : b;
    const d = manifoldToMeshData(m);
    m.delete();
    const n0 = positions.length / 3;
    positions.push(...d.positions);
    indices.push(...Array.from(d.indices, (i) => i + n0));
  }
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
}

/** El bloque con el `tooth` metido en él: cruza el plano de corte y asoma sobre él. */
function blockWithTooth(tooth: Box) {
  return { obj: makeObject('bloque-astilla', shellsMesh([BLOCK, tooth])), volume: boxVolume(BLOCK) + boxVolume(tooth) };
}

/**
 * Tope de la unión de cáscaras en 0: el diente queda como cáscara aparte y se prueba el camino de respaldo «no se
 * unió» (astillas y `mergeOverlappingInCells`). Con la unión, las mismas geometrías están en `splitShellUnionPaths.test.ts`.
 */
const NO_UNION = { maxShells: 0, maxTriangles: 0, maxPairs: 0 };

/** Divide en Y = 100 y comprueba que el plan contó las mismas piezas que da la ejecución. */
async function splitAtY(obj: ReturnType<typeof makeObject>, shellUnionLimits?: typeof NO_UNION): Promise<BedSplitResult> {
  const plan = await planBedSplit(obj, BED, { axes: ['y'], planePositions: { y: [CUT_Y] }, connector: null, allowRotation: false, shellUnionLimits });
  const res = await executeBedSplitGeometry(obj, plan, { labels: 'none', shellUnionLimits });
  if (shellUnionLimits) expect(codesOf(res, 'SPLIT_SHELLS_NOT_UNITED').map((x) => x.params.reason)).toEqual(['limit']);
  expect(plan.occupancy?.exact).toBe(true);
  expect(plan.occupancy?.pieces).toBe(res.parts.length);
  return res;
}

/** Mayor volumen de intersección exacta entre dos piezas del armado (mm³). */
function maxPairOverlap(res: BedSplitResult): number {
  const ms: Manifold[] = res.parts.map((p) => new w.Manifold(new w.Mesh({
    numProp: 3, vertProperties: Float32Array.from(worldPositions(p.mesh, p.assembly.position, p.assembly.rotation)), triVerts: p.mesh.indices,
  })));
  let worst = 0;
  try {
    for (let i = 0; i < ms.length; i++) {
      for (let j = i + 1; j < ms.length; j++) {
        const x = ms[i].intersect(ms[j]);
        worst = Math.max(worst, x.volume());
        x.delete();
      }
    }
  } finally {
    for (const m of ms) m.delete();
  }
  return worst;
}

const discardedVolume = (res: BedSplitResult) => Number(res.warnings.find((x) => x.code === 'SPLIT_FRAGMENTS_DISCARDED')?.params.volume ?? 0);
const partsVolume = (res: BedSplitResult) => res.parts.reduce((s, p) => s + p.volumeMm3, 0);
const codesOf = (res: BedSplitResult, ...codes: string[]) => res.warnings.filter((x) => codes.includes(x.code));
const rel = (a: number, b: number) => Math.abs(a - b) / b;

/**
 * Volúmenes: el modelo original es `source` (como lo mide Manifold), las piezas + lo descartado cuadran con el sólido
 * real `solid` y, si la malla se cruza consigo misma (`solid` distinto de `source`), el resultado informa ese sólido.
 * `cutLost`: el corte perdió material frente al original y lo avisa `ASSEMBLY_VOLUME_MISMATCH` (una sola vez).
 */
function expectVolumes(res: BedSplitResult, source: number, solid: number, cutLost = false) {
  expect(rel(res.sourceVolumeMm3, source)).toBeLessThan(1e-6);
  expect(rel(partsVolume(res) + discardedVolume(res), solid)).toBeLessThan(1e-6);
  if (Math.abs(source - solid) > 1e-3) expect(rel(res.solidVolumeMm3!, solid)).toBeLessThan(1e-6);
  else expect(res.solidVolumeMm3).toBeUndefined();
  expect(codesOf(res, 'ASSEMBLY_VOLUME_MISMATCH')).toHaveLength(cutLost ? 1 : 0);
  expect(codesOf(res, 'ASSEMBLY_INTERFERENCE', 'SPLIT_PIECES_OVERLAP')).toEqual([]);
  expect(maxPairOverlap(res)).toBeLessThanOrEqual(SPLIT_OVERLAP_EPS_MM3);
}

describe('Dividir: astillas bajo el umbral de descarte', () => {
  it('una astilla metida en su pieza se descarta sin fundirse, y no cuenta como material perdido', async () => {
    // Diente de 4 × 1,1 × 1 mm dentro del bloque: 2 mm³ bajo Y = 100 y 2,4 mm³ sobre él; umbral de descarte: 20 mm³.
    // Fundida en la pieza de abajo, la astilla de arriba quedaría solapada con la de arriba (y al revés): se descartan.
    const tooth: Box = { min: [-2, CUT_Y - 0.5, -0.5], max: [2, CUT_Y + 0.6, 0.5] };
    const { obj, volume } = blockWithTooth(tooth);
    expect(boxVolume(tooth)).toBeLessThan(Math.max(SPLIT_DISCARD_FRAGMENT_MM3, SPLIT_DISCARD_FRAGMENT_REL * volume));
    const res = await splitAtY(obj, NO_UNION);
    expect(codesOf(res, 'SPLIT_FRAGMENT_MERGED', 'SPLIT_FRAGMENT_KEPT')).toEqual([]);
    // Las dos partes del diente se descartan, pero estaban enteras dentro del bloque: no se perdió material
    expect(res.warnings.find((x) => x.code === 'SPLIT_FRAGMENTS_DISCARDED')?.params).toEqual({ count: 2, volume: 0 });
    expect(res.parts.map((p) => p.code).sort()).toEqual(['A1', 'A2']);
    // Manifold no conserva el volumen del diente al cortar (≈2,9 de 4,4 mm³), dentro de la tolerancia: sin aviso
    expectVolumes(res, volume, boxVolume(BLOCK));
  }, 60_000);

  it('una astilla suelta que cruza el plano sin solaparse con nada se descarta con todo su volumen', async () => {
    // Trocito de 1 × 1,1 × 1 mm fuera del bloque (sin tocarlo): 0,5 y 0,6 mm³ a cada lado del plano
    const sliver: Box = { min: [60, CUT_Y - 0.5, 0], max: [61, CUT_Y + 0.6, 1] };
    const res = await splitAtY(makeObject('bloque-trocito', shellsMesh([BLOCK, sliver])));
    expect(codesOf(res, 'SPLIT_FRAGMENT_MERGED', 'SPLIT_FRAGMENT_KEPT')).toEqual([]);
    expect(res.warnings.find((x) => x.code === 'SPLIT_FRAGMENTS_DISCARDED')?.params).toEqual({ count: 2, volume: 1.1 });
    expect(res.parts.map((p) => p.code).sort()).toEqual(['A1', 'A2']);
    const model = boxVolume(BLOCK) + boxVolume(sliver);
    expectVolumes(res, model, model);
  }, 60_000);

  it('una astilla metida a medias en su pieza informa solo la parte que asoma fuera de ella', async () => {
    // Diente de 1 × 1 × 4 mm sobre el plano (4 mm³) que sale 0,5 mm por el costado X = 50 del bloque: se pierden los
    // 2 mm³ de afuera y los otros 2 siguen en la pieza
    const tooth: Box = { min: [49.5, CUT_Y + 10, 0], max: [50.5, CUT_Y + 11, 4] };
    const res = await splitAtY(blockWithTooth(tooth).obj, NO_UNION);
    expect(res.warnings.find((x) => x.code === 'SPLIT_FRAGMENTS_DISCARDED')?.params).toEqual({ count: 1, volume: 2 });
    expectVolumes(res, boxVolume(BLOCK) + boxVolume(tooth), boxVolume(BLOCK) + 2);
  }, 60_000);
});

describe('Dividir: cuerpos solapados de una misma celda', () => {
  it('un diente sobre el umbral de descarte se une con el bloque de su celda: ni pieza propia ni choque', async () => {
    // Diente de 10 × 1,1 × 10 mm metido en el bloque: ~50 mm³ bajo el plano y ~60 sobre él (umbral de descarte: 20)
    const tooth: Box = { min: [-5, CUT_Y - 0.5, -5], max: [5, CUT_Y + 0.6, 5] };
    const { obj, volume } = blockWithTooth(tooth);
    const res = await splitAtY(obj);
    expect(codesOf(res, 'SPLIT_FRAGMENT_MERGED', 'SPLIT_FRAGMENT_KEPT', 'SPLIT_FRAGMENTS_DISCARDED')).toEqual([]);
    expect(res.parts.map((p) => p.code).sort()).toEqual(['A1', 'A2']);
    // Cada mitad del bloque queda dentro de su celda: la unión no asoma del plano
    expect(res.parts.find((p) => p.cell[1] === 0)!.bounds.max[1]).toBeCloseTo(CUT_Y, 3);
    expect(res.parts.find((p) => p.cell[1] === 1)!.bounds.min[1]).toBeCloseTo(CUT_Y, 3);
    // El sólido real es el bloque; el corte perdió ~17 mm³ del diente frente al original, dentro de la tolerancia
    expectVolumes(res, volume, boxVolume(BLOCK));
  }, 60_000);

  it('una cáscara anidada se une con el bloque; el corte pierde material frente al original y se avisa', async () => {
    const inner: Box = { min: [-45, 5, -45], max: [45, 195, 45] };
    const { obj, volume } = blockWithTooth(inner);
    const res = await splitAtY(obj, NO_UNION);
    expect(res.parts).toHaveLength(2);
    for (const p of res.parts) expect(p.volumeMm3).toBeCloseTo(boxVolume(BLOCK) / 2, 3);
    // Manifold pierde ~7 % del volumen doble al cortar las dos cáscaras: lo cortado no cuadra con el original (aviso),
    // pero las piezas sí con el sólido real
    expectVolumes(res, volume, boxVolume(BLOCK), true);
  }, 60_000);

  it('en un modelo ahuecado, un diente en la pared se une con ella y lo que hay dentro del hueco sigue aparte', async () => {
    // Caja con pared de 4 mm (cavidad cerrada), diente de 1 × 1,1 × 20 mm metido en la pared cruzando el plano y un
    // cubo de 10 mm suelto dentro del hueco (en la celda de abajo, sin tocar la pared)
    const hole: Box = { min: [-46, 4, -46], max: [46, 196, 46] };
    const tooth: Box = { min: [-48, CUT_Y - 0.5, -10], max: [-47, CUT_Y + 0.6, 10] };
    const inside: Box = { min: [-5, 50, -5], max: [5, 60, 5] };
    const outer = cubeAt(BLOCK);
    const cavity = cubeAt(hole);
    const hollow = outer.subtract(cavity);
    outer.delete();
    cavity.delete();
    const solid = boxVolume(BLOCK) - boxVolume(hole) + boxVolume(inside);
    const res = await splitAtY(makeObject('hueca-diente', shellsMesh([hollow, tooth, inside])));
    expect(codesOf(res, 'SPLIT_FRAGMENT_MERGED', 'SPLIT_FRAGMENTS_DISCARDED')).toEqual([]);
    // Dos mitades huecas y el cubo de adentro como pieza propia (no se solapa con la pared: está en el hueco)
    expect(res.parts).toHaveLength(3);
    const vols = res.parts.map((p) => p.volumeMm3).sort((p, q) => q - p);
    const half = (boxVolume(BLOCK) - boxVolume(hole)) / 2;
    expect(vols[0]).toBeCloseTo(half, 3);
    expect(vols[1]).toBeCloseTo(half, 3);
    expect(vols[2]).toBeCloseTo(boxVolume(inside), 3);
    expectVolumes(res, solid + boxVolume(tooth), solid);
  }, 60_000);
});
