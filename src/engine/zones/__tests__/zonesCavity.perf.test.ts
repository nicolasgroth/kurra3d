/**
 * @file src/engine/zones/__tests__/zonesCavity.perf.test.ts
 * @description «Dividir por zonas» completo (sin conectores) del muñeco hueco con la malla fina: 6 piezas, cada una con
 * volumen positivo, la suma igual al original en 1e-6 relativo y el hueco en una sola pieza exportada (al releerla trae
 * un cuerpo de volumen negativo). La versión liviana, a nivel de Manifold, está en `zonesCavity.test.ts`. Solo corre
 * con `npm run test:perf`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { expect, it } from 'vitest';
import { initManifoldEngine, meshDataToManifold } from '../../manifoldKernel';
import { splitObjectByZones } from '../zoneSplit';
import { mannequinMesh } from './zoneFixtures';
import { bodyVolumes, BRANCHES, hollowMannequin, mannequinObject } from './zoneCutTestUtils';

const near = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.abs(b);

it('la división completa del muñeco hueco conserva el hueco y el volumen', async () => {
  const wasm = await initManifoldEngine();
  const hollow = await hollowMannequin(await mannequinMesh());
  const { split } = await splitObjectByZones(mannequinObject(hollow.mesh), BRANCHES, { execute: { connector: null } });
  expect(split.parts).toHaveLength(6);
  let total = 0;
  let cavities = 0;
  for (const part of split.parts) {
    expect(part.volumeMm3).toBeGreaterThan(0);
    total += part.volumeMm3;
    // La malla exportada, releída, trae el hueco (un cuerpo de volumen negativo dentro de la pieza).
    const m = meshDataToManifold(wasm, part.mesh);
    expect(m.volume()).toBeGreaterThan(0);
    cavities += bodyVolumes(m).filter((v) => v < 0).length;
    m.delete();
  }
  expect(cavities).toBe(1);
  expect(near(split.sourceVolumeMm3, hollow.volume)).toBe(true);
  expect(near(total, hollow.volume)).toBe(true);
}, 120_000);
