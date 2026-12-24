/**
 * @file src/components/__tests__/toastPointerThrough.test.tsx
 * @description El cuerpo del aviso flotante no intercepta el puntero del visor (`toastZone.css`), así que la pausa de su
 * cuenta se mide por la posición del cursor: sobre su rectángulo no caduca y al salir (también de la ventana) sigue.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TOAST_AUTO_MS, ToastItem } from '../ToastItem';

const expire = vi.fn();
const move = (clientX: number, clientY: number) => act(() => { fireEvent.mouseMove(document.body, { clientX, clientY }); });
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  expire.mockReset();
  render(<ToastItem toast={{ id: 't1', text: 'Listo', kind: 'info' } as never} language="es" onDismiss={() => {}} onExpire={expire} />);
  screen.getByRole('status').getBoundingClientRect = () => ({ left: 10, top: 500, right: 310, bottom: 540 }) as DOMRect;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('aviso que deja pasar el puntero', () => {
  it('con el cursor encima no caduca; al apartarlo se va solo', () => {
    move(100, 520);
    wait(TOAST_AUTO_MS * 2);
    expect(expire).not.toHaveBeenCalled();
    move(100, 300);
    wait(TOAST_AUTO_MS);
    expect(expire).toHaveBeenCalledWith('t1');
  });

  it('si el cursor sale de la ventana, la cuenta sigue', () => {
    move(100, 520);
    act(() => { fireEvent.mouseLeave(document.documentElement); });
    wait(TOAST_AUTO_MS);
    expect(expire).toHaveBeenCalledOnce();
  });

  it('mover el cursor lejos del aviso no quita la pausa del foco', () => {
    act(() => screen.getByRole('button', { name: 'Cerrar' }).focus());
    move(500, 100);
    wait(TOAST_AUTO_MS * 2);
    expect(expire).not.toHaveBeenCalled();
  });
});
