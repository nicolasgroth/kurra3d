/**
 * @file src/components/foco/selectionContext.test.tsx
 * @description Cambios de contexto que deben conservar el trabajo y los atajos del editor.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { useFocoLayout } from '../../store/focoLayout';
import { SPLIT_JOINTS_ID } from '../../store/splitGlueSummary';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import { focusById } from '../../utils/focusById';
import { GroupTransformCard } from '../inspector/GroupTransformCard';
import { FocoSelectionSection } from './FocoSelectionSection';
import { inspectFocoPlate, useFocoWorkspace } from './useFocoWorkspace';

const layout = useFocoLayout.getState;
const scene = useKuraStore.getState;

beforeEach(() => {
  useFocoLayout.setState({ enabled: true, multiPanel: null, groupMode: 'translate' });
  useKuraStore.setState({
    language: 'es', activeTool: 'select', activeAction: null, projectPanelPin: null,
    selectedIds: ['a', 'b'], objects: ['a', 'b', 'c'].map(id => fakeBox(id, id)), transformFocus: null,
  });
});
afterEach(() => {
  cleanup();
  useFocoLayout.setState({ enabled: false, inspector: false, multiPanel: null, groupMode: 'translate' });
});

it('mantiene el panel al invertir la base y lo pliega al cambiar de piezas', () => {
  renderHook(useFocoWorkspace);
  act(() => useFocoLayout.setState({ multiPanel: 'boolean' }));
  act(() => useKuraStore.setState({ selectedIds: ['b', 'a'] }));
  expect(layout().multiPanel).toBe('boolean');
  act(() => useKuraStore.setState({ selectedIds: ['b', 'c'] }));
  expect(layout().multiPanel).toBeNull();
});

it('respeta una herramienta activa y suelta la ficha de proyecto antes de consultar una placa', () => {
  renderHook(useFocoWorkspace);
  act(() => scene().showProjectPanel());
  expect(scene().projectPanelPin).toBeTruthy();
  act(() => useKuraStore.setState({ activeTool: 'paint' }));
  expect(scene().projectPanelPin).toBeNull();
  act(inspectFocoPlate);
  expect(scene().selectedIds).toEqual(['a', 'b']);
  act(() => useKuraStore.setState({ activeTool: 'select' }));
  const past = scene().past;
  act(inspectFocoPlate);
  expect(scene().selectedIds).toEqual([]);
  expect(scene().past).toBe(past);
});

it('las pestañas de transformación de grupo son independientes del modo de la pieza', () => {
  useKuraStore.setState({ transformFocus: 'scale' });
  useFocoLayout.setState({ multiPanel: 'group' });
  const { container } = render(<FocoSelectionSection panel="group"><GroupTransformCard compact /></FocoSelectionSection>);
  const modes = container.querySelectorAll('.foco-group-modes button');
  fireEvent.click(modes[1]);
  expect(layout().groupMode).toBe('rotate');
  expect(scene().transformFocus).toBe('scale');
  expect(container.querySelectorAll('fieldset:not([hidden])')).toHaveLength(1);
});

it('Ver detalles llega a Uniones desde el aviso sin abrirla al tabular por el título', () => {
  render(<FocoSelectionSection panel="joints"><div id={SPLIT_JOINTS_ID}>Detalle</div></FocoSelectionSection>);
  act(() => screen.getByRole('button').focus());
  expect(screen.queryByText('Detalle')).toBeNull();
  act(() => { expect(focusById(SPLIT_JOINTS_ID)).toBe(true); });
  expect(screen.getByText('Detalle')).toBeTruthy();
  expect(document.querySelectorAll('#' + SPLIT_JOINTS_ID)).toHaveLength(1);
});

it('recorre los encabezados sin desplegarlos y deja las flechas al campo en edición', () => {
  render(<>
    <FocoSelectionSection panel="group"><input /></FocoSelectionSection>
    <FocoSelectionSection panel="boolean"><div /></FocoSelectionSection>
    <FocoSelectionSection panel="align"><div /></FocoSelectionSection>
  </>);
  const buttons = screen.getAllByRole('heading').map(title => within(title).getByRole('button'));
  expect(buttons).toHaveLength(3);
  const [group, boolean, align] = buttons;
  group.focus();
  for (const [key, target] of [
    ['ArrowDown', boolean], ['ArrowUp', group], ['End', align], ['Home', group],
  ] as const) {
    fireEvent.keyDown(document.activeElement!, { key });
    expect(document.activeElement).toBe(target);
    expect(screen.queryByRole('button', { expanded: true })).toBeNull();
  }

  fireEvent.click(group);
  expect(screen.getByRole('button', { expanded: true })).toBe(group);
  const input = screen.getByRole('textbox');
  input.focus();
  fireEvent.change(input, { target: { value: '12' } });
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  expect(document.activeElement).toBe(input);

  fireEvent.click(boolean);
  expect(screen.getByRole('button', { expanded: true })).toBe(boolean);
  expect(group.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByRole('textbox')).toBeNull();
});
