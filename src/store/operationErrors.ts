/**
 * @file src/store/operationErrors.ts
 * @description Puente entre los errores/avisos tipados del motor y la interfaz: traduce un error
 * de operación al idioma activo (`localizeEngineError`), recuerda el último error para que el
 * Command Bus pueda devolver su código estable (`errorCode`) y convierte avisos del motor en textos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { localizeEngineErrorForUser, localizeEngineWarningForUser } from './userEngineMessages';
import {
  isEngineError,
  warningVolumeMm3,
  type EngineErrorCode,
  type EngineWarning,
} from '../engine/engineErrors';
import type { RefusalCode } from './commandRefusal';
import type { LanguageCode, UnitSystem } from '../types/kura';
import { formatPositiveVolume } from '../utils/units';

/** Fallo o rechazo traducido de una operación, con su código si lo tiene (el del motor o el del rechazo). */
export interface OperationFailure {
  message: string;
  code?: EngineErrorCode | RefusalCode;
}

/** Registro del último fallo o rechazo (uno del store y uno por comando del bus: `actionOutcome.ts`). */
export interface OperationErrorTracker {
  /** Guarda el error y devuelve su texto en `lang`, o `message` si quien informa sabe algo más preciso. */
  record(err: unknown, lang: LanguageCode, message?: string): string;
  /** Guarda por qué una acción no hizo nada, aunque no haya fallado. */
  refuse(refusal: { message: string; code: RefusalCode }): void;
  /** Devuelve el último fallo registrado y lo olvida. */
  take(): OperationFailure | null;
  /** Olvida cualquier fallo previo (al empezar un comando). */
  clear(): void;
}

/** Crea un registro de errores de operación. */
export function createOperationErrorTracker(): OperationErrorTracker {
  let last: OperationFailure | null = null;
  return {
    record(err, lang, message = localizeEngineErrorForUser(lang, err)) {
      last = { message, code: isEngineError(err) ? err.code : undefined };
      return message;
    },
    refuse(refusal) {
      last = refusal;
    },
    take() {
      const value = last;
      last = null;
      return value;
    },
    clear() {
      last = null;
    },
  };
}

/** El volumen que da un aviso, como lo escribe el inspector, en la unidad elegida (los comandos lo dan en mm³). */
function withVolumeInUnit(lang: LanguageCode, warning: EngineWarning, unit: UnitSystem): EngineWarning {
  const volume = warningVolumeMm3(warning);
  if (volume === null) return warning;
  return { ...warning, params: { ...warning.params, extra: formatPositiveVolume(volume, unit, lang) } };
}

/** Textos localizados de los avisos del motor (vacío si no hay), con los volúmenes en la unidad elegida en la app. */
export function localizeWarnings(lang: LanguageCode, warnings: readonly EngineWarning[] | undefined, unit: UnitSystem): string[] {
  return (warnings ?? []).map((warning) => localizeEngineWarningForUser(lang, withVolumeInUnit(lang, warning, unit)));
}
