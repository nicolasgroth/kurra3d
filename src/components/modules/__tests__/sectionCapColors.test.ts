/**
 * @file src/components/modules/__tests__/sectionCapColors.test.ts
 * @description Pruebas del color de la tapa de la Vista de corte: se elige por contraste con el color de cada pieza
 * (diferencia de color CIE76 en Lab). Con una pieza del mismo color que la tapa de siempre (o de un rojo parecido)
 * la tapa cambia a otro color bien distinto; con cualquier color de la paleta de impresión el relleno y el borde de
 * malla abierta se distinguen de la pieza; con colores lejanos se conserva la tapa de siempre.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { PRINT_COLOR_PALETTE } from '../../../types/kura';
import { DEFAULT_CAP_COLORS, MIN_CAP_DELTA_E, colorDeltaE, sectionCapColors } from '../sectionView/sectionCapColors';

describe('color de la tapa por contraste con la pieza (criterio 4)', () => {
  it('una pieza del color de la tapa de siempre recibe otra tapa bien distinta', () => {
    const colors = sectionCapColors(DEFAULT_CAP_COLORS.fill);
    expect(colors.fill).not.toBe(DEFAULT_CAP_COLORS.fill);
    expect(colorDeltaE(colors.fill, DEFAULT_CAP_COLORS.fill)).toBeGreaterThanOrEqual(MIN_CAP_DELTA_E);
  });

  it('un rojo parecido tampoco usa la tapa rosa', () => {
    for (const piece of ['#ef4444', '#e11d48', '#f43f5e', '#fb7185']) {
      expect(colorDeltaE(sectionCapColors(piece).fill, piece)).toBeGreaterThanOrEqual(MIN_CAP_DELTA_E);
    }
  });

  it('con cada color de la paleta de impresión el relleno y el borde abierto se distinguen de la pieza', () => {
    for (const piece of PRINT_COLOR_PALETTE) {
      const colors = sectionCapColors(piece);
      expect(colorDeltaE(colors.fill, piece), `relleno sobre ${piece}`).toBeGreaterThanOrEqual(MIN_CAP_DELTA_E);
      expect(colorDeltaE(colors.openEdge, piece), `borde abierto sobre ${piece}`).toBeGreaterThanOrEqual(MIN_CAP_DELTA_E);
    }
  });

  it('con colores lejanos conserva la tapa de siempre', () => {
    for (const piece of ['#38bdf8', '#94a3b8', '#ffffff', '#1f2937']) {
      expect(sectionCapColors(piece)).toEqual(DEFAULT_CAP_COLORS);
    }
  });

  it('un color que no se puede leer cae en la tapa de siempre', () => {
    expect(sectionCapColors('rojo')).toEqual(DEFAULT_CAP_COLORS);
    expect(sectionCapColors('')).toEqual(DEFAULT_CAP_COLORS);
  });

  it('acepta el formato corto #rgb', () => {
    expect(colorDeltaE('#f00', '#ff0000')).toBeCloseTo(0, 6);
  });
});
