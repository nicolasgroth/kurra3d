/**
 * @file src/store/cancelConfirmPreference.ts
 * @description Preferencia «Confirmar antes de cancelar una operación» (encendida por defecto). Se guarda en
 * localStorage con el mismo mecanismo tolerante de `preferencesStorage`; nunca va en el `.kura`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { readStorage, writeStorage } from './preferencesStorage';

export const STORAGE_CONFIRM_CANCEL_KEY = 'kura3d-confirm-cancel-operation';

/** Encendida salvo que el usuario la haya apagado de forma explícita. */
export function loadConfirmCancel(): boolean {
  return readStorage(STORAGE_CONFIRM_CANCEL_KEY) !== 'off';
}

export function saveConfirmCancel(enabled: boolean): void {
  writeStorage(STORAGE_CONFIRM_CANCEL_KEY, enabled ? null : 'off');
}
