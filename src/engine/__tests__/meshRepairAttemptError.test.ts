/**
 * @file src/engine/__tests__/meshRepairAttemptError.test.ts
 * @description En `repairMeshData`, solo un error del motor (`EngineError`) cuenta como intento fallido y deja paso al
 * intento sin emparejar caras; cualquier otro error (un fallo de programación) se propaga en vez de esconderse.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { EngineError } from '../engineErrors';
import { repairMeshData } from '../repair/meshRepair';
import { touchingCubesMesh } from './repairFixtures';

const fail = vi.hoisted(() => ({ next: null as null | (() => Error) }));
vi.mock('../repair/repairShells', async (importOriginal) => {
  const real = await importOriginal<typeof import('../repair/repairShells')>();
  return {
    ...real,
    finishShells: (...args: Parameters<typeof real.finishShells>) => {
      const make = fail.next;
      fail.next = null;
      if (make) throw make();
      return real.finishShells(...args);
    },
  };
});

afterEach(() => {
  fail.next = null;
});

describe('intentos de reparación que fallan', () => {
  // Dos cubos que se tocan en una arista: el primer intento empareja caras, así que hay segundo intento.
  const mesh = touchingCubesMesh(2, 2, 1, 10);

  it('un EngineError en el primer intento deja paso al intento sin emparejar', () => {
    fail.next = () => new EngineError('MESH_REPAIR_EMPTY');
    const { report } = repairMeshData(mesh);
    expect(report.after.triangles).toBeGreaterThan(0);
  });

  it('otro error se propaga aunque el segundo intento pudiera salir bien', () => {
    fail.next = () => new TypeError('fallo de programación');
    expect(() => repairMeshData(mesh)).toThrow(TypeError);
  });
});
