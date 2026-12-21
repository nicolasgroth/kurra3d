/**
 * @file src/store/__tests__/progressPhase.test.ts
 * @description Contrato de avance del cuadro de operación (`progressPhase.ts`): de cada fase del motor sale el avance
 * contable real (`done/total`) o «paso n de m» (`step`), nunca un porcentaje inventado, y el porcentaje no retrocede.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { phaseProgress, progressPatchForPhase } from '../progressPhase';
import type { BusyProgress } from '../storeTypes';

const base: BusyProgress = { name: 'x', phase: null, startedAt: 0, cancellable: true };

describe('phaseProgress', () => {
  it('cortes, pasadas de suavizado y guardado son avance contable', () => {
    expect(phaseProgress('cut:2/5')).toEqual({ done: 2, total: 5 });
    expect(phaseProgress('smooth:3/10')).toEqual({ done: 3, total: 10 });
    expect(phaseProgress('save:compress:40')).toEqual({ done: 40, total: 100 });
    expect(phaseProgress('save:write')).toEqual({ done: 100, total: 100 });
  });

  it('intentos de simplificar y fases con nombre son paso n de m, sin porcentaje', () => {
    expect(phaseProgress('simplify:3/12')).toEqual({ step: { index: 3, count: 12 } });
    expect(phaseProgress('repair:weld')).toEqual({ step: { index: 1, count: 3 } });
    expect(phaseProgress('repair:shells')).toEqual({ step: { index: 2, count: 3 } });
    expect(phaseProgress('repair:verify')).toEqual({ step: { index: 3, count: 3 } });
    expect(phaseProgress('open:decode')).toEqual({ step: { index: 1, count: 2 } });
    expect(phaseProgress('open:scene')).toEqual({ step: { index: 2, count: 2 } });
  });

  it('Comprobar encaje: preparar es el paso 1 de 2 y revisar pares el 2 de 2 con su conteo', () => {
    expect(phaseProgress('prepare:2/4')).toEqual({ step: { index: 1, count: 2 } });
    expect(phaseProgress('pair:3/8')).toEqual({ step: { index: 2, count: 2 }, done: 3, total: 8 });
  });

  it('sin fase o con una fase de un solo cálculo no hay avance', () => {
    expect(phaseProgress(null)).toEqual({});
    expect(phaseProgress('compute')).toEqual({});
    expect(phaseProgress('cut:9/3')).toEqual({});
  });
});

describe('progressPatchForPhase', () => {
  it('escribe la fase con su avance y borra el avance de la fase anterior', () => {
    const cut = { ...base, ...progressPatchForPhase(base, 'cut:1/4') };
    expect(cut).toMatchObject({ phase: 'cut:1/4', done: 1, total: 4 });
    const next = { ...cut, ...progressPatchForPhase(cut, 'compute') };
    expect(next.done).toBeUndefined();
    expect(next.total).toBeUndefined();
    expect(next.step).toBeUndefined();
  });

  it('el porcentaje nunca retrocede: si una fase reinicia el conteo, queda sin porcentaje', () => {
    const late = { ...base, ...progressPatchForPhase(base, 'smooth:8/10') };
    const restarted = { ...late, ...progressPatchForPhase(late, 'cut:1/10') };
    expect(restarted.done).toBeUndefined();
    expect(restarted.phase).toBe('cut:1/10');
    const ahead = { ...late, ...progressPatchForPhase(late, 'smooth:9/10') };
    expect(ahead.done).toBe(9);
  });

  it('la fase no toca el motivo de Cancelar apagado (lo fija quien conoce el tramo)', () => {
    const blocked = { ...base, cancelBlocked: 'progress.blocked.write' as const };
    expect({ ...blocked, ...progressPatchForPhase(blocked, 'compute') }.cancelBlocked).toBe('progress.blocked.write');
  });
});
