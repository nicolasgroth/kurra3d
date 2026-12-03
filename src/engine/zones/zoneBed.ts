/**
 * @file src/engine/zones/zoneBed.ts
 * @description Volumen útil de la cama para «Dividir por zonas»: el mismo cálculo que `resolveOptions` de Dividir
 * (`split/splitPlan.ts`: margen por lado, con al menos `SPLIT_MIN_BED_CLEARANCE_MM`), sin importar ese módulo, que
 * arrastra Manifold y todo el planificador. `zoneBed.test.ts` comprueba que den lo mismo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Vec3 } from '../../types/kura';
import { EngineError } from '../engineErrors';
import { OPERATION_DEFAULTS } from '../operationLimits';
import type { ZoneBed } from './zoneTypes';

/** Holgura mínima por lado contra la cama (mm): la de Dividir (`SPLIT_MIN_BED_CLEARANCE_MM`). */
export const ZONE_MIN_BED_CLEARANCE_MM = 1;

/** Volumen útil (ejes internos: ancho, alto, fondo) de `bed`; error tipado si un lado o el margen no sirven. */
export function usableBed(bed: ZoneBed): Vec3 {
  const sides: Array<[string, number]> = [['bedWidthMm', bed.widthMm], ['bedDepthMm', bed.depthMm], ['bedHeightMm', bed.heightMm]];
  for (const [name, v] of sides) {
    if (!(Number.isFinite(v) && v > 0)) throw new EngineError('INVALID_PARAMETER', { name, value: String(v), min: 0, max: 10_000 });
  }
  const margin = bed.marginMm ?? OPERATION_DEFAULTS.split.marginMm;
  if (!(Number.isFinite(margin) && margin >= 0)) throw new EngineError('INVALID_PARAMETER', { name: 'marginMm', value: String(margin), min: 0, max: 50 });
  const clear = Math.max(margin, ZONE_MIN_BED_CLEARANCE_MM);
  const usable: Vec3 = [bed.widthMm - 2 * clear, bed.heightMm - 2 * clear, bed.depthMm - 2 * clear];
  if (usable.some((v) => !(v > 0))) {
    throw new EngineError('INVALID_PARAMETER', { name: 'marginMm', value: String(margin), min: 0, max: Math.min(bed.widthMm, bed.depthMm, bed.heightMm) / 2 });
  }
  return usable;
}
