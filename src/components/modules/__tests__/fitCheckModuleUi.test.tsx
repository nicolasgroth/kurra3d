/**
 * @file src/components/modules/__tests__/fitCheckModuleUi.test.tsx
 * @description «Comprobar encaje» como módulo (`kura.fit-check`) en la interfaz: encendido, el menú «Acciones» lo muestra
 * en «Analizar» tras «Detectar estructuras» con su icono, rótulo y tooltip de siempre, la paleta lo encuentra por
 * «holgura» y su panel de escena se abre; apagado desaparece del menú y de la paleta, su panel abierto se cierra y
 * quien lo ofrece (el aviso «Ver encaje» tras «Ajustar a la impresora») no lo ofrece ni falla, y un aviso ofrecido
 * antes de apagarlo no abre un panel ni corre nada. La paridad de los módulos reales detecta si le falta un enlace.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { moduleParityProblems } from '../../../core/modules/moduleParity';
import { MODULES } from '../../../core/modules/registry';
import type { ModuleManifest } from '../../../core/modules/moduleTypes';
import { t } from '../../../i18n';
import { setModuleEnabled } from '../../../store/modules/moduleActions';
import { MODULE_BEHAVIORS } from '../../../store/modules/moduleBehaviors';
import { reloadModulePreferences } from '../../../store/modules/moduleStore';
import { STORAGE_MODULES_KEY } from '../../../store/preferencesStorage';
import { RIGHT_PANEL_DEFAULT_WIDTH } from '../../../store/rightPanelPrefs';
import { useKuraStore } from '../../../store/useKuraStore';
import { fakeBox } from '../../../test/fakeObjects';
import { actionPaletteItems } from '../../actionPaletteItems';
import { CommandPalette } from '../../CommandPalette';
import { offerFitCheckAfterFit, openFitCheckFor } from '../../fitCheck/offerFitCheck';
import { RightInspector } from '../../RightInspector';
import { ActionGroupMenus } from '../../shell/ActionGroupMenus';
import { MenuSurface } from '../../viewport/contextMenu/MenuKit';
import { MODULE_COMPONENTS } from '../moduleComponents';

const ID = 'kura.fit-check';
const NAME = () => t('es', 'rediseno.action.fitCheck');

function seed(extra: Record<string, unknown> = {}) {
  useKuraStore.setState({
    language: 'es',
    objects: [fakeBox('a', 'A'), fakeBox('b', 'B')],
    selectedIds: [],
    groups: [],
    activeAction: null,
    activeTool: 'select',
    rightCollapsed: false,
    rightPanelWidth: RIGHT_PANEL_DEFAULT_WIDTH,
    busyOperation: null,
    commandPaletteOpen: false,
    toasts: [],
    fitCheck: null,
    fitCheckRunning: null,
    fitCheckHighlight: null,
    fitCheckStale: false,
    ...extra,
  } as never);
}

beforeEach(() => {
  localStorage.removeItem(STORAGE_MODULES_KEY);
  reloadModulePreferences();
  seed();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.removeItem(STORAGE_MODULES_KEY);
  reloadModulePreferences();
});

/** Abre el submenú «Analizar» del menú «Acciones» y devuelve sus ítems. */
function analyzeItems() {
  render(
    <MenuSurface x={10} y={10} label="Acciones">
      <ActionGroupMenus pick={(fn) => fn} />
    </MenuSurface>,
  );
  fireEvent.click(screen.getByRole('menuitem', { name: t('es', 'rediseno.actions.group.analyze') }));
  return screen.getAllByRole('menuitem').map((el) => ({ el, name: el.textContent ?? '' }));
}

describe('menú «Acciones»', () => {
  it('encendido: en «Analizar» tras «Detectar», con su icono y su tooltip', () => {
    const items = analyzeItems();
    const names = items.map((i) => i.name);
    const at = names.findIndex((n) => n.includes(NAME()));
    expect(at).toBeGreaterThan(0);
    expect(names[at - 1]).toContain(t('es', 'rediseno.action.detect'));
    const entry = items[at].el;
    expect(entry.getAttribute('title')).toBe(t('es', 'fitCheck.ui.openTip'));
    expect(entry.querySelector('svg')).not.toBeNull();
  });

  it('apagado: no está', () => {
    setModuleEnabled(ID, false);
    expect(analyzeItems().some((i) => i.name.includes(NAME()))).toBe(false);
  });
});

