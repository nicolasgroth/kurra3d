/**
 * @file src/components/ToastStack.tsx
 * @description Emergente del centro de mensajes: muestra el mensaje más reciente (y, debajo, el último que sigue pidiendo
 * atención: error, advertencia u oferta vigente; como mucho dos) en la esquina inferior del visor
 * (los errores usan `role="alert"`, el resto `role="status"`). Todo emergente es cerrable con el botón o con Escape
 * estando enfocado; al cerrarse o ser reemplazado por uno más nuevo queda en el histórico de su tipo (iconos de la
 * barra de estado, `ToastCenter`). Con un diálogo modal abierto nunca se dibuja sobre él: ver `toastModalPlacement`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '../styles/mobileHud.css';
import '../styles/toastStack.css';
import '../styles/toastNarrow.css';
import '../styles/toastModal.css';
import '../styles/toastZone.css';
import { t } from '../i18n';
import { useKuraStore } from '../store/useKuraStore';
import { placeWithModal, type ModalPlacement } from './toastModalPlacement';
import { useTopModal } from './useTopModal';
import { ToastItem } from './ToastItem';
import { useToastBarRoom } from './useToastBarRoom';
import { useToastClearance } from './useToastClearance';
import { useViewportPanelRoom } from './useViewportPanelRoom';

export const ToastStack: React.FC = () => {
  const language = useKuraStore((s) => s.language);
  const toasts = useKuraStore((s) => s.toasts);
  const dismissToast = useKuraStore((s) => s.dismissToast);
  const expireToast = useKuraStore((s) => s.expireToast);
  const modal = useTopModal();
  const stackRef = useRef<HTMLDivElement | null>(null);
  const toastCount = toasts.length;
  const critical = toasts.some((x) => x.kind === 'error' || x.kind === 'warning');
  const actionable = toasts.some((x) => [x.action, x.secondaryAction].some((a) => a && (!a.applicable || a.applicable())));
  // Con un modal abierto la pila conserva su lugar habitual: sobre el velo si no pisa al diálogo, junto a él o al borde inferior si lo pisaría.
  const [placement, setPlacement] = useState<ModalPlacement | null>(null);
  // Bloque en el flujo del diálogo, justo sobre su pie: el hueco lo renderiza el propio diálogo (`NativeModal`), así que
  // el aviso entra por portal sin tocar nodos que React controla. Un diálogo sin hueco lo recibe como popover.
  const flowHost = modal !== null && placement?.flow === true ? modal.querySelector<HTMLElement>('[data-toast-slot]') : null;
  const flow = flowHost !== null;
  const inModal = modal !== null && placement !== null && (placement.above || placement.flow === true) && !flow;

  useToastClearance(stackRef, toastCount > 0 && !inModal && !flow);
  // Ni el aviso tapa un panel desplegado del visor (Vista de corte) ni el panel al aviso.
  useViewportPanelRoom(stackRef, toastCount > 0 && !inModal && !flow);
  // Ni tapa la barra flotante del objeto: la pila se corre, la barra no.
  useToastBarRoom(stackRef, toastCount > 0 && !inModal && !flow);

  useLayoutEffect(() => {
    if (!modal) return undefined;
    const measure = () => {
      const el = stackRef.current;
      const next = placeWithModal(modal, { width: el?.offsetWidth || 480, height: el?.offsetHeight || 160 }, critical, actionable);
      setPlacement((prev) => (prev && prev.above === next.above && prev.left === next.left && prev.bottom === next.bottom && prev.maxWidth === next.maxWidth && prev.flow === next.flow ? prev : next));
    };
    measure();
    // El diálogo entra con una transición de escala: se vuelve a medir cuando termina.
    const later = window.setTimeout(measure, 320);
    window.addEventListener('resize', measure);
    return () => {
      window.clearTimeout(later);
      window.removeEventListener('resize', measure);
    };
  }, [modal, toastCount, critical, actionable, toasts.at(-1)?.id]);

  // Con un diálogo modal abierto los avisos se pintan dentro de él como popover: así quedan en la capa
  // superior, por encima del velo. Cada aviso nuevo vuelve a mostrarlo para ponerlo al frente.
  useEffect(() => {
    const el = stackRef.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!inModal || !el || typeof el.showPopover !== 'function') return;
    try {
      if (el.matches(':popover-open')) el.hidePopover?.();
      el.showPopover();
    } catch {
      /* sin Popover API: el aviso queda en línea */
    }
  }, [inModal, toastCount]);

  if (toasts.length === 0) return null;
  // Hasta dos a la vista (`addToast`): el más reciente arriba y, debajo, el que sigue pidiendo atención.
  const shown = [...toasts].reverse();

  const stack = (
    <div
      className={inModal ? 'kura-toast-stack kura-toast-stack-modal' : flow ? 'kura-toast-stack kura-toast-stack-flow' : 'kura-toast-stack'}
      data-slot={inModal ? 'zone' : undefined}
      style={inModal && placement ? { left: placement.left, bottom: placement.bottom, maxWidth: placement.maxWidth } : undefined}
      ref={stackRef}
      {...(inModal ? ({ popover: 'manual' } as Record<string, string>) : {})}
    >
      {shown.map((toast) => (
        // Con un modal abierto sus botones no son parada de Tab (siguen con ratón y el mensaje queda en Mensajes).
        <ToastItem key={toast.id} toast={toast} language={language} onDismiss={dismissToast} onExpire={expireToast} skipTab={modal !== null} />
      ))}
    </div>
  );
  if (modal && inModal) return createPortal(stack, modal);
  if (flow) return createPortal(stack, flowHost);
  // Zona de avisos reservada: esquina inferior del visor, fuera de las barras superiores (herramientas activas,
  // «No cabe en la cama»). Sin visor (pruebas) quedan en línea.
  const zone = typeof document === 'undefined' ? null : document.querySelector('.kura-viewport-wrap');
  return zone ? createPortal(stack, zone) : stack;
};
