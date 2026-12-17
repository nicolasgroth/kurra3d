/**
 * @file src/store/realVolumeRequest.ts
 * @description Volumen real de una pieza (partes que se cruzan unidas, `engine/measure/realVolume.ts`) pedido al
 * Worker del motor y recordado por malla. Las mallas son inmutables (cada edición crea otra) y el cálculo es por malla
 * local, así que mover, girar o escalar no lo repite. Sin pedir nada al Worker: una malla abierta, vacía o con un solo
 * cuerpo ya contado (`peekMeshBodies`, la cuenta que dejó la importación). Un fallo (del Worker, del WASM o la unión
 * que falla) no rechaza: resuelve `failed` con la suma y no se recuerda, porque puede ser pasajero y el pedido
 * siguiente lo intenta de nuevo; `none`, `united` y `limit` sí se recuerdan.
 * Cola propia: al motor va un cálculo a la vez; los demás esperan aquí. Quien mira una pieza (inspector, Medir) la
 * suelta al cambiar de pieza (`watchRealVolume`): un pedido que nadie mira y sigue en esta cola se quita; el que ya
 * corre se cancela en suave solo si es la única tarea del motor (ver `realVolumeWorkerRunner`), y lo cancelado no se
 * recuerda. `measure_object` del Command Bus nunca suelta el suyo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { getEngineClient, type EngineClientWithLoad } from '../core/operations/engineClient';
import { measureEngineContext } from '../core/operations/measureOperations';
import { cachedMeshBodies, peekMeshBodies } from '../core/scene/meshBodies';
import type { RealVolume } from '../engine/measure/realVolume';
import type { MeshData, SceneObject } from '../types/kura';

type MeshLike = Pick<MeshData, 'positions' | 'indices'>;
type Piece = Pick<SceneObject, 'mesh' | 'stats'>;

/** Un cálculo en el motor. */
export interface RealVolumeJob {
  promise: Promise<RealVolume>;
  /** Cancela si no perjudica a otra tarea del motor; true si canceló (su resultado ya no llega). */
  cancel(): boolean;
}

type Runner = (mesh: MeshLike) => RealVolumeJob;

/**
 * Pedido al Worker de `client`; solo posiciones e índices viajan (el cliente los copia y transfiere). Cancelar es la
 * cancelación suave del cliente, y solo si este es el único pedido del motor: la suave deja al Worker terminando el
 * cálculo descartado y, si otra tarea espera detrás más de `SOFT_CANCEL_GRACE_MS`, lo reinicia y la reencola. Con
 * otra tarea corriendo o en cola (una exportación, una operación del usuario) no se cancela: el cálculo termina y se
 * recuerda, y nadie más pierde su turno ni su Worker.
 */
export function realVolumeWorkerRunner(client: () => EngineClientWithLoad): Runner {
  return (mesh) => {
    const engine = client();
    const job = engine.run(measureEngineContext(), 'realVolume', { mesh: { positions: mesh.positions, indices: mesh.indices } });
    return {
      promise: job.promise,
      cancel: () => {
        if (engine.pendingCount() > 1) return false;
        job.cancel('soft');
        return true;
      },
    };
  };
}

const workerRunner = realVolumeWorkerRunner(getEngineClient);
let runner: Runner = workerRunner;

/** Solo pruebas: reemplaza el pedido al Worker (sin argumento vuelve al Worker) y vacía la cola. */
export function setRealVolumeRunner(next?: Runner): void {
  runner = next ?? workerRunner;
  for (const entry of [...waiting.splice(0), ...(running ? [running] : [])]) {
    entry.dropped = true;
    settle(entry, failedOf(entry.sumMm3));
  }
}

/** Un pedido vivo (en esta cola o en el motor) y cuántos lo miran. */
interface Entry {
  mesh: MeshLike;
  sumMm3: number;
  holders: number;
  promise: Promise<RealVolume>;
  resolve: (r: RealVolume) => void;
  job?: RealVolumeJob;
  /** Se quitó o canceló: su respuesta, si llega, se ignora. */
  dropped: boolean;
}

const done = new WeakMap<object, RealVolume>();
const live = new WeakMap<object, Entry>();
const waiting: Entry[] = [];
let running: Entry | null = null;

const failedOf = (sumMm3: number): RealVolume => ({ kind: 'failed', sumMm3 });

