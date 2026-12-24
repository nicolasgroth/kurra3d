/**
 * @file src/store/__tests__/repairLeftOpen.store.test.ts
 * @description Una malla que Reparar no puede cerrar (un triángulo suelto) queda anotada para no volver a proponer lo mismo:
 * por la acción de una pieza y por la de varias. Una que sí cierra, un fallo ajeno o una malla nueva no se anotan.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { makeObject } from '../../engine/__tests__/geometryTestUtils';
import { EngineError } from '../../engine/engineErrors';
import { createPrimitiveMesh } from '../../engine/primitives';
import { t } from '../../i18n';
import type { MeshData } from '../../types/kura';
import { noteRepairFailure, repairLeftOpen } from '../repairLeftOpen';
import { useKuraStore } from '../useKuraStore';
import { resetStore, store } from './storeTestUtils';

const triangle = () => ({ positions: new Float32Array([0, 0, 0, 40, 0, 0, 40, 40, 0]), indices: new Uint32Array([0, 1, 2]), normals: new Float32Array(9) }) as MeshData;

/** Cubo de 10 mm sin las dos caras de arriba y abajo (agujeros de 14 mm de diagonal). */
async function openCube(): Promise<MeshData> {
  const mesh = await createPrimitiveMesh('box', { width: 10, height: 10, depth: 10 });
  return { ...mesh, indices: mesh.indices.slice(6) };
}

beforeEach(async () => {
  await resetStore();
  useKuraStore.setState({ objects: [makeObject('t', triangle())], selectedIds: ['t'] } as never);
});

describe('mallas que Reparar no cierra', () => {
  it('un triángulo suelto: la reparación falla, la malla queda igual y se anota', async () => {
    const { mesh } = store().objects[0];
    expect(repairLeftOpen(mesh)).toBe(false);
    expect(await store().repairObjectMesh('t')).toBeNull();
    expect(store().lastOperationEngineError?.code).toBe('MESH_REPAIR_EMPTY');
    expect(store().objects[0].mesh).toBe(mesh);
    expect(repairLeftOpen(mesh)).toBe(true);
  });

  it('también al reparar varias a la vez', async () => {
    const { mesh } = store().objects[0];
    await store().repairObjectMeshes([['t']]);
    expect(repairLeftOpen(mesh)).toBe(true);
  });

  it('la que no cierra no impide reparar las demás de la misma acción', async () => {
    useKuraStore.setState({ objects: [store().objects[0], makeObject('c', await openCube())] });
    const result = await store().repairObjectMeshes([['t'], ['c']]);
    expect(result).toMatchObject({ closed: 1, total: 2, failed: [store().objects[0].name] });
    expect(store().objects[1].stats.isManifold).toBe(true);
  });

  it('un fallo posterior por malla abierta ofrece repararla solo mientras no se haya probado', async () => {
    const label = t('es', 'repair.action');
    await store().simplifySelectedMesh('t', { mode: 'lossless' });
    expect(store().toasts.at(-1)?.action?.label).toBe(label);
    await store().repairObjectMesh('t');
    await store().simplifySelectedMesh('t', { mode: 'lossless' });
    expect(store().toasts.at(-1)?.action).toBeUndefined();
    expect(store().toasts.at(-1)?.text).toContain(t('es', 'repair.leftOpen'));
  });

  it('un fallo de otra pieza no se atribuye a la seleccionada: ofrece reparar la que falló', async () => {
    useKuraStore.setState({ objects: [store().objects[0], makeObject('c', await openCube())], selectedIds: ['t'] } as never);
    await store().repairObjectMesh('t');
    await store().simplifySelectedMesh('c', { mode: 'lossless' });
    const toast = store().toasts.at(-1)!;
    expect(toast.text).not.toContain(t('es', 'repair.leftOpen'));
    expect(toast.action).toMatchObject({ label: t('es', 'repair.action'), targetIds: ['c'] });
  });

  it('con varias piezas abiertas ofrece reparar una que no se haya probado; si no queda ninguna, lo dice', async () => {
    useKuraStore.setState({ objects: [store().objects[0], makeObject('c', await openCube())], selectedIds: ['t', 'c'] } as never);
    await store().repairObjectMesh('t');
    await store().runBooleanOnSelection('union');
    expect(store().toasts.at(-1)?.action).toMatchObject({ label: t('es', 'repair.action'), targetIds: ['c'] });
    noteRepairFailure(store().objects[1].mesh, new EngineError('MESH_REPAIR_FAILED'));
    await store().runBooleanOnSelection('union');
    expect(store().toasts.at(-1)?.action).toBeUndefined();
    expect(store().toasts.at(-1)?.text).toContain(t('es', 'repair.leftOpen'));
  });

  it('el comando responde lo mismo que el aviso', async () => {
    await store().repairObjectMesh('t');
    const res = await store().executeCommand({ id: '1', command: 'simplify_mesh', params: { id: 't', mode: 'lossless' } }, 'mcp');
    expect(res).toMatchObject({ ok: false, errorCode: 'MESH_INVALID', error: t('es', 'repair.leftOpen') });
    expect(store().toasts.at(-1)?.text).toContain(t('es', 'repair.leftOpen'));
  });

  it('con un límite propio del comando no se anota: con los valores de siempre todavía puede', async () => {
    const open = await openCube();
    useKuraStore.setState({ objects: [makeObject('c', open)], selectedIds: ['c'] } as never);
    expect(await store().repairObjectMesh('c', { maxHoleMm: 5 })).toBeNull();
    expect(store().lastOperationEngineError?.code).toBe('MESH_REPAIR_FAILED');
    expect(repairLeftOpen(open)).toBe(false);
    expect(await store().repairObjectMesh('c')).not.toBeNull();
    expect(store().objects[0].stats.isManifold).toBe(true);
  });

  it('otro fallo no cuenta, y sin malla no hay nada anotado', () => {
    const mesh = triangle();
    noteRepairFailure(mesh, new Error('se cayó'));
    noteRepairFailure(mesh, new EngineError('MESH_INVALID', { cause: 'x' }));
    expect(repairLeftOpen(mesh)).toBe(false);
    expect(repairLeftOpen(undefined)).toBe(false);
  });
});
