/**
 * @file src/utils/colorNames.test.ts
 * @description Lote M: nombres de color por tono (no por distancia RGB), muestras de cada paleta con nombre propio y
 * leyenda de filamentos sin fichas repetidas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { PALETTE_PRESETS, type PalettePresetId } from '../store/paintPalette';
import { colorName, distinctColorNames, groupFilamentColors } from './colorNames';

describe('nombres de filamentos', () => {
  it('un color de la paleta o de referencia usa su nombre', () => {
    expect(colorName('es', '#eab308')).toBe('Amarillo');
    expect(colorName('es', '#ffff00')).toBe('Amarillo');
    expect(colorName('es', '#1e293b')).toBe('Carbón');
  });

  it('el tono manda sobre la luminosidad: un azul profundo no es gris, un esmeralda es verde', () => {
    expect(colorName('es', '#0369a1')).toBe('Azul');
    expect(colorName('es', '#10b981')).toBe('Verde');
    expect(colorName('en', '#0369a1')).toBe('Blue');
    expect(colorName('es', '#64748b')).toBe('Gris');
  });

  it('un nombre inventado por distancia no lleva «aprox.» ni el código', () => {
    for (const hex of ['#10b981', '#0369a1', '#64748b']) expect(colorName('es', hex)).not.toMatch(/aprox|#/);
  });

  it('claro y oscuro se agregan al tono', () => {
    expect(colorName('es', '#fbcfe8')).toBe('Rosa claro');
    expect(colorName('en', '#fecaca')).toBe('Light Red');
    expect(colorName('es', '#7c2d12')).toBe('Marrón');
  });

  it('un color repetido en la lista conserva su nombre', () => {
    const names = distinctColorNames('es', ['#eab308', '#EAB308']);
    expect(names.size).toBe(1);
    expect(names.get('#eab308')).toBe('Amarillo');
  });

  it.each(['original', 'vivid', 'pastel', 'sober', 'grays'] as PalettePresetId[])(
    'las muestras de la paleta %s no se anuncian todas igual y las repetidas llevan su código',
    (id) => {
      const colors = PALETTE_PRESETS[id];
      const names = [...distinctColorNames('es', colors).values()];
      expect(new Set(names).size).toBe(colors.length);
      expect(names.filter((n) => /^Blanco mate aprox/.test(n))).toEqual([]);
    },
  );

  it('Pastel: ocho muestras con ocho tonos distintos y Vivos sin «Azul» repetido', () => {
    const base = (id: PalettePresetId) => PALETTE_PRESETS[id].map((hex) => colorName('es', hex));
    expect(new Set(base('pastel')).size).toBe(8);
    expect(new Set(base('vivid')).size).toBe(8);
  });
});

describe('leyenda de filamentos', () => {
  it('«Rojo» y «Rojo · #FF0000» forman una sola ficha con sus piezas sumadas', () => {
    const groups = groupFilamentColors('es', [['#ef4444', 1], ['#ff0000', 1], ['#22c55e', 2], ['#10b981', 1]]);
    expect(groups.map((g) => [g.name, g.count])).toEqual([['Rojo', 2], ['Verde', 3]]);
    expect(groups[0].hexes).toEqual(['#ef4444', '#ff0000']);
  });
});
