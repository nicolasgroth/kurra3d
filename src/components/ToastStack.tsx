/**
 * @file src/components/ToastStack.tsx
 * @description Emergente del centro de mensajes: muestra solo el mensaje más reciente en la esquina inferior del visor
 * (los errores usan `role="alert"`, el resto `role="status"`). Todo emergente es cerrable con el botón o con Escape
 * estando enfocado; al cerrarse o ser reemplazado por uno más nuevo queda en el histórico de su tipo (iconos de la
 * barra de estado, `ToastCenter`). Con un diálogo modal abierto nunca se dibuja sobre él.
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
import { useToastClearance } from './useToastClearance';

export const ToastStack: React.FC = () => {
  const language = useKuraStore((s) => s.language);
  const toasts = useKuraStore((s) => s.toasts);
  const dismissToast = useKuraStore((s) => s.dismissToast);
  const expireToast = useKuraStore((s) => s.expireToast);
  const modal = useTopModal();
  const stackRef = useRef<HTMLDivElement | null>(null);
  const toastCount = toasts.length;
  const shownKind = toasts[0]?.kind;
  const critical = shownKind === 'error' || shownKind === 'warning';
  // Con un modal abierto la pila conserva su lugar habitual: sobre el velo si no pisa al diálogo, junto a él o al borde inferior si lo pisaría.
  const [placement, setPlacement] = useState<ModalPlacement | null>(null);
  const flow = modal !== null && placement !== null && placement.flow === true;
  const inModal = modal !== null && placement !== null && placement.above && !flow;
  // Bloque en el flujo del diálogo, justo sobre su pie: empuja el contenido en vez de taparlo.
  const [flowHost, setFlowHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const footer = flow ? modal?.querySelector<HTMLElement>('.kura-dialog-footer') : null;
    if (!footer || !footer.parentElement) {
      setFlowHost(null);
      return undefined;
    }
    const host = document.createElement('div');
    host.className = 'kura-toast-flow-host';
    footer.parentElement.insertBefore(host, footer);
    setFlowHost(host);
    return () => {
      host.remove();
      setFlowHost(null);
    };
  }, [flow, modal]);

  useToastClearance(stackRef, toastCount > 0 && !inModal && !flow);

  useLayoutEffect(() => {
    if (!modal) return undefined;
    const measure = () => {
      const el = stackRef.current;
      const next = placeWithModal(modal, { width: el?.offsetWidth || 480, height: el?.offsetHeight || 160 }, critical);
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
  }, [modal, toastCount, critical, toasts[0]?.id]);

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

  const toast = toasts[toasts.length - 1];
  if (!toast) return null;

  const stack = (
    <div
      className={inModal ? 'kura-toast-stack kura-toast-stack-modal' : flow ? 'kura-toast-stack kura-toast-stack-flow' : 'kura-toast-stack'}
      data-slot={inModal ? 'zone' : undefined}
      style={inModal && placement ? { left: placement.left, bottom: placement.bottom, maxWidth: placement.maxWidth } : undefined}
      ref={stackRef}
      {...(inModal ? ({ popover: 'manual' } as Record<string, string>) : {})}
    >
      <ToastItem key={toast.id} toast={toast} language={language} onDismiss={dismissToast} onExpire={expireToast} />
    </div>
  );
  if (modal && inModal) return createPortal(stack, modal);
  if (flow) return flowHost ? createPortal(stack, flowHost) : null;
  // Zona de avisos reservada: esquina inferior del visor, fuera de las barras superiores (herramientas activas,
  // «No cabe en la cama»). Sin visor (pruebas) quedan en línea.
  const zone = typeof document === 'undefined' ? null : document.querySelector('.kura-viewport-wrap');
  return zone ? createPortal(stack, zone) : stack;
};
