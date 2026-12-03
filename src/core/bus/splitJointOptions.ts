/**
 * @file src/core/bus/splitJointOptions.ts
 * @description Opciones de unión, marcas y fragmentos que comparten «Dividir para imprimir» (`split_for_bed`) y
 * «Dividir por zonas» (`split_by_zones`): un solo fragmento zod (nombres, rangos de `OPERATION_RANGES` y del imán,
 * valores por defecto y descripciones), sus valores por defecto como fuente única (`SPLIT_JOINT_DEFAULTS`) y un solo
 * constructor del conector y de las opciones de ejecución, para el bus, el servidor MCP y el lector de la app.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { z } from 'zod';
import { OPERATION_DEFAULTS, OPERATION_RANGES as OR, type OperationRange } from '../../engine/operationLimits';
import { magnetConnector } from '../../engine/split/splitMagnet';
import type { BedSplitExecuteOptions, SplitConnectorOptions } from '../../engine/split/splitTypes';
import { MAGNET_DEFAULTS as MD, MAGNET_RANGES as MR } from '../addons/magnetPocket';

export const SPLIT_CONNECTOR_TYPES = ['none', 'dowel', 'peg', 'dovetail', 'lap', 'loose-dowel', 'magnet'] as const;
export type SplitConnectorType = (typeof SPLIT_CONNECTOR_TYPES)[number];
/** Radio (mm) con el que se planifica un conector de tamaño automático. */
export const FALLBACK_CONNECTOR_SIZE_MM = 4;

const SD = OPERATION_DEFAULTS.split;

/** Valores por defecto de las opciones de unión, marcas y fragmentos (fuente única de las dos herramientas). */
export const SPLIT_JOINT_DEFAULTS = {
  connectorType: 'dowel' as SplitConnectorType,
  magnetShape: MD.shape,
  magnetDiameterMm: MD.sizeMm,
  magnetHeightMm: MD.heightMm,
  magnetClearanceMm: MD.clearanceMm,
  magnetDepthClearanceMm: MD.depthClearanceMm,
  magnetCount: 'auto' as number | 'auto',
  minWallForConnectorMm: SD.minWallForConnectorMm,
  lapHeightMm: SD.lapHeightMm,
  connectorSize: SD.connectorSize as number | 'auto',
  connectorDepth: 6,
  tolerance: 0.25,
  connectorCount: 2,
  labels: 'none' as 'none' | 'engraved',
  labelDepthMm: SD.labelDepthMm,
  labelMinHeightMm: SD.labelMinHeightMm,
  labelPlacement: 'auto' as 'auto' | 'joint' | 'outside',
  reinforceWeakJoints: SD.reinforceWeakJoints,
  minFragmentMm3: SD.minFragmentMm3,
} as const;

const range = (r: OperationRange) => {
  const low = r.exclusiveMin ? z.number().gt(r.min) : z.number().min(r.min);
  return r.integer ? low.max(r.max).int() : low.max(r.max);
};
const D = SPLIT_JOINT_DEFAULTS;

