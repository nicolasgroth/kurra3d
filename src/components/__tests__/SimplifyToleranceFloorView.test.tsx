/**
 * @file src/components/__tests__/SimplifyToleranceFloorView.test.tsx
 * @description El informe de Simplificar (aplicado y vista previa) con el piso de «Por tolerancia»: dice la tolerancia
 * mínima y qué hacer (`tolerance_floor`) en lugar de la frase genérica de `tolerance_stalled`, en los 6 idiomas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { SimplifyReport } from '../../engine/simplify';
import { t } from '../../i18n';
import { simplifyWarningSentence } from '../../i18n/simplifyWarnings';
import type { LanguageCode } from '../../types/kura';
import { SimplifyReportView } from '../inspector/SimplifyReportView';

const FLOOR: SimplifyReport = {
  mode: 'tolerance', objectId: 'p1', applied: false, appliedVariant: 'none', toleranceMm: 0.05, askedToleranceMm: 0.05,
  toleranceFloorMm: 0.12, trianglesBefore: 1_770_000, trianglesAfter: 1_770_000, volumeBeforeMm3: 1000, volumeAfterMm3: 1000,
  volumeChangePct: 0, genusBefore: 0, genusAfter: 0, maxDeviationMm: 0, deviationSamples: 0,
  warnings: ['no_reduction', 'tolerance_floor'], rejectedBy: [], destructive: [], engine: 'meshoptimizer', ms: 1,
};

describe('Simplificar: piso de «Por tolerancia» en el informe', () => {
  for (const preview of [false, true]) {
    it(`${preview ? 'vista previa' : 'informe'}: dice la tolerancia mínima y no la frase de tolerance_stalled`, () => {
      render(<SimplifyReportView report={FLOOR} language="es" preview={preview} />);
      const warn = screen.getByTestId('simplify-report-warnings').textContent ?? '';
      expect(warn).toContain('Con esta malla no se puede bajar de 0,12 mm: prueba con 0,12 mm o más, o usa Por cantidad.');
      expect(warn).not.toContain(t('es', 'simplify.warn.tolerance_stalled'));
      expect(warn).not.toContain(t('es', 'simplify.warn.tolerance_stalled.preview'));
    });
  }

  it('la cifra va formateada en los 6 idiomas', () => {
    const langs: LanguageCode[] = ['es', 'en', 'de', 'fr', 'hi', 'zh'];
    for (const lang of langs) {
      const s = simplifyWarningSentence(lang, FLOOR, 'tolerance_floor');
      expect(s, lang).toMatch(/0[.,]12/);
      expect(s, lang).not.toContain('{mm}');
    }
    expect(simplifyWarningSentence('en', FLOOR, 'tolerance_floor')).toBe('This mesh cannot go below 0.12 mm: try 0.12 mm or more, or use By count.');
  });
});
