/**
 * @file src/store/__tests__/realVolumeQueue.test.ts
 * @description Cola del volumen real (`../realVolumeRequest.ts`): al motor va un cálculo a la vez; un pedido que nadie
 * mira y sigue en la cola se quita sin llegar al motor; el que corre se cancela solo si es la única tarea del motor
 * (con otra corriendo o en cola termina y se recuerda, sin reiniciar el Worker); lo cancelado no se recuerda y volver
 * a la pieza lo calcula de nuevo; `failed` tampoco se recuerda (el pedido siguiente reintenta); dos que miran la misma pieza no se la quitan uno al otro.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEngineClient, isEngineCancelled } from '../../core/operations/engineClient';
import { measureEngineContext } from '../../core/operations/measureOperations';
import { FakeEngineWorker, waitFor } from '../../core/__tests__/fakeEngineWorker';
import type { RealVolume } from '../../engine/measure/realVolume';
import { computeMeshStats } from '../../engine/meshStats';
import type { MeshData, SceneObject, Vec3 } from '../../types/kura';
import { peekRealVolume, realVolumeWorkerRunner, setRealVolumeRunner, watchRealVolume, type RealVolumeJob } from '../realVolumeRequest';

/** Dos cubos de 10 mm en una malla sin unir (el segundo en `offset`); cada llamada crea una malla nueva. */
function cubes(offset: Vec3 = [5, 1, 2]): MeshData {
  const cube = ([x, y, z]: Vec3) => [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [0, 0, 10], [10, 0, 10], [10, 10, 10], [0, 10, 10]]
    .flatMap(([a, b, c]) => [a + x, b + y, c + z]);
  const f = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2];
  return { positions: new Float32Array([...cube([0, 0, 0]), ...cube(offset)]), indices: new Uint32Array([...f, ...f.map((i) => i + 8)]) };
}

const piece = (offset?: Vec3): Pick<SceneObject, 'mesh' | 'stats'> => {
  const mesh = cubes(offset);
  return { mesh, stats: computeMeshStats(mesh) };
};

const UNITED: RealVolume = { kind: 'united', sumMm3: 2000, realMm3: 1640, count: 2 };

/** Pedidos simulados: cada uno queda abierto hasta `finish`; `cancelable` decide qué responde `cancel()`. */
function fakeRunner(cancelable = true) {
  const jobs: Array<{ mesh: object; finish: (r: RealVolume) => void; cancel: ReturnType<typeof vi.fn> }> = [];
  const runner = vi.fn((mesh: object): RealVolumeJob => {
    let finish: (r: RealVolume) => void = () => {};
    const promise = new Promise<RealVolume>((res) => (finish = res));
    const cancel = vi.fn(() => cancelable);
    jobs.push({ mesh, finish, cancel });
    return { promise, cancel };
  });
  setRealVolumeRunner(runner);
  return { runner, jobs };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => setRealVolumeRunner());

