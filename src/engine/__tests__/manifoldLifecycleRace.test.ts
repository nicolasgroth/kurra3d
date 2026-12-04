/**
 * @file src/engine/__tests__/manifoldLifecycleRace.test.ts
 * @description Descarte con una carga en vuelo (con `manifold-3d` simulado y memorias WASM reales): la carga vieja que
 * termina después de la nueva no cambia la vigilancia (seguiría la memoria equivocada y un fallo del módulo vigente
 * pasaría inadvertido) ni se entrega; quien la esperaba recibe el módulo vigente. También si la vieja termina primero.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import Module, { type ManifoldToplevel } from 'manifold-3d';
import { discardManifoldModule, getManifoldModule, initManifoldEngine } from '../manifoldLifecycle';
import { watchedGrowFailures, watchedMemoryFailed } from '../wasmGrowWatch';

vi.mock('manifold-3d', () => ({ default: vi.fn() }));

const load = vi.mocked(Module as unknown as () => Promise<ManifoldToplevel>);

/** Módulo simulado cuyo heap (lo que entrega `warpBatch`) es la memoria dada. */
function fakeModule(memory: WebAssembly.Memory): ManifoldToplevel {
  const probe = {
    warpBatch(fn: (verts: Float64Array) => void) {
      fn(new Float64Array(memory.buffer));
      return { delete() {} };
    },
    delete() {},
  };
  return { setup() {}, Manifold: { tetrahedron: () => probe } } as unknown as ManifoldToplevel;
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

/** Una memoria de una página que no puede crecer: `grow(1)` siempre falla. */
const fullMemory = () => new WebAssembly.Memory({ initial: 1, maximum: 1 });

function expectFailureCounted(memory: WebAssembly.Memory): void {
  const before = watchedGrowFailures();
  expect(() => memory.grow(1)).toThrow(RangeError);
  expect(watchedGrowFailures()).toBe(before + 1);
  expect(watchedMemoryFailed()).toBe(true);
}

describe('descarte del módulo con una carga en vuelo', () => {
  afterEach(() => {
    discardManifoldModule();
    load.mockReset();
  });

  it('la carga vieja que termina después no mueve la vigilancia ni se entrega', async () => {
    const memOld = fullMemory();
    const memNew = fullMemory();
    const oldLoad = deferred<ManifoldToplevel>();
    const newLoad = deferred<ManifoldToplevel>();
    load.mockImplementationOnce(() => oldLoad.promise).mockImplementationOnce(() => newLoad.promise);

    const stale = initManifoldEngine();
    discardManifoldModule();
    const fresh = initManifoldEngine();
    const current = fakeModule(memNew);
    newLoad.resolve(current);
    expect(await fresh).toBe(current);
    oldLoad.resolve(fakeModule(memOld));
    expect(await stale).toBe(current);
    expect(getManifoldModule()).toBe(current);

    // La memoria vigilada sigue siendo la del módulo vigente; la del viejo no cuenta.
    const before = watchedGrowFailures();
    expect(() => memOld.grow(1)).toThrow(RangeError);
    expect(watchedGrowFailures()).toBe(before);
    expectFailureCounted(memNew);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('si la carga vieja termina primero, espera a la vigente sin cargar otra', async () => {
    const memNew = fullMemory();
    const oldLoad = deferred<ManifoldToplevel>();
    const newLoad = deferred<ManifoldToplevel>();
    load.mockImplementationOnce(() => oldLoad.promise).mockImplementationOnce(() => newLoad.promise);

    const stale = initManifoldEngine();
    discardManifoldModule();
    const fresh = initManifoldEngine();
    oldLoad.resolve(fakeModule(fullMemory()));
    const current = fakeModule(memNew);
    newLoad.resolve(current);
    expect(await stale).toBe(current);
    expect(await fresh).toBe(current);
    expect(load).toHaveBeenCalledTimes(2);
    expectFailureCounted(memNew);
  });
});
