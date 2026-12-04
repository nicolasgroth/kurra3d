/**
 * @file src/core/__tests__/engineClientMemory.test.ts
 * @description Ciclo de vida del motor ante un fallo de memoria del WASM: el cliente termina el Worker cuando una
 * tarea responde `fatal`, rechaza solo esa y reencola las demás pendientes en un Worker nuevo; un huérfano fatal
 * también reemplaza el Worker; las respuestas tardías del Worker terminado se ignoran; con el crecimiento rechazado de
 * verdad (Worker simulado con el motor real) Ahuecar da `ENGINE_OUT_OF_MEMORY` y la tarea siguiente corre en otro
 * Worker; con varias tareas a la vez solo la que calculaba recibe el error y las livianas (antes y después) salen bien;
 * en proceso (sin Worker) el módulo se vuelve a instanciar en el pedido siguiente.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it } from 'vitest';
import { installGrowRefusal, setGrowRefusal } from '../../engine/devGrowLimit';
import { createPrimitiveMesh, EngineError, getManifoldModule, initManifoldEngine, isEngineError } from '../../engine';
import { discardManifoldModule } from '../../engine/manifoldKernel';
import { makeObject } from '../../engine/__tests__/geometryTestUtils';
import { createEngineClient, isEngineCancelled, type WorkerLike } from '../operations/engineClient';
import { serializeError, type EngineTaskRequest, type EngineTaskResponse } from '../operations/engineWire';
import { createKeyedNaming } from '../scene/resultNames';
import { APP_BUILD_POLICY, makeId } from '../scene/sceneObjects';
import type { SceneObject } from '../../types/kura';
import { FakeEngineWorker, waitFor } from './fakeEngineWorker';

// Antes de que el motor envuelva `grow`: el rechazo llega como uno de la plataforma.
installGrowRefusal();

const naming = createKeyedNaming((key) => key, { color: (hex) => hex, structure: (_r, id) => id });
const ctx = () => ({ policy: APP_BUILD_POLICY, newId: () => makeId('mesh'), naming });
const INITIAL_HEAP = 16 * 1024 * 1024;

/** Worker guionado: responde cada tarea con lo que diga `reply` (o la retiene si devuelve `null`). */
class ScriptedWorker implements WorkerLike {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  terminated = false;
  received: EngineTaskRequest[] = [];
  constructor(private readonly reply: (req: EngineTaskRequest) => EngineTaskResponse | null) {}

  postMessage(message: unknown): void {
    const req = structuredClone(message) as EngineTaskRequest;
    this.received.push(req);
    const resp = this.reply(req);
    if (resp) setTimeout(() => this.emit(resp), 0);
  }

  /** Entrega una respuesta aunque el Worker ya esté terminado (simula un mensaje que ya iba en camino). */
  emit(resp: EngineTaskResponse): void {
    this.onmessage?.({ data: resp } as MessageEvent);
  }

  terminate(): void {
    this.terminated = true;
  }
}

const oom = (id: number): EngineTaskResponse => ({ type: 'error', id, error: serializeError(new EngineError('ENGINE_OUT_OF_MEMORY')), fatal: true });
const done = (id: number, result: unknown): EngineTaskResponse => ({ type: 'done', id, result, names: [] });
const codeOf = (err: unknown) => (isEngineError(err) ? err.code : String(err));

async function sphere(): Promise<SceneObject> {
  return makeObject('s', await createPrimitiveMesh('sphere', { radius: 15, segments: 48 }));
}

