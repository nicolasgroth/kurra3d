/**
 * @file mcp-server/src/__tests__/headlessMemoryFailure.test.ts
 * @description Falla de memoria del WASM en el servidor MCP sin la app: con el crecimiento de la memoria rechazado,
 * `kura_hollow_object` devuelve `[ENGINE_OUT_OF_MEMORY]`, la escena headless queda como estaba (también cuando el
 * ahuecado habría terminado y alcanzó a aplicarse: un solo rechazo que Emscripten resuelve reintentando) y la llamada
 * siguiente funciona sin reiniciar el servidor. Si la herramienta ya había cambiado la escena antes del fallo (memoria
 * agotada o `WebAssembly.RuntimeError`), la instantánea de `dispatchWithFallback` la devuelve a como estaba, avisos
 * pendientes incluidos (se copian al tomar la instantánea).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it } from 'vitest';
import { installGrowRefusal, setGrowRefusal } from '../../../src/engine/devGrowLimit';
import { engineWarning } from '../../../src/engine/engineErrors';
import { discardManifoldModule, isManifoldReady } from '../../../src/engine/manifoldKernel';
import { change } from '../../../src/core/operations/operationTypes';
import { dispatchWithFallback } from '../toolDispatch.js';
import { session, text } from './mcpSessionTestUtils';

// Antes de que el motor envuelva `grow`: el rechazo llega como uno de la plataforma.
installGrowRefusal();

const INITIAL_HEAP = 16 * 1024 * 1024;

async function sceneWithSphere() {
  const { client } = await session();
  const call = (name: string, args: Record<string, unknown>) => client.callTool({ name, arguments: args });
  const created = await call('kura_create_primitive', { primitiveType: 'sphere', params: { radius: 15, segments: 48 } });
  const id = JSON.parse(text(created)).id as string;
  const state = async () => JSON.parse(text(await call('kura_get_scene_state', {})));
  return { call, id, state };
}

describe('MCP headless: memoria del WASM agotada', () => {
  afterEach(() => setGrowRefusal(null));

  it('ahuecar con el crecimiento rechazado da [ENGINE_OUT_OF_MEMORY], no cambia la escena y la llamada siguiente funciona', async () => {
    const { call, id, state } = await sceneWithSphere();
    const before = await state();
    discardManifoldModule(); // heap inicial: el ahuecado tiene que crecer
    setGrowRefusal({ aboveBytes: INITIAL_HEAP });
    const failed = await call('kura_hollow_object', { objectId: id, wallThickness: 1.2 });
    expect(failed.isError).toBe(true);
    expect(text(failed)).toMatch(/^\[ENGINE_OUT_OF_MEMORY\]/);
    expect(await state()).toEqual(before);

    setGrowRefusal(null);
    const ok = await call('kura_hollow_object', { objectId: id, wallThickness: 1.2 });
    expect(ok.isError).toBeFalsy();
    const after = await state();
    expect(after.objects[0].stats.triangles).toBeGreaterThan(before.objects[0].stats.triangles);
  }, 60_000);

  it('un rechazo resuelto reintentando: el ahuecado alcanzó a aplicarse y la escena vuelve a como estaba', async () => {
    const { call, id, state } = await sceneWithSphere();
    const before = await state();
    discardManifoldModule();
    setGrowRefusal({ aboveBytes: INITIAL_HEAP, times: 1 });
    const failed = await call('kura_hollow_object', { objectId: id, wallThickness: 1.2 });
    expect(text(failed)).toMatch(/^\[ENGINE_OUT_OF_MEMORY\]/);
    expect(await state()).toEqual(before);
    // El objeto sigue siendo la esfera original: se puede ahuecar de nuevo.
    expect((await call('kura_hollow_object', { objectId: id, wallThickness: 1.2 })).isError).toBeFalsy();
  }, 60_000);

  it('si la herramienta ya cambió la escena antes del fallo, la escena vuelve a la instantánea previa', async () => {
    const { bridge, headless } = await session();
    const sphere = await headless.createPrimitive({ primitiveType: 'sphere', params: { radius: 15, segments: 48 } });
    const before = headless.getSceneState();
    discardManifoldModule();
    setGrowRefusal({ aboveBytes: INITIAL_HEAP });
    const res = await dispatchWithFallback({ bridge, headless }, 'hollow_object', {}, async () => {
      await headless.createPrimitive({ primitiveType: 'box', params: { width: 5, height: 5, depth: 5 } });
      return headless.hollowObject(sphere.id, { wallThickness: 1.2 });
    });
    expect(res.isError).toBe(true);
    expect(text(res)).toMatch(/^\[ENGINE_OUT_OF_MEMORY\]/);
    expect(headless.getSceneState()).toEqual(before);
  }, 60_000);

  it('un WebAssembly.RuntimeError también descarta el módulo y devuelve la escena a la instantánea', async () => {
    const { bridge, headless } = await session();
    const sphere = await headless.createPrimitive({ primitiveType: 'sphere', params: { radius: 15, segments: 48 } });
    const before = headless.getSceneState();
    const res = await dispatchWithFallback({ bridge, headless }, 'hollow_object', {}, async () => {
      await headless.createPrimitive({ primitiveType: 'box', params: { width: 5, height: 5, depth: 5 } });
      throw new WebAssembly.RuntimeError('memory access out of bounds');
    });
    expect(res.isError).toBe(true);
    expect(text(res)).toMatch(/memory access out of bounds/);
    expect(headless.getSceneState()).toEqual(before);
    expect(isManifoldReady()).toBe(false);
    // La llamada siguiente carga un módulo nuevo y funciona.
    const ok = await dispatchWithFallback({ bridge, headless }, 'hollow_object', {}, () => headless.hollowObject(sphere.id, { wallThickness: 1.2 }));
    expect(ok.isError).toBeFalsy();
  }, 60_000);

  it('la instantánea copia los avisos pendientes: los que llegan después no vuelven al restaurar', async () => {
    const { headless } = await session();
    headless.takeWarnings();
    const restore = headless.checkpoint();
    // `apply` es privado: es la vía por la que toda operación deja sus avisos.
    (headless as unknown as { apply(c: ReturnType<typeof change>): void }).apply(
      change({ warnings: [engineWarning('BOOLEAN_NO_EFFECT', { op: 'subtract' })] }),
    );
    restore();
    expect(headless.takeWarnings()).toEqual([]);
  });
});
