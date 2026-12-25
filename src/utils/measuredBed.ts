/**
 * @file src/utils/measuredBed.ts
 * @description La cama contra la que se midió la imprimibilidad, en una frase: nombre y medidas en la unidad elegida.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { getLocalizedPrinterName } from '../i18n';
import type { LanguageCode, MeasuredBed, UnitSystem } from '../types/kura';
import { formatDimension } from './units';

/** «Bambu Lab X1C (256 mm × 256 mm × 256 mm)»: ancho × fondo × alto; sin nombre, solo las medidas; sin límites, solo el nombre. */
export function measuredBedText(lang: LanguageCode, unit: UnitSystem, bed: MeasuredBed): string {
  const size = [bed.widthMm, bed.depthMm, bed.heightMm].flatMap((v) => (v === null ? [] : [formatDimension(v, unit, 1, lang)])).join(' × ');
  const name = bed.profileId ? getLocalizedPrinterName(lang, { id: bed.profileId, name: bed.name }) : bed.name;
  return name && size ? `${name} (${size})` : name || size;
}
