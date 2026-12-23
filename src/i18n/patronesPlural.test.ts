/**
 * @file src/i18n/patronesPlural.test.ts
 * @description Singular y plural en los 6 idiomas del pie de Patrón («Se creará 1 pieza nueva.») y de los avisos de zonas sin
 * conector del Corte por plano (no cabe, o no alcanza la cantidad).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { LanguageCode } from '../types/kura';
import { t } from './index';

const summary = (lang: LanguageCode, copies: number) => t(lang, 'pattern.summary', { copies });
const zones = (lang: LanguageCode, skipped: number) => t(lang, 'dialog.cut.check.zones', { skipped, total: 9 });

describe('singular y plural', () => {
  it.each([
    ['es', 'La pieza se reemplaza por su reflejo.', 'Las piezas se reemplazan por sus reflejos.'],
    ['en', 'The part is replaced by its reflection.', 'The parts are replaced by their reflections.'],
    ['de', 'Das Teil wird durch sein Spiegelbild ersetzt.', 'Die Teile werden durch ihre Spiegelbilder ersetzt.'],
    ['fr', 'La pièce est remplacée par son reflet.', 'Les pièces sont remplacées par leurs reflets.'],
    ['hi', 'हिस्सा अपने प्रतिबिंब से बदल जाएगा।', 'हिस्से अपने प्रतिबिंबों से बदल जाएँगे।'],
    ['zh', '零件将被其镜像替换。', '零件将被其镜像替换。'],
  ] as const)('pie del Espejo sin original en %s', (lang, one, many) => {
    expect(t(lang, 'pattern.summary.replace', { pieces: 1 })).toBe(one);
    expect(t(lang, 'pattern.summary.replace', { pieces: 2 })).toBe(many);
  });

  it.each([
    ['es', 'Se creará 1 pieza nueva.', 'Se crearán 2 piezas nuevas.'],
    ['en', '1 new piece will be created.', '2 new pieces will be created.'],
    ['de', '1 neues Teil wird erstellt.', '2 neue Teile werden erstellt.'],
    ['fr', '1 nouvelle pièce sera créée.', '2 nouvelles pièces seront créées.'],
    ['hi', '1 नया हिस्सा बनेगा।', '2 नए हिस्से बनेंगे।'],
    ['zh', '将创建 1 个新零件。', '将创建 2 个新零件。'],
  ] as const)('pie de Patrón en %s', (lang, one, many) => {
    expect(summary(lang, 1)).toBe(one);
    expect(summary(lang, 2)).toBe(many);
  });

  it.each(['es', 'en', 'de', 'fr', 'hi', 'zh'] as const)('sin copias nombra el campo que hay que subir, en %s', (lang) => {
    const text = t(lang, 'pattern.summary.none', { field: t(lang, 'pattern.count') });
    expect(text).toContain(t(lang, 'pattern.count'));
    expect(text).toContain('2');
    expect(text).not.toMatch(/[{}]/);
  });

  it.each(['es', 'en', 'de', 'fr', 'hi', 'zh'] as const)('zonas sin conector por cantidad en %s: singular y plural, y otro texto que «no cabe»', (lang) => {
    for (const key of ['dialog.cut.check.zonesUnfilled', 'engineWarning.CUT_CONNECTOR_ISLAND_UNFILLED'] as const) {
      const text = (unfilled: number) => t(lang, key, { unfilled, total: 9, islands: 9, count: 2 });
      // Lo único que cambia aparte del número es la concordancia (el chino no la tiene).
      expect(text(1).replace('1', '#') === text(5).replace('5', '#')).toBe(lang === 'zh');
      for (const n of [1, 5]) {
        expect(text(n)).toContain('9');
        expect(text(n)).toContain('2');
        expect(text(n)).not.toMatch(/[{}|?]/);
      }
      expect(text(1)).not.toBe(zones(lang, 1));
    }
  });

  it('zonas sin conector: concuerda y no deja marcas sin resolver', () => {
    expect(zones('es', 1)).toBe('En 1 de 9 zonas de este corte no cabe un conector: quedará lisa, para pegar.');
    expect(zones('es', 8)).toContain('quedarán lisas');
    for (const [lang, one, many] of [['en', 'it will', 'they will'], ['de', 'bleibt', 'bleiben'], ['fr', 'elle restera', 'elles resteront'], ['hi', 'रहेगा', 'रहेंगे']] as const) {
      expect(zones(lang, 1)).toContain(one);
      expect(zones(lang, 8)).toContain(many);
    }
    for (const lang of ['es', 'en', 'de', 'fr', 'hi', 'zh'] as const) {
      for (const n of [1, 8]) {
        expect(zones(lang, n)).not.toMatch(/[{}|?]/);
        expect(zones(lang, n)).toContain('9');
      }
    }
  });
});
