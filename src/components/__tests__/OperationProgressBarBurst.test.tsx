/**
 * @file src/components/__tests__/OperationProgressBarBurst.test.tsx
 * @description Barra de progreso ante una ráfaga de avisos (Dividir con el corte recordado emite todos los
 * `cut:n/N` de golpe): 60 avisos seguidos no lanzan «Maximum update depth exceeded», el reloj no se rearma en
 * cada aviso, los renders quedan acotados y en pantalla queda el último aviso.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { Profiler } from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useKuraStore } from '../../store/useKuraStore';
import { OperationProgressBar } from '../viewport/OperationProgressBar';

const BURST = 60;

const start = (startedAt: number) =>
  useKuraStore.setState({
    busyOperation: 'split_for_bed',
    busyProgress: { name: 'split_for_bed', phase: null, startedAt, cancellable: true },
  });

const phase = (p: string) => {
  const current = useKuraStore.getState().busyProgress;
  if (current) useKuraStore.setState({ busyProgress: { ...current, phase: p } });
};

afterEach(() => {
  vi.restoreAllMocks();
  useKuraStore.setState({ busyOperation: null, busyProgress: null });
});

describe('OperationProgressBar ante una ráfaga de avisos', () => {
  it(`${BURST} avisos en el mismo instante: sin error, sin rearmar el reloj y con renders acotados`, async () => {
    start(Date.now() - 2000);
    const errors = vi.spyOn(console, 'error');
    const intervals = vi.spyOn(window, 'setInterval');
    let commits = 0;
    render(
      <Profiler id="bar" onRender={() => void commits++}>
        <OperationProgressBar />
      </Profiler>,
    );
    const intervalsAtMount = intervals.mock.calls.length;
    const commitsAtMount = commits;
    // Cada aviso del Worker llega en su propia tarea, como `onmessage`; fuera de `act`, como en la app.
    const prev = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
    let thrown: unknown = null;
    try {
      for (let i = 1; i <= BURST; i++) {
        try {
          phase(`cut:${i}/${BURST}`);
        } catch (e) {
          thrown = e;
        }
        await Promise.resolve();
      }
      await new Promise((r) => setTimeout(r, 30));
    } finally {
      (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = prev;
    }
    await act(async () => undefined);
    expect(thrown).toBeNull();
    expect(errors.mock.calls.filter((c) => /Maximum update depth/.test(String(c[0])))).toEqual([]);
    // El intervalo del reloj se arma al empezar la operación, no en cada aviso.
    expect(intervals.mock.calls.length - intervalsAtMount).toBe(0);
    // A lo más un render por aviso (sin el segundo render del efecto que reponía la hora), más algún tic del reloj de
    // 250 ms si la máquina va cargada.
    expect(commits - commitsAtMount).toBeLessThanOrEqual(BURST + 4);
    // Queda el último aviso: 60 de 60.
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('100');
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
