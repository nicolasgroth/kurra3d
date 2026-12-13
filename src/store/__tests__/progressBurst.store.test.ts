/**
 * @file src/store/__tests__/progressBurst.store.test.ts
 * @description Avisos de fase del motor en el store (`runEngine` y `startEngineJob` de `storeContext.ts`), con
 * cuadros a mano: una ráfaga llega agrupada (a lo más una escritura por cuadro), al terminar queda escrito el último
 * aviso, tras cancelar no llega ninguno, los avisos tardíos de una operación no pisan a la siguiente y una fase
 * repetida no notifica. Más el agrupador puro (`progressCoalescer.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { EngineClient } from '../../core/operations/engineClient';
import { buildSceneObject } from '../../core/scene/sceneObjects';
import { uvSphere } from '../../engine/__tests__/smoothFixtures';
import { coalescePhases, setPhaseFrameScheduler } from '../progressCoalescer';
import { setStoreEngineClient } from '../storeContext';
import { resetStore, store } from './storeTestUtils';
import { useKuraStore } from '../useKuraStore';

const BURST = 60;

/** Cuadros a mano: `frame()` corre lo programado hasta ahora. */
function manualFrames() {
  const queue = new Set<() => void>();
  return {
    schedule: (cb: () => void) => {
      queue.add(cb);
      return () => void queue.delete(cb);
    },
    frame: () => {
      const due = [...queue];
      queue.clear();
      due.forEach((cb) => cb());
    },
    get size() {
      return queue.size;
    },
  };
}

interface FakeJob {
  emit: (phase: string) => void;
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
  promise: Promise<unknown>;
}

