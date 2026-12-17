/**
 * @file src/engine/repair/repairChoice.ts
 * @description Elección entre dos reparaciones de la misma malla (con y sin emparejar las caras de las aristas con más
 * de dos caras): gana la que queda cerrada; luego la de menos aristas con más de dos caras; luego la de menos caras
 * degeneradas y duplicadas; y, si la entrada era un sólido confiable (cerrada, sin partes al revés ni sin verificar), la
 * que menos cambia el volumen. En un empate queda la primera. Una reparación que falló pierde contra una que no.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData } from '../../types/kura';
import { signedVolumeMm3 } from '../meshOrientation';
import type { MeshDiagnosis } from './meshDiagnose';
import type { MeshRepairReport } from './meshRepair';

/** Un intento de reparación: su resultado, o `null` si lanzó (`error`). */
export interface RepairAttempt {
  result: { mesh: MeshData; report: MeshRepairReport } | null;
  error: unknown;
}

/** Sólido confiable: cerrado, sin partes al revés ni sin verificar (su volumen se puede comparar). */
export function isReliableSolid(d: Pick<MeshDiagnosis, 'closed' | 'invertedShells' | 'unverifiedShells'>): boolean {
  return d.closed && d.invertedShells === 0 && d.unverifiedShells === 0;
}

/** Volumen de `mesh` si su diagnóstico `d` es de un sólido confiable; si no, `null` (su volumen no significa nada). */
export function reliableVolumeMm3(d: Parameters<typeof isReliableSolid>[0], mesh: Pick<MeshData, 'positions' | 'indices'>): number | null {
  return isReliableSolid(d) ? signedVolumeMm3(mesh) : null;
}

/** La reparación quedó cerrada, sin aristas con más de dos caras y limpia: no hay nada que mejorar. */
export function isPerfect(result: RepairAttempt['result']): boolean {
  const a = result?.report.after;
  return Boolean(a && a.closed && a.nonManifoldEdges === 0 && a.clean);
}

/**
 * Lo único imperfecto del resultado son agujeros que no se cerraron por superar `maxHoleMm` (sin caras degeneradas ni
 * duplicadas, sin aristas de más de dos caras ni mal orientadas, sin partes al revés ni sin verificar): otra soldadura no
 * tiene nada que ganar ahí.
 */
export function onlyOversizedHolesLeft(result: RepairAttempt['result'], maxHoleMm: number): boolean {
  if (!result) return false;
  const a = result.report.after;
  const holes = result.report.unfilledHoles;
  return (
    holes.length > 0 &&
    holes.every((h) => h.sizeMm > maxHoleMm) &&
    a.holeCount === holes.length &&
    a.nonManifoldEdges === 0 &&
    a.misorientedEdges === 0 &&
    a.degenerateFaces === 0 &&
    a.duplicateFaces === 0 &&
    a.invertedShells === 0 &&
    a.unverifiedShells === 0
  );
}

/**
 * El mejor de los dos intentos (ver cabecera); `first` gana los empates. `inputVolumeMm3`: el de `reliableVolumeMm3`
 * sobre la entrada (`null` si no era un sólido confiable: entonces el volumen no desempata).
 */
export function chooseRepair<T extends RepairAttempt>(first: T, second: T, inputVolumeMm3: number | null): T {
  if (!first.result) return second.result ? second : first;
  if (!second.result) return first;
  const a = first.result.report.after;
  const b = second.result.report.after;
  if (a.closed !== b.closed) return a.closed ? first : second;
  if (a.nonManifoldEdges !== b.nonManifoldEdges) return a.nonManifoldEdges < b.nonManifoldEdges ? first : second;
  const faults = (d: typeof a) => d.degenerateFaces + d.duplicateFaces;
  if (faults(a) !== faults(b)) return faults(a) < faults(b) ? first : second;
  if (inputVolumeMm3 !== null) {
    const dA = Math.abs(signedVolumeMm3(first.result.mesh) - inputVolumeMm3);
    const dB = Math.abs(signedVolumeMm3(second.result.mesh) - inputVolumeMm3);
    if (dB < dA) return second;
  }
  return first;
}
