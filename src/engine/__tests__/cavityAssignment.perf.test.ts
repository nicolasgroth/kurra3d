/**
 * @file src/engine/__tests__/cavityAssignment.perf.test.ts
 * @description Tiempo del reparto de huecos (`../cavityAssignment.ts`) con 62 huecos en dos partes de 96 800 triángulos: tomaba
 * 11,5 s comprobando hueco por hueco y toma 0,7 s por grupos. Y con huecos que se salen, hasta el tope de trabajo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { assignCavities } from '../cavityAssignment';
import { initManifoldEngine, meshDataToManifold } from '../manifoldKernel';
import { ballsWithHoles, surfacePockets } from './cavityFixtures';

async function timed(mesh: MeshData) {
  const w = await initManifoldEngine();
  const whole = meshDataToManifold(w, mesh);
  const comps = whole.decompose();
  try {
    const start = performance.now();
    const { undecided } = assignCavities(w, comps);
    return { ms: performance.now() - start, undecided, triangles: comps.reduce((most, c) => Math.max(most, c.numTri()), 0) };
  } finally {
    for (const c of [whole, ...comps]) c.delete();
  }
}

it('62 huecos en dos partes de 96 800 triángulos: menos de 3 s', async () => {
  const r = await timed(ballsWithHoles(await initManifoldEngine(), 440, 31));
  console.info(`reparto de 62 huecos: ${r.ms.toFixed(0)} ms`);
  expect(r.triangles).toBe(96_800);
  expect(r.undecided).toBe(0);
  expect(r.ms).toBeLessThan(3000);
}, 60_000);

it('62 huecos que se salen de esas partes: llega al tope, se declaran aproximados y toma menos de 8 s', async () => {
  const r = await timed(surfacePockets(await initManifoldEngine(), 440, 62));
  console.info(`reparto hasta el tope: ${r.ms.toFixed(0)} ms`);
  expect(r.undecided).toBe(62);
  expect(r.ms).toBeLessThan(8000);
}, 60_000);