/** Cliente cuyas tareas se emiten, resuelven o rechazan a mano; cancelar rechaza con `AbortError`. */
function controllableClient(jobs: FakeJob[]): EngineClient {
  return {
    run: ((_ctx: unknown, _name: unknown, _args: unknown, onProgress?: (phase: string) => void) => {
      let resolve!: (v: unknown) => void;
      let reject!: (e: unknown) => void;
      const promise = new Promise<unknown>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      promise.catch(() => undefined);
      jobs.push({ emit: (p) => onProgress?.(p), resolve, reject, promise });
      return { id: jobs.length, inWorker: true, promise, cancel: () => reject(new DOMException('cancelada', 'AbortError')) };
    }) as EngineClient['run'],
    dispose: () => undefined,
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('runEngine ante una ráfaga de avisos', () => {
  let frames: ReturnType<typeof manualFrames>;
  let jobs: FakeJob[];
  let writes: (string | null | undefined)[];
  let unsubscribe: () => void;
  let running: Promise<unknown>[];

  const hollow = async () => {
    const before = jobs.length;
    running.push(store().hollowObject('sph', { enabled: true, wallThickness: 2 }));
    for (let i = 0; i < 20 && jobs.length === before; i++) await tick();
    expect(jobs.length).toBe(before + 1);
    writes.length = 0;
    return jobs[jobs.length - 1];
  };

  beforeEach(async () => {
    await resetStore('es');
    const obj = buildSceneObject({ id: 'sph', name: 'Esfera', source: 'imported', mesh: uvSphere(10, 16, 8) });
    useKuraStore.setState({ objects: [obj], selectedIds: [obj.id] });
    frames = manualFrames();
    setPhaseFrameScheduler(frames.schedule);
    jobs = [];
    running = [];
    setStoreEngineClient(controllableClient(jobs));
    writes = [];
    unsubscribe = useKuraStore.subscribe((s, prev) => {
      if (s.busyProgress !== prev.busyProgress && s.busyProgress?.phase !== prev.busyProgress?.phase) writes.push(s.busyProgress ? s.busyProgress.phase : 'released');
    });
  });

  afterEach(async () => {
    unsubscribe();
    // Cada operación se cierra: rechazada si sigue pendiente, y se espera a que suelte la barra.
    jobs.forEach((j) => j.reject(new DOMException('fin de la prueba', 'AbortError')));
    await Promise.allSettled(running);
    setStoreEngineClient(null);
    setPhaseFrameScheduler(null);
  });

  it(`${BURST} avisos seguidos y fin: una escritura por cuadro y queda escrito el último antes de soltar la barra`, async () => {
    const job = await hollow();
    for (let i = 1; i <= BURST; i++) job.emit(`cut:${i}/${BURST}`);
    expect(writes).toEqual(['cut:1/60']);
    let lastBeforeRelease: string | null | undefined;
    const off = useKuraStore.subscribe((s, prev) => {
      if (prev.busyProgress && !s.busyProgress) lastBeforeRelease = prev.busyProgress.phase;
    });
    // Termina sin que haya corrido ningún cuadro: el pendiente se escribe al cerrar.
    job.resolve({ updated: [], removedIds: [], added: [] });
    await Promise.allSettled(running);
    off();
    expect(writes).toEqual(['cut:1/60', 'cut:60/60', 'released']);
    expect(lastBeforeRelease).toBe('cut:60/60');
    expect(frames.size).toBe(0);
  });

  it('ráfaga y cancelación: ningún aviso llega después de cancelar, ni tras varios cuadros', async () => {
    const job = await hollow();
    for (let i = 1; i <= BURST; i++) job.emit(`cut:${i}/${BURST}`);
    expect(store().cancelBusyOperation()).toBe(true);
    const at = writes.length;
    job.emit('cut:late');
    frames.frame();
    frames.frame();
    await Promise.allSettled(running);
    frames.frame();
    expect(writes.slice(at).filter((p) => p !== 'released')).toEqual([]);
    expect(useKuraStore.getState().busyProgress).toBeNull();
  });

  it('dos operaciones seguidas: los avisos tardíos de la primera no pisan a la segunda', async () => {
    const first = await hollow();
    first.emit('compute');
    first.emit('cut:1/2');
    expect(store().cancelBusyOperation()).toBe(true);
    await Promise.allSettled(running);
    const second = await hollow();
    second.emit('second:a');
    first.emit('first:late');
    frames.frame();
    first.emit('first:later');
    frames.frame();
    expect(useKuraStore.getState().busyProgress?.phase).toBe('second:a');
    expect(writes.filter((p) => typeof p === 'string' && p.startsWith('first:'))).toEqual([]);
  });

  it('una fase repetida no notifica', async () => {
    const job = await hollow();
    job.emit('compute');
    frames.frame();
    const before = writes.length;
    let notified = 0;
    const off = useKuraStore.subscribe((s, prev) => {
      if (s.busyProgress !== prev.busyProgress) notified++;
    });
    job.emit('compute');
    frames.frame();
    job.emit('compute');
    frames.frame();
    off();
    expect(notified).toBe(0);
    expect(writes.length).toBe(before);
  });
});

describe('startEngineJob ante una ráfaga de avisos', () => {
  it('agrupa por cuadro, escribe el último al terminar y nada tras cancelar', async () => {
    await resetStore('es');
    const frames = manualFrames();
    setPhaseFrameScheduler(frames.schedule);
    const jobs: FakeJob[] = [];
    setStoreEngineClient(controllableClient(jobs));
    try {
      const seen: string[] = [];
      const done = store().checkFit();
      for (let i = 0; i < 20 && jobs.length === 0; i++) await tick();
      for (let i = 1; i <= BURST; i++) jobs[0].emit(`pairs:${i}/${BURST}`);
      expect(useKuraStore.getState().fitCheckRunning?.phase).toBe('pairs:1/60');
      const off = useKuraStore.subscribe((s) => void (s.fitCheckRunning?.phase && seen.push(s.fitCheckRunning.phase)));
      jobs[0].resolve({ pairs: [], clashes: 0 });
      await done.catch(() => null);
      off();
      expect(seen[0]).toBe('pairs:60/60');
      expect(frames.size).toBe(0);

      // Cancelar: el cuadro programado se cancela y el pendiente no llega.
      void store().checkFit();
      for (let i = 0; i < 20 && jobs.length === 1; i++) await tick();
      jobs[1].emit('a');
      jobs[1].emit('b');
      expect(frames.size).toBe(1);
      store().cancelFitCheck();
      expect(frames.size).toBe(0);
      jobs[1].emit('c');
      frames.frame();
      await tick();
      expect(useKuraStore.getState().fitCheckRunning).toBeNull();
    } finally {
      jobs.forEach((j) => j.reject(new DOMException('fin de la prueba', 'AbortError')));
      setStoreEngineClient(null);
      setPhaseFrameScheduler(null);
    }
  });
});

describe('coalescePhases', () => {
  it('una escritura por cuadro y el último aviso de cada cuadro', () => {
    const clock = manualFrames();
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

  it('flush escribe el pendiente; stop lo descarta y cancela el cuadro programado', () => {
    const clock = manualFrames();
    const out: string[] = [];
    const c = coalescePhases((p) => out.push(p), clock.schedule);
    c.push('a');
    c.push('b');
    c.flush();
    expect(out).toEqual(['a', 'b']);
    c.push('c');
    expect(clock.size).toBe(1);
    c.stop();
    expect(clock.size).toBe(0);
    clock.frame();
    c.push('d');
    expect(out).toEqual(['a', 'b']);
  });
});
