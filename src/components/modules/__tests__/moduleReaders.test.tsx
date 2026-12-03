/**
 * @file src/components/modules/__tests__/moduleReaders.test.tsx
 * @description Lectores del registro de módulos en la interfaz, con la Vista de corte (antes «Rayos X»): activo (por defecto) la barra de vista
 * muestra su botón con el mismo nombre y el deslizador al encenderlo, y la paleta su entrada con la tecla X; apagado
 * desaparecen y la vista se apaga. Ajustes tiene la pestaña «Módulos» con nombre, descripción, estado e interruptor
 * accesible, que guarda la preferencia. La ayuda de atajos lista la tecla X solo con el módulo activo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../../i18n';
import { setModuleEnabled } from '../../../store/modules/moduleActions';
import { reloadModulePreferences, useModuleStore } from '../../../store/modules/moduleStore';
import type { ModuleManifest } from '../../../core/modules/moduleTypes';
import { ModulesSettings } from '../../settings/ModulesSettings';
import { STORAGE_MODULES_KEY } from '../../../store/preferencesStorage';
import { useKuraStore } from '../../../store/useKuraStore';
import { CommandPalette } from '../../CommandPalette';
import { SettingsModal } from '../../dialogs/SettingsModal';
import { ShortcutsModal } from '../../dialogs/ShortcutsModal';
import { ViewBar } from '../../shell/ViewBar';

const ID = 'kura.section-view';
const xrayButton = () => screen.queryByRole('button', { name: t('es', 'viewport.section.toggle') });

beforeEach(() => {
  localStorage.removeItem(STORAGE_MODULES_KEY);
  reloadModulePreferences();
  useKuraStore.setState({ language: 'es', sectionPlane: { enabled: false, heightMm: 25 }, activeDialog: null, commandPaletteOpen: false } as never);
});
afterEach(() => {
  cleanup();
  localStorage.removeItem(STORAGE_MODULES_KEY);
  reloadModulePreferences();
});

describe('barra de vista', () => {
  it('con el módulo activo muestra Vista de corte (antes «Rayos X») en el mismo lugar y su deslizador al encenderlo', async () => {
    const user = userEvent.setup();
    render(<ViewBar />);
    const button = xrayButton()!;
    expect(button).not.toBeNull();
    expect(button.textContent).toContain('Vista de corte');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('data-help')).toBe('view.xray');
    await user.click(button);
    expect(useKuraStore.getState().sectionPlane.enabled).toBe(true);
    expect(screen.getByRole('slider', { name: t('es', 'viewport.section.height') })).toBeTruthy();
    expect(xrayButton()!.getAttribute('aria-pressed')).toBe('true');
  });

  it('al apagar el módulo desaparecen el botón y el deslizador, y la vista se apaga', () => {
    useKuraStore.getState().setSectionPlane({ enabled: true });
    render(<ViewBar />);
    expect(screen.queryByRole('slider', { name: t('es', 'viewport.section.height') })).not.toBeNull();
    act(() => void setModuleEnabled(ID, false));
    expect(xrayButton()).toBeNull();
    expect(screen.queryByRole('slider', { name: t('es', 'viewport.section.height') })).toBeNull();
    expect(useKuraStore.getState().sectionPlane.enabled).toBe(false);
    act(() => void setModuleEnabled(ID, true));
    expect(xrayButton()).not.toBeNull();
  });
});

describe('paleta de comandos', () => {
  const search = async (text: string) => {
    useKuraStore.setState({ commandPaletteOpen: true } as never);
    render(<CommandPalette />);
    const user = userEvent.setup();
    await user.type(screen.getByRole('combobox', { name: t('es', 'cmd.inputLabel') }), text);
    return screen.queryAllByRole('option').map((o) => o.textContent ?? '');
  };

  it('con el módulo activo tiene «Alternar vista de corte» con la tecla X (también la encuentra «rayos»), y la ejecuta', async () => {
    const options = await search('rayos');
    const entry = options.find((o) => o.includes(t('es', 'cmd.view.xray')));
    expect(entry).toBeDefined();
    expect(entry).toContain('X');
    await userEvent.setup().keyboard('{Enter}');
    expect(useKuraStore.getState().sectionPlane.enabled).toBe(true);
  });

  it('con el módulo apagado la entrada no aparece', async () => {
    setModuleEnabled(ID, false);
    const options = await search('rayos');
    expect(options.some((o) => o.includes(t('es', 'cmd.view.xray')))).toBe(false);
  });
});

describe('Ajustes › Módulos', () => {
  it('muestra el módulo con nombre, descripción, estado e interruptor que guarda la preferencia', async () => {
    const user = userEvent.setup();
    render(<SettingsModal open onClose={() => undefined} />);
    await user.click(screen.getByRole('tab', { name: t('es', 'dialog.settings.tab.modules') }));
    const panel = screen.getByRole('tabpanel');
    const toggle = within(panel).getByRole('switch', { name: 'Vista de corte' });
    expect((toggle as HTMLInputElement).checked).toBe(true);
    expect(within(panel).getByText(t('es', 'modules.sectionView.description'))).toBeTruthy();
    // Hay más de un módulo: el estado se busca en la fila de este.
    const row = toggle.closest('li') as HTMLElement;
    expect(within(row).getByText(t('es', 'modules.settings.on'))).toBeTruthy();
    expect(within(row).queryByText(t('es', 'modules.settings.experimental'))).toBeNull();
    // Dividir por zonas es experimental: nace apagado y lo dice en su fila.
    const zones = within(panel).getByRole('switch', { name: t('es', 'modules.splitZones.name') });
    expect((zones as HTMLInputElement).checked).toBe(false);
    expect(within(zones.closest('li') as HTMLElement).getByText(t('es', 'modules.settings.experimental'))).toBeTruthy();
    await user.click(toggle);
    expect((toggle as HTMLInputElement).checked).toBe(false);
    expect(within(row).getByText(t('es', 'modules.settings.off'))).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(STORAGE_MODULES_KEY)!)).toEqual({ [ID]: false });
  });
});

describe('ayuda de atajos', () => {
  const xrayHelp = () => screen.queryByText(t('es', 'dialog.shortcuts.toggleXray'));

  it('lista la tecla X con el módulo activo', () => {
    render(<ShortcutsModal open onClose={() => undefined} />);
    expect(xrayHelp()).not.toBeNull();
  });

  it('no la lista con el módulo apagado', () => {
    setModuleEnabled(ID, false);
    render(<ShortcutsModal open onClose={() => undefined} />);
    expect(xrayHelp()).toBeNull();
  });
});

describe('Ajustes › Módulos con dependencias', () => {
  it('un módulo que necesita otro apagado no se puede encender y lo dice', () => {
    const base = { description: 'modules.sectionView.description', version: '1.0.0', status: 'stable', defaultEnabled: true, contributes: {} } as const;
    const modules: ModuleManifest[] = [
      { ...base, id: 'test.a', name: 'rediseno.view.xray' },
      { ...base, id: 'test.b', name: 'dialog.settings.tab.modules', requires: ['test.a'] },
    ];
    useModuleStore.setState({ requested: ['test.a'], disabled: new Set(['test.a', 'test.b']) });
    render(<ModulesSettings modules={modules} />);
    const dependent = screen.getByRole('switch', { name: t('es', 'dialog.settings.tab.modules') }) as HTMLInputElement;
    expect(dependent.checked).toBe(false);
    expect(dependent.disabled).toBe(true);
    expect(screen.getByText(new RegExp(t('es', 'modules.settings.blockedBy', { list: 'Vista de corte' })))).toBeTruthy();
    // El módulo del que depende sí se puede encender.
    expect((screen.getByRole('switch', { name: 'Vista de corte' }) as HTMLInputElement).disabled).toBe(false);
  });
});
