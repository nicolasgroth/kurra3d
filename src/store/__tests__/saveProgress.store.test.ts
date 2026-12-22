/**
 * @file src/store/__tests__/saveProgress.store.test.ts
 * @description Avance del guardado en el store: el porcentaje del Worker llega a `busyProgress` (con la fase de
 * escritura al final), no toca `busyOperation`, no pisa otra operación y se retira en éxito, error y cancelación.
 * El archivo que se escribe es exactamente el que entrega el códec. Cancelar vale al codificar (sin archivo ni error,
 * «Operación cancelada») y se apaga al escribir.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeProjectAsync, ProjectCodecCancelled } from '../../project/projectCodecClient';
import { saveProjectFile } from '../../project/projectFiles';
import { parseSavePhase, SAVE_OPERATION, trackSaveProgress } from '../saveProgress';
import { t } from '../../i18n';
import type { BusyProgress } from '../storeTypes';
import { useKuraStore } from '../useKuraStore';

vi.mock('../../project/projectCodecClient', async (importActual) => ({
  ...(await importActual<typeof import('../../project/projectCodecClient')>()),
  encodeProjectAsync: vi.fn(),
}));
vi.mock('../../project/projectFiles', async (importActual) => ({
  ...(await importActual<typeof import('../../project/projectFiles')>()),
  saveProjectFile: vi.fn(),
}));

const get = useKuraStore.getState;
const FILE = Uint8Array.from([75, 85, 82, 65, 6, 0, 0, 0]);
let baseline: ReturnType<typeof get>;
let seen: (BusyProgress | null)[];
let written: Uint8Array | undefined;
let atCodecStart: BusyProgress | null = null;

beforeAll(() => { baseline = get(); });

beforeEach(() => {
  vi.resetAllMocks();
  useKuraStore.setState({ ...baseline, engineReady: true, busyOperation: null, busyProgress: null, toasts: [] }, true);
  seen = [];
  written = undefined;
  vi.mocked(encodeProjectAsync).mockImplementation(async (_doc, onProgress) => {
    atCodecStart = get().busyProgress;
    for (const [percent, phase] of [[0, 'encode'], [25, 'compress'], [60, 'compress'], [100, 'compress']] as const) {
      onProgress?.(percent, phase);
      seen.push(get().busyProgress);
    }
    return FILE;
  });
});

/** `saveProjectFile` de prueba: codifica como el real y luego termina con `finish`. */
function saveThen(finish: () => unknown) {
  vi.mocked(saveProjectFile).mockImplementation(async (_name, data) => {
    written = typeof data === 'function' ? await data() : data;
    seen.push(get().busyProgress);
    return finish() as Awaited<ReturnType<typeof saveProjectFile>>;
  });
}

describe('avance del guardado en el store', () => {
  it('éxito: porcentajes crecientes hasta 100, fase de escritura, mismo archivo y se retira', async () => {
    saveThen(() => ({ name: 'a.kura', location: 'C:/a.kura' }));
    // Reloj que avanza 200 ms por lectura: cada aviso del códec llega después del mínimo entre avances.
    let clock = 0;
    const spy = vi.spyOn(Date, 'now').mockImplementation(() => (clock += 200));
    expect(await get().saveProject()).toBe(true);
    spy.mockRestore();
    const steps = seen.map((p) => parseSavePhase(p?.phase));
    // El avance ya existe (fase «Preparando la escena y el historial») antes de llamar al códec.
    expect(parseSavePhase(atCodecStart?.phase)).toEqual({ step: 'encode', percent: 0 });
    expect(atCodecStart?.startedAt).toBe(seen[0]?.startedAt);
    expect(steps.map((s) => s?.percent)).toEqual([0, 25, 60, 100, 100]);
    expect(steps.at(-1)?.step).toBe('write');
    expect(seen.every((p) => p?.name === SAVE_OPERATION)).toBe(true);
    // Cancelar vale al codificar y comprimir; al escribir queda apagado con su motivo.
    expect(seen.slice(0, -1).every((p) => p?.cancellable && !p.cancelBlocked)).toBe(true);
    expect(seen.at(-1)).toMatchObject({ cancellable: false, cancelBlocked: 'progress.blocked.write' });
    expect(new Set(seen.map((p) => p?.startedAt)).size).toBe(1);
    expect(written).toBe(FILE);
    expect(get().busyProgress).toBeNull();
    expect(get().busyOperation).toBeNull();
  });

  it('error y cancelación también retiran el avance', async () => {
    saveThen(() => { throw new Error('disco lleno'); });
    expect(await get().saveProject()).toBe(false);
    expect(seen.length).toBeGreaterThan(0);
    expect(get().busyProgress).toBeNull();
    saveThen(() => null);
    expect(await get().saveProject()).toBe(false);
    expect(get().busyProgress).toBeNull();
  });

  it('sin ráfagas: dentro de una fase, a lo más un avance cada 100 ms; los cambios de fase pasan siempre', () => {
    let clock = 1000;
    const patches: string[] = [];
    const tracker = trackSaveProgress(get, (patch) => { useKuraStore.setState(patch); patches.push(patch.busyProgress?.phase ?? 'fin'); }, () => clock);
    tracker.preparing();
    tracker.update(0, 'encode');
    for (let p = 1; p <= 20; p++) tracker.update(p, 'encode');
    clock += 150;
    tracker.update(21, 'encode');
    tracker.update(22, 'compress');
    tracker.update(23, 'compress');
    tracker.writing();
    tracker.end();
    expect(patches).toEqual(['save:prepare', 'save:encode:0', 'save:encode:21', 'save:compress:22', 'save:write', 'fin']);
  });

  it('cancelar al codificar: sin archivo, «Operación cancelada», sin avance y el siguiente guardado funciona', async () => {
    const before = { objects: get().objects, selectedIds: get().selectedIds, past: get().past, savedProject: get().savedProject };
    vi.mocked(encodeProjectAsync).mockImplementationOnce(async (_doc, onProgress, signal) => {
      onProgress?.(10, 'encode');
      expect(get().busyProgress?.cancellable).toBe(true);
      expect(get().cancelBusyOperation()).toBe(true);
      expect(signal?.aborted).toBe(true);
      throw new ProjectCodecCancelled();
    });
    let reachedWrite = false;
    vi.mocked(saveProjectFile).mockImplementation(async (_name, data) => {
      written = typeof data === 'function' ? await data() : data;
      reachedWrite = true;
      return { name: 'a.kura', location: 'C:/a.kura' };
    });
    expect(await get().saveProject()).toBe(false);
    expect(reachedWrite).toBe(false);
    expect(get().busyProgress).toBeNull();
    expect(get().projectBusy).toBe(false);
    expect(get().toasts.at(-1)?.text).toBe(t('es', 'store.operationCancelled'));
    expect({ objects: get().objects, selectedIds: get().selectedIds, past: get().past, savedProject: get().savedProject }).toEqual(before);
    // Sin tarea cancelable colgada: Cancelar ya no hace nada y el siguiente guardado escribe.
    expect(get().cancelBusyOperation()).toBe(false);
    expect(await get().saveProject()).toBe(true);
    expect(written).toBe(FILE);
  });

  it('no pisa ni retira el avance de otra operación', () => {
    const other: BusyProgress = { name: 'plane_cut', phase: null, startedAt: 1, cancellable: true };
    useKuraStore.setState({ busyProgress: other });
    const tracker = trackSaveProgress(get, useKuraStore.setState);
    tracker.update(50, 'compress');
    tracker.writing();
    tracker.end();
    expect(get().busyProgress).toBe(other);
  });
});
