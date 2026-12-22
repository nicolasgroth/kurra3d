/**
 * @file src/components/__tests__/cancelOperationLabel.test.ts
 * @description Título de la pregunta «¿Cancelar <operación>?» (lote J, ronda 3): ninguna operación queda con gerundio
 * u otra forma rara («¿Cancelar Guardando el proyecto?», «¿Cancelar Procesando?») en ninguno de los 6 idiomas, y el
 * cuadro de avance sigue diciendo su nombre de siempre.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { TRANSLATIONS } from '../../i18n/translations';
import type { LanguageCode } from '../../types/kura';
import { cancelOperationLabel, operationLabel } from '../viewport/progressPhaseLabels';

const LANGS: LanguageCode[] = ['es', 'en', 'de', 'fr', 'hi', 'zh'];
/** Marcas de forma progresiva por idioma (gerundio o «se está haciendo»). */
const PROGRESSIVE: Record<LanguageCode, RegExp> = {
  es: /\b\w+(ando|iendo)\b/i,
  en: /^\w+ing\b/,
  de: /\bwird\b/i,
  fr: /\ben cours\b/i,
  hi: /रहा है|रही है/,
  zh: /正在|中$/,
};
const names = Object.keys(TRANSLATIONS.es).filter((k) => k.startsWith('progress.op.')).map((k) => k.slice('progress.op.'.length));

describe('nombre de la operación en «¿Cancelar …?»', () => {
  it.each(LANGS)('%s: ningún título queda con gerundio ni con el genérico «Procesando»', (lang) => {
    const odd = names
      .map((name) => [name, t(lang, 'progress.cancelAsk.title', { op: cancelOperationLabel(lang, name) })] as const)
      .filter(([, title]) => PROGRESSIVE[lang].test(title.replace(/^¿/, '')) || title.includes(t(lang, 'progress.op.generic')));
    expect(odd).toEqual([]);
  });

  it('Guardar dice «¿Cancelar el guardado del proyecto?» y el cuadro sigue diciendo «Guardando el proyecto»', () => {
    expect(t('es', 'progress.cancelAsk.title', { op: cancelOperationLabel('es', 'project_save') })).toBe('¿Cancelar el guardado del proyecto?');
    expect(operationLabel('es', 'project_save')).toBe('Guardando el proyecto');
    expect(t('en', 'progress.cancelAsk.title', { op: cancelOperationLabel('en', 'project_save') })).toBe('Cancel saving the project?');
  });

  it('una operación sin nombre propio pregunta por «la operación», no por «Procesando»', () => {
    expect(cancelOperationLabel('es', 'nombre_desconocido')).toBe('la operación');
    expect(cancelOperationLabel('es', 'hollow')).toBe('Ahuecar');
  });
});
