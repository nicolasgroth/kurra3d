/**
 * @file src/store/__tests__/exportTracking.test.ts
 * @description Exportar en el cuadro común (`exportTracking.ts`) justo antes de guardar: si se canceló no se escribe
 * nada; en la web (descarga) Cancelar se apaga con su motivo; con el selector nativo de escritorio el avance se retira
 * mientras el usuario elige dónde (no dice «escribiendo» con el diálogo abierto).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import { EngineCancelledError, isEngineCancelled, type EngineJob } from '../../core/operations/engineClient';
import type { EngineTaskResult } from '../../core/operations/engineTasks';
import type { BackgroundTrack } from '../backgroundProgress';
import { WRITE_BLOCKED_REASON } from '../cancelReasons';
import { createExportTracking } from '../exportTracking';

function setup(native: boolean) {
  const shown: BackgroundTrack = { phase: vi.fn(), block: vi.fn(), end: vi.fn() };
  let cancelOwner: () => void = () => undefined;
  const track = vi.fn((_name: string, cancel: () => void) => { cancelOwner = cancel; return shown; });
  const job = (): EngineJob<EngineTaskResult<'export'>> => ({
    id: 1, inWorker: true, promise: Promise.resolve({ files: [] } as unknown as EngineTaskResult<'export'>), cancel: vi.fn(),
  });
  const tracking = createExportTracking(job, track, () => native);
  return { tracking, shown, cancel: () => cancelOwner() };
}

describe('exportar justo antes de guardar', () => {
  it('web: fase de escritura y Cancelar apagado con su motivo', async () => {
    const { tracking, shown } = setup(false);
    await tracking.run(async () => {
      await tracking.exportFiles({} as never);
      tracking.beforeSave();
    });
    expect(shown.phase).toHaveBeenCalledWith('export:write');
    expect(shown.block).toHaveBeenLastCalledWith(WRITE_BLOCKED_REASON);
  });

  it('escritorio: con el selector nativo abierto el avance se retira, sin «escribiendo»', async () => {
    const { tracking, shown } = setup(true);
    await tracking.run(async () => {
      await tracking.exportFiles({} as never);
      tracking.beforeSave();
      expect(shown.end).toHaveBeenCalled();
    });
    expect(shown.phase).not.toHaveBeenCalledWith('export:write');
    expect(shown.block).not.toHaveBeenCalledWith(WRITE_BLOCKED_REASON);
  });

  it('cancelado justo antes de guardar: corta sin escribir', async () => {
    const { tracking, cancel } = setup(true);
    let error: unknown = null;
    await tracking.run(async () => {
      await tracking.exportFiles({} as never);
      cancel();
      try {
        tracking.beforeSave();
      } catch (e) {
        error = e;
      }
    });
    expect(isEngineCancelled(error)).toBe(true);
    expect(error).toBeInstanceOf(EngineCancelledError);
  });

  it('isRunning: true mientras corre, false al cancelar y al terminar (un segundo Exportar no se encola detrás)', async () => {
    const { tracking, cancel } = setup(false);
    expect(tracking.isRunning()).toBe(false);
    let during = false;
    let afterCancel = true;
    await tracking.run(async () => {
      during = tracking.isRunning();
      cancel();
      afterCancel = tracking.isRunning();
    });
    expect(during).toBe(true);
    expect(afterCancel).toBe(false);
    expect(tracking.isRunning()).toBe(false);
  });
});
