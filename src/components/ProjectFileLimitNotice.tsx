/**
 * @file src/components/ProjectFileLimitNotice.tsx
 * @description Aviso en el pie de página cuando la escena no cabe en un archivo de proyecto `.kura`: aparece apenas
 * la escena supera el límite (al importar o al terminar una operación), queda a la vista mientras dure y dice qué
 * hacer. Al aparecer también deja un mensaje en el centro de mensajes, así no se descubre recién al guardar. Como el
 * historial se recorta hasta caber, el aviso del pie solo sale por la escena. Aparte, la primera vez en cada proyecto
 * abierto (Nuevo, Abrir y Recuperar cuentan como otro) que el historial de la sesión deja de caber entero en el archivo,
 * un mensaje que no bloquea avisa cuántos pasos de Deshacer guardará el archivo (modelo grande).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useDeferredValue, useEffect, useMemo, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import { t } from '../i18n';
import { historyFitNoticeText } from '../project/historyFitText';
import { projectFileExcessText } from '../project/projectFileFit';
import { fileHistoryFitOf } from '../store/projectDocument';
import { useKuraStore } from '../store/useKuraStore';
import '../styles/realesUi.css';

export const ProjectFileLimitNotice: React.FC = () => {
  const language = useKuraStore((s) => s.language);
  // Diferidos: al arrastrar el gizmo `objects` cambia en cada cuadro; React calcula el aviso con baja prioridad y
  // descarta los valores intermedios, así el recorrido de la escena y el historial no frena el arrastre.
  const objects = useDeferredValue(useKuraStore((s) => s.objects));
  const past = useDeferredValue(useKuraStore((s) => s.past));
  const future = useDeferredValue(useKuraStore((s) => s.future));
  // También diferido: así el proyecto y su historial llegan juntos al abrir otro (no se avisa con el historial anterior).
  const draftId = useDeferredValue(useKuraStore((s) => s.projectDraftId));
  const fit = useMemo(() => fileHistoryFitOf({ objects, past, future }), [objects, past, future]);
  const excess = fit.excess;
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

  // Modelo grande: una vez por proyecto abierto, apenas el archivo deja de poder llevar el historial entero.
  const warnedDraft = useRef<string | null>(null);
  const historyTrimmed = fit.droppedToFit > 0;
  const keptSteps = fit.past.length + fit.future.length;
  useEffect(() => {
    if (!historyTrimmed || warnedDraft.current === draftId) return;
    warnedDraft.current = draftId;
    const state = useKuraStore.getState();
    state.addToast(historyFitNoticeText(state.language, keptSteps), 'info');
  }, [historyTrimmed, draftId, keptSteps]);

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
