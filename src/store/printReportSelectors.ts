/**
 * @file src/store/printReportSelectors.ts
 * @description Vigencia del informe de imprimibilidad: vale mientras la pieza sea la que se midió. Se compara lo que el
 * informe mide (malla, medidas, material y pose de impresión), no el objeto: deshacer lo copia y crear una placa le anota
 * la suya, sin cambiar la pieza. Editarla, girarla o moverla sí lo oculta. La capa de voladizos solo se dibuja mientras
 * esa pieza está seleccionada. Cambiar la cama (de la placa o la impresora) no toca la pieza: el informe sigue a la
 * vista, marcado como desactualizado (`isPrintReportOutdated`).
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

/** Holgura (mm, radianes) para dar por igual una pose: solo ruido de sumar y restar el origen de la placa. */
const SAME_POSE = 1e-6;

const sameNumbers = (a: readonly number[], b: readonly number[]) => a.every((v, i) => Math.abs(v - b[i]) <= SAME_POSE);

const sameOffset = (a: PrintabilityPlacement, b: PrintabilityPlacement) => sameNumbers(a.offset, b.offset);

const sameBed = (a: MeasuredBed, b: MeasuredBed) =>
  a.profileId === b.profileId && a.name === b.name && a.widthMm === b.widthMm && a.depthMm === b.depthMm && a.heightMm === b.heightMm;

/** Lo que el informe mide de la pieza, sin su pose. */
const samePiece = (a: SceneObject, b: SceneObject) =>
  a.mesh === b.mesh && a.role === b.role && a.materialPreset === b.materialPreset && sameNumbers(a.scale, b.scale)
  && a.metadata?.split?.print.plate === b.metadata?.split?.print.plate;

/**
 * La pieza sigue donde se midió: no se movió, o se trasladó junto con su placa (cambiar una cama puede recolocar las
 * placas) y está en el mismo lugar de su cama. En los dos casos, a la misma altura y con el mismo giro.
 */
function samePlace(state: ReportState, before: SceneObject, after: SceneObject): boolean {
  if (!state.printReportPlacement) return false;
  const now = printabilityPlacement(state, after);
  return sameNumbers(state.printReportPlacement.pose, now.pose)
    && (sameNumbers(before.position, after.position) || sameOffset(state.printReportPlacement, now));
}

/** Informe vigente para `objectId`, o null si no hay o quedó desactualizado. */
export function currentPrintReport(state: ReportState, objectId: string): PrintabilityReport | null {
  const report = state.activePrintReport;
  if (!report || report.objectId !== objectId || !state.printReportSource) return null;
  const obj = state.objects.find((o) => o.id === objectId);
  if (!obj) return null;
  const source = state.printReportSource;
  return obj === source || (samePiece(source, obj) && samePlace(state, source, obj)) ? report : null;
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
