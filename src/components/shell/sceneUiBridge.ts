/**
 * @file src/components/shell/sceneUiBridge.ts
 * @description Puente entre `App` (que sabe abrir la lista de piezas según el ancho y la disposición) y la paleta de
 * comandos: `App` registra las dos funciones que ya usan O y F3 y la paleta las invoca sin duplicar su lógica.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

export interface SceneUiHandlers {
  /** Mostrar u ocultar la lista de piezas (el `showScene` de `dispatchShortcut`). */
  showScene: () => void;
  /** Muestra el panel izquierdo (el `revealLeftPanel` de F2/F3). */
  revealLeftPanel: () => void;
}

let handlers: SceneUiHandlers | null = null;

/** Registra las funciones de `App`; devuelve la función que las retira. */
export function registerSceneUi(next: SceneUiHandlers): () => void {
  handlers = next;
  return () => {
    if (handlers === next) handlers = null;
  };
}

export function sceneUi(): SceneUiHandlers | null {
  return handlers;
}
