/**
 * @file src/store/__tests__/repairNotices.store.test.ts
 * @description Avisos de Reparar a la vista: con un agujero grande cerrado se ven el resumen y la advertencia, al reparar
 * una pieza y al reparar varias.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { addBox, resetStore, store } from './storeTestUtils';
import { useKuraStore } from '../useKuraStore';

/** Caja sin su primera cara plana (dos triángulos): un agujero tan grande como ella. */
async function openBox(sizeMm = 40): Promise<string> {
  const { id } = await addBox(sizeMm);
  useKuraStore.setState((s) => ({
    objects: s.objects.map((o) => (o.id === id ? { ...o, mesh: { positions: o.mesh.positions, indices: o.mesh.indices.slice(6) } } : o)),
  }));
  return id;
}

beforeEach(async () => {
  await resetStore('es');
  useKuraStore.setState({ toasts: [], toastHistory: [] });
});

describe('avisos de Reparar con un agujero grande', () => {
  it('una pieza: el resumen queda a la vista junto con la advertencia, con su «Deshacer»', async () => {
    const id = await openBox();
    await store().repairObjectMesh(id);
    const [warning, summary] = store().toasts;
    expect(store().toasts).toHaveLength(2);
    expect(warning.kind).toBe('warning');
    expect(summary.kind).toBe('success');
    expect(summary.text).toContain('1 agujero cerrado');
    summary.secondaryAction!.run();
    expect(store().objects.find((o) => o.id === id)!.mesh.indices).toHaveLength(30);
  });

  it('varias piezas a la vez: también, y la advertencia cuenta los agujeros de todas y el mayor', async () => {
    const ids = [await openBox(60), await openBox(30)];
    useKuraStore.setState({ toasts: [] });
    await store().repairObjectMeshes(ids.map((id) => [id]));
    expect(store().toasts.map((n) => n.kind)).toEqual(['warning', 'success']);
    expect(store().toasts[0].text).toContain('2 agujeros grandes (el mayor de 60 mm)');
  });
});
