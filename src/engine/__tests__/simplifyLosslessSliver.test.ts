/**
 * @file src/engine/__tests__/simplifyLosslessSliver.test.ts
 * @description «Sin pérdida» y los cuerpos de volumen casi cero: un cuello más fino que la tolerancia se cierra al
 * simplificar y deja una astilla hueca (volumen negativo, ~0) que no debe contarse como cuerpo (`bodies_split` falso,
 * como en pelusa); un hilo que de verdad separa dos cubos con volumen sigue avisando `bodies_split`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { computeMeshStats } from '../index';
import { simplifyMeshDetailed } from '../simplify';
import { makeObject } from './geometryTestUtils';
import { cubesJoinedByThread, cubeWithPinchedChamber } from './simplifyFloorMeshes';

describe('«Sin pérdida»: astillas de volumen casi cero', () => {
  it('la cámara que queda aislada al cerrarse el cuello no acusa bodies_split', async () => {
    const mesh = await cubeWithPinchedChamber();
    const before = computeMeshStats(mesh);
    expect(before.isManifold).toBe(true);
    const { mesh: out, report: r } = await simplifyMeshDetailed(makeObject('c', mesh), { mode: 'lossless' });
    expect(r.bodiesBefore).toBe(1);
    expect(r.trianglesAfter).toBeLessThan(r.trianglesBefore);
    expect(r.warnings).not.toContain('bodies_split');
    expect(r.rejectedBy).not.toContain('bodies_split');
    expect(r.bodiesAfter).toBe(1);
    // Sin la astilla, la forma es la misma (la cámara medía 0,004 mm): se aplica, de una pieza y con su volumen.
    expect(r.applied).toBe(true);
    expect(r.maxDeviationMm).toBeLessThanOrEqual(0.01);
    const stats = computeMeshStats(out!);
    expect(stats.isManifold).toBe(true);
    expect(stats.volumeMm3).toBeCloseTo(1000, 2);
    expect(stats.dimensionsMm[0]).toBeCloseTo(10, 3);
    expect(stats.dimensionsMm[2]).toBeCloseTo(10, 3);
  });

  it('dos cubos que de verdad quedan separados siguen avisando bodies_split', async () => {
    const mesh = await cubesJoinedByThread();
    const { report: r } = await simplifyMeshDetailed(makeObject('d', mesh), { mode: 'lossless' });
    expect(r.bodiesBefore).toBe(1);
    expect(r.bodiesAfter).toBe(2);
    expect(r.warnings).toContain('bodies_split');
  });
});
