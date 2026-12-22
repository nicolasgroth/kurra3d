/**
 * @file src/components/viewport/OperationProgressBar.tsx
 * @description Cuadro único de operación sobre el visor (Clásico y Foco): nombre traducido, fase en palabras, avance,
 * tiempo transcurrido y Cancelar. Aparece tras ~400 ms, se anuncia con `role="status"` (nombre y fase, no cada
 * porcentaje) y Esc lo cancela con el foco en cualquier parte salvo un diálogo modal y los campos de texto ajenos al
 * panel de la operación o al cuadro (la cadena `escapeChain` decide quién gana). Se aparta de la barra flotante de la pieza. Avance honesto: porcentaje solo con `done/total` (nunca retrocede dentro de una
 * operación, `role="progressbar"`), «Paso n de m» con `step`, «tiempo estimado» con `estimateMs`; sin nada de eso, fase y
 * transcurrido con barra indeterminada. Con `cancelBlocked` Cancelar queda apagado con su motivo a la vista. Al cerrarse
 * con el foco dentro, lo devuelve al control que lanzó la operación.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { t } from '../../i18n';
import { selectBusyProgress } from '../../store/busySelectors';
import { PANEL_SELECTOR, readEscapeContext } from '../../store/escapeChain';
import { useKuraStore } from '../../store/useKuraStore';
import { formatNumber } from '../../utils/plural';
import { parseCutPhase } from '../split/splitProgress';
import { parseImportParts } from './importProgress';
import { focusedOutside, isTextEntry, rememberProgressReturnFocus, restoreFocusAfterProgress, takeProgressReturnFocus } from './operationProgressFocus';
import { cancelBlockedText, operationLabel, progressPhaseText, progressStepText } from './progressPhaseLabels';
import { parseSavePhase } from './saveProgressLabel';
import { roundedEstimate } from './simplifyEstimate';
import { SimplifyEstimateNote } from './SimplifyEstimateNote';
import { focusWithRing } from '../shell/focusRing';
import '../../styles/operationPreview.css';
import '../../styles/splitForBed.css';

/** Retardo antes de mostrar la barra. */
export const PROGRESS_SHOW_DELAY_MS = 400;

export { operationLabel };

/** Conteo real de la operación: `done/total` del motor o, por compatibilidad, el de su fase (cortes, piezas, guardado). */
function countOf(p: { done?: number; total?: number; phase: string | null }): { done: number; total: number } | null {
  if (p.total && p.done !== undefined) return { done: p.done, total: p.total };
  const save = parseSavePhase(p.phase);
  return parseCutPhase(p.phase) ?? parseImportParts(p.phase) ?? (save && save.percent !== null ? { done: save.percent, total: 100 } : null);
}

const percentOf = (c: { done: number; total: number } | null) => (c ? Math.max(0, Math.min(100, Math.round((c.done / c.total) * 100))) : null);

