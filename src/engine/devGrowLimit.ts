/**
 * @file src/engine/devGrowLimit.ts
 * @description Solo pruebas y desarrollo: simula que la plataforma no entrega más memoria a un WASM. Envuelve
 * `WebAssembly.Memory.prototype.grow` y, con un límite activo, lanza el mismo `RangeError` que V8 cuando el crecimiento
 * dejaría la memoria sobre ese tamaño (como un `VirtualAlloc` que falla). Se instala antes de que el motor envuelva
 * `grow` (`wasmGrowWatch`), así la vigilancia lo ve igual que un rechazo real. Ningún código de producción lo usa: el
 * Worker del motor lo instala solo bajo `import.meta.env.DEV` y atiende `DevGrowLimitMessage` (`engineWire.ts`), que
 * solo manda la prueba e2e `motor-memoria` (captura el Worker al crearse); `scripts/check-dev-hooks.mjs` comprueba que
 * nada de esto llega al build.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Marca del rechazo simulado (la busca `scripts/check-dev-hooks.mjs` en `dist/`). */
export const DEV_GROW_REFUSAL_MARK = 'kura-dev-grow-refusal';

/** Tipo de `DevGrowLimitMessage`, con que la prueba fija el límite en el Worker del motor (solo desarrollo). */
export const DEV_GROW_LIMIT_MESSAGE = 'kura-dev-grow-limit';

/** Límite simulado: rechaza los crecimientos que dejarían la memoria sobre `aboveBytes`, hasta `times` veces. */
export interface GrowRefusal {
  aboveBytes: number;
  /** Cuántos rechazos antes de volver a conceder (sin valor: todos). */
  times?: number;
}

const PAGE_BYTES = 65536;
let installed = false;
let active: GrowRefusal | null = null;
let left = Infinity;
let refusals = 0;

/** Envuelve `grow` una vez (sin límite activo se comporta igual que el original). */
export function installGrowRefusal(): void {
  if (installed || typeof WebAssembly === 'undefined') return;
  installed = true;
  const proto = WebAssembly.Memory.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'grow')!;
  const original = descriptor.value as (this: WebAssembly.Memory, delta: number) => number;
  const refusing = function grow(this: WebAssembly.Memory, delta: number): number {
    if (active && left > 0 && this.buffer.byteLength + delta * PAGE_BYTES > active.aboveBytes) {
      left--;
      refusals++;
      throw new RangeError(`WebAssembly.Memory.grow(): Maximum memory size exceeded (${DEV_GROW_REFUSAL_MARK})`);
    }
    return original.call(this, delta);
  };
  Object.defineProperty(proto, 'grow', { ...descriptor, value: refusing });
}

/** Activa (o quita, con `null`) el límite simulado. */
export function setGrowRefusal(refusal: GrowRefusal | null): void {
  active = refusal;
  left = refusal?.times ?? Infinity;
}

/** Rechazos simulados desde que se cargó el módulo (para medir). */
export function simulatedRefusals(): number {
  return refusals;
}
