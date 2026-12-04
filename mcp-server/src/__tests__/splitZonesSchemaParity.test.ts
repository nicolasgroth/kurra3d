/**
 * @file mcp-server/src/__tests__/splitZonesSchemaParity.test.ts
 * @description Esquemas únicos de `kura_detect_zones` y `kura_split_by_zones`: cada herramienta MCP publica el mismo
 * esquema zod con el que valida el bus (`DETECT_ZONES_SCHEMA`, `SPLIT_BY_ZONES_SCHEMA`), así que los dos aceptan y
 * rechazan lo mismo (casos válidos e inválidos de cada campo y de cada edición, también los que antes divergían: campo
 * extra arriba, `null` y la clave `__proto__`; y las opciones de unión de `split_by_zones`), y los errores del bus
 * nombran el parámetro con su ruta (`edits[0].sensitivity`, `bed.widthMm`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { CommandError } from '../../../src/core/bus/commandErrors';
import { DETECT_ZONES_SCHEMA, parseDetectZones, parseSplitByZones, SPLIT_BY_ZONES_SCHEMA } from '../../../src/core/bus/splitZonesSchema';
import { registerSplitZonesTools } from '../modules/splitZonesTools.js';
import type { KuraToolContext } from '../toolDispatch.js';

/** El esquema que la herramienta `name` registra en el servidor MCP. */
function registeredSchema(name: string): unknown {
  const schemas = new Map<string, unknown>();
  const server = { registerTool: (tool: string, def: { inputSchema?: unknown }) => { schemas.set(tool, def.inputSchema); return {} as never; } };
  registerSplitZonesTools(server, {} as KuraToolContext);
  return schemas.get(name);
}

const zodSchema = DETECT_ZONES_SCHEMA;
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
  ['campo extra arriba', { ...base, bogus: 1 }, false],
  ['ediciones en null', { ...base, edits: null }, false],
  ['cama en null', { ...base, bed: null }, false],
  ['método en null', { ...base, method: null }, false],
  ['clave __proto__ en names (se descarta)', { ...base, names: JSON.parse('{"__proto__": "x", "z1": "Torso"}') as Record<string, unknown> }, true],
  ['id de zona con muchos dígitos y niveles', { ...base, edits: [{ type: 'rename', zone: 'z12345.1.3.10.2.1.1.1.1.1.1', name: 'x' }] }, true],
  ['id de zona con punto al final', { ...base, edits: [{ type: 'rename', zone: 'z2.', name: 'x' }] }, false],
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
  it('la herramienta MCP publica el mismo esquema con el que valida el bus', () => {
    expect(registeredSchema('kura_detect_zones')).toBe(DETECT_ZONES_SCHEMA);
  });

  it.each(CASES)('%s', (_name, args, valid) => {
    expect(zodSchema.safeParse(args).success).toBe(valid);
    expect(parserAccepts(args)).toBe(valid);
  });

  it('una clave __proto__ en names no llega a la receta ni toca prototipos', () => {
    const request = parseDetectZones({ ...base, names: JSON.parse('{"__proto__": "x", "z1": "Torso"}') as Record<string, unknown> });
    expect(request.recipe.names).toEqual({ z1: 'Torso' });
    expect(Object.hasOwn(request.recipe.names!, '__proto__')).toBe(false);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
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
    expect(paramOf({ ...base, bogus: 1 })).toBe('bogus');
    expect(paramOf({ ...base, bed: { widthMm: 200, depthMm: 200, heightMm: 200, x: 1 } })).toBe('bed.x');
  });
});

const SPLIT_CASES: Array<[string, Record<string, unknown>, boolean]> = [
  ['solo la receta (valores por defecto)', base, true],
  ['opciones de unión', { ...base, dryRun: true, detail: true, connectorType: 'peg', connectorSize: 3, tolerance: 0.3, connectorCount: 3, labels: 'engraved', minFragmentMm3: 500, reinforceWeakJoints: true }, true],
  ['imán redondo', { ...base, connectorType: 'magnet', magnetDiameterMm: 6, magnetCount: 'auto' }, true],
  ['conector desconocido', { ...base, connectorType: 'glue' }, false],
  ['tamaño de conector fuera de rango', { ...base, connectorSize: 1e6 }, false],
  ['fragmento mínimo fuera de rango', { ...base, minFragmentMm3: -1 }, false],
  ['campo de Dividir que no aplica', { ...base, maxPieces: 4 }, false],
  ['receta inválida', { ...base, sensitivity: 2, connectorType: 'dowel' }, false],
];

const splitParserAccepts = (p: Record<string, unknown>) => {
  try {
    parseSplitByZones(p);
    return true;
  } catch (e) {
    if (e instanceof CommandError) return false;
    throw e;
  }
};

describe('kura_split_by_zones: zod y parseSplitByZones aceptan lo mismo', () => {
  it('la herramienta MCP publica el mismo esquema con el que valida el bus', () => {
    expect(registeredSchema('kura_split_by_zones')).toBe(SPLIT_BY_ZONES_SCHEMA);
  });

  it.each(SPLIT_CASES)('%s', (_name, args, valid) => {
    expect(SPLIT_BY_ZONES_SCHEMA.safeParse(args).success).toBe(valid);
    expect(splitParserAccepts(args)).toBe(valid);
  });

  it('valores por defecto de kura_split_for_bed: espiga, sin marcas, fragmento de 2000 mm³', () => {
    const r = parseSplitByZones(base);
    expect(r.dryRun).toBe(false);
    expect(r.execute.connector).toMatchObject({ type: 'dowel', sizeAuto: true, depth: 6, tolerance: 0.25, count: 2 });
    expect(r.execute).toMatchObject({ labels: 'none', minFragmentMm3: 2000, reinforceWeakJoints: false });
    expect(parseSplitByZones({ ...base, connectorType: 'none' }).execute.connector).toBeNull();
  });

  it('un imán rectangular sin ancho es un error con su parámetro', () => {
    expect(SPLIT_BY_ZONES_SCHEMA.safeParse({ ...base, connectorType: 'magnet', magnetShape: 'rect' }).success).toBe(true);
    expect(() => parseSplitByZones({ ...base, connectorType: 'magnet', magnetShape: 'rect' })).toThrow(CommandError);
  });
});
