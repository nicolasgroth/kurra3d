/**
 * @file src/store/realVolumeRequest.ts
 * @description Volumen real de una pieza (partes que se cruzan unidas, `engine/measure/realVolume.ts`) pedido al
 * Worker del motor y recordado por malla. Las mallas son inmutables (cada edición crea otra) y el cálculo es por malla
 * local, así que mover, girar o escalar no lo repite. Sin pedir nada al Worker: una malla abierta, vacía o con un solo
 * cuerpo ya contado (`peekMeshBodies`, la cuenta que dejó la importación). Un fallo del Worker o del WASM no rechaza:
 * resuelve `failed` con la suma (y no se recuerda, para que un pedido posterior lo intente de nuevo).
 * Lo usan el inspector, Medir y `measure_object` del Command Bus.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { getEngineClient } from '../core/operations/engineClient';
import type { OperationContext } from '../core/operations/operationTypes';
import { cachedMeshBodies, peekMeshBodies } from '../core/scene/meshBodies';
import { createKeyedNaming } from '../core/scene/resultNames';
import { APP_BUILD_POLICY, makeId } from '../core/scene/sceneObjects';
import type { RealVolume } from '../engine/measure/realVolume';
import type { MeshData, SceneObject } from '../types/kura';

type MeshLike = Pick<MeshData, 'positions' | 'indices'>;
type Piece = Pick<SceneObject, 'mesh' | 'stats'>;

/** Contexto de las tareas de solo lectura de medición (no crean objetos: los nombres no se usan). */
export const measureEngineContext = (): OperationContext => ({
  policy: APP_BUILD_POLICY,
  newId: () => makeId('mesh'),
  naming: createKeyedNaming((key) => key, { color: (hex) => hex, structure: (_r, id) => id }),
});

type Runner = (mesh: MeshLike) => Promise<RealVolume>;

/** Solo posiciones e índices viajan al Worker (el cliente los copia y transfiere). */
const workerRunner: Runner = (mesh) =>
  getEngineClient().run(measureEngineContext(), 'realVolume', { mesh: { positions: mesh.positions, indices: mesh.indices } }).promise;

let runner: Runner = workerRunner;

/** Solo pruebas: reemplaza el pedido al Worker (sin argumento vuelve al Worker). */
export function setRealVolumeRunner(next?: Runner): void {
  runner = next ?? workerRunner;
}

const done = new WeakMap<object, RealVolume>();
const pending = new WeakMap<object, Promise<RealVolume>>();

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

/** Volumen real de la malla local de la pieza: del recuerdo, del pedido en curso o de un pedido nuevo al Worker. */
export function requestRealVolume(obj: Piece): Promise<RealVolume> {
  const { mesh } = obj;
  const known = done.get(mesh);
  if (known) return Promise.resolve(known);
  if (!mayHaveCrossingParts(obj)) return Promise.resolve({ kind: 'none', sumMm3: obj.stats.volumeMm3 });
  let job = pending.get(mesh);
  if (!job) {
    job = runner(mesh).then(
      (r) => {
        done.set(mesh, r);
        return r;
      },
      (): RealVolume => ({ kind: 'failed', sumMm3: obj.stats.volumeMm3 }),
    ).finally(() => pending.delete(mesh));
    pending.set(mesh, job);
  }
  return job;
}
