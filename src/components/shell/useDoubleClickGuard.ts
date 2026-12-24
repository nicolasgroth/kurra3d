/**
 * @file src/components/shell/useDoubleClickGuard.ts
 * @description Guarda única del doble clic en los botones que abren un cuadro de parámetros (se monta una vez en la
 * aplicación). El primer clic abre el cuadro y suele quitar el botón de debajo del cursor (un ítem de menú, la barra
 * flotante), así que el segundo caía en el visor, deseleccionaba la pieza y cerraba lo recién abierto. Si entre dos
 * clics seguidos en el mismo punto se abrió un cuadro, el segundo se descarta completo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { useEffect } from 'react';
import { DRAG_MOVE_THRESHOLD_PX } from '../../core/scene/dragMovePlane';
import { openPanels } from '../../store/openPanels';

/** Tiempo máximo (ms) entre los dos clics de un doble clic: el que trae Windows por defecto. */
const DOUBLE_CLICK_MS = 500;
/** Lo que un clic del ratón dispara, en orden. */
const CLICK_EVENTS = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick'] as const;

interface Press {
  x: number;
  y: number;
  at: number;
  /** Cuadros abiertos antes de este clic. */
  panels: Set<string>;
}

export function useDoubleClickGuard(): void {
  useEffect(() => {
    let first: Press | null = null;
    let dropping = false;

    /** El clic que empieza es el segundo de un doble clic cuyo primero abrió un cuadro. */
    const isTail = (e: PointerEvent): boolean => {
      if (!first || e.timeStamp - first.at > DOUBLE_CLICK_MS) return false;
      if (Math.hypot(e.clientX - first.x, e.clientY - first.y) > DRAG_MOVE_THRESHOLD_PX) return false;
      const { panels } = first;
      return [...openPanels()].some((id) => !panels.has(id));
    };
    const onPointerDown = (e: PointerEvent) => {
      dropping = e.button === 0 && isTail(e);
      // Al descartar se conserva el estado de antes del primer clic: un tercer clic seguido también sobra.
      const panels = dropping && first ? first.panels : openPanels();
      first = e.button === 0 ? { x: e.clientX, y: e.clientY, at: e.timeStamp, panels } : null;
    };
    const onEvent = (e: Event) => {
      if (e.type === 'pointerdown') onPointerDown(e as PointerEvent);
      // `detail` 0 es un clic del teclado o del código: nunca es la cola de un doble clic.
      if (!dropping || (e.type === 'click' && (e as MouseEvent).detail === 0)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };

    for (const type of CLICK_EVENTS) window.addEventListener(type, onEvent, true);
    return () => {
      for (const type of CLICK_EVENTS) window.removeEventListener(type, onEvent, true);
    };
  }, []);
}
