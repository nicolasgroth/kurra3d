/**
 * @file src/store/__tests__/splitJointDefaults.test.ts
 * @description El lector de `split_for_bed` de la app y `split_by_zones` dan, sin opciones, el mismo conector y las
 * mismas opciones de ejecución: las de la fuente única `SPLIT_JOINT_DEFAULTS` (`core/bus/splitJointOptions.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, expect, it } from 'vitest';
import { SPLIT_JOINT_DEFAULTS } from '../../core/bus/splitJointOptions';
import { parseSplitByZones } from '../../core/bus/splitZonesSchema';
import { parseSplitForBed } from '../splitCommandSchemas';
import { addBox, resetStore, store } from './storeTestUtils';

beforeEach(() => resetStore());

it('split_for_bed (app) y split_by_zones toman los valores por defecto de la misma fuente', async () => {
  const box = await addBox(300);
  const forBed = parseSplitForBed(store(), { id: box.id }).execute;
  const byZones = parseSplitByZones({ objectId: box.id }).execute;
  expect(forBed).toEqual(byZones);
  expect(forBed.connector).toMatchObject({
    type: SPLIT_JOINT_DEFAULTS.connectorType, depth: SPLIT_JOINT_DEFAULTS.connectorDepth, tolerance: SPLIT_JOINT_DEFAULTS.tolerance,
    count: SPLIT_JOINT_DEFAULTS.connectorCount, minWallForConnectorMm: SPLIT_JOINT_DEFAULTS.minWallForConnectorMm,
  });
  expect(forBed.minFragmentMm3).toBe(SPLIT_JOINT_DEFAULTS.minFragmentMm3);
});
