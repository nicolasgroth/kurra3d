/**
 * @file src/components/modules/splitZones/useZonesCutReason.ts
 * @description Por qué «Cortar por zonas» no se puede usar ahora (sin objeto o bloqueado, aún sin detectar, cama
 * cambiada y «Cabe» sin recalcular, o un bloqueo del informe: malla con bordes abiertos, zonas en ciclo, una sola zona),
 * o la pregunta por piezas abiertas a la vista, que se responde con «Cortar igual» o «No cortar»), con el resultado del
 * propio panel para el objeto del panel. Lo leen el editor (que muestra el motivo) y el pie (que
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

/**
 * El motivo y dónde se lee: el del panel anfitrión (sin objeto, bloqueado) lo muestra él con `hostReasonId`; los de las
 * zonas los muestra el editor con `ZONES_CUT_REASON_ID`. `reasonId` es el del texto que está a la vista, para el
 * `aria-describedby` del botón.
 */
export function useZonesCutReason(language: LanguageCode, targetId: string | null, blockedReason: string | null, bed: ZonesBedArgs, hostReasonId: string): {
  result: ZonesDetected | null;
  reason: string | null;
  reasonId: string;
  /** Cuántas zonas dicen «No cabe» (aviso junto al botón: se puede cortar igual). */
  oversized: number;
} {
  const detected = useSplitZonesPanel((s) => s.result);
  const failedBed = useSplitZonesPanel((s) => s.recalcFailedBed);
  const askingOpenPieces = useSplitZonesPanel((s) => s.openPieces !== null);
  const result = detected && detected.objectId === targetId ? detected : null;
  const bedKey = bedKeyOf(bed);
  const reason = blockedReason
    ?? (!result ? t(language, 'zones.reason.detectFirst')
      : result.bedKey !== bedKey ? t(language, failedBed === bedKey ? 'zones.reason.recalcFailed' : 'zones.reason.recalculating')
      : askingOpenPieces ? t(language, 'zones.reason.answerOpenPieces')
      : cutBlockedText(language, result.report));
  const oversized = result ? result.report.zones.filter((z) => z.fits === false).length : 0;
  return { result, reason, reasonId: blockedReason ? hostReasonId : ZONES_CUT_REASON_ID, oversized };
}
