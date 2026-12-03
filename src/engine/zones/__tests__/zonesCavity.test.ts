/**
 * @file src/engine/zones/__tests__/zonesCavity.test.ts
 * @description «Dividir por zonas» con un modelo hueco: el muñeco con una esfera de 8 mm restada en el torso, cortado a
 * nivel de Manifold. La cavidad sigue en la pieza que la encierra (no sale como pieza propia ni se rellena), ninguna
 * pieza tiene volumen negativo, la zona de la cavidad queda con la pieza que la lleva y el volumen cuadra en 1e-6
 * relativo. La división completa (las piezas exportadas conservan el hueco) está en `zonesCavity.perf.test.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { coarseMannequinMesh } from './zoneFixtures';
import {
  bodyVolumes, cutAtManifoldLevel, hollowMannequin, HOLE_CENTER, HOLE_RADIUS, mannequinObject, type ManifoldCut,
} from './zoneCutTestUtils';

let hollowVolume: number;
let holeVolume: number;
let cut: ManifoldCut;

const near = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.abs(b);

beforeAll(async () => {
  const hollow = await hollowMannequin(await coarseMannequinMesh());
  ({ volume: hollowVolume, holeVolume } = hollow);
  cut = await cutAtManifoldLevel(mannequinObject(hollow.mesh));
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
});
