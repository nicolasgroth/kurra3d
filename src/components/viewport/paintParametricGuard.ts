/**
 * @file src/components/viewport/paintParametricGuard.ts
 * @description Aviso antes del primer trazo del pincel sobre un objeto paramétrico (primitiva o rosca)
 * cuando el trazo refinará su malla: desde ahí el objeto deja de editarse por parámetros. Se pregunta
 * una sola vez por objeto (propio de Pintar); «no volver a preguntar» es el mismo de las demás operaciones
 * (`askBeforeParamsLoss` del store) y vale para toda la sesión. Deshacer devuelve el objeto paramétrico intacto.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { t } from '../../i18n';
import { hasLiveParameters } from '../../core/scene/parametersLost';
import { askParamsLoss } from '../../store/parametricLossGuard';
import { useKuraStore } from '../../store/useKuraStore';
import type { LanguageCode, SceneObject } from '../../types/kura';

/** Objetos ya consultados (aceptados) en esta sesión. */
const handled = new Set<string>();

/** true si pintar este objeto con el pincel de borde fino lo dejaría sin parámetros. */
export function paintWouldDropParameters(obj: SceneObject, willRefine: boolean): boolean {
  if (!useKuraStore.getState().askBeforeParamsLoss || !willRefine || handled.has(obj.id)) return false;
  return hasLiveParameters(obj);
}

/** Pregunta al usuario; devuelve true si debe pintarse. Recuerda la respuesta afirmativa. */
export async function confirmPaintOnParametric(obj: SceneObject, language: LanguageCode): Promise<boolean> {
  const accepted = await askParamsLoss(language, {
    title: t(language, 'paint.parametric.title'),
    message: t(language, 'paint.parametric.message', { name: obj.name }),
    go: { id: 'paint', label: t(language, 'paint.parametric.paint') },
    goAlways: { id: 'paintAlways', label: t(language, 'paint.parametric.paintAlways') },
  }, () => useKuraStore.setState({ askBeforeParamsLoss: false }));
  if (accepted) handled.add(obj.id);
  return accepted;
}

/** Solo para pruebas: olvida las respuestas de la sesión. */
export function resetPaintParametricGuard(): void {
  handled.clear();
  useKuraStore.setState({ askBeforeParamsLoss: true });
}
