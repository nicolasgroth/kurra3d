/**
 * @file src/store/modules/splitZones/__tests__/splitZonesCutWarnings.test.ts
 * @description Los avisos nuevos del corte por zonas (`ZONES_PIECES_REPAIRED`, `ZONES_PIECE_PINCHED`, `SPLIT_PART_NOT_CLOSED`)
 * llegan al usuario con su texto en los 6 idiomas por el mismo camino que usa la app para sus avisos (`localizeWarnings`,
 * el de los avisos emergentes), con sus datos y sin la clave a la vista.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { EngineWarning } from '../../../../engine';
import { localizeWarnings } from '../../../operationErrors';

const LANGS = ['es', 'en', 'de', 'fr', 'hi', 'zh'] as const;

describe('avisos del corte por zonas', () => {
  it.each(LANGS)('%s: piezas reparadas y pieza con pellizcos se ven con su texto y sus datos', (lang) => {
    const warnings = [
      { code: 'ZONES_PIECES_REPAIRED', params: { zones: 'z2, z4', count: 2 } },
      { code: 'ZONES_PIECE_PINCHED', params: { zone: 'Brazo', edges: 7 } },
      { code: 'SPLIT_PART_NOT_CLOSED', params: { code: 'z2' } },
    ] as unknown as EngineWarning[];
    const [repaired, pinched, open] = localizeWarnings(lang, warnings, 'mm');
    expect(repaired).not.toMatch(/ZONES_|engineWarning/);
    expect(repaired).toContain('z2, z4');
    expect(pinched).not.toMatch(/ZONES_|engineWarning/);
    expect(pinched).toContain('Brazo');
    expect(pinched).toContain('7');
    expect(open).not.toMatch(/SPLIT_|engineWarning/);
    expect(open).toContain('z2');
  });
});
