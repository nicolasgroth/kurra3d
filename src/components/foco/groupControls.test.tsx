/**
 * @file src/components/foco/groupControls.test.tsx
 * @description Verifica la edición conjunta y la aplicación de transformaciones a grupos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { useFocoLayout } from '../../store/focoLayout';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import { GroupTransformCard } from '../inspector/GroupTransformCard';

const scene = useKuraStore.getState;
const button = (name: string) => screen.getByRole('button', { name });
const field = (axis: string) => screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Mover (mm) ' + axis });
const value = (axis: string) => Number(field(axis).value.replace(',', '.'));
const positions = () => scene().objects.map(o => [...o.position]);

function setup(locked = false) {
  const b = fakeBox('b', 'B');
  b.position = [30, 0, 0];
  useFocoLayout.setState({ enabled: true, groupMode: 'translate', multiPanel: 'group' });
  useKuraStore.setState({
    language: 'es', selectedIds: ['a', 'b'], objects: [fakeBox('a', 'A'), { ...b, locked }],
    groups: [], past: [], future: [],
  });
  render(<GroupTransformCard compact />);
}

afterEach(() => {
  cleanup();
  useFocoLayout.setState(useFocoLayout.getInitialState());
  useKuraStore.setState(useKuraStore.getInitialState());
});

it('edita el borrador con botones y flechas sin tocar las piezas ni el historial', () => {
  setup();
  const before = positions();
  fireEvent.click(button('Aumentar Mover (mm) X'));
  expect(value('X')).toBeGreaterThan(0);
  fireEvent.click(button('Disminuir Mover (mm) X'));
  expect(value('X')).toBe(0);
  fireEvent.keyDown(field('Y'), { key: 'ArrowUp' });
  expect(value('Y')).toBeGreaterThan(0);
  fireEvent.keyDown(field('Z'), { key: 'ArrowDown' });
  expect(value('Z')).toBeLessThan(0);
  expect(positions()).toEqual(before);
  expect(scene().past).toHaveLength(0);
});

it('conserva un decimal al cambiar de modo y mueve las dos piezas en un paso reversible', () => {
  setup();
  const before = positions();
  fireEvent.change(field('X'), { target: { value: '2,5' } });
  fireEvent.blur(field('X'));
  for (const mode of ['Rotar', 'Escalar', 'Mover']) fireEvent.click(button(mode));
  expect(value('X')).toBe(2.5);
  expect(positions()).toEqual(before);
  expect(scene().past).toHaveLength(0);
  fireEvent.click(button('Aplicar'));
  expect(positions()).toEqual([[2.5, 0, 0], [32.5, 0, 0]]);
  expect(scene().past).toHaveLength(1);
  act(() => scene().undo());
  expect(positions()).toEqual(before);
});

it('deshabilita el movimiento de todo el conjunto si una pieza está bloqueada', () => {
  setup(true);
  expect(screen.getByText(/Desbloquea las piezas/)).toBeTruthy();
  for (const axis of ['X', 'Y', 'Z']) {
    expect(field(axis).matches(':disabled')).toBe(true);
    for (const action of ['Aumentar', 'Disminuir']) {
      expect(button(action + ' Mover (mm) ' + axis).matches(':disabled')).toBe(true);
    }
  }
  expect(button('Aplicar').matches(':disabled')).toBe(true);
});

it('evita pasos vacíos, conserva el campo inválido y corrige la expresión antes de aplicar', () => {
  setup();
  expect(button('Aplicar').matches(':disabled')).toBe(true);
  fireEvent.change(field('X'), { target: { value: '1cm + 5mm' } });
  fireEvent.change(field('Z'), { target: { value: '-' } });
  fireEvent.keyDown(field('X'), { key: 'Enter' });
  expect(document.activeElement).toBe(field('Z'));
  expect(scene().past).toHaveLength(0);
  fireEvent.change(field('Z'), { target: { value: '0' } });
  fireEvent.keyDown(field('Z'), { key: 'Enter' });
  expect(positions()).toEqual([[15, 0, 0], [45, 0, 0]]);
  expect(button('Aplicar').matches(':disabled')).toBe(true);
});

it('los pasos finos y gruesos funcionan en rotación y la escala vuelve a 100 al aplicar', () => {
  setup();
  fireEvent.click(button('Rotar'));
  const angle = screen.getByRole<HTMLInputElement>('spinbutton');
  fireEvent.keyDown(angle, { key: 'ArrowUp', shiftKey: true });
  fireEvent.keyDown(angle, { key: 'ArrowDown', altKey: true });
  expect(Number(angle.value.replace(',', '.'))).toBe(99.9);
  fireEvent.click(button('Escalar'));
  const scale = screen.getByRole<HTMLInputElement>('spinbutton');
  fireEvent.change(scale, { target: { value: '0' } });
  expect(button('Aplicar').matches(':disabled')).toBe(true);
  fireEvent.change(scale, { target: { value: '125' } });
  fireEvent.click(button('Aplicar'));
  expect(scale.value).toBe('100');
  expect(scene().objects[0].scale).toEqual([1.25, 1.25, 1.25]);
  expect(scene().past).toHaveLength(1);
});
