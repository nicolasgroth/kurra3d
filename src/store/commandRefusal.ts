/**
 * @file src/store/commandRefusal.ts
 * @description Por qué una acción del store no hizo nada, para el Command Bus: las acciones devuelven vacío y muestran el
 * motivo en un aviso («Las piezas no se tocan…»). Quien mandó el comando (MCP, asistente) recibe ese mismo texto con un
 * código estable, en vez de «No se pudo completar».
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { CommandErrorCode } from '../core/bus/commandErrors';
import type { EngineWarningCode } from '../engine/engineErrors';
import type { TranslationKey } from '../i18n';
import type { ToastHistoryEntry } from './storeTypes';

export type RefusalCode = CommandErrorCode | EngineWarningCode;

/** Avisos con código propio; los demás son `precondition` (falta algo) o `failed` (un error). */
const CODE_BY_NOTICE: Partial<Record<TranslationKey, RefusalCode>> = {
  'store.error.busy': 'busy',
  'store.error.locked': 'locked',
  'groups.toast.locked': 'locked',
  'store.operationCancelled': 'cancelled',
  'toast.booleanNoContact': 'BOOLEAN_NO_EFFECT',
  'engineWarning.BOOLEAN_NO_EFFECT': 'BOOLEAN_NO_EFFECT',
};

/** El último aviso de `history` que no estaba al empezar el comando y no es un éxito, o null si la acción calló. */
export function shownRefusal(
  history: readonly ToastHistoryEntry[],
  seen: ReadonlySet<string>,
  tr: (key: TranslationKey) => string,
): { message: string; code: RefusalCode } | null {
  const notice = history.findLast((entry) => !seen.has(entry.id) && entry.kind !== 'success');
  if (!notice) return null;
  const known = (Object.keys(CODE_BY_NOTICE) as TranslationKey[]).find((key) => tr(key) === notice.text);
  return { message: notice.text, code: (known && CODE_BY_NOTICE[known]) ?? (notice.kind === 'error' ? 'failed' : 'precondition') };
}
