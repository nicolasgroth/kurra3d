/**
 * @file src/store/__tests__/cancelFamilies.store.test.ts
 * @description «Cancelar cancela» por familia de operaciones del inventario del lote J: con un motor de prueba cuyas
 * tareas quedan pendientes, Cancelar (`cancelBusyOperation`, lo que llaman el botón y Esc del cuadro) termina la tarea
 * en duro, cierra el cuadro, dice «Operación cancelada» (también los análisis cuando se cancelan desde el cuadro, no
 * cuando su panel los reemplaza), deja escena, selección e historial idénticos, no deja tarea viva y la operación
 * siguiente vuelve a tomar el cuadro, también relanzada en el mismo turno. Un tramo con Cancelar apagado no se corta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EngineCancelledError, type EngineClient } from '../../core/operations/engineClient';
import { t } from '../../i18n';
import { SMOOTH_UI_DEFAULTS } from '../smoothParams';
import { setStoreEngineClient } from '../storeContext';
import { addBox, resetStore, store } from './storeTestUtils';
import { useKuraStore } from '../useKuraStore';

interface HeldJob {
  task: string;
  cancelled: 'soft' | 'hard' | null;
  reject: (error: unknown) => void;
}

/** Motor de prueba: cada tarea avisa `compute` y queda pendiente; cancelar la rechaza como lo hace el cliente real. */
function heldClient(jobs: HeldJob[]): EngineClient {
  return {
    run: ((_ctx: unknown, task: string, _args: unknown, onProgress?: (phase: string) => void) => {
      const held: HeldJob = { task, cancelled: null, reject: () => undefined };
      const promise = new Promise<never>((_resolve, reject) => {
        held.reject = reject;
      });
      promise.catch(() => undefined);
      jobs.push(held);
      onProgress?.('compute');
      return {
        id: jobs.length, inWorker: true, promise,
        cancel: (mode: 'soft' | 'hard' = 'soft') => {
          held.cancelled = mode;
          held.reject(new EngineCancelledError());
        },
      };
    }) as EngineClient['run'],
    dispose: () => undefined,
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));
const snapshot = () => {
  const s = store();
  return { objects: s.objects, selectedIds: s.selectedIds, past: s.past, future: s.future };
};
const lastToast = () => store().toasts.at(-1)?.text;
const CANCELLED = () => t('es', 'store.operationCancelled');

let jobs: HeldJob[];
let boxId: string;

async function waitForJob(count: number) {
  for (let i = 0; i < 50 && jobs.length < count; i++) await tick();
  expect(jobs.length).toBe(count);
  return jobs[count - 1];
}

beforeEach(async () => {
  await resetStore('es');
  boxId = (await addBox(20)).id;
  useKuraStore.setState({ selectedIds: [boxId], past: [], future: [], toasts: [] });
  jobs = [];
  setStoreEngineClient(heldClient(jobs));
});

afterEach(() => {
  jobs.forEach((j) => j.reject(new EngineCancelledError()));
  setStoreEngineClient(null);
});

type Run = () => Promise<unknown>;

/** Operaciones que bloquean la escena (`runExclusive` + `runEngine`). */
const BLOCKING: [name: string, busy: string, run: Run][] = [
  ['Ahuecar', 'hollow', () => store().hollowObject(boxId, { enabled: true, wallThickness: 2 })],
  ['Reparar', 'repair', () => store().repairObjectMesh(boxId)],
  ['Suavizar', 'smooth', () => store().applySmooth(boxId, SMOOTH_UI_DEFAULTS)],
  ['Orientar (aplicar)', 'orient', () => store().applyOrientQuaternion(boxId, [0, 0, 0.7071068, 0.7071068], true)],
  ['Ajustar a la impresora (aplicar)', 'fit_to_bed', () => store().applyFitToBed([boxId], 'scale')],
  ['Corte por plano', 'plane_cut', () => store().planeCutObject(boxId, { axis: 'x', offset: 0, connectorType: 'none' } as never)],
  ['Detectar estructuras', 'detect_structures', () => store().detectObjectStructures(boxId)],
  ['Separar piezas', 'split_parts', () => store().splitDisconnectedObject(boxId)],
];

describe('cancelar una operación que bloquea', () => {
  for (const [label, busy, run] of BLOCKING) {
    it(`${label}: el cuadro se cierra, escena e historial iguales, sin tarea viva y la siguiente corre`, async () => {
      const before = snapshot();
      const pending = run();
      const job = await waitForJob(1);
      expect(store().busyOperation).toBe(busy);
      expect(store().busyProgress).toMatchObject({ name: busy, cancellable: true });
      expect(store().cancelBusyOperation()).toBe(true);
      await pending;
      expect(job.cancelled).toBe('hard');
      expect(store().busyOperation).toBeNull();
      expect(store().busyProgress).toBeNull();
      expect(lastToast()).toBe(CANCELLED());
      expect(store().lastOperationError).toBeNull();
      expect(snapshot()).toEqual(before);
      // Nada cancelable colgado, y la siguiente toma el cuadro.
      expect(store().cancelBusyOperation()).toBe(false);
      const next = run();
      await waitForJob(2);
      expect(store().busyOperation).toBe(busy);
      store().cancelBusyOperation();
      await next;
      expect(snapshot()).toEqual(before);
    });

    it(`${label}: cancelar y relanzar en el mismo turno corre la nueva (no se descarta en silencio)`, async () => {
      const first = run();
      await waitForJob(1);
      expect(store().cancelBusyOperation()).toBe(true);
      const again = run();
      await waitForJob(2);
      expect(store().busyOperation).toBe(busy);
      expect(store().toasts.map((x) => x.text)).not.toContain(t('es', 'store.error.busy'));
      store().cancelBusyOperation();
      await Promise.all([first, again]);
      expect(store().busyOperation).toBeNull();
    });
  }
});

