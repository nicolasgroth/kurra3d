/**
 * @file src/store/__tests__/projectOpenCancel.store.test.ts
 * @description Abrir proyecto en el cuadro común: elegido el archivo, la lectura se ve («Abrir proyecto», fase de
 * lectura) y Cancelar aborta el códec: la escena sigue igual, sale «Operación cancelada», no queda tarea cancelable y
 * el siguiente intento abre normalmente.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { decodeProjectAsync, ProjectCodecCancelled } from '../../project/projectCodecClient';
import { OPEN_OPERATION } from '../projectOpenProgress';
import { addBox, resetStore, store } from './storeTestUtils';
import { useKuraStore } from '../useKuraStore';

vi.mock('../../project/projectCodecClient', async (importActual) => ({
  ...(await importActual<typeof import('../../project/projectCodecClient')>()),
  decodeProjectAsync: vi.fn(),
}));

const FILE = { name: 'otro.kura', bytes: Uint8Array.from([1, 2, 3]) };

beforeEach(async () => {
  vi.resetAllMocks();
  await resetStore('es');
  const box = await addBox(10);
  useKuraStore.setState({ selectedIds: [box.id], toasts: [] });
});

describe('cancelar al abrir un proyecto', () => {
  it('la lectura se ve y se cancela sin tocar la escena; el siguiente intento abre', async () => {
    const before = { objects: store().objects, selectedIds: store().selectedIds, past: store().past, projectName: store().projectName };
    let seen: ReturnType<typeof store>['busyProgress'] = null;
    vi.mocked(decodeProjectAsync).mockImplementationOnce((_bytes, signal) => new Promise((_resolve, reject) => {
      seen = store().busyProgress;
      signal?.addEventListener('abort', () => reject(new ProjectCodecCancelled()));
      expect(store().cancelBusyOperation()).toBe(true);
    }));
    expect(await store().openProject(async () => FILE)).toBe(false);
    expect(seen).toMatchObject({ name: OPEN_OPERATION, phase: 'open:decode', cancellable: true, step: { index: 1, count: 2 } });
    expect(store().busyProgress).toBeNull();
    expect(store().projectBusy).toBe(false);
    expect(store().toasts.at(-1)?.text).toBe(t('es', 'store.operationCancelled'));
    expect({ objects: store().objects, selectedIds: store().selectedIds, past: store().past, projectName: store().projectName }).toEqual(before);
    expect(store().cancelBusyOperation()).toBe(false);

    // El siguiente intento llega al códec (sin bloqueo colgado).
    vi.mocked(decodeProjectAsync).mockRejectedValueOnce(new Error('archivo dañado'));
    expect(await store().openProject(async () => FILE)).toBe(false);
    expect(vi.mocked(decodeProjectAsync)).toHaveBeenCalledTimes(2);
    expect(store().toasts.at(-1)?.text).not.toBe(t('es', 'store.operationCancelled'));
  });

  it('armar la escena es el paso 2 de 2, sin Cancelar; cancelar y reabrir en el mismo turno abre', async () => {
    const steps: unknown[] = [];
    const stop = useKuraStore.subscribe((s) => { if (s.busyProgress?.name === OPEN_OPERATION) steps.push([s.busyProgress.phase, s.busyProgress.step, s.busyProgress.cancellable]); });
    vi.mocked(decodeProjectAsync).mockImplementationOnce((_bytes, signal) => new Promise((_resolve, reject) => {
      signal?.addEventListener('abort', () => reject(new ProjectCodecCancelled()));
    }));
    const first = store().openProject(async () => FILE);
    await vi.waitFor(() => expect(store().busyProgress?.name).toBe(OPEN_OPERATION));
    expect(store().cancelBusyOperation()).toBe(true);
    // Relanzado en el mismo turno: espera a que el anterior suelte y corre.
    vi.mocked(decodeProjectAsync).mockRejectedValueOnce(new Error('archivo dañado'));
    const again = store().openProject(async () => FILE);
    expect(await first).toBe(false);
    expect(await again).toBe(false);
    expect(vi.mocked(decodeProjectAsync)).toHaveBeenCalledTimes(2);
    expect(store().toasts.map((x) => x.text)).not.toContain(t('es', 'fileProject.busy'));
    stop();
    expect(steps).toContainEqual(['open:decode', { index: 1, count: 2 }, true]);
  });
});
