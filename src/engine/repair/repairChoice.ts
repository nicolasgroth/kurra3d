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

/** La reparación quedó cerrada, sin aristas con más de dos caras y limpia: no hay nada que mejorar. */
export function isPerfect(result: RepairAttempt['result']): boolean {
  const a = result?.report.after;
  return Boolean(a && a.closed && a.nonManifoldEdges === 0 && a.clean);
}

/** El mejor de los dos intentos (ver cabecera); `first` gana los empates. */
export function chooseRepair<T extends RepairAttempt>(first: T, second: T, before: MeshDiagnosis, input: MeshData): T {
  if (!first.result) return second.result ? second : first;
  if (!second.result) return first;
  const a = first.result.report.after;
  const b = second.result.report.after;
  if (a.closed !== b.closed) return a.closed ? first : second;
  if (a.nonManifoldEdges !== b.nonManifoldEdges) return a.nonManifoldEdges < b.nonManifoldEdges ? first : second;
  const faults = (d: typeof a) => d.degenerateFaces + d.duplicateFaces;
  if (faults(a) !== faults(b)) return faults(a) < faults(b) ? first : second;
  if (before.closed && before.invertedShells === 0 && before.unverifiedShells === 0) {
    const v0 = signedVolumeMm3(input);
    const dA = Math.abs(signedVolumeMm3(first.result.mesh) - v0);
    const dB = Math.abs(signedVolumeMm3(second.result.mesh) - v0);
    if (dB < dA) return second;
  }
  return first;
}
