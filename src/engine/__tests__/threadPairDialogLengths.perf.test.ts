/**
 * @file src/engine/__tests__/threadPairDialogLengths.perf.test.ts
 * @description Barrido completo de la pareja que enrosca con los largos iniciales del diálogo de roscas en todos sus
 * diámetros (presets ISO y límites del campo): sin interferencia y con el estado esperado. Tarda unos 40 s, por eso
 * va con `npm run test:perf` y no en `npm test` (allí corre una muestra en `threadDefaultsGeometry.test.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { ISO_THREAD_PRESETS } from '../../components/dialogs/dialogPresets';
import { isoThreadPairFit } from '../threadPairFit';
import { THREAD_MAX_DIAMETER_MM, THREAD_MIN_DIAMETER_MM } from '../threads';
import { expectedPairStatus, threadPairEngagements } from './threadPairDialogCases';

const DIAMETERS = [...new Set([THREAD_MIN_DIAMETER_MM, ...ISO_THREAD_PRESETS.map((p) => p.diameterMm), THREAD_MAX_DIAMETER_MM])];

describe('pareja que enrosca: todos los diámetros del diálogo', () => {
  it('perno + tuerca y agujero + perno enroscan con los largos iniciales, en menos de 120 s', async () => {
    const t0 = performance.now();
    for (const d of DIAMETERS) {
      for (const { pair, engagedMm } of threadPairEngagements(d)) {
        const report = await isoThreadPairFit({ diameterMm: d, lengthMm: engagedMm }, 3);
        const label = `${pair} M${d} L=${engagedMm}`;
        expect(report.maxInterferenceMm3, label).toBeLessThan(1e-3);
        expect(report.status, label).toBe(expectedPairStatus(d));
      }
    }
    expect(performance.now() - t0).toBeLessThan(120_000);
  }, 240_000);
});
