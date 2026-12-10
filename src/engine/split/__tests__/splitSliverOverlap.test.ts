/**
 * @file src/engine/split/__tests__/splitSliverOverlap.test.ts
 * @description Dividir no deja piezas que se solapan, con Manifold real. Las piezas generadas reproducen lo visto en
 * modelos reales: una malla que se cruza consigo misma (aquí, cáscaras metidas en el sólido) deja al cortarla cuerpos de
 * una misma celda que ocupan el mismo espacio. Bajo el umbral de descarte se descartan antes de intentar fundirlos (no
 * se funden en la pieza vecina, que quedaría solapada); sobre él se unen con el cuerpo de su celda que se solapa (son el
 * mismo sólido), también una cáscara anidada entera y un diente en la pared de un modelo ahuecado (el hueco y lo que hay
 * dentro de él no cuentan como solape). Un fragmento solo se funde en una vecina con la que no quede solapado; si
 * ninguna sirve, prueba la siguiente. Ningún par de piezas se solapa más de `SPLIT_MERGE_MAX_OVERLAP_MM3` (intersección
 * exacta) y piezas + descartado cuadra con el modelo o, si la malla se cruza consigo misma, con el sólido real.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData, Vec3 } from '../../../types/kura';
import type { EngineWarning } from '../../engineErrors';
import { initManifoldEngine, manifoldToMeshData } from '../../manifoldKernel';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { executeBedSplitGeometry, planBedSplit, type BedSplitResult } from '..';
import { worldPositions } from '../assemblyVoxels';
import { buildBodies, SPLIT_DISCARD_FRAGMENT_MM3, SPLIT_DISCARD_FRAGMENT_REL, type Cell } from '../splitBodies';
import { SPLIT_MERGE_MAX_OVERLAP_MM3 } from '../splitOverlaps';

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

async function splitAtY(obj: ReturnType<typeof makeObject>): Promise<BedSplitResult> {
  const plan = await planBedSplit(obj, BED, { axes: ['y'], planePositions: { y: [CUT_Y] }, connector: null, allowRotation: false });
  return executeBedSplitGeometry(obj, plan, { labels: 'none' });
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
/** Piezas + descartado contra el sólido `solid` (mm³), relativo; y lo mismo para el volumen de modelo que informa. */
function expectBalance(res: BedSplitResult, solid: number) {
  expect(Math.abs(partsVolume(res) + discardedVolume(res) - solid) / solid).toBeLessThan(1e-6);
  expect(Math.abs(res.sourceVolumeMm3 - solid) / solid).toBeLessThan(1e-6);
  expect(res.warnings.some((x) => x.code === 'ASSEMBLY_VOLUME_MISMATCH' || x.code === 'ASSEMBLY_INTERFERENCE')).toBe(false);
}

describe('Dividir: astillas bajo el umbral de descarte', () => {
  it('una astilla solapada con su pieza se descarta y no se funde en la vecina', async () => {
    // Diente de 4 × 1,1 × 1 mm dentro del bloque: 2 mm³ bajo Y = 100 y 2,4 mm³ sobre él; umbral de descarte: 20 mm³.
    // Fundida en la pieza de abajo, la astilla de arriba quedaría solapada con la de arriba (y al revés): se descartan.
    const tooth: Box = { min: [-2, CUT_Y - 0.5, -0.5], max: [2, CUT_Y + 0.6, 0.5] };
    const { obj, volume } = blockWithTooth(tooth);
    expect(boxVolume(tooth)).toBeLessThan(Math.max(SPLIT_DISCARD_FRAGMENT_MM3, SPLIT_DISCARD_FRAGMENT_REL * volume));
    const res = await splitAtY(obj);
    expect(codesOf(res, 'SPLIT_FRAGMENT_MERGED')).toEqual([]);
    // Las dos partes del diente se descartan. Su volumen tras el corte no es el de la caja: Manifold no garantiza el
    // volumen al cortar una malla que se cruza consigo misma (aquí ~2,9 de 4,4 mm³); la cuenta de abajo lo acota.
    const discarded = res.warnings.find((x) => x.code === 'SPLIT_FRAGMENTS_DISCARDED')?.params;
    expect(discarded?.count).toBe(2);
    expect(Number(discarded?.volume)).toBeGreaterThan(0);
    expect(Number(discarded?.volume)).toBeLessThanOrEqual(boxVolume(tooth));
    expect(res.parts.map((p) => p.code).sort()).toEqual(['A1', 'A2']);
    expect(maxPairOverlap(res)).toBeLessThanOrEqual(SPLIT_MERGE_MAX_OVERLAP_MM3);
    expect(Math.abs(partsVolume(res) + discardedVolume(res) - volume) / volume).toBeLessThan(1e-6);
    expect(Math.abs(res.sourceVolumeMm3 - volume) / volume).toBeLessThan(1e-6);
  }, 60_000);

  it('una astilla suelta que cruza el plano sin solaparse con nada también se descarta', async () => {
    // Trocito de 1 × 1,1 × 1 mm fuera del bloque (sin tocarlo): 0,5 y 0,6 mm³ a cada lado del plano
    const sliver: Box = { min: [60, CUT_Y - 0.5, 0], max: [61, CUT_Y + 0.6, 1] };
    const res = await splitAtY(makeObject('bloque-trocito', shellsMesh([BLOCK, sliver])));
    expect(codesOf(res, 'SPLIT_FRAGMENT_MERGED', 'SPLIT_FRAGMENT_KEPT')).toEqual([]);
    expect(res.warnings.find((x) => x.code === 'SPLIT_FRAGMENTS_DISCARDED')?.params).toEqual({ count: 2, volume: 1.1 });
    expect(res.parts.map((p) => p.code).sort()).toEqual(['A1', 'A2']);
    expect(maxPairOverlap(res)).toBeLessThanOrEqual(SPLIT_MERGE_MAX_OVERLAP_MM3);
    expectBalance(res, boxVolume(BLOCK) + boxVolume(sliver));
  }, 60_000);
});

