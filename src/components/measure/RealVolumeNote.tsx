/**
 * @file src/components/measure/RealVolumeNote.tsx
 * @description Piezas de texto del volumen real (inspector y Medir): la marca «aproximado» junto al valor (texto, no
 * solo color; calculando, con el motivo para lectores, que se lee una sola vez) y la línea que explica el número cuando
 * las partes del modelo se cruzan («sumadas por separado darían…», o «Volumen aproximado: …» si se pasó el tope, la
 * unión falló, hay huecos que se cruzan o no se pudo comprobar). Sin cruce no muestran nada.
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

/**
 * «aproximado» junto al valor, solo si corresponde. Sobre el tope o si la unión falló, el motivo ya está en la línea
 * visible (`RealVolumeLine`): aquí no se repite. Calculando no hay línea: el motivo va solo para lectores (sin
 * título, que algunos lectores leerían como descripción y lo dirían dos veces).
 */
export const RealVolumeApproxTag: React.FC<{ view: RealVolumeView | null; lang: LanguageCode }> = ({ view, lang }) => {
  if (!view?.approximate) return null;
  const reason = view.status === 'pending' ? t(lang, 'realVolume.pending') : null;
  return (
    <span className="kura-real-volume-approx" data-testid="real-volume-approx">
      {' '}({t(lang, 'realVolume.approx')})
      {reason ? <span className="sr-only">: {reason}</span> : null}
    </span>
  );
};

/** La línea que explica el volumen cuando las partes se cruzan (o podrían, sobre el tope); sin resultado, ninguna. */
export const RealVolumeLine: React.FC<{ view: RealVolumeView | null; lang: LanguageCode; unit: UnitSystem }> = ({ view, lang, unit }) => {
  if (!view?.noteKey) return null;
  const text = t(lang, view.noteKey, { sum: formatVolume(view.sumMm3, unit, lang) });
  return <p className="kura-real-volume-note" data-testid="real-volume-note" data-status={view.status}>{text}</p>;
};
