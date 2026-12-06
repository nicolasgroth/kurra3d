/**
 * @file src/store/modules/detail/detailPanel.ts
 * @description Lo que el panel básico de «Detallar» (lote 2) necesita del store: correr `detail_mesh` por el Command Bus
 * (el mismo camino que el comando y la herramienta MCP, sin duplicar su lógica) con los tres campos del panel y
 * devolver la respuesta o el fallo ya clasificado. Con `dryRun` es el informe sin tocar la escena; sin él, el comando
 * reemplaza la malla en un solo paso de historial. `run` es el `executeCommand` del store.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { DetailMeshResponse } from '../../../core/bus/detailSchema';
import type { KuraCommandResponse } from '../../../types/kura';
import type { BusCommandRequest } from '../moduleBehaviorTypes';

/** Los tres campos del panel (mm, grados y triángulos). */
export interface DetailPanelValues {
  toleranceMm: number;
  sharpAngleDeg: number;
  maxTriangles: number;
}

export type DetailPanelRun = (req: BusCommandRequest, source?: 'ui') => Promise<KuraCommandResponse & { errorCode?: string }>;

export type DetailPanelOutcome =
  | { ok: true; response: DetailMeshResponse }
  | { ok: false; code?: string; message: string };

let seq = 0;

/** Corre `detail_mesh` sobre el objeto: `dryRun` = solo el informe. */
export async function runDetailPanel(
  run: DetailPanelRun, objectId: string, values: DetailPanelValues, dryRun: boolean,
): Promise<DetailPanelOutcome> {
  const res = await run({
    id: `ui_detail_${dryRun ? 'preview' : 'apply'}_${Date.now()}_${seq++}`,
    command: 'detail_mesh',
    params: { objectId, ...values, ...(dryRun ? { dryRun: true } : {}) },
  }, 'ui');
  if (!res.ok) return { ok: false, ...(res.errorCode ? { code: res.errorCode } : {}), message: res.error ?? '' };
  return { ok: true, response: res.result as DetailMeshResponse };
}
