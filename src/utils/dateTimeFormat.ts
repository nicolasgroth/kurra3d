/**
 * @file src/utils/dateTimeFormat.ts
 * @description Formato único de fecha y hora de la interfaz: fecha media + hora corta según el idioma activo
 * (Recientes, Datos del proyecto, borradores de recuperación y archivo del proyecto).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { LOCALE_BY_LANG } from '../i18n/numberLocale';
import type { LanguageCode } from '../types/kura';

/** Estilo único de toda la interfaz. */
export const DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' };

/** «23 nov 2026, 14:05» (es), «Nov 23, 2026, 2:05 PM» (en)…; `fallback` si la fecha no es válida. */
export function formatDateTime(language: LanguageCode, when: number | string | Date, fallback = ''): string {
  const ms = typeof when === 'string' ? Date.parse(when) : when instanceof Date ? when.getTime() : when;
  if (!Number.isFinite(ms)) return fallback;
  try {
    return new Intl.DateTimeFormat(LOCALE_BY_LANG[language] ?? 'es-CL', DATE_TIME_OPTIONS).format(ms);
  } catch {
    return fallback;
  }
}
