/**
 * @file src/components/foco/designSwitch.test.tsx
 * @description Cambio de disposición, orientación inicial y prioridad de avisos de Foco.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { useFocoLayout } from '../../store/focoLayout';
import { readStorage, writeStorage } from '../../store/preferencesStorage';
import { useKuraStore } from '../../store/useKuraStore';
import { useStatusHelp } from '../shell/HelpTooltipLayer';
import { DesignSwitch } from './FocoControls';

const state = useKuraStore.getState;
const intro = 'kurra-foco-intro-seen';

beforeEach(() => {
  writeStorage(intro, null);
  useFocoLayout.setState({ enabled: false, scene: false, inspector: false });
  useKuraStore.setState({
    language: 'es', activeAction: null, activeTool: 'select', activeDialog: null, toasts: [],
    leftSidebarMode: 'full', rightCollapsed: false, projectPanelPin: null,
    busyOperation: null, projectBusy: false, selectedIds: [], objects: [], plates: [],
  });
});

afterEach(() => {
  cleanup();
  useStatusHelp.setState({ line: null });
  writeStorage(intro, null);
  useFocoLayout.setState({ enabled: false, scene: false, inspector: false });
});

it('anuncia la disposición de llegada y mantiene la acción de destino en el botón', () => {
  render(<DesignSwitch />);
  const button = screen.getByTestId('layout-switch');
  const live = screen.getByTestId('layout-announcement');
  expect(live.textContent).toBe('');
  expect(button.getAttribute('aria-keyshortcuts')).toBe('F8');
  expect(button.getAttribute('data-help-heading')).toBe('Cambiar de disposición · F8');
  button.focus();
  fireEvent.click(button);
  expect(live.textContent).toBe('Modo Foco activo.');
  expect(useStatusHelp.getState().line).toBe(live.textContent);
  expect(button.getAttribute('aria-label')).toBe('Cambiar a Clásico');
  expect(document.activeElement).toBe(button);
  expect(state().toasts[0]?.text).toContain('Pulsa O');
  fireEvent.click(button);
  expect(useStatusHelp.getState().line).toBe('Modo Clásico activo.');
  expect(state().toasts).toHaveLength(0);
  fireEvent.click(button);
  expect(state().toasts).toHaveLength(0);
});

it('un cambio externo no roba la ayuda de otro control ni desplaza una advertencia', () => {
  render(<DesignSwitch />);
  useStatusHelp.setState({ line: 'Guardar' });
  act(() => { state().addToast('Revise la pieza', 'warning'); });
  act(() => useFocoLayout.getState().switchLayout());
  expect(screen.getByTestId('layout-announcement').textContent).toBe('Modo Foco activo.');
  expect(useStatusHelp.getState().line).toBe('Guardar');
  expect(state().toasts[0]?.text).toBe('Revise la pieza');
  expect(readStorage(intro)).toBeNull();
});

it.each([
  [true, false, 'Pulsa O para abrirla'],
  [false, true, 'el inspector se abrirá'],
  [true, true, 'el inspector seguirá la selección'],
] as const)('explica al salir qué paneles se reinician (lista %s, inspector %s)', (scene, inspector, hint) => {
  useFocoLayout.setState({ enabled: true, scene, inspector });
  render(<DesignSwitch />);
  fireEvent.click(screen.getByTestId('layout-switch'));
  expect(state().toasts[0]?.text).toContain(hint);
});

it('ofrece ayuda y estado en cada idioma y no anuncia el mero cambio de idioma', () => {
  render(<DesignSwitch />);
  const button = screen.getByTestId('layout-switch');
  const live = screen.getByTestId('layout-announcement');
  const descriptions = new Set<string>();
  const messages = new Set<string>();
  for (const language of ['es', 'en', 'de', 'fr', 'hi', 'zh'] as const) {
    const before = live.textContent;
    act(() => useKuraStore.setState({ language }));
    expect(live.textContent).toBe(before);
    descriptions.add(button.getAttribute('data-help-note')!);
    fireEvent.click(button);
    expect(live.textContent).toContain('Foco');
    messages.add(live.textContent!);
    fireEvent.click(button);
  }
  expect(descriptions.size).toBe(6);
  expect(messages.size).toBe(6);
});
