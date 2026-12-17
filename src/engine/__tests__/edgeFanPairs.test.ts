/**
 * @file src/engine/__tests__/edgeFanPairs.test.ts
 * @description Pruebas unitarias de `pairEdgeFan`: casos que no se emparejan (menos de 4 caras, número impar, sentidos
 * que no alternan, arista de largo cero), un abanico de 4 caras con sus parejas esperadas y caras coincidentes a través
 * de la vuelta de 2π a 0.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { pairEdgeFan } from '../repair/edgeFanPairs';

// Arista del vértice 0 (origen) al 1 (z = 1). Cada cara `h` tiene su vértice opuesto 2 + h en el ángulo `angles[h]`
// alrededor de z; `fwd[h]` dice si recorre la arista de 0 a 1.
function fan(angles: number[], fwd: boolean[], hiZ = 1) {
  const p = [0, 0, 0, 0, 0, hiZ, ...angles.flatMap((a) => [Math.cos(a), Math.sin(a), 0.5])];
  const hes = angles.map((_, h) => h);
  return (tolMm: number) => pairEdgeFan(p, 0, 1, hes, (h) => (fwd[h] ? 0 : 1), (h) => 2 + h, tolMm);
}

const Q = Math.PI / 2;

describe('pairEdgeFan', () => {
  it('cuatro caras alternadas: cada cara que recorre 1 → 0 se empareja con la siguiente por ángulo', () => {
    expect(fan([0, Q, 2 * Q, 3 * Q], [true, false, true, false])(1e-6)).toEqual([
      [1, 2],
      [3, 0],
    ]);
  });

  it('menos de 4 caras, número impar o sentidos que no alternan: null', () => {
    expect(fan([0, 2 * Q], [true, false])(1e-6)).toBeNull();
    expect(fan([0, 1, 2, 3, 4], [true, false, true, false, true])(1e-6)).toBeNull();
    expect(fan([0, Q, 2 * Q, 3 * Q], [true, true, false, false])(1e-6)).toBeNull();
  });

  it('arista de largo cero: null', () => {
    expect(fan([0, Q, 2 * Q, 3 * Q], [true, false, true, false], 0)(1e-6)).toBeNull();
  });

  it('caras coincidentes a través de 2π: se juntan y, en el empate, va primero la que cierra', () => {
    // La cara 3 está a −1e-7 rad (≈ 2π) de la 0. Juntas, el orden es 0 (cierra), 3, 1, 2: alterna.
    const tie = fan([0, Q, 2 * Q, -1e-7], [true, true, false, false]);
    expect(tie(1e-3)).toEqual([
      [3, 1],
      [2, 0],
    ]);
    // Con una tolerancia menor que su separación no son coincidentes: 0, 1, 2, 3 no alterna.
    expect(tie(1e-9)).toBeNull();
  });
});
