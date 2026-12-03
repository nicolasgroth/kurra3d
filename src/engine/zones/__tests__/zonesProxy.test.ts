/**
 * @file src/engine/zones/__tests__/zonesProxy.test.ts
 * @description Detección por ramas sobre una copia reducida (mallas grandes, criterio 11 de «Dividir por zonas»): con
 * el muñeco reducido a la mitad de sus triángulos, los planos hallados en la copia y aplicados a la malla completa
 * dan las mismas 6 zonas, con las fronteras en el cuello, los hombros y arriba de las piernas, todas `ok`, y lo mismo
 * en dos corridas. Bajo el tope de la copia no se reduce (con una malla chica: no depende del tamaño).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData } from '../../../types/kura';
import { resolveZonesForMesh } from '../resolveZones';
import type { ZoneRecipe, ZonesResult } from '../zoneTypes';
import { boxWithNubMesh, mannequinMesh } from './zoneFixtures';
import { boundaryBox, labelsHash, zoneAt, zoneComponents } from './zoneTestUtils';

const BRANCHES: ZoneRecipe = { method: 'branches', sensitivity: 0.1, edits: [] };

describe('zonas por ramas con copia reducida', () => {
  let mesh: MeshData;
  let triangles: number;
  let result: ZonesResult;

  beforeAll(async () => {
    mesh = await mannequinMesh();
    triangles = mesh.indices.length / 3;
    result = await resolveZonesForMesh(mesh, BRANCHES, { proxyTriangles: Math.floor(triangles / 2) });
  }, 60_000);

  it('busca en la copia y aplica a la malla completa: 6 zonas conexas sobre el 1 %', () => {
    expect(result.mesh.triangles).toBe(triangles);
    expect(result.mesh.detectedTriangles).toBeLessThanOrEqual(triangles / 2);
    expect(result.labels).toHaveLength(triangles);
    expect(result.zones).toHaveLength(6);
    result.zones.forEach((z, i) => {
      expect(z.areaPct).toBeGreaterThanOrEqual(1);
      expect(zoneComponents(mesh, result.labels, i)).toBe(1);
    });
  });

  it('las fronteras quedan en sus uniones, planas y ok en la malla completa', () => {
    const core = zoneAt(mesh, result, [0, 0, 70]);
    expect(core).toBe('z1');
    const head = boundaryBox(mesh, result, core, zoneAt(mesh, result, [0, 0, 137]));
    expect(head.min[2]).toBeGreaterThanOrEqual(100);
    expect(head.max[2]).toBeLessThanOrEqual(112);
    for (const s of [-1, 1]) {
      const arm = boundaryBox(mesh, result, core, zoneAt(mesh, result, [30 * s, 0, 40]));
      expect(Math.min(Math.abs(arm.min[0]), Math.abs(arm.max[0]))).toBeGreaterThanOrEqual(18);
      expect(Math.max(Math.abs(arm.min[0]), Math.abs(arm.max[0]))).toBeLessThanOrEqual(30);
      const leg = boundaryBox(mesh, result, core, zoneAt(mesh, result, [10 * s, 0, 10]));
      expect(leg.min[2]).toBeGreaterThanOrEqual(36);
      expect(leg.max[2]).toBeLessThanOrEqual(46);
    }
    expect(result.boundaries).toHaveLength(5);
    for (const b of result.boundaries) expect(b).toMatchObject({ status: 'ok', loops: 1, flat: true });
  });

  it('da lo mismo en dos corridas', async () => {
    const again = await resolveZonesForMesh(mesh, BRANCHES, { proxyTriangles: Math.floor(triangles / 2) });
    expect(labelsHash(again)).toBe(labelsHash(result));
  });

  it('bajo el tope de la copia no reduce', async () => {
    // No depende del tamaño: una malla chica con el tope justo en su cantidad de triángulos.
    const small = await boxWithNubMesh();
    const count = small.indices.length / 3;
    const exact = await resolveZonesForMesh(small, BRANCHES, { proxyTriangles: count });
    expect(exact.mesh.detectedTriangles).toBe(count);
  });
});
