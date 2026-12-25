/**
 * @file src/components/__tests__/keepFocusVisible.test.tsx
 * @description `useKeepFocusVisible`: el control con foco sigue a la vista cuando crece el contenido o se achica el cuerpo
 * del panel, y no se trae de vuelta si la persona desplazó el cuerpo y lo dejó atrás. Las medidas se simulan: jsdom no
 * dibuja (el recorrido real está en `e2e/qa37-recorridos-1024.spec.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OperationPanel } from '../OperationPanel';
import { scrollToShow } from '../shell/useKeepFocusVisible';

describe('scrollToShow', () => {
  const view = { top: 100, bottom: 300 };
  it.each([
    ['a la vista', { top: 150, bottom: 180 }, 0],
    ['bajo el borde', { top: 290, bottom: 320 }, 28],
    ['sobre el borde', { top: 90, bottom: 120 }, -18],
    ['más alto que el cuerpo: manda su borde superior', { top: 150, bottom: 500 }, 42],
  ])('%s', (_case, box, expected) => {
    expect(scrollToShow(view, box)).toBe(expected);
  });
});

describe('OperationPanel con el foco puesto', () => {
  let resized: () => void = () => undefined;
  /** Dónde está el campo dentro del contenido, y medidas del cuerpo. */
  let fieldTop = 0;
  let fieldHeight = 30;
  let height = 200;
  let content = 200;

  beforeEach(() => {
    [fieldTop, fieldHeight, height, content] = [150, 30, 200, 200];
    vi.stubGlobal('ResizeObserver', class {
      constructor(run: () => void) { resized = run; }
      observe() { /* la prueba avisa */ }
      disconnect() { /* nada que soltar */ }
    });
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(() => height);
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(() => content);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect(this: Element) {
      const body = document.querySelector('.kura-op-panel-body');
      const top = this === body ? 0 : fieldTop - (body?.scrollTop ?? 0);
      return { top, bottom: top + (this === body ? height : fieldHeight) } as DOMRect;
    });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const open = () => {
    render(<OperationPanel open onClose={() => undefined} title="Panel"><input aria-label="Medida" /></OperationPanel>);
    act(() => screen.getByLabelText('Medida').focus());
    resized();
    return document.querySelector<HTMLElement>('.kura-op-panel-body')!;
  };

  it('llega un resultado encima: el cuerpo se desplaza hasta el campo', () => {
    const body = open();
    expect(body.scrollTop).toBe(0);
    [fieldTop, content] = [280, 330];
    resized();
    expect(body.scrollTop).toBe(280 + 30 + 8 - 200);
  });

  it('una casilla enfocada con el teclado muestra también su etiqueta', () => {
    fieldTop = 190;
    render(<OperationPanel open onClose={() => undefined} title="Panel"><label>Juntas <input type="checkbox" aria-label="Juntas" /></label></OperationPanel>);
    // Al abrir, el panel ya lo enfoca: se sale y se vuelve, como con Mayús+Tab y Tab.
    act(() => screen.getByRole('button', { name: /Volver/ }).focus());
    act(() => screen.getByLabelText('Juntas').focus());
    expect(document.querySelector('.kura-op-panel-body')!.scrollTop).toBe(190 + 30 + 8 - 200);
  });

  it('al enfocar con el ratón no se mueve nada hasta soltar: el clic no se pierde', () => {
    render(<OperationPanel open onClose={() => undefined} title="Panel"><label>Juntas <input type="checkbox" aria-label="Juntas" /></label></OperationPanel>);
    const [box, body] = [screen.getByLabelText('Juntas'), document.querySelector('.kura-op-panel-body')!];
    act(() => screen.getByRole('button', { name: /Volver/ }).focus());
    fieldTop = 190;
    fireEvent.pointerDown(box);
    act(() => box.focus());
    expect(body.scrollTop).toBe(0);
    fireEvent.pointerUp(box);
    act(() => screen.getByRole('button', { name: /Volver/ }).focus());
    act(() => box.focus());
    expect(body.scrollTop).toBe(190 + 30 + 8 - 200);
  });

  it('la ventana se achica: igual', () => {
    const body = open();
    height = 120;
    resized();
    expect(body.scrollTop).toBe(150 + 30 + 8 - 120);
  });

  it('enfocado al ras por el navegador, con una fracción de píxel fuera, se lo sigue igual', () => {
    [fieldTop, content] = [500.38, 640];
    const body = open();
    body.scrollTop = 330;
    body.dispatchEvent(new Event('scroll'));
    [fieldTop, content] = [530.38, 670];
    resized();
    expect(body.scrollTop).toBeCloseTo(530.38 + 30 + 8 - 200, 2);
  });

  it('un control más alto que el cuerpo se sigue mientras se vea su comienzo', () => {
    [fieldTop, fieldHeight] = [100, 260];
    const body = open();
    expect(body.scrollTop).toBe(92);
    body.dispatchEvent(new Event('scroll'));
    [fieldTop, content] = [350, 850];
    resized();
    expect(body.scrollTop).toBe(342);
  });

  it('el pie crece y achica el cuerpo: igual', () => {
    fieldTop = 160;
    const body = open();
    height = 150;
    resized();
    expect(body.scrollTop).toBe(160 + 30 + 8 - 150);
  });

  it('si la persona desplazó y dejó el campo atrás, no se lo trae', () => {
    content = 900;
    const body = open();
    body.scrollTop = 600;
    body.dispatchEvent(new Event('scroll'));
    content = 1000;
    resized();
    expect(body.scrollTop).toBe(600);
  });
});
