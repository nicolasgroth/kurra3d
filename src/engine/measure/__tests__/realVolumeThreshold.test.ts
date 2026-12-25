/**
 * @file src/engine/measure/__tests__/realVolumeThreshold.test.ts
 * @description Umbral del cruce en el volumen real (`../realVolume.ts`): partes que solo se tocan (caras enfrentadas
 * con ruido numérico, o un solape de 1e-4 mm como en los modelos importados) salen `none`, la suma como hoy; un cruce
 * de verdad (los dos cubos de 1 640 mm³) no cambia. Y una parte al revés suelta junto a un cruce deja el resultado
 * como aproximado en vez de mezclar dos bases (suma con signo contra una unión que la deja fuera).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData, Vec3 } from '../../../types/kura';
import { initManifoldEngine } from '../../manifoldKernel';
import { computeMeshStats } from '../../meshStats';
import { concat, disposeShells, meshOfShells, realVolume } from '../../split/__tests__/crossedShellsFixtures';
import { computeRealVolume, realVolumeNeedsCheck } from '../realVolume';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

/** Dos cubos de 10 mm; el segundo en `at`. `jitter` mueve cada vértice del segundo hasta ±jitter mm (ruido). */
function twoCubes(at: Vec3, jitter = 0): MeshData {
  const a = w.Manifold.cube([10, 10, 10], false);
  const b = w.Manifold.cube([10, 10, 10], false).translate(at);
  try {
    const mesh = concat([{ m: a }, { m: b }]);
    if (jitter > 0) {
      const half = mesh.positions.length / 2;
      let seed = 7;
      for (let i = half; i < mesh.positions.length; i++) {
        seed = (seed * 16807) % 2147483647;
        mesh.positions[i] += ((seed / 2147483647) * 2 - 1) * jitter;
      }
    }
    return mesh;
  } finally {
    a.delete();
    b.delete();
  }
}

describe('Volumen real: partes que solo se tocan no cuentan como cruce', () => {
  it('caras enfrentadas con ruido numérico: none, la suma de siempre', async () => {
    const mesh = twoCubes([10 - 2e-5, 0, 0], 1e-5);
    expect(realVolumeNeedsCheck(mesh)).toBe(true);
    const r = await computeRealVolume(mesh);
    expect(r.kind).toBe('none');
    expect(r.realMm3).toBeUndefined();
    expect(r.sumMm3).toBeCloseTo(computeMeshStats(mesh).volumeMm3, 9);
  });

  it('solape de 1e-4 mm (0,01 mm³, sobre el umbral de Dividir pero bajo 1e-5 de la suma): none', async () => {
    const r = await computeRealVolume(twoCubes([10 - 1e-4, 0, 0]));
    expect(r.kind).toBe('none');
    expect(r.sumMm3).toBeCloseTo(2000, 3);
  });

  it('un cruce de verdad no cambia: los dos cubos de 1 640 mm³', async () => {
    const r = await computeRealVolume(twoCubes([5, 1, 2]));
    expect(r.kind).toBe('united');
    expect(r.realMm3).toBeCloseTo(1640, 6);
    expect(r.sumMm3).toBeCloseTo(2000, 6);
    expect(r.count).toBe(2);
  });

  it('un cruce apenas sobre el umbral relativo sí cuenta', async () => {
    // 0,01 mm de solape en X: 1 mm³ de más sobre 2 000 (umbral 0,02 mm³).
    const r = await computeRealVolume(twoCubes([10 - 0.01, 0, 0]));
    expect(r.kind).toBe('united');
    expect(r.sumMm3 - (r.realMm3 ?? 0)).toBeCloseTo(1, 3);
  });
});

describe('Dos cáscaras huecas casi coincidentes', () => {
  it('cada hueco va a su esfera: el volumen exacto de la unión, no la suma', async () => {
    const shells = [0, 1].map((x) => ({ solid: w.Manifold.sphere(20, 48).translate([x, 0, 0]), cavity: w.Manifold.sphere(17, 48).translate([x, 0, 0]) }));
    try {
      const mesh = meshOfShells(shells);
      const r = await computeRealVolume(mesh);
      expect(r).toMatchObject({ kind: 'united', count: 2, sumMm3: expect.closeTo(computeMeshStats(mesh).volumeMm3, 6) });
      expect(Math.abs(r.realMm3! / realVolume(w, shells) - 1)).toBeLessThan(1e-4);
    } finally {
      disposeShells(shells);
    }
  });
});

describe('Volumen real con una parte al revés suelta', () => {
  it('junto a un cruce: failed (aproximado), con la suma de las estadísticas y sin volumen de unión', async () => {
    const a = w.Manifold.cube([10, 10, 10], false);
    const b = w.Manifold.cube([10, 10, 10], false).translate([5, 1, 2]);
    const loose = w.Manifold.cube([2, 2, 2], false).translate([50, 0, 0]);
    try {
      const mesh = concat([{ m: a }, { m: b }, { m: loose, flip: true }]);
      const r = await computeRealVolume(mesh);
      expect(r.kind).toBe('failed');
      expect(r.realMm3).toBeUndefined();
      expect(r.count).toBe(2);
      expect(r.sumMm3).toBeCloseTo(computeMeshStats(mesh).volumeMm3, 9);
      expect(r.sumMm3).toBeCloseTo(2000 - 8, 6);
    } finally {
      a.delete();
      b.delete();
      loose.delete();
    }
  });
});
