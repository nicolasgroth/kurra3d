/**
 * @file src/store/pieceExportPreview.ts
 * @description Cuántas piezas saldrían como un objeto con sus partes al exportar un 3MF con esta petición (lote
 * feat/exportar-piezas-3mf). El diálogo muestra la casilla «Exportar cada pieza como un objeto con sus partes» solo si
 * hay al menos una. Recorre los mismos caminos que `exportModel` (alcance, selección, placas, un archivo por pieza o por
 * placa, escena completa) y aplica la misma regla del escritor (`piecePartGroups` de `engine/io/threeMfPieces.ts`); no
 * escribe nada.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { isReference } from '../core/scene/objectRole';
import { planPlateExport } from '../core/scene/plateExport';
import { exportedPieceGroups, piecePartGroups } from '../engine/io/threeMfPieces';
import type { SceneGroup, SceneObject } from '../types/kura';
import type { ScenePlate } from '../types/plates';
import { selectExportTargets } from './exportTargets';
import type { ExportRequest } from './modelIoActions';
import { onlyPlate, singleFilePlan } from './plateExportFlow';
import { printPosedObjects } from './sceneLayout';
import { hasSplitParts, printLayoutTargets } from './splitExport';

/** Estado que mira la vista previa (el mismo que usa `exportModel`). */
export interface PieceExportState {
  objects: SceneObject[];
  selectedIds: string[];
  groups?: SceneGroup[];
  plates?: ScenePlate[];
  layout?: import('../types/plates').SceneLayout;
  printerProfile: { bedWidthMm?: number };
  customBedDimensions?: { width: number } | null;
}

/** Piezas de dos o más partes que irían como un objeto en el 3MF de `request` (0 si no es 3MF o no hay ninguna). */
export function piecesInExport(state: PieceExportState, request: Omit<ExportRequest, 'fileName' | 'piecesAsObjects'>): number {
  if (request.format !== '3mf') return 0;
  const plates = state.plates ?? [];
  const inScope = selectExportTargets(printPosedObjects(state), state.selectedIds, request.scope === 'selection').targets;
  const scoped = request.plateId ? onlyPlate(inScope, plates, request.plateId) : inScope;
  if (scoped.length === 0) return 0;
  const splitMode = hasSplitParts(scoped) ? request.splitMode : request.perObject ? 'perPiece' : undefined;
  // Un archivo por pieza (o por objeto de un grupo): cada pieza vinculada va en su archivo, sin placas.
  if (splitMode === 'perPiece') return piecePartGroups(scoped).length;
  if (splitMode === 'printLayout') {
    const bedWidth = state.customBedDimensions?.width ?? state.printerProfile.bedWidthMm ?? 256;
    return exportedPieceGroups(printLayoutTargets(scoped, bedWidth)).length;
  }
  const byPlate = planPlateExport(scoped, plates);
  // Un 3MF por placa: cada archivo con lo de su placa.
  if (byPlate.buckets.length >= 2 && request.plateMode === 'perPlate') {
    return byPlate.buckets.reduce((n, b) => n + exportedPieceGroups(b.objects).length, 0);
  }
  const fullScene = request.scope === 'scene' && !request.plateId;
  const single = singleFilePlan(scoped, plates, fullScene ? printPosedObjects(state).filter((o) => !isReference(o)) : undefined);
  return exportedPieceGroups(single.targets, { groups: fullScene ? state.groups ?? [] : undefined, plateLayout: single.plateLayout }).length;
}
