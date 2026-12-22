/**
 * @file src/styles/coloresDeEstado.test.ts
 * @description Guarda del lote M (contraste): ninguna hoja usa variables de estado sin definir (caían a un
 * color fijo ilegible en el tema claro), los enlaces no usan el color de texto sobre relleno y un éxito no usa el rojo de error.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';

interface NodeFs {
  readFileSync: (path: URL, encoding: 'utf8') => string;
  readdirSync: (path: URL) => string[];
}
const nodeFs = (globalThis as unknown as { process: { getBuiltinModule: (id: string) => NodeFs } }).process.getBuiltinModule('node:fs');
const dir = new URL('./', import.meta.url);
const sheets = nodeFs.readdirSync(dir).filter((f) => f.endsWith('.css'));
const read = (f: string) => nodeFs.readFileSync(new URL(f, dir), 'utf8');

describe('colores de estado (lote M)', () => {
  it('ninguna hoja usa --danger, --warning ni --success sin definirlos', () => {
    const defined = sheets.some((f) => /^\s*--(danger|warning|success)\s*:/m.test(read(f)));
    const used = sheets.filter((f) => /var\(--(danger|warning|success)(?![-\w])/.test(read(f)));
    expect(defined ? [] : used).toEqual([]);
  });

  it('el enlace «¿Unidad equivocada?» usa el acento y no el color de texto sobre relleno', () => {
    const css = read('unitDoubtLink.css');
    expect(css).toMatch(/\.kura-unit-doubt-link\s*\{[^}]*color:\s*var\(--accent-cyan\);/);
    expect(css).not.toMatch(/accent-cyan-fg/);
  });

  it('el estado «colocado» de la proyección va en verde, no en el rojo de error', () => {
    const css = read('operationPreview.css');
    expect(css).toMatch(/data-state='placed'\]\s*\{\s*color:\s*var\(--accent-green\)/);
  });

  it('las muestras de color llevan contorno con el color de texto secundario', () => {
    const css = read('lightContrast.css');
    expect(css).toMatch(/\.kura-swatch\s*\{\s*box-shadow:\s*inset 0 0 0 1px var\(--text-secondary\)/);
  });
});
