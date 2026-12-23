/**
 * @file src/utils/confirmDialog.ts
 * @description Servicio de decisiones accesibles que reemplaza a `confirm()`/`alert()` nativos: quien llama
 * pide una decisión con N acciones y recibe el `id` elegido (o `cancel` con Escape o al cerrar). El diálogo
 * lo dibuja `ConfirmDialogHost`, montado una vez en la aplicación.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { create } from 'zustand';

export interface DecisionAction {
  id: string;
  label: string;
  tone?: 'default' | 'primary' | 'danger';
}

export interface DecisionSpec {
  title: string;
  message: string;
  actions: DecisionAction[];
  /** Acción que recibe el foco inicial: la que no destruye nada. */
  safeId: string;
  /**
   * Se llama cuando el diálogo ya se cerró de verdad (evento `close` del `<dialog>`, tras devolver el navegador el foco),
   * o al instante si no hay diálogo dibujado. Sirve para poner el foco en otro sitio sin adivinar cuánto tarda el cierre.
   */
  afterClose?: () => void;
}

export interface DecisionRequest extends DecisionSpec {
  token: number;
  resolve: (id: string) => void;
}

interface DecisionState {
  request: DecisionRequest | null;
}

export const CANCEL_DECISION = 'cancel';

export const useDecisionStore = create<DecisionState>(() => ({ request: null }));

let nextToken = 1;
/** Cierres pendientes de avisar (`afterClose`) hasta que el diálogo dibujado emita `close`. */
let afterCloseQueue: Array<() => void> = [];
let hostsMounted = 0;

/** Pide una decisión y devuelve su `token` (para cerrar solo esta) y la promesa con la acción elegida. */
export function openDecision(spec: DecisionSpec): { token: number; result: Promise<string> } {
  settleDecision(CANCEL_DECISION);
  const token = nextToken++;
  const result = new Promise<string>((resolve) => {
    useDecisionStore.setState({ request: { ...spec, token, resolve } });
  });
  return { token, result };
}

/** Pide una decisión al usuario. Una petición nueva cancela la que siga abierta. */
export function askDecision(spec: DecisionSpec): Promise<string> {
  return openDecision(spec).result;
}

/**
 * Cierra la petición vigente con la decisión indicada (no hace nada si no hay ninguna). Con `token`, solo si la vigente
 * es esa: quien cierra su propia pregunta no cierra la de otro.
 */
export function settleDecision(id: string, token?: number): void {
  const { request } = useDecisionStore.getState();
  if (!request || (token !== undefined && request.token !== token)) return;
  useDecisionStore.setState({ request: null });
  if (request.afterClose) {
    afterCloseQueue.push(request.afterClose);
    if (hostsMounted === 0) notifyDecisionClosed();
  }
  request.resolve(id);
}

/** El diálogo dibujado se cerró de verdad: corre los `afterClose` pendientes. Lo llama `ConfirmDialogHost`. */
export function notifyDecisionClosed(): void {
  const queue = afterCloseQueue;
  afterCloseQueue = [];
  queue.forEach((fn) => fn());
}

/** true si hay un `ConfirmDialogHost` montado: sin él nadie vería la pregunta y quien espera quedaría colgado. */
export const hasDecisionHost = (): boolean => hostsMounted > 0;

/** `ConfirmDialogHost` montado: los `afterClose` esperan el evento `close` de su diálogo. Devuelve el desmontaje. */
export function registerDecisionHost(): () => void {
  hostsMounted += 1;
  return () => {
    hostsMounted -= 1;
    if (hostsMounted === 0) notifyDecisionClosed();
  };
}
