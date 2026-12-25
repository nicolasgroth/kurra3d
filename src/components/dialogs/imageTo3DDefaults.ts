/**
 * @file src/components/dialogs/imageTo3DDefaults.ts
 * @description Base y relieve con los que abre cada modo de «Imagen a 3D»: los mismos que usa el motor si no se los dan
 * (`OPERATION_DEFAULTS.imageCutter` en el cortador, `OPERATION_DEFAULTS.imageRelief` en los demás modos).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { OPERATION_DEFAULTS } from '../../engine/operationLimits';
import type { ImageTo3DOptions } from '../../types/kura';

/** Base y relieve iniciales del modo (mm). */
export function reliefDefaultsFor(mode: NonNullable<ImageTo3DOptions['shapeMode']>): { baseMm: number; reliefMm: number } {
  return mode === 'cutter'
    ? { baseMm: OPERATION_DEFAULTS.imageCutter.baseMm, reliefMm: OPERATION_DEFAULTS.imageCutter.bladeMm }
    : { ...OPERATION_DEFAULTS.imageRelief };
}
