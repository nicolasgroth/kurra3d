/**
 * @file src/components/__tests__/unitChoiceKeyboard.test.tsx
 * @description «Otra unidad…» con teclado: pasar por el campo de «Ajustar el lado mayor» no cambia la opción elegida;
 * un clic, escribir o Enter en él sí la eligen, y ese Enter no aplica.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUnitChoiceStore } from '../../store/unitChoiceStore';
import { useKuraStore } from '../../store/useKuraStore';
import { UnitChoiceDialog } from '../dialogs/UnitChoiceDialog';

const rescale = vi.fn(() => true);
const radios = () => screen.getAllByRole('radio', { hidden: true }) as HTMLInputElement[];
const field = () => screen.getByRole('textbox', { hidden: true });

describe('«Otra unidad…» con teclado', () => {
  beforeEach(() => {
    rescale.mockClear();
    useKuraStore.setState({ language: 'es', rescaleObjects: rescale } as never);
    render(<UnitChoiceDialog />);
    act(() =>
      useUnitChoiceStore.setState({
        request: {
          ids: ['a'],
          fileName: 'diminuto.stl',
          hint: { maxDimensionMm: 0.02, suggestions: [{ kind: 'meters', factor: 1000, resultMm: 20 }, { kind: 'fit', factor: 5000, resultMm: 100 }] },
        },
      } as never),
    );
  });
  afterEach(() => {
    act(() => useUnitChoiceStore.setState({ request: null } as never));
    cleanup();
  });

  it('recibir el foco no elige «Ajustar»', () => {
    act(() => field().focus());
    expect(radios().map((r) => r.checked)).toEqual([true, false]);
  });

  it('un clic y escribir la eligen', () => {
    fireEvent.pointerDown(field());
    expect(radios()[1].checked).toBe(true);
    fireEvent.click(radios()[0]);
    expect(radios()[0].checked).toBe(true);
    fireEvent.change(field(), { target: { value: '50' } });
    expect(radios()[1].checked).toBe(true);
  });

  it('el primer Enter en el campo solo la elige', () => {
    act(() => field().focus());
    expect(fireEvent.keyDown(field(), { key: 'Enter' })).toBe(false);
    expect(radios()[1].checked).toBe(true);
    expect(rescale).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(field(), { key: 'Enter' })).toBe(true);
  });
});
