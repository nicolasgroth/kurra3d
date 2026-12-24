/**
 * @file src/components/foco/panelKeys.test.tsx
 * @description Prioridad de Esc y aislamiento de los paneles de Foco.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { activateRailTool } from '../../store/toolActivation';
import { useFocoLayout } from '../../store/focoLayout';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import { toggleFocoInspector, useFocoWorkspace } from './useFocoWorkspace';

const layout = useFocoLayout.getState;
const editor = useKuraStore.getState;

beforeEach(() => {
  useKuraStore.setState({
    selectedIds: ['a'], objects: [fakeBox('a', 'A'), fakeBox('b', 'B')],
    activeDialog: null, activeAction: null, activeTool: 'select', commandPaletteOpen: false,
    busyProgress: null, projectPanelPin: null, transformFocus: null, groupContextId: null, uiDensity: 'full',
    leftSidebarMode: 'full', rightCollapsed: false,
  });
  useFocoLayout.setState({ enabled: true, scene: true, inspector: true });
  render(<>
    <aside id="kura-shapes-panel"><input className="kura-scene-search-input" /></aside>
    <aside id="kura-inspector-panel" data-context="object"><h2 tabIndex={-1}>Inspector</h2></aside>
    <button>Visor</button>
    <button className="kura-project-trigger">Proyecto</button>
  </>);
});

afterEach(() => {
  cleanup();
  useFocoLayout.setState({ enabled: false, scene: false, inspector: false });
});

it('un diálogo, la paleta y un cálculo cancelable mantienen prioridad sobre los paneles', () => {
  renderHook(useFocoWorkspace);
  for (const bloqueado of [
    { commandPaletteOpen: true },
    { busyProgress: { name: 'Prueba', phase: null, startedAt: 1, cancellable: true } },
  ]) {
    act(() => useKuraStore.setState({ commandPaletteOpen: false, busyProgress: null, ...bloqueado }));
    for (const role of ['textbox', 'heading']) expect(fireEvent.keyDown(screen.getByRole(role), { key: 'Escape' })).toBe(true);
  }
  act(() => useKuraStore.setState({ busyProgress: null }));
  render(<dialog open />);
  fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
  fireEvent.keyDown(screen.getByRole('heading'), { key: 'Escape' });
  expect(layout()).toMatchObject({ scene: true, inspector: true });
});

it('ignora composición, modificadores, repeticiones y teclas del visor, y cierra solo el panel elegido', () => {
  renderHook(useFocoWorkspace);
  const campo = screen.getByRole('textbox');
  for (const extra of [{ isComposing: true }, { repeat: true }, { ctrlKey: true }, { shiftKey: true }]) {
    fireEvent.keyDown(campo, { key: 'Escape', ...extra });
  }
  fireEvent.keyDown(screen.getByText('Visor'), { key: 'Escape' });
  expect(layout()).toMatchObject({ scene: true, inspector: true });
  fireEvent.keyDown(campo, { key: 'Escape' });
  expect(layout()).toMatchObject({ scene: false, inspector: true });
});

it('en el árbol de un grupo, Esc cierra la lista sin vaciar la selección ni salir del grupo', () => {
  useKuraStore.setState({ groupContextId: 'g' });
  renderHook(useFocoWorkspace);
  const tree = document.createElement('div');
  tree.setAttribute('role', 'tree');
  document.getElementById('kura-shapes-panel')!.append(tree);
  const clear = () => editor().setSelection([]);
  tree.addEventListener('keydown', clear);
  expect(fireEvent.keyDown(tree, { key: 'Escape' })).toBe(false);
  expect(layout().scene).toBe(false);
  expect(editor().groupContextId).toBe('g');
  expect(editor().selectedIds).toEqual(['a']);
});

it('deja Esc de Proyecto al cierre compartido y conserva el inspector de selección múltiple', () => {
  useKuraStore.setState({ selectedIds: ['a', 'b'] });
  useFocoLayout.setState({ inspector: false });
  const { result } = renderHook(useFocoWorkspace);
  const { past, selectedIds } = editor();
  act(() => editor().showProjectPanel());
  const titulo = screen.getByRole('heading');
  expect(fireEvent.keyDown(titulo, { key: 'Escape' })).toBe(true);
  expect(editor().projectPanelPin).not.toBeNull();
  act(() => useKuraStore.setState({ projectPanelPin: null }));
  expect(result.current.fullInspector).toBe(true);
  expect(fireEvent.keyDown(titulo, { key: 'Escape' })).toBe(true);
  expect(editor().selectedIds).toBe(selectedIds);
  expect(editor().past).toBe(past);
});

it('Proyecto deja intacta la preferencia del inspector cuando el cierre compartido lo suelta', () => {
  const { result } = renderHook(useFocoWorkspace);
  for (const visible of [true, false]) {
    act(() => useFocoLayout.setState({ inspector: visible }));
    act(() => editor().showProjectPanel());
    expect(result.current.fullInspector).toBe(true);
    expect(fireEvent.keyDown(screen.getByRole('heading'), { key: 'Escape' })).toBe(true);
    expect(editor().projectPanelPin).not.toBeNull();
    act(() => useKuraStore.setState({ projectPanelPin: null }));
    expect(result.current.fullInspector).toBe(visible);
  }
});

it('recuerda la ficha que abrió el inspector aunque Proyecto lo oculte temporalmente', async () => {
  useFocoLayout.setState({ inspector: false });
  renderHook(useFocoWorkspace);
  render(<>
    <button data-foco-details>Detalles</button>
    <div className="foco-dock">
      <button className="foco-more" onClick={toggleFocoInspector}>Ficha</button>
    </div>
  </>);
  const ficha = screen.getByText('Ficha');
  // jsdom no calcula la geometría del botón que reaparece al plegar el inspector.
  Object.defineProperty(ficha, 'getClientRects', { value: () => [new DOMRect()] });
  fireEvent.click(ficha, { detail: 1 });
  act(() => editor().showProjectPanel());
  act(() => useKuraStore.setState({ projectPanelPin: null }));
  fireEvent.keyDown(screen.getByRole('heading'), { key: 'Escape' });
  await waitFor(() => expect(document.activeElement).toBe(ficha));
});

it('abrir el inspector con Proyecto enfocado no equivale a volver desde Proyecto', () => {
  useFocoLayout.setState({ inspector: false });
  renderHook(useFocoWorkspace);
  const proyecto = screen.getByText('Proyecto');
  proyecto.focus();
  act(() => useFocoLayout.setState({ inspector: true }));
  expect(fireEvent.keyDown(proyecto, { key: 'Escape' })).toBe(true);
  expect(layout().inspector).toBe(true);
});

it('solo el retorno inmediato a Proyecto permite cerrar el inspector con el siguiente Esc', () => {
  renderHook(useFocoWorkspace);
  const proyecto = screen.getByText('Proyecto');
  const cerrarProyecto = () => {
    act(() => editor().showProjectPanel());
    act(() => {
      editor().closeProjectPanel();
      proyecto.focus();
    });
  };
  cerrarProyecto();
  screen.getByText('Visor').focus();
  proyecto.focus();
  expect(fireEvent.keyDown(proyecto, { key: 'Escape' })).toBe(true);
  expect(layout().inspector).toBe(true);

  cerrarProyecto();
  expect(fireEvent.keyDown(proyecto, { key: 'Escape' })).toBe(false);
  expect(layout().inspector).toBe(false);
  expect(editor().selectedIds).toEqual(['a']);
});

it.each(['move', 'rotate', 'scale'] as const)('desde Proyecto deja pasar el atajo de %s', tool => {
  useFocoLayout.setState({ inspector: false });
  const { result } = renderHook(useFocoWorkspace);
  act(() => editor().showProjectPanel());
  expect(result.current.fullInspector).toBe(true);
  act(() => { activateRailTool(tool); });
  expect(editor().projectPanelPin).toBeNull();
  expect(result.current.fullInspector).toBe(false);
  expect(editor().selectedIds).toEqual(['a']);
});

it('al volver a Clásico o a Zen deja de interceptar Esc', () => {
  renderHook(useFocoWorkspace);
  act(() => useKuraStore.setState({ uiDensity: 'zen' }));
  fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
  act(() => useFocoLayout.setState({ enabled: false }));
  act(() => useKuraStore.setState({ uiDensity: 'full' }));
  fireEvent.keyDown(screen.getByRole('heading'), { key: 'Escape' });
  expect(layout()).toMatchObject({ scene: true, inspector: true });
});
