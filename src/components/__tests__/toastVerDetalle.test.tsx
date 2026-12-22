/**
 * @file src/components/__tests__/toastVerDetalle.test.tsx
 * @description Un aviso largo sale resumido con el botón «Ver detalle», que lo lleva al centro de mensajes con el
 * texto completo; un aviso corto no lo trae.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, render, screen } from '@testing-library/react';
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
});