/** Hasta aquí se cuentan en el hilo principal los cuerpos de una malla sin cuenta guardada (unos pocos ms). */
const MAIN_THREAD_COUNT_TRIANGLES = 100_000;

/**
 * Si la pieza podría tener partes que se cruzan. Falso (malla abierta, vacía o un solo cuerpo): el volumen es la suma
 * de siempre y no se pide nada. Una malla grande solo se mira en la cuenta guardada (la de la importación): no se
 * recorre en el hilo principal.
 */
export function mayHaveCrossingParts(obj: Piece): boolean {
  if (!obj.stats.isManifold || obj.stats.triangles === 0) return false;
  let bodies = peekMeshBodies(obj.mesh);
  if (bodies === undefined && obj.stats.triangles <= MAIN_THREAD_COUNT_TRIANGLES) bodies = cachedMeshBodies(obj.mesh);
  return bodies === undefined || bodies === null || bodies > 1;
}

/** El resultado ya calculado para la malla, si lo hay. */
export function peekRealVolume(mesh: MeshLike): RealVolume | undefined {
  return done.get(mesh);
}

/** Cierra el pedido (resuelto, quitado o cancelado) y deja pasar al siguiente. */
function settle(entry: Entry, r: RealVolume): void {
  if (live.get(entry.mesh) === entry) live.delete(entry.mesh);
  if (running === entry) running = null;
  entry.resolve(r);
  pump();
}

function pump(): void {
  if (running) return;
  const next = waiting.shift();
  if (!next) return;
  running = next;
  try {
    const job = runner(next.mesh);
    next.job = job;
    job.promise.then(
      (r) => {
        if (next.dropped) return;
        if (r.kind !== 'failed') done.set(next.mesh, r);
        settle(next, r);
      },
      () => {
        if (!next.dropped) settle(next, failedOf(next.sumMm3));
      },
    );
  } catch {
    settle(next, failedOf(next.sumMm3));
  }
}

/** Ya no lo mira nadie: se quita de la cola o se cancela si corre (cuando no perjudica a otra tarea). */
function abandon(entry: Entry): void {
  if (entry.dropped || live.get(entry.mesh) !== entry) return;
  const queued = waiting.indexOf(entry);
  if (queued >= 0) waiting.splice(queued, 1);
  else if (running !== entry || !entry.job?.cancel()) return;
  entry.dropped = true;
  settle(entry, failedOf(entry.sumMm3));
}

/** Un pedido que se mira: `release` lo suelta (el inspector y Medir al cambiar de pieza o cerrarse). */
export interface RealVolumeWatch {
  promise: Promise<RealVolume>;
  release(): void;
}

const NOOP = (): void => {};

/**
 * Volumen real de la malla local de la pieza: del recuerdo, del pedido vivo o de uno nuevo en la cola. Al soltarlo
 * sin que nadie más lo mire, lo que se descarta resuelve `failed` sin recordarse (nadie espera ese valor).
 */
export function watchRealVolume(obj: Piece): RealVolumeWatch {
  const { mesh } = obj;
  const known = done.get(mesh);
  if (known) return { promise: Promise.resolve(known), release: NOOP };
  if (!mayHaveCrossingParts(obj)) return { promise: Promise.resolve({ kind: 'none', sumMm3: obj.stats.volumeMm3 }), release: NOOP };
  let entry = live.get(mesh);
  if (!entry) {
    let resolve: (r: RealVolume) => void = NOOP;
    const promise = new Promise<RealVolume>((r) => (resolve = r));
    entry = { mesh, sumMm3: obj.stats.volumeMm3, holders: 0, promise, resolve, dropped: false };
    live.set(mesh, entry);
    waiting.push(entry);
  }
  const held = entry;
  held.holders++;
  pump();
  let released = false;
  return {
    promise: held.promise,
    release: () => {
      if (released) return;
      released = true;
      // Un instante después: si en el mismo paso vuelve a mirarla (React en modo estricto desmonta y monta de nuevo),
      // el pedido sigue y no se cancela para pedirlo otra vez.
      if (--held.holders === 0) queueMicrotask(() => held.holders === 0 && abandon(held));
    },
  };
}

/** Como `watchRealVolume`, sin soltarlo nunca (`measure_object`: el pedido termina siempre). */
export function requestRealVolume(obj: Piece): Promise<RealVolume> {
  return watchRealVolume(obj).promise;
}
