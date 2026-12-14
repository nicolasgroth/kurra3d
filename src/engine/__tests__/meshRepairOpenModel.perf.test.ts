/**
 * @file src/engine/__tests__/meshRepairOpenModel.perf.test.ts
 * @description Modelo abierto a propósito: toro de 400 000 triángulos sin un anillo de caras (dos agujeros de 16 mm) y
 * `maxHoleMm` de 1 mm. Lo único imperfecto son agujeros mayores que el máximo, así que el respaldo de soldadura gruesa no
 * corre: una sola reparación (una fase `repair:weld`), en menos de `MAX_MS`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { repairMeshData } from '../repair';
import { torusMesh } from './repairFixtures';

/** Tope de la reparación (ms; medido el 14-dic-2026: unos 2 000 ms; con el respaldo corriendo serían el doble). */
const MAX_MS = 4_000;

describe('Reparar: modelo grande abierto a propósito', () => {
  it('con agujeros mayores que maxHoleMm se repara una sola vez y a tiempo', () => {
    const NU = 800;
    const NV = 250;
    const torus = torusMesh(30, 8, NU, NV);
    // Sin los triángulos del primer anillo (los `2 · NV` primeros): quedan dos bordes circulares de 16 mm.
    const open: MeshData = { ...torus, indices: torus.indices.slice(NV * 6) };
    const phases: string[] = [];
    const t0 = performance.now();
    const { report } = repairMeshData(open, { maxHoleMm: 1, onProgress: (p) => phases.push(p) });
    const ms = performance.now() - t0;
    console.log(`toro abierto de ${open.indices.length / 3} triángulos: ${Math.round(ms)} ms`);
    expect(phases.filter((p) => p === 'repair:weld')).toHaveLength(1);
    expect(report.unfilledHoles).toHaveLength(2);
    expect(report.filledHoles).toBe(0);
    expect(ms).toBeLessThan(MAX_MS);
  }, 120_000);
});
