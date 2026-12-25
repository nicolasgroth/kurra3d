/**
 * @file src/components/__tests__/focusSettle.test.tsx
 * @description Orden entre las dos esperas del foco al cerrar un aviso: `restoreFocusAfter` (un cuadro de dibujo) va
 * siempre antes que la guarda (`useFocusGuard`: 80 ms y unos cuadros), también si el dibujo va lento y los 80 ms pasan
 * sin un solo cuadro. Si nadie devuelve el foco, la guarda lo rescata igual.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SETTLE_FRAMES, SETTLE_MS, afterFocusSettles } from '../shell/focusSettle';
import { useFocusGuard } from '../shell/useFocusGuard';
import { restoreFocusAfter } from '../toastFocus';

/** Cuadros de dibujo pedidos y aún no pintados: la prueba decide cuándo pinta el navegador. */
let queue: Array<{ id: number; run: FrameRequestCallback }> = [];
let nextId = 1;
const paint = () => {
  const now = queue;
  queue = [];
  now.forEach((f) => f.run(performance.now()));
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
  queue = [];
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
    queue.push({ id: nextId, run });
    return nextId++;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    queue = queue.filter((f) => f.id !== id);
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const App = ({ notice }: { notice: boolean }) => {
  useFocusGuard();
  return (
    <>
      <aside id="kura-inspector-panel"><h2 className="kura-ctx-heading" tabIndex={-1}>Panel</h2></aside>
      <button type="button" id="antes">Antes</button>
      {notice && <button type="button" id="cerrar">Cerrar</button>}
    </>
  );
};

/** Cierra el aviso con el foco dentro; deja pasar las microtareas para que la guarda vea la caída. */
async function closeNotice(restore: boolean) {
  const view = render(<App notice />);
  const previous = document.getElementById('antes')!;
  act(() => document.getElementById('cerrar')!.focus());
  view.rerender(<App notice={false} />);
  if (restore) restoreFocusAfter(previous);
  await act(async () => { await Promise.resolve(); });
  expect(document.activeElement).toBe(document.body);
  return previous;
}

describe('esperas del foco al cerrar un aviso', () => {
  it('con el dibujo lento (pasan 500 ms sin un cuadro) la guarda espera y el foco vuelve al control anterior', async () => {
    const previous = await closeNotice(true);
    vi.advanceTimersByTime(500);
    expect(document.activeElement).toBe(document.body);
    paint();
    expect(document.activeElement).toBe(previous);
    for (let i = 0; i < SETTLE_FRAMES + 2; i++) paint();
    vi.advanceTimersByTime(500);
    expect(document.activeElement).toBe(previous);
  });

  it.each([1, 2, 3, 4, 5])('con la espera ya abierta por otro cambio de la página %i cuadros antes, también', async (frames) => {
    const view = render(<App notice />);
    const previous = document.getElementById('antes')!;
    act(() => document.getElementById('cerrar')!.focus());
    await act(async () => { document.body.classList.toggle('otro-cambio'); await Promise.resolve(); });
    vi.advanceTimersByTime(SETTLE_MS);
    for (let i = 0; i < frames; i++) paint();
    view.rerender(<App notice={false} />);
    await act(async () => { await Promise.resolve(); });
    restoreFocusAfter(previous);
    for (let i = 0; i < SETTLE_FRAMES + 2; i++) paint();
    vi.advanceTimersByTime(500);
    expect(document.activeElement).toBe(previous);
  });

  it('si nadie lo devuelve, la guarda lo lleva al título del panel', async () => {
    await closeNotice(false);
    vi.advanceTimersByTime(SETTLE_MS);
    for (let i = 0; i < SETTLE_FRAMES; i++) paint();
    expect(document.activeElement).toBe(document.querySelector('.kura-ctx-heading'));
  });

  it('cumple tiempo y cuadros, en cualquier orden, una sola vez, y se puede cancelar', () => {
    const run = vi.fn();
    afterFocusSettles(run);
    for (let i = 0; i < SETTLE_FRAMES + 3; i++) paint();
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SETTLE_MS);
    expect(run).toHaveBeenCalledTimes(1);

    const cancelled = vi.fn();
    afterFocusSettles(cancelled)();
    vi.advanceTimersByTime(SETTLE_MS);
    for (let i = 0; i < SETTLE_FRAMES; i++) paint();
    expect(cancelled).not.toHaveBeenCalled();
  });
});
