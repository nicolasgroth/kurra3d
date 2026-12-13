/**
 * @file src/store/__tests__/repairSummaryText.test.ts
 * @description Resumen del aviso de «Reparar malla» (`repairSummaryText`): las caras reorientadas y las partes enteras
 * dadas vuelta se informan por separado (una parte de 2 304 caras dada vuelta no es «1 cara reorientada»), con plural
 * y en los seis idiomas.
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
  filledHoles: 0, removedDuplicate: 0, removedDegenerate: 0, flippedFaces: 0, reorientedShells: 0, splitVertices: 0, droppedFaces: 0,
  removedShells: 0, before: { nonManifoldEdges: 0 }, ...over,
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
