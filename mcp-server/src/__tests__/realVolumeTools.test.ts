/**
 * @file mcp-server/src/__tests__/realVolumeTools.test.ts
 * @description Volumen real por MCP (`docs/diseno/VOLUMEN_REAL_INSPECTOR.md`, criterios 1 y 7): dos cubos de 10 mm
 * cruzados en un objeto dan 1 640 mm³ en `kura_measure_object` sin la app y con la app conectada (el puente se simula
 * con el Command Bus real de la app), con el mismo resultado por los dos caminos; separar cuerpos avisa
 * `PARTS_OVERLAP` sin la app (en el resultado) y con la app (en el sobre, al lado del arreglo de piezas, que no cambia).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import { initManifoldEngine } from '../../../src/engine/manifoldKernel';
import { makeObject } from '../../../src/engine/__tests__/geometryTestUtils';
import { boxTriangles, cubesAt, weldedMesh } from '../../../src/engine/measure/__tests__/sharedCubesFixtures';
import { concat } from '../../../src/engine/split/__tests__/crossedShellsFixtures';
import { useKuraStore } from '../../../src/store/useKuraStore';
import type { KuraCommandRequest, MeshData, Vec3 } from '../../../src/types/kura';
import { session, text } from './mcpSessionTestUtils.js';

/** Dos cubos de 10 mm, el segundo desplazado `offset`, en una sola malla sin unir. */
async function cubes(offset: Vec3 = [5, 1, 2]): Promise<MeshData> {
  const w = await initManifoldEngine();
  const a = w.Manifold.cube([10, 10, 10], false);
  const b = w.Manifold.cube([10, 10, 10], false).translate(offset);
  try {
    return concat([{ m: a }, { m: b }]);
  } finally {
    a.delete();
    b.delete();
  }
}

const body = (res: Awaited<ReturnType<Awaited<ReturnType<typeof session>>['client']['callTool']>>) => {
  expect(Boolean(res.isError), text(res)).toBe(false);
  return JSON.parse(text(res));
};

/** Sesión sin la app con los cubos (o la malla dada) como objeto `cubos`. */
async function headlessSession(offset?: Vec3, mesh?: MeshData) {
  const s = await session();
  s.headless.addObject({ ...makeObject('cubos', mesh ?? (await cubes(offset))), name: 'Cubes' });
  return s;
}

/** Sesión con la app conectada: el puente lleva cada comando al Command Bus real con los mismos cubos. */
async function liveSession(offset?: Vec3, mesh?: MeshData) {
  const s = await session();
  useKuraStore.setState({ objects: [{ ...makeObject('cubos', mesh ?? (await cubes(offset))), name: 'Cubes' }], selectedIds: [], past: [], future: [], engineReady: true, busyOperation: null });
  vi.spyOn(s.bridge, 'isConnected').mockReturnValue(true);
  vi.spyOn(s.bridge, 'sendCommand').mockImplementation(async (command, params) =>
    useKuraStore.getState().executeCommand({ id: `t_${command}`, command: command as KuraCommandRequest['command'], params: params ?? {} }, 'mcp') as never);
  return s;
}

const measure = (s: Awaited<ReturnType<typeof session>>) => s.client.callTool({ name: 'kura_measure_object', arguments: { objectId: 'cubos' } });

describe('kura_measure_object con partes que se cruzan', () => {
  it('sin la app: 1 640 mm³, la suma y la línea', async () => {
    const r = body(await measure(await headlessSession()));
    expect(r).toMatchObject({
      volumeMm3: 1640, volumeMl: 1.64, volumeApproximate: false, partsSumMm3: 2000, crossingParts: 2,
      volumeNote: 'The parts of this model intersect; summed separately they would give 2000 mm³',
    });
    expect(r).not.toHaveProperty('warnings');
  });

  it('con la app: el mismo resultado por el Command Bus', async () => {
    const headless = body(await measure(await headlessSession()));
    const live = body(await measure(await liveSession()));
    expect(live.mode).toBe('live-bridge');
    expect(live.result).toEqual(headless);
  });

  it('tres cubos, dos con una cara en común (vértices soldados): la unión, el mismo número por los dos caminos', async () => {
    const mesh = weldedMesh(boxTriangles(cubesAt([[0, 0, 0], [20, 0, 0], [40, 0, 0]])));
    const headless = body(await measure(await headlessSession(undefined, mesh)));
    const live = body(await measure(await liveSession(undefined, { ...mesh })));
    expect(headless).toMatchObject({ volumeMm3: 128_000, volumeApproximate: false, partsSumMm3: 192_000 });
    expect(live.result).toEqual(headless);
  });

  it('partes separadas: el volumen de siempre, sin campos nuevos, por los dos caminos', async () => {
    const headless = body(await measure(await headlessSession([30, 0, 0])));
    const live = body(await measure(await liveSession([30, 0, 0])));
    expect(headless).toMatchObject({ volumeMm3: 2000, volumeApproximate: false });
    expect(headless).not.toHaveProperty('volumeNote');
    expect(live.result).toEqual(headless);
  });
});

describe('Separar cuerpos avisa si las partes se cruzan', () => {
  const OVERLAP = { code: 'PARTS_OVERLAP', params: { count: 2, extraMm3: 360 }, message: '2 parts intersect: together they add up to 360 mm³ more than the model.' };

  for (const tool of ['kura_separate_bodies', 'kura_split_disconnected']) {
    it(`${tool} sin la app: el aviso en el resultado`, async () => {
      const s = await headlessSession();
      const r = body(await s.client.callTool({ name: tool, arguments: { objectId: 'cubos' } }));
      expect(r.parts).toHaveLength(2);
      expect(r.warnings).toContainEqual(expect.objectContaining(OVERLAP));
    });

    it(`${tool} con la app: el arreglo de piezas no cambia y el aviso va en el sobre`, async () => {
      const s = await liveSession();
      const r = body(await s.client.callTool({ name: tool, arguments: { objectId: 'cubos' } }));
      expect(Array.isArray(r.result)).toBe(true);
      expect(r.result).toHaveLength(2);
      expect(r.result[0]).toEqual(expect.objectContaining({ id: expect.any(String), name: expect.any(String) }));
      expect(r.warnings).toContainEqual(expect.objectContaining(OVERLAP));
    });
  }

  it('partes separadas: sin aviso por los dos caminos', async () => {
    const h = body(await (await headlessSession([30, 0, 0])).client.callTool({ name: 'kura_separate_bodies', arguments: { objectId: 'cubos' } }));
    expect(h).not.toHaveProperty('warnings');
    const l = body(await (await liveSession([30, 0, 0])).client.callTool({ name: 'kura_separate_bodies', arguments: { objectId: 'cubos' } }));
    expect(l).not.toHaveProperty('warnings');
    expect(l.result).toHaveLength(2);
  });
});
