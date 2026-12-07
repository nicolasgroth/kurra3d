/**
 * @file src/engine/zones/zoneFingerprint.ts
 * @description Huella exacta de una malla para «Dividir por zonas»: hash de 64 bits (dos carriles de MurmurHash3 de
 * 32 bits con semillas distintas) de todos los índices y de los bits de todas las posiciones, en O(n). Es la clave del
 * caché de la detección base y la que da `ZONES_STALE`: cualquier vértice movido o triángulo cambiado la cambia. La
 * huella muestreada de `meshFingerprint.ts` (O(1), la usan otras funciones) no sirve aquí: salta valores intermedios.
 * También mezcla la versión de la detección (`ZONES_DETECTION_VERSION`): una receta guardada (p. ej. por un cliente
 * MCP) con la huella de una detección anterior, cuyas zonas pueden ser otras, da `ZONES_STALE` en vez de aplicarse
 * en silencio sobre zonas que cambiaron.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';

/**
 * Versión de la detección de zonas. Súbela cuando la misma malla y la misma receta pasen a dar otras zonas (ids o
 * etiquetas). 2: en «Ramas» solo se divide el cuerpo suelto principal (consulta 18).
 */
export const ZONES_DETECTION_VERSION = 2;

const C1 = 0xcc9e2d51;
const C2 = 0x1b873593;

/** Mezcla final de MurmurHash3 (avalancha de los 32 bits). */
function fmix(h: number): number {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Carriles del hash: dos estados de MurmurHash3 de 32 bits con semillas distintas. */
class Lanes {
  a = 0x9747b28c;
  b = 0x5bd1e995;
  words = 0;

  add(words: Uint32Array): void {
    let { a, b } = this;
    for (let i = 0; i < words.length; i++) {
      let k = Math.imul(words[i], C1);
      k = (k << 15) | (k >>> 17);
      k = Math.imul(k, C2);
      a ^= k;
      a = (a << 13) | (a >>> 19);
      a = (Math.imul(a, 5) + 0xe6546b64) | 0;
      // El segundo carril mezcla la misma palabra con su posición: dos permutaciones no chocan a la vez en ambos.
      let m = Math.imul(words[i] ^ i, C2);
      m = (m << 17) | (m >>> 15);
      m = Math.imul(m, C1);
      b ^= m;
      b = (b << 11) | (b >>> 21);
      b = (Math.imul(b, 5) + 0x38495ab5) | 0;
    }
    this.a = a;
    this.b = b;
    this.words += words.length;
  }

  digest(): string {
    const a = fmix(this.a ^ this.words);
    const b = fmix(this.b ^ this.words ^ a);
    return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
  }
}

/** Palabras de 32 bits de un arreglo tipado (sin copiar si ya es de 4 bytes por valor). */
function wordsOf(values: Float32Array | Uint32Array): Uint32Array {
  return values instanceof Uint32Array ? values : new Uint32Array(values.buffer, values.byteOffset, values.length);
}

/** `"<triángulos>:<hash hex de 64 bits>"` de todos los índices y posiciones de `mesh` y de la versión de la detección. */
export function zonesMeshFingerprint(mesh: MeshData): string {
  const lanes = new Lanes();
  lanes.add(new Uint32Array([mesh.indices.length, mesh.positions.length, ZONES_DETECTION_VERSION]));
  lanes.add(wordsOf(mesh.indices));
  lanes.add(wordsOf(mesh.positions));
  return `${Math.floor(mesh.indices.length / 3)}:${lanes.digest()}`;
}
