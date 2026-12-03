/**
 * @file src/engine/zones/__tests__/zonesEdits.test.ts
 * @description Criterios 4, 5 y 6 de «Dividir por zonas» (lote 1) sobre el muñeco: unir dos zonas (una menos, misma
 * área, sin su frontera; sacar la edición vuelve a la huella anterior), volver a dividir un brazo (2 zonas con la
 * frontera a ±3 mm del codo) y un corte propio en una pierna a z = 20 (2 zonas, cada triángulo de su lado, la frontera
 * guarda el plano pedido sin ajuste). También los errores tipados: zona que no existe, unir zonas que no se tocan o
 * una zona consigo misma, y un corte que no parte la zona.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData } from '../../../types/kura';
import { EngineError } from '../../engineErrors';
import { resolveZonesForMesh } from '../resolveZones';
import { createZonesBaseCache } from '../zoneBaseCache';
import type { ZoneEdit, ZoneRecipe, ZonesResult } from '../zoneTypes';
import { mannequinMesh, toInternal } from './zoneFixtures';
import { boundaryBox, labelsHash, zoneAt, zoneIndex } from './zoneTestUtils';

const recipe = (edits: ZoneEdit[]): ZoneRecipe => ({ method: 'branches', sensitivity: 0.1, edits });

// Las ediciones no miden la detección: todas parten de la misma detección base, guardada como en la app
// (`zonesBaseCache.test.ts` comprueba que con caché da lo mismo que sin él).
const cache = createZonesBaseCache();
let mesh: MeshData;
const detect = (r: ZoneRecipe) => resolveZonesForMesh(mesh, r, { cache }, undefined, 'muneco');

async function engineErrorOf(promise: Promise<unknown>): Promise<EngineError> {
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(EngineError);
  return error as EngineError;
}

describe('ediciones de zonas en el muñeco', () => {
  let base: ZonesResult;
  let ids: { core: string; head: string; rightArm: string; leftArm: string; rightLeg: string };

  beforeAll(async () => {
    mesh = await mannequinMesh();
    base = await detect(recipe([]));
    ids = {
      core: zoneAt(mesh, base, [0, 0, 70]),
      head: zoneAt(mesh, base, [0, 0, 137]),
      rightArm: zoneAt(mesh, base, [30, 0, 40]),
      leftArm: zoneAt(mesh, base, [-30, 0, 40]),
      rightLeg: zoneAt(mesh, base, [10, 0, 10]),
    };
  }, 60_000);

  it('unir dos zonas deja una menos, con la misma área y sin su frontera; sacar la edición vuelve atrás', async () => {
    const merged = await detect(recipe([{ type: 'merge', zones: [ids.head, ids.core] }]));
    expect(merged.zones).toHaveLength(base.zones.length - 1);
    const total = (r: ZonesResult) => r.zones.reduce((s, z) => s + z.areaMm2, 0);
    expect(total(merged)).toBeCloseTo(total(base), 1);
    const kept = [ids.head, ids.core].sort()[0];
    const gone = kept === ids.head ? ids.core : ids.head;
    expect(merged.zones.map((z) => z.id)).toContain(kept);
    expect(merged.zones.map((z) => z.id)).not.toContain(gone);
    expect(merged.boundaries.some((b) => b.zones.includes(gone))).toBe(false);
    expect(merged.boundaries).toHaveLength(base.boundaries.length - 1);
    const undone = await detect(recipe([]));
    expect(labelsHash(undone)).toBe(labelsHash(base));
    expect(labelsHash(merged)).not.toBe(labelsHash(base));
  }, 60_000);

  it('volver a dividir un brazo da 2 zonas con la frontera a ±3 mm del codo', async () => {
    const result = await detect(recipe([{ type: 'redivide', zone: ids.rightArm }]));
    expect(result.zones).toHaveLength(base.zones.length + 1);
    const children = result.zones.map((z) => z.id).filter((id) => id.startsWith(`${ids.rightArm}.`));
    expect(children.sort()).toEqual([`${ids.rightArm}.1`, `${ids.rightArm}.2`]);
    expect(result.warnings.some((w) => w.code === 'ZONES_NO_NARROWING')).toBe(false);
    const elbow = boundaryBox(mesh, result, children[0], children[1]);
    expect(elbow.count).toBeGreaterThan(10);
    expect(elbow.min[2]).toBeGreaterThanOrEqual(57);
    expect(elbow.max[2]).toBeLessThanOrEqual(63);
  }, 60_000);

  it('un corte propio en una pierna a z = 20 parte la zona por ese plano exacto', async () => {
    // Corte a mano en ejes internos: la Z del usuario es la Y interna.
    const cut = { axis: 'y' as const, positionMm: 20 };
    const result = await detect(recipe([{ type: 'cut', zone: ids.rightLeg, cut }]));
    expect(result.zones).toHaveLength(base.zones.length + 1);
    const lower = `${ids.rightLeg}.1`;
    const upper = `${ids.rightLeg}.2`;
    const boundary = result.boundaries.find((b) => b.zones.includes(lower) && b.zones.includes(upper));
    expect(boundary).toBeDefined();
    expect(boundary!.planeSource).toBe('cut');
    const n = boundary!.plane.normal;
    expect(Math.abs(n[0])).toBeLessThan(1e-9);
    expect(Math.abs(n[1] - 1)).toBeLessThan(1e-9);
    expect(Math.abs(n[2])).toBeLessThan(1e-9);
    expect(Math.abs(boundary!.plane.offset - 20)).toBeLessThan(1e-9);
    // Cada triángulo de las dos mitades queda de su lado del plano (por su centro).
    const { positions: P, indices: I } = mesh;
    const sides = new Map<number, number>([[zoneIndex(result, lower), 0], [zoneIndex(result, upper), 0]]);
    for (let t = 0; t < result.labels.length; t++) {
      const label = result.labels[t];
      if (!sides.has(label)) continue;
      const y = (P[3 * I[3 * t] + 1] + P[3 * I[3 * t + 1] + 1] + P[3 * I[3 * t + 2] + 1]) / 3;
      const above = y > 20 ? 1 : -1;
      if (sides.get(label) === 0) sides.set(label, above);
      expect(above).toBe(sides.get(label));
    }
    expect(new Set(sides.values()).size).toBe(2);
    expect(toInternal([0, 0, 20])[1]).toBe(20);
  }, 60_000);

  it('una zona que no existe, unir zonas que no se tocan o repetidas, o un corte fuera de la zona son errores tipados', async () => {
    const unknown = await engineErrorOf(detect(recipe([{ type: 'redivide', zone: 'z99' }])));
    expect(unknown.code).toBe('ZONES_UNKNOWN_ZONE');
    expect(unknown.params).toMatchObject({ zone: 'z99', edit: 0 });
    const apart = await engineErrorOf(detect(recipe([{ type: 'merge', zones: [ids.head, ids.rightLeg] }])));
    expect(apart.code).toBe('ZONES_NOT_ADJACENT');
    const outside = await engineErrorOf(
      detect(recipe([{ type: 'cut', zone: ids.rightLeg, cut: { axis: 'y', positionMm: 120 } }])),
    );
    expect(outside.code).toBe('ZONES_CUT_OUTSIDE');
    const renamed = await engineErrorOf(detect({ ...recipe([]), names: { z42: 'Brazo' } }));
    expect(renamed.code).toBe('ZONES_UNKNOWN_NAMED_ZONE');
    expect(renamed.params).toEqual({ zone: 'z42' });
    const twice = await engineErrorOf(detect(recipe([{ type: 'merge', zones: [ids.head, ids.head] }])));
    expect(twice.code).toBe('ZONES_MERGE_REPEATED');
    expect(twice.params).toMatchObject({ zone: ids.head, edit: 0 });
  }, 60_000);

  it('un corte que deja de un lado una astilla bajo el 1 % es un error tipado y no renombra la zona', async () => {
    const sliver = await engineErrorOf(
      detect(recipe([{ type: 'cut', zone: ids.rightLeg, cut: { axis: 'y', positionMm: 0.5 } }])),
    );
    expect(sliver.code).toBe('ZONES_CUT_TOO_SMALL');
    expect(sliver.params).toMatchObject({ zone: ids.rightLeg, edit: 0 });
    // Sin el corte, la zona conserva su id y una edición posterior que la nombra sigue valiendo.
    const later = await detect(recipe([{ type: 'rename', zone: ids.rightLeg, name: 'Pierna' }]));
    expect(later.zones.find((z) => z.id === ids.rightLeg)?.name).toBe('Pierna');
  }, 60_000);

  it('una frontera de corte propio no sale «no plana» por el zigzag de los triángulos', async () => {
    const result = await detect(recipe([{ type: 'cut', zone: ids.rightLeg, cut: { axis: 'y', positionMm: 20 } }]));
    const parts = result.zones.filter((z) => z.id.startsWith(`${ids.rightLeg}.`)).map((z) => z.id);
    const cut = result.boundaries.find((b) => parts.every((id) => b.zones.includes(id)));
    expect(cut?.flat).toBe(true);
    expect(cut?.status).not.toBe('not-flat');
  }, 60_000);

  it('renombrar pone el nombre a la zona y no cambia las etiquetas', async () => {
    const result = await detect(recipe([{ type: 'rename', zone: ids.head, name: 'Cabeza' }]));
    expect(result.zones.find((z) => z.id === ids.head)?.name).toBe('Cabeza');
    expect(labelsHash(result)).toBe(labelsHash(base));
  }, 60_000);
});
