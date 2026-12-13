/**
 * @file src/engine/split/__tests__/splitPaint.test.ts
 * @description «Dividir conserva la pintura por cara» (`docs/diseno/DIVIDIR_CONSERVA_PINTURA.md`), motor de Dividir por
 * cama y con cortes a mano: esfera de radio 30 mm con el color base y dos colores pintados. Criterios 1 y 2: las caras
 * originales de las piezas conservan su color (con la geometría del caso, sin contar las que tocan un borde entre
 * colores) y la superficie de cada color coincide con la del modelo (0,5 %). Criterio 3: tapas de corte y caras de
 * conectores en el color base; una pieza lleva `faceColors` solo si tiene caras de otro color.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifoldEngine } from '../../manifoldKernel';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { executeBedSplitGeometry, planBedSplit, type BedSplitExecuteOptions, type BedSplitPlanOptions, type BedSplitResult } from '..';
import {
  areaByColor, BASE, nearSphereBorder, paintedSphere, readPieceColors, sphereColorAt, worstAreaError, type PieceColorReport,
} from './paintFixtures';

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
