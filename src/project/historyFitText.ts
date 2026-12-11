/**
 * @file src/project/historyFitText.ts
 * @description Textos de los pasos de Deshacer que viajan en el `.kura` cuando el historial no cabe entero: la frase
 * que se suma al aviso de guardado («Se conservaron los últimos N pasos…») y el aviso anticipado de modelo grande, con
 * su forma para uno y para ningún paso, en el idioma activo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { t, type TranslationKey } from '../i18n';
import type { LanguageCode } from '../types/kura';
import { tCount } from '../utils/plural';

type Keys = { one: TranslationKey; other: TranslationKey; none: TranslationKey };

const KEPT: Keys = { one: 'fileProject.historyKept.one', other: 'fileProject.historyKept.other', none: 'fileProject.historyKept.none' };
const NOTICE: Keys = { one: 'historyFit.notice.one', other: 'historyFit.notice.other', none: 'historyFit.notice.none' };

const counted = (language: LanguageCode, keys: Keys, kept: number) =>
  kept === 0 ? t(language, keys.none) : tCount(language, keys, kept);

/** «Se conservaron los últimos N pasos de Deshacer; los anteriores no caben en el archivo.» */
export function historyKeptText(language: LanguageCode, kept: number): string {
  return counted(language, KEPT, kept);
}

/** Aviso anticipado: «Modelo grande: el archivo del proyecto guardará solo los últimos N pasos de Deshacer…». */
export function historyFitNoticeText(language: LanguageCode, kept: number): string {
  return counted(language, NOTICE, kept);
}

/**
 * Aviso de guardado con los pasos conservados, si el archivo no lleva el historial entero (`kept` no es null). Conserva
 * el texto de siempre (con el nombre del archivo) y le suma la frase; `download`: el aviso de la descarga web.
 */
export function savedWithHistoryText(language: LanguageCode, saved: string, kept: number | null, download = false): string {
  if (kept === null) return saved;
  const key: TranslationKey = download ? 'fileProject.downloadWithHistory' : 'fileProject.savedWithHistory';
  return t(language, key, { saved, kept: historyKeptText(language, kept) });
}
