/**
 * @file src/core/recipes/__tests__/runThreadWarnings.test.ts
 * @description Una receta con el paso `create_thread` recibe los avisos de la rosca (`THREAD_LOW_GRIP`) por ser la misma
 * operación que usan el diálogo y el Command Bus; con la holgura por defecto no trae ninguno.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { runRecipe } from '../run/executeRecipe';
import { minimal } from './fixtures';
import { expectOk, testContext } from './runSupport';

const nut = (args: Record<string, unknown>) => runRecipe(testContext(), {
  recipe: {
    ...minimal(),
    steps: [{ id: 'nut', op: 'create_thread', args: { kind: 'nut', diameterMm: 8, ...args } }],
    outputs: [{ ref: '@nut', name: 'Tuerca' }],
  },
  answers: {},
  options: { language: 'es' },
});

describe('receta con una rosca', () => {
  it('si la holgura casi no deja agarre, el aviso llega con el resultado', async () => {
    const result = expectOk(await nut({ clearanceMm: 1 }));
    expect(result.change.warnings).toEqual([{ code: 'THREAD_LOW_GRIP', params: { clearanceMm: 1, percent: 0, maxClearanceMm: 0.7 } }]);
  });

  it('con la holgura por defecto, también en un paso fino, no hay avisos', async () => {
    for (const args of [{}, { pitchMm: 0.25 }]) expect(expectOk(await nut(args)).change.warnings).toEqual([]);
  });
});
