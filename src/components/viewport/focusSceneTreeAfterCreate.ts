/**
 * @file src/components/viewport/focusSceneTreeAfterCreate.ts
 * @description Tras crear una pieza con el teclado desde la escena vacía, el botón desaparece y el foco caería al
 * cuerpo: lo lleva al árbol de escena (cuya fila activa es la pieza recién seleccionada) o, si el árbol no está
 * visible (barra izquierda plegada, lista de piezas de Foco cerrada), al visor 3D. Si otro control ya tomó el foco, no
 * lo toca.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { focusIsLost, focusViewer } from '../toastFocus';
import { focusWithRing } from '../shell/focusRing';

/** Cuadros que se espera a que el árbol se monte con la pieza nueva antes de caer al visor. */
const MAX_FRAMES = 8;

/** El árbol de escena a la vista, o `null`. */
export function visibleSceneTree(): HTMLElement | null {
  const tree = document.querySelector<HTMLElement>('.kura-scene-tree[role="tree"]');
  return tree && tree.getClientRects().length > 0 ? tree : null;
}

/** Lleva el foco al árbol (o al visor) en cuanto se pueda; devuelve cuando ya decidió. */
export function focusSceneTreeAfterCreate(): Promise<void> {
  return new Promise((resolve) => {
    let frames = 0;
    const step = () => {
      // Otro control (un diálogo, un campo) ya tomó el foco: no se le quita.
      if (!focusIsLost()) return resolve();
      const tree = visibleSceneTree();
      if (tree) {
        focusWithRing(tree, { preventScroll: true });
        return resolve();
      }
      if (++frames >= MAX_FRAMES) {
        focusViewer();
        return resolve();
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
