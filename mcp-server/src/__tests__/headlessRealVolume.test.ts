/**
 * @file mcp-server/src/__tests__/headlessRealVolume.test.ts
 * @description Volumen real sin la app recordado por malla (`../headlessRealVolume.ts`): repetir `kura_measure_object`
 * sobre el mismo objeto no repite la unión; un objeto con otra malla sí se calcula; un `failed` no se recuerda.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import { initManifoldEngine } from '../../../src/engine/manifoldKernel';
import { makeObject } from '../../../src/engine/__tests__/geometryTestUtils';
import { concat } from '../../../src/engine/split/__tests__/crossedShellsFixtures';
import type { MeshData } from '../../../src/types/kura';
import { session, text } from './mcpSessionTestUtils.js';

const calls = vi.hoisted(() => ({ n: 0, fail: false }));
vi.mock('../../../src/engine/measure/realVolume', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../src/engine/measure/realVolume')>();
  return {
    ...real,
    computeRealVolume: (...args: Parameters<typeof real.computeRealVolume>) => {
      calls.n++;
      return calls.fail ? Promise.resolve({ kind: 'failed' as const, sumMm3: 2000, count: 2 }) : real.computeRealVolume(...args);
    },
  };
});

async function crossedCubes(): Promise<MeshData> {
  const w = await initManifoldEngine();
  const a = w.Manifold.cube([10, 10, 10], false);
  const b = w.Manifold.cube([10, 10, 10], false).translate([5, 1, 2]);
  try {
    return concat([{ m: a }, { m: b }]);
  } finally {
    a.delete();
    b.delete();
  }
}

describe('kura_measure_object sin la app: recuerdo por malla', () => {
  it('medir dos veces el mismo objeto calcula la unión una vez; otro objeto, otra', async () => {
    const s = await session();
    s.headless.addObject({ ...makeObject('a', await crossedCubes()), name: 'A' });
    s.headless.addObject({ ...makeObject('b', await crossedCubes()), name: 'B' });
    const measure = async (objectId: string) => {
      const res = await s.client.callTool({ name: 'kura_measure_object', arguments: { objectId } });
      expect(Boolean(res.isError), text(res)).toBe(false);
      return JSON.parse(text(res)) as { volumeMm3: number };
    };
    const before = calls.n;
    expect((await measure('a')).volumeMm3).toBe(1640);
    expect((await measure('a')).volumeMm3).toBe(1640);
    expect(calls.n - before).toBe(1);
    expect((await measure('b')).volumeMm3).toBe(1640);
    expect(calls.n - before).toBe(2);
  });

  it('failed no se recuerda: la medición siguiente reintenta y entonces sí recuerda', async () => {
    const s = await session();
    s.headless.addObject({ ...makeObject('c', await crossedCubes()), name: 'C' });
    const measure = async () => {
      const res = await s.client.callTool({ name: 'kura_measure_object', arguments: { objectId: 'c' } });
      expect(Boolean(res.isError), text(res)).toBe(false);
      return JSON.parse(text(res)) as { volumeMm3: number; volumeApproximate: boolean };
    };
    const before = calls.n;
    calls.fail = true;
    expect(await measure()).toMatchObject({ volumeMm3: 2000, volumeApproximate: true });
    calls.fail = false;
    expect(await measure()).toMatchObject({ volumeMm3: 1640, volumeApproximate: false });
    expect(await measure()).toMatchObject({ volumeMm3: 1640 });
    expect(calls.n - before).toBe(2);
  });
});
