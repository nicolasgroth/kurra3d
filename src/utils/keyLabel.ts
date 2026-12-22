/**
 * @file src/utils/keyLabel.ts
 * @description Nombre de las teclas modificadoras en el idioma de la interfaz para mostrar atajos («Shift+N» pasa a «Mayús+N»
 * en español, «Umschalt+N» en alemán, «Maj+N» en francés). Solo cambia lo que se ve: los atajos que el código escucha y los
 * `aria-keyshortcuts` siguen con los nombres de tecla estándar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { LanguageCode } from '../types/kura';

const SHIFT: Record<LanguageCode, string> = { es: 'Mayús', en: 'Shift', de: 'Umschalt', fr: 'Maj', hi: 'Shift', zh: 'Shift' };
const CTRL: Partial<Record<LanguageCode, string>> = { de: 'Strg' };

/** Atajo listo para mostrar: reemplaza `Shift` (y `Ctrl` en alemán) por el nombre de la tecla en el idioma. */
export function localizeShortcut(language: LanguageCode, shortcut: string): string {
  const ctrl = CTRL[language];
  return shortcut
    .replace(/\bShift\b/g, SHIFT[language] ?? 'Shift')
    .replace(/\bCtrl\b/g, ctrl ?? 'Ctrl');
}
