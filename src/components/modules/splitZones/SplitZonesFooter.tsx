/**
 * @file src/components/modules/splitZones/SplitZonesFooter.tsx
 * @description Botón principal del panel de Dividir cuando rige «Por zonas»: «Cortar por zonas» manda `split_by_zones` al
 * bus con la receta detectada, la cama y las uniones del panel. Queda deshabilitado con su motivo visible mientras no
 * haya zonas detectadas del objeto, haya un bloqueo del informe o esté trabajando; si el corte falla (ciclo, malla que
 * no se puede cortar, malla cambiada) el aviso lo muestra el editor y la escena queda igual.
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
import { useZonesCutReason, ZONES_CUT_REASON_ID } from './useZonesCutReason';

export const SplitZonesFooter: React.FC<SplitFormPanelProps> = ({
  language, targetId, bed, marginMm, connector, execute, blockedReason, invalidBlocked, markConsumed, onClose,
}) => {
  const run = useKuraStore((s) => s.executeCommand);
  const busy = useKuraStore((s) => Boolean(s.busyOperation));
  const phase = useSplitZonesPanel((s) => s.phase);
  const { reason } = useZonesCutReason(language, targetId, blockedReason, { ...bed, marginMm });
  const working = phase !== 'idle';
  const cut = async () => {
    if (!targetId) return;
    markConsumed();
    const response = await cutByZones(run, targetId, { ...bed, marginMm }, connector, execute);
    if (response && !response.dryRun && (response.parts?.length ?? 0) > 0) onClose();
  };
  return (
    <button
      type="button"
      className="kura-btn kura-btn-primary"
      disabled={Boolean(reason) || busy || working || invalidBlocked}
      aria-describedby={reason ? ZONES_CUT_REASON_ID : undefined}
      title={reason ?? t(language, 'zones.executeTip')}
      onClick={() => void cut()}
    >
      <Scissors size={14} aria-hidden="true" />
      <span>{t(language, 'zones.execute')}</span>
    </button>
  );
};
