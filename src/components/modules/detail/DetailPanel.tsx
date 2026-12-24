/**
 * @file src/components/modules/detail/DetailPanel.tsx
 * @description Panel básico de objeto de «Detallar» (`kura.detail`, lote 2): el texto fijo de lo que no promete (siempre
 * visible), tolerancia, ángulo de aristas protegidas y tope de triángulos (con los valores y rangos de
 * `OPERATION_DEFAULTS.detail` / `OPERATION_RANGES.detail`), «Calcular» (informe sin tocar la escena) y «Aplicar»
 * (reemplaza la malla en un paso de historial). Ambos corren `detail_mesh` por el Command Bus (`runDetailPanel`): una
 * sola implementación. El informe se muestra en texto y vale solo para los valores y la malla con que se calculó. Una
 * malla abierta se dice con «Reparar malla»; un campo fuera de rango bloquea calcular y aplicar y lo dice en texto. Sin
 * freno ni confirmación por ángulo alto: el informe da el cambio de volumen y de medidas antes de aplicar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useId, useRef, useState } from 'react';
import { AlertTriangle, Calculator, Check, Wrench } from 'lucide-react';
import type { DetailMeshResponse } from '../../../core/bus/detailSchema';
import { OPERATION_DEFAULTS, OPERATION_RANGES } from '../../../engine/operationLimits';
import { t } from '../../../i18n';
import { formatLocaleNumber } from '../../../i18n/numberLocale';
import { runDetailPanel, type DetailPanelValues } from '../../../store/modules/detail/detailPanel';
import { useKuraStore } from '../../../store/useKuraStore';
import type { MeshData } from '../../../types/kura';
import { PrecisionNumberInput } from '../../PrecisionNumberInput';
import { useInvalidFields } from '../../useInvalidFields';
import { useRepairLeftOpen } from '../../useRepairLeftOpen';
import type { InspectorSectionProps } from '../../inspector/inspectorTypes';
import { DetailReportView } from './DetailReportView';
import '../../../styles/detailPanel.css';

const DEFAULTS: DetailPanelValues = {
  toleranceMm: OPERATION_DEFAULTS.detail.toleranceMm,
  sharpAngleDeg: OPERATION_DEFAULTS.detail.sharpAngleDeg,
  maxTriangles: OPERATION_DEFAULTS.detail.maxTriangles,
};
const RANGES = OPERATION_RANGES.detail;

type Field = keyof DetailPanelValues;
const FIELDS: Array<{ key: Field; label: 'detail.ui.tolerance' | 'detail.ui.sharpAngle' | 'detail.ui.maxTriangles'; help: 'detail.ui.toleranceHelp' | 'detail.ui.sharpAngleHelp' | 'detail.ui.maxTrianglesHelp'; step: number; precision: number }> = [
  { key: 'toleranceMm', label: 'detail.ui.tolerance', help: 'detail.ui.toleranceHelp', step: 0.005, precision: 3 },
  { key: 'sharpAngleDeg', label: 'detail.ui.sharpAngle', help: 'detail.ui.sharpAngleHelp', step: 1, precision: 0 },
  { key: 'maxTriangles', label: 'detail.ui.maxTriangles', help: 'detail.ui.maxTrianglesHelp', step: 1000, precision: 0 },
];

/** Informe mostrado: vale para esos valores y esa malla (si cambian, se descarta). */
interface Shown {
  response: DetailMeshResponse;
  signature: string;
  mesh: MeshData;
}

const signatureOf = (v: DetailPanelValues, objectId: string) => `${objectId}|${v.toleranceMm}|${v.sharpAngleDeg}|${v.maxTriangles}`;

