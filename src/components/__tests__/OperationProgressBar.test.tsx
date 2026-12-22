/**
 * @file src/components/__tests__/OperationProgressBar.test.tsx
 * @description Barra de progreso del visor: no aparece en operaciones cortas, se anuncia con
 * `role="status"` con el nombre traducido, y Cancelar (botón o Escape en el visor) cancela.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { STORAGE_CONFIRM_CANCEL_KEY } from '../../store/cancelConfirmPreference';
import { focusJustRestored } from '../viewport/operationProgressFocus';
import { OperationProgressBar } from '../viewport/OperationProgressBar';

const busy = (startedAt: number, cancellable = true) =>
  useKuraStore.setState({
    busyOperation: 'plane_cut',
    busyProgress: { name: 'plane_cut', phase: null, startedAt, cancellable },
  });

const patch = (extra: Record<string, unknown>, startedAt = Date.now() - 2000) =>
  useKuraStore.setState({
    busyOperation: 'plane_cut',
    busyProgress: { name: 'plane_cut', phase: null, startedAt, cancellable: true, ...extra },
  } as never);

describe('OperationProgressBar', () => {
  beforeEach(() => localStorage.setItem(STORAGE_CONFIRM_CANCEL_KEY, 'off'));
  afterEach(() => {
    useKuraStore.setState({ busyOperation: null, busyProgress: null, backgroundProgress: null });
  });

  it('no se muestra antes de 400 ms y luego anuncia la operación', () => {
    vi.useFakeTimers();
    try {
      busy(Date.now());
      render(<OperationProgressBar />);
      expect(screen.queryByRole('status')).toBeNull();
      act(() => vi.advanceTimersByTime(500));
      const status = screen.getByRole('status');
      expect(status.textContent).toContain(t('es', 'progress.op.plane_cut'));
    } finally {
      vi.useRealTimers();
    }
  });

  it('Cancelar y Escape en el visor llaman a cancelBusyOperation', () => {
    const cancel = vi.fn(() => true);
    useKuraStore.setState({ cancelBusyOperation: cancel });
    busy(Date.now() - 2000);
    render(<OperationProgressBar />);
    fireEvent.click(screen.getByRole('button', { name: t('es', 'progress.cancel') }));
    expect(cancel).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(cancel).toHaveBeenCalledTimes(2);
  });

  it('sin tarea cancelable no ofrece Cancelar', () => {
    busy(Date.now() - 2000, false);
    render(<OperationProgressBar />);
    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('en Simplificar sobre 5 s estimados dice «cerca de» y, al pasarlo, «más de lo estimado»; pieza chica no dice nada', () => {
    const run = (triangles: number, elapsed: number) => {
      useKuraStore.setState({
        busyOperation: 'simplify',
        busyProgress: { name: 'simplify', phase: null, startedAt: Date.now() - elapsed, cancellable: true, simplify: { mode: 'target', triangles } },
      });
    };
    run(1_000_000, 2000);
    const { unmount } = render(<OperationProgressBar />);
    expect(screen.getByTestId('op-progress-estimate').textContent).toContain('cerca de');
    unmount();
    run(1_000_000, 60_000);
    const second = render(<OperationProgressBar />);
    expect(screen.getByTestId('op-progress-estimate').textContent).toContain('más de lo estimado');
    second.unmount();
    run(50_000, 2000);
    render(<OperationProgressBar />);
    expect(screen.queryByTestId('op-progress-estimate')).toBeNull();
  });

  it('porcentaje real solo con done/total y no retrocede dentro de la misma operación', () => {
    const started = Date.now() - 2000;
    patch({ done: 6, total: 10 }, started);
    render(<OperationProgressBar />);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('60');
    act(() => patch({ done: 3, total: 10 }, started));
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('60');
    act(() => patch({ done: 8, total: 10 }, started));
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('80');
  });

  it('sin conteo la barra es indeterminada: fase y transcurrido, sin porcentaje', () => {
    patch({ phase: 'compute' });
    render(<OperationProgressBar />);
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByTestId('op-progress-percent')).toBeNull();
    // Corte por plano: el motor no distingue fases, el texto de `compute` dice qué hace la operación (no el genérico).
    expect(screen.getByRole('status').textContent).toContain(t('es', 'progress.phase.planeCut'));
  });

  it('una operación sin texto propio de `compute` conserva el genérico', () => {
    useKuraStore.setState({ busyOperation: 'smooth', busyProgress: { name: 'smooth', phase: 'compute', startedAt: Date.now() - 2000, cancellable: true } });
    render(<OperationProgressBar />);
    expect(screen.getByRole('status').textContent).toContain(t('es', 'progress.phase.compute'));
  });

  it('muestra «Paso n de m» con step y el tiempo estimado con estimateMs', () => {
    patch({ step: { index: 2, count: 3 }, estimateMs: 30_000 });
    render(<OperationProgressBar />);
    expect(screen.getByTestId('op-progress-step').textContent).toBe('Paso 2 de 3');
    expect(screen.getByTestId('op-progress-estimate-generic').textContent).toContain('30 s');
  });

  it('con cancelBlocked Cancelar queda apagado con su motivo a la vista y en el título; no cancela', () => {
    const cancel = vi.fn(() => true);
    useKuraStore.setState({ cancelBusyOperation: cancel });
    patch({ cancellable: false, cancelBlocked: 'progress.blocked.write' });
    render(<OperationProgressBar />);
    const reason = t('es', 'progress.blocked.write');
    const button = screen.getByRole('button', { name: t('es', 'progress.cancel') });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.getAttribute('title')).toBe(reason);
    expect(screen.getByTestId('op-progress-blocked').textContent).toBe(reason);
    expect(button.getAttribute('aria-describedby')).toBe(screen.getByTestId('op-progress-blocked').id);
    fireEvent.click(button);
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(cancel).not.toHaveBeenCalled();
  });

  it('Esc cancela con el foco en el panel de la operación y no si un diálogo modal está abierto', () => {
    const cancel = vi.fn(() => true);
    useKuraStore.setState({ cancelBusyOperation: cancel });
    patch({});
    render(<><div className="kura-op-panel"><button type="button">Aplicar</button></div><OperationProgressBar /></>);
    const apply = screen.getByRole('button', { name: 'Aplicar' });
    apply.focus();
    fireEvent.keyDown(apply, { key: 'Escape' });
    expect(cancel).toHaveBeenCalledTimes(1);
    useKuraStore.setState({ commandPaletteOpen: true });
    fireEvent.keyDown(apply, { key: 'Escape' });
    expect(cancel).toHaveBeenCalledTimes(1);
    useKuraStore.setState({ commandPaletteOpen: false });
  });

  it('un análisis en segundo plano usa el mismo cuadro y Esc lo cancela', () => {
    const cancel = vi.fn(() => true);
    useKuraStore.setState({
      busyProgress: null,
      cancelBusyOperation: cancel,
      backgroundProgress: { name: 'fit_check', phase: 'pair:2/4', startedAt: Date.now() - 2000, cancellable: true },
    });
    render(<OperationProgressBar />);
    expect(screen.getByRole('status').textContent).toContain(t('es', 'progress.op.fit_check'));
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('al cerrarse con el foco en Cancelar, el foco vuelve al control que lanzó la operación (no a BODY)', () => {
    const launch = document.createElement('button');
    launch.textContent = 'Aplicar corte';
    document.body.appendChild(launch);
    launch.focus();
    patch({});
    render(<OperationProgressBar />);
    const cancelButton = screen.getByRole('button', { name: t('es', 'progress.cancel') });
    cancelButton.focus();
    expect(document.activeElement).toBe(cancelButton);
    act(() => useKuraStore.setState({ busyOperation: null, busyProgress: null }));
    expect(screen.queryByRole('status')).toBeNull();
    expect(document.activeElement).toBe(launch);
    launch.remove();
  });

  it('Esc en un campo de texto ajeno al panel conserva su Esc; dentro del panel de la operación cancela', () => {
    const cancel = vi.fn(() => true);
    useKuraStore.setState({ cancelBusyOperation: cancel });
    patch({});
    render(<><input aria-label="Fuera" /><div className="kura-op-panel"><input aria-label="Dentro" /></div><OperationProgressBar /></>);
    fireEvent.keyDown(screen.getByLabelText('Fuera'), { key: 'Escape' });
    expect(cancel).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByLabelText('Dentro'), { key: 'Escape' });
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('el foco devuelto al cerrarse el cuadro no cuenta como foco de teclado para el tooltip de ayuda', () => {
    const launch = document.createElement('button');
    document.body.appendChild(launch);
    launch.focus();
    patch({});
    render(<OperationProgressBar />);
    screen.getByRole('button', { name: t('es', 'progress.cancel') }).focus();
    act(() => useKuraStore.setState({ busyOperation: null, busyProgress: null }));
    expect(focusJustRestored()).toBe(true);
    launch.remove();
  });
});
