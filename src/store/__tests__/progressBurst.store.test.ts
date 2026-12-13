/**
 * @file src/store/__tests__/progressBurst.store.test.ts
 * @description Avisos de fase del motor en `busyProgress` (`patchProgress` de `storeContext.ts`): una ráfaga llega
 * al estado agrupada (a lo más una escritura por cuadro) y queda su último aviso; una fase repetida no notifica.
 * Más el agrupador puro (`progressCoalescer.ts`) con un programador de cuadros manual.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { EngineClient } from '../../core/operations/engineClient';
import { buildSceneObject } from '../../core/scene/sceneObjects';
import { uvSphere } from '../../engine/__tests__/smoothFixtures';
import { coalescePhases } from '../progressCoalescer';
import { setStoreEngineClient } from '../storeContext';
import { resetStore, store } from './storeTestUtils';
import { useKuraStore } from '../useKuraStore';

const BURST = 60;
let emit: ((phase: string) => void) | undefined;

/** Cliente que nunca responde y guarda el `onProgress` de la tarea para emitir avisos a mano. */
const fakeClient: EngineClient = {
  run: ((_ctx: unknown, _name: unknown, _args: unknown, onProgress?: (phase: string) => void) => {
    emit = onProgress;
    return { id: 1, inWorker: true, promise: new Promise<never>(() => {}), cancel: () => undefined };
  }) as EngineClient['run'],
  dispose: () => undefined,
};

const frames = () => new Promise((r) => setTimeout(r, 60));

describe('patchProgress ante una ráfaga de avisos', () => {
  let writes: (string | null | undefined)[];
  let unsubscribe: () => void;

  beforeEach(async () => {
    await resetStore('es');
    const obj = buildSceneObject({ id: 'sph', name: 'Esfera', source: 'imported', mesh: uvSphere(10, 16, 8) });
    useKuraStore.setState({ objects: [obj], selectedIds: [obj.id] });
    setStoreEngineClient(fakeClient);
    emit = undefined;
    void store().hollowObject('sph', { enabled: true, wallThickness: 2 });
    for (let i = 0; i < 20 && !emit; i++) await new Promise((r) => setTimeout(r, 5));
    writes = [];
    unsubscribe = useKuraStore.subscribe((s, prev) => {
      if (s.busyProgress !== prev.busyProgress) writes.push(s.busyProgress?.phase);
    });
  });

  afterEach(() => {
    unsubscribe();
    store().cancelBusyOperation();
    setStoreEngineClient(null);
  });

  it(`${BURST} avisos seguidos: escrituras acotadas y queda el último`, async () => {
    expect(emit).toBeTypeOf('function');
    for (let i = 1; i <= BURST; i++) emit!(`cut:${i}/${BURST}`);
    // El primero pasa al tiro; el resto del mismo cuadro espera.
    expect(writes).toEqual(['cut:1/60']);
    await frames();
    expect(writes.length).toBeLessThanOrEqual(2);
    expect(useKuraStore.getState().busyProgress?.phase).toBe(`cut:${BURST}/${BURST}`);
  });

  it('una fase repetida no notifica', async () => {
    emit!('compute');
    await frames();
    const before = writes.length;
    emit!('compute');
    await frames();
    emit!('compute');
    await frames();
    expect(writes.length).toBe(before);
    expect(useKuraStore.getState().busyProgress?.phase).toBe('compute');
  });
});

describe('coalescePhases', () => {
  const manual = () => {
    const queue: (() => void)[] = [];
    return { schedule: (cb: () => void) => void queue.push(cb), frame: () => queue.splice(0).forEach((cb) => cb()) };
  };

  it('una escritura por cuadro y el último aviso de cada cuadro', () => {
    const clock = manual();
    const out: string[] = [];
    const c = coalescePhases((p) => out.push(p), clock.schedule);
    c.push('a');
    c.push('b');
    c.push('c');
    expect(out).toEqual(['a']);
    clock.frame();
    expect(out).toEqual(['a', 'c']);
    c.push('d');
    c.push('e');
    clock.frame();
    expect(out).toEqual(['a', 'c', 'e']);
    clock.frame();
    // Sin avisos nuevos la ventana se cierra: el siguiente vuelve a pasar al tiro.
    c.push('f');
    expect(out).toEqual(['a', 'c', 'e', 'f']);
  });

  it('flush escribe el pendiente y stop lo descarta', () => {
    const clock = manual();
    const out: string[] = [];
    const c = coalescePhases((p) => out.push(p), clock.schedule);
    c.push('a');
    c.push('b');
    c.flush();
    expect(out).toEqual(['a', 'b']);
    c.push('c');
    c.stop();
    clock.frame();
    c.push('d');
    expect(out).toEqual(['a', 'b']);
  });
});
