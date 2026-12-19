/**
 * @file src/components/foco/workspace.test.tsx
 * @description Regresiones de los comandos compartidos por Foco y Clásico.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeBox } from '../../test/fakeObjects';
import { useKuraStore } from '../../store/useKuraStore';
import { fixedDragPlane, useFocoLayout } from '../../store/focoLayout';
import { cyclePiece } from '../../store/focoSelection';
import { resolveShortcut } from '../../store/keyboardShortcuts';
import { historyTimeline } from '../../store/historyLabels';
import { readShortcutContext } from '../shell/dispatchShortcut';
import { HistoryMenu } from '../shell/HistoryMenu';
import { DesignSwitch } from './FocoControls';
import { useFocoWorkspace } from './useFocoWorkspace';
import { useRecentModels } from '../../store/recentModelImports';
import { RECENT_REMEMBER_KEY } from '../../utils/recentProjects';

const state = useKuraStore.getState;

afterEach(() => {
  useFocoLayout.setState({ enabled: false, plane: 'auto', scene: false, inspector: false });
  vi.restoreAllMocks();
});

describe('Herramientas compartidas de Foco', () => {
  it('alterna diseño sin modificar el proyecto, la selección o el historial', () => {
    useKuraStore.setState({ objects: [fakeBox('a', 'A')], selectedIds: ['a'] });
    const initial = state();
    render(<DesignSwitch />);
    const toggle = screen.getByTestId('layout-switch');
    fireEvent.click(toggle);
    expect(useFocoLayout.getState().enabled).toBe(true);
    expect(toggle.textContent).toContain('Clásico');
    fireEvent.click(toggle);
    expect(useFocoLayout.getState().enabled).toBe(false);
    expect(state().objects).toBe(initial.objects);
    expect(state().selectedIds).toBe(initial.selectedIds);
    expect(state().past).toBe(initial.past);
  });

  it('sigue recibiendo el borrado de otra pestaña al volver a Clásico', () => {
    useFocoLayout.setState({ enabled: true });
    const { unmount } = renderHook(useFocoWorkspace);
    render(<DesignSwitch />);
    fireEvent.click(screen.getByTestId('layout-switch'));
    expect(useFocoLayout.getState().enabled).toBe(false);
    const previous = useRecentModels.getState();
    try {
      useRecentModels.setState({ status: 'saving', items: [{
        id: 'pendiente', time: 1, saved: false, asReference: false, materials: [],
        file: { name: 'pieza.stl', read: async () => new Blob(['pieza']) },
      }] });
      window.dispatchEvent(new StorageEvent('storage', { key: RECENT_REMEMBER_KEY, newValue: '0' }));
      expect(useRecentModels.getState()).toEqual({ items: [], status: 'idle' });
    } finally {
      unmount();
      useRecentModels.setState(previous);
    }
  });

  it('conserva las teclas de archivo y las protege al editar los datos de placa', () => {
    const ctx = readShortcutContext(null);
    for (const key of ['s', 'n', 'o']) {
      const event = new KeyboardEvent('keydown', { key, ctrlKey: true });
      expect(resolveShortcut(event, { ...ctx, modalOpen: true, typingTarget: true }))
        .toEqual({ action: null, preventDefault: true });
    }
    const event = new KeyboardEvent('keydown', { key: 'n', shiftKey: true });
    expect(resolveShortcut(event, { ...ctx, objectCount: 3 }).action).toEqual({ type: 'cyclePiece', step: -1 });
    expect(resolveShortcut(event, { ...ctx, objectCount: 3, typingTarget: true }).action).toBeNull();
    expect(resolveShortcut(new KeyboardEvent('keydown', { key: 'o' }), ctx).action).toEqual({ type: 'showScene' });
  });

  it('recorre las piezas de un grupo, se salta las ocultas y vuelve a la placa activa', () => {
    const a = fakeBox('a', 'A');
    useKuraStore.setState({
      objects: [{ ...a, plateRef: '1' }, { ...fakeBox('d', 'D'), visible: false },
        ...['b', 'c'].map(id => ({ ...fakeBox(id, id), groupRef: 'g', plateRef: '2' }))],
      groups: [{ id: 'g', name: 'Grupo', visible: true, locked: false, collapsed: false }],
      plates: [{ id: '1', name: 'A', origin: [0, 0] }, { id: '2', name: 'B', origin: [300, 0] }],
      activePlateId: '1', selectedIds: ['a'], transformFocus: 'rotate',
    });
    cyclePiece(1);
    expect(state().selectedIds).toEqual(['b']);
    expect(state().activePlateId).toBe('2');
    expect(state().groupContextId).toBe('g');
    cyclePiece(1);
    expect(state().selectedIds).toEqual(['c']);
    cyclePiece(1);
    expect(state().groupContextId).toBeNull();
    expect(state().activePlateId).toBe('1');
    expect(state().transformFocus).toBe('rotate');
    cyclePiece(-1);
    expect(state().selectedIds).toEqual(['c']);
  });

  it('los planos se fijan en ejes del usuario y Alt conserva el gesto del editor', () => {
    for (const [plane, internal] of [['XY', 'XZ'], ['XZ', 'XY'], ['YZ', 'ZY'], ['auto', undefined]] as const) {
      useFocoLayout.setState({ plane, enabled: true });
      expect(fixedDragPlane(false)).toBe(internal);
      expect(fixedDragPlane(true)).toBeUndefined();
      useFocoLayout.setState({ enabled: false });
      expect(fixedDragPlane(false)).toBeUndefined();
    }
  });

  it('pagina sin perder pasos y salta al origen o a una edición deshecha en otra página', () => {
    const snap = (i: number) => ({ objects: [fakeBox('a', 'Pieza ' + i)], selectedIds: ['a'], groups: [] });
    const entries = Array.from({ length: 106 }, (_, i) => snap(i));
    useKuraStore.setState({ ...entries[56], past: entries.slice(0, 56), future: entries.slice(57) });
    const all = [0, 1, 2].flatMap(p => historyTimeline('es', state(), 50, p).entries);
    expect(all.map(e => e.position)).toEqual(entries.map((_, i) => i));
    expect(all.filter(e => e.current)).toHaveLength(1);
    expect(all.filter(e => e.undone)).toHaveLength(49);
    render(<HistoryMenu />);
    const open = () => fireEvent.click(screen.getByRole('button', { name: 'Historial de acciones' }));
    open();
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'PageUp' });
    fireEvent.click(screen.getAllByRole('option')[0]);
    expect(state().past).toHaveLength(0);
    expect(state().objects[0].name).toBe('Pieza 0');
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Pasos posteriores' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pasos posteriores' }));
    fireEvent.click(screen.getAllByRole('option').at(-1)!);
    expect(state().future).toHaveLength(0);
    expect(state().objects[0].name).toBe('Pieza 105');
  });
});
