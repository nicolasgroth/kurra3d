/**
 * @file src/engine/zones/__tests__/zonesCutErrors.test.ts
 * @description `ZONES_CUT_FAILED` legible: cada motivo (`status`, `volume`, `empty`, el volumen total que no cuadra y
 * una excepción inesperada) tiene su propio texto en los 6 idiomas, sin placeholders sueltos ni el código del motivo a
 * la vista; y un cortador que lanza una excepción cualquiera llega como `ZONES_CUT_FAILED` tipado, no en bruto.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { t } from '../../../i18n';
import { TRANSLATIONS, type TranslationKey } from '../../../i18n/translations';
import type { LanguageCode } from '../../../types/kura';
import { EngineError, isEngineError, localizeEngineError } from '../../engineErrors';
import type { ZoneCutter } from '../zoneCutExecute';
import { cutAtManifoldLevel, mannequinObject } from './zoneCutTestUtils';
import { coarseMannequinMesh } from './zoneFixtures';

const REASONS = [
  { reason: 'status', zones: 'z1–z3' },
  { reason: 'volume', zones: 'z1–z3' },
  { reason: 'empty', zones: 'z2' },
  { reason: 'total', zones: '*' },
  { reason: 'unexpected', zones: '*' },
];

describe('ZONES_CUT_FAILED legible', () => {
  it('cada motivo tiene su texto en los 6 idiomas, sin placeholders sueltos ni el código del motivo', () => {
    for (const lang of Object.keys(TRANSLATIONS) as LanguageCode[]) {
      const generic = t(lang, 'engineError.ZONES_CUT_FAILED' as TranslationKey, { zones: 'z1–z3' });
      const seen = new Set<string>();
      for (const { reason, zones } of REASONS) {
        const key = `engineError.ZONES_CUT_FAILED.${reason}` as TranslationKey;
        expect(TRANSLATIONS[lang][key], `${lang} ${key}`).toBeTruthy();
        const msg = localizeEngineError(lang, new EngineError('ZONES_CUT_FAILED', { zones, reason }));
        expect(msg).toBe(t(lang, key, { zones, reason }));
        expect(msg).not.toBe(generic);
        expect(msg).not.toMatch(/\{[a-z]+\}/i);
        expect(msg).not.toContain(`(${reason})`);
        if (zones === '*') expect(msg).not.toContain('*');
        seen.add(msg);
      }
      expect(seen.size).toBe(REASONS.length);
      expect(generic).not.toMatch(/\{[a-z]+\}/i);
    }
  });

  it('un cortador que lanza una excepción cualquiera da ZONES_CUT_FAILED tipado (motivo inesperado)', async () => {
    const boom: ZoneCutter = () => {
      throw new Error('boom');
    };
    const err = await cutAtManifoldLevel(mannequinObject(await coarseMannequinMesh()), undefined, 2000, boom).then(() => null, (e: unknown) => e);
    expect(isEngineError(err) && err.code).toBe('ZONES_CUT_FAILED');
    expect((err as EngineError).params).toMatchObject({ zones: '*', reason: 'unexpected' });
    expect((err as EngineError).message).not.toContain('boom');
  }, 60_000);
});
