/**
 * @file src/core/recipes/__tests__/numerosPorIdioma.test.ts
 * @description Lote M: los números de los avisos de una receta («Diámetro exterior ≈ 30,6 mm») salen con el
 * separador decimal del idioma activo, no con el punto de JavaScript.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { builtinRecipe } from '../builtin';
import { resolveRecipe } from '../resolve/resolveRecipe';

const info = (language: 'es' | 'en' | 'de' | 'fr') => {
  const result = resolveRecipe(builtinRecipe('kura.acople-tuberia'), { boreDiameterMm: 25, wallMm: 3.3 }, { language });
  return result.messages.find((m) => m.level === 'info' && m.text.includes('≈'))?.text ?? '';
};

describe('números de los avisos de receta', () => {
  it('usan la coma en es, de y fr y el punto en en', () => {
    for (const lang of ['es', 'de', 'fr'] as const) expect(info(lang)).toMatch(/\d+,\d/);
    expect(info('en')).toMatch(/\d+\.\d/);
    expect(info('en')).not.toMatch(/\d,\d/);
  });
});
