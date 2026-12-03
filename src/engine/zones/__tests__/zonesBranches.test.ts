/**
 * @file src/engine/zones/__tests__/zonesBranches.test.ts
 * @description Criterios 1, 3 y 7 de «Dividir por zonas» (lote 1): el muñeco por ramas da 6 zonas (núcleo, cabeza,
 * dos brazos, dos piernas) con las fronteras en el cuello, en los hombros y arriba de las piernas, todas `ok`; dos
 * corridas iguales dan las mismas etiquetas e ids; ninguna zona queda bajo el 1 % del área y todas son conexas (una
 * caja con un saliente diminuto no da una zona para el saliente).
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

describe('zonas por ramas en el muñeco', () => {
  let mesh: MeshData;
  let result: ZonesResult;

  beforeAll(async () => {
    mesh = await mannequinMesh();
    result = await resolveZonesForMesh(mesh, BRANCHES);
  }, 60_000);

  it('da 6 zonas: núcleo, cabeza, dos brazos y dos piernas, todas conexas y sobre el 1 %', () => {
    expect(result.zones).toHaveLength(6);
    const core = zoneAt(mesh, result, [0, 0, 70]);
    const parts = {
      head: zoneAt(mesh, result, [0, 0, 137]),
      rightArm: zoneAt(mesh, result, [30, 0, 40]),
      leftArm: zoneAt(mesh, result, [-30, 0, 40]),
      rightLeg: zoneAt(mesh, result, [10, 0, 10]),
      leftLeg: zoneAt(mesh, result, [-10, 0, 10]),
    };
    expect(new Set([core, ...Object.values(parts)]).size).toBe(6);
    expect(result.zones[0].id).toBe('z1');
    expect(core).toBe('z1');
    result.zones.forEach((z, i) => {
      expect(z.areaPct).toBeGreaterThanOrEqual(1);
      expect(zoneComponents(mesh, result.labels, i)).toBe(1);
    });
  });

  it('pone cada frontera en su unión: cuello, hombros y arriba de las piernas, todas ok', () => {
    const core = zoneAt(mesh, result, [0, 0, 70]);
    const head = boundaryBox(mesh, result, core, zoneAt(mesh, result, [0, 0, 137]));
    expect(head.count).toBeGreaterThan(10);
    expect(head.min[2]).toBeGreaterThanOrEqual(100);
    expect(head.max[2]).toBeLessThanOrEqual(112);
    for (const s of [-1, 1]) {
      const arm = boundaryBox(mesh, result, core, zoneAt(mesh, result, [30 * s, 0, 40]));
      expect(arm.count).toBeGreaterThan(10);
      expect(Math.min(Math.abs(arm.min[0]), Math.abs(arm.max[0]))).toBeGreaterThanOrEqual(18);
      expect(Math.max(Math.abs(arm.min[0]), Math.abs(arm.max[0]))).toBeLessThanOrEqual(30);
      const leg = boundaryBox(mesh, result, core, zoneAt(mesh, result, [10 * s, 0, 10]));
      expect(leg.count).toBeGreaterThan(10);
      expect(leg.min[2]).toBeGreaterThanOrEqual(36);
      expect(leg.max[2]).toBeLessThanOrEqual(46);
    }
    expect(result.boundaries).toHaveLength(5);
    for (const b of result.boundaries) {
      expect(b.status).toBe('ok');
      expect(b.loops).toBe(1);
      expect(b.flat).toBe(true);
    }
    expect(result.canCut).toBe(true);
    expect(result.cutBlockers).toEqual([]);
  });

  it('da lo mismo en dos corridas (etiquetas e ids)', async () => {
    const again = await resolveZonesForMesh(mesh, BRANCHES);
    expect(labelsHash(again)).toBe(labelsHash(result));
    expect(again.zones.map((z) => z.id)).toEqual(result.zones.map((z) => z.id));
    expect(again.boundaries).toEqual(result.boundaries);
  }, 60_000);
});

describe('limpieza de zonas', () => {
  it('no deja una zona para un saliente diminuto: todas sobre el 1 % y conexas', async () => {
    const mesh = await boxWithNubMesh();
    const result = await resolveZonesForMesh(mesh, BRANCHES);
    expect(result.zones.length).toBeGreaterThanOrEqual(1);
    result.zones.forEach((z, i) => {
      expect(z.areaPct).toBeGreaterThanOrEqual(1);
      expect(zoneComponents(mesh, result.labels, i)).toBe(1);
    });
    const nubZone = zoneAt(mesh, result, [0, 0, 21]);
    const faceZone = zoneAt(mesh, result, [0, 5, 20]);
    expect(nubZone).toBe(faceZone);
  }, 60_000);
});
