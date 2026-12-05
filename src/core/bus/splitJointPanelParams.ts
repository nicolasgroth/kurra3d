/**
 * @file src/core/bus/splitJointPanelParams.ts
 * @description Pasa las opciones de unión del panel de Dividir (el conector del motor y las opciones de ejecución:
 * marcas y firmeza) a los parámetros de `split_by_zones` (los mismos nombres que `kura_split_for_bed`, ver
 * `splitJointOptions.ts`), para que el panel mande al bus la misma petición que el servidor MCP.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { SplitConnectorOptions } from '../../engine/split/splitTypes';

/** Lo que el panel de Dividir sabe de las marcas y la firmeza (las opciones de ejecución que no son el conector). */
export interface SplitJointPanelOptions {
  labels?: 'none' | 'engraved';
  labelDepthMm?: number;
  labelPlacement?: 'auto' | 'joint' | 'outside';
  reinforceWeakJoints?: boolean;
}

/** Parámetros de unión de `split_by_zones` (los de `SPLIT_JOINT_OPTIONS_SHAPE`) para el conector y las opciones del panel. */
export function panelJointParams(connector: SplitConnectorOptions | null, execute: SplitJointPanelOptions): Record<string, unknown> {
  const marks = {
    ...(execute.labels ? { labels: execute.labels } : {}),
    ...(execute.labelDepthMm !== undefined ? { labelDepthMm: execute.labelDepthMm } : {}),
    ...(execute.labelPlacement ? { labelPlacement: execute.labelPlacement } : {}),
    ...(execute.reinforceWeakJoints !== undefined ? { reinforceWeakJoints: execute.reinforceWeakJoints } : {}),
  };
  if (!connector) return { connectorType: 'none', ...marks };
  if (connector.type === 'magnet' && connector.magnet) {
    const m = connector.magnet;
    return {
      connectorType: 'magnet',
      magnetShape: m.shape,
      magnetDiameterMm: m.sizeMm,
      ...(m.shape === 'rect' && m.widthMm !== undefined ? { magnetWidthMm: m.widthMm } : {}),
      magnetHeightMm: m.heightMm,
      magnetClearanceMm: m.clearanceMm,
      magnetDepthClearanceMm: m.depthClearanceMm,
      magnetCount: connector.countAuto ? 'auto' : connector.count,
      ...marks,
    };
  }
  return {
    connectorType: connector.type,
    connectorSize: connector.sizeAuto ? 'auto' : connector.size,
    connectorDepth: connector.depth,
    tolerance: connector.tolerance,
    connectorCount: connector.count,
    ...(connector.minWallForConnectorMm !== undefined ? { minWallForConnectorMm: connector.minWallForConnectorMm } : {}),
    ...(connector.lapHeightMm !== undefined ? { lapHeightMm: connector.lapHeightMm } : {}),
    ...marks,
  };
}
