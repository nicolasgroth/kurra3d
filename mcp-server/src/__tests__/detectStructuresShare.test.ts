/**
 * @file mcp-server/src/__tests__/detectStructuresShare.test.ts
 * @description `detectStructures` del motor sin interfaz da el mismo porcentaje por parte que la app
 * (volumen si todas las partes son cerradas): dos cubos sueltos de 20 y 10 mm salen 88,89 % y 11,11 %.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import * as engine from '../../../src/engine/index';
import { KuraHeadlessEngine } from '../headlessEngine.js';

describe('kura_detect_structures: porcentaje por parte', () => {
  it('dos cubos sueltos de 20 y 10 mm: 88,89 % y 11,11 %, igual que el motor de la app', async () => {
    const h = new KuraHeadlessEngine();
    const big = await h.createPrimitive({ primitiveType: 'box', params: { width: 20, height: 20, depth: 20 } });
    const small = await h.createPrimitive({ primitiveType: 'box', params: { width: 10, height: 10, depth: 10 }, position: [40, 0, 0] });
    const { object } = await h.booleanOperation({ targetId: big.id, toolIds: [small.id], operation: 'union' });
    const seg = await h.detectStructures(object.id);
    const ref = await engine.detectStructuralRegions(h.getObject(object.id));
    expect(seg.regions).toHaveLength(2);
    expect(seg.regions.map((r) => r.percentOfModel).sort((a, b) => b - a)).toEqual([88.89, 11.11]);
    expect(seg.regions.every((r) => r.percentBasis === 'volume')).toBe(true);
    expect(seg.regions.map((r) => r.percentOfModel)).toEqual(ref.regions.map((r) => r.percentOfModel));
    expect(seg.regions.map((r) => r.triangleCount)).toEqual(ref.regions.map((r) => r.triangleCount));
  });
});
