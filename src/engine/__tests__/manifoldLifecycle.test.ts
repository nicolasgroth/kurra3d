/**
 * @file src/engine/__tests__/manifoldLifecycle.test.ts
 * @description Regla de descarte del módulo de Manifold con el motor real: una operación que lanza
 * `WebAssembly.RuntimeError` descarta el módulo y relanza el mismo error (el pedido siguiente usa uno nuevo); un error
 * común no lo descarta; `isEngineModuleBroken` es la única definición de «el módulo quedó inservible».
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { EngineError } from '../engineErrors';
import {
  getManifoldModule,
  initManifoldEngine,
  isEngineModuleBroken,
  isManifoldReady,
  runGuardedEngineOperation,
} from '../manifoldLifecycle';

describe('ciclo de vida del módulo de Manifold', () => {
  it('una operación que lanza WebAssembly.RuntimeError descarta el módulo y relanza el mismo error', async () => {
    const damaged = await initManifoldEngine();
    const trap = new WebAssembly.RuntimeError('memory access out of bounds');
    await expect(runGuardedEngineOperation(() => { throw trap; })).rejects.toBe(trap);
    expect(isManifoldReady()).toBe(false);
    expect(() => getManifoldModule()).toThrow(EngineError);

    const fresh = await initManifoldEngine();
    expect(fresh).not.toBe(damaged);
    // El módulo nuevo funciona.
    const cube = fresh.Manifold.cube([2, 2, 2]);
    expect(cube.volume()).toBeCloseTo(8, 6);
    cube.delete();
  });

  it('un error común (entrada inválida) no descarta el módulo', async () => {
    const wasm = await initManifoldEngine();
    const invalid = new EngineError('MESH_EMPTY');
    await expect(runGuardedEngineOperation(async () => { throw invalid; })).rejects.toBe(invalid);
    expect(getManifoldModule()).toBe(wasm);
  });

  it('isEngineModuleBroken: memoria agotada y errores fatales del WASM sí; el resto no', () => {
    expect(isEngineModuleBroken(new EngineError('ENGINE_OUT_OF_MEMORY'))).toBe(true);
    expect(isEngineModuleBroken(new WebAssembly.RuntimeError('unreachable'))).toBe(true);
    // Un RuntimeError que cruzó un límite de realm (llega con el nombre, no con la clase).
    expect(isEngineModuleBroken(Object.assign(new Error('Aborted(OOM)'), { name: 'RuntimeError' }))).toBe(true);
    expect(isEngineModuleBroken(new EngineError('ENGINE_NOT_READY'))).toBe(false);
    expect(isEngineModuleBroken(new RangeError('Maximum memory size exceeded'))).toBe(false);
    expect(isEngineModuleBroken('texto')).toBe(false);
  });
});
