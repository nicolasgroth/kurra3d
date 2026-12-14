/**
 * @file src/engine/__tests__/meshRepairPlate.perf.test.ts
 * @description Placa de 19 881 cubos de 2 mm (141 × 141 con 3 mm de paso, 423 mm): Reparar no quita nada ni falla, con y
 * sin `removeTinyShells`, y el diagnóstico dice 0 diminutos (ninguna parte mide menos del 1 % de la más grande). Cada
 * reparación tarda menos de `MAX_MS`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { diagnoseMesh, repairMeshData } from '../repair';
import { boxesMesh, plateBoxes } from './repairFixtures';

/** Tope de cada reparación de la placa (ms; medido: unos 1 100 ms). */
const MAX_MS = 3_000;

describe('Reparar: placa de 19 881 cubos de 2 mm', () => {
  it('no quita nada ni falla, con y sin la opción; 0 diminutos', () => {
    const plate = boxesMesh(plateBoxes(141, 2, 3));
    expect(diagnoseMesh(plate).tinyShells).toBe(0);
    for (const removeTinyShells of [false, true]) {
      const t0 = performance.now();
      const { mesh, report } = repairMeshData(plate, { removeTinyShells });
      const ms = performance.now() - t0;
      expect(ms).toBeLessThan(MAX_MS);
      expect(report.removedShells).toBe(0);
      expect(mesh.indices.length).toBe(19_881 * 36);
    }
  }, 300_000);
});
