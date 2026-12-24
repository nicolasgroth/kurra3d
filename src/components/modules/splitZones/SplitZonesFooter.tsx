/**
 * @file src/components/modules/splitZones/SplitZonesFooter.tsx
 * @description Botón principal del panel de Dividir cuando rige «Por zonas»: «Cortar por zonas» manda `split_by_zones` al
 * bus con la receta detectada, la cama y las uniones del panel. Queda deshabilitado con su motivo visible (el de
 * `aria-describedby`) mientras no haya objeto o esté bloqueado, no haya zonas detectadas, haya un bloqueo del informe o
 * esté trabajando; junto al botón avisa cuántas zonas dicen «No cabe» (se puede cortar igual); si el corte falla (ciclo, malla que
 * no se puede cortar, malla cambiada) el aviso lo muestra el editor y la escena queda igual. Si el motor pregunta por piezas que siguen abiertas, el panel no
 * cierra y el editor muestra la pregunta («Cortar igual» / «No cortar»).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import React from 'react';
import { Scissors } from 'lucide-react';
import { t } from '../../../i18n';
import { cutByZones, useSplitZonesPanel } from '../../../store/modules/splitZones/splitZonesPanel';
import { useKuraStore } from '../../../store/useKuraStore';
import type { SplitFormPanelProps } from '../splitForms';
import { useZonesCutReason } from './useZonesCutReason';

export const SplitZonesFooter: React.FC<SplitFormPanelProps> = ({
  language, targetId, bed, marginMm, connector, execute, blockedReason, reasonId: hostReasonId, invalidBlocked, markConsumed, onClose,
}) => {
  const run = useKuraStore((s) => s.executeCommand);
  const busy = useKuraStore((s) => Boolean(s.busyOperation));
  const phase = useSplitZonesPanel((s) => s.phase);
  const { reason, reasonId, oversized } = useZonesCutReason(language, targetId, blockedReason, { ...bed, marginMm }, hostReasonId);
  const working = phase !== 'idle';
  const cut = async () => {
    if (!targetId) return;
    // El corte va por el bus, que no pregunta: si la pieza pierde sus parámetros, el panel lo consulta antes de aplicarlo.
    const { asksParamsLoss, confirmParamsLoss } = useKuraStore.getState();
    const loss = { operation: 'zones.execute', ids: [targetId] } as const;
    const confirmLoss = async () => {
      const ok = await confirmParamsLoss(loss);
      if (ok) markConsumed();
      return ok;
    };
    const asks = asksParamsLoss(loss);
    if (!asks) markConsumed();
    const response = await cutByZones(run, targetId, { ...bed, marginMm }, connector, execute, asks ? { confirmLoss } : {});
    if (response && !response.dryRun && response.applied !== false && (response.parts?.length ?? 0) > 0) onClose();
  };
  return (
    <>
      {oversized > 0 && !reason && (
        <small className="kura-cut-hint kura-zones-footnote" role="status" data-testid="zones-oversized-note">
          {t(language, 'zones.footer.oversized', { count: oversized })}
        </small>
      )}
      <button
        type="button"
        className="kura-btn kura-btn-primary"
        disabled={Boolean(reason) || busy || working || invalidBlocked}
        aria-describedby={reason ? reasonId : undefined}
        title={reason ?? t(language, 'zones.executeTip')}
        onClick={() => void cut()}
      >
        <Scissors size={14} aria-hidden="true" />
        <span>{t(language, 'zones.execute')}</span>
      </button>
    </>
  );
};
