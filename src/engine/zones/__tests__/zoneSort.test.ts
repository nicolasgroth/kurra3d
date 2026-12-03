/**
 * @file src/engine/zones/__tests__/zoneSort.test.ts
 * @description `orderByKey` da el mismo orden que el comparador exacto (empate: la posición), creciente y decreciente,
 * con claves casi iguales (dentro de un paso de la cuantización), repetidas y todas iguales.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { orderByKey } from '../zoneSort';

function reference(keys: Float64Array, descending: boolean): number[] {
  return Array.from(keys, (_, i) => i).sort((a, b) => (descending ? keys[b] - keys[a] : keys[a] - keys[b]) || a - b);
}

function sample(n: number, seed: number): Float64Array {
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  // Claves repetidas, casi iguales (1e-12 de diferencia) y dispersas.
  return Float64Array.from({ length: n }, (_, i) => (i % 7 === 0 ? 5 : i % 5 === 0 ? 5 + 1e-12 * (i % 3) : 200 * rand()));
}

describe('orderByKey', () => {
  it.each([false, true])('igual que el comparador exacto (decreciente: %s)', (descending) => {
    const keys = sample(5000, 7);
    expect(Array.from(orderByKey(keys, descending))).toEqual(reference(keys, descending));
  });

  it('claves todas iguales o vacías', () => {
    expect(Array.from(orderByKey(new Float64Array([3, 3, 3])))).toEqual([0, 1, 2]);
    expect(Array.from(orderByKey(new Float64Array(0)))).toEqual([]);
  });
});
