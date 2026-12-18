/**
 * @file src/components/foco/axisOrigin.test.tsx
 * @description Comprueba la recuperación de valores por eje y el cambio de selección.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import type { TransformMode } from '../../types/kura';
import { FocoSelectionOrigin } from './FocoSelectionOrigin';
import { FocoTransform } from './FocoTransform';

const state = useKuraStore.getState;
const x = () => screen.getByRole('spinbutton', { name: 'Mover X' }) as HTMLInputElement;
const resetX = () => screen.getByRole('button', { name: 'Restablecer X' }) as HTMLButtonElement;
const increase = (name: string) => fireEvent.click(screen.getByLabelText('Aumentar ' + name));

function Panel({ mode = 'translate' }: { mode?: TransformMode }) {
  const primary = useKuraStore(s => s.objects.find(o => o.id === s.selectedIds[0]));
  return (
    <FocoSelectionOrigin enabled>
      <FocoTransform primary={primary} mode={mode} />
    </FocoSelectionOrigin>
  );
}

beforeEach(() => {
  useKuraStore.setState({
    objects: [{ ...fakeBox('a', 'A'), position: [25, 5, 0] }, fakeBox('b', 'B')],
    selectedIds: ['a'], language: 'es', unitSystem: 'mm', proportionalScale: true, past: [], future: [],
  });
});

describe('Punto de partida de la selección en Foco', () => {
  it('recupera el eje original al cambiar de herramienta y unidad, sin alterar los demás', () => {
    const view = render(<Panel />);
    expect(resetX().disabled).toBe(true);
    increase('Mover X');
    increase('Mover Y');
    expect(resetX().closest('.foco-axis-row')?.hasAttribute('data-modified')).toBe(true);
    view.rerender(<Panel mode="rotate" />);
    act(() => state().setUnitSystem('cm'));
    view.rerender(<Panel />);
    expect(resetX().getAttribute('aria-description')).toContain('2,5 cm');
    fireEvent.click(resetX());
    expect(state().objects[0].position).toEqual([25, 5, -1]);
    expect(state().past).toHaveLength(3);
    act(() => state().undo());
    expect(state().objects[0].position).toEqual([26, 5, -1]);
    act(() => state().setSelection(['b']));
    act(() => state().setSelection(['a']));
    expect(resetX().disabled).toBe(true);
  });

  it('en movimiento relativo vuelve a la posición inicial aunque la entrada marque cero', () => {
    render(<Panel />);
    fireEvent.click(screen.getByText('Relativo'));
    increase('Mover X');
    expect(x().value).toBe('0');
    expect(state().objects[0].position[0]).toBe(26);
    fireEvent.click(resetX());
    expect(state().objects[0].position[0]).toBe(25);
    expect(resetX().disabled).toBe(true);
  });

  it('el doble clic y la flecha recuperan el mismo número, sin redondear', () => {
    const initial = 25.127456789;
    useKuraStore.setState({ objects: [{ ...state().objects[0], position: [initial, 5, 0] }] });
    render(<Panel />);
    increase('Mover X');
    fireEvent.doubleClick(screen.getByText('X'));
    expect(state().objects[0].position[0]).toBe(initial);
    expect(resetX().disabled).toBe(true);
  });

  it('restaura la proporción de una pieza reflejada con un solo paso', () => {
    useKuraStore.setState({ objects: [{ ...state().objects[0], scale: [-2, 1, 3] }] });
    render(<Panel mode="scale" />);
    fireEvent.click(screen.getByText('100 %'));
    expect(state().objects[0].scale).toEqual([-1, 0.5, 1.5]);
    fireEvent.click(resetX());
    expect(state().objects[0].scale).toEqual([-2, 1, 3]);
    expect(state().past).toHaveLength(2);
  });

  it('limpia el borrador y las expresiones inválidas sin gastar historial', () => {
    render(<Panel />);
    fireEvent.click(screen.getByLabelText('Aplicar automáticamente'));
    increase('Mover X');
    expect(x().value).toBe('26');
    fireEvent.click(resetX());
    expect(x().value).toBe('25');
    fireEvent.focus(x());
    fireEvent.change(x(), { target: { value: '2+' } });
    fireEvent.blur(x());
    expect(x().getAttribute('aria-invalid')).toBe('true');
    fireEvent.click(resetX());
    expect(x().value).toBe('25');
    expect(resetX().disabled).toBe(true);
    expect(state().past).toHaveLength(0);
  });
});
