/**
 * @file src/store/commandRefusal.ts
 * @description Código estable de cada rechazo de una acción del store, según la clave de su texto (no según el texto
 * traducido): lo registra la propia acción al rechazar (`actionOutcome.ts`) y lo devuelve el Command Bus.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { CommandErrorCode } from '../core/bus/commandErrors';
import type { EngineWarningCode } from '../engine/engineErrors';
import type { TranslationKey } from '../i18n';

export type RefusalCode = CommandErrorCode | EngineWarningCode;

const CODE_BY_KEY: Partial<Record<TranslationKey, RefusalCode>> = {
  'store.error.busy': 'busy',
  'fileProject.busy': 'busy',
  'export.alreadyRunning': 'busy',
  'store.error.locked': 'locked',
  'groups.toast.locked': 'locked',
  'groups.toast.lockedUngroup': 'locked',
  'store.operationCancelled': 'cancelled',
  'toast.booleanNoContact': 'BOOLEAN_NO_EFFECT',
};

/** Código del rechazo `key`: el propio o, si no tiene, `failed` para un error y `precondition` para lo que solo falta. */
export function refusalCode(key: TranslationKey, kind: 'info' | 'error'): RefusalCode {
  return CODE_BY_KEY[key] ?? (kind === 'error' ? 'failed' : 'precondition');
}
