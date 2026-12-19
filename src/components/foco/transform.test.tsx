/**
 * @file src/components/foco/transform.test.tsx
 * @description Pruebas de unidades, ejes, edición relativa y absoluta y preajustes.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { signedVolumeMm3 } from '../../engine/meshOrientation';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import { DEFAULT_PRINTER_PROFILES } from '../../types/kura';
import type { TransformMode } from '../../types/kura';
import { FocoTransform } from './FocoTransform';

const state = useKuraStore.getState;
const piece = () => state().objects[0];
const field = (name: string) => screen.getByRole('spinbutton', { name }) as HTMLInputElement;
const auto = () => screen.getByRole('checkbox', { name: 'Aplicar automáticamente' }) as HTMLInputElement;
function Harness({ mode = 'translate' }: { mode?: TransformMode }) {
  const primary = useKuraStore(s => s.objects.find(v => v.id === s.selectedIds[0])!);
  return <FocoTransform primary={primary} mode={mode} />;
}
function edit(name: string, value: string, key = 'Enter') {
  const input = field(name);
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key });
  fireEvent.blur(input);
}

beforeEach(() => {
  useKuraStore.setState({
    objects: [fakeBox('a', 'A'), fakeBox('b', 'B')], selectedIds: ['a'],
    unitSystem: 'mm', proportionalScale: true, past: [], future: [], busyOperation: null,
  });
});

describe('Transformación en Foco', () => {
  it('aplica automáticamente en ejes del usuario, evalúa unidades y revierte con un solo paso', () => {
    render(<Harness />);
    expect(auto().checked).toBe(true);
    expect(screen.queryByText('Aplicar')).toBeNull();
    edit('Mover Y', '2cm');
    expect(piece().position).toEqual([0, 0, -20]);
    expect(state().past).toHaveLength(1);
    act(() => state().undo());
    expect(piece().position).toEqual([0, 0, 0]);
    edit('Mover Z', '15', 'Escape');
    expect(piece().position).toEqual([0, 0, 0]);
    expect(state().past).toHaveLength(0);
  });

  it('convierte posiciones de placa y aplica relativo una sola vez por eje', () => {
    useKuraStore.setState({
      unitSystem: 'cm',
      plates: [
        { id: '1', name: 'Placa 1', origin: [0, 0] },
        { id: '2', name: 'Placa 2', origin: [300, 100] },
      ],
      layout: 'print',
      objects: [{ ...piece(), position: [330, 20, 100], plateRef: '2' }],
    });
    render(<Harness />);
    expect(field('Mover X').value).toBe('3');
    edit('Mover Y', '4');
    expect(piece().position).toEqual([330, 20, 60]);
    fireEvent.click(screen.getByText('Relativo'));
    edit('Mover Z', '2');
    edit('Mover Z', '3');
    expect(piece().position).toEqual([330, 70, 60]);
    expect(field('Mover Z').value).toBe('0');
    expect(state().past).toHaveLength(3);
  });

  it('un arrastre relativo de la etiqueta X mantiene un origen fijo y un paso de historial', () => {
    useKuraStore.setState({ objects: [{ ...piece(), position: [20, 0, 0] }] });
    render(<Harness />);
    fireEvent.click(screen.getByText('Relativo'));
    const label = screen.getByText('X');
    label.setPointerCapture = () => {};
    label.hasPointerCapture = () => false;
    fireEvent.pointerDown(label, { button: 0, clientX: 12 });
    fireEvent.pointerMove(label, { clientX: 20 });
    fireEvent.pointerMove(label, { clientX: 32 });
    expect(piece().position[0]).toBe(25);
    expect(state().past).toHaveLength(0);
    fireEvent.pointerUp(label);
    expect(state().past).toHaveLength(1);
    expect(field('Mover X').value).toBe('0');
    act(() => state().undo());
    expect(piece().position[0]).toBe(20);
  });

  it('un arrastre entre placas cancelado conserva la captura y vuelve a la primera sin añadir historial', () => {
    useKuraStore.setState({
      layout: 'print', activePlateId: '1', printerProfile: DEFAULT_PRINTER_PROFILES[0],
      plates: [{ id: '1', name: 'A', origin: [0, 0] }, { id: '2', name: 'B', origin: [300, 0] }],
      objects: [{ ...piece(), position: [0, 0, 0], plateRef: '1', mesh: {
        positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]),
        indices: new Uint32Array([0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3]),
      } }],
    });
    render(<Harness />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '10' } });
    const label = screen.getByText('X');
    label.setPointerCapture = () => {};
    label.hasPointerCapture = () => false;
    fireEvent.pointerDown(label, { button: 0, clientX: 0 });
    fireEvent.pointerMove(label, { clientX: 100 });
    fireEvent.pointerMove(label, { clientX: 120 });
    expect(screen.getByText('X')).toBe(label);
    expect(piece().position[0]).toBe(300);
    expect(piece().plateRef).toBe('2');
    expect(state().past).toHaveLength(0);
    fireEvent.pointerCancel(label);
    expect(piece().position[0]).toBe(0);
    expect(piece().plateRef).toBe('1');
    expect(state().past).toHaveLength(0);
  });

  it('arrastra la cifra con el paso elegido en pulgadas y cambia el multiplicador solo para el nuevo tramo', () => {
    useKuraStore.setState({ unitSystem: 'in' });
    render(<Harness />);
    const x = field('Mover X');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '0.25' } });
    fireEvent.pointerDown(x, { button: 0, clientY: 80 });
    fireEvent.pointerMove(x, { clientY: 64 });
    fireEvent.pointerMove(x, { clientY: 56, altKey: true });
    expect(piece().position[0]).toBeCloseTo(0.525 * 25.4);
    fireEvent.pointerMove(x, { clientY: 64, shiftKey: true });
    expect(state().past).toHaveLength(0);
    fireEvent.pointerUp(x);
    expect(piece().position[0]).toBeCloseTo(-1.975 * 25.4);
    expect(state().past).toHaveLength(1);
  });

  it('la rotación relativa vuelve a cero y no crea historial al cancelar o volver al inicio', () => {
    render(<Harness mode="rotate" />);
    fireEvent.click(screen.getByText('Relativo'));
    const z = field('Rotar Z');
    fireEvent.pointerDown(z, { button: 0, clientY: 90 });
    fireEvent.pointerMove(z, { clientY: 66 });
    expect(z.value).toBe('15');
    fireEvent.pointerUp(z);
    expect(z.value).toBe('0');
    const angle = piece().rotation[1];
    expect(angle).toBeCloseTo(Math.PI / 12);
    for (const end of ['cancel', 'lost', 'return']) {
      fireEvent.pointerDown(z, { button: 0, clientY: 90 });
      fireEvent.pointerMove(z, { clientY: 130 });
      if (end === 'cancel') fireEvent.pointerCancel(z);
      else if (end === 'lost') fireEvent.lostPointerCapture(z);
      else fireEvent.pointerMove(z, { clientY: 90 });
      fireEvent.pointerUp(z);
      expect(piece().rotation[1]).toBeCloseTo(angle);
      expect(state().past).toHaveLength(1);
    }
  });

  it('en manual conserva la escala previa al cancelar y solo aplica la proporción al pedirlo', () => {
    render(<Harness mode="scale" />);
    fireEvent.click(auto());
    fireEvent.click(screen.getByLabelText('Aumentar Escalar Y'));
    const y = field('Escalar Y');
    fireEvent.pointerDown(y, { button: 0, clientY: 80 });
    fireEvent.pointerMove(y, { clientY: 48 });
    expect(y.value).toBe('105');
    fireEvent.keyDown(y, { key: 'Escape' });
    fireEvent.pointerUp(y);
    expect(y.value).toBe('101');
    const label = screen.getByText('Y', { selector: '.foco-number-grip' });
    fireEvent.pointerDown(label, { button: 0, clientY: 80 });
    fireEvent.pointerMove(label, { clientY: 48 });
    fireEvent.keyDown(y, { key: 'Enter' });
    fireEvent.pointerUp(label);
    expect(field('Escalar Z').value).toBe('105');
    expect(piece().scale).toEqual([1, 1, 1]);
    expect(state().past).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /^Aplicar/ }));
    expect(piece().scale).toEqual([1.05, 1.05, 1.05]);
    expect(state().past).toHaveLength(1);
  });

  it('conserva la expresión al cancelar y no arrastra texto inválido ni una selección horizontal', () => {
    render(<Harness />);
    const x = field('Mover X');
    fireEvent.focus(x);
    fireEvent.change(x, { target: { value: '2cm' } });
    fireEvent.pointerDown(x, { button: 0, clientY: 80 });
    fireEvent.pointerMove(x, { clientY: 72 });
    expect(x.value).toBe('21');
    fireEvent.pointerCancel(x);
    expect(x.value).toBe('2cm');
    fireEvent.change(x, { target: { value: '2+' } });
    fireEvent.pointerDown(x, { button: 0, clientY: 80 });
    fireEvent.pointerMove(x, { clientY: 56 });
    fireEvent.pointerUp(x);
    expect(x.value).toBe('2+');
    fireEvent.change(x, { target: { value: '2' } });
    fireEvent.pointerDown(x, { button: 0, clientX: 10, clientY: 80 });
    fireEvent.pointerMove(x, { clientX: 40, clientY: 78 });
    fireEvent.pointerMove(x, { clientX: 40, clientY: 20 });
    fireEvent.pointerUp(x);
    expect(x.value).toBe('2');
    expect(state().past).toHaveLength(0);
  });

  it('usa el paso seleccionado y restablece sin repetir historial si el valor ya coincide', () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '5' } });
    fireEvent.click(screen.getByLabelText('Aumentar Mover Z'));
    expect(piece().position).toEqual([0, 5, 0]);
    fireEvent.click(screen.getByLabelText('Restablecer Z'));
    fireEvent.click(screen.getByText('Restablecer'));
    expect(piece().position).toEqual([0, 0, 0]);
    expect(state().past).toHaveLength(2);
    act(() => useKuraStore.setState({ busyOperation: 'export' }));
    expect(field('Mover X').disabled).toBe(true);
  });

  it('gira Z sobre la vertical y bloquea valores fuera de rango', () => {
    render(<Harness mode="rotate" />);
    edit('Rotar Z', '90');
    expect(piece().rotation[1]).toBeCloseTo(Math.PI / 2);
    edit('Rotar Y', '36001');
    expect(field('Rotar Y').getAttribute('aria-invalid')).toBe('true');
    expect(state().past).toHaveLength(1);
  });

  it('conserva proporciones y cambia un solo eje al desbloquear', () => {
    useKuraStore.setState({ objects: [{ ...piece(), scale: [1, 2, 3] }] });
    render(<Harness mode="scale" />);
    edit('Escalar Y', '150');
    expect(piece().scale).toEqual([0.5, 1, 1.5]);
    fireEvent.click(screen.getByText('Uniforme'));
    fireEvent.click(screen.getByText('Relativo'));
    expect(screen.getByText(/\+50 % lo deja al 150 %/)).toBeTruthy();
    edit('Escalar Z', '25');
    expect(piece().scale).toEqual([0.5, 1.25, 1.5]);
    edit('Escalar X', '-100');
    expect(field('Escalar X').getAttribute('aria-invalid')).toBe('true');
    expect(state().past).toHaveLength(2);
  });

  it.each([
    { axis: 'X', first: [0.5, 0, -1.5] },
    { axis: 'Y', first: [-0.5, 0, 1.5] },
    { axis: 'Z', first: [-0.5, 2, -1.5] },
  ])('espeja la malla en $axis del usuario, deshace y admite doble reflejo', ({ axis, first }) => {
    const mesh = {
      // El motor vuelve a centrar X/Z y apoya la base sobre Y = 0 después de cada reflejo.
      positions: new Float32Array([-0.5, 0, -1.5, 0.5, 0, -1.5, -0.5, 2, -1.5, -0.5, 0, 1.5]),
      indices: new Uint32Array([0, 2, 1, 0, 1, 3, 1, 2, 3, 2, 0, 3]),
    };
    useKuraStore.setState({ objects: [{ ...piece(), mesh }] });
    render(<Harness mode="scale" />);
    const reflect = () => fireEvent.click(screen.getByRole('button', { name: 'Espejar ' + axis }));
    reflect();
    expect(Array.from(piece().mesh.positions.slice(0, 3))).toEqual(first);
    // El tetraedro conserva su volumen positivo solo si se invierte también el orden de las caras.
    expect(signedVolumeMm3(piece().mesh)).toBeCloseTo(1, 6);
    expect(piece().scale).toEqual([1, 1, 1]);
    expect(state().past).toHaveLength(1);
    act(() => state().undo());
    expect(piece().mesh.positions).toEqual(mesh.positions);
    expect(piece().mesh.indices).toEqual(mesh.indices);
    reflect();
    reflect();
    expect(state().past).toHaveLength(2);
    expect(piece().mesh.positions).toEqual(mesh.positions);
    expect(piece().mesh.indices).toEqual(mesh.indices);
  });

  it('protege el lote de otra pieza, los errores y los bloqueos al espejar', () => {
    render(<Harness mode="scale" />);
    const mirror = () => screen.getByRole('button', { name: 'Espejar X' }) as HTMLButtonElement;
    expect(mirror().disabled).toBe(false);
    fireEvent.click(auto());
    fireEvent.click(screen.getByText('150 %'));
    act(() => state().setSelection(['b']));
    expect(mirror().disabled).toBe(true);
    fireEvent.click(screen.getByText('Cancelar'));
    expect(mirror().disabled).toBe(false);
    act(() => useKuraStore.setState({ busyOperation: 'export' }));
    expect(mirror().disabled).toBe(true);
    act(() => useKuraStore.setState({ busyOperation: null }));
    edit('Escalar X', '-100');
    expect(mirror().disabled).toBe(true);
    fireEvent.click(screen.getByText('Cancelar'));
    expect(mirror().disabled).toBe(false);
    act(() => useKuraStore.setState({ objects: state().objects.map(o => ({ ...o, locked: true })) }));
    expect(mirror().disabled).toBe(true);
    expect(state().past).toHaveLength(0);
  });

  it.each([
    { scale: [-1, 1, 2], axis: 'X' },
    { scale: [1, 1, -2], axis: 'Y' },
    { scale: [1, -1, 2], axis: 'Z' },
  ])('conserva el reflejo en $axis al escalar, cambiar de unidad y deshacer', ({ scale, axis }) => {
    useKuraStore.setState({ objects: [{ ...piece(), scale: [...scale] as [number, number, number] }] });
    render(<Harness mode="scale" />);
    expect(screen.getByText('Se conserva el reflejo en ' + axis + '.')).toBeTruthy();
    expect(field('Escalar Y').value).toBe('200');
    edit('Escalar Y', '150');
    expect(piece().scale).toEqual(scale.map(v => v * 0.75));
    act(() => state().setUnitSystem('in'));
    expect(field('Escalar Y').value).toBe('150');
    fireEvent.click(screen.getByText('Uniforme'));
    edit('Escalar X', '50');
    expect(piece().scale).toEqual(scale.map((v, i) => v * (i === 0 ? 0.5 : 0.75)));
    act(() => state().undo());
    act(() => state().undo());
    expect(piece().scale).toEqual(scale);
  });

  it.each([0])('bloquea escala con X = %s en campos, deslizador, atajos y predeterminados', x => {
    useKuraStore.setState({ objects: [{ ...piece(), scale: [x, 1, 2] }] });
    localStorage.setItem('kura3d-foco-preset-scale', '[120,130,140]');
    render(<Harness mode="scale" />);
    expect(screen.getByRole('status').textContent).toContain('Escala de solo lectura');
    expect(field('Escalar X').value).toBe(String(x * 100));
    for (const axis of ['X', 'Y', 'Z']) expect(field('Escalar ' + axis).disabled).toBe(true);
    edit('Escalar Y', '150');
    const slider = screen.getByRole('slider') as HTMLInputElement;
    expect(slider.disabled).toBe(true);
    fireEvent.change(slider, { target: { value: '150' } });
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.click(screen.getByLabelText('Predeterminado'));
    for (const name of ['Usar XYZ', 'Guardar XYZ', 'Restablecer', '150 %', 'Relativo', 'Aumentar Escalar Y']) {
      const button = screen.getByRole('button', { name }) as HTMLButtonElement;
      expect(button.disabled).toBe(true);
      fireEvent.click(button);
    }
    expect(piece().scale).toEqual([x, 1, 2]);
    expect(state().past).toHaveLength(0);
    expect(localStorage.getItem('kura3d-foco-preset-scale')).toBe('[120,130,140]');
  });

  it('mueve y gira una pieza espejada sin tocar su escala', () => {
    useKuraStore.setState({ objects: [{ ...piece(), scale: [-1, 1, 2] }] });
    const panel = render(<Harness />);
    edit('Mover Z', '8');
    panel.rerender(<Harness mode="rotate" />);
    edit('Rotar Z', '90');
    expect(piece().scale).toEqual([-1, 1, 2]);
    expect(piece().position).toEqual([0, 8, 0]);
    expect(piece().rotation[1]).toBeCloseTo(Math.PI / 2);
    expect(state().past).toHaveLength(2);
  });

  it('agrupa un gesto de escala y revierte un gesto cancelado', () => {
    render(<Harness mode="scale" />);
    const slider = screen.getByRole('slider');
    fireEvent.pointerDown(slider);
    fireEvent.change(slider, { target: { value: '120' } });
    fireEvent.change(slider, { target: { value: '180' } });
    expect(piece().scale).toEqual([1.8, 1.8, 1.8]);
    expect(state().past).toHaveLength(0);
    fireEvent.pointerUp(slider);
    expect(state().past).toHaveLength(1);
    act(() => state().undo());
    expect(piece().scale).toEqual([1, 1, 1]);
    fireEvent.pointerDown(slider);
    fireEvent.change(slider, { target: { value: '140' } });
    fireEvent.pointerCancel(slider);
    expect(piece().scale).toEqual([1, 1, 1]);
    expect(state().past).toHaveLength(0);
  });

  it('en manual aplica los tres campos al pulsar Aplicar o Intro y guarda la preferencia', async () => {
    const user = userEvent.setup();
    const panel = render(<Harness />);
    await user.click(auto());
    await user.type(field('Mover X'), '15');
    expect(screen.getByRole('status').textContent).toContain('Cambios sin aplicar');
    await user.type(field('Mover Z'), '20');
    expect(piece().position).toEqual([0, 0, 0]);
    await user.click(screen.getByRole('button', { name: /^Aplicar/ }));
    expect(screen.getByRole('status').textContent).not.toContain('Cambios sin aplicar');
    expect(piece().position).toEqual([15, 20, 0]);
    expect(state().past).toHaveLength(1);
    await user.type(field('Mover Y'), '4{Enter}');
    expect(piece().position).toEqual([15, 20, -4]);
    expect(state().past).toHaveLength(2);
    panel.unmount();
    render(<Harness />);
    expect(auto().checked).toBe(false);
  });

  it('no aplica el valor anterior cuando hay un campo inválido en manual', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(auto());
    await user.type(field('Mover X'), '3');
    await user.type(field('Mover Z'), '100001');
    await user.click(screen.getByRole('button', { name: /^Aplicar/ }));
    expect(field('Mover Z').getAttribute('aria-invalid')).toBe('true');
    expect(state().past).toHaveLength(0);
    expect(piece().position).toEqual([0, 0, 0]);
    await user.click(screen.getByText('Cancelar'));
    expect(field('Mover Z').getAttribute('aria-invalid')).toBeNull();
  });

  it('agrupa las repeticiones de una tecla del deslizador y cancela con Escape', () => {
    render(<Harness mode="scale" />);
    const slider = screen.getByRole('slider');
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.keyDown(slider, { key: 'ArrowRight', repeat: true });
    fireEvent.keyUp(slider, { key: 'ArrowRight' });
    expect(piece().scale).toEqual([1.02, 1.02, 1.02]);
    expect(state().past).toHaveLength(1);
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    fireEvent.keyDown(slider, { key: 'Escape' });
    expect(piece().scale).toEqual([1.02, 1.02, 1.02]);
    expect(state().past).toHaveLength(1);
  });

  it('guarda un predeterminado absoluto en mm y lo recupera solo al pedirlo, aunque cambie la unidad', () => {
    render(<Harness />);
    edit('Mover X', '20');
    fireEvent.click(screen.getByLabelText('Predeterminado'));
    fireEvent.click(screen.getByText('Guardar XYZ'));
    act(() => useKuraStore.setState({ selectedIds: ['b'], unitSystem: 'cm' }));
    expect(field('Mover X').value).toBe('0');
    fireEvent.click(screen.getByLabelText('Predeterminado'));
    fireEvent.click(screen.getByText('Usar XYZ'));
    expect(field('Mover X').value).toBe('2');
    expect(state().objects[1].position[0]).toBe(20);
    expect(state().past).toHaveLength(2);
    fireEvent.click(screen.getByText('Restablecer'));
    expect(field('Mover X').value).toBe('0');
    fireEvent.click(screen.getByLabelText('Borrar predeterminado'));
    expect((screen.getByText('Usar XYZ') as HTMLButtonElement).disabled).toBe(true);
  });

  it('descarta borradores sin modificar la escena, avisa antes de salir y respeta bloqueos', () => {
    render(<Harness />);
    fireEvent.click(auto());
    fireEvent.click(screen.getByLabelText('Aumentar Mover X'));
    expect(field('Mover X').value).toBe('1');
    expect(screen.getByText(/descartará el borrador/)).toBeTruthy();
    fireEvent.click(screen.getByText('Cancelar'));
    expect(field('Mover X').value).toBe('0');
    fireEvent.click(screen.getByLabelText('Aumentar Mover X'));
    act(() => useKuraStore.setState({ selectedIds: ['b'] }));
    expect(field('Mover X').value).toBe('0');
    expect(piece().position).toEqual([0, 0, 0]);
    expect(state().past).toHaveLength(0);
    act(() => useKuraStore.setState({ objects: state().objects.map(o => ({ ...o, locked: true })) }));
    expect(field('Mover X').disabled).toBe(true);
    expect(screen.getByText(/Desbloquea las piezas/)).toBeTruthy();
  });
});
