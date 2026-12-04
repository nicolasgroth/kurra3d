/**
 * @file src/engine/manifoldLifecycle.ts
 * @description Ciclo de vida del módulo WASM de Manifold: carga perezosa (navegador, Worker y Node), vigilancia de su
 * memoria (`wasmGrowWatch`) y descarte cuando quedó dañado. Regla: un módulo en el que falló un crecimiento de memoria
 * no se vuelve a usar, y toda operación que corrió sobre él se descarta con `ENGINE_OUT_OF_MEMORY` aunque no haya
 * lanzado (un solo rechazo que Emscripten resolvió reintentando también cuenta: ante la duda no se entrega la malla).
 * Una operación que lanza `WebAssembly.RuntimeError` (acceso fuera de límites, «Aborted») también descarta el módulo.
 * El módulo descartado se vuelve a instanciar en el pedido siguiente; nadie guarda el módulo ni objetos `Manifold`
 * entre operaciones (cada una llama a `initManifoldEngine()`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import Module, { type ManifoldToplevel } from 'manifold-3d';
import { EngineError } from './engineErrors';
import { installGrowWatch, stopWatching, watchedGrowFailures, watchedMemoryFailed, watchMemoryByBuffer } from './wasmGrowWatch';

const PAGE_BYTES = 65536;

/** Promesa de la carga en curso (una sola a la vez). */
let manifoldPromise: Promise<ManifoldToplevel> | null = null;
/** Módulo ya inicializado y sano. */
let cachedModule: ManifoldToplevel | null = null;
/** Sube con cada descarte: una carga que termina después de un descarte no se cachea como actual. */
let generation = 0;

/**
 * `ArrayBuffer` del heap del módulo, por la API pública: `warpBatch` entrega los vértices como una vista
 * `Float64Array` sobre el heap (así los modifica en su lugar). No depende de los nombres minificados de la compilación.
 * Si la vista no es el heap (otra versión que copie), devuelve `null` y la vigilancia queda del lado seguro.
 */
function heapBufferOf(wasm: ManifoldToplevel): ArrayBufferLike | null {
  try {
    const probe = wasm.Manifold.tetrahedron();
    let buffer: ArrayBufferLike | null = null;
    try {
      probe.warpBatch((verts) => { buffer = verts.buffer; }).delete();
    } finally {
      probe.delete();
    }
    const heap = buffer as ArrayBufferLike | null;
    return heap && heap.byteLength >= PAGE_BYTES && heap.byteLength % PAGE_BYTES === 0 ? heap : null;
  } catch {
    return null;
  }
}

/** Carga, `setup()` e identificación de la memoria del módulo nuevo. */
async function loadModule(): Promise<ManifoldToplevel> {
  // Antes de instanciar: el primer crecimiento del heap ya pasa por la vigilancia.
  installGrowWatch();
  // En navegador/Vite se indica la ubicación del .wasm; en Node, Emscripten lo resuelve en node_modules.
  // Un Web Worker no tiene `window` pero sí `WorkerGlobalScope`: también es navegador.
  const isBrowser = typeof window !== 'undefined' || typeof (globalThis as { WorkerGlobalScope?: unknown }).WorkerGlobalScope !== 'undefined';
  const wasm = isBrowser
    ? await Module({ locateFile: () => new URL('manifold-3d/manifold.wasm', import.meta.url).href })
    : await Module();
  // Obligatorio en manifold-3d v3 para enlazar métodos de instancia, prototipos y TBB.
  wasm.setup();
  watchMemoryByBuffer(heapBufferOf(wasm));
  return wasm;
}

/**
 * Inicializa (o devuelve) el módulo de Manifold. Si el actual quedó dañado (falló un crecimiento de su memoria fuera
 * de una operación vigilada), lo descarta y carga uno nuevo.
 */
export async function initManifoldEngine(): Promise<ManifoldToplevel> {
  if (cachedModule && !watchedMemoryFailed()) return cachedModule;
  if (cachedModule) discardManifoldModule();
  if (!manifoldPromise) {
    const gen = generation;
    manifoldPromise = loadModule().then(
      (wasm) => {
        if (gen === generation) cachedModule = wasm;
        return wasm;
      },
      (err: unknown) => {
        // Limpia la promesa fallida para permitir reintentos limpios si falla la carga WASM.
        if (gen === generation) manifoldPromise = null;
        throw err;
      },
    );
  }
  return manifoldPromise;
}

/** Indica si el motor WASM Manifold ya se encuentra inicializado en memoria. */
export function isManifoldReady(): boolean {
  return cachedModule !== null;
}

/** Devuelve la instancia síncrona cacheada del módulo Manifold o lanza error si aún no se inicializó. */
export function getManifoldModule(): ManifoldToplevel {
  if (!cachedModule) throw new EngineError('ENGINE_NOT_READY');
  return cachedModule;
}

/** Descarta el módulo actual: el pedido siguiente instancia uno nuevo (su memoria se libera al dejar de usarse). */
export function discardManifoldModule(): void {
  generation++;
  cachedModule = null;
  manifoldPromise = null;
  stopWatching();
}

/** Error del WASM que deja el módulo en un estado desconocido (trampa de acceso fuera de límites, `abort()`). */
export function isWasmFatalError(err: unknown): boolean {
  if (typeof WebAssembly !== 'undefined' && err instanceof WebAssembly.RuntimeError) return true;
  return err instanceof Error && err.name === 'RuntimeError';
}

/** Lanza `ENGINE_OUT_OF_MEMORY` si el módulo actual ya perdió un crecimiento (su salida no es confiable). */
export function assertManifoldMemoryIntact(): void {
  if (watchedMemoryFailed()) throw new EngineError('ENGINE_OUT_OF_MEMORY');
}

/**
 * Ejecuta una operación del motor y aplica la regla de descarte: si falló algún crecimiento de la memoria de Manifold
 * mientras corría, descarta el módulo y lanza `ENGINE_OUT_OF_MEMORY` en vez de devolver el resultado (haya lanzado o
 * no); si lanzó un error fatal del WASM, descarta el módulo y relanza ese error.
 *
 * Medido el 4-dic-2026 (lote fix/motor-memoria-wasm): con memoria disponible la regla no da falsos positivos. En las
 * pruebas de `src/engine` y `src/core` (282 archivos, 2350 casos) hubo 158 crecimientos del heap en 30 procesos, hasta
 * 173 MB, y ninguno falló; las pruebas de rendimiento con modelos reales de 1,2 y 2,4 millones de triángulos también
 * pasan. Un solo rechazo que Emscripten resuelve reintentando (el resultado habría salido bien) se descarta igual:
 * ante la duda no se entrega la malla. No cubre una petición que supere el máximo del heap (65536 páginas, 4 GiB;
 * `getHeapMax` = 4294901760): ahí Emscripten devuelve falso sin llamar a `grow`, y solo pasa con operaciones que
 * necesitan unos 4 GiB de heap.
 */
export async function runGuardedEngineOperation<T>(operation: () => Promise<T> | T): Promise<T> {
  const before = watchedGrowFailures();
  const memoryFailed = () => watchedGrowFailures() !== before;
  let result: T;
  try {
    result = await operation();
  } catch (err) {
    if (memoryFailed()) {
      discardManifoldModule();
      throw new EngineError('ENGINE_OUT_OF_MEMORY');
    }
    if (isWasmFatalError(err)) discardManifoldModule();
    throw err;
  }
  if (memoryFailed()) {
    discardManifoldModule();
    throw new EngineError('ENGINE_OUT_OF_MEMORY');
  }
  return result;
}
