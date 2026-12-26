/**
 * @file src/engine/__tests__/threadGrip.test.ts
 * @description Agarre de una rosca según su holgura: el límite, los casos que se avisan, la holgura que se recomienda, la
 * tuerca que sale perforada (contra la malla real) y la comprobación de la pareja.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { TOAST_SUMMARY_MAX } from '../../store/toastSummary';
import { localizeEngineWarning } from '../engineErrors';
import { initManifoldEngine, meshDataToManifold } from '../manifoldKernel';
import { OPERATION_RANGES } from '../operationLimits';
import { hasPrintableClearance, isLooseThread, maxGrippingClearanceMm, THREAD_MIN_GRIP, threadGrip, threadWarnings } from '../threadGrip';
import { isoThreadPairFit } from '../threadPairFit';
import { createMetricThread, defaultThreadClearance, ISO_COARSE_THREADS, resolveThreadOptions, type ThreadRequest } from '../threads';

const nut = (diameterMm: number, clearanceMm?: number): ThreadRequest => ({ kind: 'nut', diameterMm, lengthMm: diameterMm * 0.8, clearanceMm });
const spec = (diameterMm: number, clearanceMm?: number) => resolveThreadOptions(nut(diameterMm, clearanceMm));

describe('límite de agarre de una rosca', () => {
  it('es un tercio del engrane básico, y las holguras por defecto quedan muy por encima', () => {
    expect(THREAD_MIN_GRIP).toBeCloseTo(1 / 3, 9);
    for (const { diameterMm } of ISO_COARSE_THREADS) {
      expect(threadGrip(spec(diameterMm)), `M${diameterMm}`).toBeGreaterThan(0.75);
      expect(threadWarnings(nut(diameterMm))).toEqual([]);
    }
  });

  it('M8: con 0,7 mm no se avisa; con 0,71 sí', () => {
    expect(isLooseThread(spec(8, 0.7))).toBe(false);
    expect(isLooseThread(spec(8, 0.71))).toBe(true);
  });

  it.each([[3, 1.3], [3, 1.5], [4, 1.5], [5, 1.5], [8, 1], [8, 1.5]])('tuerca M%i con %f mm: se avisa con código', (d, clearance) => {
    const [warning, ...rest] = threadWarnings(nut(d, clearance));
    expect(rest).toEqual([]);
    expect(warning.code).toBe('THREAD_LOW_GRIP');
    expect(warning.params).toMatchObject({ clearanceMm: clearance, percent: 0 });
  });

  it('la holgura recomendada agarra, y una centésima más ya no', () => {
    for (const { diameterMm } of ISO_COARSE_THREADS.filter((r) => threadWarnings(nut(r.diameterMm, 1.5)).length > 0)) {
      const max = maxGrippingClearanceMm(spec(diameterMm, 1.5));
      expect(max, `M${diameterMm}`).toBeGreaterThan(defaultThreadClearance(spec(diameterMm).pitchMm));
      expect(threadWarnings(nut(diameterMm, max))).toEqual([]);
      expect(threadWarnings(nut(diameterMm, max + 0.01))).toHaveLength(1);
    }
  });

  it('el agujero se avisa igual que la tuerca, pero sin hablar de perforarla; el perno no lleva holgura', () => {
    expect(threadWarnings({ ...nut(3, 1.5), kind: 'hole' })[0].params).not.toHaveProperty('reason');
    expect(threadWarnings({ ...nut(3, 1.5), kind: 'bolt' })).toEqual([]);
  });

  it('dice que la tuerca sale perforada justo cuando la malla lo está', async () => {
    const wasm = await initManifoldEngine();
    for (const [d, clearance] of [[3, 1.2], [3, 1.3], [3, 1.5], [4, 1.4], [4, 1.5], [5, 1.4], [5, 1.5], [8, 1.5]]) {
      const solid = meshDataToManifold(wasm, await createMetricThread(nut(d, clearance)));
      try {
        const [{ params }] = threadWarnings(nut(d, clearance));
        // Una tuerca entera es un anillo: un solo agujero.
        expect(params.reason === 'pierced', `M${d} ${clearance}`).toBe(solid.genus() !== 1);
      } finally {
        solid.delete();
      }
    }
  }, 60_000);
});

describe('pasos finos', () => {
  const withPitch = (diameterMm: number, pitchMm: number): ThreadRequest => ({ kind: 'nut', diameterMm, pitchMm, lengthMm: 8 });

  it('con cada paso del diálogo (de 0,05 en 0,05), la holgura por defecto no da aviso de poco agarre; en 0,26 a 0,29 sirve 0,1 mm', () => {
    const { min } = OPERATION_RANGES.thread.pitchMm;
    for (const { diameterMm } of ISO_COARSE_THREADS) {
      for (let pitch = min; pitch <= diameterMm / 4 + 1e-9; pitch += 0.05) {
        const pitchMm = Math.round(pitch * 100) / 100;
        expect(threadWarnings(withPitch(diameterMm, pitchMm)), `M${diameterMm} paso ${pitchMm}`).toEqual([]);
      }
      for (const pitchMm of [0.26, 0.27, 0.28, 0.29]) expect(threadWarnings({ ...withPitch(diameterMm, pitchMm), clearanceMm: 0.1 })).toEqual([]);
    }
  });

  it.each([[0.2, 0.08], [0.22, 0.09], [0.25, 0.1]])('paso %f: holgura por defecto %f, con cerca de la mitad del engrane', (pitchMm, clearanceMm) => {
    expect(defaultThreadClearance(pitchMm)).toBe(clearanceMm);
    for (const { diameterMm } of ISO_COARSE_THREADS) expect(threadGrip(resolveThreadOptions(withPitch(diameterMm, pitchMm)))).toBeGreaterThan(0.45);
  });

  it.each([[0.26, 0.15], [0.3, 0.15], [0.5, 0.15], [0.6, 0.18], [0.7, 0.21], [0.8, 0.24], [1, 0.3], [1.25, 0.35], [2, 0.35], [6, 0.35]])(
    'sobre 0,25 mm de paso no cambia: %f sigue en %f', (pitchMm, clearanceMm) => expect(defaultThreadClearance(pitchMm)).toBe(clearanceMm));

  it('dice qué pasos no admiten una holgura que agarre y no se pegue; el grueso de cada medida sí', () => {
    for (const pitchMm of [0.2, 0.25, 0.3]) expect(hasPrintableClearance(resolveThreadOptions(withPitch(3, pitchMm))), `${pitchMm}`).toBe(false);
    for (const { diameterMm, pitchMm } of ISO_COARSE_THREADS) expect(hasPrintableClearance(resolveThreadOptions(withPitch(diameterMm, pitchMm))), `M${diameterMm}`).toBe(true);
  });
});

describe('comprobación de la pareja con poco agarre', () => {
  it.each([[3, 1.3], [4, 1.5], [5, 1.5], [8, 1]])('M%i con %f mm: no dice que enrosca', async (diameterMm, clearanceMm) => {
    const report = await isoThreadPairFit({ diameterMm, lengthMm: diameterMm * 0.8, clearanceMm });
    expect(report).toMatchObject({ status: 'loose', fits: false, maxInterferenceMm3: 0 });
  }, 30_000);

  it('M8 con 0,7 mm, justo sobre el límite, sigue enroscando', async () => {
    expect((await isoThreadPairFit({ diameterMm: 8, lengthMm: 6.4, clearanceMm: 0.7 })).status).toBe('ok');
  }, 30_000);
});

describe('textos del agarre', () => {
  it.each(['es', 'en', 'de', 'fr', 'hi', 'zh'] as const)('caben enteros en el aviso y dicen qué holgura usar: %s', (language) => {
    const texts = [[8, 0.8], [3, 1.3]].map(([d, c]) => localizeEngineWarning(language, threadWarnings(nut(d, c))[0]));
    expect(texts[0]).toMatch(/0[.,]7/);
    expect(texts[0]).toContain('18');
    expect(texts[1]).toMatch(/0[.,]27/);
    for (const text of [...texts, t(language, 'screwFit.loose')]) {
      expect(text).not.toMatch(/[{}]/);
      expect(text.length, text).toBeLessThanOrEqual(TOAST_SUMMARY_MAX);
    }
  });
});
