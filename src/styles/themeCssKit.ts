/**
 * @file src/styles/themeCssKit.ts
 * @description Utilidades de las pruebas de contraste (solo pruebas, no entra en la app): lee las hojas de estilo del
 * disco, saca las variables `--*-light` y `--*-dark` de cada tema y resuelve el color real de una declaración
 * (`var(--x)`, `light-dark(a, b)` o `#hex`) en un tema y un modo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

interface NodeFs {
  readFileSync: (path: URL, encoding: 'utf8') => string;
  readdirSync: (path: URL) => string[];
}
const nodeFs = (globalThis as unknown as { process: { getBuiltinModule: (id: string) => NodeFs } }).process.getBuiltinModule('node:fs');
const dir = new URL('./', import.meta.url);

export const THEMES = ['default', 'kura_prism', 'studio_pro', 'nordic_frost', 'solar_amber', 'high_contrast'] as const;
export type ThemeName = (typeof THEMES)[number];
export type ThemeMode = 'light' | 'dark';

/** Una hoja de `src/styles`. */
export const readSheet = (file: string): string => nodeFs.readFileSync(new URL(file, dir), 'utf8');

/** Todas las hojas `.css` de `src/styles`. */
export const listSheets = (): string[] => nodeFs.readdirSync(dir).filter((f) => f.endsWith('.css'));

/** `studio.css` es un índice de `@import`: las hojas en el mismo orden de la cascada. */
export function readStudioCss(): string {
  const index = readSheet('studio.css');
  return Array.from(index.matchAll(/@import '\.\/([^']+)';/g)).map((m) => readSheet(m[1])).join('\n');
}

/** Cuerpo del primer bloque `selector { … }` (con llaves anidadas), o `null` si no está. */
export function blockBody(css: string, selector: RegExp): string | null {
  const m = selector.exec(css);
  if (!m) return null;
  let depth = 0;
  let end = m.index + m[0].length;
  for (; end < css.length; end += 1) {
    if (css[end] === '{') depth += 1;
    if (css[end] === '}') {
      if (depth === 0) break;
      depth -= 1;
    }
  }
  return css.slice(m.index + m[0].length, end);
}

/** Variables `--nombre-light` y `--nombre-dark` con color hexadecimal de un bloque. */
export function parseModeVars(css: string, selector: RegExp): Record<string, string> {
  const body = blockBody(css, selector);
  if (body === null) throw new Error(`Bloque no encontrado: ${selector}`);
  const vars: Record<string, string> = {};
  for (const v of body.matchAll(/(--[\w-]+-(?:light|dark)):\s*(#[0-9a-fA-F]{3,6})\s*;/g)) vars[v[1]] = v[2];
  return vars;
}

/** Variables del tema (las de `:root` y, encima, las del tema). */
export function themeVars(css: string, theme: ThemeName): Record<string, string> {
  const base = parseModeVars(css, /:root\s*\{/);
  return theme === 'default' ? base : { ...base, ...parseModeVars(css, new RegExp(`:root\\[data-theme="${theme}"\\]\\s*\\{`)) };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Valor de `prop` en la regla cuyo selector es exactamente `selector` (sin otras listas de selectores). */
export function declaration(css: string, selector: string, prop: string): string | null {
  const body = blockBody(css, new RegExp(`(?:^|[}\\s])${escapeRe(selector)}\\s*\\{`, 'm'));
  if (body === null) return null;
  const m = new RegExp(`(?:^|[;{\\s])${escapeRe(prop)}\\s*:\\s*([^;]+);`).exec(body);
  return m ? m[1].trim() : null;
}

/** Color hexadecimal de un valor CSS en el tema y modo dados; `null` si no se puede resolver (variable sin definir…). */
export function resolveColor(value: string, vars: Record<string, string>, mode: ThemeMode): string | null {
  const v = value.trim();
  if (/^#[0-9a-fA-F]{3,6}$/.test(v)) return v;
  const lightDark = /^light-dark\(\s*([^,]+?)\s*,\s*(.+?)\s*\)$/.exec(v);
  if (lightDark) return resolveColor(mode === 'light' ? lightDark[1] : lightDark[2], vars, mode);
  // `var(--x)` o `var(--x, respaldo)`: un token semántico (`--x`) se lee de su `--x-light` / `--x-dark`.
  const ref = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/.exec(v);
  if (ref) return vars[`${ref[1]}-${mode}`] ?? (ref[2] ? resolveColor(ref[2], vars, mode) : null);
  return null;
}
