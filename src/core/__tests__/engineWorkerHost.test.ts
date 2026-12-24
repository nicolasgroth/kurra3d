/**
 * @file src/core/__tests__/engineWorkerHost.test.ts
 * @description Lado Worker del motor ante un módulo dañado, con la tarea y la carga de Manifold simuladas: atiende de a
 * una petición (en orden de llegada), un crecimiento fallido de la memoria vigilada se avisa como `fatal` solo a la que
 * estaba calculando (las que esperan siguen sin respuesta hasta su turno y el cliente las reencola), un
 * `WebAssembly.RuntimeError` también es fatal y un error común no; una respuesta que no se puede enviar no traba la
 * cola; el aviso se registra una sola vez.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installGrowWatch, onWatchedGrowFailure, stopWatching, watchMemoryByBuffer } from '../../engine/wasmGrowWatch';
import { handleEngineRequest } from '../operations/engineWorkerHost';
import { runEngineTaskInProcess } from '../operations/engineTasks';
import type { EngineTaskRequest, EngineTaskResponse } from '../operations/engineWire';
import { APP_BUILD_POLICY } from '../scene/sceneObjects';

vi.mock('../../engine/manifoldKernel', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../engine/manifoldKernel')>()),
  initManifoldEngine: vi.fn(async () => ({})),
}));
vi.mock('../operations/engineTasks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../operations/engineTasks')>()),
  runEngineTaskInProcess: vi.fn(),
}));
vi.mock('../../engine/wasmGrowWatch', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../engine/wasmGrowWatch')>();
  return { ...real, onWatchedGrowFailure: vi.fn(real.onWatchedGrowFailure) };
});

const runTask = vi.mocked(runEngineTaskInProcess);
const request = (id: number, task: string): EngineTaskRequest => ({ type: 'run', id, task, args: {}, policy: APP_BUILD_POLICY });

/** Hace fallar un crecimiento de una memoria vigilada (con la vigilancia «todas», como si fuera la de Manifold). */
function failGrow(): void {
  expect(() => new WebAssembly.Memory({ initial: 1, maximum: 1 }).grow(1)).toThrow(RangeError);
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => { resolve = r; });
  return { promise, resolve };
}

describe('Worker del motor: a quién se avisa un módulo dañado', () => {
  let posts: EngineTaskResponse[];
  const post = (response: EngineTaskResponse) => { posts.push(response); };
  const finals = (id: number) => posts.filter((p) => p.id === id && p.type !== 'progress');

  beforeEach(() => {
    posts = [];
    runTask.mockReset();
    installGrowWatch();
    watchMemoryByBuffer(null);
  });
  afterEach(() => stopWatching());

  it('falla la memoria mientras calcula una tarea: solo esa recibe fatal; la que espera corre después, sin aviso', async () => {
    const release = deferred();
    runTask.mockImplementation(async (_ctx, task) => {
      if (task === 'hollow') {
        failGrow();
        await release.promise; // el módulo dañado sigue «calculando» después del aviso
      }
      return { ok: task } as never;
    });
    const heavy = handleEngineRequest(request(1, 'hollow'), post);
    const light = handleEngineRequest(request(2, 'diagnoseMesh'), post);
    await vi.waitFor(() => expect(finals(1)).toHaveLength(1));
    expect(finals(1)[0]).toMatchObject({ type: 'error', id: 1, fatal: true, error: { kind: 'engine', code: 'ENGINE_OUT_OF_MEMORY' } });
    // De a una: la segunda todavía no empezó, así que no recibió nada (ni el aviso fatal).
    expect(posts.filter((p) => p.id === 2)).toEqual([]);

    release.resolve();
    await Promise.all([heavy, light]);
    // La tarea avisada no manda además su resultado; la siguiente termina normal.
    expect(finals(1)).toHaveLength(1);
    expect(finals(2)).toEqual([expect.objectContaining({ type: 'done', id: 2, result: { ok: 'diagnoseMesh' } })]);
    expect(runTask.mock.calls.map((c) => c[1])).toEqual(['hollow', 'diagnoseMesh']);
  });

  it('un WebAssembly.RuntimeError es fatal (el cliente reemplaza el Worker); un error común no', async () => {
    runTask.mockRejectedValueOnce(new WebAssembly.RuntimeError('memory access out of bounds'));
    await handleEngineRequest(request(3, 'hollow'), post);
    expect(finals(3)).toEqual([
      { type: 'error', id: 3, fatal: true, error: { kind: 'other', message: 'memory access out of bounds' } },
    ]);

    runTask.mockRejectedValueOnce(new Error('entrada inválida'));
    await handleEngineRequest(request(4, 'hollow'), post);
    expect(finals(4)).toEqual([{ type: 'error', id: 4, error: { kind: 'other', message: 'entrada inválida' } }]);
  });

  it('lo que la tarea adelanta sale antes que su resultado', async () => {
    runTask.mockImplementationOnce(async (ctx) => (ctx.onPartial?.({ fits: true }), { ok: true }) as never);
    await handleEngineRequest(request(9, 'connectorCheck'), post);
    expect(finals(9)).toEqual([{ type: 'partial', id: 9, value: { fits: true } }, expect.objectContaining({ type: 'done', id: 9 })]);
  });

  it('si enviar una respuesta lanza (p. ej. DataCloneError), la cola sigue con la petición siguiente', async () => {
    runTask.mockResolvedValue({ ok: true } as never);
    const broken = handleEngineRequest(request(7, 'diagnoseMesh'), () => { throw new Error('DataCloneError'); });
    await expect(broken).rejects.toThrow('DataCloneError');
    await handleEngineRequest(request(8, 'diagnoseMesh'), post);
    expect(finals(8)).toEqual([expect.objectContaining({ type: 'done', id: 8 })]);
  });

  it('un fallo de memoria sin tarea en curso no avisa a nadie, y el aviso se registra una sola vez', async () => {
    runTask.mockResolvedValue({ ok: true } as never);
    await handleEngineRequest(request(5, 'diagnoseMesh'), post);
    await handleEngineRequest(request(6, 'diagnoseMesh'), post);
    failGrow();
    expect(posts.filter((p) => p.type === 'error')).toEqual([]);
    // Se registra en el primer pedido del Worker y no en cada uno (aquí: a lo más una vez en dos pedidos).
    expect(vi.mocked(onWatchedGrowFailure).mock.calls.length).toBeLessThanOrEqual(1);
  });
});
