/**
 * @file src/engine/__tests__/detail.perf.test.ts
 * @description Rendimiento de «Detallar» (criterio 10 del lote 1 de `docs/diseno/DETALLAR.md`): la esfera UV 24×12
 * llevada a unos 300 mil triángulos en menos de 5 s y al máximo que deja el tope de 1 millón en menos de 15 s,
 * con la guarda y la verificación incluidas. Para subir los triángulos con la tolerancia dentro de su rango se agranda
 * el radio (los triángulos crecen como radio / tolerancia). La escalera no lanza un paso si 3 veces el anterior pasa
 * el tope, así que con 1 millón de tope la salida queda en lo que cupo (se imprime). Para medir literalmente 1 millón
 * de triángulos de salida, un tercer caso arma los mismos pasos internos del motor sin la escalera (tangentes,
 * `refineToTolerance` con una sola tolerancia, medición de la guarda, verificación de cuerpos y agujeros y conversión
 * a malla). Tiene umbrales de tiempo: corre solo con `npm run test:perf`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { detailMesh } from '../detail';
import { buildEdgeInfo, sagAllowance, sharpByAngle } from '../detail/detailEdges';
import { buildFaceGroups, measureAgainstOriginal, originalBvh } from '../detail/detailGuard';
import { splitFlatPositions, withFlatPositions } from '../detail/detailProtect';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../manifoldKernel';
import { genusAndBodies } from '../simplify/simplifyGenus';
import { uvSphere } from './detailFixtures';

/** Salida directa (como los demás `*.perf.test.ts`): así los números quedan a la vista al correr la prueba. */
const stdout = (globalThis as unknown as { process: { stdout: { write(s: string): void } } }).process.stdout;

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
    stdout.write(`[detail.perf] r=${radius}: ${r.trianglesBefore} → ${r.trianglesAfter} triángulos en ${Math.round(ms)} ms; ` +
      `tolerancia lograda ${r.toleranceAchievedMm}; desvío ${r.maxDeviationMm.toFixed(3)} mm; avisos ${r.warnings.map((w) => w.code).join(',') || '—'}; ` +
      `fases ${phases.map(([p, t]) => `${p}@${t}`).join(' ')}
`);
    expect(r.applied).toBe(true);
    expect(r.trianglesAfter).toBeGreaterThanOrEqual(minTris);
    expect(r.trianglesAfter).toBeLessThanOrEqual(maxTris);
    expect(ms).toBeLessThan(maxMs);
  }, 120_000);

  it('esfera llevada a 1 millón de triángulos con los pasos internos (sin la escalera)', async () => {
    const wasm = await initManifoldEngine();
    const t0 = performance.now();
    const input = meshDataToManifold(wasm, uvSphere(1_650, 24, 12));
    const src = input.getMesh();
    const raw = new wasm.Mesh({ numProp: src.numProp, vertProperties: src.vertProperties, triVerts: src.triVerts, faceID: src.faceID });
    const base = new wasm.Manifold(raw);
    const handles = [input, base];
    try {
      const info = buildEdgeInfo(raw);
      const angle = sharpByAngle(info, 40);
      const groups = buildFaceGroups(raw, raw.faceID, info, sagAllowance(info, angle.halfedges).map((x) => x + 0.005));
      const flat = withFlatPositions(base);
      handles.push(flat);
      const smoothed = flat.smoothOut(40, 0);
      handles.push(smoothed);
      const refined = smoothed.refineToTolerance(0.005);
      handles.push(refined);
      const tRefine = performance.now() - t0;
      const out = refined.getMesh();
      const { curved } = splitFlatPositions(out.vertProperties, out.numProp);
      const measure = measureAgainstOriginal({ numProp: 3, vertProperties: curved, triVerts: out.triVerts }, out.faceID, groups, originalBvh(raw), null);
      const tGuard = performance.now() - t0;
      const topoBefore = genusAndBodies(base), topoAfter = genusAndBodies(refined);
      const mesh = manifoldToMeshData(refined);
      const ms = performance.now() - t0;
      const tris = mesh.indices.length / 3;
      stdout.write(`[detail.perf] 1 millón: ${base.numTri()} → ${tris} triángulos en ${Math.round(ms)} ms ` +
        `(tangentes y subdivisión ${Math.round(tRefine)}, guarda ${Math.round(tGuard - tRefine)}, verificación ${Math.round(ms - tGuard)}); ` +
        `desvío ${measure.maxDeviationMm.toFixed(3)} mm; caras marcadas ${measure.offendingCount}
`);
      expect(tris).toBeGreaterThanOrEqual(1_000_000);
      expect(tris).toBeLessThanOrEqual(1_200_000);
      expect(topoAfter).toEqual(topoBefore);
      expect(measure.offendingCount).toBe(0);
      expect(ms).toBeLessThan(15_000);
    } finally {
      for (const h of handles) h.delete();
    }
  }, 120_000);
});