describe('cliente del motor ante un fallo de memoria', () => {
  afterEach(() => setGrowRefusal(null));

  it('una respuesta fatal termina el Worker, rechaza esa tarea y reencola las demás en uno nuevo', async () => {
    const workers: ScriptedWorker[] = [];
    const client = createEngineClient(() => {
      // El primero falla la primera tarea y retiene la segunda; el segundo responde todo.
      const first = workers.length === 0;
      const w = new ScriptedWorker((req) => (first ? (req.id === 1 ? oom(req.id) : null) : done(req.id, { ok: req.id })));
      workers.push(w);
      return w;
    });
    const a = client.run(ctx(), 'diagnoseMesh', { mesh: { positions: new Float32Array(0), indices: new Uint32Array(0) } });
    const b = client.run(ctx(), 'diagnoseMesh', { mesh: { positions: new Float32Array(0), indices: new Uint32Array(0) } });
    expect(codeOf(await a.promise.catch((e) => e))).toBe('ENGINE_OUT_OF_MEMORY');
    await expect(b.promise).resolves.toEqual({ ok: 2 });
    expect(workers).toHaveLength(2);
    expect(workers[0].terminated).toBe(true);
    expect(workers[1].terminated).toBe(false);
    expect(workers[1].received.map((r) => r.id)).toEqual([2]);
    // Una respuesta tardía del Worker terminado (con el id reencolado) no se mezcla con el nuevo.
    workers[0].emit(done(2, { ok: 'viejo' }));
    const c = client.run(ctx(), 'diagnoseMesh', { mesh: { positions: new Float32Array(0), indices: new Uint32Array(0) } });
    await expect(c.promise).resolves.toEqual({ ok: 3 });
    expect(workers).toHaveLength(2);
  });

  it('un huérfano (cancelado en suave) que termina en fatal también reemplaza el Worker sin perder lo pendiente', async () => {
    const workers: ScriptedWorker[] = [];
    const client = createEngineClient(() => {
      const first = workers.length === 0;
      const w = new ScriptedWorker((req) => (first ? null : done(req.id, { ok: req.id })));
      workers.push(w);
      return w;
    }, { softCancelGraceMs: 60_000 });
    const orphan = client.run(ctx(), 'diagnoseMesh', { mesh: { positions: new Float32Array(0), indices: new Uint32Array(0) } });
    const next = client.run(ctx(), 'diagnoseMesh', { mesh: { positions: new Float32Array(0), indices: new Uint32Array(0) } });
    orphan.cancel('soft');
    expect(isEngineCancelled(await orphan.promise.catch((e) => e))).toBe(true);
    workers[0].emit(oom(1));
    await expect(next.promise).resolves.toEqual({ ok: 2 });
    expect(workers[0].terminated).toBe(true);
    expect(workers).toHaveLength(2);
  });

  it('con el crecimiento rechazado de verdad Ahuecar da ENGINE_OUT_OF_MEMORY y la tarea siguiente usa otro Worker', async () => {
    const obj = await sphere();
    discardManifoldModule(); // heap inicial: el ahuecado tiene que crecer
    const workers: FakeEngineWorker[] = [];
    const client = createEngineClient(() => {
      const w = new FakeEngineWorker();
      workers.push(w);
      return w;
    });
    setGrowRefusal({ aboveBytes: INITIAL_HEAP });
    const failed = client.run(ctx(), 'hollow', { obj, options: { enabled: true, wallThickness: 1.2 } });
    expect(codeOf(await failed.promise.catch((e) => e))).toBe('ENGINE_OUT_OF_MEMORY');
    await waitFor(() => workers[0].terminated);
    expect(workers[0].terminated).toBe(true);

    setGrowRefusal(null);
    const ok = await client.run(ctx(), 'hollow', { obj, options: { enabled: true, wallThickness: 1.2 } }).promise;
    expect(ok.patches[0].patch.mesh?.indices.length).toBeGreaterThan(0);
    expect(workers).toHaveLength(2);
    expect(workers[1].terminated).toBe(false);
  }, 60_000);

  it('con varias tareas a la vez solo la que calculaba da OOM; las livianas, antes y después, salen bien', async () => {
    const heavyObj = await sphere(); // su ahuecado tiene que crecer sobre 16 MB
    // Resta de dos esferas de 96 segmentos: cabe en el heap inicial (medido: ningún crecimiento sobre 16 MB).
    const a = makeObject('a', await createPrimitiveMesh('sphere', { radius: 15, segments: 96 }));
    const b = { ...makeObject('b', await createPrimitiveMesh('sphere', { radius: 12, segments: 96 })), position: [8, 0, 0] as [number, number, number] };
    discardManifoldModule();
    const workers: FakeEngineWorker[] = [];
    const client = createEngineClient(() => {
      const w = new FakeEngineWorker();
      workers.push(w);
      return w;
    });
    setGrowRefusal({ aboveBytes: INITIAL_HEAP });
    const first = client.run(ctx(), 'boolean', { target: a, tools: [b], op: 'subtract' });
    const heavy = client.run(ctx(), 'hollow', { obj: heavyObj, options: { enabled: true, wallThickness: 1.2 } });
    const last = client.run(ctx(), 'boolean', { target: a, tools: [b], op: 'subtract' });
    expect(codeOf(await heavy.promise.catch((e) => e))).toBe('ENGINE_OUT_OF_MEMORY');
    const [r1, r2] = await Promise.all([first.promise, last.promise]);
    expect(r1.result!.mesh.indices.length).toBeGreaterThan(0);
    expect(r2.result!.mesh.indices.length).toBe(r1.result!.mesh.indices.length);
    // El Worker dañado se terminó; la liviana que esperaba detrás de la pesada siguió en el nuevo.
    expect(workers[0].terminated).toBe(true);
    expect(workers).toHaveLength(2);
    expect(workers[1].tasks).toEqual(['boolean']);
  }, 60_000);

  it('en proceso (sin Worker) el módulo dañado se descarta y el pedido siguiente usa uno nuevo', async () => {
    const obj = await sphere();
    discardManifoldModule();
    const client = createEngineClient(() => null);
    const damaged = await initManifoldEngine();
    setGrowRefusal({ aboveBytes: INITIAL_HEAP });
    const failed = client.run(ctx(), 'hollow', { obj, options: { enabled: true, wallThickness: 1.2 } });
    expect(failed.inWorker).toBe(false);
    expect(codeOf(await failed.promise.catch((e) => e))).toBe('ENGINE_OUT_OF_MEMORY');
    expect(() => getManifoldModule()).toThrow(); // descartado: nadie lo vuelve a usar

    setGrowRefusal(null);
    const ok = await client.run(ctx(), 'hollow', { obj, options: { enabled: true, wallThickness: 1.2 } }).promise;
    expect(ok.patches[0].patch.mesh?.indices.length).toBeGreaterThan(0);
    expect(getManifoldModule()).not.toBe(damaged);
  }, 60_000);
});
