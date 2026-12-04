/**
 * @file mcp-server/src/__tests__/splitJointOptionsParity.test.ts
 * @description Opciones de unión, marcas y fragmentos compartidas: `kura_split_for_bed` y `kura_split_by_zones`
 * publican los mismos valores por defecto, los de la fuente única `SPLIT_JOINT_DEFAULTS`, y con ellos arman el mismo
 * conector y las mismas opciones de ejecución.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { jointConnector, jointExecuteOptions, SPLIT_JOINT_DEFAULTS } from '../../../src/core/bus/splitJointOptions';
import { parseSplitByZones, SPLIT_BY_ZONES_SCHEMA } from '../../../src/core/bus/splitZonesSchema';
import { registerSplitModuleTools } from '../modules/splitTools.js';
import type { KuraToolContext } from '../toolDispatch.js';

/** El esquema de entrada que `kura_split_for_bed` registra en el servidor MCP. */
function splitForBedSchema(): z.ZodObject<z.ZodRawShape> {
  const shapes = new Map<string, z.ZodRawShape>();
  const server = { registerTool: (tool: string, def: { inputSchema?: unknown }) => { shapes.set(tool, def.inputSchema as z.ZodRawShape); return {} as never; } };
  registerSplitModuleTools(server, {} as KuraToolContext);
  return z.object(shapes.get('kura_split_for_bed')!);
}

const KEYS = Object.keys(SPLIT_JOINT_DEFAULTS) as Array<keyof typeof SPLIT_JOINT_DEFAULTS>;
const pickJoint = (o: Record<string, unknown>) => Object.fromEntries(KEYS.map((k) => [k, o[k]]));
const noRect = () => {
  throw new Error('sin imán rectangular');
};

describe('opciones de unión de kura_split_for_bed y kura_split_by_zones', () => {
  it('las dos herramientas publican los valores por defecto de la misma fuente', () => {
    const forBed = splitForBedSchema().parse({ objectId: 'a' }) as Record<string, unknown>;
    const byZones = SPLIT_BY_ZONES_SCHEMA.parse({ objectId: 'a' }) as Record<string, unknown>;
    expect(pickJoint(forBed)).toEqual(SPLIT_JOINT_DEFAULTS);
    expect(pickJoint(byZones)).toEqual(SPLIT_JOINT_DEFAULTS);
  });

  it('con los valores por defecto arman el mismo conector y las mismas opciones de ejecución', () => {
    const forBed = splitForBedSchema().parse({ objectId: 'a' }) as Parameters<typeof jointConnector>[0];
    const fromBed = jointExecuteOptions(forBed, jointConnector(forBed, noRect));
    expect(parseSplitByZones({ objectId: 'a' }).execute).toEqual(fromBed);
    expect(fromBed.connector).toMatchObject({ type: SPLIT_JOINT_DEFAULTS.connectorType, depth: SPLIT_JOINT_DEFAULTS.connectorDepth });
  });
});