/** Fragmento zod de las opciones de unión, marcas y fragmentos (con sus valores por defecto). */
export const SPLIT_JOINT_OPTIONS_SHAPE = {
  connectorType: z.enum(SPLIT_CONNECTOR_TYPES).default(D.connectorType)
    .describe('dowel = fixed peg on one part; loose-dowel = blind holes in both parts plus separate printed dowels (no protrusions); ' +
      'magnet = facing magnet pockets (round, square or rectangular) on both faces of each cut so the model comes apart (glue each pair with opposite poles). ' +
      'dovetail needs a slot open along its slide (only the app option "through dovetail", on straight cuts); otherwise a closed slot could not assemble, ' +
      'so the joint uses a dowel at the same centers (warning SPLIT_DOVETAIL_BLIND).'),
  magnetShape: z.enum(['round', 'square', 'rect']).default(D.magnetShape)
    .describe('connectorType="magnet": magnet shape. square/rect pockets have the same orientation in both parts, with the length along the longest direction of the section.'),
  magnetDiameterMm: range(MR.sizeMm).default(D.magnetDiameterMm).describe('connectorType="magnet": diameter (round), side (square) or length (rect) of the magnet in mm (default 5).'),
  magnetWidthMm: range(MR.widthMm).optional().describe('connectorType="magnet" with magnetShape="rect" (required there): magnet width in mm.'),
  magnetHeightMm: range(MR.heightMm).default(D.magnetHeightMm).describe('connectorType="magnet": magnet height in mm (default 2); each pocket is height + depth clearance deep.'),
  magnetClearanceMm: range(MR.clearanceMm).default(D.magnetClearanceMm).describe('connectorType="magnet": clearance added to the diameter.'),
  magnetDepthClearanceMm: range(MR.depthClearanceMm).default(D.magnetDepthClearanceMm).describe('connectorType="magnet": clearance added to the depth.'),
  magnetCount: z.union([range(OR.cut.connectorCount), z.literal('auto')]).default(D.magnetCount)
    .describe("connectorType=\"magnet\": magnets per joint, or 'auto' (at least one per island and two per joint when they fit)."),
  minWallForConnectorMm: range(OR.split.minWallForConnectorMm).default(D.minWallForConnectorMm).describe('Minimum section thickness to place a connector; thinner sections are left for gluing.'),
  lapHeightMm: range(OR.split.lapHeightMm).default(D.lapHeightMm).describe('Edge overlap height in mm.'),
  connectorSize: z.union([range(OR.cut.connectorSize), z.literal('auto')]).default(D.connectorSize)
    .describe("Connector radius/half-width in mm, or 'auto' (default): each joint uses its own recommended radius for its contact area and the part it holds. A number is respected as given (a joint under the recommended radius is reported as weak)."),
  connectorDepth: range(OR.cut.connectorDepth).default(D.connectorDepth),
  tolerance: range(OR.cut.tolerance).default(D.tolerance).describe('Fit clearance in mm.'),
  connectorCount: range(OR.cut.connectorCount).default(D.connectorCount),
  labels: z.enum(['none', 'engraved']).default(D.labels).describe('Engraved mating marks on the joint faces.'),
  labelDepthMm: range(OR.split.labelDepthMm).default(D.labelDepthMm),
  labelMinHeightMm: range(OR.split.labelMinHeightMm).default(D.labelMinHeightMm),
  labelPlacement: z.enum(['auto', 'joint', 'outside']).default(D.labelPlacement).describe('Mark on the joint face, outside next to the edge, or automatic.'),
  reinforceWeakJoints: z.boolean().default(D.reinforceWeakJoints).describe('true = enlarges or adds connectors when a joint would be weak for its size (changes the radius you asked for). Off by default: weak joints are only reported.'),
  minFragmentMm3: range(OR.split.minFragmentMm3).default(D.minFragmentMm3).describe('Smaller loose bodies are merged into the neighboring part.'),
};

/** Las opciones ya validadas (con sus valores por defecto aplicados). */
export type SplitJointValues = z.output<z.ZodObject<typeof SPLIT_JOINT_OPTIONS_SHAPE>>;
type FixedValues = Pick<SplitJointValues, 'connectorSize' | 'connectorDepth' | 'tolerance' | 'connectorCount' | 'minWallForConnectorMm' | 'lapHeightMm'>;

/** Conector fijo (espiga, tetón, cola de milano, solape o tarugo suelto): `'auto'` = radio recomendado por unión. */
export function fixedConnector(type: Exclude<SplitConnectorType, 'none' | 'magnet'>, v: FixedValues): SplitConnectorOptions {
  const sizeAuto = v.connectorSize === 'auto';
  return {
    type, size: v.connectorSize === 'auto' ? FALLBACK_CONNECTOR_SIZE_MM : v.connectorSize, ...(sizeAuto ? { sizeAuto: true } : {}),
    depth: v.connectorDepth, tolerance: v.tolerance, count: Math.max(1, v.connectorCount),
    minWallForConnectorMm: v.minWallForConnectorMm, lapHeightMm: v.lapHeightMm,
  };
}

/**
 * El conector de las opciones (`null` sin conector). `rectWidth` da el ancho del imán rectangular o lanza el error de
 * quien llama si falta.
 */
export function jointConnector(v: SplitJointValues, rectWidth: (widthMm: number | undefined) => number): SplitConnectorOptions | null {
  if (v.connectorType === 'none') return null;
  if (v.connectorType !== 'magnet') return fixedConnector(v.connectorType, v);
  return magnetConnector({
    shape: v.magnetShape, sizeMm: v.magnetDiameterMm, heightMm: v.magnetHeightMm, clearanceMm: v.magnetClearanceMm,
    depthClearanceMm: v.magnetDepthClearanceMm, hidden: false, ...(v.magnetShape === 'rect' ? { widthMm: rectWidth(v.magnetWidthMm) } : {}),
  }, v.magnetCount);
}

/** Opciones de ejecución de Dividir (conector, marcas y fragmentos) a partir de las opciones validadas. */
export function jointExecuteOptions(v: SplitJointValues, connector: SplitConnectorOptions | null): Pick<
  BedSplitExecuteOptions, 'connector' | 'labels' | 'labelDepthMm' | 'labelMinHeightMm' | 'labelPlacement' | 'minFragmentMm3' | 'reinforceWeakJoints'
> {
  return {
    connector, labels: v.labels, labelDepthMm: v.labelDepthMm, labelMinHeightMm: v.labelMinHeightMm,
    labelPlacement: v.labelPlacement, minFragmentMm3: v.minFragmentMm3, reinforceWeakJoints: v.reinforceWeakJoints,
  };
}
