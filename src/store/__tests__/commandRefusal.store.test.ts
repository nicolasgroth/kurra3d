/**
 * @file src/store/__tests__/commandRefusal.store.test.ts
 * @description Un comando que no hizo nada responde el motivo que registró su acción: ni el aviso de otra cosa que pasó
 * mientras corría, ni un código que dependa del idioma. Si la acción calla, el error genérico.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EngineCancelledError, type EngineClient } from '../../core/operations/engineClient';
import { t } from '../../i18n';
import type { KuraCommandRequest, LanguageCode } from '../../types/kura';
import type { CommandBusResponse } from '../commandBus';
import { setStoreEngineClient } from '../storeContext';
import { useKuraStore } from '../useKuraStore';
import { addBox, resetStore, store } from './storeTestUtils';

const run = (command: string, params: Record<string, unknown> = {}) =>
  store().executeCommand({ id: `r_${command}`, command: command as KuraCommandRequest['command'], params }, 'mcp') as Promise<CommandBusResponse>;

const generic = (command: string) => ({ ok: false, errorCode: 'failed', error: t('es', 'bus.error.failed', { command }) });

/** Corre `create_primitive` con una acción que calla y, mientras tanto, `meanwhile`. */
async function silentCommand(meanwhile: () => unknown) {
  const original = store().createPrimitive;
  useKuraStore.setState({
    createPrimitive: async () => {
      await meanwhile();
      return null;
    },
  });
  try {
    return await run('create_primitive', { type: 'box' });
  } finally {
    useKuraStore.setState({ createPrimitive: original });
  }
}

/** Motor cuya primera tarea termina cancelada, como al pulsar Cancelar. */
const cancelledEngine = (): EngineClient => ({
  run: () => ({ promise: Promise.reject(new EngineCancelledError()), cancel: () => {} }),
}) as unknown as EngineClient;

beforeEach(() => resetStore());
afterEach(() => setStoreEngineClient(null));

describe('el aviso de otra cosa no es el motivo del comando', () => {
  it.each(['info', 'warning', 'error'] as const)('un aviso ajeno (%s) mientras corre: error genérico', async (kind) => {
    const res = await silentCommand(() => store().addToast('modelo.stl: el archivo está dañado', kind));
    expect(res).toMatchObject(generic('create_primitive'));
  });

  it('una importación que termina con error mientras corre: error genérico', async () => {
    const res = await silentCommand(() =>
      store().importModelFiles([{ name: 'roto.stl', read: async () => new TextEncoder().encode('no es un STL').buffer as ArrayBuffer }]));
    expect(store().toastHistory.at(-1)?.text).toContain('roto.stl');
    expect(res).toMatchObject(generic('create_primitive'));
  });

  it('lo que el usuario intenta y se le rechaza mientras corre: error genérico', async () => {
    const box = await addBox(20);
    store().updateObjectMeta(box.id, { locked: true });
    const res = await silentCommand(async () => {
      expect(store().groupObjects([box.id])).toBeNull();
      expect(await store().repairObjectMesh(box.id)).toBeNull();
      expect(store().toastHistory.at(-1)?.text).toBe(t('es', 'store.error.locked'));
    });
    expect(res).toMatchObject(generic('create_primitive'));
  });
});

describe('el motivo de la propia acción, con su código en cualquier idioma', () => {
  const locked = async () => {
    const [a, b] = [await addBox(20), await addBox(20, [60, 0, 0])];
    const group = store().groupObjects([a.id, b.id])!;
    store().setGroupFlag(group.id, 'locked', true);
    return run('ungroup', { groupId: group.id });
  };
  const apart = async () => {
    const [near, far] = [await addBox(20), await addBox(20, [200, 0, 0])];
    return run('boolean_operation', { operation: 'subtract', targetId: near.id, toolIds: [far.id] });
  };
  const unpainted = async () => run('split_by_color', { id: (await addBox(20)).id });
  const cancelled = async () => {
    const box = await addBox(20);
    setStoreEngineClient(cancelledEngine());
    return run('hollow_object', { id: box.id, wallThickness: 2 });
  };
  const analysisCancelled = async () => {
    const box = await addBox(20);
    setStoreEngineClient(cancelledEngine());
    return run('fit_to_bed', { ids: [box.id], dryRun: true });
  };
  const readCancelled = (command: Parameters<typeof run>[0], params: Record<string, unknown> = {}) => async () => {
    const box = await addBox(20);
    setStoreEngineClient(cancelledEngine());
    return run(command, { id: box.id, ...params });
  };
  // La escena se ocupa entre los dos pasos del comando (detectar y extraer).
  const busy = async () => {
    const box = await addBox(20);
    const original = store().detectObjectStructures;
    useKuraStore.setState({
      detectObjectStructures: async (id, angle) => {
        const found = await original(id, angle);
        useKuraStore.setState({ busyOperation: 'otra' });
        return found;
      },
    });
    try {
      return await run('extract_structure', { objectId: box.id, regionIndex: 0 });
    } finally {
      useKuraStore.setState({ busyOperation: null, detectObjectStructures: original });
    }
  };

  it('desagrupar: un grupo que no existe es `not-found`; una selección sin grupo, el motivo de siempre', async () => {
    const box = await addBox(20);
    expect(await run('ungroup', { groupId: 'nada' })).toMatchObject({ ok: false, errorCode: 'not-found', error: t('es', 'bus.error.assemblyNotFound', { id: 'nada' }) });
    store().selectObject(box.id);
    expect(await run('ungroup', {})).toMatchObject({ ok: false, errorCode: 'precondition', error: t('es', 'groups.toast.noGroup') });
  });

  it.each([
    ['grupo bloqueado', locked, 'locked', 'groups.toast.lockedUngroup'],
    ['piezas que no se tocan', apart, 'BOOLEAN_NO_EFFECT', 'toast.booleanNoContact'],
    ['pieza sin pintar', unpainted, 'precondition', 'genUi.splitColors.none'],
    ['escena ocupada', busy, 'busy', 'store.error.busy'],
    ['operación cancelada', cancelled, 'cancelled', 'store.operationCancelled'],
    ['análisis cancelado', analysisCancelled, 'cancelled', 'store.operationCancelled'],
    ['simplificar en seco cancelado', readCancelled('simplify_mesh', { targetTriangles: 100, dryRun: true }), 'cancelled', 'store.operationCancelled'],
    ['informe de imprimibilidad cancelado', readCancelled('analyze_printability'), 'cancelled', 'store.operationCancelled'],
    ['diagnóstico cancelado', readCancelled('diagnose_mesh'), 'cancelled', 'store.operationCancelled'],
  ] as const)('%s', async (_name, act, code, key) => {
    for (const language of ['es', 'en', 'de'] satisfies LanguageCode[]) {
      setStoreEngineClient(null);
      await resetStore(language);
      expect(await act()).toMatchObject({ ok: false, errorCode: code, error: t(language, key) });
    }
  });
});
