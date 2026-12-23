/**
 * @file src/store/offscreenPieces.ts
 * @description Ids de las piezas cuya caja no toca el área libre del visor. Lo publica `OffscreenPiecesTracker` (dentro
 * del Canvas) solo mientras hay un negativo visible o dos piezas elegidas, y lo leen las frases de la resta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { create } from 'zustand';

export const useOffscreenPieces = create<{ ids: ReadonlySet<string> }>(() => ({ ids: new Set<string>() }));

/** Publica el conjunto solo si cambió, para no repintar la interfaz sin motivo. */
export function publishOffscreenPieces(ids: readonly string[]): void {
  const current = useOffscreenPieces.getState().ids;
  if (current.size === ids.length && ids.every((id) => current.has(id))) return;
  useOffscreenPieces.setState({ ids: new Set(ids) });
}
