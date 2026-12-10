/**
 * @file src/engine/__tests__/fitCheckContactPoint.test.ts
 * @description Comprobar encaje: un par en contacto (holgura 0) informa un punto sobre el contacto, nunca el origen.
 * Con caras coplanares que se tocan, `closestPointToGeometry` de three-mesh-bvh da distancia 0 con el segmento de
 * cruce en (0, 0, 0); el informe no debe llevar ese punto falso ni en `closest` ni en el consejo. Casos: cubos que
 * se solapan 0,005 mm (contacto bajo el mínimo, con intersección) y cubos que se tocan justo (sin volumen común; ya
 * fallaba antes del lote), lejos del origen.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../types/kura';
import { createPrimitiveMesh } from '../primitives';
import { runFitCheck } from '../fitCheck';
import { makeObject } from './geometryTestUtils';

/**
 * Cubo de 10 mm lejos del origen (interno 100, 0, 50) y un cubo de 4 mm apoyado en su cara +X, metido `overlap` mm.
 * Las caras que se tocan son coplanares: es el caso en que three-mesh-bvh no llena los puntos.
 */
async function touching(overlapMm: number) {
  const big = await createPrimitiveMesh('box', { width: 10, height: 10, depth: 10 });
  const small = await createPrimitiveMesh('box', { width: 4, height: 4, depth: 4 });
  return [
    makeObject('A', big, { name: 'A', position: [100, 0, 50] }),
    makeObject('B', small, { name: 'B', position: [107 - overlapMm, 1, 51] }),
  ];
}

/**
 * El punto (ejes del usuario) cae sobre la cara de contacto, la del cubo chico: X ≈ 105, Y en −53..−49 (fondo = −Z
 * interno), Z en 1..5.
 */
function expectOnContact(p: Vec3) {
  expect(p[0]).toBeGreaterThan(104.9);
  expect(p[0]).toBeLessThan(105.1);
  expect(p[1]).toBeGreaterThanOrEqual(-53.01);
  expect(p[1]).toBeLessThanOrEqual(-48.99);
  expect(p[2]).toBeGreaterThanOrEqual(0.99);
  expect(p[2]).toBeLessThanOrEqual(5.01);
}

describe('Comprobar encaje: punto de un par en contacto', () => {
  it.each([
    ['solapados 0,005 mm (contacto bajo el mínimo)', 0.005],
    ['tocándose justo (sin volumen común)', 0],
  ])('cubos %s: «Justo» con holgura 0 y el punto sobre el contacto', async (_label, overlap) => {
    const p = (await runFitCheck({ objects: await touching(overlap) })).pairs[0];
    expect(p.status).toBe('tight');
    expect(p.clearanceMm).toBe(0);
    expectOnContact(p.closest!.onA);
    expectOnContact(p.closest!.onB);
    const { x, y, z } = p.recommendation!.params as Record<string, number>;
    expectOnContact([x, y, z]);
  });
});
