/**
 * @file src/components/__tests__/planeCutReason.test.ts
 * @description Motivo por el que no caben los conectores del Corte por plano: el máximo de cantidad se midió con las
 * medidas recomendadas, así que solo se nombra si las escritas son iguales o mayores.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { ConnectorLimits } from '../../engine/cutConnectorSuggest';
import { planeCutReason } from '../planeCutReason';

const suggestion = { feasible: true, size: 4, depth: 6, count: 2, centers: [], zones: null };
const values = { size: 5, depth: 7, count: 8 };
const reason = (limits: Partial<ConnectorLimits>, found: typeof suggestion | null = suggestion) =>
  planeCutReason('es', { status: 'tooBig' }, found, { size: null, depth: null, count: null, ...limits }, values);

describe('motivo cuando los conectores no caben', () => {
  it('nombra la medida que basta con bajar y hasta cuánto', () => {
    expect(reason({ size: 4 })).toContain('el tamaño no cabe en la sección (máximo Ø8 mm)');
    expect(reason({ depth: 5.5 })).toContain('la profundidad no cabe en la pieza (máximo 5,5 mm)');
    expect(reason({ count: 3 })).toContain('no caben 8 conectores separados (máximo 3)');
  });

  it('también cuando la búsqueda de recomendados no se hizo', () => {
    expect(reason({ count: 3 }, null)).toContain('(máximo 3)');
  });

  it('si ninguna alcanza por sí sola, o el máximo no está por debajo de lo escrito, habla de la combinación', () => {
    expect(reason({})).toContain('esta combinación no cabe en la sección');
    expect(reason({ size: 5, depth: 9 })).toContain('esta combinación no cabe en la sección');
  });
});
