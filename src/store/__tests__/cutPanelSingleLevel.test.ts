/**
 * @file src/store/__tests__/cutPanelSingleLevel.test.ts
 * @description Cortar es un solo nivel: cerrar el panel de corte abierto desde la herramienta devuelve a Seleccionar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { dispatchShortcut } from '../../components/shell/dispatchShortcut';
import { fakeBox } from '../../test/fakeObjects';
import { useKuraStore } from '../useKuraStore';

describe('Cortar en un solo nivel', () => {
  it('abrir el panel con la tecla C deja lo mismo que el botón de la herramienta', () => {
    const start = { objects: [fakeBox('a', 'Pieza')], selectedIds: ['a'], activeTool: 'move', activeAction: 'hollow', transformFocus: 'size', activeDialog: null };
    const left = () => {
      const { activeTool, activeAction, transformFocus, activeDialog } = useKuraStore.getState();
      return { activeTool, activeAction, transformFocus, activeDialog };
    };
    useKuraStore.setState(start as never);
    useKuraStore.getState().setActiveTool('cut');
    const withButton = left();
    useKuraStore.setState(start as never);
    dispatchShortcut({ type: 'openDialog', dialog: 'cut' }, { key: 'c' } as KeyboardEvent, {} as never);
    expect(left()).toEqual(withButton);
    expect(withButton).toEqual({ activeTool: 'cut', activeAction: null, transformFocus: null, activeDialog: 'cut' });
  });

  it('cerrar el corte con la herramienta Cortar activa vuelve a Seleccionar', () => {
    useKuraStore.setState({ activeTool: 'cut', activeDialog: 'cut' } as never);
    useKuraStore.getState().setActiveDialog(null);
    expect(useKuraStore.getState().activeDialog).toBeNull();
    expect(useKuraStore.getState().activeTool).toBe('select');
  });

  it('abrir otro diálogo en lugar del corte también deja la herramienta', () => {
    useKuraStore.setState({ activeTool: 'cut', activeDialog: 'cut' } as never);
    useKuraStore.getState().openSettings('shortcuts' as never);
    expect(useKuraStore.getState()).toMatchObject({ activeDialog: 'settings', activeTool: 'select', settingsTab: 'shortcuts' });
  });

  it('cerrar otro diálogo no cambia la herramienta', () => {
    useKuraStore.setState({ activeTool: 'cut', activeDialog: 'mold' } as never);
    useKuraStore.getState().setActiveDialog(null);
    expect(useKuraStore.getState().activeTool).toBe('cut');
  });
});
