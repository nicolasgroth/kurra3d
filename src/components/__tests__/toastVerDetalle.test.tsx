/**
 * @file src/components/__tests__/toastVerDetalle.test.tsx
 * @description Un aviso largo sale resumido con el botón «Ver detalle», que lo lleva al centro de mensajes con el
 * texto completo resaltado entre los demás mensajes; un aviso corto no lo trae.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useKuraStore } from '../../store/useKuraStore';
import { ToastCenter } from '../ToastCenter';
import { ToastItem } from '../ToastItem';

afterEach(cleanup);

const reset = () => useKuraStore.setState({ language: 'es', toasts: [], toastHistory: [], toastCenterRequest: null, objects: [], past: [], future: [] } as never);

describe('aviso resumido', () => {
  it('un aviso corto no ofrece «Ver detalle»', () => {
    reset();
    useKuraStore.getState().addToast('Listo', 'info');
    render(<ToastItem toast={useKuraStore.getState().toasts[0]} language="es" onDismiss={() => {}} />);
    expect(screen.queryByRole('button', { name: 'Ver detalle' })).toBeNull();
  });

  it('uno largo muestra el resumen, y «Ver detalle» abre Mensajes con el texto completo', () => {
    reset();
    const long = ['llaveros.3mf trae 12 placas.', ...Array.from({ length: 11 }, (_, i) => `Placa ${i + 1}: 3 piezas`)].join('\n');
    useKuraStore.getState().addToast(long, 'warning');
    const toast = useKuraStore.getState().toasts[0];
    const dismiss = vi.fn((id: string) => useKuraStore.getState().dismissToast(id));
    render(
      <>
        <ToastCenter />
        <ToastItem toast={toast} language="es" onDismiss={dismiss} />
      </>,
    );
    expect(screen.getByText('llaveros.3mf trae 12 placas. …')).toBeTruthy();
    act(() => screen.getByRole('button', { name: 'Ver detalle' }).click());
    expect(dismiss).toHaveBeenCalledWith(toast.id);
    const panel = screen.getByRole('dialog');
    expect(panel.textContent).toContain('Placa 11: 3 piezas');
  });

  it('con un «Ver detalle» propio hay un solo botón: corto, el suyo; resumido, el de Mensajes, donde el suyo sigue', () => {
    const run = vi.fn();
    const own = { label: 'Ver detalle', detail: true, run, transient: true };
    const show = (text: string) => {
      reset();
      useKuraStore.getState().addToast(text, 'success', own);
      render(
        <>
          <ToastCenter />
          <ToastItem toast={useKuraStore.getState().toasts[0]} language="es" onDismiss={() => {}} />
        </>,
      );
      expect(screen.getAllByRole('button', { name: 'Ver detalle' })).toHaveLength(1);
      act(() => screen.getByRole('button', { name: 'Ver detalle' }).click());
    };
    show('Malla reparada: 1 agujero cerrado');
    expect(run).toHaveBeenCalledTimes(1);
    cleanup();
    show(`Malla reparada: ${'2 caras duplicadas quitadas · '.repeat(8)}fin`);
    expect(run).toHaveBeenCalledTimes(1);
    const panel = screen.getByRole('dialog');
    expect(panel.textContent).toContain('fin');
    act(() => within(panel).getByRole('button', { name: 'Ver detalle' }).click());
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('«Ver detalle» resalta ese mensaje entre los demás del mismo tipo', () => {
    reset();
    const long = `${'Revisa las paredes finas de la pieza antes de exportar. '.repeat(4)}Fin.`;
    useKuraStore.getState().addToast(long, 'warning');
    const toast = useKuraStore.getState().toasts[0];
    useKuraStore.getState().addToast('Otra advertencia corta', 'warning', undefined, { historyOnly: true });
    render(
      <>
        <ToastCenter />
        <ToastItem toast={toast} language="es" onDismiss={() => {}} />
      </>,
    );
    act(() => screen.getByRole('button', { name: 'Ver detalle' }).click());
    const rows = Array.from(screen.getByRole('dialog').querySelectorAll('li'));
    expect(rows).toHaveLength(2);
    const marked = rows.filter((li) => li.getAttribute('aria-current') === 'true');
    expect(marked).toHaveLength(1);
    expect(marked[0].dataset.entryId).toBe(toast.id);
    expect(marked[0].classList.contains('is-highlight')).toBe(true);
    expect(marked[0].textContent).toContain('Fin.');
  });
});
