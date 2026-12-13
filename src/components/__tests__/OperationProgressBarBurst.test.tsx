/**
 * @file src/components/__tests__/OperationProgressBarBurst.test.tsx
 * @description Barra de progreso ante una ráfaga de avisos (Dividir con el corte recordado emite todos los
 * `cut:n/N` de golpe). Escritos directo en el store, 60 avisos seguidos no lanzan «Maximum update depth exceeded»
 * ni rearman el reloj; pasando por `runEngine` (agrupador por cuadro, con `requestAnimationFrame` a mano) dan a lo
 * más un render por cuadro y en pantalla queda el último aviso. Sin esperas de reloj real.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { Profiler } from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EngineClient } from '../../core/operations/engineClient';
import { buildSceneObject } from '../../core/scene/sceneObjects';
import { setStoreEngineClient } from '../../store/storeContext';
import { useKuraStore } from '../../store/useKuraStore';
import { OperationProgressBar } from '../viewport/OperationProgressBar';

const BURST = 60;
type ActGlobal = { IS_REACT_ACT_ENVIRONMENT?: boolean };

const start = (startedAt: number) =>
  useKuraStore.setState({
    busyOperation: 'split_for_bed',
    busyProgress: { name: 'split_for_bed', phase: null, startedAt, cancellable: true },
  });

const phase = (p: string) => {
  const current = useKuraStore.getState().busyProgress;
  if (current) useKuraStore.setState({ busyProgress: { ...current, phase: p } });
};

/**
 * Emite la ráfaga como la app: cada aviso del Worker en su propia tarea (`onmessage`) y fuera de `act`. Devuelve el
 * error que haya lanzado React, si lo hubo.
 */
async function burst(emit: (p: string) => void): Promise<unknown> {
  const g = globalThis as ActGlobal;
  const prev = g.IS_REACT_ACT_ENVIRONMENT;
  g.IS_REACT_ACT_ENVIRONMENT = false;
  let thrown: unknown = null;
  try {
    for (let i = 1; i <= BURST; i++) {
      try {
        emit(`cut:${i}/${BURST}`);
      } catch (e) {
        thrown = e;
      }
      await Promise.resolve();
    }
  } finally {
    g.IS_REACT_ACT_ENVIRONMENT = prev;
  }
  await act(async () => undefined);
  return thrown;
}

const depthErrors = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.filter((c) => /Maximum update depth/.test(String(c[0])));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  setStoreEngineClient(null);
  useKuraStore.setState({ busyOperation: null, busyProgress: null });
});

describe('OperationProgressBar ante una ráfaga de avisos', () => {
  it(`${BURST} avisos directos en el store: sin error y sin rearmar el reloj en cada aviso`, async () => {
    start(Date.now() - 2000);
    const errors = vi.spyOn(console, 'error');
    const intervals = vi.spyOn(window, 'setInterval');
    render(<OperationProgressBar />);
    const intervalsAtMount = intervals.mock.calls.length;
    const thrown = await burst(phase);
    expect(thrown).toBeNull();
    expect(depthErrors(errors)).toEqual([]);
    // El intervalo del reloj se arma al empezar la operación, no en cada aviso.
    expect(intervals.mock.calls.length - intervalsAtMount).toBe(0);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('100');
  });

  it(`${BURST} avisos por runEngine con requestAnimationFrame: un render por cuadro y queda el último`, async () => {
    // Cuadros a mano por la ruta del navegador (`requestAnimationFrame`), no por el respaldo de Node.
    const frames = new Map<number, FrameRequestCallback>();
    let nextId = 0;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (frames.set(++nextId, cb), nextId));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
    const runFrame = () => {
      const due = [...frames.values()];
      frames.clear();
      due.forEach((cb) => cb(0));
    };
    let emit: ((p: string) => void) | undefined;
    let finish: (() => void) | undefined;
    const client: EngineClient = {
      run: ((_c: unknown, _n: unknown, _a: unknown, onProgress?: (p: string) => void) => {
        emit = onProgress;
        const promise = new Promise((_res, rej) => (finish = () => rej(new DOMException('fin', 'AbortError'))));
        promise.catch(() => undefined);
        return { id: 1, inWorker: true, promise, cancel: () => finish?.() };
      }) as EngineClient['run'],
      dispose: () => undefined,
    };
    setStoreEngineClient(client);
    const obj = buildSceneObject({ id: 'b', name: 'Caja', source: 'imported', mesh: { positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]) } as never });
    useKuraStore.setState({ objects: [obj], selectedIds: [obj.id] });
    const errors = vi.spyOn(console, 'error');
    let commits = 0;
    render(
      <Profiler id="bar" onRender={() => void commits++}>
        <OperationProgressBar />
      </Profiler>,
    );
    let pending: Promise<unknown> = Promise.resolve();
    await act(async () => {
      pending = useKuraStore.getState().hollowObject('b', { enabled: true, wallThickness: 2 });
      for (let i = 0; i < 20 && !emit; i++) await Promise.resolve();
    });
    expect(emit).toBeTypeOf('function');
    // La barra se muestra con el tiempo ya pasado el retardo.
    act(() => {
      const p = useKuraStore.getState().busyProgress!;
      useKuraStore.setState({ busyProgress: { ...p, startedAt: Date.now() - 2000 } });
    });
    const commitsBefore = commits;
    const thrown = await burst((p) => emit!(p));
    await act(async () => runFrame());
    expect(thrown).toBeNull();
    expect(depthErrors(errors)).toEqual([]);
    // Primer aviso al tiro y el último del cuadro al cuadro siguiente: dos renders, no sesenta.
    expect(commits - commitsBefore).toBeLessThanOrEqual(2);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('100');
    await act(async () => {
      finish?.();
      await pending.catch(() => undefined);
    });
    expect(frames.size).toBe(0);
  });

  it('el tiempo sigue avanzando entre avisos y la barra desaparece al terminar', () => {
    vi.useFakeTimers();
    try {
      start(Date.now());
      render(<OperationProgressBar />);
      act(() => vi.advanceTimersByTime(1000));
      const before = screen.getByRole('status').textContent;
      act(() => phase('cut:1/3'));
      act(() => vi.advanceTimersByTime(1000));
      act(() => phase('cut:2/3'));
      act(() => vi.advanceTimersByTime(1000));
      const after = screen.getByRole('status').textContent;
      expect(before).toContain('1,0');
      expect(after).toContain('3,0');
      act(() => useKuraStore.setState({ busyOperation: null, busyProgress: null }));
      expect(screen.queryByRole('status')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
