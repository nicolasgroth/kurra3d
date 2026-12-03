/**
 * @file src/store/modules/__tests__/fitCheckModule.test.ts
 * @description Módulo «Comprobar encaje» (`kura.fit-check`) en el store y el bus: encendido (por defecto) `check_fit`
 * responde como siempre y la acción está en «Analizar» tras «Detectar»; apagado `check_fit` responde
 * `module-disabled` con un mensaje traducido que nombra el módulo (los demás comandos siguen), la acción sale del menú,
 * su panel abierto se cierra y una comprobación en curso se cancela; volver a encenderlo la devuelve sin recargar. La
 * preferencia se guarda solo como diferencia en `kura3d-modules` y nunca entra al `.kura`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeProject, encodeProject } from '../../../project/projectCodec';
import type { KuraCommandRequest } from '../../../types/kura';
import { actionAvailability, actionGroupsFor, actionHasPanel, SCENE_PANEL_ACTIONS } from '../../actionsCatalog';
import type { CommandBusResponse } from '../../commandBus';
import { STORAGE_MODULES_KEY } from '../../preferencesStorage';
import { captureProject } from '../../useKuraStore';
import { addBox, resetStore, store } from '../../__tests__/storeTestUtils';
import { setModuleEnabled } from '../moduleActions';
import { disabledModules, isModuleActionEnabled, isModuleEnabled, reloadModulePreferences } from '../moduleStore';

const ID = 'kura.fit-check';

const run = (command: string, params: Record<string, unknown>, source: 'ui' | 'mcp' | 'ai' = 'mcp') =>
  store().executeCommand({ id: `t_${command}`, command: command as KuraCommandRequest['command'], params }, source) as Promise<CommandBusResponse>;

const analyze = () => actionGroupsFor(disabledModules()).find((g) => g.id === 'analyze')!.items;

/** Rutas del documento que nombran el módulo o la clave de la preferencia (recorre el documento decodificado). */
function moduleStateIn(value: unknown, path = ''): string[] {
  if (ArrayBuffer.isView(value) || value === null || typeof value !== 'object') {
    return typeof value === 'string' && (value === ID || value.includes(STORAGE_MODULES_KEY)) ? [path] : [];
  }
  return Object.entries(value).flatMap(([key, child]) => {
    const here = path ? `${path}.${key}` : key;
    return [...(/module/i.test(key) || key === ID ? [here] : []), ...moduleStateIn(child, here)];
  });
}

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

describe('encendido (por defecto): lo mismo que antes', () => {
  it('check_fit informa el choque y la acción está en «Analizar» tras «Detectar», con panel de escena', async () => {
    expect(isModuleEnabled(ID)).toBe(true);
    const a = await addBox(10, [0, 0, 0]);
    const b = await addBox(10, [8, 0, 0]);
    const res = await run('check_fit', { ids: [a.id, b.id] });
    expect(res.ok, res.error).toBe(true);
    expect(res.result).toMatchObject({ dryRun: true, summary: { evaluatedPairs: 1, interferes: 1 } });
    expect(analyze()).toEqual(['validate', 'detect', 'fitCheck']);
    expect(actionHasPanel('fitCheck')).toBe(true);
    expect(SCENE_PANEL_ACTIONS.has('fitCheck')).toBe(true);
    expect(actionAvailability(store(), 'fitCheck')).toEqual({ enabled: true });
    // Lectura: no se bloquea mientras corre otra operación.
    expect(actionAvailability({ ...store(), busyOperation: 'hollow' }, 'fitCheck')).toEqual({ enabled: true });
  });
});

describe('apagado', () => {
  it('check_fit responde module-disabled con un mensaje que nombra el módulo, sin calcular; los demás siguen', async () => {
    const a = await addBox(10, [0, 0, 0]);
    const b = await addBox(10, [8, 0, 0]);
    setModuleEnabled(ID, false);
    const res = await run('check_fit', { ids: [a.id, b.id] });
    expect(res).toMatchObject({ ok: false, errorCode: 'module-disabled' });
    expect(res.error).toContain('«Comprobar encaje»');
    expect(res.error).toContain('Ajustes › Módulos');
    expect(store().fitCheck).toBeNull();
    expect(store().fitCheckRunning).toBeNull();
    expect((await run('get_scene_state', {})).ok).toBe(true);
    store().setLanguage('en');
    const ui = await run('check_fit', {}, 'ui');
    expect(ui.errorCode).toBe('module-disabled');
    expect(ui.error).toContain('“Check fit”');
  });

  it('la acción sale de «Analizar» y vuelve al mismo lugar al encenderlo, sin recargar', () => {
    setModuleEnabled(ID, false);
    expect(analyze()).toEqual(['validate', 'detect']);
    expect(isModuleActionEnabled('fitCheck')).toBe(false);
    // Las acciones del núcleo no dependen de ningún módulo.
    expect(isModuleActionEnabled('detect')).toBe(true);
    setModuleEnabled(ID, true);
    expect(analyze()).toEqual(['validate', 'detect', 'fitCheck']);
    expect(isModuleActionEnabled('fitCheck')).toBe(true);
  });

  it('si su panel estaba abierto se cierra; otro panel abierto no se toca', () => {
    store().setActiveAction('fitCheck');
    setModuleEnabled(ID, false);
    expect(store().activeAction).toBeNull();
    setModuleEnabled(ID, true);
    store().setActiveAction('detect');
    setModuleEnabled(ID, false);
    expect(store().activeAction).toBe('detect');
  });

  it('cancela una comprobación en curso y borra el resaltado', async () => {
    await addBox(10, [0, 0, 0]);
    await addBox(10, [8, 0, 0]);
    const pending = store().checkFit();
    setModuleEnabled(ID, false);
    expect(store().fitCheckRunning).toBeNull();
    expect(await pending).toBeNull();
    expect(store().fitCheck).toBeNull();
    expect(store().fitCheckHighlight).toBeNull();
  });
});

describe('preferencia', () => {
  it('se guarda solo como diferencia en kura3d-modules y encender la borra', () => {
    setModuleEnabled(ID, false);
    expect(JSON.parse(localStorage.getItem(STORAGE_MODULES_KEY)!)).toEqual({ [ID]: false });
    reloadModulePreferences();
    expect(isModuleEnabled(ID)).toBe(false);
    setModuleEnabled(ID, true);
    expect(localStorage.getItem(STORAGE_MODULES_KEY)).toBeNull();
  });

  it('no entra al .kura, ni al guardar ni al abrir', async () => {
    await addBox(10);
    setModuleEnabled(ID, false);
    const saved = captureProject(store());
    expect(moduleStateIn(saved)).toEqual([]);
    expect(moduleStateIn(decodeProject(encodeProject(saved)))).toEqual([]);
    // Control: la búsqueda sí encuentra el estado si alguien lo agregara.
    expect(moduleStateIn({ ...saved, extra: { [ID]: false } })).toEqual([`extra.${ID}`]);
  });
});
