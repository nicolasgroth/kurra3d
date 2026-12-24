/**
 * @file src/components/__tests__/uxTextoContextMenu.test.tsx
 * @description Menú contextual: el del fondo se abre aunque los controles de órbita ya hayan llamado a
 * `preventDefault` (causa de que nunca apareciera), las filas del árbol de Escena lo piden con clic derecho
 * y con Mayús+F10, y al agregar una pieza queda agrupada con su objeto. Soltar un arrastre con el botón derecho no abre
 * ninguno de los dos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { describe, expect, it } from 'vitest';
import { useContextMenuRequest } from '../../store/contextMenuRequest';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import { SceneObjectList } from '../scene/SceneObjectList';
import { isContextMenuAfterDrag, isContextMenuHandled, markContextMenuAfterDrag, markContextMenuHandled, takeMeshContextMenu } from '../viewport/contextMenu/handledEvents';
import { useObjectContextMenu } from '../viewport/useObjectContextMenu';

function Harness() {
  const ref = useRef<HTMLElement | null>(null);
  const { contextMenu, handleBackgroundContextMenu, handlePointerDownCapture, handleContextMenuCapture } = useObjectContextMenu(ref);
  return (
    <main
      ref={ref}
      onPointerDownCapture={handlePointerDownCapture}
      onContextMenuCapture={handleContextMenuCapture}
      onContextMenu={handleBackgroundContextMenu}
    >
      <canvas data-testid="canvas" />
      <output data-testid="state">{contextMenu ? (contextMenu.objectId ?? 'background') : 'none'}</output>
    </main>
  );
}

describe('menú contextual del visor', () => {
  it('el menú del fondo se abre aunque OrbitControls ya haya llamado a preventDefault', () => {
    render(<Harness />);
    const canvas = screen.getByTestId('canvas');
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    fireEvent.pointerDown(canvas, { button: 2, clientX: 10, clientY: 10 });
    fireEvent.contextMenu(canvas, { clientX: 10, clientY: 10 });
    expect(screen.getByTestId('state').textContent).toBe('background');
  });

  it('un objeto que ya atendió el evento impide el menú del fondo', () => {
    render(<Harness />);
    const canvas = screen.getByTestId('canvas');
    canvas.addEventListener('contextmenu', (e) => markContextMenuHandled(e));
    fireEvent.contextMenu(canvas, { clientX: 10, clientY: 10 });
    expect(screen.getByTestId('state').textContent).toBe('none');
  });

  /** Clic derecho que pasa por `path` (px desde donde se apretó) antes de soltar; dice qué menú quedó y si se marcó como arrastre. */
  function rightClick(path: Array<[number, number]>) {
    render(<Harness />);
    const canvas = screen.getByTestId('canvas');
    let afterDrag = false;
    canvas.addEventListener('contextmenu', (e) => (afterDrag = isContextMenuAfterDrag(e)));
    fireEvent.pointerDown(canvas, { button: 2, clientX: 50, clientY: 50 });
    let [x, y] = [50, 50];
    for (const [dx, dy] of path) fireEvent.pointerMove(canvas, { buttons: 2, clientX: (x = 50 + dx), clientY: (y = 50 + dy) });
    fireEvent.contextMenu(canvas, { button: 2, clientX: x, clientY: y });
    return { menu: screen.getByTestId('state').textContent, afterDrag };
  }

  it('arrastrar con el botón derecho no abre el menú, tampoco si el cursor vuelve a donde partió', () => {
    expect(rightClick([[30, 0]])).toEqual({ menu: 'none', afterDrag: true });
    cleanup();
    expect(rightClick([[30, 10], [0, 0]])).toEqual({ menu: 'none', afterDrag: true });
  });

  it('la pieza se queda con el clic derecho y no abre su menú si viene de un arrastre', () => {
    const over = (afterDrag: boolean) => {
      const nativeEvent = new MouseEvent('contextmenu', { cancelable: true });
      if (afterDrag) markContextMenuAfterDrag(nativeEvent);
      const opens = takeMeshContextMenu({ stopPropagation: () => undefined, nativeEvent });
      return { opens, handled: isContextMenuHandled(nativeEvent) && nativeEvent.defaultPrevented };
    };
    expect(over(true)).toEqual({ opens: false, handled: true });
    expect(over(false)).toEqual({ opens: true, handled: true });
  });

  it('un temblor bajo la tolerancia del clic izquierdo sigue siendo un clic', () => {
    expect(rightClick([[2, 2], [3, 1]])).toEqual({ menu: 'background', afterDrag: false });
  });

  it('el menú pedido con el teclado se abre aunque antes un arrastre haya terminado fuera del visor', () => {
    render(<Harness />);
    const canvas = screen.getByTestId('canvas');
    fireEvent.pointerDown(canvas, { button: 2, clientX: 50, clientY: 50 });
    fireEvent.pointerMove(window, { buttons: 2, clientX: 400, clientY: 50 });
    fireEvent.contextMenu(canvas, { button: 0, clientX: 50, clientY: 50 });
    expect(screen.getByTestId('state').textContent).toBe('background');
  });
});

describe('menú contextual en el árbol de Escena', () => {
  function setup() {
    useKuraStore.setState({ objects: [fakeBox('a', 'Pieza A'), fakeBox('b', 'Pieza B')], selectedIds: [] } as never);
    render(<SceneObjectList />);
  }

  it('el clic derecho en una fila selecciona el objeto y pide su menú', () => {
    setup();
    fireEvent.contextMenu(screen.getByText('Pieza B'), { clientX: 40, clientY: 90 });
    expect(useKuraStore.getState().selectedIds).toEqual(['b']);
    const req = useContextMenuRequest.getState().request;
    expect(req?.objectId).toBe('b');
    expect(req?.x).toBe(40);
  });

  it('Mayús+F10 y la tecla Menú abren el menú de la fila activa', () => {
    setup();
    const tree = screen.getByRole('tree');
    act(() => tree.focus());
    fireEvent.keyDown(tree, { key: 'F10', shiftKey: true });
    expect(useContextMenuRequest.getState().request?.objectId).toBe('a');
    act(() => useContextMenuRequest.getState().clear());
    fireEvent.keyDown(tree, { key: 'ContextMenu' });
    expect(useContextMenuRequest.getState().request?.objectId).toBe('a');
  });
});
