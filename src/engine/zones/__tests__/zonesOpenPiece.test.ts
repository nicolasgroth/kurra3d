/**
 * @file src/engine/zones/__tests__/zonesOpenPiece.test.ts
 * @description Una pieza que sale abierta de «Dividir por zonas» aunque la limpieza de Dividir la dé por cerrada (un
 * cierre inyectado que le quita el 40 % de arriba y responde `closed: true`): la reparación de zonas no la acepta
 * (el volumen cambiaría más de 1 %); con `onOpenPieces: 'cancel'` el corte falla con `ZONES_CUT_FAILED` (motivo `open`,
 * con la zona) y no devuelve piezas, y con 'cut' la entrega con el aviso de Dividir (`SPLIT_PART_NOT_CLOSED`), que
 * Dividir no había puesto. El motivo tiene su texto en los 6 idiomas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { t } from '../../../i18n';
import { TRANSLATIONS, type TranslationKey } from '../../../i18n/translations';
import type { LanguageCode } from '../../../types/kura';
import { EngineError, localizeEngineError } from '../../engineErrors';
import type { SplitCloser } from '../../split/splitFinish';
import { closeSplitMesh } from '../../split/splitMeshClean';
import { openTopOf } from '../devOpenPiece';
import { createZonesBaseCache } from '../zoneBaseCache';
import { splitObjectByZones } from '../zoneSplit';
import { BRANCHES, mannequinObject } from './zoneCutTestUtils';
import { coarseMannequinMesh } from './zoneFixtures';

/** La pieza de `z2` sale sin su parte de arriba y la limpieza la da por cerrada. */
const lyingCloser: SplitCloser = (wasm, mesh, body) => {
  const closed = closeSplitMesh(wasm, mesh);
  return body.code === 'z2' ? { mesh: openTopOf(closed.mesh), closed: true } : closed;
};

describe('una pieza abierta que Dividir dio por cerrada', () => {
  const run = async (onOpenPieces: 'cut' | 'cancel') => splitObjectByZones(mannequinObject(await coarseMannequinMesh()), BRANCHES, {
    resolve: { cache: createZonesBaseCache() }, execute: { connector: null, closeMesh: lyingCloser, onOpenPieces },
  });

  it("con 'cancel' el corte falla con ZONES_CUT_FAILED (motivo open, con la zona) y no devuelve piezas", async () => {
    const result = await run('cancel').then(() => null, (e: unknown) => e);
    expect(result).toBeInstanceOf(EngineError);
    const error = result as EngineError;
    expect(error.code).toBe('ZONES_CUT_FAILED');
    expect(error.params).toEqual({ zones: 'z2', reason: 'open' });
  }, 60_000);

  it("con 'cut' la entrega con SPLIT_PART_NOT_CLOSED aunque Dividir no lo haya avisado", async () => {
    const { split } = await run('cut');
    expect(split.openPieces).toHaveLength(1);
    expect(split.warnings.filter((w) => w.code === 'SPLIT_PART_NOT_CLOSED')).toEqual([{ code: 'SPLIT_PART_NOT_CLOSED', params: { code: 'z2' } }]);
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
