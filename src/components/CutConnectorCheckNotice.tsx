/**
 * @file src/components/CutConnectorCheckNotice.tsx
 * @description Estado de la comprobación de conectores en el panel de Corte por plano: calculando, el motivo por el que no se
 * puede cortar o que se canceló, siempre con la salida a mano. Si la malla está abierta ofrece «Reparar malla» (al cambiar
 * la malla la comprobación se repite sola; si el usuario no acepta la reparación, queda el motivo), salvo que ya se haya
 * probado sin lograr cerrarla; con otro fallo, o tras cancelar, «Comprobar de nuevo». Si los conectores caben pero alguna zona
 * del corte quedará sin conector, dice antes de cortar si es porque no cabe o porque no alcanza la cantidad pedida.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React, { useState } from 'react';
import { RefreshCw, Wrench } from 'lucide-react';
import { OPERATION_RANGES } from '../engine/operationLimits';
import { t } from '../i18n';
import { useKuraStore } from '../store/useKuraStore';
import { failedByOpenMesh } from './planeCutReason';
import type { ConnectorCheckState } from './useCutConnectorCheck';

interface Props {
  state: ConnectorCheckState;
  /** Motivo por el que no se puede cortar, si lo hay. */
  reason: string | null;
  reasonId: string;
  objectId: string | null;
  /** «Reparar malla» ya se probó con esta malla y quedó abierta: el motivo lo dice y no se ofrece otra vez. */
  repairFailed: boolean;
  onRetry: () => void;
}

export const CutConnectorCheckNotice: React.FC<Props> = ({ state, reason, reasonId, objectId, repairFailed, onRetry }) => {
  const language = useKuraStore((s) => s.language);
  if (state.status === 'checking') {
    return <div role="status" className="kura-cut-hint">{t(language, 'dialog.cut.checking')}</div>;
  }
  if (state.status === 'fits') {
    const { zones, count } = state;
    const unfilled = zones?.unfilled ?? 0;
    if (!zones || (zones.skipped === 0 && unfilled === 0)) return null;
    return (
      <div role="status" className="kura-cut-hint">
        {zones.skipped > 0 && <div data-testid="cut-check-zones">{t(language, 'dialog.cut.check.zones', { ...zones })}</div>}
        {unfilled > 0 && (
          <div data-testid="cut-check-zones-unfilled">
            {t(language, 'dialog.cut.check.zonesUnfilled', { ...zones, count })}
            {count < OPERATION_RANGES.cut.connectorCount.max && ` ${t(language, 'dialog.cut.check.zonesRaise')}`}
          </div>
        )}
      </div>
    );
  }
  const cancelled = state.status === 'cancelled';
  if (!cancelled && !reason) return null;
  return (
    <div className="kura-cut-reason">
      {cancelled ? (
        <div role="status" data-testid="cut-check-cancelled">{t(language, 'dialog.cut.check.cancelled')}</div>
      ) : (
        <div id={reasonId} role="alert" data-testid="cut-check-reason">{reason}</div>
      )}
      {failedByOpenMesh(state) && objectId ? (
        !repairFailed && <RepairMeshAction objectId={objectId} />
      ) : (cancelled || state.status === 'failed') && (
        <div className="kura-cut-reason-actions">
          <button type="button" className="kura-btn kura-btn-sm" data-testid="cut-check-again" onClick={onRetry}>
            <RefreshCw size={13} aria-hidden="true" />
            <span>{t(language, 'dialog.cut.check.again')}</span>
          </button>
        </div>
      )}
    </div>
  );
};

/** «Reparar malla» junto al motivo que la pide, en el panel del Corte por plano. */
export const RepairMeshAction: React.FC<{ objectId: string }> = ({ objectId }) => {
  const language = useKuraStore((s) => s.language);
  const busy = useKuraStore((s) => Boolean(s.busyOperation));
  const repairObjectMesh = useKuraStore((s) => s.repairObjectMesh);
  const [asked, setAsked] = useState(false);
  // Mientras se pregunta por los parámetros de la pieza todavía no se repara nada.
  const repairing = asked && busy;

  const repair = async () => {
    if (asked || busy) return;
    setAsked(true);
    try {
      await repairObjectMesh(objectId);
    } finally {
      setAsked(false);
    }
  };

  return (
    <div className="kura-cut-reason-actions">
      <button
        type="button"
        className="kura-btn kura-btn-sm kura-btn-primary"
        data-testid="cut-check-repair"
        title={t(language, 'dialog.cut.check.repairTip')}
        disabled={busy && !asked}
        aria-disabled={asked || undefined}
        onClick={() => void repair()}
      >
        <Wrench size={13} aria-hidden="true" />
        <span>{t(language, 'simplify.error.repair')}</span>
      </button>
      {repairing && <span className="kura-cut-hint" role="status" data-testid="cut-check-repairing">{t(language, 'simplify.error.repairing')}</span>}
    </div>
  );
};