/** Análisis que no bloquean la escena: se ven en `backgroundProgress` y Cancelar es la cancelación de su panel. */
const BACKGROUND: [name: string, shown: string, run: Run, idle: () => boolean][] = [
  ['Comprobar encaje', 'fit_check', () => store().checkFit({ ids: [boxId] }), () => store().fitCheckRunning === null],
  ['Orientar (análisis)', 'orient_analyze', () => store().analyzeOrient(boxId), () => store().orientRunning === false],
  ['Ajustar a la impresora (análisis)', 'fit_to_bed_analyze', () => store().analyzeFitToBed([boxId]), () => true],
  ['Exportar', 'export', () => store().exportModel({ format: 'stl', scope: 'scene' }), () => true],
];

describe('cancelar un análisis que no bloquea', () => {
  for (const [label, shown, run, idle] of BACKGROUND) {
    it(`${label}: se ve en el cuadro común sin tomar la escena y Cancelar lo termina`, async () => {
      const before = snapshot();
      const pending = run();
      const job = await waitForJob(1);
      expect(store().busyOperation).toBeNull();
      expect(store().backgroundProgress).toMatchObject({ name: shown, cancellable: true });
      expect(store().cancelBusyOperation()).toBe(true);
      const result = await pending;
      expect(result === null || result === false).toBe(true);
      expect(job.cancelled).toBe('hard');
      expect(store().backgroundProgress).toBeNull();
      expect(lastToast()).toBe(CANCELLED());
      expect(idle()).toBe(true);
      expect(store().lastOperationError).toBeNull();
      expect(snapshot()).toEqual(before);
      expect(store().cancelBusyOperation()).toBe(false);
      const next = run();
      await waitForJob(2);
      expect(store().backgroundProgress?.name).toBe(shown);
      store().cancelBusyOperation();
      await next;
    });
  }

  it('los análisis tienen fase en palabras desde que aparecen', async () => {
    const fit = store().analyzeFitToBed([boxId]);
    await waitForJob(1);
    expect(store().backgroundProgress?.phase).toBe('fit:measure');
    store().cancelBusyOperation();
    await fit;
    const orient = store().analyzeOrient(boxId);
    await waitForJob(2);
    expect(store().backgroundProgress?.phase).toBe('orient:candidates');
    store().cancelBusyOperation();
    await orient;
  });

  it('si el panel cancela por su cuenta (cerrar, reemplazar) no hay aviso', async () => {
    const pending = store().checkFit({ ids: [boxId] });
    await waitForJob(1);
    store().cancelFitCheck();
    await pending;
    expect(store().backgroundProgress).toBeNull();
    expect(store().toasts).toEqual([]);
  });

  it('«Operación cancelada» sale aunque el usuario la haya cerrado antes o haya otro aviso a la vista', async () => {
    const first = store().analyzeOrient(boxId);
    await waitForJob(1);
    store().cancelBusyOperation();
    await first;
    store().dismissToast(store().toasts[0].id);
    store().addToast('Pieza fuera de la cama', 'warning');
    const second = store().analyzeOrient(boxId);
    await waitForJob(2);
    store().cancelBusyOperation();
    await second;
    expect(lastToast()).toBe(CANCELLED());
  });

  it('un tramo con Cancelar apagado no se corta, ni siquiera el análisis de atrás', async () => {
    const analysis = store().analyzeOrient(boxId);
    const job = await waitForJob(1);
    useKuraStore.setState({ busyProgress: { name: 'project_save', phase: 'save:write', startedAt: 0, cancellable: false, cancelBlocked: 'progress.blocked.write' } });
    expect(store().cancelBusyOperation()).toBe(false);
    expect(job.cancelled).toBeNull();
    useKuraStore.setState({ busyProgress: null });
    store().cancelBusyOperation();
    await analysis;
  });

  it('Exportar avisa «Operación cancelada» y no escribe nada', async () => {
    const pending = store().exportModel({ format: 'stl', scope: 'scene' });
    await waitForJob(1);
    store().cancelBusyOperation();
    expect(await pending).toBe(false);
    expect(lastToast()).toBe(CANCELLED());
  });

  it('una operación que bloquea manda sobre el análisis: Cancelar corta la operación, no el análisis', async () => {
    const analysis = store().analyzeOrient(boxId);
    const analysisJob = await waitForJob(1);
    const op = store().hollowObject(boxId, { enabled: true, wallThickness: 2 });
    const opJob = await waitForJob(2);
    expect(store().cancelBusyOperation()).toBe(true);
    await op;
    expect(opJob.cancelled).toBe('hard');
    expect(analysisJob.cancelled).toBeNull();
    expect(store().backgroundProgress?.name).toBe('orient_analyze');
    store().cancelBusyOperation();
    await analysis;
    expect(analysisJob.cancelled).toBe('hard');
  });
});
