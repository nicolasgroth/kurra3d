/**
 * @file src/engine/__tests__/threadPairDialogCases.ts
 * @description Casos de la pareja que enrosca tal como la arma el diálogo de roscas con sus largos iniciales
 * (`createThreadPair`): perno + tuerca enrosca el alto de la tuerca; agujero + perno, el largo del diálogo con el tipo
 * por defecto (perno, 2,5·d). Y el estado esperado de la comprobación de enroscado por diámetro.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ScrewFitReport } from '../screwFit';
import { threadDefaults } from '../threadDefaults';

export function threadPairEngagements(diameterMm: number): Array<{ pair: 'bolt-nut' | 'hole-bolt'; engagedMm: number }> {
  const bolt = threadDefaults(diameterMm, 'bolt').lengthMm;
  const nut = threadDefaults(diameterMm, 'nut').lengthMm;
  return [
    { pair: 'bolt-nut', engagedMm: Math.min(bolt, nut) },
    { pair: 'hole-bolt', engagedMm: bolt },
  ];
}

/**
 * M3 queda «justa» (holgura mínima 0,075 mm, sin interferencia) con cualquier largo, medido el 17-dic-2026 con 2,4,
 * 4 y 7,5 mm: depende de la holgura por defecto, no del largo. El resto, «ok».
 */
export function expectedPairStatus(diameterMm: number): ScrewFitReport['status'] {
  return diameterMm === 3 ? 'tight' : 'ok';
}