export const DetailPanel: React.FC<InspectorSectionProps> = ({ primary }) => {
  const language = useKuraStore((s) => s.language);
  const busyOperation = useKuraStore((s) => s.busyOperation);
  const run = useKuraStore((s) => s.executeCommand);
  const repairObjectMesh = useKuraStore((s) => s.repairObjectMesh);
  const repairFailed = useRepairLeftOpen(primary.mesh);
  const [values, setValues] = useState<DetailPanelValues>(DEFAULTS);
  const [stage, setStage] = useState<'idle' | 'calculating' | 'applying' | 'repairing'>('idle');
  const [shown, setShown] = useState<Shown | null>(null);
  const [failure, setFailure] = useState<{ code?: string; message: string; mesh: MeshData } | null>(null);
  const invalid = useInvalidFields();
  const uid = useId();
  const epoch = useRef(0);

  const signature = signatureOf(values, primary.id);
  const current = shown && shown.signature === signature && shown.mesh === primary.mesh ? shown.response : null;
  // El fallo es de la malla con que se calculó: se va al repararla y vuelve si la reparación se deshace.
  const ownFailure = failure?.mesh === primary.mesh ? failure : null;
  const open = !primary.stats.isManifold || ownFailure?.code === 'MESH_INVALID';
  const otherFailure = ownFailure && ownFailure.code !== 'MESH_INVALID' ? ownFailure : null;
  const working = stage !== 'idle';
  const blocked = working || Boolean(busyOperation) || primary.locked || invalid.blocked;

  const execute = async (dryRun: boolean) => {
    if (blocked) return;
    // Aplicar va por el bus, que no pregunta: aquí se avisa antes de perder los parámetros.
    if (!dryRun && !(await useKuraStore.getState().confirmParamsLoss({ operation: 'modules.detail.name', ids: [primary.id] }))) return;
    const mine = ++epoch.current;
    setStage(dryRun ? 'calculating' : 'applying');
    setFailure(null);
    const outcome = await runDetailPanel(run, primary.id, values, dryRun);
    if (mine !== epoch.current) return;
    setStage('idle');
    if (!outcome.ok) {
      setShown(null);
      setFailure({ ...(outcome.code ? { code: outcome.code } : {}), message: outcome.message, mesh: primary.mesh });
      return;
    }
    // Tras aplicar, la malla ya es la nueva: el informe queda ligado a ella (deshacer lo retira).
    const mesh = useKuraStore.getState().objects.find((o) => o.id === primary.id)?.mesh ?? primary.mesh;
    setShown({ response: outcome.response, signature, mesh });
  };

  const repair = async () => {
    if (working || busyOperation) return;
    setStage('repairing');
    try {
      const report = await repairObjectMesh(primary.id);
      // Revisada y sin nada que reparar: el motivo ya no ayuda. Si se reparó, queda ligado a la malla de antes; si no se
      // aceptó la reparación o falló, sigue vigente.
      if (report && !report.changed) setFailure(null);
    } finally {
      setStage('idle');
    }
  };

  const id = (name: string) => `${uid}-${name}`;
  const fmt = (n: number) => formatLocaleNumber(language, n, { maxFrac: 3 });

  return (
    <div className="kura-detail-panel" role="group" aria-label={t(language, 'detail.ui.region')} data-testid="detail-panel">
      <p className="kura-detail-notice" data-testid="detail-notice">
        <Check size={14} aria-hidden="true" />
        <span>{t(language, 'detail.notice')}</span>
      </p>

      {FIELDS.map((f) => (
        <div key={f.key} className="kura-detail-field">
          <div className="kura-field-row">
            <label htmlFor={id(f.key)}>{t(language, f.label)}</label>
            <PrecisionNumberInput
              id={id(f.key)}
              strictRange
              style={{ width: 96 }}
              min={RANGES[f.key].min}
              max={RANGES[f.key].max}
              step={f.step}
              precision={f.precision}
              defaultValue={DEFAULTS[f.key]}
              value={values[f.key]}
              onChange={(v) => setValues((cur) => ({ ...cur, [f.key]: v }))}
              onInvalidChange={invalid.track(f.key)}
              describedBy={id(`${f.key}-help`)}
              disabled={working}
              ariaLabel={t(language, f.label)}
            />
          </div>
          <p id={id(`${f.key}-help`)} className="kura-detail-hint">
            {t(language, f.help, { min: fmt(RANGES[f.key].min), max: fmt(RANGES[f.key].max) })}
          </p>
        </div>
      ))}
      {invalid.blocked && (
        <p className="kura-detail-problem" role="alert" data-testid="detail-invalid">
          <AlertTriangle size={14} aria-hidden="true" />
          <span>{t(language, 'detail.ui.invalid')}</span>
        </p>
      )}

      {open && (
        <div className="kura-detail-open" data-testid="detail-open-mesh">
          <p className="kura-detail-problem" role="alert">
            <AlertTriangle size={14} aria-hidden="true" />
            <span>{t(language, repairFailed ? 'repair.leftOpen' : 'detail.ui.meshOpen')}</span>
          </p>
          {!repairFailed && <button
            type="button"
            className="kura-btn kura-btn-sm kura-btn-primary"
            data-testid="detail-repair"
            title={t(language, 'detail.ui.repairTip')}
            disabled={working || Boolean(busyOperation)}
            onClick={() => void repair()}
          >
            <Wrench size={13} aria-hidden="true" />
            <span>{t(language, 'simplify.error.repair')}</span>
          </button>}
          {stage === 'repairing' && <span className="kura-detail-hint" role="status">{t(language, 'simplify.error.repairing')}</span>}
        </div>
      )}

      {otherFailure && (
        <p className="kura-detail-problem" role="alert" data-testid="detail-failure">
          <AlertTriangle size={14} aria-hidden="true" />
          <span>{t(language, 'detail.ui.failed', { message: otherFailure.message })}</span>
        </p>
      )}

      <div className="kura-detail-actions">
        <button
          type="button"
          className="kura-btn kura-btn-sm"
          data-testid="detail-calculate"
          title={t(language, 'detail.ui.calculateTip')}
          disabled={blocked}
          onClick={() => void execute(true)}
        >
          <Calculator size={13} aria-hidden="true" />
          <span>{t(language, 'detail.ui.calculate')}</span>
        </button>
        <button
          type="button"
          className="kura-btn kura-btn-sm kura-btn-primary"
          data-testid="detail-apply"
          title={t(language, 'detail.ui.applyTip')}
          disabled={blocked}
          onClick={() => void execute(false)}
        >
          <Check size={13} aria-hidden="true" />
          <span>{t(language, 'detail.ui.apply')}</span>
        </button>
        {working && stage !== 'repairing' && (
          <span className="kura-detail-hint" role="status" data-testid="detail-working">
            {t(language, stage === 'calculating' ? 'detail.ui.calculating' : 'detail.ui.applying')}
          </span>
        )}
      </div>

      {current && <DetailReportView language={language} response={current} />}
    </div>
  );
};
