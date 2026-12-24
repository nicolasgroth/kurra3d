/**
 * @file src/store/__tests__/connectorCheckSlice.test.ts
 * @description Comprobación de conectores del corte con el cliente real del motor y un Worker simulado que atiende en
 * orden, de a una tarea: reemplazarla o abandonarla no termina el Worker ni reinicia otra operación, solo se aplica la
 * última, lo pedido detrás de una descartada termina bien y una ráfaga no reinicia el Worker en cadena. También el
 * cuadro de avance con Cancelar activo, el fallo sin aviso flotante y la tarea real con una malla abierta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEngineClient, type WorkerLike } from '../../core/operations/engineClient';
import type { EngineTaskRequest } from '../../core/operations/engineWire';
import { handleEngineRequest } from '../../core/operations/engineWorkerHost';
import type { CutConnectorCheckInput } from '../../engine/cutConnectorSuggest';
import { isEngineError } from '../../engine/engineErrors';
import type { SceneObject } from '../../types/kura';
import { setStoreEngineClient } from '../storeContext';
import { useKuraStore } from '../useKuraStore';
import { addBox, byId, resetStore, store } from './storeTestUtils';

/** Espera de la cancelación suave antes de reiniciar el Worker, acortada para la prueba. */
const GRACE_MS = 60;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Worker que atiende en orden; la tarea en curso termina solo al llamar a `finishOne` (o sola, con `auto`). */
class OrderedWorker implements WorkerLike {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  terminated = false;
  received: string[] = [];
  private queue: EngineTaskRequest[] = [];
  constructor(private auto: boolean) {}

  postMessage(message: unknown, transfer: Transferable[]): void {
    const req = structuredClone(message, { transfer }) as EngineTaskRequest;
    this.received.push(req.task);
    this.queue.push(req);
    if (this.auto) void this.finishOne();
  }

  async finishOne(): Promise<void> {
    const req = this.queue.shift();
    if (!req) return;
    await handleEngineRequest(req, (resp, tr) => {
      if (!this.terminated) this.onmessage?.({ data: structuredClone(resp, { transfer: tr }) } as MessageEvent);
    });
  }

  /** Termina lo que tiene en cola y desde ahora atiende solo. */
  async finishAll(): Promise<void> {
    this.auto = true;
    while (this.queue.length > 0) await this.finishOne();
  }

  terminate(): void {
    this.terminated = true;
  }
}

let workers: OrderedWorker[];
let box: SceneObject;
/** `auto` dice, para el Worker n-ésimo, si termina solo sus tareas. */
const useWorkers = (auto: (index: number) => boolean) => {
  workers = [];
  setStoreEngineClient(createEngineClient(() => {
    const worker = new OrderedWorker(auto(workers.length));
    workers.push(worker);
    return worker;
  }, { softCancelGraceMs: GRACE_MS }));
};
const input = (offset: number, extra: Partial<CutConnectorCheckInput> = {}): CutConnectorCheckInput => ({
  piece: box, axis: 'y', offset, type: 'dowel', params: { size: 2, depth: 3, tolerance: 0.25, count: 2 }, suggest: false, ...extra,
});
const received = () => workers.flatMap((w) => w.received);

beforeEach(async () => {
  setStoreEngineClient(null);
  await resetStore();
  box = await addBox(20);
});
afterEach(() => setStoreEngineClient(null));

