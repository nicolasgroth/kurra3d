/**
 * @file src/engine/split/__tests__/splitSolidRegression.test.ts
 * @description Regresión de Dividir con modelos macizos: conservar el hueco de los modelos ahuecados no cambia nada en
 * un modelo sin cavidades. La instantánea se tomó con el código anterior al cambio (piezas, volúmenes, mallas, uniones,
 * conectores y avisos) y debe coincidir exactamente: un bloque con pestaña que se funde (fragmento), una caja en
 * rejilla 2×2 con espigas y una L con tarugos sueltos por cortes a mano.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { initManifoldEngine, manifoldToMeshData } from '../../manifoldKernel';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { executeBedSplitGeometry, planBedSplit, type BedSplitPlanOptions, type BedSplitResult } from '..';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

const r = (v: number, d = 4) => Math.round(v * 10 ** d) / 10 ** d;

/** Huella exacta del resultado: lo que ve la persona (piezas, uniones y avisos) y una suma de cada malla. */
function fingerprint(res: BedSplitResult) {
  return {
    parts: res.parts.map((p) => ({
      code: p.code, cell: p.cell, volume: r(p.volumeMm3), tris: p.mesh.indices.length / 3,
      sum: r(p.mesh.positions.reduce((s, v) => s + v, 0), 2), joints: p.jointLabels, step: p.assemblyStep, dir: p.insertDirection,
    })),
    joints: res.joints.map((j) => ({
      label: j.label, axis: j.axis, position: r(j.position), a: j.a.code, b: j.b.code, kind: j.kind,
      connector: j.connector && { type: j.connector.type, size: r(j.connector.size), count: j.connector.count },
      centers: j.connectorCenters.map((c) => c.map((v) => r(v, 3))), area: r(j.contactAreaMm2, 2),
    })),
    looseDowels: res.looseDowels.map((d) => ({ d: d.diameterMm, l: d.lengthMm, n: d.count })),
    volumes: [r(res.sourceVolumeMm3), r(res.clearanceVolumeMm3), r(res.engravedVolumeMm3)],
    glue: res.glueJoints,
    warnings: res.warnings.map((x) => [x.code, x.params]),
  };
}

function objectOf(build: () => ReturnType<ManifoldToplevel['Manifold']['cube']>) {
  const m = build();
  const mesh = manifoldToMeshData(m);
  m.delete();
  return makeObject('macizo', mesh);
}

async function run(obj: ReturnType<typeof objectOf>, bed: { widthMm: number; depthMm: number; heightMm: number }, opts: BedSplitPlanOptions, minFragmentMm3?: number) {
  const plan = await planBedSplit(obj, bed, { allowRotation: false, ...opts });
  const res = await executeBedSplitGeometry(obj, plan, { labels: 'none', ...(minFragmentMm3 !== undefined ? { minFragmentMm3 } : {}) });
  return { occupancy: plan.occupancy && { pieces: plan.occupancy.pieces, joints: plan.occupancy.joints }, ...fingerprint(res) };
}

describe('Dividir un modelo macizo da lo mismo que antes', () => {
  it('bloque con pestaña que se funde', async () => {
    const obj = objectOf(() => {
      const block = w.Manifold.cube([100, 100, 100], false).translate([-50, 0, -50]);
      const tab = w.Manifold.cube([4, 6, 4], false).translate([-2, 100, -2]);
      const m = w.Manifold.union([block, tab]);
      block.delete();
      tab.delete();
      return m;
    });
    const out = await run(obj, { widthMm: 250, depthMm: 250, heightMm: 110.5 }, { axes: ['y'], planePositions: { y: [100] }, connector: null }, 500);
    expect(out).toMatchSnapshot();
  }, 60_000);

  it('caja en rejilla 2×2 con espigas', async () => {
    const obj = objectOf(() => w.Manifold.cube([120, 50, 120], false).translate([-60, 0, -60]));
    const out = await run(obj, { widthMm: 80, depthMm: 80, heightMm: 200 }, {
      connector: { type: 'dowel', size: 4, depth: 6, tolerance: 0.25, count: 2 },
    });
    expect(out).toMatchSnapshot();
  }, 120_000);

  it('L con tarugos sueltos por cortes a mano', async () => {
    const obj = objectOf(() => {
      const a = w.Manifold.cube([80, 20, 40], false).translate([-40, 0, -20]);
      const b = w.Manifold.cube([20, 60, 40], false).translate([-40, 20, -20]);
      const m = w.Manifold.union([a, b]);
      a.delete();
      b.delete();
      return m;
    });
    const out = await run(obj, { widthMm: 250, depthMm: 250, heightMm: 250 }, {
      manualCuts: [{ axis: 'x', positionMm: -10 }, { axis: 'y', positionMm: 30 }],
      connector: { type: 'loose-dowel', size: 3, depth: 6, tolerance: 0.2, count: 2 },
    });
    expect(out).toMatchSnapshot();
  }, 120_000);
});
