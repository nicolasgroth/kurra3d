/**
 * @file src/engine/zones/__tests__/zonesOpenPiece.test.ts
 * @description Una pieza que saliera abierta de «Dividir por zonas» no llega a la escena: si la malla final de una
 * pieza no cierra (definición única, `isMeshClosed`), el corte falla con `ZONES_CUT_FAILED` (motivo `open`, con la
 * zona) y no devuelve piezas. Se fuerza abriendo la malla final de la primera pieza en la limpieza de Dividir
 * (`closeSplitMesh`, que la da por cerrada); el motivo tiene su texto en los 6 idiomas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import { t } from '../../../i18n';
import { TRANSLATIONS, type TranslationKey } from '../../../i18n/translations';
import type { LanguageCode } from '../../../types/kura';
import { EngineError, localizeEngineError } from '../../engineErrors';
import { closeSplitMesh } from '../../split/splitMeshClean';
import { createZonesBaseCache } from '../zoneBaseCache';
import { splitObjectByZones } from '../zoneSplit';
import { BRANCHES, mannequinObject } from './zoneCutTestUtils';
import { coarseMannequinMesh } from './zoneFixtures';

vi.mock('../../split/splitMeshClean', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../split/splitMeshClean')>();
  return { ...real, closeSplitMesh: vi.fn(real.closeSplitMesh) };
});

describe('una pieza abierta no llega a la escena (criterio 3)', () => {
  it('el corte falla con ZONES_CUT_FAILED (motivo open, con la zona) y no devuelve piezas', async () => {
    // La primera pieza sale sin su último triángulo, y la limpieza la da por cerrada.
    vi.mocked(closeSplitMesh).mockImplementationOnce((_wasm, mesh) => ({
      mesh: { positions: mesh.positions, indices: mesh.indices.slice(0, -3) }, closed: true,
    }));
    const obj = mannequinObject(await coarseMannequinMesh());
    const result = await splitObjectByZones(obj, BRANCHES, { resolve: { cache: createZonesBaseCache() }, execute: { connector: null } })
      .then(() => null, (e: unknown) => e);
    expect(result).toBeInstanceOf(EngineError);
    const error = result as EngineError;
    expect(error.code).toBe('ZONES_CUT_FAILED');
    expect(error.params).toMatchObject({ reason: 'open' });
    expect(error.params?.zones).toMatch(/^z\d+$/);
  }, 60_000);

  it('el motivo open tiene su texto en los 6 idiomas, con la zona y sin placeholders sueltos', () => {
    for (const lang of Object.keys(TRANSLATIONS) as LanguageCode[]) {
      const key = 'engineError.ZONES_CUT_FAILED.open' as TranslationKey;
      expect(TRANSLATIONS[lang][key], `${lang} ${key}`).toBeTruthy();
      const msg = localizeEngineError(lang, new EngineError('ZONES_CUT_FAILED', { zones: 'z2', reason: 'open' }));
      expect(msg).toBe(t(lang, key, { zones: 'z2' }));
      expect(msg).toContain('z2');
      expect(msg).not.toMatch(/\{[a-z]+\}/i);
      expect(msg).not.toBe(t(lang, 'engineError.ZONES_CUT_FAILED' as TranslationKey, { zones: 'z2' }));
    }
  });
});
