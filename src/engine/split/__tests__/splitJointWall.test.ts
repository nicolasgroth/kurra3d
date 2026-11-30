/**
 * @file src/engine/split/__tests__/splitJointWall.test.ts
 * @description Pared entre el alojamiento de las espigas y el borde de la cara de unión: con espacio en la cara, la
 * división deja la pared cómoda (`SPLIT_JOINT_FIRM_WALL_MM`, el doble de la mínima) en vez de llevar las espigas a las
 * esquinas de la zona segura a 1,2 mm del borde; en una cara angosta, donde solo cabe la pared mínima (3 perímetros
 * de 0,4 mm), el conector se conserva con esa pared. La pared se mide desde la huella real del alojamiento (radio +
 * holgura) hasta el borde de la cara.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { SceneObject } from '../../../types/kura';
import { initManifoldEngine, manifoldToMeshData } from '../../manifoldKernel';
import { normalizeMeshToBed } from '../../primitives';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { executeBedSplitGeometry, planBedSplit, type SplitBed, type SplitConnectorOptions } from '..';
import { SPLIT_JOINT_FIRM_WALL_MM, SPLIT_JOINT_WALL_MM } from '../splitJointStrength';

type Wasm = Awaited<ReturnType<typeof initManifoldEngine>>;
let wasm: Wasm;
const BED: SplitBed = { widthMm: 250, depthMm: 250, heightMm: 250 };

beforeAll(async () => {
  wasm = await initManifoldEngine();
});

function objFrom(m: Manifold, name: string): SceneObject {
  const mesh = manifoldToMeshData(m);
  const bb = m.boundingBox();
  const obj = makeObject(name, normalizeMeshToBed(mesh), { position: [(bb.min[0] + bb.max[0]) / 2, bb.min[1], (bb.min[2] + bb.max[2]) / 2] });
  m.delete();
  return obj;
}

/** Barra de 200 mm en X con sección `s` × `s` (Y desde 0, Z centrada), cortada a mano en X = 0. Pared mínima por espiga. */
async function wallsOf(s: number, connector: SplitConnectorOptions): Promise<{ walls: number[]; level: string | undefined }> {
  const obj = objFrom(wasm.Manifold.cube([200, s, s], true).translate([0, s / 2, 0]), `bar${s}`);
  const plan = await planBedSplit(obj, BED, { connector, manualCuts: [{ axis: 'x', positionMm: 0 }] });
  const res = await executeBedSplitGeometry(obj, plan, { connector });
  expect(res.joints).toHaveLength(1);
  const j = res.joints[0];
  expect(j.kind).toBe('connector');
  const hole = j.connector!.size + j.connector!.tolerance;
  const walls = j.connectorCenters.map(([, y, z]) => Math.min(y, s - y, z + s / 2, s / 2 - z) - hole);
  return { walls, level: j.strength?.level };
}

describe('pared de las espigas al borde de la cara', () => {
  it('con espacio en la cara, dos espigas quedan con la pared cómoda, no en la mínima', async () => {
    expect(SPLIT_JOINT_FIRM_WALL_MM).toBeCloseTo(2 * SPLIT_JOINT_WALL_MM, 9);
    const { walls, level } = await wallsOf(40, { type: 'dowel', size: 3, depth: 6, tolerance: 0.25, count: 2 });
    expect(walls).toHaveLength(2);
    for (const w of walls) expect(w).toBeGreaterThanOrEqual(SPLIT_JOINT_FIRM_WALL_MM - 1e-3);
    expect(level).toBe('firm');
  }, 60_000);

  it('en una cara angosta, la espiga se conserva con la pared mínima (3 perímetros de 0,4 mm)', async () => {
    // 10 mm: huella 3,25 + pared cómoda 2,4 no cabe; con la mínima 1,2 sí (sin el corte liso por pared < 8 mm)
    const { walls } = await wallsOf(10, { type: 'dowel', size: 3, depth: 6, tolerance: 0.25, count: 1, minWallForConnectorMm: 2 });
    expect(walls).toHaveLength(1);
    for (const w of walls) expect(w).toBeGreaterThanOrEqual(SPLIT_JOINT_WALL_MM - 1e-3);
  }, 60_000);
});
