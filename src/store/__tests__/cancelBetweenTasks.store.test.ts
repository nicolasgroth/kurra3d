/**
 * @file src/store/__tests__/cancelBetweenTasks.store.test.ts
 * @description Lote J, ronda 3: una operación de varias tareas del motor (Dividir para la cama: plan y corte) con la
 * pregunta «¿Cancelar …?» abierta. La pregunta no se cierra por el instante sin tarea viva entre dos tareas; confirmar
 * entre tareas deja la cancelación pendiente y la tarea siguiente no corre (escena e historial iguales); «Seguir» deja
 * terminar; si la operación termina sola con la cancelación pendiente se avisa que terminó antes de poder cancelarse
 * (nunca «Operación cancelada»); en el tramo de Cancelar apagado no hay pregunta ni corte, y la pregunta solo cierra su
 * propia decisión, no la de otro diálogo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EngineCancelledError, type EngineClient } from '../../core/operations/engineClient';
import { t } from '../../i18n';
import { askDecision, CANCEL_DECISION, settleDecision, useDecisionStore } from '../../utils/confirmDialog';
import { setStoreEngineClient } from '../storeContext';
import { addBox, resetStore, store } from './storeTestUtils';
import { useKuraStore } from '../useKuraStore';

interface Held {
  task: string;
  cancelled: 'soft' | 'hard' | null;
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
}

/** Motor de prueba: cada tarea queda pendiente hasta que la prueba la resuelve; cancelar la rechaza como el real. */
function heldClient(jobs: Held[]): EngineClient {
  return {
    run: ((_ctx: unknown, task: string, _args: unknown, onProgress?: (phase: string) => void) => {
      const held: Held = { task, cancelled: null, resolve: () => undefined, reject: () => undefined };
      const promise = new Promise((resolve, reject) => {
        held.resolve = resolve;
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
const ask = () => useKuraStore.getState().requestCancelBusyOperation();
const snapshot = () => {
  const s = store();
  return { objects: s.objects, selectedIds: s.selectedIds, past: s.past.length, future: s.future.length };
};
const toastTexts = () => store().toasts.map((x) => x.text);
const CANCELLED = () => t('es', 'store.operationCancelled');
const TOO_LATE = () => t('es', 'progress.cancelAsk.tooLate');
const BED = { x: 50, y: 50, z: 50 };

let jobs: Held[];
let boxId: string;

async function waitForJob(count: number) {
  for (let i = 0; i < 50 && jobs.length < count; i++) await tick();
  expect(jobs.length).toBe(count);
  return jobs[count - 1];
}

/** Dividir para la cama: primero `splitPlan`, después `splitForBed` (o nada si el plan dice que cabe). */
const split = (dryRun = false) => store().splitObjectForBed(boxId, { bed: BED, plan: {}, execute: {}, dryRun } as never);

/** Plan cuyo `fitsWithoutCuts` lo lee la operación entre la primera y la segunda tarea: ahí llega `between()`. */
const planWithGap = (between: () => void, fits = false) => ({
  get fitsWithoutCuts() {
    between();
    return fits;
  },
});

beforeEach(async () => {
  await resetStore('es');
  boxId = (await addBox(20)).id;
  useKuraStore.setState({ selectedIds: [boxId], past: [], future: [], toasts: [] });
  jobs = [];
  setStoreEngineClient(heldClient(jobs));
});

afterEach(async () => {
  settleDecision(CANCEL_DECISION);
  jobs.forEach((j) => j.reject(new EngineCancelledError()));
  await tick();
  setStoreEngineClient(null);
});

describe('pregunta de cancelar en una operación de varias tareas del motor', () => {
  it('la pregunta sigue abierta al pasar de una tarea a la siguiente', async () => {
    const run = split();
    const first = await waitForJob(1);
    expect(ask()).toBe(true);
    const request = useDecisionStore.getState().request;
    expect(request?.title).toBe(t('es', 'progress.cancelAsk.title', { op: t('es', 'progress.cancelOp.split_for_bed') }));
    first.resolve({ fitsWithoutCuts: false });
    const second = await waitForJob(2);
    expect(second.task).toBe('splitForBed');
    expect(useDecisionStore.getState().request, 'la pregunta no se cerró entre tareas').toBe(request);
    // Confirmar ahora corta la tarea viva (la segunda).
    settleDecision('confirm');
    await run;
    expect(second.cancelled).toBe('hard');
    expect(toastTexts()).toContain(CANCELLED());
  });

  it('confirmar justo entre dos tareas deja la cancelación pendiente: la siguiente no corre y escena e historial quedan iguales', async () => {
    const before = snapshot();
    const run = split();
    const first = await waitForJob(1);
    let answer: boolean | null = null;
    first.resolve(planWithGap(() => (answer = store().cancelBusyOperation())));
    expect(await run).toBeNull();
    expect(answer, 'Cancelar entre tareas se hace cargo').toBe(true);
    expect(jobs.map((j) => j.task), 'la segunda tarea no corrió').toEqual(['splitPlan']);
    expect(snapshot()).toEqual(before);
    expect(toastTexts()).toContain(CANCELLED());
    expect(toastTexts()).not.toContain(TOO_LATE());
    expect([store().busyOperation, store().busyProgress]).toEqual([null, null]);
  });

  it('confirmar en la pregunta entre dos tareas corta la operación (la tarea siguiente se corta) sin tocar la escena', async () => {
    const before = snapshot();
    const run = split();
    const first = await waitForJob(1);
    ask();
    first.resolve(planWithGap(() => settleDecision('confirm')));
    expect(await run).toBeNull();
    expect(jobs.every((j) => j.task === 'splitPlan' || j.cancelled === 'hard')).toBe(true);
    expect(snapshot()).toEqual(before);
    expect(toastTexts()).toContain(CANCELLED());
  });

  it('«Seguir» deja terminar la operación sin aviso de cancelación', async () => {
    const run = split(true);
    const first = await waitForJob(1);
    ask();
    settleDecision('keep');
    await tick();
    expect(first.cancelled).toBeNull();
    first.resolve({ fitsWithoutCuts: false });
    expect(await run).not.toBeNull();
    expect(toastTexts()).not.toContain(CANCELLED());
    expect(store().busyOperation).toBeNull();
  });

  it('si la operación termina sola con la pregunta abierta, la pregunta se cierra sin «Operación cancelada»', async () => {
    const run = split(true);
    const first = await waitForJob(1);
    ask();
    first.resolve({ fitsWithoutCuts: false });
    await run;
    await tick();
    expect(useDecisionStore.getState().request).toBeNull();
    expect(toastTexts()).not.toContain(CANCELLED());
    expect(toastTexts()).not.toContain(TOO_LATE());
  });

  it('si confirma entre tareas y la operación ya no pasa por otra tarea, avisa que terminó antes de poder cancelarse', async () => {
    const run = split();
    const first = await waitForJob(1);
    first.resolve(planWithGap(() => store().cancelBusyOperation(), true));
    await run;
    expect(jobs).toHaveLength(1);
    expect(toastTexts()).toContain(TOO_LATE());
    expect(toastTexts()).not.toContain(CANCELLED());
  });

  it('una segunda cancelación de la misma operación no queda pendiente ni avisa de más', async () => {
    const run = split();
    await waitForJob(1);
    expect(store().cancelBusyOperation()).toBe(true);
    expect(store().cancelBusyOperation()).toBe(false);
    await run;
    expect(toastTexts().filter((x) => x === CANCELLED())).toHaveLength(1);
    expect(toastTexts()).not.toContain(TOO_LATE());
  });
});

describe('tramo con Cancelar apagado (escribir el archivo)', () => {
  const block = () => {
    const p = store().busyProgress!;
    useKuraStore.setState({ busyProgress: { ...p, cancellable: false, cancelBlocked: 'progress.blocked.write' } });
  };

  it('Cancelar, Esc y la pregunta no cortan ni preguntan', async () => {
    const run = split();
    const first = await waitForJob(1);
    block();
    expect(store().cancelBusyOperation()).toBe(false);
    expect(ask()).toBe(false);
    expect(useDecisionStore.getState().request).toBeNull();
    expect(first.cancelled).toBeNull();
    first.resolve({ fitsWithoutCuts: true });
    await run;
    expect(toastTexts()).not.toContain(CANCELLED());
  });

  it('con la pregunta abierta, entrar al tramo la cierra sin cortar', async () => {
    const run = split();
    const first = await waitForJob(1);
    ask();
    block();
    await tick();
    expect(useDecisionStore.getState().request).toBeNull();
    expect(first.cancelled).toBeNull();
    first.resolve({ fitsWithoutCuts: true });
    await run;
    expect(toastTexts()).not.toContain(CANCELLED());
  });
});

describe('la pregunta solo cierra su propia decisión', () => {
  it('al terminar la operación no cierra la decisión que otro diálogo abrió después', async () => {
    const run = split(true);
    const first = await waitForJob(1);
    ask();
    const other = askDecision({ title: 'Otro', message: 'Otro', safeId: 'no', actions: [{ id: 'no', label: 'No' }] });
    const otherRequest = useDecisionStore.getState().request;
    expect(otherRequest?.title).toBe('Otro');
    first.resolve({ fitsWithoutCuts: false });
    await run;
    await tick();
    expect(useDecisionStore.getState().request, 'la otra decisión sigue abierta').toBe(otherRequest);
    settleDecision('no');
    expect(await other).toBe('no');
  });
});
