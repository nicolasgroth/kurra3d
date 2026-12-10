/**
 * @file src/engine/split/__tests__/splitSliverOverlap.test.ts
 * @description Dividir no deja astillas fundidas que se solapan con otra pieza, con Manifold real. La pieza generada
 * reproduce lo visto en un modelo real: una cáscara que se mete en el sólido (la malla se solapa consigo misma) asoma
 * 0,6 mm sobre el plano de corte; el corte la deja como cuerpo aparte de la celda de arriba, solapado con la pieza de
 * esa celda y apoyado en la de abajo. Bajo el umbral de descarte se descarta antes de intentar fundirla (no se funde
 * en la de abajo, que quedaría solapada con la de arriba); entre ese umbral y `minFragmentMm3` solo se funde en una
 * vecina con la que no quede solapada y, si ninguna sirve, queda como pieza propia con `SPLIT_FRAGMENT_KEPT`. Ningún
 * par de piezas se solapa más de 0,001 mm³ (intersección exacta) y piezas + descartado = modelo (1e-6 relativo).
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

/** Varias cáscaras cerradas en una sola malla, sin unir (pueden solaparse, como una malla que se cruza consigo misma). */
function shellsMesh(boxes: Box[]): MeshData {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const b of boxes) {
    const m = cubeAt(b);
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

async function splitAtY(obj: ReturnType<typeof blockWithTooth>['obj']): Promise<BedSplitResult> {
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

describe('Dividir: astillas solapadas', () => {
  it('una astilla bajo el umbral de descarte se descarta y no se funde en la vecina solapándose con otra', async () => {
    // Diente de 4 × 1,1 × 1 mm dentro del bloque: 2 mm³ bajo Y = 100 y 2,4 mm³ sobre él; umbral de descarte: 20 mm³.
    // Hoy la astilla de arriba se funde en la pieza de abajo (y la de abajo en la de arriba): quedan solapadas.
    const tooth: Box = { min: [-2, CUT_Y - 0.5, -0.5], max: [2, CUT_Y + 0.6, 0.5] };
    const { obj, volume } = blockWithTooth(tooth);
    expect(boxVolume(tooth)).toBeLessThan(Math.max(SPLIT_DISCARD_FRAGMENT_MM3, SPLIT_DISCARD_FRAGMENT_REL * volume));
    const res = await splitAtY(obj);
    expect(res.warnings.filter((x) => x.code === 'SPLIT_FRAGMENT_MERGED')).toEqual([]);
    // Las dos partes del diente se descartan. Su volumen tras el corte no es el de la caja: Manifold no garantiza el
    // volumen al cortar una malla que se cruza consigo misma (aquí ~2,9 de 4,4 mm³); la cuenta de abajo lo acota.
    const discarded = res.warnings.find((x) => x.code === 'SPLIT_FRAGMENTS_DISCARDED')?.params;
    expect(discarded?.count).toBe(2);
    expect(Number(discarded?.volume)).toBeGreaterThan(0);
    expect(Number(discarded?.volume)).toBeLessThanOrEqual(boxVolume(tooth));
    expect(res.parts.map((p) => p.code).sort()).toEqual(['A1', 'A2']);
    expect(maxPairOverlap(res)).toBeLessThanOrEqual(0.001);
    expect(Math.abs(partsVolume(res) + discardedVolume(res) - volume) / volume).toBeLessThan(1e-6);
    expect(Math.abs(res.sourceVolumeMm3 - volume) / volume).toBeLessThan(1e-6);
  }, 60_000);

  it('un fragmento sobre ese umbral que quedaría solapado no se funde: queda como pieza propia con SPLIT_FRAGMENT_KEPT', async () => {
    // Diente de 10 × 1,1 × 10 mm: ~50 mm³ bajo el plano y ~60 sobre él, sobre el umbral de descarte (20) y bajo
    // minFragmentMm3 (2000). Cualquier fusión dejaría la pieza solapada con el bloque del otro lado.
    const tooth: Box = { min: [-5, CUT_Y - 0.5, -5], max: [5, CUT_Y + 0.6, 5] };
    const { obj } = blockWithTooth(tooth);
    const res = await splitAtY(obj);
    expect(res.warnings.filter((x) => x.code === 'SPLIT_FRAGMENT_MERGED')).toEqual([]);
    const kept = res.warnings.filter((x) => x.code === 'SPLIT_FRAGMENT_KEPT').map((x) => Number(x.params.volume));
    expect(kept).toHaveLength(2);
    for (const v of kept) expect(v).toBeGreaterThan(20);
    expect(res.warnings.some((x) => x.code === 'SPLIT_FRAGMENTS_DISCARDED')).toBe(false);
    expect(res.parts).toHaveLength(4);
    // Los bloques no cruzan el plano: ninguno absorbió una parte del diente
    const blocks = res.parts.filter((p) => p.volumeMm3 > 1000);
    expect(blocks.find((p) => p.cell[1] === 0)!.bounds.max[1]).toBeCloseTo(CUT_Y, 3);
    expect(blocks.find((p) => p.cell[1] === 1)!.bounds.min[1]).toBeCloseTo(CUT_Y, 3);
    for (const b of blocks) expect(b.volumeMm3).toBeCloseTo(boxVolume(BLOCK) / 2, 3);
    // Sin cuenta de volumen contra el modelo: al cortar el diente solapado Manifold pierde ~17 mm³ (ver la prueba anterior)
  }, 60_000);
});

describe('buildBodies: fusión sin solapes', () => {
  const bounds = [[0, 10, 20], [0, 10], [0, 10]];
  const opts = { minFragmentMm3: 500, usable: [200, 200, 200] as Vec3, codeOf: (c: Cell) => `A${c[0] + 1}` };

  it('si la vecina con más cara quedaría solapada, prueba la siguiente', () => {
    // Celda 0: `a` (toca al fragmento en 4 mm²) y `x` (2 mm²), que entra 0,5 mm en la celda 1 y cubre la mitad del
    // fragmento. Fundido en `a`, el fragmento quedaría solapado con `x`; fundido en `x`, no.
    const a: Box = { min: [0, 0, 0], max: [10, 10, 10] };
    const x: Box = { min: [5, 0.5, 0.5], max: [10.5, 2.5, 1.5] };
    const ax = shellsMesh([a, x]);
    const cells: Array<{ cell: Cell; m: Manifold }> = [
      { cell: [0, 0, 0], m: new w.Manifold(new w.Mesh({ numProp: 3, vertProperties: ax.positions, triVerts: ax.indices })) },
      { cell: [1, 0, 0], m: cubeAt({ min: [10, 0.5, 0.5], max: [10.5, 4.5, 1.5] }) },
    ];
    const warnings: EngineWarning[] = [];
    // Umbral de descarte: 1 mm³ (el total es ~1003 mm³); el fragmento tiene 2 mm³
    // minFragmentMm3 = 5: solo el fragmento (2 mm³) es fragmento; `x` (11 mm³) no
    const { bodies, cache } = buildBodies(w, cells, bounds, { ...opts, minFragmentMm3: 5 }, warnings);
    try {
      expect(bodies.size).toBe(2);
      const vols = [...bodies.values()].map((b) => b.m.volume()).sort((p, q) => q - p);
      // `x` (11 mm³) absorbió el fragmento (2 mm³, 1 de ellos ya dentro de `x`): 12 mm³; `a` quedó igual
      expect(vols[0]).toBeCloseTo(1000, 6);
      expect(vols[1]).toBeCloseTo(12, 6);
      expect(warnings.filter((q) => q.code === 'SPLIT_FRAGMENT_MERGED')).toHaveLength(1);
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
