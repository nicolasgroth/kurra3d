/**
 * @file src/core/bus/zodCommandError.ts
 * @description Paso de un error de validación de zod al error tipado del Command Bus (`invalid-params` con la ruta del
 * parámetro y lo esperado). Lo usan los esquemas zod compartidos entre el bus y el servidor MCP (Dividir por zonas,
 * Detallar), así un valor fuera de rango da el mismo error en los dos caminos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { z } from 'zod';
import { CommandError } from './commandErrors';

/** Ruta de un error de zod como la nombra el bus: `edits[0].sensitivity`, `bed.widthMm`. */
function pathName(path: readonly PropertyKey[]): string {
  return path.reduce<string>((out, key) => (typeof key === 'number' ? `${out}[${key}]` : out ? `${out}.${String(key)}` : String(key)), '');
}

/** El primer error de zod como el error tipado del bus (`invalid-params` con el parámetro y lo esperado). */
export function zodCommandError(error: z.ZodError): CommandError {
  const issue = error.issues[0];
  let path: PropertyKey[] = [...issue.path];
  // Un campo desconocido se nombra con su ruta (zod la da sin la clave); una edición de tipo desconocido ya trae `type`.
  if (issue.code === 'unrecognized_keys') path = [...path, issue.keys[0]];
  return new CommandError('invalid-params', 'bus.error.invalidParam', { param: pathName(path) || 'params', expected: issue.message });
}