describe('paleta', () => {
  const search = (text: string) => {
    useKuraStore.setState({ commandPaletteOpen: true } as never);
    render(<CommandPalette />);
    fireEvent.change(screen.getByRole('combobox', { name: t('es', 'cmd.inputLabel') }), { target: { value: text } });
    return screen.queryAllByRole('option').map((o) => o.textContent ?? '');
  };

  it('encendido: «holgura» la encuentra con su nombre de siempre', () => {
    expect(search('holgura').some((o) => o.includes(NAME()))).toBe(true);
  });

  it('apagado: ni por su nombre ni por «holgura»; encendida de nuevo vuelve sin recargar', () => {
    setModuleEnabled(ID, false);
    const state = useKuraStore.getState();
    expect(actionPaletteItems('es', state, []).some((i) => i.id === 'action-fitCheck')).toBe(false);
    expect(search('encaje').some((o) => o.includes(NAME()))).toBe(false);
    setModuleEnabled(ID, true);
    expect(actionPaletteItems('es', useKuraStore.getState(), []).find((i) => i.id === 'action-fitCheck')?.keywords).toContain('holgura');
  });
});

describe('panel contextual', () => {
  it('abierto se cierra al apagar el módulo', () => {
    seed({ activeAction: 'fitCheck' });
    render(<RightInspector />);
    expect(screen.getByRole('heading', { name: t('es', 'fitCheck.ui.title') })).toBeTruthy();
    act(() => void setModuleEnabled(ID, false));
    expect(useKuraStore.getState().activeAction).toBeNull();
    expect(screen.queryByRole('heading', { name: t('es', 'fitCheck.ui.title') })).toBeNull();
  });
});

describe('quien lo ofrece: «Ver encaje» tras «Ajustar a la impresora»', () => {
  const reference = () => [{ ...fakeBox('a', 'A'), role: 'reference' }, fakeBox('b', 'B')] as never;

  it('encendido lo ofrece con su acción', () => {
    seed({ objects: reference() });
    expect(offerFitCheckAfterFit(['b'], 0, 0.8)).toBe(true);
    const toast = useKuraStore.getState().toasts.at(-1)!;
    expect(toast.action?.label).toBe(t('es', 'fitCheck.ui.afterFit.action'));
  });

  it('apagado no lo ofrece ni avisa nada', () => {
    seed({ objects: reference() });
    setModuleEnabled(ID, false);
    const errors = vi.spyOn(console, 'error');
    expect(offerFitCheckAfterFit(['b'], 0, 0.8)).toBe(false);
    expect(useKuraStore.getState().toasts).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it('un aviso ofrecido antes de apagarlo no abre el panel ni corre la comprobación', () => {
    seed({ objects: reference() });
    const checkFit = vi.fn(async () => null);
    useKuraStore.setState({ checkFit } as never);
    setModuleEnabled(ID, false);
    openFitCheckFor(['a', 'b']);
    expect(useKuraStore.getState().activeAction).toBeNull();
    expect(checkFit).not.toHaveBeenCalled();
    // Dice por qué, sin error: el módulo está apagado y dónde se enciende.
    const toast = useKuraStore.getState().toasts.at(-1)!;
    expect(toast.kind).toBe('info');
    expect(toast.text).toBe(t('es', 'bus.error.moduleDisabled', { module: t('es', 'fitCheck.ui.title') }));
  });
});

describe('paridad con los módulos reales', () => {
  it('quitar el panel o el icono de Comprobar encaje hace fallar la paridad', () => {
    const keys = <T,>(pick: (id: string) => Record<string, T> | undefined) =>
      Object.fromEntries(Object.keys(MODULE_COMPONENTS).map((id) => [id, Object.keys(pick(id) ?? {})]));
    const panels = keys((id) => MODULE_COMPONENTS[id as keyof typeof MODULE_COMPONENTS].panels);
    const actionIcons = keys((id) => MODULE_COMPONENTS[id as keyof typeof MODULE_COMPONENTS].actionIcons);
    const actions = keys((id) => MODULE_BEHAVIORS[id as keyof typeof MODULE_BEHAVIORS].actions);
    const all = MODULES as readonly ModuleManifest[];
    expect(moduleParityProblems(all, { panels, actionIcons, actions })).toEqual([]);
    expect(moduleParityProblems(all, { panels: { ...panels, [ID]: [] } })).toEqual([`${ID}: panels «fitCheck» declarado sin enlace`]);
    expect(moduleParityProblems(all, { actionIcons: { ...actionIcons, [ID]: [] } })).toEqual([`${ID}: actionIcons «fitCheck» declarado sin enlace`]);
    expect(moduleParityProblems(all, { actions: { ...actions, [ID]: [] } })).toEqual([`${ID}: actions «fitCheck» declarado sin enlace`]);
  });
});
