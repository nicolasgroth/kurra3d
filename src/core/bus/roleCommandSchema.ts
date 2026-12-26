/**
 * @file src/core/bus/roleCommandSchema.ts
 * @description Parámetros de `set_object_role`: los leen igual el Command Bus de la app y el servidor MCP sin interfaz.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { OBJECT_ROLES, readRoleInput, REFERENCE_OPACITY } from '../scene/objectRole';
import { CommandError } from './commandErrors';
import { readBoolean, readEnum, readNumber, type RawParams } from './commandValidation';

/** Lee `role` (o el alias `isHole`) y `referenceOpacity`; exige al menos uno. */
export function parseSetObjectRole(p: RawParams) {
  const role = readRoleInput({ role: readEnum(p, OBJECT_ROLES, 'role'), isHole: readBoolean(p, 'isHole') });
  const referenceOpacity = readNumber(p, { min: REFERENCE_OPACITY.min, max: REFERENCE_OPACITY.max }, 'referenceOpacity', 'opacity');
  if (role === undefined && referenceOpacity === undefined) {
    throw new CommandError('invalid-params', 'bus.error.invalidParam', { param: 'role', expected: OBJECT_ROLES.join(' | ') });
  }
  return { role, referenceOpacity };
}
