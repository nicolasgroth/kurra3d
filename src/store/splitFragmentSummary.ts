/**
 * @file src/store/splitFragmentSummary.ts
 * @description Avisos de Dividir para imprimir: las partes sueltas que no se pudieron fusionar con una pieza vecina
 * (`SPLIT_FRAGMENT_KEPT`, uno por parte) se juntan en un solo mensaje con la cuenta. Con una sola queda el aviso del motor,
 * que nombra la pieza. El Command Bus y el MCP siguen recibiendo el detalle por parte.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { EngineWarning } from '../engine';

/** Separa los avisos de partes sueltas del resto; `count` es 0 si hay menos de dos (no hay nada que juntar). */
export function collapseFragmentWarnings(warnings: readonly EngineWarning[]): { rest: EngineWarning[]; count: number } {
  const count = warnings.filter((w) => w.code === 'SPLIT_FRAGMENT_KEPT').length;
  if (count < 2) return { rest: [...warnings], count: 0 };
  return { rest: warnings.filter((w) => w.code !== 'SPLIT_FRAGMENT_KEPT'), count };
}
