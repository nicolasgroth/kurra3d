/**
 * @file src/components/modules/splitZones/ZonesOpenPiecesQuestion.tsx
 * @description Pregunta del panel de «Por zonas» cuando, tras reparar, alguna pieza sigue abierta: lista cada pieza con su
 * zona (nombre o «Zona N»), qué pasa (abierta, con sus aristas abiertas) y el tamaño del agujero mayor, todo en texto, y
 * ofrece «Cortar igual» (repite el corte con `onOpenPieces: 'cut'`) y «No cortar» (descarta la pregunta sin tocar la
 * escena). Si cortar además quita los parámetros de la pieza, lo dice ahí mismo: es la única pregunta. Es de presentación: quien la monta decide qué hace cada respuesta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React from 'react';
import { Ban, Scissors } from 'lucide-react';
import type { SplitByZonesQuestion } from '../../../core/bus/splitZonesSchema';
import { t } from '../../../i18n';
import type { LanguageCode } from '../../../types/kura';
import { zoneDisplayName } from './zoneDisplay';

interface Props {
  language: LanguageCode;
  question: SplitByZonesQuestion;
  /** Nombre de la pieza que perdería sus parámetros al cortar, si los tiene. */
  losesParamsOf?: string;
  disabled: boolean;
  onCutAnyway: () => void;
  onCancel: () => void;
}

export const ZonesOpenPiecesQuestion: React.FC<Props> = ({ language, question, losesParamsOf, disabled, onCutAnyway, onCancel }) => (
  <section className="kura-zones-open-pieces" role="alert" aria-label={t(language, 'zones.openPieces.title')} data-testid="zones-open-pieces">
    <strong>{t(language, 'zones.openPieces.title')}</strong>
    <p className="kura-cut-hint">{t(language, 'zones.openPieces.intro', { count: question.pieces.length })}</p>
    <ul className="kura-zones-open-list">
      {question.pieces.map((p) => (
        <li key={p.zone.id} data-testid="zones-open-piece" data-zone-id={p.zone.id}>
          {t(language, 'zones.openPieces.item', {
            zone: zoneDisplayName(language, p.zone), edges: p.openEdges, size: p.holeSizeMm.toLocaleString(language, { maximumFractionDigits: 1 }),
          })}
        </li>
      ))}
    </ul>
    {losesParamsOf !== undefined && (
      <p className="kura-cut-hint" data-testid="zones-open-params">
        {t(language, 'paramsLoss.message.one', { pieces: t(language, 'paramsLoss.pieces.one', { a: losesParamsOf }) })}
      </p>
    )}
    <div className="kura-zones-actions">
      <button type="button" className="kura-btn kura-btn-sm kura-btn-primary" disabled={disabled} title={t(language, 'zones.openPieces.cutTip')} onClick={onCutAnyway}>
        <Scissors size={13} aria-hidden="true" />
        <span>{t(language, 'zones.openPieces.cut')}</span>
      </button>
      <button type="button" className="kura-btn kura-btn-sm" disabled={disabled} title={t(language, 'zones.openPieces.cancelTip')} onClick={onCancel}>
        <Ban size={13} aria-hidden="true" />
        <span>{t(language, 'zones.openPieces.cancel')}</span>
      </button>
    </div>
  </section>
);
