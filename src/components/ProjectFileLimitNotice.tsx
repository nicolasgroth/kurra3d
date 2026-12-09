/**
 * @file src/components/ProjectFileLimitNotice.tsx
 * @description Aviso en el pie de página cuando la escena no cabe en un archivo de proyecto `.kura`: aparece apenas
 * la escena supera el límite (al importar o al terminar una operación), queda a la vista mientras dure y dice qué
 * hacer. Al aparecer también deja un mensaje en el centro de mensajes, así no se descubre recién al guardar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useDeferredValue, useEffect, useMemo, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import { t } from '../i18n';
import { projectFileExcessText } from '../project/projectFileFit';
import { projectFileExcessOf } from '../store/projectDocument';
import { useKuraStore } from '../store/useKuraStore';
import '../styles/realesUi.css';

export const ProjectFileLimitNotice: React.FC = () => {
  const language = useKuraStore((s) => s.language);
  // Diferidos: al arrastrar el gizmo `objects` cambia en cada cuadro; React calcula el aviso con baja prioridad y
  // descarta los valores intermedios, así el recorrido de la escena y el historial no frena el arrastre.
  const objects = useDeferredValue(useKuraStore((s) => s.objects));
  const past = useDeferredValue(useKuraStore((s) => s.past));
  const future = useDeferredValue(useKuraStore((s) => s.future));
  const excess = useMemo(() => projectFileExcessOf({ objects, past, future }), [objects, past, future]);
  const exceeded = excess !== null;
  const wasExceeded = useRef(false);

  // Un mensaje al pasar de «cabe» a «no cabe» (no uno por cada cambio mientras siga sin caber).
  useEffect(() => {
    if (exceeded && !wasExceeded.current && excess) {
      const state = useKuraStore.getState();
      state.addToast(t(state.language, 'fileLimit.toast', { head: t(state.language, 'fileLimit.head'), detail: projectFileExcessText(state.language, excess) }), 'warning');
    }
    wasExceeded.current = exceeded;
  }, [exceeded, excess]);

  if (!excess) return null;
  const text = projectFileExcessText(language, excess);
  return (
    <span className="kura-recovery-notice" role="status" data-testid="project-file-limit">
      <AlertTriangle size={12} aria-hidden="true" />
      <span className="kura-recovery-notice-text" title={text}>
        <span className="kura-recovery-notice-head">{t(language, 'fileLimit.head')}: </span>
        {text}
      </span>
    </span>
  );
};
