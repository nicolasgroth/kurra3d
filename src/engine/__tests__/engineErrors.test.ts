/**
 * @file src/engine/__tests__/engineErrors.test.ts
 * @description Errores y avisos tipados del motor: cada código tiene texto en los 6 idiomas,
 * el mensaje se interpola (sin placeholders sueltos) y `localizeEngineError` traduce.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { TRANSLATIONS, type TranslationKey } from '../../i18n/translations';
import {
  ENGINE_ERROR_CODES,
  ENGINE_WARNING_CODES,
  EngineError,
  isRepairableMeshError, localizeEngineError,
  localizeEngineWarning,
  engineWarning,
} from '../engineErrors';

describe('Errores tipados del motor (engineErrors.ts)', () => {
  it('cada código de error y aviso tiene traducción en los 6 idiomas', () => {
    for (const dict of Object.values(TRANSLATIONS)) {
      for (const code of ENGINE_ERROR_CODES) {
        expect(dict[`engineError.${code}` as TranslationKey]).toBeTruthy();
      }
      for (const code of ENGINE_WARNING_CODES) {
        expect(dict[`engineWarning.${code}` as TranslationKey]).toBeTruthy();
      }
    }
  });

  it('interpola parámetros con 2 decimales y localiza por idioma', () => {
    const err = new EngineError('THREAD_INVALID_PITCH', { pitch: '5', diameter: 8, min: 0.2, max: 2, iso: 1.25 });
    expect(err.code).toBe('THREAD_INVALID_PITCH');
    expect(err.message).toContain('M8');
    expect(err.message).not.toMatch(/\{[a-z]+\}/i);
    expect(localizeEngineError('en', err)).toContain('Invalid thread pitch');
    expect(localizeEngineError('de', new Error('x'))).toBe('x');
    const w = engineWarning('REFINE_LENGTH_CLAMPED', { requested: 0.2, effective: 1.23456, maxTriangles: 120000 });
    expect(localizeEngineWarning('es', w)).toContain('1,23');
  });

  it('un número menor que 0,01 se muestra con sus cifras y no como 0,01 o 0', () => {
    const err = new EngineError('INVALID_PARAMETER', { name: 'toleranceMm', value: '0.001', min: 0.005, max: 1 });
    expect(err.message).toContain('entre 0,005 y 1');
    expect(err.params.min).toBe(0.005);
    // Los demás siguen con 2 decimales.
    expect(new EngineError('INVALID_PARAMETER', { name: 'x', value: '9', min: 0.01, max: 1.23456 }).params).toMatchObject({ min: 0.01, max: 1.23 });
    // Una tolerancia de Detallar (mínimo 0,005) en un aviso: el texto muestra hasta 3 decimales (`t`).
    const w = engineWarning('DETAIL_BUDGET_REACHED', { achievedToleranceMm: 0.005, maxTriangles: 2000 });
    expect(w.params.achievedToleranceMm).toBe(0.005);
    expect(localizeEngineWarning('es', w)).toContain('0,005 mm');
  });

  describe('lo que el motor da en inglés no llega a la vista, en ningún idioma', () => {
    const LANGS = ['es', 'en', 'de', 'fr', 'hi', 'zh'] as const;
    const invalid = (cause?: string) => new EngineError('MESH_INVALID', cause === undefined ? {} : { cause });

    it.each(['NotManifold', 'Not manifold', '12 open edges', 'Non-finite vertex', 'NonFiniteVertex', 'Vertex index out of bounds', 'VertexOutOfBounds'])('motivo conocido: %s', (cause) => {
      const texts = LANGS.map((lang) => localizeEngineError(lang, invalid(cause)));
      for (const text of texts) {
        expect(text).not.toMatch(/manifold|\d+ open edges|finite|bounds|[{}]/i);
        expect(text).toMatch(/[（(].+[)）]/);
      }
      expect(new Set(texts).size).toBe(LANGS.length);
      // El código del motor sigue en los parámetros, para el bus y el MCP.
      expect(invalid(cause).params.cause).toBe(cause);
      expect(invalid(cause).message).toBe(texts[0]);
    });

    it.each([undefined, 'Merge index out of bounds', 'memory access'])('motivo desconocido (%s): se omite', (cause) => {
      for (const lang of LANGS) expect(localizeEngineError(lang, invalid(cause))).toBe(t(lang, 'engineError.MESH_INVALID.other'));
    });

    it('un resultado demasiado grande lo dice: repararla no serviría', () => {
      const err = invalid('Result exceeds maximum size');
      for (const lang of LANGS) expect(localizeEngineError(lang, err)).toBe(t(lang, 'engineError.MESH_INVALID.tooLarge'));
      expect(isRepairableMeshError(err)).toBe(false);
      expect(isRepairableMeshError(invalid('Not manifold'))).toBe(true);
    });

    it('un rechazo de Manifold que llega sin tipar se lee igual; otro error queda como vino', () => {
      expect(localizeEngineError('es', new Error('Not manifold'))).toBe(localizeEngineError('es', invalid('NotManifold')));
      expect(localizeEngineError('es', new Error('No se pudo guardar'))).toBe('No se pudo guardar');
    });

    it('un rechazo sin motivo legible da un texto propio en cada idioma, nunca «undefined» ni «[object Object]»', () => {
      const empty = [undefined, null, '', '  ', {}, [], 7, { message: 3 }, new Error(''), new Error('undefined'), new Error(String({})), 'null', new Error('Error: undefined'), new Error('TypeError: Error: null'), new Error('Error: ')];
      const texts = LANGS.map((lang) => t(lang, 'engineError.unexplained'));
      expect(new Set(texts).size).toBe(LANGS.length);
      LANGS.forEach((lang, i) => { for (const err of empty) expect(localizeEngineError(lang, err)).toBe(texts[i]); });
      expect(localizeEngineError('es', 'sin espacio')).toBe('sin espacio');
      expect(localizeEngineError('es', new Error('Error: undefined is not a function'))).toBe('Error: undefined is not a function');
      expect(localizeEngineError('es', { message: 'sin espacio' })).toBe('sin espacio');
    });

    it('el nombre de la operación se traduce y el de una pieza queda igual', () => {
      expect(localizeEngineError('es', new EngineError('BOOLEAN_EMPTY_RESULT', { op: 'subtract' }))).toContain('«Resta»');
      expect(localizeEngineError('es', new EngineError('MESH_EMPTY', { operation: 'simplify_mesh' }))).toContain(`«${t('es', 'progress.op.simplify')}»`);
      expect(localizeEngineError('es', new EngineError('MESH_EMPTY'))).not.toMatch(/undefined|[{}]/);
      expect(localizeEngineError('es', new EngineError('MESH_EMPTY', { operation: 'Tapa 2' }))).toContain('«Tapa 2»');
    });
  });
});
