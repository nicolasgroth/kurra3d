/**
 * @file src/styles/coloresDeEstado.test.ts
 * @description Contraste WCAG real (luminancia relativa, ≥ 4,5:1) de los colores de estado contra su fondo, en los 6
 * temas y en claro y oscuro: enlace, texto del aviso, advertencia, éxito, información y error. Cada color se lee de
 * la regla que lo pinta y se resuelve con las variables definidas para el tema; una variable sin definir hace fallar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { contrastRatio } from '../utils/contrast';
import { declaration, listSheets, readSheet, readStudioCss, resolveColor, THEMES, themeVars, type ThemeMode } from './themeCssKit';

const studio = readStudioCss();

/** Un texto de estado: la regla que le da color y la superficie sobre la que se lee. */
interface StatePair {
  name: string;
  fg: { sheet: string; selector: string; prop?: string } | { token: string };
  bg: { sheet: string; selector: string; prop?: string } | { token: string };
}

const PAIRS: StatePair[] = [
  { name: 'enlace «¿Unidad equivocada?» sobre panel', fg: { sheet: 'unitDoubtLink.css', selector: '.kura-unit-doubt-link' }, bg: { token: '--bg-panel' } },
  { name: 'enlace «¿Unidad equivocada?» sobre elevado', fg: { sheet: 'unitDoubtLink.css', selector: '.kura-unit-doubt-link' }, bg: { token: '--bg-elevated' } },
  { name: 'texto del aviso sobre su fondo', fg: { token: '--text-primary' }, bg: { sheet: 'studio-statusbar.css', selector: '.kura-toast', prop: 'background' } },
  { name: 'advertencia en Mensajes', fg: { sheet: 'toastCenter.css', selector: '.kura-toast-center-btn.is-warning' }, bg: { sheet: 'toastCenter.css', selector: '.kura-toast-center-btn', prop: 'background' } },
  { name: 'información en Mensajes', fg: { sheet: 'toastCenter.css', selector: '.kura-toast-center-btn.is-info' }, bg: { sheet: 'toastCenter.css', selector: '.kura-toast-center-btn', prop: 'background' } },
  { name: 'error en Mensajes (texto sobre relleno rojo)', fg: { sheet: 'toastCenter.css', selector: '.kura-toast-center-btn.is-error' }, bg: { sheet: 'toastCenter.css', selector: '.kura-toast-center-btn.is-error', prop: 'background' } },
  { name: 'éxito de la vista previa sobre panel', fg: { sheet: 'operationPreview.css', selector: ".kura-preview-status[data-state='placed']" }, bg: { token: '--bg-panel' } },
  { name: 'éxito de la vista previa sobre elevado', fg: { sheet: 'operationPreview.css', selector: ".kura-preview-status[data-state='placed']" }, bg: { token: '--bg-elevated' } },
  { name: 'error de la vista previa sobre panel', fg: { sheet: 'operationPreview.css', selector: ".kura-preview-status[data-state='error']" }, bg: { token: '--bg-panel' } },
  { name: 'error de la vista previa sobre elevado', fg: { sheet: 'operationPreview.css', selector: ".kura-preview-status[data-state='error']" }, bg: { token: '--bg-elevated' } },
];

/** Valor CSS del lado de un par: un token (`var(--x)`) o la declaración de la regla indicada. */
function valueOf(side: StatePair['fg']): string {
  if ('token' in side) return `var(${side.token})`;
  const value = declaration(readSheet(side.sheet), side.selector, side.prop ?? 'color');
  if (value === null) throw new Error(`Sin ${side.prop ?? 'color'} en ${side.selector} (${side.sheet})`);
  return value;
}

describe('colores de estado', () => {
  it('ninguna hoja usa --danger, --warning ni --success sin respaldo (no son tokens del tema)', () => {
    const used = listSheets().filter((f) => /var\(--(danger|warning|success)\s*\)/.test(readSheet(f)));
    expect(used).toEqual([]);
  });

  describe.each(THEMES)('tema %s', (theme) => {
    const vars = themeVars(studio, theme);
    it.each(['light', 'dark'] as ThemeMode[])('modo %s: cada texto de estado ≥ 4,5:1 contra su fondo', (mode) => {
      const failures: string[] = [];
      for (const pair of PAIRS) {
        const fg = resolveColor(valueOf(pair.fg), vars, mode);
        const bg = resolveColor(valueOf(pair.bg), vars, mode);
        if (!fg || !bg) {
          failures.push(`${pair.name}: color sin resolver (${valueOf(pair.fg)} sobre ${valueOf(pair.bg)})`);
          continue;
        }
        const ratio = contrastRatio(fg, bg);
        if (ratio < 4.5) failures.push(`${pair.name}: ${fg} sobre ${bg} = ${ratio.toFixed(2)}`);
      }
      expect(failures).toEqual([]);
    });
  });

  it('el contraste se calcula de verdad: un par conocido da su relación WCAG', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });
});
