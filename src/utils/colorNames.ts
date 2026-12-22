/**
 * @file src/utils/colorNames.ts
 * @description Nombres legibles (traducidos) de los colores de la paleta de filamentos, compartidos por la barra
 * de pintura y el inspector para que un lector de pantalla no anuncie códigos hexadecimales.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { t, type TranslationKey } from '../i18n';
import type { LanguageCode } from '../types/kura';

const SWATCH_NAMES: Record<string, TranslationKey> = {
  '#38bdf8': 'viewport.paint.swatch.blue',
  '#f97316': 'viewport.paint.swatch.orange',
  '#22c55e': 'viewport.paint.swatch.green',
  '#eab308': 'viewport.paint.swatch.yellow',
  '#ef4444': 'viewport.paint.swatch.red',
  '#a855f7': 'viewport.paint.swatch.violet',
  '#f8fafc': 'viewport.paint.swatch.white',
  '#1e293b': 'viewport.paint.swatch.charcoal',
};

/** Colores de referencia fuera de la paleta, para nombrar el más cercano. */
const REFERENCE_NAMES: Record<string, TranslationKey> = {
  ...SWATCH_NAMES,
  '#94a3b8': 'viewport.paint.swatch.gray',
  '#808080': 'viewport.paint.swatch.gray',
  '#000000': 'viewport.paint.swatch.black',
  '#ffffff': 'viewport.paint.swatch.white',
  '#ff0000': 'viewport.paint.swatch.red',
  '#00ff00': 'viewport.paint.swatch.green',
  '#0000ff': 'viewport.paint.swatch.blue',
  '#ffff00': 'viewport.paint.swatch.yellow',
  '#ec4899': 'viewport.paint.swatch.pink',
  '#92400e': 'viewport.paint.swatch.brown',
};

function rgbOf(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Matiz (0–360), saturación y luminosidad (0–1) y croma (0–1) de un color RGB 0–255. */
function hslOf([r, g, b]: [number, number, number]): { h: number; s: number; l: number; chroma: number } {
  const R = r / 255;
  const G = g / 255;
  const B = b / 255;
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const chroma = max - min;
  const l = (max + min) / 2;
  if (chroma === 0) return { h: 0, s: 0, l, chroma };
  const s = chroma / (1 - Math.abs(2 * l - 1));
  const raw = max === R ? ((G - B) / chroma) % 6 : max === G ? (B - R) / chroma + 2 : (R - G) / chroma + 4;
  return { h: (raw * 60 + 360) % 360, s, l, chroma };
}

/** Claves de tono por intervalo de matiz (grados); el rojo envuelve el 0. */
const HUES: ReadonlyArray<readonly [number, TranslationKey]> = [
  [15, 'viewport.paint.swatch.red'],
  [40, 'viewport.paint.swatch.orange'],
  [70, 'viewport.paint.swatch.yellow'],
  [170, 'viewport.paint.swatch.green'],
  [205, 'viewport.paint.swatch.cyan'],
  [255, 'viewport.paint.swatch.blue'],
  [300, 'viewport.paint.swatch.violet'],
  [345, 'viewport.paint.swatch.pink'],
];

/** Nombre perceptual de un color: el tono primero (saturados) y luego claro u oscuro; grises, negro y blanco aparte. */
function perceptualName(lang: LanguageCode, rgb: [number, number, number]): string {
  const { h, s, l, chroma } = hslOf(rgb);
  if (l < 0.1) return t(lang, 'viewport.paint.swatch.black');
  if (l > 0.95) return t(lang, 'viewport.paint.swatch.white');
  const shade = (name: string) =>
    l >= 0.75 ? t(lang, 'viewport.paint.swatch.light', { name }) : l <= 0.3 ? t(lang, 'viewport.paint.swatch.dark', { name }) : name;
  if (chroma < 0.12 || s < 0.2) return shade(t(lang, 'viewport.paint.swatch.gray'));
  const key: TranslationKey = h >= 345 ? 'viewport.paint.swatch.red' : (HUES.find(([upTo]) => h < upTo) ?? HUES[0])[1];
  // Un naranja oscuro y apagado es marrón.
  if (key === 'viewport.paint.swatch.orange' && l < 0.4) return t(lang, 'viewport.paint.swatch.brown');
  // Un celeste profundo (matiz de cian, pero oscuro) se ve azul.
  if (key === 'viewport.paint.swatch.cyan' && l < 0.4) return shade(t(lang, 'viewport.paint.swatch.blue'));
  return shade(t(lang, key));
}

/**
 * Nombre de un color de la paleta o de referencia (exacto) o, si no coincide, su nombre perceptual por tono y
 * luminosidad (el verde esmeralda es «Verde», un azul profundo es «Azul oscuro», no un gris).
 */
export function colorName(lang: LanguageCode, hex: string): string {
  const exact = REFERENCE_NAMES[hex.toLowerCase()];
  if (exact) return t(lang, exact);
  const rgb = rgbOf(hex);
  return rgb ? perceptualName(lang, rgb) : hex.toUpperCase();
}

/** Nombre con el código entre paréntesis, para tooltips ("Azul (#38BDF8)"). */
export function colorNameWithHex(lang: LanguageCode, hex: string): string {
  return `${colorName(lang, hex)} (${hex.toUpperCase()})`;
}

/**
 * Nombres de una lista de colores (muestras de una paleta, colores de suavizado): dos colores distintos no comparten
 * nombre; al segundo y siguientes de un nombre repetido se les agrega el código («Gris claro · #BDBDBD»).
 */
export function distinctColorNames(lang: LanguageCode, hexes: readonly string[]): Map<string, string> {
  const out = new Map<string, string>();
  const taken = new Set<string>();
  for (const hex of hexes) {
    const key = hex.toLowerCase();
    if (out.has(key)) continue;
    const base = colorName(lang, hex);
    if (!taken.has(base)) {
      taken.add(base);
      out.set(key, base);
    } else {
      out.set(key, `${base} · ${hex.toUpperCase()}`);
    }
  }
  return out;
}

export interface FilamentGroup {
  readonly name: string;
  /** Primer color del grupo (para la muestra). */
  readonly hex: string;
  readonly hexes: readonly string[];
  readonly count: number;
}

/**
 * Leyenda de filamentos: los colores que se llaman igual («Rojo» y «Rojo» con otro código) forman una sola ficha con
 * sus piezas sumadas; la ficha muestra una muestra por código (`FilamentSwatches`) y el tooltip conserva los códigos.
 */
export function groupFilamentColors(lang: LanguageCode, entries: ReadonlyArray<readonly [string, number]>): FilamentGroup[] {
  const groups = new Map<string, { name: string; hexes: string[]; count: number }>();
  for (const [hex, count] of entries) {
    const name = colorName(lang, hex);
    const group = groups.get(name) ?? { name, hexes: [], count: 0 };
    group.hexes.push(hex.toLowerCase());
    group.count += count;
    groups.set(name, group);
  }
  return Array.from(groups.values(), (g) => ({ name: g.name, hex: g.hexes[0], hexes: g.hexes, count: g.count }));
}
