/**
 * @file src/store/modules/__tests__/sectionViewModule.test.ts
 * @description Módulo Vista de corte (`kura.section-view`, antes «Rayos X») en el store y el bus: `set_section_view` hace lo mismo que el
 * botón y el deslizador y valida su rango; apagado responde `module-disabled` nombrando el módulo y los demás comandos
 * siguen; apagarlo apaga la vista; el estado se guarda como preferencia (solo diferencias, tolera basura), sobrevive a
 * recargar, no entra al `.kura`, y abrir un proyecto con la vista guardada activa no la enciende ni cambia el
 * interruptor; «Ver interior» de Ahuecar funciona con el módulo apagado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeProject, encodeProject } from '../../../project/projectCodec';
import type { KuraCommandRequest } from '../../../types/kura';
import type { CommandBusResponse } from '../../commandBus';
import { STORAGE_MODULES_KEY } from '../../preferencesStorage';
import { captureProject, useKuraStore } from '../../useKuraStore';
import { addBox, resetStore, store } from '../../__tests__/storeTestUtils';
import { setModuleEnabled } from '../moduleActions';
import { followOtherTabs, isModuleEnabled, loadRequestedDisabled, reloadModulePreferences, setRequestedModule } from '../moduleStore';

const ID = 'kura.section-view';

/**
 * Rutas del documento con estado de módulos: claves de módulos (`modules`, `disabledModules`…) o valores con un id
 * del registro o la clave de la preferencia. Recorre el documento decodificado (no los bytes comprimidos).
 */
function moduleStateIn(value: unknown, path = ''): string[] {
  if (ArrayBuffer.isView(value) || value === null || typeof value !== 'object') {
    return typeof value === 'string' && (value === ID || value.includes('kura3d-modules')) ? [path] : [];
  }
  return Object.entries(value).flatMap(([key, child]) => {
    const here = path ? `${path}.${key}` : key;
    const own = /module/i.test(key) || key === ID ? [here] : [];
    return [...own, ...moduleStateIn(child, here)];
  });
}
const run = (command: string, params: Record<string, unknown>, source: 'ui' | 'mcp' | 'ai' = 'mcp') =>
  store().executeCommand({ id: `t_${command}`, command: command as KuraCommandRequest['command'], params }, source) as Promise<CommandBusResponse>;

/** `localStorage` en memoria (el entorno de pruebas del motor es Node). */
const memory = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k),
});

beforeEach(async () => {
  localStorage.removeItem(STORAGE_MODULES_KEY);
  reloadModulePreferences();
  await resetStore();
});
afterEach(() => {
  localStorage.removeItem(STORAGE_MODULES_KEY);
  reloadModulePreferences();
});

describe('set_section_view (módulo activo, por defecto)', () => {
  it('enciende, mueve y apaga la vista como el botón y el deslizador', async () => {
    expect(isModuleEnabled(ID)).toBe(true);
    const on = await run('set_section_view', { enabled: true, heightMm: 12.5 });
    expect(on).toMatchObject({ ok: true, result: { enabled: true, heightMm: 12.5 } });
    expect(store().sectionPlane).toEqual({ enabled: true, heightMm: 12.5 });
    await run('set_section_view', { heightMm: 30 });
    expect(store().sectionPlane).toEqual({ enabled: true, heightMm: 30 });
    await run('set_section_view', { enabled: false });
    expect(store().sectionPlane.enabled).toBe(false);
    // Solo vista: no deja pasos para deshacer.
    expect(store().past).toHaveLength(0);
  });

  it('rechaza parámetros vacíos, desconocidos, de otro tipo o fuera de rango', async () => {
    const before = { ...store().sectionPlane };
    for (const params of [{}, { height: 3 }, { enabled: 'si' }, { heightMm: -1 }, { heightMm: 1e9 }, { heightMm: Number.NaN }]) {
      const res = await run('set_section_view', params);
      expect(res.ok, JSON.stringify(params)).toBe(false);
      expect(res.errorCode).toBe('invalid-params');
    }
    expect(store().sectionPlane).toEqual(before);
  });

  it('no cambia la geometría: no se bloquea durante una operación', async () => {
    useKuraStore.setState({ busyOperation: 'hollow' });
    expect((await run('set_section_view', { enabled: true })).ok).toBe(true);
    useKuraStore.setState({ busyOperation: null });
  });
});

