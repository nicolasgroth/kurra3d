/**
 * @file src/engine/__tests__/cutConnectorSuggest.test.ts
 * @description Valores recomendados de conectores del corte: toro de 47×11×47, cubo de 10 mm y pieza en L.
 * Cada recomendación debe cortar sin error con `planeCutWithConnectors`; sobre el máximo no debe caber.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { PlaneCutOptions, SceneObject } from '../../types/kura';
import { CONNECTOR_MIN_WALL_MM } from '../cutConnectorChecks';
import { layoutForCut } from '../cutConnectorLayout';
import { checkCutConnectorFit, checkCutConnectors, cutConnectorCenters, cutOffsetRange, suggestCutConnectors, type CutConnectorFitParams, type CutPiece, type KnownLimits } from '../cutConnectorSuggest';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../manifoldKernel';
import { planeCutWithConnectors } from '../operations';
import { applyTransformToMesh, createPrimitiveMesh } from '../primitives';
import { makeObject } from './geometryTestUtils';

async function lShape(): Promise<SceneObject> {
  const wasm = await initManifoldEngine();
  const a = wasm.Manifold.cube([30, 10, 10], false);
  const b = wasm.Manifold.cube([10, 10, 30], false);
  const u = wasm.Manifold.union([a, b]);
  const mesh = manifoldToMeshData(u);
  for (const h of [a, b, u]) h.delete();
  return makeObject('l', mesh);
}

function options(s: { size: number; depth: number; count: number }, axis: 'x' | 'y' | 'z', offset: number): PlaneCutOptions {
  return {
    axis,
    offset,
    connectorType: 'dowel',
    connectorSize: s.size,
    connectorDepth: s.depth,
    tolerance: 0.25,
    connectorCount: s.count,
    keepMode: 'both',
  };
}

describe('suggestCutConnectors', () => {
  it('toro 47×11×47: la recomendación corta sin error (el defecto de 4 mm no cabía)', async () => {
    const mesh = await createPrimitiveMesh('torus', { outerRadius: 18, tubeRadius: 5.5 });
    const obj = makeObject('t', mesh);
    const s = await suggestCutConnectors(obj, 'y', 0);
    expect(s?.feasible).toBe(true);
    expect(s!.size).toBeGreaterThanOrEqual(2);
    expect(s!.depth).toBeGreaterThanOrEqual(3);
    expect(s!.count).toBe(2);
    await expect(planeCutWithConnectors(obj, options(s!, 'y', 0))).resolves.toBeTruthy();
  });

  it('cubo de 10 mm: valores pequeños que caben y cortan', async () => {
    const mesh = await createPrimitiveMesh('box', { width: 10, height: 10, depth: 10 });
    const obj = makeObject('c', mesh);
    const s = await suggestCutConnectors(obj, 'y', 0);
    expect(s?.feasible).toBe(true);
    expect(s!.size).toBeLessThan(5);
    expect(s!.depth).toBeLessThan(5);
    await expect(planeCutWithConnectors(obj, options(s!, 'y', 0))).resolves.toBeTruthy();
  });

  it('pieza en L: recomienda para dos ejes y el rango de desplazamiento sigue la extensión', async () => {
    const obj = await lShape();
    for (const axis of ['x', 'z'] as const) {
      const s = await suggestCutConnectors(obj, axis, 0);
      expect(s?.feasible).toBe(true);
      await expect(planeCutWithConnectors(obj, options(s!, axis, 0))).resolves.toBeTruthy();
    }
    const r = cutOffsetRange(obj, 'x');
    expect(r.max).toBeGreaterThan(10);
    expect(r.max).toBeLessThan(15);
    expect(cutOffsetRange(obj, 'y').max).toBeLessThan(5);
  });

  it('plano fuera de la pieza devuelve null', async () => {
    const mesh = await createPrimitiveMesh('box', { width: 10, height: 10, depth: 10 });
    expect(await suggestCutConnectors(makeObject('c', mesh), 'y', 50)).toBeNull();
  });
});

describe('la recomendación no pasa de los máximos que se muestran', () => {
  const RINGS = [[20, 14, 8], [18, 13.3, 7], [30, 22, 12]] as const;
  it.each(RINGS)('anillo de radio %s / %s y alto %s: en los tres ejes y los tres tipos, y cabe', async (outer, inner, height) => {
    const wasm = await initManifoldEngine();
    const parts = [wasm.Manifold.cylinder(height, outer, outer, 48, true), wasm.Manifold.cylinder(height + 2, inner, inner, 48, true)];
    const ring = wasm.Manifold.difference(parts).rotate([90, 0, 0]);
    const obj = makeObject('r', manifoldToMeshData(ring));
    for (const h of [...parts, ring]) h.delete();
    let checked = 0;
    for (const axis of ['x', 'y', 'z'] as const) {
      for (const type of ['dowel', 'peg', 'dovetail'] as const) {
        const s = await suggestCutConnectors(obj, axis, 0, { type });
        if (!s?.feasible) continue;
        checked++;
        const where = `${axis} ${type}: ${JSON.stringify(s)}`;
        const values = { size: s.size, depth: s.depth, tolerance: 0.25, count: s.count };
        const { limits } = (await checkCutConnectors({ piece: obj, axis, offset: 0, type, params: values, suggest: false }))!;
        expect(s.size, where).toBeLessThanOrEqual(limits!.size!);
        expect(s.depth, where).toBeLessThanOrEqual(limits!.depth!);
        expect(s.count, where).toBeLessThanOrEqual(limits!.count!);
        expect(await checkCutConnectorFit(obj, axis, 0, type, values), where).toBe(true);
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('posiciones de los conectores (vista previa = corte real)', () => {
  it('la sugerencia y cutConnectorCenters devuelven las posiciones que usa el corte', async () => {
    const mesh = await createPrimitiveMesh('box', { width: 40, height: 20, depth: 30 });
    const obj = makeObject('b', mesh);
    const s = await suggestCutConnectors(obj, 'y', 2);
    expect(s?.feasible).toBe(true);
    expect(s!.centers).toHaveLength(s!.count);

    const wasm = await initManifoldEngine();
    const world = applyTransformToMesh(obj.mesh, obj.position, obj.rotation, obj.scale);
    const manifold = meshDataToManifold(wasm, world);
    const bbox = manifold.boundingBox();
    const cutCoord = (bbox.min[1] + bbox.max[1]) / 2 + 2;
    const real = layoutForCut(manifold, 'y', cutCoord, { type: 'dowel', size: s!.size, depth: s!.depth, tolerance: 0.25, count: s!.count }, CONNECTOR_MIN_WALL_MM);
    manifold.delete();
    expect(s!.centers).toEqual(real.centers);
    for (const c of s!.centers) expect(c[1]).toBeCloseTo(cutCoord, 6);

    const direct = await cutConnectorCenters(obj, 'y', 2, 'dowel', { size: s!.size, depth: s!.depth, tolerance: 0.25, count: s!.count });
    expect(direct).toEqual(real.centers);
    // El corte real con esos parámetros funciona
    await expect(planeCutWithConnectors(obj, options(s!, 'y', 2))).resolves.toBeTruthy();
    // Un tamaño que no cabe no devuelve posiciones
    expect(await cutConnectorCenters(obj, 'y', 2, 'dowel', { size: 40, depth: 6, tolerance: 0.25, count: 2 })).toEqual([]);
  });
});

describe('checkCutConnectors (todo lo del panel en una sola vez)', () => {
  const box = async () => makeObject('b', await createPrimitiveMesh('box', { width: 40, height: 20, depth: 30 }));
  const params = { size: 3, depth: 4, tolerance: 0.25, count: 2 };

  it('con sugerencia: cabida y centros son los de los valores sugeridos, no los del panel', async () => {
    const piece = await box();
    const check = await checkCutConnectors({ piece, axis: 'y', offset: 2, type: 'dowel', params: { ...params, size: 40 }, suggest: true });
    const suggestion = await suggestCutConnectors(piece, 'y', 2, { type: 'dowel', tolerance: 0.25 });
    expect(check).toMatchObject({ suggestion, fits: true, centers: suggestion!.centers, zones: { total: 1, skipped: 0 } });
    // Los máximos son los de las medidas sugeridas, no los de las del panel.
    const { size, depth, count } = suggestion!;
    const alone = await checkCutConnectors({ piece, axis: 'y', offset: 2, type: 'dowel', params: { size, depth, count, tolerance: 0.25 }, suggest: false });
    expect(check!.limits).toEqual(alone!.limits);
  });

  it('con todo escrito (`typed`): trae los mismos máximos y comprueba lo escrito, igual que en dos llamadas', async () => {
    const mesh = await createPrimitiveMesh('box', { width: 60, height: 40, depth: 40 });
    const base = { piece: makeObject('k', mesh), axis: 'y', offset: 0, type: 'dowel' } as const;
    for (const params of [{ size: 3, depth: 6, tolerance: 0.25, count: 2 }, { size: 30, depth: 6, tolerance: 0.25, count: 2 }]) {
      const once = await checkCutConnectors({ ...base, params, suggest: true, typed: ['size', 'depth', 'count'] });
      const suggested = await checkCutConnectors({ ...base, params, suggest: true });
      const typed = await checkCutConnectors({ ...base, params, suggest: false });
      expect(once).toEqual({ ...typed, suggestion: suggested!.suggestion });
      expect(once!.fits).toBe(params.size === 3);
    }
  });

  it('con una sola medida escrita, el resto se comprueba con lo recomendado: placa de 5 mm con Ø3 y 6 mm de profundidad en el panel', async () => {
    const piece = makeObject('placa', await createPrimitiveMesh('box', { width: 60, height: 5, depth: 40 }));
    const params = { size: 1.5, depth: 6, tolerance: 0.25, count: 2 };
    const ask = (typed: readonly ('size' | 'depth')[]) => checkCutConnectors({ piece, axis: 'y', offset: 0, type: 'dowel', params, suggest: true, typed });
    const check = await ask(['size']);
    expect(check!.suggestion!.depth).toBeLessThan(2);
    expect(check).toMatchObject({ fits: true, centers: await cutConnectorCenters(piece, 'y', 0, 'dowel', { ...params, depth: check!.suggestion!.depth, count: check!.suggestion!.count }) });
    // La profundidad escrita sí se respeta, y no cabe.
    expect((await ask(['size', 'depth']))!.fits).toBe(false);
  });

  it('sin sugerencia: cabida y centros de los valores pedidos', async () => {
    const piece = await box();
    const ask = (p: typeof params) => checkCutConnectors({ piece, axis: 'x', offset: 0, type: 'peg', params: p, suggest: false });
    expect(await ask(params)).toMatchObject({ suggestion: null, fits: true, centers: await cutConnectorCenters(piece, 'x', 0, 'peg', params), zones: { total: 1, skipped: 0 } });
    expect(await ask({ ...params, size: 40 })).toMatchObject({ suggestion: null, fits: false, centers: [], zones: null });
  });

  describe('máximos de cada medida con las otras como están', () => {
    const fitsWith = (piece: CutPiece, type: 'dowel' | 'peg' | 'dovetail', values: CutConnectorFitParams) => checkCutConnectorFit(piece, 'y', 0, type, values);
    const check = (piece: CutPiece, type: 'dowel' | 'peg' | 'dovetail', values: CutConnectorFitParams, known?: KnownLimits) =>
      checkCutConnectors({ piece, axis: 'y', offset: 0, type, params: values, suggest: false, known });

    it.each(['dowel', 'peg', 'dovetail'] as const)('%s: el máximo cabe y el valor siguiente que se puede escribir, no', async (type) => {
      const piece = makeObject('k', await createPrimitiveMesh('box', { width: 50, height: 30, depth: 36 }));
      for (const values of [{ size: 4, depth: 6, tolerance: 0.25, count: 2 }, { size: 2, depth: 11, tolerance: 0.3, count: 5 }, { size: 30, depth: 6, tolerance: 0.25, count: 1 }]) {
        const { limits } = (await check(piece, type, values))!;
        for (const [measure, step, top] of [['size', 0.05, 250], ['depth', 0.1, 500], ['count', 1, 8]] as const) {
          const max = limits![measure];
          if (max === null) continue;
          const where = `${type} ${measure} ${max} ${JSON.stringify(values)}`;
          expect(await fitsWith(piece, type, { ...values, [measure]: max }), where).toBe(true);
          if (max < top) expect(await fitsWith(piece, type, { ...values, [measure]: max + step }), where).toBe(false);
        }
      }
    });

    it('cambian con las medidas del panel: con conectores más grandes caben menos y con menos conectores caben más grandes', async () => {
      const piece = makeObject('k', await createPrimitiveMesh('box', { width: 60, height: 40, depth: 24 }));
      const small = (await check(piece, 'dowel', { size: 2, depth: 6, tolerance: 0.25, count: 2 }))!.limits!;
      const large = (await check(piece, 'dowel', { size: 8, depth: 6, tolerance: 0.25, count: 2 }))!.limits!;
      expect(large.count!).toBeLessThan(small.count!);
      const many = (await check(piece, 'dowel', { size: 2, depth: 6, tolerance: 0.25, count: small.count! }))!.limits!;
      expect(many.size!).toBeLessThan(small.size!);
    });

    it('una medida que no cabe trae su máximo; las que no lo arreglan solas no traen ninguno', async () => {
      const piece = makeObject('k', await createPrimitiveMesh('box', { width: 40, height: 40, depth: 40 }));
      const { fits, limits } = (await check(piece, 'dowel', { size: 100, depth: 6, tolerance: 0.25, count: 2 }))!;
      expect(fits).toBe(false);
      expect(limits!.size).toBeGreaterThan(1);
      expect(limits).toMatchObject({ depth: null, count: null });
    });

    it('partir de los máximos ya conocidos da lo mismo', async () => {
      const piece = makeObject('k', await createPrimitiveMesh('box', { width: 50, height: 30, depth: 36 }));
      const first = { size: 4, depth: 6, tolerance: 0.25, count: 2 };
      const known: KnownLimits = { values: first, limits: (await check(piece, 'dowel', first))!.limits! };
      for (const values of [{ ...first, size: 5 }, { ...first, depth: 3 }, { ...first, count: 4 }, { ...first, tolerance: 0.4 }, { ...first, size: 60 }]) {
        expect((await check(piece, 'dowel', values, known))!.limits, JSON.stringify(values)).toEqual((await check(piece, 'dowel', values))!.limits);
      }
    });
  });

  it('si no cabe ningún conector lo dice, sin centros', async () => {
    const piece = makeObject('fina', await createPrimitiveMesh('box', { width: 1, height: 20, depth: 1 }));
    const check = await checkCutConnectors({ piece, axis: 'y', offset: 0, type: 'dowel', params, suggest: true });
    expect(check).toMatchObject({ suggestion: { feasible: false }, fits: false, centers: [], limits: null });
  });

  it('plano fuera de la pieza devuelve null', async () => {
    expect(await checkCutConnectors({ piece: await box(), axis: 'y', offset: 50, type: 'dowel', params, suggest: true })).toBeNull();
  });
});
