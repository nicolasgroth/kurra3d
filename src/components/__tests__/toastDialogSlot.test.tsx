/**
 * @file src/components/__tests__/toastDialogSlot.test.tsx
 * @description Aviso crítico dentro de un diálogo sin sitio libre: entra en el hueco que renderiza el propio diálogo
 * (`NativeModal`, `[data-toast-slot]`), en el flujo y justo sobre el pie, sin insertar nodos en el árbol de React; sigue
 * ahí tras volver a renderizar el pie y, vacío, el hueco no tiene contenido. Pila de dos avisos: el más reciente arriba.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useKuraStore } from '../../store/useKuraStore';
import { NativeModal } from '../NativeModal';
import { ToastStack } from '../ToastStack';

vi.mock('../toastModalPlacement', () => ({
  // Diálogo de alto completo: un aviso crítico va en el flujo, sobre el pie.
  placeWithModal: () => ({ above: true, left: 100, bottom: 0, maxWidth: 668, flow: true }),
}));

const Dialog: React.FC<{ footerLabel: string }> = ({ footerLabel }) => (
  <NativeModal open onClose={() => undefined} title="Demo" footer={<button type="button">{footerLabel}</button>}>
    <p>contenido</p>
  </NativeModal>
);

describe('aviso en el hueco del diálogo', () => {
  beforeEach(() => useKuraStore.setState({ toasts: [], toastHistory: [] } as never));
  afterEach(() => act(() => useKuraStore.setState({ toasts: [] } as never)));

  it('queda en el flujo, sobre el pie, y sobrevive a un re-render del pie', async () => {
    const view = render(
      <>
        <Dialog footerLabel="Aplicar" />
        <ToastStack />
      </>,
    );
    const slot = document.querySelector('dialog [data-toast-slot]') as HTMLElement;
    expect(slot).not.toBeNull();
    expect(slot.childElementCount).toBe(0);
    expect(slot.nextElementSibling?.classList.contains('kura-dialog-footer')).toBe(true);

    act(() => void useKuraStore.getState().addToast('Algo falló', 'error'));
    await waitFor(() => expect(slot.querySelector('[role="alert"]')?.textContent).toContain('Algo falló'));
    expect(slot.querySelector('.kura-toast-stack-flow')).not.toBeNull();
    // Ningún nodo ajeno entre el cuerpo y el pie: el único hermano previo del pie es el hueco del diálogo.
    const dialog = document.querySelector('dialog')!;
    expect(dialog.querySelectorAll('.kura-toast-flow-host')).toHaveLength(1);

    view.rerender(
      <>
        <Dialog footerLabel="Aplicar otra vez" />
        <ToastStack />
      </>,
    );
    const again = document.querySelector('dialog [data-toast-slot]') as HTMLElement;
    expect(again).toBe(slot);
    expect(dialog.querySelector('.kura-dialog-footer')?.textContent).toBe('Aplicar otra vez');
    expect(slot.querySelector('[role="alert"]')?.textContent).toContain('Algo falló');
    expect(slot.nextElementSibling?.classList.contains('kura-dialog-footer')).toBe(true);
  });

  it('con dos avisos a la vista pinta los dos, el más reciente primero', async () => {
    render(
      <>
        <Dialog footerLabel="Aplicar" />
        <ToastStack />
      </>,
    );
    act(() => {
      useKuraStore.getState().addToast('Primera advertencia', 'warning');
      useKuraStore.getState().addToast('Nuevo error', 'error');
    });
    const slot = document.querySelector('dialog [data-toast-slot]') as HTMLElement;
    await waitFor(() => expect(slot.querySelectorAll('.kura-toast')).toHaveLength(2));
    const texts = Array.from(slot.querySelectorAll('.kura-toast'), (el) => el.textContent ?? '');
    expect(texts[0]).toContain('Nuevo error');
    expect(texts[1]).toContain('Primera advertencia');
  });
});
