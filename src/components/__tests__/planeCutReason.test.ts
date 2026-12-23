/**
 * @file src/components/__tests__/planeCutReason.test.ts
 * @description Motivo por el que no caben los conectores del Corte por plano: el máximo de cantidad se midió con las
 * medidas recomendadas, así que solo se nombra si las escritas son iguales o mayores.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { planeCutReason } from '../planeCutReason';

const suggestion = { feasible: true, size: 4, depth: 6, count: 2, maxSize: 9, maxDepth: 12, maxCount: 3, centers: [], zones: null };
const reason = (values: { size: number; depth: number; count: number }) => planeCutReason('es', { status: 'tooBig' }, suggestion, values);

describe('motivo de la cantidad de conectores', () => {
  it('con las medidas recomendadas o mayores dice el máximo', () => {
    expect(reason({ size: 4, depth: 6, count: 8 })).toContain('no caben 8 conectores separados (máximo 3)');
    expect(reason({ size: 5, depth: 6, count: 8 })).toContain('(máximo 3)');
  });

  it('con medidas más chicas no afirma un máximo que no midió', () => {
    expect(reason({ size: 1.5, depth: 6, count: 8 })).toContain('esta combinación no cabe en la sección');
    expect(reason({ size: 4, depth: 3, count: 8 })).toContain('esta combinación no cabe en la sección');
  });
});
