/**
 * @file src/engine/__tests__/meshRepairCleanPath.test.ts
 * @description Caminos de Reparar sobre una malla limpia: el reintento de la reparación verificada (si Manifold no acepta
 * la malla limpia tal cual se repara por el camino completo), con el comprobador inyectado; y `keepCleanMesh`: quita los
 * restos sin volumen dejando el resto idéntico (posiciones, índices y normales), y lanza `MESH_REPAIR_EMPTY` si no
 * quedaría ninguna parte.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { isEngineError } from '../engineErrors';
import { diagnoseMesh, repairMeshData } from '../repair';
import { repairVerifiedWith } from '../repair/index';
import { keepCleanMesh } from '../repair/repairClean';
import { boxesMesh } from './repairFixtures';
import { mergeMeshes } from './repairEdgeFixtures';

const cube = (c: [number, number, number], s: number) => boxesMesh([{ c, s: [s, s, s] }]);

/** Comprobador falso: responde `answers` en orden (el último se repite) y cuenta las llamadas. */
function checker(...answers: boolean[]) {
  const calls: number[] = [];
  const accepts = async (m: Pick<MeshData, 'positions' | 'indices'>) => {
    calls.push(m.indices.length);
    return answers[Math.min(calls.length - 1, answers.length - 1)];
  };
  return { accepts, calls };
}

describe('Reparación verificada de una malla limpia: reintento por el camino completo', () => {
  it('si Manifold la acepta tal cual, sale igual y no se suelda nada', async () => {
    const m = cube([0, 0, 0], 10);
    const { accepts, calls } = checker(true);
    const phases: string[] = [];
    const v = await repairVerifiedWith(m, { onProgress: (p) => phases.push(p) }, accepts);
    expect(calls).toHaveLength(1);
    expect(phases).not.toContain('repair:weld');
    expect(v.mesh).toBe(m);
    expect(v.report.changed).toBe(false);
  });

  it('si Manifold la rechaza la primera vez, se repara por el camino completo y se acepta el resultado', async () => {
    const m = cube([0, 0, 0], 10);
    const { accepts, calls } = checker(false, true);
    const phases: string[] = [];
    const v = await repairVerifiedWith(m, { onProgress: (p) => phases.push(p) }, accepts);
    expect(calls).toHaveLength(2);
    // El camino completo suelda (`repair:weld`); el de malla limpia no.
    expect(phases.filter((p) => p === 'repair:weld')).toHaveLength(1);
    expect(v.report.after.closed).toBe(true);
  });

  it('si la rechaza también tras el camino completo, falla con MESH_REPAIR_FAILED', async () => {
    const { accepts, calls } = checker(false);
    const err = await repairVerifiedWith(cube([0, 0, 0], 10), {}, accepts).catch((e: unknown) => e);
    expect(isEngineError(err) && err.code).toBe('MESH_REPAIR_FAILED');
    expect(calls).toHaveLength(2);
  });

  it('con weldMm explícito no hay camino limpio ni reintento', async () => {
    const { accepts, calls } = checker(false);
    await repairVerifiedWith(cube([0, 0, 0], 10), { weldMm: 1e-3 }, accepts).catch(() => undefined);
    expect(calls).toHaveLength(1);
  });
});

describe('keepCleanMesh: restos de una malla limpia', () => {
  /** Cubo de 100 mm con normales propias y, detrás, un cubo cerrado de 0,08 mm (volumen bajo el piso de 0,001 mm³). */
  function cubeWithSpeck(): MeshData {
    const main = cube([0, 0, 0], 100);
    main.normals = Float32Array.from({ length: main.positions.length }, (_, i) => ((i * 7) % 11) / 10 - 0.5);
    const m = mergeMeshes(main, cube([200, 0, 0], 0.08));
    m.normals!.set(main.normals);
    return m;
  }

  it('el resto sin volumen se quita y lo demás queda idéntico, con sus normales', () => {
    const m = cubeWithSpeck();
    const before = diagnoseMesh(m);
    expect(before.clean).toBe(true);
    for (const r of [keepCleanMesh(m, before, false), repairMeshData(m)]) {
      expect(r.report.removedShells).toBe(1);
      expect(r.report.removedTinyShells).toBe(0);
      expect(r.report.changed).toBe(true);
      expect(Array.from(r.mesh.positions)).toEqual(Array.from(m.positions.slice(0, 24)));
      expect(Array.from(r.mesh.indices)).toEqual(Array.from(m.indices.slice(0, 36)));
      expect(Array.from(r.mesh.normals!)).toEqual(Array.from(m.normals!.slice(0, 24)));
      expect(r.report.after.shells).toBe(1);
    }
  });

  it('sin restos sale la misma malla (mismo objeto, normales incluidas)', () => {
    const m = cube([0, 0, 0], 100);
    const r = keepCleanMesh(m, diagnoseMesh(m), false);
    expect(r.mesh).toBe(m);
    expect(r.report.changed).toBe(false);
  });

  it('MESH_REPAIR_EMPTY si no quedaría ninguna parte', () => {
    // Dos láminas cerradas planas (los dos triángulos de arriba y los de abajo con la otra diagonal): sin volumen. Con una
    // sola parte no se quita nada, así que hacen falta dos.
    const sheet = (z: number): MeshData => ({
      positions: new Float32Array([0, 0, z, 10, 0, z, 10, 10, z, 0, 10, z]),
      indices: new Uint32Array([0, 1, 2, 0, 2, 3, 1, 0, 3, 1, 3, 2]),
    });
    const m = mergeMeshes(sheet(0), sheet(5));
    const err = (() => {
      try {
        keepCleanMesh(m, diagnoseMesh(m), false);
      } catch (e) {
        return e;
      }
    })();
    expect(isEngineError(err) && err.code).toBe('MESH_REPAIR_EMPTY');
  });
});
