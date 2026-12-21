/**
 * @file src/components/__tests__/OperationProgressBarFocus.test.tsx
 * @description Cuadro de operación, ronda 2 del lote J: el foco pasa al cuadro (siguiente Tab: Cancelar) solo en operaciones lanzadas por el usuario y sin pisar un campo de escritura, Esc se aparta solo en campos de escritura, y un cálculo que bloquea el hilo se ve sin esperar los 400 ms.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { STORAGE_CONFIRM_CANCEL_KEY } from '../../store/cancelConfirmPreference';
import { OperationProgressBar } from '../viewport/OperationProgressBar';
import { isTextEntry } from '../viewport/operationProgressFocus';

const base = (extra: Record<string, unknown> = {}) => ({ name: 'plane_cut', phase: null, startedAt: Date.now() - 2000, cancellable: true, ...extra });
const busy = (extra: Record<string, unknown> = {}) => useKuraStore.setState({ busyOperation: 'plane_cut', busyProgress: base(extra) } as never);

describe('OperationProgressBar: foco y Esc (lote J, ronda 2)', () => {
  beforeEach(() => localStorage.setItem(STORAGE_CONFIRM_CANCEL_KEY, 'off'));
  afterEach(() => {
    useKuraStore.setState({ busyOperation: null, busyProgress: null, backgroundProgress: null });
    document.body.innerHTML = '';
  });

  it('una operación lanzada por el usuario pasa el foco al cuadro y el siguiente Tab es Cancelar; Enter ahí no cancela', () => {
    const cancel = vi.fn(() => true);
    useKuraStore.setState({ cancelBusyOperation: cancel });
    const apply = document.createElement('button');
    document.body.appendChild(apply);
    apply.focus();
    busy();
    render(<OperationProgressBar />);
    const box = screen.getByRole('status');
    expect(document.activeElement).toBe(box);
    expect(box.getAttribute('tabindex')).toBe('-1');
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(cancel).not.toHaveBeenCalled();
    // Al cerrarse, el foco vuelve al botón que la lanzó.
    act(() => useKuraStore.setState({ busyOperation: null, busyProgress: null }));
    expect(document.activeElement).toBe(apply);
  });

  it('un análisis que se lanza solo (Comprobar encaje) no roba el foco', () => {
    const field = document.createElement('button');
    document.body.appendChild(field);
    field.focus();
    useKuraStore.setState({ busyProgress: null, backgroundProgress: base({ name: 'fit_check' }) } as never);
    render(<OperationProgressBar />);
    expect(screen.getByRole('status')).toBeTruthy();
    expect(document.activeElement).toBe(field);
  });

  it('exportar sí toma el foco (lo lanzó el usuario) y devuelve al control anunciado', async () => {
    const { setProgressReturnFocus } = await import('../viewport/operationProgressFocus');
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    setProgressReturnFocus(opener);
    useKuraStore.setState({ busyProgress: null, backgroundProgress: base({ name: 'export' }) } as never);
    render(<OperationProgressBar />);
    expect(document.activeElement).toBe(screen.getByRole('status'));
    act(() => useKuraStore.setState({ backgroundProgress: null }));
    expect(document.activeElement).toBe(opener);
  });

  it('no roba el foco si el usuario escribe en un campo de texto', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    busy();
    render(<OperationProgressBar />);
    expect(document.activeElement).toBe(input);
  });

  it('Esc cancela con el foco en una casilla, un archivo o un deslizador, y se aparta en campos de escritura', () => {
    const cancel = vi.fn(() => true);
    useKuraStore.setState({ cancelBusyOperation: cancel });
    busy();
    render(
      <>
        <input type="checkbox" aria-label="casilla" />
        <input type="file" aria-label="archivo" />
        <input type="range" aria-label="deslizador" />
        <input type="text" aria-label="texto" />
        <input type="number" aria-label="numero" />
        <textarea aria-label="area" />
        <OperationProgressBar />
      </>,
    );
    for (const name of ['casilla', 'archivo', 'deslizador']) {
      cancel.mockClear();
      fireEvent.keyDown(screen.getByLabelText(name), { key: 'Escape' });
      expect(cancel, name).toHaveBeenCalledTimes(1);
    }
    for (const name of ['texto', 'numero', 'area']) {
      cancel.mockClear();
      fireEvent.keyDown(screen.getByLabelText(name), { key: 'Escape' });
      expect(cancel, name).not.toHaveBeenCalled();
    }
  });

  it('isTextEntry distingue los campos de escritura', () => {
    const make = (html: string) => {
      const d = document.createElement('div');
      d.innerHTML = html;
      return d.firstElementChild as Element;
    };
    for (const type of ['text', 'search', 'email', 'url', 'tel', 'password', 'number', 'date', 'time']) expect(isTextEntry(make(`<input type="${type}">`)), type).toBe(true);
    for (const type of ['checkbox', 'radio', 'range', 'file', 'color', 'button']) expect(isTextEntry(make(`<input type="${type}">`)), type).toBe(false);
    expect(isTextEntry(make('<textarea></textarea>'))).toBe(true);
    expect(isTextEntry(make('<div contenteditable="true"></div>'))).toBe(true);
    expect(isTextEntry(make('<select></select>'))).toBe(false);
    expect(isTextEntry(null)).toBe(false);
  });

  it('showImmediately: el cuadro se ve sin esperar los 400 ms y Cancelar apagado muestra su motivo', () => {
    useKuraStore.setState({
      busyProgress: null,
      backgroundProgress: base({ name: 'connector_check', phase: 'connectors:check', startedAt: Date.now(), cancellable: false, cancelBlocked: 'progress.blocked.connectors', showImmediately: true }),
    } as never);
    render(<OperationProgressBar />);
    const status = screen.getByRole('status');
    expect(status.textContent).toContain(t('es', 'progress.op.connector_check'));
    expect(status.textContent).toContain(t('es', 'progress.phase.connectors'));
    expect(screen.getByTestId('op-progress-blocked').textContent).toBe(t('es', 'progress.blocked.connectors'));
    expect(screen.getByRole('button', { name: t('es', 'progress.cancel') }).getAttribute('aria-disabled')).toBe('true');
  });

  it('sin showImmediately sigue esperando los 400 ms', () => {
    useKuraStore.setState({ busyProgress: null, backgroundProgress: base({ name: 'fit_check', startedAt: Date.now() }) } as never);
    render(<OperationProgressBar />);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
