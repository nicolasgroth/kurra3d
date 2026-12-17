/**
 * @file src/engine/__tests__/threadDefaultsGeometry.test.ts
 * @description Todo largo que propone `threadDefaults` para los diámetros del diálogo de roscas (presets ISO y límites
 * del campo) y los tres tipos genera una pieza cerrada con el alto y el volumen esperados; y la pareja que enrosca,
 * con los largos que el diálogo le pasa, sigue enroscando (muestra: M3, M8 y M64).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { ISO_THREAD_PRESETS } from '../../components/dialogs/dialogPresets';
import { computeMeshStats } from '../primitives';
import { isMeshClosed } from '../repair/meshTopology';
import { threadDefaults } from '../threadDefaults';
import { isoThreadPairFit } from '../threadPairFit';
import { createMetricThread, hexAcrossFlats, THREAD_MAX_DIAMETER_MM, THREAD_MIN_DIAMETER_MM } from '../threads';
import type { ThreadOptions } from '../../types/kura';
import { expectedPairStatus, threadPairEngagements } from './threadPairDialogCases';

const DIAMETERS = [...new Set([THREAD_MIN_DIAMETER_MM, ...ISO_THREAD_PRESETS.map((p) => p.diameterMm), THREAD_MAX_DIAMETER_MM])];
const KINDS: ThreadOptions['kind'][] = ['bolt', 'nut', 'hole'];

function heightMm(positions: Float32Array): number {
  let lo = Infinity, hi = -Infinity;
  for (let i = 1; i < positions.length; i += 3) {
    lo = Math.min(lo, positions[i]);
    hi = Math.max(hi, positions[i]);
  }
  return hi - lo;
}

describe('largos de threadDefaults: pieza cerrada en todos los diámetros del diálogo', () => {
  for (const kind of KINDS) {
    it(`${kind}: cerrada, alto = largo propuesto y volumen dentro de la envolvente`, async () => {
      for (const d of DIAMETERS) {
        const { lengthMm: L } = threadDefaults(d, kind);
        const mesh = await createMetricThread({ kind, diameterMm: d, lengthMm: L, includeHead: false });
        const label = `${kind} M${d} L=${L}`;
        expect(isMeshClosed(mesh.positions, mesh.indices), label).toBe(true);
        expect(heightMm(mesh.positions), label).toBeCloseTo(L, 2);
        const v = computeMeshStats(mesh).volumeMm3;
        const cylinder = Math.PI * (d / 2) ** 2 * L;
        if (kind === 'nut') {
          const hex = (Math.sqrt(3) / 2) * hexAcrossFlats(d) ** 2 * L;
          // Hexágono con chaflanes menos el agujero roscado: más que el 90 % del hexágono menos el cilindro nominal.
          expect(v, label).toBeGreaterThan(0.9 * hex - cylinder);
          expect(v, label).toBeLessThan(hex);
        } else {
          // Rosca macho (perno) o el macho del agujero: entre el núcleo (~0,6·d) y el cilindro nominal.
          expect(v, label).toBeGreaterThan(cylinder * 0.36);
          expect(v, label).toBeLessThan(cylinder * 1.05);
        }
      }
    }, 240_000);
  }
});

describe('pareja que enrosca con los largos del diálogo', () => {
  // Muestra rápida (límites y M8); el barrido de todos los diámetros está en `threadPairDialogLengths.perf.test.ts`.
  it.each([THREAD_MIN_DIAMETER_MM, 8, THREAD_MAX_DIAMETER_MM])('M%s: perno + tuerca y agujero + perno enroscan', async (d) => {
    for (const { pair, engagedMm } of threadPairEngagements(d)) {
      const report = await isoThreadPairFit({ diameterMm: d, lengthMm: engagedMm }, 3);
      const label = `${pair} M${d} L=${engagedMm}`;
      expect(report.maxInterferenceMm3, label).toBeLessThan(1e-3);
      expect(report.status, label).toBe(expectedPairStatus(d));
    }
  }, 60_000);
});
