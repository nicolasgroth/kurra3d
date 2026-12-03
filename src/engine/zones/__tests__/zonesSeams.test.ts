/**
 * @file src/engine/zones/__tests__/zonesSeams.test.ts
 * @description Criterio 2 de «Dividir por zonas» (lote 1): la pieza mecánica (caja de 60 mm con tres cilindros
 * salientes) por costuras da 4 zonas y sus 3 fronteras son planas (RMS bajo 0,05 mm).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { resolveZonesForMesh } from '../resolveZones';
import { mechanicalMesh } from './zoneFixtures';
import { zoneAt, zoneComponents } from './zoneTestUtils';

describe('zonas por costuras en la pieza mecánica', () => {
  it('da 4 zonas (caja y tres cilindros) con 3 fronteras planas', async () => {
    const mesh = await mechanicalMesh();
    const result = await resolveZonesForMesh(mesh, { method: 'seams', sensitivity: 0.1, edits: [] }, {}, makeObject('pieza', mesh));
    expect(result.zones).toHaveLength(4);
    const box = zoneAt(mesh, result, [0, 0, -30]);
    const cylinders = [zoneAt(mesh, result, [0, 0, 54]), zoneAt(mesh, result, [49, 0, 0]), zoneAt(mesh, result, [0, -49, 0])];
    expect(new Set([box, ...cylinders]).size).toBe(4);
    result.zones.forEach((_, i) => expect(zoneComponents(mesh, result.labels, i)).toBe(1));
    expect(result.boundaries).toHaveLength(3);
    for (const b of result.boundaries) {
      expect(b.zones).toContain(box);
      expect(b.rmsMm).toBeLessThan(0.05);
      expect(b.flat).toBe(true);
      expect(b.status).toBe('ok');
    }
  }, 60_000);
});
