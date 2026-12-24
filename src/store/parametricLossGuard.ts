/**
 * @file src/store/parametricLossGuard.ts
 * @description Aviso antes de perder los parámetros: ahuecar, unir, cortar, texturizar… dejan una pieza paramétrica sin
 * edición por medidas. Las acciones del store preguntan aquí después de validar y antes de tomar el bloqueo, así vale
 * desde cualquier botón, menú o atajo. No pregunta si ninguna pieza afectada tiene parámetros vigentes, si el usuario
 * pidió no volver a preguntar (`askBeforeParamsLoss`, solo de la sesión), si no hay un diálogo dibujado (pruebas, sin
 * interfaz). Un comando del bus, o lo ya confirmado por el usuario, corre por una vista propia (`unattendedView.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { hasLiveParameters } from '../core/scene/parametersLost';
import { inputsAreCurrent } from '../core/scene/sceneRules';
import { t, type TranslationKey } from '../i18n';
import type { LanguageCode, SceneObject } from '../types/kura';
import { askDecision, CANCEL_DECISION, hasDecisionHost, type DecisionAction } from '../utils/confirmDialog';

/** Lo que puede agregar quien llama a una acción que pregunta. */
export interface ParamsLossDetail {
  /** Frase que se antepone al mensaje (p. ej. «Restará Cilindro de Texto 3D.»): un solo cuadro dice todo. */
  detail?: string;
}

export interface ParamsLossRequest extends ParamsLossDetail {
  /** Clave del nombre de la operación, el mismo que muestra la interfaz (los puntos suspensivos finales se quitan). */
  operation: TranslationKey;
  /** Piezas que quedarían sin edición por parámetros (las que no los tienen se descartan aquí). */
  pieces: readonly SceneObject[];
  /** La operación puede no cambiar la malla (simplificar un cubo): el cuadro lo dice en condicional. */
  conditional?: boolean;
  /** Espera antes de abrir el cuadro (una acción que parte en un `pointerdown`). */
  beforeAsk?: () => Promise<void>;
  /** La acción no toma el bloqueo: se pregunta aunque haya otra operación en curso. */
  ignoreLock?: boolean;
}

/** Versión para la interfaz que habla con el bus (Cortar por zonas, Detallar): las piezas van por id. */
export interface ParamsLossUiRequest extends ParamsLossDetail {
  operation: TranslationKey;
  ids: readonly string[];
}

export interface ParamsLossSliceState {
  /** false tras «no volver a preguntar»: vale para todas las operaciones y para Pintar. No se guarda. */
  askBeforeParamsLoss: boolean;
  /** Pregunta por las piezas dadas y dice si se sigue (true también cuando no hay nada que preguntar). */
  confirmParamsLoss: (request: ParamsLossUiRequest) => Promise<boolean>;
  /** `confirmParamsLoss` abriría el cuadro ahora: el panel puede calcular primero y juntar todo en una sola pregunta. */
  asksParamsLoss: (request: ParamsLossUiRequest) => boolean;
}

/** Textos y botones de una pregunta. */
export interface ParamsLossQuestion {
  title: string;
  message: string;
  /** Seguir, y seguir sin volver a preguntar en la sesión. */
  go: Pick<DecisionAction, 'id' | 'label'>;
  goAlways: Pick<DecisionAction, 'id' | 'label'>;
}

/** Abre el cuadro común (foco en Cancelar). `goAlways` apaga la pregunta para el resto de la sesión. */
export async function askParamsLoss(language: LanguageCode, q: ParamsLossQuestion, stopAsking: () => void): Promise<boolean> {
  const actions: DecisionAction[] = [
    { ...q.go, tone: 'primary' },
    q.goAlways,
    { id: CANCEL_DECISION, label: t(language, 'dialog.cancel') },
  ];
  const decision = await askDecision({ title: q.title, message: q.message, safeId: CANCEL_DECISION, actions });
  if (decision === q.goAlways.id) stopAsking();
  return decision === q.go.id || decision === q.goAlways.id;
}

