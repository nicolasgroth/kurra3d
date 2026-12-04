/**
 * @file src/components/modules/splitZones/useZonesCutReason.ts
 * @description Por qué «Cortar por zonas» no se puede usar ahora (sin objeto o bloqueado, aún sin detectar, o un
 * bloqueo del informe: malla con bordes abiertos, zonas en ciclo, una sola zona), con el resultado de la detección del
 * objeto del panel. Lo leen el editor (que muestra el motivo) y el pie (que deshabilita el botón).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { t } from '../../../i18n';
import { useSplitZonesSession, type SplitZonesResultState } from '../../../store/modules/splitZones/splitZonesSession';
import type { LanguageCode } from '../../../types/kura';
import { cutBlockedText } from './zoneDisplay';

export const ZONES_CUT_REASON_ID = 'kura-zones-cut-reason';

export function useZonesCutReason(language: LanguageCode, targetId: string | null, blockedReason: string | null): {
  result: SplitZonesResultState | null;
  reason: string | null;
} {
  const session = useSplitZonesSession((s) => s.result);
  const result = session && session.objectId === targetId ? session : null;
  const reason = blockedReason ?? (result ? cutBlockedText(language, result.report) : t(language, 'zones.reason.detectFirst'));
  return { result, reason };
}
