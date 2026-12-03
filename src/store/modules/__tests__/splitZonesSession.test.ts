/**
 * @file src/store/modules/__tests__/splitZonesSession.test.ts
 * @description Concurrencia de «Dividir por zonas» en la app: las detecciones no se cancelan entre sí, y al apagar el
 * módulo se cancelan en suave, sin terminar el Worker compartido: otra tarea que estaba corriendo en él no se reenvía
 * a un Worker nuevo (no vuelve a empezar).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { createEngineClient, isEngineCancelled, type WorkerLike } from '../../../core/operations/engineClient';
import { createRecordingNaming } from '../../../core/operations/engineWire';
import { APP_BUILD_POLICY } from '../../../core/scene/sceneObjects';
import { makeObject } from '../../../engine/__tests__/geometryTestUtils';
import { finishRunningDetection, resetSplitZonesSession, setRunningDetection } from '../splitZones/splitZonesSession';

/** Worker que recibe y nunca responde (un cálculo largo en curso). */
class BusyWorker implements WorkerLike {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  received = 0;
  terminated = false;
  postMessage(): void {
    this.received++;
  }
  terminate(): void {
    this.terminated = true;
  }
}

const ctx = () => ({ policy: APP_BUILD_POLICY, newId: () => 'x', naming: createRecordingNaming().naming });
const tetra = () => ({ positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]), indices: new Uint32Array([0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]) });
const args = (id: string) => ({ target: makeObject(id, tetra()), recipe: { method: 'branches' as const, sensitivity: 0.1, edits: [] }, options: {} });

describe('detecciones en curso', () => {
  it('no se cancelan entre sí; apagar las cancela en suave sin reiniciar otra tarea del Worker', async () => {
    const workers: BusyWorker[] = [];
    const client = createEngineClient(() => {
      const w = new BusyWorker();
      workers.push(w);
      return w;
    });
    // Otra área ocupa el Worker; detrás, dos detecciones del mismo objeto y una de otro.
    const other = client.run(ctx(), 'detectZones', args('otra'));
    const jobs = [client.run(ctx(), 'detectZones', args('a')), client.run(ctx(), 'detectZones', args('a')), client.run(ctx(), 'detectZones', args('b'))];
    const outcomes = jobs.map((j) => j.promise.then(() => 'ok', (e: unknown) => (isEngineCancelled(e) ? 'cancelled' : 'error')));
    for (const job of jobs) setRunningDetection(job);
    // Ninguna canceló a otra.
    const settled = await Promise.race([Promise.all(outcomes).then(() => 'settled'), new Promise((r) => setTimeout(() => r('pending'), 20))]);
    expect(settled).toBe('pending');
    finishRunningDetection(jobs[2]);
    resetSplitZonesSession();
    expect(await Promise.all(outcomes.slice(0, 2))).toEqual(['cancelled', 'cancelled']);
    // Un solo Worker, sin terminar, y la otra tarea no se reenvió (no volvió a empezar).
    expect(workers).toHaveLength(1);
    expect(workers[0].terminated).toBe(false);
    expect(workers[0].received).toBe(4);
    jobs[2].cancel('soft');
    other.cancel('soft');
    await Promise.allSettled([other.promise, ...jobs.map((j) => j.promise)]);
    client.dispose();
  });
});