describe('Cola del volumen real', () => {
  it('un cálculo a la vez; el que nadie mira y sigue en la cola se quita sin llegar al motor', async () => {
    const { runner, jobs } = fakeRunner();
    const a = piece(), b = piece([4, 0, 0]), c = piece([3, 0, 0]);
    const wa = watchRealVolume(a);
    const wb = watchRealVolume(b);
    const wc = watchRealVolume(c);
    expect(runner).toHaveBeenCalledTimes(1);
    wb.release();
    await tick();
    jobs[0].finish(UNITED);
    await expect(wa.promise).resolves.toEqual(UNITED);
    await tick();
    expect(runner.mock.calls.map(([m]) => m)).toEqual([a.mesh, c.mesh]);
    jobs[1].finish(UNITED);
    await expect(wc.promise).resolves.toEqual(UNITED);
    expect(peekRealVolume(b.mesh)).toBeUndefined();
  });

  it('el que corre se cancela al soltarlo; lo cancelado no se recuerda y volver a la pieza lo calcula de nuevo', async () => {
    const { runner, jobs } = fakeRunner(true);
    const a = piece(), b = piece([4, 0, 0]);
    const wa = watchRealVolume(a);
    const wb = watchRealVolume(b);
    wa.release();
    await tick();
    expect(jobs[0].cancel).toHaveBeenCalledTimes(1);
    // El siguiente no espera al cancelado.
    expect(runner.mock.calls.map(([m]) => m)).toEqual([a.mesh, b.mesh]);
    jobs[0].finish(UNITED);
    await tick();
    expect(peekRealVolume(a.mesh)).toBeUndefined();
    jobs[1].finish(UNITED);
    await wb.promise;
    const again = watchRealVolume(a);
    expect(runner).toHaveBeenCalledTimes(3);
    jobs[2].finish(UNITED);
    await expect(again.promise).resolves.toEqual(UNITED);
    expect(peekRealVolume(a.mesh)).toEqual(UNITED);
  });

  it('si cancelar perjudicaría a otra tarea, termina, se recuerda y el siguiente espera su turno', async () => {
    const { runner, jobs } = fakeRunner(false);
    const a = piece(), b = piece([4, 0, 0]);
    watchRealVolume(a).release();
    const wb = watchRealVolume(b);
    await tick();
    expect(jobs[0].cancel).toHaveBeenCalledTimes(1);
    expect(runner).toHaveBeenCalledTimes(1);
    jobs[0].finish(UNITED);
    await tick();
    expect(peekRealVolume(a.mesh)).toEqual(UNITED);
    expect(runner.mock.calls.map(([m]) => m)).toEqual([a.mesh, b.mesh]);
    jobs[1].finish(UNITED);
    await expect(wb.promise).resolves.toEqual(UNITED);
  });

  it('dos que miran la misma pieza (inspector y Medir): soltar uno no la cancela', async () => {
    const { runner, jobs } = fakeRunner(true);
    const a = piece();
    const inspector = watchRealVolume(a);
    const measure = watchRealVolume(a);
    expect(runner).toHaveBeenCalledTimes(1);
    inspector.release();
    inspector.release();
    await tick();
    expect(jobs[0].cancel).not.toHaveBeenCalled();
    jobs[0].finish(UNITED);
    await expect(measure.promise).resolves.toEqual(UNITED);
  });
  it('failed no se recuerda (puede ser pasajero): el pedido siguiente reintenta; limit sí se recuerda', async () => {
    const { runner, jobs } = fakeRunner();
    const a = piece(), b = piece([4, 0, 0]);
    const first = watchRealVolume(a);
    jobs[0].finish({ kind: 'failed', sumMm3: 2000, count: 2 });
    await expect(first.promise).resolves.toMatchObject({ kind: 'failed' });
    expect(peekRealVolume(a.mesh)).toBeUndefined();
    const retry = watchRealVolume(a);
    expect(runner).toHaveBeenCalledTimes(2);
    jobs[1].finish(UNITED);
    await expect(retry.promise).resolves.toEqual(UNITED);
    expect(peekRealVolume(a.mesh)).toEqual(UNITED);
    const limit = watchRealVolume(b);
    jobs[2].finish({ kind: 'limit', sumMm3: 2000, count: 2 });
    await limit.promise;
    expect(peekRealVolume(b.mesh)).toMatchObject({ kind: 'limit' });
  });

  it('soltar y volver a mirar en el mismo paso (React en modo estricto) no cancela ni repite el pedido', async () => {
    const { runner, jobs } = fakeRunner(true);
    const a = piece();
    watchRealVolume(a).release();
    const again = watchRealVolume(a);
    await tick();
    expect(jobs[0].cancel).not.toHaveBeenCalled();
    expect(runner).toHaveBeenCalledTimes(1);
    jobs[0].finish(UNITED);
    await expect(again.promise).resolves.toEqual(UNITED);
  });
});

describe('Cancelar en el Worker solo si no perjudica a otra tarea', () => {
  const mesh = cubes();

  it('única tarea del motor: cancelación suave, sin terminar el Worker', async () => {
    const workers: FakeEngineWorker[] = [];
    const client = createEngineClient(() => {
      const w = new FakeEngineWorker();
      w.hold = true;
      workers.push(w);
      return w;
    });
    const job = realVolumeWorkerRunner(() => client)(mesh);
    expect(job.cancel()).toBe(true);
    await expect(job.promise).rejects.toSatisfy(isEngineCancelled);
    expect(workers).toHaveLength(1);
    expect(workers[0].terminated).toBe(false);
    client.dispose();
  });

  it('con otra tarea en el motor no cancela: las dos terminan en el mismo Worker', async () => {
    const workers: FakeEngineWorker[] = [];
    const client = createEngineClient(() => {
      const w = new FakeEngineWorker();
      w.hold = true;
      workers.push(w);
      return w;
    });
    // Otra tarea que ya estaba en el motor (en la app, p. ej. una exportación o una operación del usuario).
    const other = client.run(measureEngineContext(), 'realVolume', { mesh: cubes([30, 0, 0]) });
    const job = realVolumeWorkerRunner(() => client)(mesh);
    expect(job.cancel()).toBe(false);
    await waitFor(() => workers[0].held.length === 2);
    workers[0].hold = false;
    for (const deliver of workers[0].held.splice(0)) deliver();
    await expect(other.promise).resolves.toMatchObject({ kind: 'none' });
    await expect(job.promise).resolves.toMatchObject({ kind: 'united', realMm3: expect.closeTo(1640, 6) });
    expect(workers).toHaveLength(1);
    expect(workers[0].terminated).toBe(false);
    client.dispose();
  });
});
