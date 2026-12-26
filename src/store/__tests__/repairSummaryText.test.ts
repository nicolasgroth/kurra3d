/**
 * @file src/store/__tests__/repairSummaryText.test.ts
 * @description Resumen del aviso de «Reparar malla» (`repairSummaryText`): las caras reorientadas y las partes enteras
 * dadas vuelta se informan por separado (una parte de 2 304 caras dada vuelta no es «1 cara reorientada»), con plural
 * y en los seis idiomas. Las partes con la orientación sin verificar se dicen solo si hay alguna.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshRepairReport } from '../../engine';
import { t, type TranslationKey } from '../../i18n';
import type { LanguageCode } from '../../types/kura';
import { repairSummaryText } from '../slices/repairSlice';

const report = (over: Partial<MeshRepairReport>): MeshRepairReport => ({
  filledHoles: 0, removedDuplicate: 0, removedLoose: 0, removedDegenerate: 0, flippedFaces: 0, reorientedShells: 0, unverifiedShells: 0, splitVertices: 0, droppedFaces: 0,
  removedShells: 0, removedTinyShells: 0, before: { nonManifoldEdges: 0 }, ...over,
} as MeshRepairReport);

const text = (lang: LanguageCode, r: MeshRepairReport) => repairSummaryText((key, params) => t(lang, key as TranslationKey, params), lang, r);

describe('resumen de Reparar: caras y partes dadas vuelta', () => {
  it('una parte entera dada vuelta no se cuenta como caras', () => {
    expect(text('es', report({ reorientedShells: 1 }))).toBe('1 parte dada vuelta');
    expect(text('es', report({ reorientedShells: 2 }))).toBe('2 partes dadas vuelta');
    expect(text('es', report({ flippedFaces: 3 }))).toBe('3 caras reorientadas');
    expect(text('es', report({ flippedFaces: 1, reorientedShells: 1 }))).toBe('1 cara reorientada · 1 parte dada vuelta');
    expect(text('en', report({ reorientedShells: 1 }))).toBe('1 part turned right side out');
  });

  it('el texto de partes existe en los seis idiomas y es distinto del de caras', () => {
    for (const lang of ['es', 'en', 'de', 'fr', 'hi', 'zh'] as LanguageCode[]) {
      const shells = text(lang, report({ reorientedShells: 2 }));
      expect(shells).toContain('2');
      expect(shells).not.toBe(text(lang, report({ flippedFaces: 2 })));
      expect(shells).not.toContain('repair.part');
    }
  });
});

describe('resumen de Reparar: partes sin verificar', () => {
  it('se dicen solo cuando hay alguna, en palabras de partes', () => {
    expect(text('es', report({ reorientedShells: 1, unverifiedShells: 0 }))).toBe('1 parte dada vuelta');
    expect(text('es', report({ reorientedShells: 1, unverifiedShells: 300 }))).toBe('1 parte dada vuelta · 300 partes quedaron con la orientación sin verificar');
    expect(text('es', report({ filledHoles: 1, unverifiedShells: 1 }))).toBe('1 agujero cerrado · 1 parte quedó con la orientación sin verificar');
    expect(text('en', report({ filledHoles: 1, unverifiedShells: 2 }))).toBe('1 hole closed · 2 parts were left with orientation unchecked');
  });

  it('el texto existe en los seis idiomas, con la cantidad y sin palabras internas', () => {
    for (const lang of ['es', 'en', 'de', 'fr', 'hi', 'zh'] as LanguageCode[]) {
      for (const key of ['repair.part.unverified', 'repair.diag.unverified', 'toast.repairNothingUnverified'] as TranslationKey[]) {
        const s = t(lang, key, { count: '7' });
        expect(s).toContain('7');
        expect(s).not.toContain(key);
        expect(s.toLowerCase()).not.toMatch(/cáscara|anidamiento|shell|nesting/);
      }
    }
  });
});

describe('resumen de Reparar: restos y diminutos por separado', () => {
  it('las astillas y los cuerpos sueltos diminutos quitados se nombran cada uno con su cantidad', () => {
    expect(text('es', report({ removedShells: 3 }))).toBe('3 astillas quitadas');
    expect(text('es', report({ removedShells: 60, removedTinyShells: 60 }))).toBe('60 cuerpos sueltos diminutos quitados');
    expect(text('es', report({ removedShells: 62, removedTinyShells: 60 }))).toBe('2 astillas quitadas · 60 cuerpos sueltos diminutos quitados');
    expect(text('en', report({ removedShells: 1, removedTinyShells: 1 }))).toBe('1 tiny loose body removed');
  });
});

describe('resumen de Reparar: caras repetidas y caras sin volumen', () => {
  it('una cara suelta o pegada a su reverso no se llama duplicada', () => {
    expect(text('es', report({ removedDuplicate: 1, removedLoose: 1 }))).toBe('1 cara suelta o pegada a su reverso quitada');
    expect(text('es', report({ removedDuplicate: 2, removedLoose: 2 }))).toBe('2 caras sueltas o pegadas a su reverso quitadas');
    expect(text('es', report({ removedDuplicate: 3, removedLoose: 2, removedDegenerate: 1 }))).toBe('2 caras duplicadas o degeneradas quitadas · 2 caras sueltas o pegadas a su reverso quitadas');
    expect(text('es', report({ removedDuplicate: 1 }))).toBe('1 cara duplicada o degenerada quitada');
  });

  it('el texto existe en los seis idiomas, con la cantidad', () => {
    for (const lang of ['es', 'en', 'de', 'fr', 'hi', 'zh'] as LanguageCode[]) {
      const s = text(lang, report({ removedDuplicate: 2, removedLoose: 2 }));
      expect(s).toContain('2');
      expect(s).not.toMatch(/repair\.part|[{}]/);
      expect(s).not.toBe(text(lang, report({ removedDuplicate: 2 })));
    }
  });
});

describe('resumen de Reparar: sin líneas con cuenta 0', () => {
  it('solo se separaron vértices: se dicen los vértices, no «0 aristas»', () => {
    expect(text('es', report({ splitVertices: 1 }))).toBe('1 vértice compartido separado');
    expect(text('es', report({ splitVertices: 4 }))).toBe('4 vértices compartidos separados');
    for (const lang of ['es', 'en', 'de', 'fr', 'hi', 'zh'] as LanguageCode[]) {
      const s = text(lang, report({ splitVertices: 4 }));
      expect(s).toContain('4');
      expect(s).not.toMatch(/(^|\D)0(\D|$)|repair\.part/);
    }
  });

  it('caras sobrantes sin aristas previas: se dicen, no «vértices soldados»', () => {
    expect(text('es', report({ droppedFaces: 2 }))).toBe('2 caras sobrantes quitadas');
  });

  it('con aristas de más de dos caras, el texto de siempre', () => {
    const before = { nonManifoldEdges: 3 } as MeshRepairReport['before'];
    expect(text('es', report({ splitVertices: 2, before }))).toBe(t('es', 'repair.part.nonManifold', { count: '3' }));
  });
});
