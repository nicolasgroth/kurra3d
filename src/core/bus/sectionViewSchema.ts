/**
 * @file src/core/bus/sectionViewSchema.ts
 * @description Validación de `set_section_view` (módulo «Rayos X», `kura.section-view`), pura y sin store: encender o
 * apagar la vista de sección y su altura en mm (eje Z del usuario), lo mismo que el botón y el deslizador de la barra
 * de vista. Al menos un campo; claves desconocidas, tipos incorrectos o alturas fuera de rango son `invalid-params`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { OperationRange } from '../../engine/operationLimits';
import { CommandError } from './commandErrors';
import { readBoolean, readRange, type RawParams } from './commandValidation';
import { MAX_ABS_COORDINATE } from './transformLimits';

/** Rangos de la vista de sección (fuente única para el bus y el servidor MCP). */
export const SECTION_VIEW_RANGES = {
  /** Altura del plano sobre la cama, en mm: de la cama al tope de coordenadas. */
  heightMm: { min: 0, max: MAX_ABS_COORDINATE },
} as const satisfies Record<string, OperationRange>;

const FIELDS = ['enabled', 'heightMm'] as const;

export interface SectionViewPatch {
  enabled?: boolean;
  heightMm?: number;
}

const invalid = (param: string, expected: string) => new CommandError('invalid-params', 'bus.error.invalidParam', { param, expected });

/** Cambio pedido a la vista de sección: `enabled` y/o `heightMm`. */
export function parseSetSectionView(p: RawParams): SectionViewPatch {
  for (const key of Object.keys(p)) {
    if (!(FIELDS as readonly string[]).includes(key)) throw invalid(key, `one of ${FIELDS.join(', ')}`);
  }
  const enabled = readBoolean(p, 'enabled');
  const heightMm = readRange(p, SECTION_VIEW_RANGES.heightMm, 'heightMm');
  if (enabled === undefined && heightMm === undefined) throw invalid('params', `at least one of ${FIELDS.join(', ')}`);
  return { ...(enabled === undefined ? {} : { enabled }), ...(heightMm === undefined ? {} : { heightMm }) };
}
