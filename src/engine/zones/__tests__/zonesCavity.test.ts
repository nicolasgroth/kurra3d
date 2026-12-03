/**
 * @file src/engine/zones/__tests__/zonesCavity.test.ts
 * @description «Dividir por zonas» con un modelo hueco: el muñeco con una esfera de 8 mm restada en el torso. La
 * cavidad sigue en la pieza que la encierra (no sale como pieza propia ni se rellena), ninguna pieza tiene volumen
 * negativo, la zona de la cavidad queda con la pieza que la lleva y el volumen cuadra en 1e-6 relativo, en el corte y
 * en la división completa (sin conectores).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Manifold } from 'manifold-3d';
import type { MeshData } from '../../../types/kura';
import { initManifoldEngine, manifoldToMeshData, meshDataToManifold } from '../../manifoldKernel';
import { splitObjectByZones } from '../zoneSplit';
import { mannequinMesh } from './zoneFixtures';
import { BRANCHES, cutAtManifoldLevel, mannequinObject, type ManifoldCut } from './zoneCutTestUtils';

/** Centro de la cavidad (ejes internos: el torso del muñeco a 70 mm de altura) y su radio. */
const HOLE_CENTER: [number, number, number] = [0, 70, 0];
const HOLE_RADIUS = 8;

let hollow: MeshData;
let hollowVolume: number;
let holeVolume: number;
let cut: ManifoldCut;

/** Volúmenes de los cuerpos de `m` (`decompose`): una cavidad es un cuerpo de volumen negativo. */
function bodyVolumes(m: Manifold): number[] {
  const comps = m.decompose();
  const out = comps.map((c) => c.volume());
  for (const c of comps) c.delete();
  return out;
}

const near = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.abs(b);

beforeAll(async () => {
  const wasm = await initManifoldEngine();
  const solid = meshDataToManifold(wasm, await mannequinMesh());
  const hole = wasm.Manifold.sphere(HOLE_RADIUS, 48).translate(HOLE_CENTER);
  const hollowSolid = solid.subtract(hole);
  holeVolume = hole.volume();
  hollowVolume = hollowSolid.volume();
  hollow = manifoldToMeshData(hollowSolid);
  for (const m of [solid, hole, hollowSolid]) m.delete();
  cut = await cutAtManifoldLevel(mannequinObject(hollow));
}, 120_000);

afterAll(() => cut?.release());

describe('corte por zonas de un modelo hueco', () => {
  it('la cavidad queda en la pieza que la encierra y ninguna pieza tiene volumen negativo', () => {
    const { pieces, discarded, sourceVolume } = cut.outcome;
    expect(pieces.size).toBe(6);
    const withHole: number[] = [];
    let total = discarded.volume;
    for (const [zone, m] of pieces) {
      expect(m.volume()).toBeGreaterThan(0);
      total += m.volume();
      const negative = bodyVolumes(m).filter((v) => v < 0);
      if (negative.length === 0) continue;
      withHole.push(zone);
      expect(negative).toHaveLength(1);
      expect(near(-negative[0], holeVolume)).toBe(true);
      const bb = m.boundingBox();
      for (let k = 0; k < 3; k++) {
        expect(bb.min[k]).toBeLessThan(HOLE_CENTER[k] - HOLE_RADIUS);
        expect(bb.max[k]).toBeGreaterThan(HOLE_CENTER[k] + HOLE_RADIUS);
      }
    }
    expect(withHole).toHaveLength(1);
    expect(discarded.count).toBe(0);
    expect(near(sourceVolume, hollowVolume)).toBe(true);
    expect(near(total, sourceVolume)).toBe(true);
  });

  it('cada zona queda con una pieza; la de la cavidad, con la que la lleva', () => {
    const { pieces, owner } = cut.outcome;
    const hollowZones = cut.plan.zones.map((_, z) => z).filter((z) => !pieces.has(z) && owner[z] !== z);
    // La cáscara de la cavidad es una superficie aparte: su propia zona, sin fronteras.
    expect(hollowZones).toHaveLength(1);
    for (let z = 0; z < owner.length; z++) expect(pieces.has(owner[z])).toBe(true);
    for (const z of hollowZones) expect(bodyVolumes(pieces.get(owner[z])!).some((v) => v < 0)).toBe(true);
  });

  it('la división completa conserva el hueco y el volumen', async () => {
    const wasm = await initManifoldEngine();
    const { split } = await splitObjectByZones(mannequinObject(hollow), BRANCHES, { execute: { connector: null } });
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
    expect(near(split.sourceVolumeMm3, hollowVolume)).toBe(true);
    expect(near(total, hollowVolume)).toBe(true);
  }, 120_000);
});
