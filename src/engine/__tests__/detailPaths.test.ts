/**
 * @file src/engine/__tests__/detailPaths.test.ts
 * @description Caminos de salida de «Detallar» que las figuras normales no recorren: `maxDeviationMm` con efecto real
 * (una región se protege solo porque pasa ese valor), y el informe coherente cuando no se aplica nada por inflado
 * (`DETAIL_OVERSHOOT`) o por topología (`DETAIL_TOPOLOGY_CHANGED`). Los dos últimos usan dobles: con el aplanado la
 * guarda converge por construcción y la subdivisión no cambia cuerpos ni agujeros en las figuras de prueba.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DetailReport, DetailResult } from '../detail';
import { joinMeshes, maxRadialError, uvSphere, volumeOf } from './detailFixtures';

const guardMode = vi.hoisted(() => ({ alwaysOffending: false }));
const topologyMode = vi.hoisted(() => ({ calls: 0, fakeAfter: false }));

vi.mock('../detail/detailGuard', async (importOriginal) => {
  const real = await importOriginal<typeof import('../detail/detailGuard')>();
  return {
    ...real,
    measureAgainstOriginal: (...args: Parameters<typeof real.measureAgainstOriginal>) => {
      const m = real.measureAgainstOriginal(...args);
      if (!guardMode.alwaysOffending) return m;
      const offending = new Uint8Array(m.offending.length).fill(1);
      return { ...m, offending, offendingCount: offending.length };
    },
  };
});

vi.mock('../simplify/simplifyGenus', async (importOriginal) => {
  const real = await importOriginal<typeof import('../simplify/simplifyGenus')>();
  return {
    ...real,
    genusAndBodies: (...args: Parameters<typeof real.genusAndBodies>) => {
      const t = real.genusAndBodies(...args);
      topologyMode.calls++;
      // La segunda llamada es la del resultado: se le agrega un cuerpo.
      return topologyMode.fakeAfter && topologyMode.calls % 2 === 0 ? { ...t, bodies: t.bodies + 1 } : t;
    },
  };
});

const { detailMesh } = await import('../detail');

const R = 20;
const codes = (r: DetailResult) => r.report.warnings.map((w) => w.code);

function expectNothingApplied(input: ReturnType<typeof uvSphere>, res: DetailResult) {
  const r: DetailReport = res.report;
  expect(r.applied).toBe(false);
  expect(r.trianglesAfter).toBe(r.trianglesBefore);
  expect(r.maxDeviationMm).toBe(0);
  expect(r.protectedRegions).toBe(0);
  expect(r.protectedTriangles).toBe(0);
  expect(r.regionProtectedEdges).toBe(0);
  expect(codes(res)).not.toContain('DETAIL_REGION_PROTECTED');
  expect(Array.from(res.mesh.positions)).toEqual(Array.from(input.positions));
  expect(Array.from(res.mesh.indices)).toEqual(Array.from(input.indices));
}

afterEach(() => {
  guardMode.alwaysOffending = false;
  topologyMode.fakeAfter = false;
  topologyMode.calls = 0;
});

describe('Detallar: maxDeviationMm', () => {
  it('protege la esfera gruesa solo porque pasa el desvío pedido y detalla la fina', async () => {
    const fine = uvSphere(R, 24, 12);
    const coarse = uvSphere(R, 12, 6);
    const DX = 60;
    const joined = joinMeshes(fine, coarse, DX);

    const free = await detailMesh(joined);
    expect(free.report.applied).toBe(true);
    expect(free.report.protectedRegions).toBe(0);
    const coarseDeviation = free.report.maxDeviationMm;

    const capped = await detailMesh(joined, { maxDeviationMm: 0.6 });
    expect(coarseDeviation).toBeGreaterThan(0.6);
    expect(capped.report.applied).toBe(true);
    expect(codes(capped)).toContain('DETAIL_REGION_PROTECTED');
    expect(capped.report.protectedTriangles).toBe(coarse.indices.length / 3);
    expect(capped.report.maxDeviationMm).toBeLessThanOrEqual(0.6);
    // La esfera gruesa queda como estaba (volumen igual) y la fina cumple el criterio 1.
    const part = (keep: (x: number) => boolean) => {
      const P = capped.mesh.positions, I = capped.mesh.indices;
      const idx: number[] = [], pos: number[] = [];
      const remap = new Map<number, number>();
      for (let t = 0; t < I.length; t += 3) {
        if (!keep((P[I[t] * 3] + P[I[t + 1] * 3] + P[I[t + 2] * 3]) / 3)) continue;
        for (const v of [I[t], I[t + 1], I[t + 2]]) {
          if (!remap.has(v)) {
            remap.set(v, pos.length / 3);
            pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
          }
          idx.push(remap.get(v) as number);
        }
      }
      return { positions: new Float32Array(pos), indices: new Uint32Array(idx) };
    };
    expect(volumeOf(part((x) => x > DX / 2)) / volumeOf(coarse)).toBeCloseTo(1, 6);
    expect(maxRadialError(part((x) => x <= DX / 2), R)).toBeLessThanOrEqual(0.05);
  });
});

describe('Detallar: informe coherente cuando no se aplica', () => {
  it('DETAIL_OVERSHOOT tras dos pasadas: nada aplicado, nada protegido, las pasadas quedan en el informe', async () => {
    guardMode.alwaysOffending = true;
    const sphere = uvSphere(R, 24, 12);
    const res = await detailMesh(sphere);
    expect(codes(res)).toContain('DETAIL_OVERSHOOT');
    const w = res.report.warnings.find((x) => x.code === 'DETAIL_OVERSHOOT');
    expect(w?.params.rounds).toBe(2);
    expect(res.report.guardRounds.length).toBe(3);
    expectNothingApplied(sphere, res);
  });

  it('DETAIL_TOPOLOGY_CHANGED si el resultado cambia los cuerpos: nada aplicado, nada protegido', async () => {
    topologyMode.fakeAfter = true;
    const sphere = uvSphere(R, 24, 12);
    const res = await detailMesh(sphere);
    expect(codes(res)).toContain('DETAIL_TOPOLOGY_CHANGED');
    const w = res.report.warnings.find((x) => x.code === 'DETAIL_TOPOLOGY_CHANGED');
    expect(w?.params).toEqual({ bodiesBefore: 1, bodiesAfter: 2, holesBefore: 0, holesAfter: 0 });
    expectNothingApplied(sphere, res);
  });
});
