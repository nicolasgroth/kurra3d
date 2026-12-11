/**
 * @file src/project/historyFileFit.ts
 * @description Historial que viaja en el `.kura` y además cabe en el archivo. Primero el recorte habitual (40 pasos o
 * 64 MB, `trimHistoryForFile`); si con él la escena no cabe, descarta más pasos en el mismo orden (los más antiguos del
 * pasado hasta dejar uno, luego los más lejanos del futuro y al final el último del pasado) hasta que
 * `projectFileExcess` diga que cabe, con esa misma cuenta (una sola fuente de verdad). Como se descarta siempre el paso
 * más alejado de la escena, lo que queda cuenta cada vez menos y basta una búsqueda binaria sobre cuántos pasos quedan.
 * Si la escena sola no cabe, el exceso es de la escena: devuelve el recorte habitual y su exceso, como siempre.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { SceneObject } from '../types/kura';
import type { HistoryStep } from '../store/historySteps';
import { trimHistoryForFile } from './historyBudget';
import { projectFileExcess, type ProjectFileExcess } from './projectFileFit';

export interface FileHistoryFit<T extends HistoryStep = HistoryStep> {
  past: T[];
  future: T[];
  /** Pasos descartados porque no cabían en el archivo (aparte de los del recorte habitual de 40 pasos / 64 MB). */
  droppedToFit: number;
  /** Límite que supera la escena con este historial; solo puede no ser null si la escena sola no cabe. */
  excess: ProjectFileExcess | null;
}

/** Los `keep` pasos más recientes, descartando en el orden de `trimHistory` pero hasta poder quedar en cero. */
function keepRecent<T extends HistoryStep>(past: T[], future: T[], keep: number): { past: T[]; future: T[] } {
  let drop = past.length + future.length - keep;
  const fromPast = Math.min(drop, Math.max(past.length - 1, 0));
  drop -= fromPast;
  const fromFuture = Math.min(drop, future.length);
  drop -= fromFuture;
  const lastPast = Math.min(drop, past.length - fromPast);
  return { past: past.slice(fromPast + lastPast), future: future.slice(0, future.length - fromFuture) };
}

/**
 * Historial para el archivo: el recorte habitual y, si no cabe, los pasos más recientes que caben. Si cabe tal cual,
 * devuelve los mismos arreglos que `trimHistoryForFile` (el archivo sale idéntico). `base` permite reutilizar un
 * recorte habitual ya calculado para los mismos `past` y `future`.
 */
export function fitHistoryForFile<T extends HistoryStep>(
  objects: readonly SceneObject[],
  past: T[],
  future: T[],
  base: { past: T[]; future: T[] } = trimHistoryForFile(past, future),
): FileHistoryFit<T> {
  const excess = projectFileExcess(objects, base.past, base.future);
  if (!excess || base.past.length + base.future.length === 0) return { ...base, droppedToFit: 0, excess };
  if (projectFileExcess(objects, [], [])) return { ...base, droppedToFit: 0, excess };
  // Cero pasos cabe y todos no: se busca el máximo que cabe (lo que queda cuenta menos con cada paso descartado).
  const total = base.past.length + base.future.length;
  let fits = 0;
  let over = total;
  while (over - fits > 1) {
    const mid = (fits + over) >> 1;
    const kept = keepRecent(base.past, base.future, mid);
    if (projectFileExcess(objects, kept.past, kept.future)) over = mid;
    else fits = mid;
  }
  return { ...keepRecent(base.past, base.future, fits), droppedToFit: total - fits, excess: null };
}
