/**
 * @file src/engine/zones/__tests__/zonesCut.test.ts
 * @description Criterios 1, 2, 3, 5 y 6 de «Dividir por zonas» (lote 2), en el motor, sin conectores y con el muñeco de
 * malla gruesa (`coarseMannequinMesh`, las mismas medidas; la detección base se comparte en el archivo): el muñeco sale
 * en 6 piezas cerradas (Manifold sin error, sin aristas sin pareja) cuyo volumen suma el original en 1e-6 relativo;
 * cada pieza lleva al menos el 95 % de la superficie de su zona y los vértices de sus tapas de corte quedan a menos de
 * 1e-4 mm de su plano; el plano de cada pierna cruza los dos brazos que cuelgan y cada brazo sale entero, en un solo
 * cuerpo, con el volumen del original de su lado de su plano ±1 %; dos corridas dan las mismas mallas y uniones; y
 * ninguna pieza queda bajo `minFragmentMm3` (una zona menor sigue con su vecina, con aviso, y el volumen cuadra).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { MeshData, SceneObject, Vec3 } from '../../../types/kura';
import { initManifoldEngine, meshDataToManifold } from '../../manifoldKernel';
import type { BedSplitResult } from '../../split/splitTypes';
import { createZonesBaseCache } from '../zoneBaseCache';
import { splitObjectByZones } from '../zoneSplit';
import type { ZoneBoundary } from '../zoneTypes';
import { coarseMannequinMesh, toInternal } from './zoneFixtures';
import { BRANCHES, cutAtManifoldLevel, isClosedSolid, mannequinObject, meshHash, type ManifoldCut } from './zoneCutTestUtils';

let mesh: MeshData;
let obj: SceneObject;
let cut: ManifoldCut;
/** La división completa sin conectores, compartida por los criterios 1 y 5 (una sola corrida por archivo). */
let full: BedSplitResult;

/** Detección base compartida por todas las corridas del archivo (la misma malla). */
const cache = createZonesBaseCache();

beforeAll(async () => {
  mesh = await coarseMannequinMesh();
  obj = mannequinObject(mesh);
  cut = await cutAtManifoldLevel(obj, BRANCHES, 2000, undefined, cache);
  full = (await splitObjectByZones(obj, BRANCHES, { resolve: { cache }, execute: { connector: null } })).split;
}, 120_000);

afterAll(() => cut?.release());

const side = (b: ZoneBoundary, p: Vec3) => b.plane.normal[0] * p[0] + b.plane.normal[1] * p[1] + b.plane.normal[2] * p[2] - b.plane.offset;
/** Zona (índice) cuya pieza tiene su caja con centro más cerca del punto del usuario `user`. */
function zoneNear(user: Vec3): number {
  const p = toInternal(user);
  let best = -1;
  let bestD = Infinity;
  for (const [zone, m] of cut.outcome.pieces) {
    const bb = m.boundingBox();
    const d = [0, 1, 2].reduce((s, k) => s + ((bb.min[k] + bb.max[k]) / 2 - p[k]) ** 2, 0);
    if (d < bestD) {
      bestD = d;
      best = zone;
    }
  }
  return best;
}

