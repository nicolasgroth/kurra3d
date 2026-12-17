/**
 * @file src/components/__tests__/CommandPaletteClosed.test.tsx
 * @description Criterio 5 de «importar sin pausa»: la paleta de comandos está siempre montada, pero con ella cerrada
 * no calcula la disponibilidad de las acciones del catálogo (`actionPaletteItems`, que puede contar cuerpos de
 * mallas grandes), aunque la escena cambie. Al abrirla muestra lo mismo que si hubiera estado abierta desde el inicio.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { actionName } from '../../store/actionLabels';
import { fakeBox } from '../../test/fakeObjects';
import { useKuraStore } from '../../store/useKuraStore';
import type * as ActionPaletteItemsModule from '../actionPaletteItems';

const spy = vi.hoisted(() => ({ items: null as null | ReturnType<typeof vi.fn> }));

vi.mock('../actionPaletteItems', async (importOriginal) => {
  const real = await importOriginal<typeof ActionPaletteItemsModule>();
  const items = vi.fn(real.actionPaletteItems);
  spy.items = items;
  return { ...real, actionPaletteItems: items };
});

// El cierre animado real espera hasta 350 ms con el diálogo visible; aquí se deja en curso para observar ese tramo.
vi.mock('../../utils/dialogMotion', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../utils/dialogMotion')>();
  return { ...real, closeDialogWithMotion: vi.fn(() => new Promise<void>(() => {})) };
});

const { CommandPalette } = await import('../CommandPalette');

afterEach(cleanup);

function scene(open: boolean) {
  useKuraStore.setState({
    language: 'es',
    layout: 'print',
    freeView: false,
    objects: [fakeBox('a', 'Caja'), fakeBox('b', 'Otra')],
    selectedIds: ['a'],
    busyOperation: null,
    commandPaletteOpen: open,
  } as never);
}

const optionTexts = () => screen.queryAllByRole('option', { hidden: true }).map((o) => `${o.textContent}|${o.getAttribute('aria-disabled')}|${o.getAttribute('title')}`);

describe('paleta de comandos cerrada', () => {
  // Con llaves: una función devuelta por beforeEach se toma como limpieza y vitest la llamaría.
  beforeEach(() => {
    spy.items!.mockClear();
  });

  it('cerrada no calcula la disponibilidad, aunque la escena cambie', () => {
    scene(false);
    render(<CommandPalette />);
    act(() => useKuraStore.setState({ selectedIds: ['b'] } as never));
    act(() => useKuraStore.setState({ objects: [fakeBox('a', 'Caja')], selectedIds: ['a'] } as never));
    expect(spy.items!).not.toHaveBeenCalled();
  });

  it('al abrirla muestra lo mismo que abierta desde el inicio', () => {
    scene(true);
    render(<CommandPalette />);
    const fromStart = optionTexts();
    expect(spy.items!).toHaveBeenCalled();
    cleanup();

    scene(false);
    render(<CommandPalette />);
    spy.items!.mockClear();
    act(() => useKuraStore.setState({ commandPaletteOpen: true } as never));
    expect(spy.items!).toHaveBeenCalled();
    const afterOpen = optionTexts();
    expect(afterOpen.length).toBeGreaterThan(0);
    expect(afterOpen).toEqual(fromStart);
    // Las acciones del catálogo están (p. ej. «Separar cuerpos»).
    expect(afterOpen.some((text) => text.includes(actionName('es', 'splitParts')))).toBe(true);
  });

  it('durante el cierre animado conserva la lista abierta y no muestra «sin resultados»', () => {
    scene(true);
    render(<CommandPalette />);
    const open = optionTexts();
    expect(open.length).toBeGreaterThan(0);
    spy.items!.mockClear();
    act(() => useKuraStore.setState({ commandPaletteOpen: false } as never));
    act(() => useKuraStore.setState({ selectedIds: ['b'] } as never));
    expect(spy.items!).not.toHaveBeenCalled();
    expect(optionTexts()).toEqual(open);
    expect(screen.queryByRole('status', { hidden: true })).toBeNull();
  });
});
