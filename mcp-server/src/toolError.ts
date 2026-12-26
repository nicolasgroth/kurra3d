/**
 * @file mcp-server/src/toolError.ts
 * @description Rechazo de una herramienta con su código, el mismo que daría el Command Bus de la app (`locked`,
 * `not-found`…) o uno del motor. Aparte del motor para que el puente y las rutas de exportación no lo carguen.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { CommandErrorCode } from '../../src/core/bus/commandErrors';
import type { EngineWarningCode } from '../../src/engine/engineErrors';

export class ToolError extends Error {
  constructor(
    readonly code: CommandErrorCode | EngineWarningCode,
    message: string,
    readonly params: Record<string, string | number> = {},
  ) {
    super(message);
    this.name = 'ToolError';
  }
}
