/**
 * @file src/engine/__tests__/meshRepairManyShells.perf.test.ts
 * @description Costo de Reparar con muchas partes (lote fix/reparar-tope-partes, criterio 5b): 2 000 cubos sueltos y un
 * cubo con hueco se reparan en menos de 1 s (medido: unos 250 ms), con el hueco conservado y sin nada sin verificar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { repairMeshData } from '../repair';
import { cubesMesh, holeAmongLoose } from './manyShellsFixtures';
import { volumesByShell } from './shellOrderUtils';

describe('Reparar con 2 000 partes', () => {
  it('2 000 cubos sueltos y un hueco: menos de 1 s', () => {
    const mesh = cubesMesh(holeAmongLoose(2002));
    repairMeshData(mesh);
    const t0 = performance.now();
    const { mesh: out, report } = repairMeshData(mesh);
    const ms = performance.now() - t0;
    expect(report.reorientedShells).toBe(0);
    expect(report.unverifiedShells).toBe(0);
    expect(volumesByShell(out).filter((v) => v < 0)).toHaveLength(1);
    expect(ms).toBeLessThan(1000);
  });
});
