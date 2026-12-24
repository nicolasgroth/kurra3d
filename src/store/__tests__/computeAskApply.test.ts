/**
 * @file src/store/__tests__/computeAskApply.test.ts
 * @description Orden de `computeAskApply`: calcula una sola vez, pregunta con el bloqueo suelto y solo si el resultado
 * cambia la pieza, y aplica lo ya calculado; sin nada que preguntar toma el bloqueo una sola vez.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { computeAskApply } from '../computeAskApply';
import type { RunExclusive } from '../exclusiveOperation';

interface Setup {
  asks?: boolean;
  /** Respuesta del cuadro; `null`: `confirm` ya no tiene nada que preguntar. */
  answer?: boolean | null;
  computed?: number | null;
  changes?: boolean;
}

/** Corre con dobles y devuelve lo que pasó, en orden. */
async function run({ asks = true, answer = true, computed = 7, changes = true }: Setup) {
  const log: string[] = [];
  const runExclusive: RunExclusive = async (name, _fallback, fn) => {
    log.push(`toma ${name}`);
    const out = await fn();
    log.push('suelta');
    return out;
  };
  const paramsLoss = {
    asks: () => asks,
    confirm: () => {
      log.push('pregunta');
      return answer === null ? null : Promise.resolve(answer);
    },
  };
  const out = await computeAskApply<number, string>({ paramsLoss, runExclusive }, {
    name: 'op',
    fallback: 'nada',
    request: { operation: 'rediseno.action.smooth', pieces: [] },
    compute: async () => (log.push('calcula'), computed),
    changes: () => changes,
    apply: async (result) => (log.push(`aplica ${result}`), 'hecho'),
  });
  return { out, log };
}

describe('computeAskApply', () => {
  it('sin nada que preguntar, todo en un solo bloqueo', async () => {
    expect(await run({ asks: false })).toEqual({ out: 'hecho', log: ['toma op', 'calcula', 'aplica 7', 'suelta'] });
    expect(await run({ asks: false, computed: null })).toEqual({ out: 'nada', log: ['toma op', 'calcula', 'suelta'] });
  });

  it('con algo que perder, calcula una vez, pregunta sin el bloqueo y aplica lo calculado', async () => {
    const all = ['toma op', 'calcula', 'suelta', 'pregunta', 'toma op', 'aplica 7', 'suelta'];
    expect(await run({})).toEqual({ out: 'hecho', log: all });
    expect(await run({ answer: null })).toEqual({ out: 'hecho', log: all });
  });

  it('si el resultado no cambia la pieza no pregunta: `apply` informa', async () => {
    expect(await run({ changes: false })).toEqual({ out: 'hecho', log: ['toma op', 'calcula', 'suelta', 'toma op', 'aplica 7', 'suelta'] });
  });

  it('decir que no, o no tener resultado, termina ahí', async () => {
    expect(await run({ answer: false })).toEqual({ out: 'nada', log: ['toma op', 'calcula', 'suelta', 'pregunta'] });
    expect(await run({ computed: null })).toEqual({ out: 'nada', log: ['toma op', 'calcula', 'suelta'] });
  });
});
