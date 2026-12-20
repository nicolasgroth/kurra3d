/**
 * @file src/components/foco/manualDrafts.test.tsx
 * @description Comprueba la edición manual de transformaciones antes de aplicar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { cyclePiece } from '../../store/focoSelection';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import { FocoTransform } from './FocoTransform';

const state = useKuraStore.getState;
const increase = () => fireEvent.click(screen.getByLabelText('Aumentar Mover X'));
const x = () => (screen.getByRole('spinbutton', { name: 'Mover X' }) as HTMLInputElement).value;
function apply() {
  const button = screen.getByRole('button', { name: /^Aplicar/ });
  expect(button.textContent).toContain('Aplicar (2)');
  fireEvent.click(button);
}

function Panel() {
  const primary = useKuraStore(s => s.objects.find(o => o.id === s.selectedIds[0])!);
  return <FocoTransform primary={primary} mode="translate" />;
}

beforeEach(() => {
  useKuraStore.setState({
    objects: [fakeBox('a', 'A'), fakeBox('b', 'B')], selectedIds: ['a'], unitSystem: 'mm',
    past: [], future: [], busyOperation: null, projectBusy: false,
  });
  render(<Panel />);
  const auto = screen.getByRole('checkbox', { name: 'Aplicar automáticamente' }) as HTMLInputElement;
  if (auto.checked) fireEvent.click(auto);
  increase();
  act(() => cyclePiece(1));
  increase();
  increase();
});

it('recupera cada borrador por recorrido y selección y deshace el lote en un paso', () => {
  act(() => cyclePiece(-1));
  expect(x()).toBe('1');
  act(() => state().setSelection(['b']));
  expect(x()).toBe('2');
  apply();
  expect(state().objects.map(o => o.position[0])).toEqual([1, 2]);
  expect(state().past).toHaveLength(1);
  act(() => state().undo());
  expect(state().objects.map(o => o.position[0])).toEqual([0, 0]);
});

it.each(['bloqueada', 'eliminada', 'movida'])('rechaza todo el lote con una pieza %s', kind => {
  const [a, b] = state().objects;
  act(() => useKuraStore.setState({ objects: kind === 'eliminada' ? [b] :
    [kind === 'bloqueada' ? { ...a, locked: true } : { ...a, position: [5, 0, 0] }, b] }));
  apply();
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(state().objects.find(o => o.id === 'b')?.position[0]).toBe(0);
  expect(state().past).toHaveLength(0);
});

it.each(['cancelar', 'proyecto'])('vacía todos los borradores al cambiar de contexto (%s)', kind => {
  if (kind === 'cancelar') fireEvent.click(screen.getByText('Cancelar'));
  else act(() => useKuraStore.setState({ projectDraftId: state().projectDraftId + '-otro' }));
  expect(x()).toBe('0');
  act(() => state().setSelection(['a']));
  expect(x()).toBe('0');
  expect(state().past).toHaveLength(0);
});

it('conserva el texto erróneo al cambiar de pieza y exige corregirlo antes de aplicar', () => {
  const field = () => screen.getByRole('spinbutton', { name: 'Mover X' }) as HTMLInputElement;
  function edit(value: string) {
    const input = field();
    fireEvent.focus(input);
    fireEvent.input(input, { target: { value } });
    expect(input.value).toBe(value);
    fireEvent.blur(input);
  }
  edit('100001');
  expect(field().getAttribute('aria-invalid')).toBe('true');
  act(() => cyclePiece(-1));
  expect(screen.getByRole('alert').textContent).toContain('B');
  expect(screen.queryByRole('button', { name: /^Aplicar/ })).toBeNull();
  expect(state().past).toHaveLength(0);
  fireEvent.click(screen.getByText('Revisar'));
  expect(field().value).toBe('100001');
  edit('4');
  apply();
  expect(state().objects.map(o => o.position[0])).toEqual([1, 4]);
  expect(state().past).toHaveLength(1);
});