export const OperationProgressBar: React.FC = () => {
  const language = useKuraStore((s) => s.language);
  // La operación que bloquea manda; sin ella, el análisis en segundo plano (encaje, orientar, exportar…).
  const progress = useKuraStore((s) => s.busyProgress ?? s.backgroundProgress);
  const cancel = useKuraStore((s) => s.requestCancelBusyOperation);
  const [now, setNow] = useState(() => Date.now());
  const boxRef = useRef<HTMLDivElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const focusInsideRef = useRef(false);
  // Máximo visto por operación: se anota en un efecto (tras pintar), nunca durante el render ni con un estado que re-renderice.
  const maxSeenRef = useRef<{ key: string; value: number }>({ key: '', value: 0 });

  // El reloj se arma una vez por operación (su inicio), no en cada aviso: con `[progress]` cada fase nueva
  // repetía `setNow` dentro del efecto y una ráfaga de avisos (Dividir con el corte recordado) pasaba el límite
  // de actualizaciones anidadas de React («Maximum update depth exceeded»).
  const startedAt = progress?.startedAt ?? null;
  // Dónde estaba el foco al empezar: ahí vuelve si el cuadro se cierra con el foco dentro. Antes de que el cuadro
  // se quede con el foco (efecto de más abajo), por eso es de layout.
  useLayoutEffect(() => {
    if (startedAt === null) return;
    returnFocusRef.current = takeProgressReturnFocus() ?? focusedOutside(boxRef.current);
    rememberProgressReturnFocus(returnFocusRef.current);
  }, [startedAt]);
  useEffect(() => {
    if (startedAt === null) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [startedAt]);

  // Esc cancela con el foco en cualquier parte; un diálogo modal se queda su Esc y un campo de texto ajeno al panel
  // de la operación o al cuadro conserva el suyo (revertir el valor).
  const cancellable = Boolean(progress?.cancellable);
  useEffect(() => {
    if (!cancellable) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (readEscapeContext().dialog) return;
      const target = e.target;
      if (target instanceof Element && isTextEntry(target) && !target.closest(PANEL_SELECTOR) && !boxRef.current?.contains(target)) return;
      if (cancel()) e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [cancellable, cancel]);

  // La operación la lanzó el usuario (bloquea la escena, o es exportar): el foco pasa al cuadro para que el siguiente
  // Tab sea Cancelar. Los análisis que se lanzan solos (encaje, orientar) no tocan el foco.
  const userLaunched = useKuraStore((s) => s.busyProgress !== null || s.backgroundProgress?.name === 'export');

  // El transcurrido se calcula al pintar: tras un cálculo que trabó el hilo (comprobación de conectores) el primer cuadro
  // ya dice el tiempo real, sin esperar al siguiente tic del reloj (que quedó atrás durante el bloqueo).
  const view = progress ? selectBusyProgress({ busyProgress: progress }, Math.max(now, Date.now())) : null;
  // `showImmediately`: el cálculo bloquea el hilo y ningún reloj correría para cruzar el retardo; el tiempo que se muestra sigue siendo el real.
  const visible = Boolean(view && (view.elapsedMs >= PROGRESS_SHOW_DELAY_MS || view.showImmediately));

  const keyNow = progress ? `${progress.name}:${progress.startedAt}` : '';
  const rawNow = progress ? percentOf(countOf(progress)) : null;
  useEffect(() => {
    if (rawNow === null) return;
    const m = maxSeenRef.current;
    if (m.key !== keyNow || rawNow > m.value) maxSeenRef.current = { key: keyNow, value: rawNow };
  }, [keyNow, rawNow]);

  // Al aparecer: el foco va al contenedor (sin acción con Enter, así un doble Enter en «Aplicar» no cancela), salvo que
  // el usuario esté escribiendo en un campo o el foco ya esté dentro del cuadro.
  useLayoutEffect(() => {
    if (!visible || !userLaunched) return;
    const box = boxRef.current;
    if (!box || box.contains(document.activeElement) || isTextEntry(document.activeElement)) return;
    focusWithRing(box, { preventScroll: true });
  }, [visible, userLaunched]);

  // El cuadro se cierra (terminó o se canceló): si el foco estaba dentro, vuelve a donde estaba (nunca a BODY).
  useLayoutEffect(() => {
    if (visible) return;
    const lost = focusInsideRef.current;
    focusInsideRef.current = false;
    if (lost && (!document.activeElement || document.activeElement === document.body)) {
      restoreFocusAfterProgress(returnFocusRef.current);
    }
  }, [visible]);

  // Se aparta de la barra flotante de la pieza seleccionada (sigue al objeto): si se pisan, baja bajo ella o sube sobre ella.
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.style.top = '';
    const bar = document.querySelector<HTMLElement>('.kura-floating-bar');
    const wrap = box.offsetParent;
    if (!bar || !wrap || getComputedStyle(bar).visibility === 'hidden') return;
    const b = bar.getBoundingClientRect();
    const r = box.getBoundingClientRect();
    const w = wrap.getBoundingClientRect();
    const overlaps = Math.min(r.right, b.right) > Math.max(r.left, b.left) && Math.min(r.bottom, b.bottom) > Math.max(r.top, b.top);
    if (!overlaps) return;
    const below = b.bottom + 8 - w.top;
    box.style.top = below + r.height <= w.height - 8 ? `${below}px` : `${Math.max(8, b.top - r.height - 8 - w.top)}px`;
  });

  if (!view || !visible) return null;

  const label = operationLabel(language, view.name);
  const phaseText = progressPhaseText(language, view.phase, view.name);
  // Porcentaje real solo con conteo (`done/total` del motor; por compatibilidad también el de la fase); nunca por tiempo.
  const rawPercent = percentOf(countOf(view));
  // No retrocede dentro de la misma operación: se mantiene el máximo visto.
  const key = `${view.name}:${view.startedAt}`;
  const percent = rawPercent === null ? null : Math.max(rawPercent, maxSeenRef.current.key === key ? maxSeenRef.current.value : 0);
  const seconds = formatNumber(language, view.elapsedMs / 1000, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const stepText = view.step ? progressStepText(language, view.step) : null;
  let estimateText: string | null = null;
  if (view.estimateMs && !view.simplify) {
    const { unit, value } = roundedEstimate(view.estimateMs);
    const time = t(language, unit === 'seconds' ? 'simplify.estimate.seconds' : 'simplify.estimate.minutes', { n: formatNumber(language, value) });
    estimateText = t(language, 'simplify.estimate.about', { time });
  }
  const blockedText = !view.cancellable ? cancelBlockedText(language, view.cancelBlocked) : null;
  const blockedId = 'kura-op-progress-blocked';

  return (
    <div
      ref={boxRef}
      className="kura-op-progress"
      role="status"
      aria-live="polite"
      aria-label={t(language, 'progress.label')}
      tabIndex={-1}
      onFocus={() => { focusInsideRef.current = true; }}
      onBlur={(e) => {
        // Soltar el foco hacia otro control no cuenta; el cierre del cuadro (sin destino) sí conserva la marca.
        // La pregunta «¿Cancelar?» se lleva el foco sin que el cuadro lo haya perdido de verdad.
        if (e.relatedTarget instanceof Node && !(e.relatedTarget instanceof Element && e.relatedTarget.closest('dialog'))) focusInsideRef.current = false;
      }}
    >
      <Loader2 size={14} className="kura-op-progress-spin" aria-hidden="true" />
      <span className="kura-op-progress-name">{t(language, 'progress.running', { op: label })}</span>
      {phaseText && <span className="kura-op-progress-phase">{phaseText}</span>}
      {stepText && <span className="kura-op-progress-step" data-testid="op-progress-step">{stepText}</span>}
      {view.simplify && (
        <SimplifyEstimateNote language={language} mode={view.simplify.mode} triangles={view.simplify.triangles} phase={view.phase} startedAt={view.startedAt} testId="op-progress-estimate" />
      )}
      {estimateText && <span className="kura-op-progress-time" data-testid="op-progress-estimate-generic">{estimateText}</span>}
      <span className="kura-op-progress-time" aria-hidden="true">
        {t(language, 'progress.elapsed', { seconds })}
      </span>
      {percent !== null && (
        <span className="kura-op-progress-time" aria-hidden="true" data-testid="op-progress-percent">
          {t(language, 'saveProgress.percent', { percent: formatNumber(language, percent) })}
        </span>
      )}
      <span
        className="kura-op-progress-track"
        {...(percent === null
          ? { 'aria-hidden': true }
          : { role: 'progressbar', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': percent })}
      >
        <span
          className={percent !== null ? 'kura-op-progress-bar is-determinate' : 'kura-op-progress-bar'}
          style={percent !== null ? { width: `${percent}%` } : undefined}
        />
      </span>
      {(view.cancellable || blockedText) && (
        <button
          type="button"
          className="kura-btn kura-btn-sm kura-op-progress-cancel"
          title={blockedText ?? t(language, 'progress.cancelTip')}
          aria-keyshortcuts={view.cancellable ? 'Escape' : undefined}
          aria-disabled={blockedText ? true : undefined}
          aria-describedby={blockedText ? blockedId : undefined}
          onClick={() => { if (!blockedText) cancel(); }}
        >
          <X size={12} aria-hidden="true" />
          <span>{t(language, 'progress.cancel')}</span>
        </button>
      )}
      {blockedText && <span id={blockedId} className="kura-op-progress-blocked" data-testid="op-progress-blocked">{blockedText}</span>}
    </div>
  );
};