describe('comprobación de conectores: reemplazar y abandonar no tocan el Worker', () => {
  it('con otra operación corriendo, varias reemplazadas no la terminan ni la reinician y su resultado llega', async () => {
    useWorkers((i) => i > 0);
    const hull = store().runConvexHull([box.id]);
    await sleep(0);
    expect(received()).toEqual(['convexHull']);
    const checks = [0, 1, 2, 3].map((offset) => store().checkConnectors(input(offset)));
    // La operación sigue mucho más que la espera: nada la corta.
    await sleep(GRACE_MS * 3);
    expect(workers).toHaveLength(1);
    expect(workers[0].terminated).toBe(false);
    expect(store().busyOperation).not.toBeNull();
    await workers[0].finishOne();
    const result = await hull;
    expect(result && byId(result.id)).toBeTruthy();
    expect((await Promise.all(checks)).map((c) => c.status)).toEqual(['replaced', 'replaced', 'replaced', 'done']);
    expect(received().filter((task) => task === 'convexHull')).toHaveLength(1);
  });

  it('abandonarla (cerrar el panel) con otra operación en curso tampoco la toca', async () => {
    useWorkers(() => false);
    const hull = store().runConvexHull([box.id]);
    await sleep(0);
    const check = store().checkConnectors(input(0));
    store().dropConnectorCheck();
    expect(await check).toEqual({ status: 'replaced' });
    expect(store().backgroundProgress).toBeNull();
    await sleep(GRACE_MS * 2);
    expect(workers[0].terminated).toBe(false);
    await workers[0].finishAll();
    expect(await hull).toBeTruthy();
    expect(workers).toHaveLength(1);
  });

  it('la respuesta para cortar llega antes que los máximos, y a la descartada no le llega nada', async () => {
    useWorkers(() => false);
    const late = vi.fn();
    const replaced = store().checkConnectors(input(1), late);
    const seen: unknown[] = [];
    const last = store().checkConnectors(input(2), (check) => seen.push([check.fits, check.limits, store().backgroundProgress]));
    await workers[0].finishAll();
    expect(await replaced).toEqual({ status: 'replaced' });
    expect(late).not.toHaveBeenCalled();
    // Con la respuesta dada ya no hay avance a la vista: los máximos llegan solos.
    expect(seen).toEqual([[true, null, null]]);
    const outcome = await last;
    expect(outcome.status === 'done' && outcome.check?.limits?.count).toBeGreaterThanOrEqual(2);
  });

  it('dejar los máximos a medias corta de inmediato: el pedido siguiente no espera por ellos', async () => {
    const start = performance.now();
    let release!: () => void;
    workers = [];
    // El primer Worker adelanta la respuesta y no termina nunca los máximos.
    setStoreEngineClient(createEngineClient(() => {
      const worker = new OrderedWorker(workers.length > 0);
      if (workers.length === 0) {
        worker.finishOne = () => new Promise((r) => {
          release = r;
          worker.onmessage?.({ data: { type: 'partial', id: 1, value: { fits: true } } } as MessageEvent);
        });
      }
      workers.push(worker);
      return worker;
    }, { softCancelGraceMs: 60_000 }));
    const answered = vi.fn();
    const check = store().checkConnectors(input(0), answered);
    void workers[0].finishOne();
    expect(answered).toHaveBeenCalledWith({ fits: true });
    store().dropConnectorCheck();
    expect(await check).toEqual({ status: 'replaced' });
    expect(await store().runConvexHull([box.id])).toBeTruthy();
    expect(performance.now() - start).toBeLessThan(5_000);
    release();
  });

  it('solo se aplica el resultado de la última, aunque las anteriores terminen después', async () => {
    useWorkers(() => false);
    const first = store().checkConnectors(input(1));
    const second = store().checkConnectors(input(2));
    const last = store().checkConnectors(input(3));
    await workers[0].finishAll();
    expect(await first).toEqual({ status: 'replaced' });
    expect(await second).toEqual({ status: 'replaced' });
    const outcome = await last;
    // El cubo va de 0 a 20: el centro de los conectores está en el plano del último pedido.
    expect(outcome.status === 'done' && outcome.check?.centers.map((c) => c[1])).toEqual([13, 13]);
    expect(workers).toHaveLength(1);
  });

  it('una operación pedida detrás de una descartada termina bien sin reiniciar si la descartada acaba a tiempo', async () => {
    useWorkers(() => false);
    void store().checkConnectors(input(0));
    store().dropConnectorCheck();
    const hull = store().runConvexHull([box.id]);
    await sleep(0);
    await workers[0].finishAll();
    expect(await hull).toBeTruthy();
    await sleep(GRACE_MS * 2);
    expect(workers).toHaveLength(1);
    expect(workers[0].terminated).toBe(false);
  });

  it('y también si la descartada no acaba: pasada la espera sigue en un Worker nuevo', async () => {
    useWorkers((i) => i > 0);
    void store().checkConnectors(input(0));
    store().dropConnectorCheck();
    const hull = await store().runConvexHull([box.id]);
    expect(hull && byId(hull.id)).toBeTruthy();
    expect(workers).toHaveLength(2);
    expect(workers[1].received).toEqual(['convexHull']);
    expect(store().busyOperation).toBeNull();
  });

  it('una ráfaga de reemplazos reinicia el Worker a lo más una vez y termina con la última', async () => {
    useWorkers((i) => i > 0);
    const burst = Array.from({ length: 15 }, (_, i) => store().checkConnectors(input(i / 4)));
    const outcomes = await Promise.all(burst);
    expect(outcomes.map((o) => o.status)).toEqual([...Array(14).fill('replaced'), 'done']);
    expect(workers).toHaveLength(2);
    // Al Worker nuevo solo llega la vigente: las descartadas no se repiten.
    expect(workers[1].received).toEqual(['connectorCheck']);
  });

  it('una ráfaga larga no reinicia por cada reemplazo: como mucho una vez por espera', async () => {
    useWorkers(() => false);
    const started = Date.now();
    const burst: Promise<{ status: string }>[] = [];
    for (let i = 0; i < 24; i++) {
      burst.push(store().checkConnectors(input(i / 8)));
      await sleep(GRACE_MS / 6);
    }
    const restarts = workers.length - 1;
    expect(restarts).toBeLessThanOrEqual(Math.floor((Date.now() - started) / GRACE_MS));
    expect(restarts).toBeLessThan(burst.length / 3);
    await workers.at(-1)!.finishAll();
    expect((await burst.at(-1)!).status).toBe('done');
  });
});

