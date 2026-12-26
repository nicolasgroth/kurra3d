/**
 * @file src/engine/scopedHandles.ts
 * @description Objetos de Manifold (WASM) que se liberan al salir de un bloque, también si algo falla a medio camino.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

/** Algo que ocupa memoria WASM hasta que se libera. */
export interface Handle { delete(): void }

type Note = <H extends Handle>(handle: H) => H;

/**
 * Corre `run` y libera lo que anotó: con `own`, siempre al salir; con `hand`, solo si `run` falla (es lo que entrega, y
 * desde ahí es de quien lo recibe).
 */
export function scopedHandles<T>(run: (own: Note, hand: Note) => T): T {
  const owned: Handle[] = [], handed: Handle[] = [];
  const noteIn = (list: Handle[]): Note => (handle) => {
    list.push(handle);
    return handle;
  };
  try {
    return run(noteIn(owned), noteIn(handed));
  } catch (err) {
    for (const h of handed) h.delete();
    throw err;
  } finally {
    for (const h of owned) h.delete();
  }
}
