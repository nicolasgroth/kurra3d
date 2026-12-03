/**
 * @file src/store/modules/__tests__/splitZonesWrite.test.ts
 * @description `split_by_zones` en la app (lote 2 de «Dividir por zonas»). Nace apagado (`module-disabled`). Criterio
 * 8, lado de la app: con zonas en ciclo responde `ZONES_CYCLE` y la escena y el historial no cambian. Criterio 9: con
 * la app en inglés, el comando y el motor sin app (`KuraHeadlessEngine.splitByZones`, el camino de
 * `kura_split_by_zones`) dan las mismas piezas (nombres, zonas, volúmenes en 1e-6) y las mismas uniones; `dryRun` no
 * cambia la escena ni el historial y da el mismo plan que `detect_zones` (y apagar el módulo lo cancela, como a
 * `detect_zones`); y un solo deshacer devuelve la escena.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import { getEngineClient, isEngineCancelled } from '../../../core/operations/engineClient';
import { parseSplitByZones, splitByZonesResponse, type SplitByZonesRequest, type SplitByZonesResponse } from '../../../core/bus/splitZonesSchema';
import type { SplitByZonesResult } from '../../../core/operations/splitZonesOperations';
import { makeObject } from '../../../engine/__tests__/geometryTestUtils';
import { branchOnBlockMesh, coarseMannequinMesh, handleOnBoxMesh } from '../../../engine/zones/__tests__/zoneFixtures';
import type { SceneObject } from '../../../types/kura';
import { useKuraStore } from '../../useKuraStore';
import { store } from '../../__tests__/storeTestUtils';
import { setModuleEnabled } from '../moduleActions';
import { runCommand, useModuleTestEnvironment } from './moduleTestUtils';

const ID = 'kura.split-zones';
const BED = { widthMm: 220, depthMm: 220, heightMm: 250 };

useModuleTestEnvironment();

interface HeadlessLike {
  addObject(obj: SceneObject): unknown;
  splitByZones(request: SplitByZonesRequest): Promise<SplitByZonesResult>;
}
// El motor sin app vive en el servidor MCP, que usa módulos de Node (`node:fs`, `node:crypto`): el `tsc` de la app no
// tiene sus tipos, así que se carga por ruta armada (como `busHeadlessDefaults.test.ts`) y se usa solo por su API
// pública (`addObject`, `splitByZones`).
const HEADLESS_PATH = ['..', '..', '..', '..', 'mcp-server', 'src', 'headlessEngine'].join('/');
async function headlessWith(obj: SceneObject): Promise<HeadlessLike> {
  const mod = (await import(/* @vite-ignore */ HEADLESS_PATH)) as { KuraHeadlessEngine: new () => HeadlessLike };
  const engine = new mod.KuraHeadlessEngine();
  engine.addObject(obj);
  return engine;
}

async function withObject(mesh: Promise<import('../../../types/kura').MeshData>, name = 'Mannequin'): Promise<SceneObject> {
  const obj = { ...makeObject('muneco', await mesh), name };
  useKuraStore.setState({ objects: [obj] });
  return obj;
}

