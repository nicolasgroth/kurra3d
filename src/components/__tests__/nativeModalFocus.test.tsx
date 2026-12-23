/**
 * @file src/components/__tests__/nativeModalFocus.test.tsx
 * @description Foco de `NativeModal` montado de verdad: Tab en los extremos, foco inicial que llega tarde (y que no se
 * impone a quien ya se movió), retorno al cerrar, dos diálogos apilados y avisos fuera del orden de Tab; y el reintento
 * único de un control que se apagó (`focusRetry`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NativeModal } from '../NativeModal';
import { retryFocus } from '../shell/focusRetry';
import { usePanelFocusReturn } from '../shell/usePanelFocus';
import { ToastItem } from '../ToastItem';
import { findTopModal } from '../useTopModal';

const byId = (id: string) => document.getElementById(id) as HTMLElement;
const tab = (shiftKey = false) => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Tab', shiftKey });
const frames = () => act(async () => { await vi.advanceTimersByTimeAsync(100); });

const Page: React.FC<{ a?: boolean; b?: boolean; late?: boolean; initial?: string }> = ({ a = false, b = false, late = false, initial }) => (
  <>
    <button id="opener">Abrir</button>
    {/* `b` va antes en el documento: manda el orden de apertura, no el del DOM. */}
    <NativeModal open={b} onClose={() => {}} title="B"><button id="b1">b1</button></NativeModal>
    <NativeModal open={a} onClose={() => {}} title="A" initialFocus={initial}>
      <button id="a1">a1</button>
      {late && <button id="late">tarde</button>}
      <button id="a2">a2</button>
    </NativeModal>
  </>
);
const closeButton = (id: string) => byId(id).closest('dialog')!.querySelector<HTMLElement>('.kura-dialog-header button')!;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('foco de NativeModal', () => {
  it('Tab y Mayús+Tab dan la vuelta en los extremos', () => {
    const view = render(<Page />);
    byId('opener').focus();
    view.rerender(<Page a />);
    act(() => byId('a2').focus());
    expect(tab()).toBe(false);
    expect(document.activeElement).toBe(closeButton('a1'));
    expect(tab(true)).toBe(false);
    expect(document.activeElement).toBe(byId('a2'));
    // Entre controles interiores lo resuelve el navegador; con el diálogo cerrado no se escucha.
    act(() => byId('a1').focus());
    expect(tab()).toBe(true);
  });

  it('el foco inicial espera al control que llega tarde', async () => {
    const view = render(<Page />);
    view.rerender(<Page a initial="#late" />);
    await frames();
    expect(document.activeElement?.id).not.toBe('late');
    view.rerender(<Page a late initial="#late" />);
    await frames();
    expect(document.activeElement).toBe(byId('late'));
  });

  it('pero no se lo quita a quien ya se movió', async () => {
    const view = render(<Page />);
    view.rerender(<Page a initial="#late" />);
    await frames();
    act(() => byId('a1').focus());
    fireEvent.keyDown(byId('a1'), { key: 'ArrowDown' });
    view.rerender(<Page a late initial="#late" />);
    await frames();
    expect(document.activeElement).toBe(byId('a1'));
  });

  it('al cerrar vuelve a quien abrió', () => {
    const view = render(<Page />);
    byId('opener').focus();
    view.rerender(<Page a />);
    act(() => byId('a1').focus());
    act(() => byId('a1').closest('dialog')!.close());
    expect(document.activeElement).toBe(byId('opener'));
  });

  it('dos apilados: encierra el último abierto y al cerrarlo vuelve al de abajo', () => {
    const view = render(<Page />);
    byId('opener').focus();
    view.rerender(<Page a />);
    act(() => byId('a1').focus());
    view.rerender(<Page a b />);
    const top = byId('b1').closest('dialog')!;
    expect(findTopModal()).toBe(top);
    act(() => byId('b1').focus());
    tab();
    expect(document.activeElement).toBe(closeButton('b1'));
    act(() => top.close());
    expect(document.activeElement).toBe(byId('a1'));
  });

  it('los botones de un aviso salen del orden de Tab con un modal abierto', () => {
    const toast = { id: 't', text: 'Aviso', kind: 'warning', action: { label: 'Hacer', run: () => {} } } as never;
    const view = render(<ToastItem toast={toast} language="es" onDismiss={() => {}} skipTab />);
    expect(screen.getAllByRole('button').map((b) => b.tabIndex)).toEqual([-1, -1]);
    view.rerender(<ToastItem toast={toast} language="es" onDismiss={() => {}} />);
    expect(screen.getAllByRole('button').map((b) => b.tabIndex)).toEqual([0, 0]);
  });
});

describe('reintento único del foco', () => {
  const setup = () => {
    render(<><button id="one" disabled>1</button><button id="two" disabled>2</button><button id="back">respaldo</button><button id="else">otro</button></>);
    byId('back').focus();
  };
  const enable = (id: string) => byId(id).removeAttribute('disabled');

  it('devuelve el foco cuando el control se enciende, y uno nuevo cancela al anterior', () => {
    setup();
    retryFocus(byId('one'), byId('back'));
    retryFocus(byId('two'), byId('back'));
    enable('one');
    vi.advanceTimersByTime(200);
    expect(document.activeElement).toBe(byId('back'));
    enable('two');
    vi.advanceTimersByTime(200);
    expect(document.activeElement).toBe(byId('two'));
  });

  it('se abandona si la persona se mueve o vence el plazo', () => {
    setup();
    retryFocus(byId('one'), byId('back'));
    byId('else').focus();
    vi.advanceTimersByTime(100);
    enable('one');
    vi.advanceTimersByTime(3000);
    expect(document.activeElement).toBe(byId('else'));
  });
});

describe('retorno de un panel', () => {
  const Panel: React.FC = () => {
    const ref = React.useRef<HTMLDivElement | null>(null);
    usePanelFocusReturn(ref, { restoreOnClose: true });
    return <div ref={ref}><button id="inside">dentro</button></div>;
  };
  const Host: React.FC<{ open: boolean }> = ({ open }) => <><button id="opener">Abrir</button><button id="else">otro</button>{open && <Panel />}</>;

  it.each([['inside', 'opener'], ['else', 'else']])('con el foco en «%s» al cerrar, queda en «%s»', async (at, expected) => {
    const view = render(<Host open={false} />);
    byId('opener').focus();
    view.rerender(<Host open />);
    act(() => byId(at).focus());
    view.rerender(<Host open={false} />);
    await frames();
    expect(document.activeElement).toBe(byId(expected));
  });
});
