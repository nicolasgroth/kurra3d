/**
 * @file src/engine/zones/__tests__/zonesProgress.test.ts
 * @description «Dividir por zonas» informa su avance por fases (topología, copia reducida si hace falta, detección,
 * ediciones y plan); con la detección base guardada, la fase de detección no aparece.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { resolveZones } from '../resolveZones';
import { createZonesBaseCache } from '../zoneBaseCache';
import { boxWithNubMesh } from './zoneFixtures';

describe('avance de detect_zones', () => {
  it('informa las fases en orden y salta la detección si está guardada', async () => {
    // Las fases no dependen del tamaño: basta una malla chica (unos 6 mil triángulos) y una copia de 2 mil.
    const obj = makeObject('caja', await boxWithNubMesh());
    const cache = createZonesBaseCache();
    const phases: string[] = [];
    const recipe = { method: 'branches' as const, sensitivity: 0.1, edits: [] };
    await resolveZones(obj, recipe, { cache, onProgress: (p) => phases.push(p) });
    expect(phases).toEqual(['zones:topology', 'zones:detect', 'zones:edits', 'zones:plan']);
    phases.length = 0;
    await resolveZones(obj, recipe, { cache, onProgress: (p) => phases.push(p) });
    expect(phases).toEqual(['zones:topology', 'zones:edits', 'zones:plan']);
    phases.length = 0;
    await resolveZones(obj, recipe, { proxyTriangles: 2_000, onProgress: (p) => phases.push(p) });
    expect(phases).toEqual(['zones:topology', 'zones:proxy', 'zones:detect', 'zones:edits', 'zones:plan']);
  }, 60_000);
});
