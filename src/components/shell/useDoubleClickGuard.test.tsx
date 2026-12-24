/**
 * @file src/components/shell/useDoubleClickGuard.test.tsx
 * @description Doble clic en un botón que abre un cuadro de parámetros: el segundo clic no llega a lo que quedó bajo el
 * cursor. Los clics separados, los corridos y los que no abrieron nada pasan igual que siempre.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setText3DPanelOpen } from '../../store/insertCatalog';
import { useKuraStore } from '../../store/useKuraStore';
import { useDoubleClickGuard } from './useDoubleClickGuard';

const seen = vi.fn();

function Harness({ onOpen }: { onOpen: () => void }) {
  useDoubleClickGuard();
  return (
    <>
      <button type="button" onClick={onOpen}>abrir</button>
      <div data-testid="visor" onPointerDown={() => seen('pointerdown')} onClick={() => seen('click')} onDoubleClick={() => seen('dblclick')} />
    </>
  );
}

/** Clic completo del ratón en `el`, `at` ms después del inicio y en la columna `x`. */
function click(el: Element, at: number, { x = 100, detail = 1 } = {}): void {
  act(() => {
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', ...(detail === 2 ? ['dblclick'] : [])]) {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: 100, detail });
      Object.defineProperty(event, 'timeStamp', { value: at });
      el.dispatchEvent(event);
    }
  });
}

const openHollow = () => useKuraStore.setState({ activeAction: 'hollow' });
const setup = (onOpen: () => void = openHollow) => {
  render(<Harness onOpen={onOpen} />);
  return { button: screen.getByText('abrir'), viewer: screen.getByTestId('visor') };
};

beforeEach(() => {
  seen.mockClear();
  useKuraStore.setState({ activeAction: null, activeDialog: null });
  setText3DPanelOpen(false);
});
afterEach(cleanup);

describe('doble clic en un botón que abre un cuadro', () => {
  it.each([
    ['una acción del panel derecho', openHollow],
    ['un diálogo', () => useKuraStore.setState({ activeDialog: 'splitForBed' })],
    ['un panel propio', () => setText3DPanelOpen(true)],
  ])('con %s, el segundo clic (y un tercero) no llega al visor', (_what, onOpen) => {
    const { button, viewer } = setup(onOpen);
    click(button, 1000);
    click(viewer, 1180, { detail: 2 });
    click(viewer, 1350, { x: 101, detail: 3 });
    expect(seen).not.toHaveBeenCalled();
  });

  it('pasado el tiempo del doble clic, o en otro punto, el clic pasa', () => {
    const { button, viewer } = setup();
    click(button, 1000);
    click(viewer, 1600);
    expect(seen.mock.calls.flat()).toEqual(['pointerdown', 'click']);
    seen.mockClear();
    useKuraStore.setState({ activeAction: null });
    click(button, 3000);
    click(viewer, 3100, { x: 140 });
    expect(seen.mock.calls.flat()).toEqual(['pointerdown', 'click']);
  });

  it('un doble clic que no abre ningún cuadro llega entero, también con uno ya abierto', () => {
    openHollow();
    const { viewer } = setup();
    click(viewer, 1000);
    click(viewer, 1150, { detail: 2 });
    expect(seen.mock.calls.flat()).toEqual(['pointerdown', 'click', 'pointerdown', 'click', 'dblclick']);
  });

  it('un diálogo nativo o la paleta recién abiertos no se cierran con el segundo clic; después sí', () => {
    const dialog = document.body.appendChild(document.createElement('dialog'));
    const close = vi.fn();
    dialog.addEventListener('cancel', close);
    const { button } = setup(() => dialog.setAttribute('open', ''));
    const askToClose = () => dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    click(button, 1000);
    click(dialog, 1150, { detail: 2 });
    expect(askToClose()).toBe(false);
    expect(close).not.toHaveBeenCalled();
    // Escape justo después cierra como siempre, igual que un clic afuera pasado el doble clic.
    act(() => void document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    askToClose();
    click(dialog, 2000);
    askToClose();
    expect(close).toHaveBeenCalledTimes(2);
    dialog.remove();
  });

  it('Entrar sobre un control justo después no se pierde', () => {
    const { button, viewer } = setup();
    click(button, 1000);
    click(viewer, 1100, { detail: 2 });
    act(() => (viewer as HTMLElement).click());
    expect(seen.mock.calls.flat()).toEqual(['click']);
  });
});
