/**
 * @file src/store/modules/splitZones/__tests__/splitZonesJointParams.test.ts
 * @description Las opciones de unión del panel de Dividir pasan a los parámetros de `split_by_zones` y el esquema
 * compartido los acepta y reconstruye el mismo conector (ida y vuelta), para espiga de tamaño automático, solape,
 * sin conector e imanes.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { parseSplitByZones } from '../../../../core/bus/splitZonesSchema';
import { magnetConnector } from '../../../../engine/split/splitMagnet';
import type { SplitConnectorOptions } from '../../../../engine/split/splitTypes';
import { MAGNET_DEFAULTS } from '../../../../core/addons/magnetPocket';
import { zonesJointParams } from '../splitZonesJointParams';

const roundTrip = (connector: SplitConnectorOptions | null) =>
  parseSplitByZones({ objectId: 'a', ...zonesJointParams(connector, { labels: 'engraved', labelDepthMm: 0.4, labelPlacement: 'auto', reinforceWeakJoints: false }) }).execute;

describe('zonesJointParams', () => {
  it('sin conector pide connectorType none', () => {
    expect(roundTrip(null).connector).toBeNull();
  });

  it('una espiga de tamaño automático vuelve con sus mismas medidas', () => {
    const dowel: SplitConnectorOptions = { type: 'dowel', size: 4, sizeAuto: true, depth: 6, tolerance: 0.25, count: 2, minWallForConnectorMm: 8, lapHeightMm: 6 };
    expect(roundTrip(dowel).connector).toMatchObject({ type: 'dowel', sizeAuto: true, depth: 6, tolerance: 0.25, count: 2, minWallForConnectorMm: 8 });
  });

  it('un solape y un imán de cantidad automática vuelven con su tipo y su imán', () => {
    expect(roundTrip({ type: 'lap', size: 4, depth: 6, tolerance: 0.25, count: 2, lapHeightMm: 5 }).connector).toMatchObject({ type: 'lap', lapHeightMm: 5 });
    const magnet = magnetConnector({ ...MAGNET_DEFAULTS }, 'auto');
    const back = roundTrip(magnet).connector;
    expect(back).toMatchObject({ type: 'magnet', countAuto: true });
    expect(back?.magnet).toMatchObject({ shape: MAGNET_DEFAULTS.shape, sizeMm: MAGNET_DEFAULTS.sizeMm, heightMm: MAGNET_DEFAULTS.heightMm });
  });
});
