/**
 * @file src/store/__tests__/repairTinyShells.test.ts
 * @description Partes diminutas en la app y el Command Bus: Reparar por defecto conserva los 60 puntos cerrados de un
 * letrero (no hay nada que reparar); `removeTinyShells: true` los quita en un paso de deshacer, el aviso dice cuántos y
 * Deshacer los devuelve; si no quedaría ninguna parte falla con `MESH_REPAIR_EMPTY` y la malla no cambia.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import type { CommandBusResponse } from '../commandBus';
import type { KuraCommandRequest, MeshData } from '../../types/kura';
import { buildSceneObject, APP_BUILD_POLICY } from '../../core/scene/sceneObjects';
import { boxesMesh, signBoxes } from '../../engine/__tests__/repairFixtures';
import { resetStore, store } from './storeTestUtils';
import { useKuraStore } from '../useKuraStore';

const run = async (command: string, params: Record<string, unknown>) =>
  (await store().executeCommand({ id: 'r', command: command as KuraCommandRequest['command'], params }, 'mcp')) as CommandBusResponse;

function add(mesh: MeshData, id = 'sign') {
  const obj = buildSceneObject({ id, name: id, source: 'import', mesh, position: [0, 0, 0], color: '#38bdf8' } as never, APP_BUILD_POLICY);
  useKuraStore.setState({ objects: [obj], selectedIds: [obj.id] } as never);
  return obj;
}

describe('Reparar: partes diminutas', () => {
  beforeEach(async () => {
    await resetStore();
  });

  it('por defecto el letrero no cambia; con la opción pierde los 60 puntos, el aviso lo dice y Deshacer los devuelve', async () => {
    const obj = add(boxesMesh(signBoxes(1.5)));
    const past = store().past.length;
    const plain = await store().repairObjectMesh(obj.id);
    expect(plain?.changed).toBe(false);
    expect(store().objects[0].mesh).toBe(obj.mesh);
    expect(store().past.length).toBe(past);

    const report = await store().repairObjectMesh(obj.id, { removeTinyShells: true });
    expect(report?.removedShells).toBe(60);
    expect(store().objects[0].mesh.indices.length).toBe(36);
    expect(store().past.length).toBe(past + 1);
    const toast = store().toasts.find((t) => t.kind === 'success');
    expect(toast?.text).toContain('60 cuerpos sueltos diminutos quitados');
    store().undo();
    expect(store().objects[0].mesh.indices.length).toBe(61 * 36);
  });

  it('repair_mesh: sin removeTinyShells no quita partes cerradas; con true sí', async () => {
    add(boxesMesh(signBoxes(1.5)));
    const plain = await run('repair_mesh', { id: 'sign' });
    expect(plain.ok, plain.error).toBe(true);
    expect(plain.result).toMatchObject({ changed: false });
    expect(store().objects[0].mesh.indices.length).toBe(61 * 36);
    const tiny = await run('repair_mesh', { id: 'sign', removeTinyShells: true });
    expect(tiny.ok, tiny.error).toBe(true);
    expect(store().objects[0].mesh.indices.length).toBe(36);
  });

  it('si no quedaría ninguna parte: MESH_REPAIR_EMPTY y la malla no cambia', async () => {
    const flat = (x: number) => [x, 0, 0, x + 2, 0, 0, x, 2, 0, x + 2, 2, 0];
    const mesh: MeshData = {
      positions: new Float32Array([...flat(0), ...flat(5)]),
      // Dos partes cerradas y planas (sin volumen)
      indices: new Uint32Array([0, 1, 2, 1, 3, 2, 0, 2, 3, 0, 3, 1, 4, 5, 6, 5, 7, 6, 4, 6, 7, 4, 7, 5]),
      normals: new Float32Array(24),
    };
    const obj = add(mesh, 'flat');
    const res = await run('repair_mesh', { id: 'flat' });
    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe('MESH_REPAIR_EMPTY');
    expect(store().objects[0].mesh).toBe(obj.mesh);
  });
});
