/**
 * @file src/components/modules/splitZones/SplitZonesEditor.tsx
 * @description Editor de «Por zonas» dentro del panel de Dividir (reemplaza los controles de la rejilla cuando rige esa
 * forma): método y sensibilidad con «Detectar», lista de zonas (casilla, color, nombre, tamaño y «Cabe» / «No cabe»),
 * «Unir», «Volver a dividir», «Corte propio» y «Deshacer edición», fronteras con su estado en texto y los avisos de la
 * detección y, si el corte dejó piezas abiertas, la pregunta «Cortar igual» / «No cortar». Todo pasa por los comandos `detect_zones` y `split_by_zones` del bus (la misma receta que el MCP); la
 * lógica vive en `store/modules/splitZones/splitZonesPanel.ts`. Mientras está montado la capa del visor colorea la
 * figura; al desmontarse (cerrar el panel, cambiar de forma, apagar el módulo) olvida lo detectado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useEffect, useId, useMemo } from 'react';
import { GitMerge, RefreshCw, Scissors, Search, Undo2 } from 'lucide-react';
import { OPERATION_DEFAULTS, OPERATION_RANGES as OR } from '../../../engine/operationLimits';
import { t } from '../../../i18n';
import {
  bedKeyOf, cutByZones, detectZonesNow, dismissOpenPieces, editZones, forgetDetectedZones, redetectForBed, resetZonesPanel, setZonesMethod, setZonesSensitivity, toggleZoneMark,
  undoZoneEdit, useSplitZonesPanel, type ZoneApiEdit, type ZonesMethodChoice,
} from '../../../store/modules/splitZones/splitZonesPanel';
import { useKuraStore } from '../../../store/useKuraStore';
import { OperationFailureAlert } from '../../OperationFailureAlert';
import { PrecisionNumberInput } from '../../PrecisionNumberInput';
import type { SplitFormPanelProps } from '../splitForms';
import { ZoneCutOwnForm } from './ZoneCutOwnForm';
import { ZonesOpenPiecesQuestion } from './ZonesOpenPiecesQuestion';
import { ZonesBoundaries } from './ZonesBoundaries';
import { ZonesList } from './ZonesList';
import { friendlyError, warningText, zoneCenterUser, zoneDisplayName } from './zoneDisplay';
import { useZonesCutReason, ZONES_CUT_REASON_ID } from './useZonesCutReason';
import '../../../styles/splitZones.css';

export const SplitZonesEditor: React.FC<SplitFormPanelProps> = ({
  language, targetId, bed, marginMm, blockedReason, reasonId: hostReasonId, trackInvalid, invalidBlocked,
  connector, execute, markConsumed, onClose,
}) => {
  const uid = useId();
  const run = useKuraStore((s) => s.executeCommand);
  const busyStore = useKuraStore((s) => Boolean(s.busyOperation));
  const target = useKuraStore((s) => s.objects.find((o) => o.id === targetId));
  const method = useSplitZonesPanel((s) => s.method);
  const sensitivity = useSplitZonesPanel((s) => s.sensitivity);
  const marked = useSplitZonesPanel((s) => s.marked);
  const phase = useSplitZonesPanel((s) => s.phase);
  const error = useSplitZonesPanel((s) => s.error);
  const cutOwnId = useSplitZonesPanel((s) => s.cutOwnZone);
  const recalcFailedBed = useSplitZonesPanel((s) => s.recalcFailedBed);
  const openPieces = useSplitZonesPanel((s) => s.openPieces);
  const losesParams = useSplitZonesPanel((s) => s.openPiecesLoseParams);
  const bedArgs = useMemo(() => ({ ...bed, marginMm }), [bed, marginMm]);
  const bedKey = bedKeyOf(bedArgs);
  const { result, reason } = useZonesCutReason(language, targetId, blockedReason, bedArgs, hostReasonId);

  // Mientras el editor está montado, la capa del visor dibuja las zonas; al irse, el panel queda como nuevo.
  useEffect(() => {
    useSplitZonesPanel.setState({ active: true });
    return () => resetZonesPanel();
  }, []);
  // Otro objeto: lo detectado era de otro.
  useEffect(() => {
    const detected = useSplitZonesPanel.getState().result;
    if (detected && detected.objectId !== targetId) forgetDetectedZones();
  }, [targetId]);
  // Otra cama: «Cabe» / «No cabe» se recalcula con la misma receta (con retraso; la detección base va en caché). Un intento
  // por cama: si falla queda el error y «Reintentar» (las ediciones siguen), no se reintenta solo.
  const recalcFailed = recalcFailedBed === bedKey;
  useEffect(() => {
    if (!result || !targetId || phase !== 'idle' || result.bedKey === bedKey || recalcFailed) return undefined;
    const timer = setTimeout(() => void redetectForBed(run, targetId, bedArgs), 400);
    return () => clearTimeout(timer);
  }, [result, targetId, phase, bedKey, bedArgs, run, recalcFailed]);

  const working = phase !== 'idle' || busyStore;
  const disabled = working || !targetId || Boolean(blockedReason);
  const report = result?.report ?? null;
  // Un error del motor sin ids internos: el nombre de cada zona y del objeto en lugar de «z5» o su id.
  const errorText = !error
    ? null
    : !error.message
      ? t(language, 'zones.stale')
      : friendlyError(language, error.message, report?.zones ?? [], target ? { id: target.id, name: target.name } : undefined);
  // «Cortar igual»: el mismo corte con `onOpenPieces: 'cut'`; cierra el panel si cortó, como el botón principal.
  const cutAnyway = async () => {
    if (!targetId) return;
    markConsumed();
    const response = await cutByZones(run, targetId, bedArgs, connector, execute, { onOpenPieces: 'cut' });
    if (response && !response.dryRun && response.applied !== false && (response.parts?.length ?? 0) > 0) onClose();
  };
  const markedZones = report ? report.zones.filter((z) => marked.includes(z.id)) : [];
  const single = markedZones.length === 1 ? markedZones[0] : null;
  const apply = (edit: ZoneApiEdit) => (targetId ? editZones(run, targetId, bedArgs, edit) : Promise.resolve(false));
  const cutOwnZone = report && cutOwnId ? report.zones.find((z) => z.id === cutOwnId) ?? null : null;
  const cutOwnCenter = useMemo(() => {
    if (!cutOwnZone || !result || !target) return null;
    return zoneCenterUser(target, result.labels, result.report.zones.indexOf(cutOwnZone));
  }, [cutOwnZone, result, target]);

  return (
    <section className="kura-zones-editor" aria-label={t(language, 'zones.panel.title')} data-testid="zones-editor" aria-busy={working}>
      <OperationFailureAlert message={errorText} />
      {openPieces && (
        <ZonesOpenPiecesQuestion
          language={language}
          question={openPieces}
          losesParamsOf={losesParams ? target?.name : undefined}
          disabled={working}
          onCutAnyway={() => void cutAnyway()}
          onCancel={dismissOpenPieces}
        />
      )}

      <fieldset className="kura-split-group">
        <legend>{t(language, 'zones.panel.title')}</legend>
        <div className="kura-form-field">
          <label htmlFor={`${uid}-method`}>{t(language, 'zones.panel.method')}</label>
          <select
            id={`${uid}-method`}
            className="kura-select"
            value={method}
            disabled={working}
            onChange={(e) => setZonesMethod(e.target.value as ZonesMethodChoice)}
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
            defaultValue={OPERATION_DEFAULTS.zones.sensitivity}
            disabled={working}
            value={sensitivity}
            onChange={setZonesSensitivity}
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
        {(phase === 'detecting' || phase === 'cutting') && (
          <p className="kura-cut-hint" role="status">{t(language, phase === 'detecting' ? 'zones.panel.detecting' : 'zones.panel.cutting')}</p>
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
            marked={marked}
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
              disabled={disabled || (result?.edits.length ?? 0) === 0}
              title={t(language, 'zones.undoEditTip')}
              onClick={() => targetId && void undoZoneEdit(run, targetId, bedArgs)}
            >
              <Undo2 size={13} aria-hidden="true" />
              <span>{t(language, 'zones.undoEdit')}</span>
            </button>
            {recalcFailed && result && result.bedKey !== bedKey && (
              <button
                type="button"
                className="kura-btn kura-btn-sm"
                disabled={disabled}
                title={t(language, 'zones.recalc.retryTip')}
                onClick={() => targetId && void redetectForBed(run, targetId, bedArgs)}
              >
                <RefreshCw size={13} aria-hidden="true" />
                <span>{t(language, 'zones.recalc.retry')}</span>
              </button>
            )}
            {marked.length > 0 && <small className="kura-cut-hint">{t(language, 'zones.marked', { n: marked.length })}</small>}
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
          {report.warnings.map((w, i) => {
            // El aviso de bordes abiertos ya sale como motivo del bloqueo: una sola vez.
            if (w.code === 'MESH_INVALID' && report.cutBlockers.includes('MESH_INVALID')) return null;
            const text = warningText(language, w);
            return text ? <p key={`${w.code}-${i}`} className="kura-cut-hint" role="status">{text}</p> : null;
          })}
        </>
      ) : !blockedReason && (
        <p id={ZONES_CUT_REASON_ID} className="kura-cut-hint" role="status">{t(language, 'zones.list.empty')}</p>
      )}
      {reason && report && !blockedReason && <p id={ZONES_CUT_REASON_ID} role="alert" className="kura-cut-reason">{t(language, 'split.blocked', { reason })}</p>}
    </section>
  );
};
