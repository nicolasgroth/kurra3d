/**
 * @file src/store/hollowDrainNotes.ts
 * @description Avisos del orificio de drenaje de cada malla ahuecada (se corrió de lugar, quedó más arriba, no se hizo,
 * adelgazó una columna o no vacía todo el hueco), para que el panel Ahuecar los siga mostrando cuando el aviso flotante ya se fue. Se recuerdan por
 * malla (no por pieza): al deshacer o cambiar la malla por otra vía dejan de valer solos.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { EngineWarning } from '../engine/engineErrors';
import type { MeshData } from '../types/kura';

const DRAIN_CODES: readonly EngineWarning['code'][] = ['HOLLOW_DRAIN_MOVED', 'HOLLOW_DRAIN_ABOVE', 'HOLLOW_DRAIN_SKIPPED', 'HOLLOW_DRAIN_THINNED', 'HOLLOW_DRAIN_POOLS'];
const NONE: readonly EngineWarning[] = [];
const notes = new WeakMap<MeshData, readonly EngineWarning[]>();

/** Anota en la malla los avisos del ahuecado que hablan de su orificio. */
export function noteHollowDrain(mesh: MeshData | undefined, warnings: readonly EngineWarning[]): void {
  const drain = warnings.filter((w) => DRAIN_CODES.includes(w.code));
  if (mesh && drain.length > 0) notes.set(mesh, drain);
}

/** Avisos del orificio de esta malla; vacío si quedó donde siempre o no se ahuecó. */
export const hollowDrainNotes = (mesh: MeshData): readonly EngineWarning[] => notes.get(mesh) ?? NONE;
