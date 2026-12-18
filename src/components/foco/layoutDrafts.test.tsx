/**
 * @file src/components/foco/layoutDrafts.test.tsx
 * @description Comprueba la conservación de borradores al cambiar de diseño.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import { SkipLinks } from '../SkipLinks';
import { FocoUtilities } from './FocoControls';
import { FocoDock } from './FocoDock';

const state = useKuraStore.getState;
const field = () => screen.getByRole('spinbutton', { name: 'Mover X' }) as HTMLInputElement;
const increase = () => fireEvent.click(screen.getByLabelText('Aumentar Mover X'));

beforeEach(() => {
  useKuraStore.setState({
    objects: [fakeBox('a', 'A'), fakeBox('b', 'B')], selectedIds: ['a'], unitSystem: 'mm',
    transformFocus: 'translate', past: [], future: [], busyOperation: null, projectBusy: false,
  });
});

function open() {
  const { rerender } = render(<FocoDock desktop={false} />);
  expect(screen.queryByTestId('foco-dock')).toBeNull();
  rerender(<FocoDock desktop />);
  const auto = screen.getByRole('checkbox', { name: 'Aplicar automáticamente' }) as HTMLInputElement;
  if (auto.checked) fireEvent.click(auto);
  return (desktop: boolean) => rerender(<FocoDock desktop={desktop} />);
}

it('permite consultar el inspector clásico y regresar con el lote sin aplicar', () => {
  const desktop = open();
  increase();
  act(() => state().setSelection(['b']));
  increase();
  increase();
  desktop(false);
  expect(screen.queryByRole('spinbutton', { name: 'Mover X' })).toBeNull();
  render(<><SkipLinks /><aside id="kura-inspector-panel"><button>Detalle</button></aside></>);
  fireEvent.click(document.querySelector('a[href="#kura-inspector-panel"]')!);
  expect(document.activeElement).toBe(screen.getByText('Detalle'));
  desktop(true);
  expect(field().value).toBe('2');
  act(() => state().setSelection(['a']));
  expect(field().value).toBe('1');
  expect(state().objects.map(o => o.position[0])).toEqual([0, 0]);
  expect(state().past).toHaveLength(0);
  fireEvent.click(screen.getByText('Aplicar (2)'));
  expect(state().objects.map(o => o.position[0])).toEqual([1, 2]);
  desktop(false);
  expect(screen.queryByTestId('foco-dock')).toBeNull();
});

it('conserva incluso un único campo inválido hasta cambiar de proyecto', () => {
  const desktop = open();
  fireEvent.focus(field());
  fireEvent.input(field(), { target: { value: '100001' } });
  fireEvent.blur(field());
  desktop(false);
  desktop(true);
  expect(field().value).toBe('100001');
  expect(field().getAttribute('aria-invalid')).toBe('true');
  desktop(false);
  act(() => useKuraStore.setState({ projectDraftId: state().projectDraftId + '-nuevo' }));
  expect(screen.queryByTestId('foco-dock')).toBeNull();
  desktop(true);
  expect(field().value).toBe('0');
  expect(state().past).toHaveLength(0);
});

it('rechaza el lote si Clásico sustituyó una pieza con el mismo id', () => {
  const desktop = open();
  increase();
  act(() => state().setSelection(['b']));
  increase();
  desktop(false);
  act(() => useKuraStore.setState({ objects: [state().objects[0], fakeBox('b', 'Otra')] }));
  desktop(true);
  expect(field().value).toBe('0');
  fireEvent.click(screen.getByText('Aplicar (2)'));
  expect(screen.getByRole('alert')).toBeTruthy();
  expect(state().objects.map(o => o.position[0])).toEqual([0, 0]);
  expect(state().past).toHaveLength(0);
});

it('saltar al inspector ignora el panel rápido oculto por una operación o selección múltiple', () => {
  render(<div data-foco="true" data-foco-inspector="true">
    <SkipLinks />
    <FocoDock desktop hidden />
    <aside id="kura-inspector-panel"><button>Detalle de la selección</button></aside>
  </div>);
  fireEvent.click(document.querySelector('a[href="#kura-inspector-panel"]')!);
  expect(document.activeElement).toBe(screen.getByText('Detalle de la selección'));
});

it('el salto abre el inspector plegado al seleccionar varias piezas y enfoca su contenido', async () => {
  useKuraStore.setState({ selectedIds: ['a', 'b'], rightCollapsed: true });
  function Inspector() {
    const collapsed = useKuraStore(s => s.rightCollapsed);
    return <aside id="kura-inspector-panel">
      {!collapsed && <button>Editar selección</button>}
    </aside>;
  }
  render(<div data-foco="true" data-foco-inspector="true">
    <SkipLinks /><FocoUtilities /><FocoDock desktop hidden /><Inspector />
  </div>);
  fireEvent.click(document.querySelector('a[href="#kura-inspector-panel"]')!);
  expect(state().rightCollapsed).toBe(false);
  await waitFor(() => expect(document.activeElement).toBe(screen.getByText('Editar selección')));
});
