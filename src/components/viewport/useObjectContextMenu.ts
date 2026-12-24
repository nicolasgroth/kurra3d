/**
 * @file src/components/viewport/useObjectContextMenu.ts
 * @description Hook del menú contextual del visor: posición acotada al visor, cierre con Escape o clic externo (Escape
 * devuelve el foco a quien lo abrió o, si era el lienzo, al visor) y objeto destino.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useKuraStore } from '../../store/useKuraStore';
import { DRAG_MOVE_THRESHOLD_PX } from '../../core/scene/dragMovePlane';
import { isContextMenuAfterDrag, isContextMenuHandled, markContextMenuAfterDrag } from './contextMenu/handledEvents';
import { type ContextMenuState } from './viewportHelpers';

/** Elemento con foco que abre el menú (null si es el cuerpo de la página o el propio menú). */
function focusedOpener(): HTMLElement | null {
  const el = document.activeElement as HTMLElement | null;
  return el && el !== document.body && !el.closest('.kura-context-menu') ? el : null;
}

/** Estado y lógica del menú contextual sobre objetos del visor. */
export function useObjectContextMenu(viewportRef: React.RefObject<HTMLElement | null>) {
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const selectObject = useKuraStore((s) => s.selectObject);
  const objects = useKuraStore((s) => s.objects);
  // Elemento con foco al abrir el menú: Escape lo devuelve ahí (o al visor si el foco estaba en el cuerpo).
  const opener = useRef<HTMLElement | null>(null);
  const rememberOpener = () => {
    opener.current = focusedOpener();
  };

  const handleObjectContextMenu = useCallback(
    (objectId: string, clientX: number, clientY: number) => {
      if (!useKuraStore.getState().selectedIds.includes(objectId)) {
        selectObject(objectId, false);
      }
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return;

      const rawX = clientX - rect.left;
      const rawY = clientY - rect.top;
      const clampedX = Math.max(8, Math.min(rawX, Math.max(8, rect.width - 308)));
      const clampedY = Math.max(8, Math.min(rawY, Math.max(8, rect.height - 490)));
      rememberOpener();
      setContextMenu({ objectId, x: clampedX, y: clampedY });
    },
    [selectObject],
  );

  // El arrastre derecho desplaza la cámara: al soltarlo no se abre ningún menú, esté el cursor sobre una pieza o el fondo.
  // Cuenta como arrastre haberse alejado la misma distancia que con el botón izquierdo, aunque el cursor haya vuelto.
  const rightPress = useRef<{ x: number; y: number; dragged: boolean } | null>(null);
  const handlePointerDownCapture = useCallback((e: React.PointerEvent) => {
    rightPress.current = e.button === 2 ? { x: e.clientX, y: e.clientY, dragged: false } : null;
  }, []);
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const press = rightPress.current;
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) >= DRAG_MOVE_THRESHOLD_PX) press.dragged = true;
    };
    window.addEventListener('pointermove', onPointerMove);
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, []);
  /** Corre antes que los menús de la pieza y del fondo; el menú pedido con el teclado no viene de un arrastre. */
  const handleContextMenuCapture = useCallback((e: React.MouseEvent) => {
    if (e.button === 2 && rightPress.current?.dragged) markContextMenuAfterDrag(e.nativeEvent);
    rightPress.current = null;
  }, []);
  const handleBackgroundContextMenu = useCallback(
    (e: React.MouseEvent) => {
      // Un objeto bajo el cursor ya atendió el evento (lo marca SceneMeshItem). No sirve `defaultPrevented`:
      // OrbitControls lo activa en todo clic derecho del lienzo.
      if (isContextMenuHandled(e.nativeEvent) || (e.target as HTMLElement).tagName !== 'CANVAS') return;
      e.preventDefault();
      if (isContextMenuAfterDrag(e.nativeEvent)) return;
      const rect = viewportRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = Math.max(8, Math.min(e.clientX - rect.left, Math.max(8, rect.width - 308)));
      const y = Math.max(8, Math.min(e.clientY - rect.top, Math.max(8, rect.height - 120)));
      rememberOpener();
      setContextMenu({ objectId: null, x, y });
    },
    [viewportRef],
  );

  // Cerrar menú contextual con Escape o clic externo
  useEffect(() => {
    if (!contextMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setContextMenu(null);
      // El foco vuelve a quien abrió el menú; si era el lienzo (sin foco propio), al visor.
      const view = viewportRef.current;
      const back = opener.current?.isConnected ? opener.current : view;
      opener.current = null;
      if (back === view && view && !view.hasAttribute('tabindex')) view.tabIndex = -1;
      back?.focus({ preventScroll: true });
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('.kura-context-menu')) {
        setContextMenu(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [contextMenu, viewportRef]);

  const ctxTarget = contextMenu?.objectId
    ? objects.find((o) => o.id === contextMenu.objectId) ?? null
    : null;

  return { contextMenu, setContextMenu, ctxTarget, handleObjectContextMenu, handleBackgroundContextMenu, handlePointerDownCapture, handleContextMenuCapture };
}
