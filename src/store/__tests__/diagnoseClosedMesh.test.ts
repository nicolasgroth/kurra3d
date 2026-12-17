/**
 * @file src/store/__tests__/diagnoseClosedMesh.test.ts
 * @description `diagnoseObjectMesh` (tienda): el diagnóstico se pide al motor una sola vez por versión de la malla (al
 * volver a seleccionar no se recalcula) y, pedido en segundo plano, no se muestra si la selección cambió mientras
 * corría.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MeshDiagnosis } from '../../engine';
import { setStoreEngineClient } from '../storeContext';
import { useKuraStore } from '../useKuraStore';
import { fakeBox } from '../../test/fakeObjects';

const DIAG = { invertedShells: 4, unverifiedShells: 0, clean: false, closed: true } as MeshDiagnosis;

function engine() {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((r) => (release = r));
  const run = vi.fn(() => ({ promise: gate.then(() => DIAG), cancel: () => undefined }));
  setStoreEngineClient({ run } as never);
  return { run, release };
}

afterEach(() => setStoreEngineClient(null));

describe('diagnóstico de malla por versión', () => {
  it('una sola llamada al motor por malla, aunque se pida varias veces', async () => {
    const { run, release } = engine();
    const obj = fakeBox('a', 'A');
    useKuraStore.setState({ objects: [obj], selectedIds: ['a'], meshDiagnosis: null } as never);
    const first = useKuraStore.getState().diagnoseObjectMesh('a', { highlight: false, background: true });
    const second = useKuraStore.getState().diagnoseObjectMesh('a', { highlight: false, background: true });
    release();
    expect(await first).toBe(DIAG);
    expect(await second).toBe(DIAG);
    useKuraStore.setState({ meshDiagnosis: null, selectedIds: [] } as never);
    useKuraStore.setState({ selectedIds: ['a'] } as never);
    expect(await useKuraStore.getState().diagnoseObjectMesh('a', { highlight: false, background: true })).toBe(DIAG);
    expect(run).toHaveBeenCalledTimes(1);
    expect(useKuraStore.getState().meshDiagnosis?.diagnosis).toBe(DIAG);
  });

  it('en segundo plano, si la selección cambió no se muestra', async () => {
    const { release } = engine();
    const obj = fakeBox('b', 'B');
    useKuraStore.setState({ objects: [obj], selectedIds: ['b'], meshDiagnosis: null } as never);
    const job = useKuraStore.getState().diagnoseObjectMesh('b', { highlight: false, background: true });
    useKuraStore.setState({ selectedIds: [] } as never);
    release();
    await job;
    expect(useKuraStore.getState().meshDiagnosis).toBeNull();
  });
});
