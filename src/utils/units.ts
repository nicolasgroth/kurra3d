/**
 * @file src/utils/units.ts
 * @description Conversión y formateo de unidades métricas e imperiales para Kurra Studio.
 * Internamente la geometría y la física siempre trabajan en milímetros (mm).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { formatQuantity } from '../i18n/numberLocale';
import type { LanguageCode, UnitSystem } from '../types/kura';

/** Factores exactos de conversión: cuántos milímetros equivale 1 unidad del sistema elegido. */
const MM_PER_UNIT: Record<UnitSystem, number> = {
  mm: 1,
  cm: 10,
  m: 1000,
  in: 25.4,
  ft: 304.8,
};

/** Paso sugerido para inputs numéricos y controles deslizantes según la unidad activa. */
const STEP_BY_UNIT: Record<UnitSystem, number> = {
  mm: 1,
  cm: 0.1,
  m: 0.005,
  in: 0.05,
  ft: 0.01,
};

/** Decimales recomendados por unidad al mostrar cotas CAD. */
const DEFAULT_DECIMALS_BY_UNIT: Record<UnitSystem, number> = {
  mm: 2,
  cm: 2,
  m: 4,
  in: 3,
  ft: 4,
};

/**
 * Convierte un valor interno en milímetros (mm) hacia la unidad de visualización elegida.
 */
export function fromMm(valueMm: number, unit: UnitSystem): number {
  const factor = MM_PER_UNIT[unit] ?? 1;
  return valueMm / factor;
}

/**
 * Convierte un valor ingresado por el usuario en `unit` hacia milímetros internos (mm).
 */
export function toMm(value: number, unit: UnitSystem): number {
  const factor = MM_PER_UNIT[unit] ?? 1;
  return value * factor;
}

/**
 * Devuelve la etiqueta corta estándar de la unidad.
 */
export function getUnitLabel(unit: UnitSystem): string {
  return unit;
}

/**
 * Devuelve un paso incremental cómodo para spinners e inputs CAD en la unidad activa.
 */
export function getUnitStep(unit: UnitSystem): number {
  return STEP_BY_UNIT[unit] ?? 1;
}

/**
 * Formatea una longitud expresada internamente en mm usando la unidad activa.
 */
export function formatDimension(
  valueMm: number,
  unit: UnitSystem,
  decimals?: number,
  lang?: LanguageCode,
): string {
  const converted = fromMm(valueMm, unit);
  const precision = decimals ?? DEFAULT_DECIMALS_BY_UNIT[unit] ?? 2;
  // Evita mostrar "-0.00" por redondeos de punto flotante cercanos a cero.
  const safeValue = Math.abs(converted) < 1e-9 ? 0 : converted;
  if (lang) return formatQuantity(lang, safeValue, unit, { maxFrac: precision });
  return `${Number(safeValue.toFixed(precision))} ${unit}`;
}

/** Volumen en la unidad cúbica elegida y los decimales con que se muestra. */
function volumeInUnit(volumeMm3: number, unit: UnitSystem): { value: number; precision: number } {
  const linearFactor = MM_PER_UNIT[unit] ?? 1;
  const cubicFactor = linearFactor * linearFactor * linearFactor;
  const converted = volumeMm3 / cubicFactor;

  let precision = 2;
  if (unit === 'm' || unit === 'ft') {
    precision = converted > 0 && converted < 0.01 ? 6 : 4;
  } else if (unit === 'in') {
    precision = 3;
  } else if (unit === 'mm') {
    precision = converted >= 100 ? 1 : 2;
  }

  return { value: Math.abs(converted) < 1e-12 ? 0 : converted, precision };
}

/**
 * Formatea un volumen expresado internamente en mm³ hacia la unidad cúbica correspondiente.
 */
export function formatVolume(volumeMm3: number, unit: UnitSystem, lang?: LanguageCode): string {
  const { value, precision } = volumeInUnit(volumeMm3, unit);
  if (lang) return formatQuantity(lang, value, `${unit}³`, { maxFrac: precision });
  return `${value.toFixed(precision)} ${unit}³`;
}

/** Como `formatVolume`, para un volumen que no es cero: si en la unidad se vería «0», dice «< 0,001 in³». */
export function formatPositiveVolume(volumeMm3: number, unit: UnitSystem, lang: LanguageCode): string {
  const { value, precision } = volumeInUnit(volumeMm3, unit);
  const least = 10 ** -precision;
  if (volumeMm3 > 0 && value < least / 2) return `< ${formatQuantity(lang, least, `${unit}³`, { maxFrac: precision })}`;
  return formatVolume(volumeMm3, unit, lang);
}