describe('módulo apagado', () => {
  it('set_section_view responde module-disabled con un mensaje que nombra el módulo; los demás comandos siguen', async () => {
    setModuleEnabled(ID, false);
    const res = await run('set_section_view', { enabled: true });
    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe('module-disabled');
    expect(res.error).toContain('«Vista de corte»');
    expect(res.error).toContain('Ajustes › Módulos');
    expect(store().sectionPlane.enabled).toBe(false);
    expect((await run('get_scene_state', {})).ok).toBe(true);
    // Desde cualquier origen, y con el texto en el idioma activo.
    store().setLanguage('en');
    const ui = await run('set_section_view', { enabled: true }, 'ui');
    expect(ui.error).toContain('“Section view”');
  });

  it('apagarlo con la vista activa la apaga; encenderlo no la vuelve a encender', () => {
    store().setSectionPlane({ enabled: true, heightMm: 18 });
    setModuleEnabled(ID, false);
    expect(store().sectionPlane).toEqual({ enabled: false, heightMm: 18 });
    setModuleEnabled(ID, true);
    expect(store().sectionPlane.enabled).toBe(false);
  });

  it('«Ver interior» de Ahuecar funciona con el módulo apagado y se puede salir', async () => {
    const box = await addBox(20);
    setModuleEnabled(ID, false);
    store().showInteriorSection(box.id);
    expect(store().sectionPlane.enabled).toBe(true);
    expect(store().temporarySectionView?.objectId).toBe(box.id);
    store().exitInteriorSection();
    expect(store().sectionPlane.enabled).toBe(false);
  });
});

describe('preferencia (criterio 6)', () => {
  it('guarda solo las diferencias con el valor por defecto y sobrevive a recargar', () => {
    setRequestedModule(ID, false);
    expect(JSON.parse(localStorage.getItem(STORAGE_MODULES_KEY)!)).toEqual({ [ID]: false });
    reloadModulePreferences();
    expect(isModuleEnabled(ID)).toBe(false);
    setRequestedModule(ID, true);
    expect(localStorage.getItem(STORAGE_MODULES_KEY)).toBeNull();
    reloadModulePreferences();
    expect(isModuleEnabled(ID)).toBe(true);
  });

  it('un cambio hecho en otra pestaña llega por el evento storage y apaga la vista', () => {
    const otherTab = new EventTarget();
    followOtherTabs(otherTab as unknown as Window);
    store().setSectionPlane({ enabled: true });
    localStorage.setItem(STORAGE_MODULES_KEY, JSON.stringify({ [ID]: false }));
    otherTab.dispatchEvent(Object.assign(new Event('storage'), { key: STORAGE_MODULES_KEY }));
    expect(isModuleEnabled(ID)).toBe(false);
    expect(store().sectionPlane.enabled).toBe(false);
    localStorage.removeItem(STORAGE_MODULES_KEY);
    otherTab.dispatchEvent(Object.assign(new Event('storage'), { key: null }));
    expect(isModuleEnabled(ID)).toBe(true);
  });

  it('ignora una clave corrupta o con valores desconocidos sin romper', () => {
    for (const raw of ['{no es json', '[]', 'null', '"x"', JSON.stringify({ [ID]: 'off', 'kura.otro': false, __proto__: { [ID]: false } })]) {
      localStorage.setItem(STORAGE_MODULES_KEY, raw);
      expect(loadRequestedDisabled(), raw).toEqual([]);
    }
  });

  it('no aparece en el .kura: ni en lo que se guarda ni en lo que se abre; y la comprobación detecta una fuga', async () => {
    await addBox(10);
    setModuleEnabled(ID, false);
    const saved = captureProject(store());
    expect(moduleStateIn(saved)).toEqual([]);
    expect(moduleStateIn(decodeProject(encodeProject(saved)))).toEqual([]);
    // Control: si alguien agregara el estado de los módulos al proyecto, la comprobación lo encuentra.
    expect(moduleStateIn({ ...saved, modules: { [ID]: false } })).toEqual(['modules', `modules.${ID}`]);
    expect(moduleStateIn({ ...saved, view: { disabledModules: [ID] } })).toEqual(['view.disabledModules', 'view.disabledModules.0']);
  });

  it('abrir un proyecto con la vista activa no la enciende ni cambia el interruptor', async () => {
    await addBox(10);
    setModuleEnabled(ID, false);
    const document = { ...captureProject(store()), sectionPlane: { enabled: true, heightMm: 7 } };
    const bytes = encodeProject(document);
    const opened = await store().openProject(async () => ({ name: 'Con vista.kura', bytes }));
    expect(opened).toBe(true);
    expect(store().sectionPlane).toEqual({ enabled: false, heightMm: 7 });
    expect(isModuleEnabled(ID)).toBe(false);
    expect(JSON.parse(localStorage.getItem(STORAGE_MODULES_KEY)!)).toEqual({ [ID]: false });
  });
});