describe('comprobación de conectores: cuadro de avance, Cancelar y fallos', () => {
  it('sale en el cuadro con su fase y Cancelar activo; cancelarla responde ya y se puede volver a pedir', async () => {
    useWorkers((i) => i > 0);
    const check = store().checkConnectors(input(0));
    expect(store().backgroundProgress).toMatchObject({ name: 'connector_check', phase: 'connectors:check', cancellable: true });
    expect(store().cancelBusyOperation()).toBe(true);
    expect(await check).toEqual({ status: 'cancelled' });
    expect(store().backgroundProgress).toBeNull();
    // La cancelada no termina nunca: pasada la espera, la nueva sigue en un Worker nuevo.
    expect((await store().checkConnectors(input(0))).status).toBe('done');
    expect(workers).toHaveLength(2);
  });

  it('Cancelar con otro análisis en curso no lo reinicia: su resultado llega y se envía una sola vez', async () => {
    useWorkers(() => false);
    const orient = store().analyzeOrient(box.id);
    await sleep(0);
    const check = store().checkConnectors(input(0));
    expect(store().backgroundProgress?.name).toBe('connector_check');
    expect(store().cancelBusyOperation()).toBe(true);
    expect(await check).toEqual({ status: 'cancelled' });
    await sleep(GRACE_MS * 2);
    expect(workers[0].terminated).toBe(false);
    await workers[0].finishAll();
    expect(await orient).toBeTruthy();
    expect(received()).toEqual(['orientForPrint', 'connectorCheck']);
  });

  it('una malla abierta se rechaza con MESH_INVALID sin aviso flotante; reparada, responde (tarea real, en proceso)', async () => {
    const open = { ...box.mesh, indices: box.mesh.indices.slice(0, -3) };
    useKuraStore.setState({ objects: [{ ...box, mesh: open }], toasts: [] });
    const failed = await store().checkConnectors(input(0, { piece: byId(box.id)!, suggest: true }));
    expect(failed.status === 'failed' && isEngineError(failed.error) && failed.error.code).toBe('MESH_INVALID');
    expect(store().toasts).toEqual([]);
    expect(store().backgroundProgress).toBeNull();
    await store().repairObjectMesh(box.id);
    const done = await store().checkConnectors(input(0, { piece: byId(box.id)!, suggest: true }));
    expect(done).toMatchObject({ status: 'done', check: { fits: true, suggestion: { feasible: true } } });
  });

  it('el comando plane_cut sobre una malla abierta responde MESH_INVALID y deja la escena igual', async () => {
    const open = { ...box, mesh: { ...box.mesh, indices: box.mesh.indices.slice(0, -3) } };
    useKuraStore.setState({ objects: [open] });
    const res = await store().executeCommand({ id: 'c', command: 'plane_cut', params: { objectId: box.id, axis: 'z', offset: 0 } } as never);
    expect(res).toMatchObject({ ok: false, errorCode: 'MESH_INVALID' });
    expect(store().objects).toEqual([open]);
  });
});
