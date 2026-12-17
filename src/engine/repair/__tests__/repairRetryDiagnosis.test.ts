/**
 * @file src/engine/repair/__tests__/repairRetryDiagnosis.test.ts
 * @description El reintento de la reparación verificada (Manifold no acepta la malla limpia tal cual y se repara por el
 * camino completo) reutiliza el diagnóstico de la entrada: `diagnoseMesh` corre una sola vez sobre la malla de entrada
 * (criterio 5 de `docs/diseno/REPARAR_REMATE.md`). Se cuenta con un espía sobre el módulo, sin tocar el código.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import type { MeshData } from '../../../types/kura';
import { boxesMesh } from '../../__tests__/repairFixtures';

const seen = vi.hoisted(() => ({ meshes: [] as unknown[] }));

vi.mock('../meshDiagnose', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../meshDiagnose')>();
  return {
    ...actual,
    diagnoseMesh: (...args: Parameters<typeof actual.diagnoseMesh>) => {
      seen.meshes.push(args[0]);
      return actual.diagnoseMesh(...args);
    },
  };
});

const { repairVerifiedWith } = await import('../index');

describe('Reintento de Reparar: un solo diagnóstico de la entrada', () => {
  it('con Manifold rechazando la malla limpia, la entrada se diagnostica una vez y el reintento sigue igual', async () => {
    const m: MeshData = boxesMesh([{ c: [0, 0, 0], s: [10, 10, 10] }]);
    let calls = 0;
    const accepts = async () => ++calls > 1;
    seen.meshes.length = 0;
    const phases: string[] = [];
    const v = await repairVerifiedWith(m, { onProgress: (p) => phases.push(p) }, accepts);
    expect(calls).toBe(2);
    expect(phases).toContain('repair:weld');
    expect(v.report.after.closed).toBe(true);
    expect(v.report.before.closed).toBe(true);
    expect(seen.meshes.filter((x) => x === m)).toHaveLength(1);
  });
});
