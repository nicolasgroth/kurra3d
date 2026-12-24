/**
 * @file src/components/PlaneCutModal.tsx
 * @description Diálogo de corte por plano con conectores. Al abrir y al cambiar eje, desplazamiento o
 * tipo, prellena tamaño, profundidad y cantidad con lo que cabe en la sección real de la pieza
 * (`useCutConnectorCheck`, en el Worker), muestra los máximos, ajusta el rango del desplazamiento a la
 * extensión de la pieza y valida mientras se escribe; "Ejecutar" queda deshabilitado con el motivo visible
 * si no cabe o si la pieza no se puede cortar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Scissors } from 'lucide-react';
import { t } from '../i18n';
import { useKuraStore } from '../store/useKuraStore';
import { useBoundOperationTarget } from './useBoundOperationTarget';
import type { CutConnectorType, PlaneCutOptions } from '../types/kura';
import { CONNECTOR_DEPTH_RANGE_MM, CONNECTOR_SIZE_RANGE_MM, type ConnectorMeasure, type ConnectorMeasures } from '../engine/cutConnectorChecks';
import { OPERATION_RANGES } from '../engine/operationLimits';
import { cutOffsetRange } from '../engine/cutConnectorSuggest';
import { formatNumber } from '../utils/plural';
import { OperationPanel } from './OperationPanel';
import { OperationFailureAlert, useOperationFailure } from './OperationFailureAlert';
import { PrecisionNumberInput } from './PrecisionNumberInput';
import { useInvalidFields } from './useInvalidFields';
import { keyboardFocusInViewport, onCutPlaneDrag } from './viewport/cutPlaneDrag';
import '../styles/planeCut.css';
import { userAxisLabel, userAxisOfInternal } from '../core/scene/displayAxes';
import { planeCutOptionsFromDialog } from './planeCutOptions';
import { cutConnectorFromPreference } from '../store/splitPreferences';
import { axisToUser, keepModeFromUser } from '../store/commandAxes';
import { estimateKeptHalf, overlappingNames, type KeptHalfPlacement } from '../core/scene/keptHalf';
import { loadKeptHalfChoice, saveKeptHalfChoice } from '../store/keptHalfPreference';
import { KeptHalfPlacementGroup } from './KeptHalfPlacementGroup';
import { CutConnectorCheckNotice } from './CutConnectorCheckNotice';
import { planeCutReason } from './planeCutReason';
import { useCutConnectorCheck } from './useCutConnectorCheck';
import { useRepairLeftOpen } from './useRepairLeftOpen';

type Axis = 'x' | 'y' | 'z';

export const PlaneCutModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const language = useKuraStore((s) => s.language);
  // Campos fuera de rango o no numéricos: se marcan y la operación no se aplica (nada se acota en silencio).
  const invalid = useInvalidFields();
  const objects = useKuraStore((s) => s.objects);
  const planeCutObject = useKuraStore((s) => s.planeCutObject);
  const setCutPreview = useKuraStore((s) => s.setCutPreview);
  const uid = useId();

  const [axis, setAxis] = useState<Axis>('y');
  const [offset, setOffset] = useState(0);
  const [connectorType, setConnectorType] = useState<CutConnectorType>('dowel');
  const [connectorSize, setConnectorSize] = useState(4);
  const [connectorDepth, setConnectorDepth] = useState(6);
  const [tolerance, setTolerance] = useState(0.25);
  const [connectorCount, setConnectorCount] = useState(2);
  const [keepMode, setKeepMode] = useState<PlaneCutOptions['keepMode']>('both');
  const [keptChoice, setKeptChoice] = useState<KeptHalfPlacement>(loadKeptHalfChoice);

  // Al abrir, conector y holgura preferidos del usuario (Ajustes); cambiarlos aquí no altera la preferencia.
  useEffect(() => {
    if (!open) return;
    const p = useKuraStore.getState().splitPrefs;
    setConnectorType(cutConnectorFromPreference(p.connectorType));
    setTolerance(p.tolerance);
    setKeptChoice(loadKeptHalfChoice());
  }, [open]);

  const { target, targetId, markConsumed } = useBoundOperationTarget(open, onClose);
  // Forma y lugar de la pieza: renombrarla o pintarla crea otro objeto, pero no obliga a recalcular nada.
  const { mesh, position, rotation, scale } = target ?? {};
  const failure = useOperationFailure(open, mesh);
  const piece = useMemo(
    () => (mesh && position && rotation && scale ? { mesh, position, rotation, scale } : null),
    [mesh, position, rotation, scale],
  );
  const range = useMemo(() => (piece ? cutOffsetRange(piece, axis) : { min: 0, max: 0 }), [piece, axis]);
  // El desplazamiento se muestra en ejes del usuario: el Y del usuario (fondo) es el −Z interno.
  const userSign = userAxisOfInternal(axis).sign;
  const userOffset = offset * userSign + 0;
  const userRange = userSign > 0 ? range : { min: -range.max + 0, max: -range.min + 0 };
  const connectorKind = connectorType === 'none' ? null : connectorType;
  const fmt = (n: number) => formatNumber(language, n, { maximumFractionDigits: 1 });

  // Con UNA sola mitad conservada: ¿quedaría apoyada en la cama? Si no, se pregunta dónde dejarla.
  const kept = useMemo(
    () => (piece ? estimateKeptHalf(piece, { axis, offset, keepMode: keepModeFromUser(axisToUser(axis), keepMode) }) : null),
    [piece, axis, offset, keepMode],
  );
  const askKept = kept !== null && !kept.restsOnBed;
  const keptOverlaps = useMemo(
    () => (askKept && targetId ? overlappingNames(objects.filter((o) => o.id !== targetId), kept.footprint) : []),
    [askKept, targetId, objects, kept],
  );

  // El desplazamiento nunca sale de la pieza al cambiar de eje.
  useEffect(() => {
    setOffset((o) => Math.min(range.max, Math.max(range.min, o)));
  }, [range.min, range.max]);

  const applySuggested = useCallback((s: ConnectorMeasures) => {
    setConnectorSize(s.size);
    setConnectorDepth(s.depth);
    setConnectorCount(s.count);
  }, []);
  const check = useCutConnectorCheck({
    piece: open ? piece : null, axis, offset, type: connectorKind,
    size: connectorSize, depth: connectorDepth, tolerance, count: connectorCount, onSuggested: applySuggested,
  });
  const { suggestion, limits, noteTyped, noteEdit } = check;
  /** Escritura de una medida que se prellena: lo que se escribe, también si queda fuera de rango, ya no se pisa. */
  const typedField = (measure: ConnectorMeasure, field: string, set: (value: number) => void) => ({
    followsValue: true,
    onChange: (value: number) => {
      noteTyped(measure);
      set(value);
    },
    onInvalidChange: (bad: boolean) => {
      if (bad) noteTyped(measure);
      invalid.track(field)(bad);
    },
    onEdit: (phase: 'start' | 'revert') => noteEdit(measure, phase),
  });

  // Sincroniza en tiempo real el plano láser y los conectores fantasma 3D en el viewport
  useEffect(() => {
    if (!open || !targetId) {
      setCutPreview({ active: false, objectId: null });
      return;
    }
    setCutPreview({
      active: true,
      objectId: targetId,
      axis,
      offset,
      connectorType,
      connectorSize,
      connectorDepth,
      connectorCount,
    });
  }, [open, targetId, axis, offset, connectorType, connectorSize, connectorDepth, connectorCount, setCutPreview]);

  useEffect(() => {
    return () => {
      setCutPreview({ active: false, objectId: null });
    };
  }, [setCutPreview]);

  // Arrastre del plano en el visor y flechas ↑/↓ con el foco en el visor (Mayús: ×10).
  useEffect(() => {
    if (!open) return;
    const clamp = (v: number) => Math.min(range.max, Math.max(range.min, v));
    const off = onCutPlaneDrag((v) => setOffset(clamp(v)));
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.defaultPrevented) return;
      if (!keyboardFocusInViewport(e.target)) return;
      e.preventDefault();
      const step = (e.shiftKey ? 5 : 0.5) * (e.key === 'ArrowUp' ? 1 : -1);
      setOffset((o) => clamp(Math.round((o + step) * 10) / 10));
    };
    document.addEventListener('keydown', onKey);
    return () => {
      off();
      document.removeEventListener('keydown', onKey);
    };
  }, [open, range.min, range.max]);

  // Motivo visible cuando no se puede ejecutar. Tras Cancelar no hay motivo: el corte valida lo mismo y responde.
  const repairFailed = useRepairLeftOpen(mesh);
  const reason = planeCutReason(language, check.state, suggestion, limits, { size: connectorSize, depth: connectorDepth, count: connectorCount }, repairFailed);

  const handleExecute = async () => {
    if (!targetId) return;
    markConsumed();
    if (askKept) saveKeptHalfChoice(keptChoice);
    const resumeLimits = check.yieldToCut();
    const { result: parts, failed, engineError } = await failure.run(() =>
      planeCutObject(
        targetId,
        planeCutOptionsFromDialog({ axis, offset, connectorType, connectorSize, connectorDepth, tolerance, connectorCount, keepMode, keptHalfPlacement: askKept ? keptChoice : 'inPlace' }),
      ),
    );
    // Sin conector no hay comprobación previa: la malla abierta se conoce recién aquí, y queda el mismo motivo con su salida.
    const openMesh = Boolean(mesh && engineError && check.noteCutFailure(mesh, engineError));
    // Cancelado (o sin piezas): el panel queda abierto con sus valores, como tras un fallo; solo un corte hecho lo cierra.
    if (!failed && parts.length > 0) onClose();
    else if (!openMesh) resumeLimits();
  };

  const reasonId = `${uid}-reason`;
  /** Mientras se recalcula un máximo su renglón queda en blanco: el anterior ya no vale y el panel no salta. */
  const recalculating = suggestion?.feasible === true && (check.measuring || check.state.status === 'checking');
  const maxHint = (id: string, text: string | false) => {
    if (text !== false) return <small id={id} className="kura-cut-hint">{text}</small>;
    return recalculating ? <small className="kura-cut-hint" aria-hidden="true">&nbsp;</small> : null;
  };

  return (
    <OperationPanel
      open={open}
      onClose={onClose}
      title={t(language, 'dialog.cut.title')}
     
      footer={
        <>
          <button
            type="button"
            className="kura-btn kura-btn-primary"
            disabled={!targetId || Boolean(reason) || check.state.status === 'checking' || invalid.blocked}
            aria-describedby={reason ? reasonId : undefined}
            title={reason ?? t(language, 'dialog.cut.execute')}
            onClick={() => void handleExecute()}
          >
            <Scissors size={14} />
            <span>{t(language, 'dialog.cut.execute')}</span>
          </button>
        </>
      }
    >
      {/* Con un motivo vigente de la comprobación, que trae su salida, el fallo anterior no se repite. */}
      <OperationFailureAlert message={reason ? null : failure.error} />
      <CutConnectorCheckNotice state={check.state} reason={reason} reasonId={reasonId} objectId={targetId} repairFailed={repairFailed} onRetry={check.retry} />
      <div className="kura-form-grid">
        <div className="kura-form-field">
          <label htmlFor="cut-axis">{t(language, 'dialog.cut.axis')}</label>
          <select
            id="cut-axis"
            className="kura-select"
            value={axis}
            onChange={(e) => setAxis(e.target.value as Axis)}
          >
            {/* Valores internos; el rótulo usa los ejes del usuario (Z = altura → plano horizontal). */}
            <option value="y">{t(language, 'axes.plane.horizontal', { axis: userAxisLabel('y') })}</option>
            <option value="x">{t(language, 'axes.plane.vertical', { axis: userAxisLabel('x') })}</option>
            <option value="z">{t(language, 'axes.plane.vertical', { axis: userAxisLabel('z') })}</option>
          </select>
        </div>

        <div className="kura-form-field">
          <label htmlFor="cut-offset">
            {t(language, 'dialog.cut.offset')} ({fmt(userOffset)} mm)
          </label>
          <div className="kura-cut-offset-row">
            <input
              id="cut-offset"
              type="range"
              min={Math.floor(userRange.min * 10) / 10}
              max={Math.ceil(userRange.max * 10) / 10}
              step={0.5}
              value={userOffset}
              disabled={range.max <= range.min}
              title={t(language, 'ui.sliderResetTip')}
              onDoubleClick={() => setOffset(0)}
              onChange={(e) => setOffset(Number(e.target.value) * userSign)}
            />
            <PrecisionNumberInput
              strictRange
              onInvalidChange={invalid.track('f1')}
              id="cut-offset-number"
              ariaLabel={`${t(language, 'dialog.cut.offset')} (mm)`}
              min={userRange.min}
              max={userRange.max}
              step={0.5}
              precision={1}
              defaultValue={0}
              value={userOffset}
              onChange={(v) => setOffset(Math.min(userRange.max, Math.max(userRange.min, v)) * userSign)}
            />
          </div>
          <small className="kura-cut-hint">
            {t(language, 'dialog.cut.offsetRange', { min: fmt(userRange.min), max: fmt(userRange.max) })}
          </small>
          <small className="kura-cut-hint">
            {t(language, 'cutPlane.dragHint')}
            {connectorKind ? ` ${t(language, 'cutPlane.connectorsHint')}` : ''}
          </small>
        </div>

        <div className="kura-form-field">
          <label htmlFor="cut-conn">{t(language, 'dialog.cut.connectorType')}</label>
          <select
            id="cut-conn"
            className="kura-select"
            value={connectorType}
            onChange={(e) => setConnectorType(e.target.value as CutConnectorType)}
          >
            <option value="none">{t(language, 'dialog.cut.connector.none')}</option>
            <option value="dowel">{t(language, 'dialog.cut.connector.dowel')}</option>
            <option value="peg">{t(language, 'dialog.cut.connector.peg')}</option>
            <option value="dovetail">{t(language, 'dialog.cut.connector.dovetail')}</option>
          </select>
        </div>

        <div className="kura-form-field">
          <label htmlFor="cut-keep">{t(language, 'dialog.cut.keepMode')}</label>
          <select
            id="cut-keep"
            className="kura-select"
            value={keepMode}
            onChange={(e) => setKeepMode(e.target.value as PlaneCutOptions['keepMode'])}
          >
            <option value="both">{t(language, 'dialog.cut.keepBoth')}</option>
            <option value="positive">{t(language, 'dialog.cut.keepPositive')}</option>
            <option value="negative">{t(language, 'dialog.cut.keepNegative')}</option>
          </select>
          {keepMode === 'both' && <small className="kura-cut-hint">{t(language, 'corteMitad.bothHelp')}</small>}
        </div>

        {askKept && (
          <KeptHalfPlacementGroup language={language} value={keptChoice} onChange={setKeptChoice} overlapNames={keptOverlaps} />
        )}

        <div className="kura-form-field">
          {/* Se muestra el diámetro Ø, como en Dividir; el contrato interno (`connectorSize`) sigue en radio. */}
          <label htmlFor="cut-size">{t(language, 'split.size.label')} (mm)</label>
          <PrecisionNumberInput
            strictRange
            {...typedField('size', 'f2', (diameter) => setConnectorSize(diameter / 2))}
            id="cut-size"
            ariaLabel={`${t(language, 'split.size.label')} (mm)`}
            min={2 * CONNECTOR_SIZE_RANGE_MM.min}
            max={2 * CONNECTOR_SIZE_RANGE_MM.max}
            step={1}
            precision={1}
            defaultValue={8}
            value={2 * connectorSize}
          />
          {suggestion?.feasible && (
            <small id="cut-size-recommended" className="kura-cut-hint">{t(language, 'dialog.cut.sizeRecommended')}</small>
          )}
          {maxHint('cut-size-max', limits.size !== null && t(language, 'dialog.cut.maxDiameterFor', { max: fmt(2 * limits.size) }))}
        </div>

        <div className="kura-form-field">
          <label htmlFor="cut-depth">{t(language, 'dialog.cut.connectorDepth')} (mm)</label>
          <PrecisionNumberInput
            strictRange
            {...typedField('depth', 'f3', setConnectorDepth)}
            id="cut-depth"
            ariaLabel={`${t(language, 'dialog.cut.connectorDepth')} (mm)`}
            min={CONNECTOR_DEPTH_RANGE_MM.min}
            max={CONNECTOR_DEPTH_RANGE_MM.max}
            step={0.5}
            precision={1}
            defaultValue={6}
            value={connectorDepth}
          />
          {maxHint('cut-depth-max', limits.depth !== null && t(language, 'dialog.cut.maxFor', { max: fmt(limits.depth) }))}
        </div>

        <div className="kura-form-field">
          <label htmlFor="cut-tol">{t(language, 'dialog.cut.tolerance')} (mm)</label>
          <PrecisionNumberInput
            strictRange
            onInvalidChange={invalid.track('f4')}
            id="cut-tol"
            ariaLabel={`${t(language, 'dialog.cut.tolerance')} (mm)`}
            min={0.05}
            max={1.0}
            step={0.05}
            precision={2}
            defaultValue={0.25}
            value={tolerance}
            onChange={setTolerance}
          />
        </div>

        <div className="kura-form-field">
          <label htmlFor="cut-count">{t(language, 'dialog.cut.connectorCount')}</label>
          <PrecisionNumberInput
            strictRange
            {...typedField('count', 'f5', (val) => setConnectorCount(Math.round(val)))}
            id="cut-count"
            ariaLabel={t(language, 'dialog.cut.connectorCount')}
            min={1}
            max={OPERATION_RANGES.cut.connectorCount.max}
            step={1}
            precision={0}
            defaultValue={2}
            value={connectorCount}
          />
          {maxHint('cut-count-max', limits.count !== null && t(language, 'dialog.cut.maxCountFor', { max: limits.count }))}
        </div>
      </div>
    </OperationPanel>
  );
};
