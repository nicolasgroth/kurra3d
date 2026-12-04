/**
 * @file src/engine/wasmGrowWatch.ts
 * @description Vigila si la memoria del WASM de Manifold pudo crecer. Cuando el sistema no entrega memoria,
 * `_emscripten_resize_heap` de Emscripten se traga el `RangeError` de `WebAssembly.Memory.grow`, `malloc` devuelve
 * nulo y Manifold escribe sobre la dirección 0: el resultado puede salir dañado sin error y el módulo queda inservible
 * (diagnóstico de 4-dic-2026). Esta capa envuelve la API estándar `WebAssembly.Memory.prototype.grow` antes de instanciar
 * el módulo y registra cada crecimiento fallido de la memoria vigilada, sin depender de lanzar para avisar: devuelve el
 * mismo valor o relanza el mismo error que el original, para cualquier memoria. Solo cuenta los fallos de la memoria de
 * Manifold, que se identifica por su `ArrayBuffer` (ver `watchMemoryByBuffer`); los demás WASM del ámbito no se marcan
 * (meshoptimizer ni siquiera pasa por aquí: crece con la instrucción `memory.grow` desde dentro del WASM).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

type GrowFn = (this: WebAssembly.Memory, delta: number) => number;

let installed = false;
// Referencias débiles: la vigilancia nunca retiene el heap de un módulo descartado (ni el de una copia vieja de este
// módulo, p. ej. tras una recarga en caliente, cuya capa sigue envolviendo `grow`).
/** `ArrayBuffer` de la memoria a vigilar mientras todavía no se la ve crecer (identificación perezosa). */
let pendingBuffer: WeakRef<ArrayBufferLike> | null = null;
/** Memoria vigilada (la de Manifold), o `null` si aún no creció desde que se identificó. */
let watched: WeakRef<WebAssembly.Memory> | null = null;
/** Sin identificación posible (otra versión de la librería): cuenta los fallos de cualquier memoria crecida desde JS. */
let watchAll = false;
/** Fallos de la memoria vigilada actual. */
let currentFailures = 0;
/** Fallos de todas las memorias vigiladas hasta hoy (monotónico: el guardián compara antes y después). */
let totalFailures = 0;
let listener: (() => void) | null = null;

function readBuffer(memory: WebAssembly.Memory): ArrayBufferLike | null {
  try {
    return memory.buffer;
  } catch {
    return null; // `this` no es una memoria: el original lanzará su propio TypeError
  }
}

/**
 * Envuelve `WebAssembly.Memory.prototype.grow` una sola vez por ámbito. Hay que llamarla antes de instanciar Manifold:
 * el pegamento de Emscripten llama `wasmMemory.grow(páginas)` y llega aquí por el prototipo.
 */
export function installGrowWatch(): void {
  if (installed || typeof WebAssembly === 'undefined') return;
  installed = true;
  const proto = WebAssembly.Memory.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'grow');
  if (!descriptor || typeof descriptor.value !== 'function') return;
  const original = descriptor.value as GrowFn;
  const grow = function grow(this: WebAssembly.Memory, delta: number): number {
    if (watched === null && pendingBuffer !== null && readBuffer(this) === pendingBuffer.deref()) {
      watched = new WeakRef(this);
      pendingBuffer = null;
    }
    try {
      return original.call(this, delta);
    } catch (err) {
      if (watchAll || this === watched?.deref()) recordFailure();
      throw err;
    }
  };
  Object.defineProperty(proto, 'grow', { ...descriptor, value: grow });
}

function recordFailure(): void {
  currentFailures++;
  totalFailures++;
  try {
    listener?.();
  } catch {
    // El aviso nunca cambia lo que ve el pegamento de Emscripten.
  }
}

/**
 * Vigila la memoria cuyo `ArrayBuffer` actual es `buffer` (el heap de un módulo recién creado). La memoria queda
 * identificada en su próximo crecimiento, antes de evaluarlo: el primer `grow` que la toca todavía ve ese buffer.
 * Con `null` (no se pudo identificar) vigila cualquier memoria que crezca desde JS, del lado seguro.
 */
export function watchMemoryByBuffer(buffer: ArrayBufferLike | null): void {
  watched = null;
  pendingBuffer = buffer ? new WeakRef(buffer) : null;
  watchAll = buffer === null;
  currentFailures = 0;
}

/** Deja de vigilar (módulo descartado): suelta la referencia a su memoria para que se pueda liberar. */
export function stopWatching(): void {
  watched = null;
  pendingBuffer = null;
  watchAll = false;
  currentFailures = 0;
}

/** Algún crecimiento de la memoria vigilada falló desde que se vigila: el módulo no se debe volver a usar. */
export function watchedMemoryFailed(): boolean {
  return currentFailures > 0;
}

/** Contador monotónico de crecimientos fallidos de memorias vigiladas (comparar antes y después de una operación). */
export function watchedGrowFailures(): number {
  return totalFailures;
}

/** Llamado en el acto (dentro del `grow`) cada vez que falla un crecimiento vigilado; `null` lo quita. */
export function onWatchedGrowFailure(fn: (() => void) | null): void {
  listener = fn;
}

/** La memoria de Manifold ya quedó identificada (creció al menos una vez desde que se vigila). */
export function isWatchedMemoryBound(): boolean {
  return watched !== null;
}
