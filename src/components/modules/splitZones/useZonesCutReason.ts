/**
 * @file src/components/modules/splitZones/useZonesCutReason.ts
 * @description Por qué «Cortar por zonas» no se puede usar ahora (sin objeto o bloqueado, aún sin detectar, cama
 * cambiada y «Cabe» sin recalcular, o un bloqueo del informe: malla con bordes abiertos, zonas en ciclo, una sola zona),
 * con el resultado del propio panel para el objeto del panel. Lo leen el editor (que muestra el motivo) y el pie (que
 * deshabilita el botón).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { t } from '../../../i18n';
import { bedKeyOf, useSplitZonesPanel, type ZonesBedArgs, type ZonesDetected } from '../../../store/modules/splitZones/splitZonesPanel';
import type { LanguageCode } from '../../../types/kura';
import { cutBlockedText } from './zoneDisplay';

export const ZONES_CUT_REASON_ID = 'kura-zones-cut-reason';

export function useZonesCutReason(language: LanguageCode, targetId: string | null, blockedReason: string | null, bed: ZonesBedArgs): {
  result: ZonesDetected | null;
  reason: string | null;
} {
  const detected = useSplitZonesPanel((s) => s.result);
  const result = detected && detected.objectId === targetId ? detected : null;
  const reason = blockedReason
    ?? (!result ? t(language, 'zones.reason.detectFirst')
      : result.bedKey !== bedKeyOf(bed) ? t(language, 'zones.reason.recalculating')
      : cutBlockedText(language, result.report));
  return { result, reason };
}
