/**
 * @file src/store/printReportSelectors.ts
 * @description Vigencia del informe de imprimibilidad: solo vale para el objeto exacto analizado
 * (cualquier edición, transformación o deshacer crea un objeto nuevo y lo invalida) y la capa de
 * voladizos solo se dibuja mientras esa pieza está seleccionada. Cambiar la cama (de la placa o la impresora) no toca la
 * pieza: el informe sigue a la vista, marcado como desactualizado (`isPrintReportOutdated`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { KuraStoreState as KuraState } from './storeTypes';
import type { MeasuredBed, PrintabilityReport, SceneObject } from '../types/kura';
import { printabilityPlacement, type PrintabilityPlacement } from './printabilityTarget';

type ReportState = Pick<
  KuraState,
  'activePrintReport' | 'printReportSource' | 'printReportPlacement' | 'objects' | 'plates' | 'activePlateId' | 'layout' | 'printerProfile' | 'customBedDimensions'
>;

/** Holgura (mm) para dar por igual una posición: solo ruido de sumar y restar el origen de la placa. */
const SAME_PLACE_MM = 1e-6;

const sameOffset = (a: PrintabilityPlacement, b: PrintabilityPlacement) => a.offset.every((v, i) => Math.abs(v - b.offset[i]) <= SAME_PLACE_MM);

const sameBed = (a: MeasuredBed, b: MeasuredBed) =>
  a.profileId === b.profileId && a.name === b.name && a.widthMm === b.widthMm && a.depthMm === b.depthMm && a.heightMm === b.heightMm;

/**
 * La pieza analizada, trasladada junto con su placa (cambiar una cama puede recolocar las placas): todo igual salvo la
 * pose, y en el mismo lugar de su cama.
 */
function movedWithItsPlate(state: ReportState, before: SceneObject, after: SceneObject): boolean {
  if (!state.printReportPlacement) return false;
  const keys = new Set([...Object.keys(before), ...Object.keys(after)] as Array<keyof SceneObject>);
  for (const key of keys) if (key !== 'position' && key !== 'restPose' && before[key] !== after[key]) return false;
  if (before.position[1] !== after.position[1]) return false;
  return sameOffset(state.printReportPlacement, printabilityPlacement(state, after));
}

/** Informe vigente para `objectId`, o null si no hay o quedó desactualizado. */
export function currentPrintReport(state: ReportState, objectId: string): PrintabilityReport | null {
  const report = state.activePrintReport;
  if (!report || report.objectId !== objectId || !state.printReportSource) return null;
  const obj = state.objects.find((o) => o.id === objectId);
  if (!obj) return null;
  return obj === state.printReportSource || movedWithItsPlate(state, state.printReportSource, obj) ? report : null;
}

/** El informe vigente se midió contra otra cama, o en otro lugar de ella, que los de ahora: hay que volver a revisar. */
export function isPrintReportOutdated(state: ReportState, objectId: string): boolean {
  const measured = state.printReportPlacement;
  const obj = state.objects.find((o) => o.id === objectId);
  if (!measured || !obj || !currentPrintReport(state, objectId)) return false;
  const now = printabilityPlacement(state, obj);
  return !sameBed(measured.bed, now.bed) || !sameOffset(measured, now);
}

/** Caras en voladizo a resaltar en el visor para `objectId` (vacío si no corresponde). */
export function overhangFacesFor(
  state: ReportState & Pick<KuraState, 'showOverhangs' | 'selectedIds'>,
  objectId: string,
): number[] | null {
  if (!state.showOverhangs || !state.selectedIds.includes(objectId)) return null;
  return currentPrintReport(state, objectId)?.overhangFaceIndices ?? null;
}