describe('split_by_zones en la app', () => {
  it('nace apagado: responde module-disabled sin tocar la escena', async () => {
    await withObject(coarseMannequinMesh());
    const before = store().objects;
    expect(await runCommand('split_by_zones', { objectId: 'muneco' })).toMatchObject({ ok: false, errorCode: 'module-disabled' });
    expect(store().objects).toBe(before);
  });

  it('con zonas en ciclo responde ZONES_CYCLE y la escena no cambia (criterio 8)', async () => {
    await withObject(handleOnBoxMesh(4), 'Asa');
    setModuleEnabled(ID, true);
    const before = store().objects;
    const depth = store().past.length;
    const res = await runCommand('split_by_zones', { objectId: 'muneco' });
    expect(res).toMatchObject({ ok: false, errorCode: 'ZONES_CYCLE' });
    expect(store().objects).toBe(before);
    expect(store().past).toHaveLength(depth);
  }, 60_000);

  it('dryRun da el plan de detect_zones sin tocar la escena ni el historial (criterio 9)', async () => {
    await withObject(branchOnBlockMesh(), 'Bloque');
    setModuleEnabled(ID, true);
    const before = store().objects;
    const res = await runCommand('split_by_zones', { objectId: 'muneco', dryRun: true });
    expect(res.ok, res.error).toBe(true);
    const detected = await runCommand('detect_zones', { objectId: 'muneco' });
    expect((res.result as SplitByZonesResponse).plan).toEqual(detected.result);
    expect((res.result as SplitByZonesResponse).parts).toBeUndefined();
    expect(store().objects).toBe(before);
    expect(store().past).toHaveLength(0);
  }, 60_000);

  it('apagar el módulo durante el dryRun cancela la tarea del motor y responde module-disabled', async () => {
    await withObject(coarseMannequinMesh());
    setModuleEnabled(ID, true);
    const client = getEngineClient();
    const run = vi.spyOn(client, 'run');
    try {
      const pending = runCommand('split_by_zones', { objectId: 'muneco', dryRun: true });
      await vi.waitFor(() => expect(run).toHaveBeenCalled());
      setModuleEnabled(ID, false);
      expect(await pending).toMatchObject({ ok: false, errorCode: 'module-disabled' });
      const job = run.mock.results[0].value as { promise: Promise<unknown> };
      const outcome = await job.promise.then(() => 'ok', (e: unknown) => (isEngineCancelled(e) ? 'cancelled' : 'error'));
      expect(outcome).toBe('cancelled');
    } finally {
      run.mockRestore();
    }
  }, 60_000);

  it('la app en inglés y el motor sin app dan las mismas piezas y uniones; un deshacer devuelve la escena (criterio 9)', async () => {
    const obj = await withObject(coarseMannequinMesh());
    setModuleEnabled(ID, true);
    useKuraStore.setState({ language: 'en' });
    const params = { objectId: 'muneco', bed: BED, names: { z3: 'Left arm' } };
    const app = await runCommand('split_by_zones', params);
    expect(app.ok, app.error).toBe(true);
    const fromApp = app.result as SplitByZonesResponse;

    const request = parseSplitByZones(params);
    const headless = await headlessWith(obj);
    const result = await headless.splitByZones(request);
    const headlessBody = JSON.parse(JSON.stringify(splitByZonesResponse(request, { plan: result.plan, split: result }))) as SplitByZonesResponse;
    const appBody = JSON.parse(JSON.stringify(fromApp)) as SplitByZonesResponse;
    expect(headlessBody.plan).toEqual(appBody.plan);
    const strip = (r: SplitByZonesResponse) => r.parts!.map(({ id: _id, volumeMm3: _v, ...rest }) => rest);
    expect(strip(headlessBody)).toEqual(strip(appBody));
    expect(headlessBody.parts!.map((p) => p.name)).toContain('Mannequin · Left arm');
    expect(headlessBody.parts!.map((p) => p.name)).toContain('Mannequin · Zone 1');
    headlessBody.parts!.forEach((p, i) => expect(Math.abs(p.volumeMm3 - appBody.parts![i].volumeMm3) / p.volumeMm3).toBeLessThan(1e-6));
    expect(headlessBody.joints).toEqual(appBody.joints);
    expect(headlessBody.plateCount).toBe(appBody.plateCount);
    expect(headlessBody.assembly).toEqual(appBody.assembly);

    // Un solo paso: deshacer devuelve el muñeco tal cual.
    expect(store().objects).toHaveLength(6);
    store().undo();
    expect(store().objects.map((o) => o.id)).toEqual(['muneco']);
    expect(store().objects[0].mesh.positions).toEqual(obj.mesh.positions);
  }, 180_000);
});
