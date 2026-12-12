/**
 * @file src/components/viewport/SimplifyEstimateNote.tsx
 * @description Nota de tiempo de Simplificar (barra del visor y panel): «cerca de 40 s» al partir, corregida con la
 * velocidad medida al terminar el primer intento, y «está tardando más de lo estimado» si el tiempo ya la pasó. No se
 * muestra bajo 5 s. Con `withElapsed` añade el tiempo transcurrido (la vista previa no pasa por la barra del visor).
 * La regla vive en `simplifyEstimate.ts` (función pura).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n';
import type { LanguageCode } from '../../types/kura';
import { formatNumber } from '../../utils/plural';
import { markFirstAttempt, roundedEstimate, simplifyEta, type SimplifyEstimateMode } from './simplifyEstimate';

interface Props {
  language: LanguageCode;
  mode: SimplifyEstimateMode;
  triangles: number;
  /** Fase del motor (`simplify:2/9`…): al ver el intento 2 se sabe cuánto tardó el primero. */
  phase: string | null;
  /** `Date.now()` del inicio de la operación; sin él cuenta desde que la nota se monta. */
  startedAt?: number;
  withElapsed?: boolean;
  testId: string;
}

export const SimplifyEstimateNote: React.FC<Props> = ({ language, mode, triangles, phase, startedAt, withElapsed = false, testId }) => {
  const mountedAt = useRef(Date.now());
  const start = startedAt ?? mountedAt.current;
  const [now, setNow] = useState(() => Date.now());
  const [firstDoneMs, setFirstDoneMs] = useState<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    setFirstDoneMs((known) => markFirstAttempt(known, phase, Date.now() - start));
  }, [phase, start]);

  const elapsedMs = Math.max(0, now - start);
  const eta = simplifyEta(mode, triangles, elapsedMs, firstDoneMs);
  if (eta.kind === 'none' && !withElapsed) return null;

  let text: string | null = null;
  if (eta.kind === 'about') {
    const { unit, value } = roundedEstimate(eta.totalMs);
    const time = t(language, unit === 'seconds' ? 'simplify.estimate.seconds' : 'simplify.estimate.minutes', { n: formatNumber(language, value) });
    text = t(language, 'simplify.estimate.about', { time });
  } else if (eta.kind === 'over') {
    text = t(language, 'simplify.estimate.over');
  }
  const elapsed = withElapsed
    ? t(language, 'simplify.estimate.elapsed', { seconds: formatNumber(language, elapsedMs / 1000, { maximumFractionDigits: 1, minimumFractionDigits: 1 }) })
    : null;
  if (!text && !elapsed) return null;
  return (
    <span className="kura-cut-hint" data-testid={testId} data-kind={eta.kind}>
      {[elapsed, text].filter(Boolean).join(' · ')}
    </span>
  );
};
