/**
 * @file src/engine/zones/__tests__/zonesPaint.test.ts
 * @description «Dividir conserva la pintura por cara» en Dividir por zonas (`docs/diseno/DIVIDIR_CONSERVA_PINTURA.md`,
 * criterios 1, 2 y 4): una pesa de dos esferas unidas con una de ellas pintada se divide por zonas y cada pieza
 * conserva el color de sus caras originales; las tapas quedan del color base y la superficie de cada color coincide con
 * la del modelo. La superficie medida por zona es la misma que sin pintura.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifoldEngine } from '../../manifoldKernel';
import { makeObject } from '../../__tests__/geometryTestUtils';
import {
  areaByColor, BASE, DUMBBELL_CENTERS, dumbbellColorAt, nearSphereBorder, paintedDumbbell, readPieceColors, worstAreaError,
} from '../../split/__tests__/paintFixtures';
import type { ZoneRecipe } from '../zoneTypes';
import { splitObjectByZones } from '../zoneSplit';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

const BRANCHES: ZoneRecipe = { method: 'branches', sensitivity: 0.1, edits: [] };

describe('Dividir por zonas conserva la pintura', () => {
  it('pesa con una esfera pintada: las piezas conservan sus colores y las tapas quedan del color base', async () => {
    const mesh = paintedDumbbell(w);
    const obj = makeObject('pesa', mesh, { color: BASE });
    const { split: res } = await splitObjectByZones(obj, BRANCHES, { execute: { connector: null } });
    expect(res.parts.length).toBeGreaterThanOrEqual(2);
    const pieces = res.parts.map((p) => ({ mesh: p.mesh, offset: p.assembly.position, color: BASE }));
    const r = readPieceColors(pieces, BASE, DUMBBELL_CENTERS, dumbbellColorAt, (c) => nearSphereBorder(c) || Math.abs(c[0]) < 6);
    expect(r.checkedOriginal).toBeGreaterThan(500);
    expect(r.wrongOriginal).toBe(0);
    expect(r.newFaces).toBeGreaterThan(0);
    expect(r.wrongNew).toBe(0);
    expect(worstAreaError(areaByColor(mesh, BASE), r.originalArea)).toBeLessThan(0.005);
    expect(res.parts.some((p) => p.mesh.faceColors?.some((c) => c !== BASE))).toBe(true);

    // La superficie de cada zona (lo que mide el corte) no cambia con la pintura
    const plain = await splitObjectByZones(makeObject('pesa', { positions: mesh.positions, indices: mesh.indices }, { color: BASE }), BRANCHES, {
      execute: { connector: null },
    });
    expect(plain.split.parts.map((p) => [p.code, p.volumeMm3.toFixed(3)])).toEqual(res.parts.map((p) => [p.code, p.volumeMm3.toFixed(3)]));
    expect(plain.split.partZones).toEqual(res.partZones);
  }, 240_000);
});
