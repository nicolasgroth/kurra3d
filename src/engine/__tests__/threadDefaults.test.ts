/**
 * @file src/engine/__tests__/threadDefaults.test.ts
 * @description Valores por defecto de roscas por diámetro: tuerca con altura ≈ ISO 4032 (0,8·d), no el
 * largo roscado de 20 mm; perno con largo 2,5·d; paso grueso ISO. Por el bus, una tuerca M3 sin largo
 * sale con la altura normalizada. Lo que entregan los comandos sin largo (`create_thread`, `create_thread_pair`) en
 * todos los diámetros del diálogo es lo mismo que en `main` antes de que el diálogo adoptara esta regla (17-dic-2026).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { parseThread } from '../../store/commandSchemas';
import { parseThreadPair } from '../../core/bus/screwContainerSchema';
import { threadDefaults } from '../threadDefaults';

describe('threadDefaults', () => {
  it('tuerca: m = 0,8·d (M3 2,4; M8 6,4; M64 51,2)', () => {
    expect(threadDefaults(3, 'nut')).toEqual({ pitchMm: 0.5, lengthMm: 2.4 });
    expect(threadDefaults(8, 'nut').lengthMm).toBe(6.4);
    expect(threadDefaults(64, 'nut').lengthMm).toBe(51.2);
  });
  it('perno y agujero: 2,5·d (M3 7,5; M8 20; M64 160)', () => {
    expect(threadDefaults(3, 'bolt').lengthMm).toBe(7.5);
    expect(threadDefaults(8, 'hole')).toEqual({ pitchMm: 1.25, lengthMm: 20 });
    expect(threadDefaults(64, 'bolt').lengthMm).toBe(160);
  });
  it('el bus usa los valores por diámetro cuando faltan paso o largo', () => {
    expect(parseThread({ kind: 'nut', diameterMm: 3 })).toMatchObject({ pitchMm: 0.5, lengthMm: 2.4 });
    expect(parseThread({ kind: 'bolt', diameterMm: 12, lengthMm: 40 })).toMatchObject({ pitchMm: 1.75, lengthMm: 40 });
  });

  // Valores de `main` (`fa450c16`): diámetro → [paso, alto de tuerca, largo de perno y de agujero].
  const MAIN: Record<number, [number, number, number]> = {
    3: [0.5, 2.4, 7.5], 4: [0.7, 3.2, 10], 5: [0.8, 4, 12.5], 6: [1, 4.8, 15], 8: [1.25, 6.4, 20], 10: [1.5, 8, 25],
    12: [1.75, 9.6, 30], 14: [2, 11.2, 35], 16: [2, 12.8, 40], 18: [2.5, 14.4, 45], 20: [2.5, 16, 50], 22: [2.5, 17.6, 55],
    24: [3, 19.2, 60], 27: [3, 21.6, 67.5], 30: [3.5, 24, 75], 33: [3.5, 26.4, 82.5], 36: [4, 28.8, 90], 39: [4, 31.2, 97.5],
    42: [4.5, 33.6, 105], 45: [4.5, 36, 112.5], 48: [5, 38.4, 120], 52: [5, 41.6, 130], 56: [5.5, 44.8, 140],
    60: [5.5, 48, 150], 64: [6, 51.2, 160],
  };
  it('los comandos sin paso ni largo entregan lo mismo que en main en todos los diámetros del diálogo', () => {
    for (const [d, [pitchMm, nut, bolt]] of Object.entries(MAIN).map(([k, v]) => [Number(k), v] as const)) {
      expect(parseThread({ kind: 'nut', diameterMm: d }), `nut M${d}`).toMatchObject({ pitchMm, lengthMm: nut });
      expect(parseThread({ kind: 'bolt', diameterMm: d }), `bolt M${d}`).toMatchObject({ pitchMm, lengthMm: bolt });
      expect(parseThread({ kind: 'hole', diameterMm: d }), `hole M${d}`).toMatchObject({ pitchMm, lengthMm: bolt });
      expect(parseThreadPair({ pair: 'hole-bolt', diameterMm: d }), `pareja M${d}`).toMatchObject({ pitchMm, lengthMm: bolt });
    }
  });
});
