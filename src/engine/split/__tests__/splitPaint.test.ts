/**
 * @file src/engine/split/__tests__/splitPaint.test.ts
 * @description «Dividir conserva la pintura por cara» (`docs/diseno/DIVIDIR_CONSERVA_PINTURA.md`), motor de Dividir por
 * cama y con cortes a mano: esfera de radio 30 mm con el color base y dos colores pintados. Criterios 1 y 2: las caras
 * originales de las piezas conservan su color (con la geometría del caso, sin contar las que tocan un borde entre
 * colores) y la superficie de cada color coincide con la del modelo (0,5 %). Criterio 3: tapas de corte y caras de
 * conectores en el color base; una pieza lleva `faceColors` solo si tiene caras de otro color. Criterio 6: dos esferas
 * pintadas que se cruzan se unen antes de cortar y cada cara exterior conserva el color de la esfera de la que viene.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Vec3 } from '../../../types/kura';
import { initManifoldEngine } from '../../manifoldKernel';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { executeBedSplitGeometry, planBedSplit, type BedSplitExecuteOptions, type BedSplitPlanOptions, type BedSplitResult } from '..';
import {
  areaByColor, BASE, nearSphereBorder, paintedSphere, readPieceColors, sphereColorAt, worstAreaError, type PieceColorReport,
  GREEN, RADIUS, RED,
} from './paintFixtures';
import { disposeShells, meshOfShells, realVolume, twoSpheres } from './crossedShellsFixtures';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

const BED40 = { widthMm: 40, depthMm: 40, heightMm: 40 };
const BED200 = { widthMm: 200, depthMm: 200, heightMm: 200 };

async function split(bed: typeof BED40, plan: BedSplitPlanOptions = {}, exec: BedSplitExecuteOptions = {}) {
  const mesh = paintedSphere(w);
  const obj = makeObject('esfera', mesh, { color: BASE });
  const p = await planBedSplit(obj, bed, { maxPieces: 'auto', connector: null, ...plan });
  const res = await executeBedSplitGeometry(obj, p, { labels: 'none', ...exec });
  return { mesh, res };
}

function report(res: BedSplitResult): PieceColorReport {
  const pieces = res.parts.map((p) => ({ mesh: p.mesh, offset: p.assembly.position, color: BASE }));
  return readPieceColors(pieces, BASE, [[0, 0, 0]], sphereColorAt, nearSphereBorder);
}

/** Lo que piden los criterios 2 y 3 sobre un resultado. */
function expectPaintKept(mesh: ReturnType<typeof paintedSphere>, res: BedSplitResult): PieceColorReport {
  const r = report(res);
  expect(r.checkedOriginal).toBeGreaterThan(500);
  expect(r.wrongOriginal).toBe(0);
  expect(worstAreaError(areaByColor(mesh, BASE), r.originalArea)).toBeLessThan(0.005);
  expect(r.newFaces).toBeGreaterThan(0);
  expect(r.wrongNew).toBe(0);
  for (const p of res.parts) {
    const fc = p.mesh.faceColors;
    // Solo lleva pintura por cara si alguna cara no es del color base
    if (fc) {
      expect(fc).toHaveLength(p.mesh.indices.length / 3);
      expect(fc.some((c) => c !== BASE)).toBe(true);
    }
  }
  return r;
}

describe('Dividir conserva la pintura: por cama y con cortes a mano', () => {
  it('por cama de 40 × 40 × 40 mm: cada pieza conserva el color de sus caras (criterios 1 y 2)', async () => {
    const { mesh, res } = await split(BED40);
    expect(res.parts.length).toBe(8);
    expectPaintKept(mesh, res);
    expect(res.parts.filter((p) => p.mesh.faceColors).length).toBeGreaterThan(0);
  }, 240_000);

  it('con un corte a mano en X = 5: las dos piezas conservan la pintura (criterios 1 y 2)', async () => {
    const { mesh, res } = await split(BED200, { manualCuts: [{ axis: 'x', positionMm: 5 }] });
    expect(res.parts.length).toBe(2);
    expectPaintKept(mesh, res);
  }, 240_000);
});

describe('Dividir conserva la pintura: partes que se cruzan (criterio 6)', () => {
  const BLUE = '#2563eb';
  const A: Vec3 = [0, 0, 0];
  const B: Vec3 = [22, 12, 8];
  const off = (c: Vec3, s: Vec3) => Math.hypot(c[0] - s[0], c[1] - s[1], c[2] - s[2]) - RADIUS;
  /** Esfera A roja con un trazo azul abajo (y < −24), esfera B verde; el objeto es del color base. */
  const colorAt = (c: Vec3) => (Math.abs(off(c, A)) < Math.abs(off(c, B)) ? (c[1] < -24 ? BLUE : RED) : GREEN);
  const near = (c: Vec3) => (Math.abs(off(c, A)) < 1 && Math.abs(off(c, B)) < 1) || Math.abs(c[1] + 24) < 4.5;

  it('dos esferas pintadas solapadas: se unen, cada cara lleva el color de su esfera y el volumen es el real', async () => {
    const shells = twoSpheres(w);
    const mesh = meshOfShells(shells);
    const real = realVolume(w, shells);
    disposeShells(shells);
    const n = mesh.indices.length / 3;
    const centroid = (t: number): Vec3 => [0, 1, 2].map((a) => [0, 1, 2].reduce((sum, k) => sum + mesh.positions[3 * mesh.indices[3 * t + k] + a], 0) / 3) as Vec3;
    const first = n / 2;
    const faceColors = Array.from({ length: n }, (_, t) => (t < first ? (centroid(t)[1] < -24 ? BLUE : RED) : GREEN));
    const obj = makeObject('esferas', { ...mesh, faceColors }, { color: BASE });
    const plan = await planBedSplit(obj, BED40, { maxPieces: 'auto', connector: null });
    const res = await executeBedSplitGeometry(obj, plan, { labels: 'none' });
    expect(res.warnings.filter((x) => x.code.startsWith('SPLIT_SHELLS_'))).toEqual([{ code: 'SPLIT_SHELLS_UNITED', params: { count: 2 } }]);
    const total = res.parts.reduce((sum, p) => sum + p.volumeMm3, 0) + Number(res.warnings.find((x) => x.code === 'SPLIT_FRAGMENTS_DISCARDED')?.params.volume ?? 0);
    expect(Math.abs(total - real) / real).toBeLessThan(1e-6);
    const pieces = res.parts.map((p) => ({ mesh: p.mesh, offset: p.assembly.position, color: BASE }));
    const r = readPieceColors(pieces, BASE, [A, B], colorAt, near);
    expect(r.checkedOriginal).toBeGreaterThan(500);
    expect(r.wrongOriginal).toBe(0);
    expect(r.wrongNew).toBe(0);
    for (const c of [RED, GREEN, BLUE]) expect(r.originalArea.get(c) ?? 0).toBeGreaterThan(10);
  }, 240_000);
});
