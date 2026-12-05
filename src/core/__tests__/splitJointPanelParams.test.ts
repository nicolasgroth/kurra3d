/**
 * @file src/core/__tests__/splitJointPanelParams.test.ts
 * @description Las opciones de unión del panel de Dividir pasan a los parámetros de `split_by_zones` y el esquema
 * compartido los acepta y reconstruye el mismo conector (ida y vuelta), para espiga de tamaño automático, solape,
 * sin conector e imanes.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { parseSplitByZones } from '../bus/splitZonesSchema';
import { magnetConnector } from '../../engine/split/splitMagnet';
import type { SplitConnectorOptions } from '../../engine/split/splitTypes';
import { MAGNET_DEFAULTS } from '../addons/magnetPocket';
import { panelJointParams } from '../bus/splitJointPanelParams';

const EXECUTE = { labels: 'engraved', labelDepthMm: 0.4, labelPlacement: 'joint', reinforceWeakJoints: true } as const;
const trip = (connector: SplitConnectorOptions | null) => parseSplitByZones({ objectId: 'a', ...panelJointParams(connector, EXECUTE) }).execute;
const base = { size: 4, depth: 6, tolerance: 0.25, count: 2 };

describe('panelJointParams', () => {
  it('sin conector pide connectorType none y conserva las marcas y la firmeza', () => {
    const execute = trip(null);
    expect(execute.connector).toBeNull();
    expect(execute).toMatchObject({ labels: 'engraved', labelDepthMm: 0.4, labelPlacement: 'joint', reinforceWeakJoints: true });
  });

  it('cada tipo de conector vuelve del esquema igual a como salió del panel', () => {
    const types: SplitConnectorOptions[] = [
      { type: 'dowel', ...base, minWallForConnectorMm: 8, lapHeightMm: 6 },
      { type: 'dowel', ...base, sizeAuto: true, minWallForConnectorMm: 8, lapHeightMm: 6 },
      { type: 'peg', ...base, minWallForConnectorMm: 7, lapHeightMm: 5 },
      { type: 'dovetail', ...base, minWallForConnectorMm: 7, lapHeightMm: 5 },
      { type: 'loose-dowel', ...base, minWallForConnectorMm: 9, lapHeightMm: 5 },
      { type: 'lap', ...base, minWallForConnectorMm: 8, lapHeightMm: 5 },
    ];
    for (const connector of types) expect(trip(connector).connector, connector.type + (connector.sizeAuto ? ' auto' : '')).toEqual(connector);
  });

  it('los imanes (redondo, rectangular con su ancho, cantidad automática) vuelven con su imán', () => {
    const round = magnetConnector({ ...MAGNET_DEFAULTS, shape: 'round' }, 'auto');
    expect(trip(round).connector).toEqual(round);
    const rect = magnetConnector({ ...MAGNET_DEFAULTS, shape: 'rect', widthMm: 4 }, 3);
    expect(panelJointParams(rect, EXECUTE)).toMatchObject({ magnetShape: 'rect', magnetWidthMm: 4, magnetCount: 3 });
    expect(trip(rect).connector).toEqual(rect);
  });
});
