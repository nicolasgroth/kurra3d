/**
 * @file src/engine/zones/__tests__/zonesBaseCache.test.ts
 * @description Reuso de la detección entre ediciones de «Dividir por zonas»: con un caché de quien llama, la
 * detección base se calcula una vez por (huella de la malla, método, sensibilidad); unir, renombrar o deshacer
 * después no la vuelven a correr y dan lo mismo que sin caché (criterio 3). Otra sensibilidad u otra malla sí
 * detectan, y el caché no pasa de su tamaño.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { SceneObject } from '../../../types/kura';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { resolveZones } from '../resolveZones';
import { createZonesBaseCache } from '../zoneBaseCache';
import type { ZoneEdit, ZoneRecipe } from '../zoneTypes';
import { boxWithNubMesh, mannequinMesh } from './zoneFixtures';
import { labelsHash } from './zoneTestUtils';

const recipe = (edits: ZoneEdit[] = [], sensitivity = 0.1): ZoneRecipe => ({ method: 'branches', sensitivity, edits });

describe('caché de la detección base', () => {
  let obj: SceneObject;

  beforeAll(async () => {
    obj = makeObject('muneco', await mannequinMesh());
  }, 60_000);

  it('una edición después de detectar no vuelve a correr la detección y da lo mismo que sin caché', async () => {
    const cache = createZonesBaseCache();
    const base = await resolveZones(obj, recipe(), { cache });
    expect(cache.stats()).toEqual({ entries: 1, detections: 1, reused: 0 });
    const edits: ZoneEdit[] = [{ type: 'merge', zones: ['z1', 'z2'] }, { type: 'rename', zone: 'z3', name: 'Brazo' }];
    const edited = await resolveZones(obj, recipe(edits), { cache });
    const undone = await resolveZones(obj, recipe(), { cache });
    expect(cache.stats()).toEqual({ entries: 1, detections: 1, reused: 2 });
    const { meshFingerprint: _f, ...plain } = await resolveZones(obj, recipe(edits));
    const { meshFingerprint: _g, ...cached } = edited;
    expect(cached).toEqual(plain);
    expect(labelsHash(undone)).toBe(labelsHash(base));
    expect(labelsHash(edited)).not.toBe(labelsHash(base));
  }, 60_000);

  it('otra sensibilidad u otra malla detectan de nuevo; el caché guarda a lo más su tamaño', async () => {
    // Solo cuenta detecciones: no depende del tamaño, basta una malla chica.
    const small = makeObject('caja', await boxWithNubMesh());
    const cache = createZonesBaseCache(1);
    await resolveZones(small, recipe(), { cache });
    await resolveZones(small, recipe([], 0.2), { cache });
    await resolveZones({ ...small, position: [5, 0, 0] }, recipe(), { cache });
    expect(cache.stats()).toEqual({ entries: 1, detections: 3, reused: 0 });
  }, 60_000);
});
