/**
 * @file src/engine/__tests__/detail.perf.test.ts
 * @description Rendimiento de «Detallar» (criterio 10 del lote 1 de `docs/diseno/DETALLAR.md`): la esfera UV 24×12
 * llevada a unos 300 mil triángulos en menos de 5 s y al máximo que deja el tope de 1 millón en menos de 15 s,
 * con la guarda y la verificación incluidas. Para subir los triángulos con la tolerancia dentro de su rango se agranda
 * el radio (los triángulos crecen como radio / tolerancia). La escalera no lanza un paso si 3 veces el anterior pasa
 * el tope, así que con 1 millón de tope la salida queda en lo que cupo (se imprime). Tiene umbrales de tiempo: corre
 * solo con `npm run test:perf`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { detailMesh } from '../detail';
import { uvSphere } from './detailFixtures';

describe('rendimiento de Detallar', () => {
  it.each([
    ['unos 300 mil', 440, 280_000, 340_000, 5_000],
    ['el tope de 1 millón', 960, 600_000, 1_000_000, 15_000],
  ])('esfera llevada a %s triángulos', async (_label, radius, minTris, maxTris, maxMs) => {
    const sphere = uvSphere(radius, 24, 12);
    const phases: Array<[string, number]> = [];
    const t0 = performance.now();
    const res = await detailMesh(sphere, {
      toleranceMm: 0.005,
      maxTriangles: 1_000_000,
      onProgress: (p) => phases.push([p, Math.round(performance.now() - t0)]),
    });
    const ms = performance.now() - t0;
    const r = res.report;
    console.log(`[detail.perf] r=${radius}: ${r.trianglesBefore} → ${r.trianglesAfter} triángulos en ${Math.round(ms)} ms; ` +
      `tolerancia lograda ${r.toleranceAchievedMm}; desvío ${r.maxDeviationMm.toFixed(3)} mm; avisos ${r.warnings.map((w) => w.code).join(',') || '—'}; ` +
      `fases ${phases.map(([p, t]) => `${p}@${t}`).join(' ')}`);
    expect(r.applied).toBe(true);
    expect(r.trianglesAfter).toBeGreaterThanOrEqual(minTris);
    expect(r.trianglesAfter).toBeLessThanOrEqual(maxTris);
    expect(ms).toBeLessThan(maxMs);
  }, 120_000);
});