/** «Cubo 1», «Cubo 1» y «Esfera 1», o «Cubo 1», «Esfera 1» y 3 más. */
function pieceNames(language: LanguageCode, pieces: readonly SceneObject[]): string {
  const [a, b] = pieces.map((o) => o.name);
  if (pieces.length === 1) return t(language, 'paramsLoss.pieces.one', { a });
  if (pieces.length === 2) return t(language, 'paramsLoss.pieces.two', { a, b });
  return t(language, 'paramsLoss.pieces.more', { a, b, count: pieces.length - 2 });
}

export function paramsLossQuestion(
  language: LanguageCode, operation: TranslationKey, pieces: readonly SceneObject[], detail?: string, conditional = false,
): ParamsLossQuestion {
  const name = t(language, operation).replace(/\s*(…|\.\.\.)$/, '');
  const message = t(language, `paramsLoss.${conditional ? 'maybe' : 'message'}.${pieces.length === 1 ? 'one' : 'other'}`, { pieces: pieceNames(language, pieces) });
  return {
    title: t(language, conditional ? 'paramsLoss.titleMaybe' : 'paramsLoss.title', { operation: name }),
    message: detail?.trim() ? `${detail.trim()} ${message}` : message,
    go: { id: 'go', label: t(language, 'paramsLoss.go', { operation: name }) },
    goAlways: { id: 'goAlways', label: t(language, 'paramsLoss.goAlways', { operation: name }) },
  };
}

export interface ParamsLossDeps {
  get: () => { language: LanguageCode; objects: SceneObject[]; askBeforeParamsLoss: boolean };
  stopAsking: () => void;
  isLocked: () => boolean;
  /** Hay una operación recién cancelada que aún no suelta el bloqueo, y la espera a que lo suelte. */
  releasePending: () => boolean;
  waitForRelease: () => Promise<boolean>;
  /** Las piezas cambiaron mientras el cuadro estaba abierto: aviso de siempre. */
  onStale: () => void;
}

export interface ParamsLossGuard {
  /**
   * `null` si no hay nada que preguntar: la acción sigue en el mismo turno, como siempre. Si no, la respuesta. Uso:
   * `const asked = confirm(…); if (asked && !(await asked)) return <vacío>;`
   */
  confirm: (request: ParamsLossRequest) => Promise<boolean> | null;
  /** `confirm` abriría el cuadro ahora mismo: para decidir antes si conviene calcular primero (`computeAskApply`). */
  asks: (request: ParamsLossRequest) => boolean;
}

export function createParamsLossGuard(deps: ParamsLossDeps): ParamsLossGuard {
  let asking = false;

  const ask = async (request: ParamsLossRequest, pieces: readonly SceneObject[]): Promise<boolean> => {
    // Con un cuadro abierto, otra petición (un doble clic) no lo reemplaza: se ignora.
    if (asking) return false;
    asking = true;
    try {
      if (deps.releasePending()) await deps.waitForRelease();
      await request.beforeAsk?.();
      const { language } = deps.get();
      const question = paramsLossQuestion(language, request.operation, pieces, request.detail, request.conditional);
      if (!(await askParamsLoss(language, question, deps.stopAsking))) return false;
      if (inputsAreCurrent(deps.get().objects, [...request.pieces])) return true;
      deps.onStale();
      return false;
    } finally {
      asking = false;
    }
  };

  /** Piezas por las que hay que preguntar; ninguna si no corresponde preguntar. */
  const piecesToAsk = (request: ParamsLossRequest): readonly SceneObject[] => {
    if (!deps.get().askBeforeParamsLoss || !hasDecisionHost()) return [];
    // Ocupado: no se pregunta por algo que se va a rechazar; el bloqueo de la acción da su aviso.
    if (!request.ignoreLock && deps.isLocked() && !deps.releasePending()) return [];
    return request.pieces.filter(hasLiveParameters);
  };

  return {
    confirm: (request) => {
      const pieces = piecesToAsk(request);
      return pieces.length === 0 ? null : ask(request, pieces);
    },
    asks: (request) => piecesToAsk(request).length > 0,
  };
}
