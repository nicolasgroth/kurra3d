/**
 * @file mcp-server/src/__tests__/splitZonesSchemaParity.test.ts
 * @description Paridad del esquema de `kura_detect_zones`: la entrada zod del servidor MCP y `parseDetectZones` del
 * bus aceptan y rechazan lo mismo (casos válidos e inválidos de cada campo y de cada edición), y los errores del bus
 * nombran el parámetro con su ruta (`edits[0].sensitivity`, `bed.widthMm`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { CommandError } from '../../../src/core/bus/commandErrors';
import { parseDetectZones } from '../../../src/core/bus/splitZonesSchema';
import { DETECT_ZONES_INPUT } from '../modules/splitZonesTools.js';

const zodSchema = z.object(DETECT_ZONES_INPUT);
const base = { objectId: 'muneco' };
const manyNames = Object.fromEntries(Array.from({ length: 65 }, (_, i) => [`z${i + 1}`, 'x']));

const CASES: Array<[string, Record<string, unknown>, boolean]> = [
  ['mínimo', base, true],
  ['todo', { ...base, method: 'seams', sensitivity: 0.2, bed: { widthMm: 200, depthMm: 200, heightMm: 200, marginMm: 3 }, names: { z1: 'Núcleo' }, meshFingerprint: 'abc' }, true],
  ['ediciones válidas', { ...base, edits: [{ type: 'merge', zones: ['z1', 'z2'] }, { type: 'redivide', zone: 'z2.1', sensitivity: 0.05 }, { type: 'cut', zone: 'z3', axis: 'z', positionMm: 20, tiltDeg: [5, -5] }, { type: 'rename', zone: 'z1', name: 'Torso' }] }, true],
  ['sensibilidad fuera de rango', { ...base, sensitivity: 2 }, false],
  ['método desconocido', { ...base, method: 'magic' }, false],
  ['id de zona inválido', { ...base, edits: [{ type: 'rename', zone: 'zona1', name: 'x' }] }, false],
  ['unir una sola zona', { ...base, edits: [{ type: 'merge', zones: ['z1'] }] }, false],
  ['edición desconocida', { ...base, edits: [{ type: 'explode', zone: 'z1' }] }, false],
  ['campo extra en una edición', { ...base, edits: [{ type: 'rename', zone: 'z1', name: 'x', color: 'red' }] }, false],
  ['sensibilidad de redividir fuera de rango', { ...base, edits: [{ type: 'redivide', zone: 'z1', sensitivity: 5 }] }, false],
  ['corte sin posición', { ...base, edits: [{ type: 'cut', zone: 'z1', axis: 'z' }] }, false],
  ['corte con eje inválido', { ...base, edits: [{ type: 'cut', zone: 'z1', axis: 'w', positionMm: 1 }] }, false],
  ['inclinación fuera de rango', { ...base, edits: [{ type: 'cut', zone: 'z1', axis: 'z', positionMm: 1, tiltDeg: [90, 0] }] }, false],
  ['nombre solo con espacios', { ...base, edits: [{ type: 'rename', zone: 'z1', name: '   ' }] }, false],
  ['nombre con control', { ...base, names: { z1: 'a\u0007b' } }, false],
  ['nombre demasiado largo', { ...base, names: { z1: 'x'.repeat(500) } }, false],
  ['nombre en blanco en names', { ...base, names: { z1: '  ' } }, false],
  ['demasiados nombres', { ...base, names: manyNames }, false],
  ['clave de names inválida', { ...base, names: { cabeza: 'x' } }, false],
  ['cama incompleta', { ...base, bed: { widthMm: 200, depthMm: 200 } }, false],
  ['cama fuera de rango', { ...base, bed: { widthMm: -1, depthMm: 200, heightMm: 200 } }, false],
  ['campo extra en la cama', { ...base, bed: { widthMm: 200, depthMm: 200, heightMm: 200, x: 1 } }, false],
  ['huella demasiado larga', { ...base, meshFingerprint: 'f'.repeat(65) }, false],
  ['sin objeto', {}, false],
];

const parserAccepts = (p: Record<string, unknown>) => {
  try {
    parseDetectZones(p);
    return true;
  } catch (e) {
    if (e instanceof CommandError) return false;
    throw e;
  }
};

describe('kura_detect_zones: zod y parseDetectZones aceptan lo mismo', () => {
  it.each(CASES)('%s', (_name, args, valid) => {
    expect(zodSchema.safeParse(args).success).toBe(valid);
    expect(parserAccepts(args)).toBe(valid);
  });

  it('los errores del bus nombran la ruta del parámetro', () => {
    const paramOf = (p: Record<string, unknown>) => {
      try {
        parseDetectZones(p);
      } catch (e) {
        return (e as CommandError).params.param;
      }
      return null;
    };
    expect(paramOf({ ...base, edits: [{ type: 'redivide', zone: 'z1', sensitivity: 5 }] })).toBe('edits[0].sensitivity');
    expect(paramOf({ ...base, edits: [{ type: 'cut', zone: 'z1', axis: 'w', positionMm: 1 }] })).toBe('edits[0].axis');
    expect(paramOf({ ...base, edits: [{ type: 'cut', zone: 'z1', axis: 'z', positionMm: 1e9 }] })).toBe('edits[0].positionMm');
    expect(paramOf({ ...base, edits: [{ type: 'explode' }] })).toBe('edits[0].type');
    expect(paramOf({ ...base, bed: { widthMm: -1, depthMm: 200, heightMm: 200 } })).toBe('bed.widthMm');
  });
});
