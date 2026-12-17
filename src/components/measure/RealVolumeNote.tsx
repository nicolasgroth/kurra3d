/**
 * @file src/components/measure/RealVolumeNote.tsx
 * @description Piezas de texto del volumen real (inspector y Medir): la marca «aproximado» junto al valor (texto, no
 * solo color; con el motivo como descripción) y la línea que explica el número cuando las partes del modelo se cruzan
 * («sumadas por separado darían…», o «Volumen aproximado: …» si se pasó el tope o la unión falló). Sin cruce no
 * muestran nada.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React from 'react';
import { t } from '../../i18n';
import type { LanguageCode, UnitSystem } from '../../types/kura';
import { formatVolume } from '../../utils/units';
import type { RealVolumeView } from './useRealVolume';
import '../../styles/realVolume.css';

/** Motivo de la marca «aproximado», también para lectores de pantalla. */
function approxReason(view: RealVolumeView, lang: LanguageCode): string {
  if (view.status === 'limit') return t(lang, 'realVolume.limit');
  if (view.status === 'failed') return t(lang, 'realVolume.failed');
  return t(lang, 'realVolume.pending');
}

/** «aproximado» junto al valor, solo si corresponde. */
export const RealVolumeApproxTag: React.FC<{ view: RealVolumeView | null; lang: LanguageCode }> = ({ view, lang }) => {
  if (!view?.approximate) return null;
  const reason = approxReason(view, lang);
  return (
    <span className="kura-real-volume-approx" data-testid="real-volume-approx" title={reason}>
      {' '}({t(lang, 'realVolume.approx')})
      <span className="sr-only">: {reason}</span>
    </span>
  );
};

/** La línea que explica el volumen cuando las partes se cruzan (o podrían, sobre el tope). */
export const RealVolumeLine: React.FC<{ view: RealVolumeView | null; lang: LanguageCode; unit: UnitSystem }> = ({ view, lang, unit }) => {
  if (!view) return null;
  const text =
    view.status === 'united' ? t(lang, 'realVolume.united', { sum: formatVolume(view.sumMm3, unit, lang) })
      : view.status === 'limit' || view.status === 'failed' ? t(lang, `realVolume.${view.status}`)
        : null;
  if (!text) return null;
  return <p className="kura-real-volume-note" data-testid="real-volume-note" data-status={view.status}>{text}</p>;
};
