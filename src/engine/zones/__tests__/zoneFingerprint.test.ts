/**
 * @file src/engine/zones/__tests__/zoneFingerprint.test.ts
 * @description Huella exacta de «Dividir por zonas»: cambia con cualquier vértice o índice (también los que la huella
 * muestreada de `meshFingerprint.ts` salta), así que mover un solo vértice da `ZONES_STALE` y el caché de la
 * detección base no se reusa.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../../types/kura';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { EngineError } from '../../engineErrors';
import { computeMeshFingerprint } from '../../meshFingerprint';
import { resolveZones } from '../resolveZones';
import { createZonesBaseCache } from '../zoneBaseCache';
import { zonesMeshFingerprint } from '../zoneFingerprint';
import { boxWithNubMesh } from './zoneFixtures';

const recipe = { method: 'branches' as const, sensitivity: 0.1, edits: [] };

/** Un vértice cuya Y la huella muestreada (paso ⌊n / 4096⌋ sobre las posiciones) no mira. */
function unsampledVertex(mesh: MeshData): number {
  const step = Math.max(1, Math.floor(mesh.positions.length / 4096));
  let v = 0;
  while ((3 * v + 1) % step === 0) v++;
  return v;
}

/** Copia de la malla con el vértice `v` movido `dy` en la Y interna. */
function moved(mesh: MeshData, v: number, dy: number): MeshData {
  const positions = mesh.positions.slice();
  positions[3 * v + 1] += dy;
  return { positions, indices: mesh.indices.slice() };
}

describe('huella exacta de la malla', () => {
  it('cambia con un vértice que la huella muestreada no mira, y con un índice', async () => {
    const mesh = await boxWithNubMesh();
    expect(mesh.positions.length).toBeGreaterThan(2 * 4096);
    const v = unsampledVertex(mesh);
    const other = moved(mesh, v, 30);
    expect(computeMeshFingerprint(other)).toBe(computeMeshFingerprint(mesh));
    expect(zonesMeshFingerprint(other)).not.toBe(zonesMeshFingerprint(mesh));
    expect(zonesMeshFingerprint({ positions: mesh.positions.slice(), indices: mesh.indices.slice() })).toBe(zonesMeshFingerprint(mesh));
    const swapped = mesh.indices.slice();
    [swapped[4], swapped[5]] = [swapped[5], swapped[4]];
    expect(zonesMeshFingerprint({ positions: mesh.positions, indices: swapped })).not.toBe(zonesMeshFingerprint(mesh));
  });

  it('mover un solo vértice da ZONES_STALE y no reusa la detección guardada', async () => {
    const mesh = await boxWithNubMesh();
    const cache = createZonesBaseCache();
    const first = await resolveZones(makeObject('caja', mesh), recipe, { cache });
    const obj = makeObject('caja', moved(mesh, unsampledVertex(mesh), 30));
    const stale = await resolveZones(obj, recipe, { expectFingerprint: first.meshFingerprint }).then(() => null, (e: unknown) => e);
    expect(stale).toBeInstanceOf(EngineError);
    expect((stale as EngineError).code).toBe('ZONES_STALE');
    await resolveZones(obj, recipe, { cache });
    expect(cache.stats()).toEqual({ entries: 2, detections: 2, reused: 0 });
  });
});
