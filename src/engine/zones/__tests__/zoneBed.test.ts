/**
 * @file src/engine/zones/__tests__/zoneBed.test.ts
 * @description El volumen útil de la cama de «Dividir por zonas» es el mismo que el de Dividir (`resolveOptions`), con
 * y sin margen, y falla igual cuando el margen no deja lugar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { resolveOptions, SPLIT_MIN_BED_CLEARANCE_MM } from '../../split/splitPlan';
import { usableBed, ZONE_MIN_BED_CLEARANCE_MM } from '../zoneBed';

describe('usableBed', () => {
  it('da lo mismo que resolveOptions de Dividir', () => {
    expect(ZONE_MIN_BED_CLEARANCE_MM).toBe(SPLIT_MIN_BED_CLEARANCE_MM);
    for (const bed of [{ widthMm: 220, depthMm: 220, heightMm: 250 }, { widthMm: 50, depthMm: 60, heightMm: 70, marginMm: 0 }, { widthMm: 100, depthMm: 80, heightMm: 90, marginMm: 12 }]) {
      expect(usableBed(bed)).toEqual(resolveOptions(bed, { marginMm: bed.marginMm }).usable);
    }
  });

  it('falla igual si el margen no deja lugar', () => {
    const bed = { widthMm: 10, depthMm: 10, heightMm: 10, marginMm: 5 };
    expect(() => resolveOptions(bed, { marginMm: 5 })).toThrow();
    expect(() => usableBed(bed)).toThrow(expect.objectContaining({ code: 'INVALID_PARAMETER' }));
  });
});
