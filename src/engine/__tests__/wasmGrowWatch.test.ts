/**
 * @file src/engine/__tests__/wasmGrowWatch.test.ts
 * @description La vigilancia de `WebAssembly.Memory.prototype.grow` es transparente (mismo valor, mismo error, mismos
 * atributos del método) y no marca memorias ajenas; la memoria de Manifold se identifica por el heap que entrega
 * `warpBatch` con la versión instalada de `manifold-3d` (si una versión nueva deja de entregar una vista del heap, esta
 * prueba falla y la vigilancia queda del lado seguro, contando cualquier memoria). Ese respaldo (`watchMemoryByBuffer(null)`)
 * cuenta el fallo de cualquier memoria; con un heap identificado, solo el de esa memoria.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { discardManifoldModule, initManifoldEngine } from '../manifoldKernel';
import {
  installGrowWatch,
  isWatchedMemoryBound,
  stopWatching,
  watchedGrowFailures,
  watchedMemoryFailed,
  watchMemoryByBuffer,
} from '../wasmGrowWatch';

const proto = WebAssembly.Memory.prototype;
const originalDescriptor = Object.getOwnPropertyDescriptor(proto, 'grow')!;
const originalGrow = originalDescriptor.value as (this: WebAssembly.Memory, delta: number) => number;

describe('vigilancia del crecimiento de la memoria WASM', () => {
  it('envuelve grow sin cambiar sus atributos ni lo que devuelve o lanza, y no marca memorias ajenas', () => {
    installGrowWatch();
    const wrapped = Object.getOwnPropertyDescriptor(proto, 'grow')!;
    expect(wrapped.value).not.toBe(originalGrow);
    expect({ ...wrapped, value: undefined }).toEqual({ ...originalDescriptor, value: undefined });
    expect(wrapped.value.name).toBe('grow');
    expect(wrapped.value.length).toBe(originalGrow.length);

    const failuresBefore = watchedGrowFailures();
    const mine = new WebAssembly.Memory({ initial: 1, maximum: 3 });
    const reference = new WebAssembly.Memory({ initial: 1, maximum: 3 });
    expect(mine.grow(1)).toBe(originalGrow.call(reference, 1));
    const caught = (fn: () => unknown) => { try { fn(); return null; } catch (e) { return e as Error; } };
    const got = caught(() => mine.grow(5));
    const want = caught(() => originalGrow.call(reference, 5));
    expect(got).toBeInstanceOf(RangeError);
    expect(got?.constructor).toBe(want?.constructor);
    expect(got?.message).toBe(want?.message);
    // `this` que no es una memoria: el mismo TypeError que el original.
    const bad = caught(() => (proto.grow as (d: number) => number).call({} as WebAssembly.Memory, 1));
    const badWant = caught(() => originalGrow.call({} as WebAssembly.Memory, 1));
    expect(bad?.constructor).toBe(badWant?.constructor);
    // Una memoria que no es la de Manifold nunca cuenta como fallo del motor.
    expect(watchedGrowFailures()).toBe(failuresBefore);
  });

  it('identifica la memoria de Manifold (heap de warpBatch) en su primer crecimiento, sin falsos fallos', async () => {
    discardManifoldModule();
    const wasm = await initManifoldEngine();
    const before = watchedGrowFailures();
    expect(isWatchedMemoryBound()).toBe(false);
    // Una esfera densa obliga al heap (16 MB al empezar) a crecer.
    const dense = wasm.Manifold.sphere(20, 512);
    expect(dense.numTri()).toBeGreaterThan(100_000);
    dense.delete();
    expect(isWatchedMemoryBound()).toBe(true);
    expect(watchedGrowFailures()).toBe(before);
  });

  it('sin identificar el heap (null) cuenta el fallo de cualquier memoria; con un heap, solo el de esa', () => {
    installGrowWatch();
    const full = () => new WebAssembly.Memory({ initial: 1, maximum: 1 });
    try {
      watchMemoryByBuffer(null);
      const any = full();
      const before = watchedGrowFailures();
      expect(() => any.grow(1)).toThrow(RangeError);
      expect(watchedGrowFailures()).toBe(before + 1);
      expect(watchedMemoryFailed()).toBe(true);
      expect(isWatchedMemoryBound()).toBe(false);

      const heap = full();
      watchMemoryByBuffer(heap.buffer);
      expect(watchedMemoryFailed()).toBe(false);
      expect(() => full().grow(1)).toThrow(RangeError);
      expect(watchedMemoryFailed()).toBe(false);
      expect(() => heap.grow(1)).toThrow(RangeError);
      expect(watchedMemoryFailed()).toBe(true);
      expect(isWatchedMemoryBound()).toBe(true);
    } finally {
      // El módulo real del archivo se vuelve a identificar en su próxima carga.
      stopWatching();
      discardManifoldModule();
    }
  });
});
