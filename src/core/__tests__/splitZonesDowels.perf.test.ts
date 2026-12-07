/**
 * @file src/core/__tests__/splitZonesDowels.perf.test.ts
 * @description «Dividir por zonas» con espigas en el muñeco: con una pared mínima menor que la por defecto, las uniones
 * cuya sección lo admite llevan espiga a lo largo de su normal y el armado no deja piezas trabadas. Va en el proyecto
 * `perf` (`npm run test:perf`) solo por su costo: complementa el criterio 4, que se prueba en `npm test` con las
 * opciones por defecto (`splitZonesOperations.test.ts`).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { makeObject } from '../../engine/__tests__/geometryTestUtils';
import { mannequinMesh } from '../../engine/zones/__tests__/zoneFixtures';
import { t } from '../../i18n';
import { parseSplitByZones } from '../bus/splitZonesSchema';
import type { OperationContext } from '../operations/operationTypes';
import { executeSplitByZones } from '../operations/splitZonesOperations';
import { createKeyedNaming } from '../scene/resultNames';
import { APP_BUILD_POLICY } from '../scene/sceneObjects';

const BED = { widthMm: 220, depthMm: 220, heightMm: 250 };

function context(): OperationContext {
  let n = 0;
  const naming = createKeyedNaming((key, params) => t('es', key, params), { color: (hex) => hex, structure: (_r, id) => id });
  return { policy: APP_BUILD_POLICY, newId: () => `p${++n}`, naming };
}

describe('dividir por zonas con espigas', () => {
  it('con una pared mínima menor, las uniones llevan espigas a lo largo de su normal y el armado no se traba', async () => {
    // Las secciones del muñeco (radio 6 a 8 mm) quedan bajo la pared mínima por defecto (8 mm): con 4 mm llevan espiga.
    const obj = { ...makeObject('muneco', await mannequinMesh()), name: 'Muñeco' };
    const request = parseSplitByZones({ objectId: obj.id, minWallForConnectorMm: 4 });
    const out = await executeSplitByZones(context(), {
      obj, recipe: request.recipe, resolve: { bed: request.bed }, execute: request.execute, bed: BED,
    });
    if (out.change === null) throw new Error('Pregunta inesperada por piezas abiertas');
    const { result } = out;
    const withDowel = result.joints.filter((j) => j.connectorCenters.length > 0);
    expect(withDowel.length).toBeGreaterThanOrEqual(3);
    for (const j of withDowel) expect(j.connector?.type).toBe('dowel');
    expect(result.assembly!.blocked).toEqual([]);
  }, 120_000);
});
