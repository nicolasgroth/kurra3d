/**
 * @file src/engine/__tests__/fitCheck.perf.test.ts
 * @description Tiempo de "Comprobar encaje" con mallas densas (solo con `npm run test:perf`): dos esferas
 * cerradas de ~260 mil triángulos en total que se cruzan (Manifold exacto), la misma pareja separada
 * (holgura por BVH), una esfera abierta (método aproximado) y una esfera densa encerrada en otra, donde «separa»
 * recorre sus candidatos con intersecciones de prueba. Umbrales holgados, en ms.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { initManifoldEngine, manifoldToMeshData } from '../manifoldKernel';
import { runFitCheck } from '../fitCheck';
import { makeObject } from './geometryTestUtils';

describe('Comprobar encaje: rendimiento', () => {
  it('esferas densas: choque exacto, holgura y aproximado dentro de umbral', async () => {
    const wasm = await initManifoldEngine();
    const m = wasm.Manifold.sphere(20, 520);
    const sphere = manifoldToMeshData(m);
    m.delete();
    const tris = sphere.indices.length / 3;
    expect(tris).toBeGreaterThan(100_000);
    const open = { ...sphere, indices: sphere.indices.slice(3) };
    const cases = [
      { name: 'choque', b: makeObject('b', sphere, { position: [30, 0, 0] }), status: 'interferes' },
      { name: 'holgura', b: makeObject('b', sphere, { position: [40.5, 0, 0] }), status: 'ok' },
      { name: 'abierta', b: makeObject('b', open, { position: [30, 0, 0], role: 'reference' }), status: 'interferes' },
    ];
    for (const c of cases) {
      const t0 = performance.now();
      const r = await runFitCheck({ objects: [makeObject('a', sphere), c.b] });
      const ms = performance.now() - t0;
      console.log(`[fitCheck.perf] ${c.name}: ${Math.round(ms)} ms (${tris * 2} triángulos)`);
      expect(r.pairs[0].status).toBe(c.status);
      expect(ms).toBeLessThan(15_000);
    }
  }, 120_000);

  it('pieza densa encerrada en otra (el candidato barato de «separa» no libera): dentro del mismo umbral', async () => {
    const wasm = await initManifoldEngine();
    const outer = wasm.Manifold.sphere(20, 520);
    const inner = wasm.Manifold.sphere(5, 260);
    const big = manifoldToMeshData(outer);
    const small = manifoldToMeshData(inner);
    outer.delete();
    inner.delete();
    const t0 = performance.now();
    const r = await runFitCheck({ objects: [makeObject('chica', small), makeObject('grande', big)] });
    const ms = performance.now() - t0;
    console.log(`[fitCheck.perf] encerrada: ${Math.round(ms)} ms (${(small.indices.length + big.indices.length) / 3} triángulos)`);
    const p = r.pairs[0];
    expect(p.status).toBe('interferes');
    // Sale entera: radio de la chica más lo que la separa de la pared de la grande (15 mm) más la holgura.
    expect(p.recommendation!.key).toBe('fitCheck.rec.separate');
    expect(Number(p.recommendation!.params.distanceMm)).toBeGreaterThan(20);
    expect(ms).toBeLessThan(15_000);
  }, 120_000);

  it.each([
    ['encerrada con holgura pareja', 0, 'fitCheck.rec.tightEnclosed'],
    ['pegada a un lado de una cavidad amplia', 0.9, 'fitCheck.rec.tight'],
  ])('pieza densa justa, %s: elegir el consejo no multiplica el costo', async (name, shift, key) => {
    const wasm = await initManifoldEngine();
    const ball = wasm.Manifold.sphere(20, 240);
    const cavity = wasm.Manifold.sphere(shift ? 21 : 20.15, 240);
    const block = wasm.Manifold.cube([60, 60, 60], true);
    const host = block.subtract(cavity);
    const objects = [makeObject('bola', manifoldToMeshData(ball), { position: [shift, 0, 0] }), makeObject('bloque', manifoldToMeshData(host))];
    for (const m of [ball, cavity, block, host]) m.delete();
    const t0 = performance.now();
    const r = await runFitCheck({ objects });
    const ms = performance.now() - t0;
    console.log(`[fitCheck.perf] justa, ${name}: ${Math.round(ms)} ms (${objects.reduce((n, o) => n + o.mesh.indices.length / 3, 0)} triángulos)`);
    expect(r.pairs[0].status).toBe('tight');
    expect(r.pairs[0].recommendation!.key).toBe(key);
    expect(ms).toBeLessThan(15_000);
  }, 120_000);
});