describe('corte por zonas del muñeco, sin conectores', () => {
  it('6 piezas cerradas cuyo volumen suma el del original en 1e-6 relativo (criterio 1)', async () => {
    const split = full;
    expect(split.parts).toHaveLength(6);
    expect(split.joints).toHaveLength(5);
    const source = await isClosedSolid(mesh);
    let sum = 0;
    for (const part of split.parts) {
      const closed = await isClosedSolid(part.mesh);
      expect(closed.status).toBe('NoError');
      expect(closed.unpaired).toBe(0);
      sum += closed.volume;
    }
    expect(Math.abs(sum - source.volume) / source.volume).toBeLessThan(1e-6);
    expect(Math.abs(split.sourceVolumeMm3 - source.volume) / source.volume).toBeLessThan(1e-6);
  }, 60_000);

  it('cada pieza lleva el 95 % de la superficie de su zona y sus tapas quedan sobre su plano (criterio 2)', () => {
    const { plan, outcome } = cut;
    expect(outcome.pieces.size).toBe(6);
    for (const [zone] of outcome.pieces) {
      expect(cut.areasOf(zone)[zone] / cut.zoneTotals[zone]).toBeGreaterThanOrEqual(0.95);
      // Las tapas de la pieza son de los cortes de sus fronteras: cada vértice, a menos de 1e-4 mm de uno de esos planos.
      const id = plan.zones[zone].id;
      const planes = plan.boundaries.filter((b) => b.zones.includes(id));
      const caps = cut.capVertices(zone);
      expect(caps.length).toBeGreaterThan(0);
      for (const v of caps) expect(Math.min(...planes.map((b) => Math.abs(side(b, v as Vec3))))).toBeLessThan(1e-4);
    }
  });

  it('el plano de las piernas cruza los brazos y cada brazo sale entero con su volumen ±1 % (criterio 3)', async () => {
    const wasm = await initManifoldEngine();
    const { plan, outcome } = cut;
    const legs = [zoneNear([-10, 0, 20]), zoneNear([10, 0, 20])];
    const arms = [zoneNear([-30, 0, 60]), zoneNear([30, 0, 60])];
    expect(new Set([...legs, ...arms]).size).toBe(4);
    for (const leg of legs) {
      const b = plan.boundaries.find((x) => x.piece === plan.zones[leg].id)!;
      // El plano de la pierna pasa entre la punta y el hombro de cada brazo (eje del brazo: x = ±30, Z de 30 a 92).
      for (const x of [-30, 30]) expect(Math.sign(side(b, toInternal([x, 0, 31])))).not.toBe(Math.sign(side(b, toInternal([x, 0, 91]))));
    }
    const original = meshDataToManifold(wasm, mesh);
    try {
      for (const arm of arms) {
        const piece = outcome.pieces.get(arm)!;
        const bodies = piece.decompose();
        expect(bodies).toHaveLength(1);
        for (const m of bodies) m.delete();
        // Volumen esperado: el del muñeco del lado del brazo de su propio plano (un corte que no le quita nada).
        const b = plan.boundaries.find((x) => x.piece === plan.zones[arm].id)!;
        const s = Math.sign(side(b, toInternal([arm === arms[0] ? -30 : 30, 0, 60])));
        const expected = original.trimByPlane(b.plane.normal.map((v) => s * v) as Vec3, s * b.plane.offset);
        expect(Math.abs(piece.volume() - expected.volume()) / expected.volume()).toBeLessThan(0.01);
        expected.delete();
      }
    } finally {
      original.delete();
    }
  });

  it('dos corridas dan las mismas mallas y las mismas uniones (criterio 5)', async () => {
    const a = { split: full };
    const b = await splitObjectByZones(obj, BRANCHES, { resolve: { cache }, execute: { connector: null } });
    expect(a.split.parts.map((p) => meshHash(p.mesh))).toEqual(b.split.parts.map((p) => meshHash(p.mesh)));
    expect(a.split.parts.map((p) => p.code)).toEqual(b.split.parts.map((p) => p.code));
    expect(JSON.stringify(a.split.joints)).toBe(JSON.stringify(b.split.joints));
  }, 60_000);

  it('ninguna pieza bajo minFragmentMm3: una zona menor sigue con su vecina y el volumen cuadra (criterio 6)', async () => {
    const { outcome } = cut;
    let total = outcome.discarded.volume;
    for (const m of outcome.pieces.values()) {
      expect(m.volume()).toBeGreaterThanOrEqual(2000);
      total += m.volume();
    }
    expect(Math.abs(total - outcome.sourceVolume) / outcome.sourceVolume).toBeLessThan(1e-6);
    // Con un umbral sobre el volumen de los brazos, cada brazo queda con su vecina (aviso) y nada queda bajo el umbral.
    const strict = await cutAtManifoldLevel(obj, BRANCHES, 9000, undefined, cache);
    try {
      expect(strict.outcome.pieces.size).toBeLessThan(6);
      expect(strict.warnings.some((w) => w.code === 'ZONES_PIECE_MERGED')).toBe(true);
      let sum = strict.outcome.discarded.volume;
      for (const m of strict.outcome.pieces.values()) {
        expect(m.volume()).toBeGreaterThanOrEqual(9000);
        sum += m.volume();
      }
      expect(Math.abs(sum - strict.outcome.sourceVolume) / strict.outcome.sourceVolume).toBeLessThan(1e-6);
      if (strict.outcome.discarded.count > 0) expect(strict.warnings.some((w) => w.code === 'SPLIT_FRAGMENTS_DISCARDED')).toBe(true);
    } finally {
      strict.release();
    }
  }, 60_000);
});
