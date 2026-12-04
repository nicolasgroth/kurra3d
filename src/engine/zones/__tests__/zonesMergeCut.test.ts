/**
 * @file src/engine/zones/__tests__/zonesMergeCut.test.ts
 * @description Unir zonas antes de cortar, en el muñeco. Con la cabeza unida al torso, la pierna que el plano de la
 * otra pierna separa (el plano pasa justo por un anillo de vértices) vuelve al núcleo por tapas que `Manifold.add` no
 * fundía: el núcleo salía con aristas sin pareja aunque Manifold diera `NoError`. Cada par de zonas vecinas unido y
 * cortado da piezas cerradas (sin error y sin aristas sin pareja) cuyo volumen suma el original en 1e-6 relativo, con
 * la malla gruesa y la fina, en el corte y en las mallas finales (también con espigas). La pieza que igual saliera
 * abierta (`ZONES_CUT_FAILED`, motivo `open`) se prueba en `zonesOpenPiece.test.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData, SceneObject } from '../../../types/kura';
import { manifoldToMeshData } from '../../manifoldKernel';
import { countUnpairedEdges } from '../../meshClosure';
import { resolveZonesInWorld } from '../resolveZones';
import { createZonesBaseCache, type ZonesBaseCache } from '../zoneBaseCache';
import { ZONE_CUT_VOLUME_TOLERANCE } from '../zoneCutExecute';
import { splitObjectByZones } from '../zoneSplit';
import type { ZoneRecipe, ZonesObjectResult } from '../zoneTypes';
import { BRANCHES, cutAtManifoldLevel, isClosedSolid, mannequinObject } from './zoneCutTestUtils';
import { coarseMannequinMesh, mannequinMesh } from './zoneFixtures';
import { zoneAt } from './zoneTestUtils';

let mesh: MeshData;
let obj: SceneObject;
let base: ZonesObjectResult;
/** Detección base compartida por todas las corridas del archivo (la misma malla). */
const cache = createZonesBaseCache();
const merged = (zones: string[]): ZoneRecipe => ({ ...BRANCHES, edits: [{ type: 'merge', zones }] });
const relative = (a: number, b: number) => Math.abs(a - b) / b;

/** Cabeza y torso: el par donde se reprodujo el defecto. */
let headAndCore: ZoneRecipe;

beforeAll(async () => {
  mesh = await coarseMannequinMesh();
  obj = mannequinObject(mesh);
  base = (await resolveZonesInWorld(obj, BRANCHES, { cache })).result;
  headAndCore = merged([zoneAt(mesh, base, [0, 0, 137]), zoneAt(mesh, base, [0, 0, 70])]);
}, 60_000);

/** Pieza cerrada: Manifold sin error y su malla sin aristas sin pareja. */
function expectClosed(m: Manifold, label: string): void {
  expect(m.status(), label).toBe('NoError');
  expect(countUnpairedEdges(manifoldToMeshData(m)), label).toBe(0);
}

/** Cada par de zonas vecinas de `detected`, unido y cortado: 5 piezas cerradas que suman el original. */
async function expectPairsClosed(target: SceneObject, detected: ZonesObjectResult, shared: ZonesBaseCache): Promise<void> {
  expect(detected.boundaries).toHaveLength(5);
  for (const b of detected.boundaries) {
    const cut = await cutAtManifoldLevel(target, merged([...b.zones]), 2000, undefined, shared);
    try {
      expect(cut.outcome.pieces.size, b.zones.join('+')).toBe(5);
      let total = cut.outcome.discarded.volume;
      for (const [zone, m] of cut.outcome.pieces) {
        expectClosed(m, `${b.zones.join('+')} → ${cut.plan.zones[zone].id}`);
        total += m.volume();
      }
      expect(relative(total, cut.outcome.sourceVolume)).toBeLessThan(ZONE_CUT_VOLUME_TOLERANCE);
    } finally {
      cut.release();
    }
  }
}

describe('unir zonas antes de cortar', () => {
  it('cada par de zonas vecinas unido y cortado da piezas cerradas que suman el original (criterios 1 y 2, en el corte)', async () => {
    await expectPairsClosed(obj, base, cache);
  }, 120_000);

  it('también con el muñeco de malla fina (donde se midió el defecto, y donde el corte deja astillas)', async () => {
    const fine = mannequinObject(await mannequinMesh(), 'muneco-fino');
    const fineCache = createZonesBaseCache();
    const detected = (await resolveZonesInWorld(fine, BRANCHES, { cache: fineCache })).result;
    await expectPairsClosed(fine, detected, fineCache);
  }, 120_000);

  it('con la cabeza unida al torso, las mallas finales salen cerradas y suman el original (criterios 1 y 2)', async () => {
    const { split } = await splitObjectByZones(obj, headAndCore, { resolve: { cache }, execute: { connector: null } });
    expect(split.parts).toHaveLength(5);
    let sum = 0;
    for (const part of split.parts) {
      const closed = await isClosedSolid(part.mesh);
      expect(closed.status, part.code).toBe('NoError');
      expect(closed.unpaired, part.code).toBe(0);
      sum += closed.volume;
    }
    expect(relative(sum, split.sourceVolumeMm3)).toBeLessThan(ZONE_CUT_VOLUME_TOLERANCE);
  }, 60_000);

  it('con espigas, las mallas finales también salen cerradas', async () => {
    const connector = { type: 'dowel' as const, size: 2, depth: 6, tolerance: 0.25, count: 2, minWallForConnectorMm: 4 };
    const { split } = await splitObjectByZones(obj, headAndCore, { resolve: { cache }, execute: { connector } });
    expect(split.joints.some((j) => j.kind === 'connector')).toBe(true);
    for (const part of split.parts) {
      const closed = await isClosedSolid(part.mesh);
      expect(closed.status, part.code).toBe('NoError');
      expect(closed.unpaired, part.code).toBe(0);
    }
  }, 60_000);
});
