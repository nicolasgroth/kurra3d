/**
 * @file src/components/__tests__/progressPhaseLabels.test.ts
 * @description Nombres y fases del cuadro de operación en los 6 idiomas: toda operación que toma la barra (las de
 * `runExclusive` del store, sus familias con nombre armado y los análisis de `backgroundProgress`) tiene nombre propio
 * —nunca «Procesando»— y cada fase que informa el motor o el store se dice en palabras.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { t } from '../../i18n';
import { SUPPORTED_LANGUAGES, type PrimitiveType } from '../../types/kura';
import { cancelBlockedText, operationLabel, progressPhaseText, progressStepText } from '../viewport/progressPhaseLabels';

const sources = import.meta.glob(['../../store/**/*.ts', '!../../store/**/__tests__/**', '!../../store/**/*.test.ts'], {
  query: '?raw', import: 'default', eager: true,
}) as Record<string, string>;

/** Nombres literales que toman la barra: `runExclusive('x'`, `computeAskApply(ctx, { name: 'x'`, `busyName: 'x'` y `run('x'` de recetas. */
function literalBusyNames(): string[] {
  const names = new Set<string>();
  for (const text of Object.values(sources)) {
    for (const m of text.matchAll(/runExclusive\(\s*'([a-z_0-9:]+)'/g)) names.add(m[1]);
    for (const m of text.matchAll(/computeAskApply(?:<[^(]*>)?\(\w+, \{\s*name: '([a-z_0-9]+)'/g)) names.add(m[1]);
    for (const m of text.matchAll(/busyName: '([a-z_0-9]+)'/g)) names.add(m[1]);
    for (const m of text.matchAll(/\brun\('([a-z_0-9]+)'/g)) names.add(m[1]);
    for (const m of text.matchAll(/trackBackground\(\s*'([a-z_0-9]+)'/g)) names.add(m[1]);
    for (const m of text.matchAll(/track\('([a-z_0-9]+)'/g)) names.add(m[1]);
  }
  return [...names];
}

const PRIMITIVES: PrimitiveType[] = ['box', 'cylinder', 'tube', 'sphere', 'cone', 'torus', 'prism', 'text'];
const FAMILIES = [
  'boolean:union', 'boolean:subtract', 'boolean:intersect',
  ...PRIMITIVES,
  ...(['positive', 'negative'] as const).flatMap((mode) => [...PRIMITIVES, 'disc'].map((type) => `modular_${mode}_${type}`)),
  'import_module_positive', 'import_module_negative',
  'project_save', 'project_open', 'export',
];

const PHASES = [
  'init', 'compute', 'connectors:check',
  'repair:weld', 'repair:shells', 'repair:verify',
  'smooth:3/10', 'smooth:check',
  'detail:prepare', 'detail:refine:2/5', 'detail:guard', 'detail:protect:2', 'detail:verify',
  'zones:topology', 'zones:proxy', 'zones:detect', 'zones:edits', 'zones:plan',
  'prepare:1/3', 'pair:2/5',
  'cut:1/3', 'simplify:1/1', 'simplify:verify', 'simplify:3/12',
  'save:prepare', 'save:encode:20', 'save:write',
  'open:decode', 'open:scene', 'export:build', 'export:write', 'fit:measure', 'orient:candidates',
];

describe('nombres de operación', () => {
  const names = [...new Set([...literalBusyNames(), ...FAMILIES])];

  it('encuentra las operaciones del store (la búsqueda no quedó vacía)', () => {
    expect(names).toEqual(expect.arrayContaining(['repair', 'smooth', 'split_for_bed', 'orient', 'fit_to_bed', 'magnet_pocket', 'import_mesh', 'fit_check']));
  });

  for (const { code } of SUPPORTED_LANGUAGES) {
    it(`${code}: ninguna sale como «Procesando»`, () => {
      const generic = t(code, 'progress.op.generic');
      const missing = names.filter((name) => operationLabel(code, name) === generic);
      expect(missing).toEqual([]);
    });
  }
});

describe('fases en palabras', () => {
  for (const { code } of SUPPORTED_LANGUAGES) {
    it(`${code}: cada fase conocida tiene texto`, () => {
      const missing = PHASES.filter((phase) => !progressPhaseText(code, phase));
      expect(missing).toEqual([]);
    });
  }

  for (const { code } of SUPPORTED_LANGUAGES) {
    it(`${code}: Ahuecar y Corte por plano dicen qué hacen en vez del «Calculando» genérico`, () => {
      const generic = progressPhaseText(code, 'compute');
      expect(progressPhaseText(code, 'compute', 'hollow')).not.toBe(generic);
      expect(progressPhaseText(code, 'compute', 'plane_cut')).not.toBe(generic);
      expect(progressPhaseText(code, 'compute', 'smooth')).toBe(generic);
    });
  }

  it('una fase desconocida no inventa texto', () => {
    expect(progressPhaseText('es', 'algo:raro')).toBeNull();
    expect(progressPhaseText('es', null)).toBeNull();
  });

  it('paso n de m y motivo de Cancelar apagado', () => {
    expect(progressStepText('es', { index: 2, count: 3 })).toBe('Paso 2 de 3');
    expect(cancelBlockedText('es', 'progress.blocked.write')).toMatch(/escribe/);
    expect(cancelBlockedText('es', 'clave.que.no.existe')).toBeNull();
  });
});