describe('Dividir: cuerpos solapados de una misma celda', () => {
  it('un diente sobre el umbral de descarte se une con el bloque de su celda: ni pieza propia ni choque', async () => {
    // Diente de 10 × 1,1 × 10 mm metido en el bloque: ~50 mm³ bajo el plano y ~60 sobre él (umbral de descarte: 20)
    const tooth: Box = { min: [-5, CUT_Y - 0.5, -5], max: [5, CUT_Y + 0.6, 5] };
    const res = await splitAtY(blockWithTooth(tooth).obj);
    expect(codesOf(res, 'SPLIT_FRAGMENT_MERGED', 'SPLIT_FRAGMENT_KEPT', 'SPLIT_FRAGMENTS_DISCARDED')).toEqual([]);
    expect(res.parts.map((p) => p.code).sort()).toEqual(['A1', 'A2']);
    // Cada mitad del bloque queda dentro de su celda: la unión no asoma del plano
    const low = res.parts.find((p) => p.cell[1] === 0)!;
    const high = res.parts.find((p) => p.cell[1] === 1)!;
    expect(low.bounds.max[1]).toBeCloseTo(CUT_Y, 3);
    expect(high.bounds.min[1]).toBeCloseTo(CUT_Y, 3);
    expect(maxPairOverlap(res)).toBeLessThanOrEqual(SPLIT_MERGE_MAX_OVERLAP_MM3);
    // El sólido real es el bloque: el diente está entero dentro de él
    expectBalance(res, boxVolume(BLOCK));
  }, 60_000);

  it('una cáscara anidada casi entera se une con el bloque: dos piezas, el volumen es el del sólido real', async () => {
    const inner: Box = { min: [-45, 5, -45], max: [45, 195, 45] };
    const res = await splitAtY(blockWithTooth(inner).obj);
    expect(res.parts).toHaveLength(2);
    for (const p of res.parts) expect(p.volumeMm3).toBeCloseTo(boxVolume(BLOCK) / 2, 3);
    expect(maxPairOverlap(res)).toBeLessThanOrEqual(SPLIT_MERGE_MAX_OVERLAP_MM3);
    expectBalance(res, boxVolume(BLOCK));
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
    expect(maxPairOverlap(res)).toBeLessThanOrEqual(SPLIT_MERGE_MAX_OVERLAP_MM3);
    expectBalance(res, solid);
  }, 60_000);
});

describe('buildBodies: fusión sin solapes', () => {
  const bounds = [[0, 10, 20], [0, 10, 20], [0, 10]];
  const opts = { minFragmentMm3: 500, usable: [200, 200, 200] as Vec3, codeOf: (c: Cell) => `A${c[0] + 1}${c[1] + 1}` };

  it('si la vecina con más cara quedaría solapada, prueba la siguiente', () => {
    // Fragmento `f` (8 mm³) en la celda (1,0): toca a `a` (celda (0,0)) en 4 mm² y a `x` (celda (1,1)) en 2 mm². `x`
    // entra 1 mm en la celda de `f` y se solapa con él: fundido en `a`, `f` quedaría solapado con `x`; en `x`, no.
    const cells: Array<{ cell: Cell; m: Manifold }> = [
      { cell: [0, 0, 0], m: cubeAt({ min: [0, 0, 0], max: [10, 10, 10] }) },
      { cell: [1, 0, 0], m: cubeAt({ min: [10, 6, 0], max: [12, 10, 1] }) },
      { cell: [1, 1, 0], m: cubeAt({ min: [10, 9, 0], max: [12, 20, 1] }) },
    ];
    const warnings: EngineWarning[] = [];
    // minFragmentMm3 = 10: solo `f` es fragmento (`x` tiene 22 mm³); umbral de descarte: 1 mm³
    const { bodies, cache } = buildBodies(w, cells, bounds, { ...opts, minFragmentMm3: 10 }, warnings);
    try {
      expect(bodies.size).toBe(2);
      const vols = [...bodies.values()].map((b) => b.m.volume()).sort((p, q) => q - p);
      // `x` absorbió el fragmento (8 mm³, 2 de ellos ya dentro de `x`): 28 mm³; `a` quedó igual
      expect(vols[0]).toBeCloseTo(1000, 6);
      expect(vols[1]).toBeCloseTo(28, 6);
      expect(warnings.filter((q) => q.code === 'SPLIT_FRAGMENT_MERGED').map((q) => q.params.code)).toEqual(['A22']);
      expect(warnings.some((q) => q.code === 'SPLIT_FRAGMENT_KEPT')).toBe(false);
    } finally {
      cache.dispose();
      for (const b of bodies.values()) b.m.delete();
    }
  });

  it('nunca deja la división sin piezas: si todo está bajo el umbral de descarte, no descarta nada', () => {
    const tiny = cubeAt({ min: [0, 0, 0], max: [0.5, 0.5, 0.5] });
    const warnings: EngineWarning[] = [];
    const { bodies, cache } = buildBodies(w, [{ cell: [0, 0, 0], m: tiny }], bounds, opts, warnings);
    try {
      expect(bodies.size).toBe(1);
      expect(warnings.some((q) => q.code === 'SPLIT_FRAGMENTS_DISCARDED')).toBe(false);
    } finally {
      cache.dispose();
      for (const b of bodies.values()) b.m.delete();
    }
  });
});
