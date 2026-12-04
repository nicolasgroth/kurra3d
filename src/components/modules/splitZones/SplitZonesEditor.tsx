/**
 * @file src/components/modules/splitZones/SplitZonesEditor.tsx
 * @description Editor de «Por zonas» dentro del panel de Dividir (reemplaza los controles de la rejilla cuando rige esa
 * forma): método y sensibilidad con «Detectar», lista de zonas (casilla, color, nombre, tamaño y «Cabe» / «No cabe»),
 * «Unir», «Volver a dividir», «Corte propio» y «Deshacer edición», fronteras con su estado en texto y los avisos de la
 * detección. Todo pasa por los comandos `detect_zones` y `split_by_zones` del bus (la misma receta que el MCP); la
 * lógica vive en `store/modules/splitZones/splitZonesPanel.ts`. Mientras está montado la capa del visor colorea la
 * figura; al desmontarse (cerrar el panel, cambiar de forma, apagar el módulo) olvida lo detectado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useEffect, useId, useMemo } from 'react';
import { GitMerge, Scissors, Search, Undo2 } from 'lucide-react';
import { OPERATION_RANGES as OR } from '../../../engine/operationLimits';
import { t } from '../../../i18n';
import {
  detectZonesNow, editZones, resetZonesPanel, toggleZoneMark, undoZoneEdit, useSplitZonesPanel, type ZoneApiEdit,
} from '../../../store/modules/splitZones/splitZonesPanel';
import { useSplitZonesSession } from '../../../store/modules/splitZones/splitZonesSession';
import { useKuraStore } from '../../../store/useKuraStore';
import { OperationFailureAlert } from '../../OperationFailureAlert';
import { PrecisionNumberInput } from '../../PrecisionNumberInput';
import type { SplitFormPanelProps } from '../splitForms';
import { ZoneCutOwnForm } from './ZoneCutOwnForm';
import { ZonesBoundaries } from './ZonesBoundaries';
import { ZonesList } from './ZonesList';
import { warningText, zoneCenterUser, zoneDisplayName } from './zoneDisplay';
import { useZonesCutReason, ZONES_CUT_REASON_ID } from './useZonesCutReason';
import '../../../styles/splitZones.css';

export const SplitZonesEditor: React.FC<SplitFormPanelProps> = ({ language, targetId, bed, marginMm, blockedReason, trackInvalid, invalidBlocked }) => {
  const uid = useId();
  const run = useKuraStore((s) => s.executeCommand);
  const busyStore = useKuraStore((s) => Boolean(s.busyOperation));
  const target = useKuraStore((s) => s.objects.find((o) => o.id === targetId));
  const panel = useSplitZonesPanel();
  const { result, reason } = useZonesCutReason(language, targetId, blockedReason);
  const bedArgs = useMemo(() => ({ ...bed, marginMm }), [bed, marginMm]);

  // Mientras el editor está montado, la capa del visor dibuja las zonas; al irse, el panel queda como nuevo.
  useEffect(() => {
    useSplitZonesPanel.setState({ active: true });
    return () => resetZonesPanel();
  }, []);
  // Otro objeto: lo detectado era de otro.
  useEffect(() => {
    const detected = useSplitZonesSession.getState().result?.objectId;
    if (detected && detected !== targetId) resetZonesPanel();
    useSplitZonesPanel.setState({ active: true });
  }, [targetId]);

  const working = panel.phase !== 'idle' || busyStore;
  const disabled = working || !targetId || Boolean(blockedReason);
  const report = result?.report ?? null;
  const markedZones = report ? report.zones.filter((z) => panel.marked.includes(z.id)) : [];
  const single = markedZones.length === 1 ? markedZones[0] : null;
  const apply = (edit: ZoneApiEdit) => (targetId ? editZones(run, targetId, bedArgs, edit) : Promise.resolve(false));
  const cutOwnZone = report && panel.cutOwnZone ? report.zones.find((z) => z.id === panel.cutOwnZone) ?? null : null;
  const cutOwnCenter = useMemo(() => {
    if (!cutOwnZone || !result || !target) return null;
    return zoneCenterUser(target, result.labels, result.report.zones.indexOf(cutOwnZone));
  }, [cutOwnZone, result, target]);

  return (
    <section className="kura-zones-editor" aria-label={t(language, 'zones.panel.title')} data-testid="zones-editor" aria-busy={working}>
      <OperationFailureAlert message={panel.error ? (panel.error.code === 'ZONES_STALE' ? `${panel.error.message} ${t(language, 'zones.stale')}` : panel.error.message) : null} />

      <fieldset className="kura-split-group">
        <legend>{t(language, 'zones.panel.title')}</legend>
        <div className="kura-form-field">
          <label htmlFor={`${uid}-method`}>{t(language, 'zones.panel.method')}</label>
          <select
            id={`${uid}-method`}
            className="kura-select"
            value={panel.method}
            disabled={working}
            onChange={(e) => useSplitZonesPanel.setState({ method: e.target.value as 'branches' | 'seams' })}
          >
            <option value="branches">{t(language, 'zones.method.branches')}</option>
            <option value="seams">{t(language, 'zones.method.seams')}</option>
          </select>
        </div>
        <div className="kura-form-field">
          <label htmlFor={`${uid}-sens`}>{t(language, 'zones.panel.sensitivity')}</label>
          <PrecisionNumberInput
            strictRange
            onInvalidChange={trackInvalid('zones-sensitivity')}
            id={`${uid}-sens`}
            ariaLabel={t(language, 'zones.panel.sensitivity')}
            title={t(language, 'zones.panel.sensitivityTip')}
            min={OR.zones.sensitivity.min}
            max={OR.zones.sensitivity.max}
            step={0.01}
            precision={2}
            defaultValue={0.1}
            disabled={working}
            value={panel.sensitivity}
            onChange={(v) => useSplitZonesPanel.setState({ sensitivity: v })}
            style={{ width: 96 }}
          />
        </div>
        <button
          type="button"
          className="kura-btn kura-btn-sm"
          disabled={disabled || invalidBlocked}
          title={t(language, 'zones.panel.detectTip')}
          onClick={() => targetId && void detectZonesNow(run, targetId, bedArgs)}
        >
          <Search size={13} aria-hidden="true" />
          <span>{t(language, 'zones.panel.detect')}</span>
        </button>
        {panel.phase !== 'idle' && (
          <p className="kura-cut-hint" role="status">{t(language, panel.phase === 'detecting' ? 'zones.panel.detecting' : 'zones.panel.cutting')}</p>
        )}
      </fieldset>

      {report ? (
        <>
          <p className="kura-cut-hint" role="status" data-testid="zones-summary">
            {t(language, 'zones.panel.summary', { zones: report.zones.length, boundaries: report.boundaries.length })}
          </p>
          <ZonesList
            language={language}
            zones={report.zones}
            marked={panel.marked}
            disabled={disabled}
            onToggle={toggleZoneMark}
            onRename={(zone, name) => void apply({ type: 'rename', zone, name })}
            onRedivide={(zone) => void apply({ type: 'redivide', zone })}
          />
          <div className="kura-zones-actions" role="group" aria-label={t(language, 'zones.list.legend')}>
            <button
              type="button"
              className="kura-btn kura-btn-sm"
              disabled={disabled || markedZones.length < 2}
              title={t(language, 'zones.mergeTip')}
              onClick={() => void apply({ type: 'merge', zones: markedZones.map((z) => z.id) })}
            >
              <GitMerge size={13} aria-hidden="true" />
              <span>{t(language, 'zones.merge')}</span>
            </button>
            <button
              type="button"
              className="kura-btn kura-btn-sm"
              disabled={disabled || !single}
              title={t(language, 'zones.redivideTip')}
              onClick={() => single && void apply({ type: 'redivide', zone: single.id })}
            >
              <Scissors size={13} aria-hidden="true" />
              <span>{t(language, 'zones.redivide')}</span>
            </button>
            <button
              type="button"
              className="kura-btn kura-btn-sm"
              disabled={disabled || !single}
              title={t(language, 'zones.cutOwnTip')}
              onClick={() => single && useSplitZonesPanel.setState({ cutOwnZone: single.id })}
            >
              <Scissors size={13} aria-hidden="true" />
              <span>{t(language, 'zones.cutOwn')}</span>
            </button>
            <button
              type="button"
              className="kura-btn kura-btn-sm"
              disabled={disabled || panel.edits.length === 0}
              title={t(language, 'zones.undoEditTip')}
              onClick={() => targetId && void undoZoneEdit(run, targetId, bedArgs)}
            >
              <Undo2 size={13} aria-hidden="true" />
              <span>{t(language, 'zones.undoEdit')}</span>
            </button>
            {panel.marked.length > 0 && <small className="kura-cut-hint">{t(language, 'zones.marked', { n: panel.marked.length })}</small>}
          </div>
          {cutOwnZone && (
            <ZoneCutOwnForm
              key={cutOwnZone.id}
              language={language}
              zoneId={cutOwnZone.id}
              zoneName={zoneDisplayName(language, cutOwnZone)}
              center={cutOwnCenter}
              disabled={disabled}
              trackInvalid={trackInvalid}
              onApply={(edit) => void apply(edit)}
              onCancel={() => useSplitZonesPanel.setState({ cutOwnZone: null })}
            />
          )}
          <ZonesBoundaries language={language} report={report} />
          {panel.warnings.map((w, i) => {
            const text = warningText(language, w);
            return text ? <p key={`${w.code}-${i}`} className="kura-cut-hint" role="status">{text}</p> : null;
          })}
        </>
      ) : (
        <p id={ZONES_CUT_REASON_ID} className="kura-cut-hint" role="status">{t(language, 'zones.list.empty')}</p>
      )}
      {reason && report && <p id={ZONES_CUT_REASON_ID} role="alert" className="kura-cut-reason">{t(language, 'split.blocked', { reason })}</p>}
    </section>
  );
};
