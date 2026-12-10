/**
 * @file src/engine/__tests__/fitCheckThicknessDiag.test.ts
 * @description Los dos defectos que reprodujo el diagnóstico del lote `fix/encaje-espesor-real` (criterio 1), ahora
 * como guarda: (a) un solape microscópico entre cajas giradas, de espesor 0,0001 mm y zona de varios milímetros, salía
 * como choque de «0 mm³» con un «separa» del tamaño de la caja; (b) un solape en lámina de 1 mm entre cajas giradas
 * salía con la profundidad del lado menor de la caja de la zona (5,87 mm). Piezas generadas, sin modelos reales.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { MeshData, SceneObject, Vec3 } from '../../types/kura';
import { createPrimitiveMesh } from '../primitives';
import { runFitCheck } from '../fitCheck';
import { makeObject } from './geometryTestUtils';

const TURN: Vec3 = [Math.PI / 6, Math.PI / 6, 0];

/** Dos cubos de `size` mm con el mismo giro, B corrido en el eje X propio `size − overlap` mm. */
async function turnedPair(size: number, overlapMm: number): Promise<[SceneObject, SceneObject]> {
  const mesh: MeshData = await createPrimitiveMesh('box', { width: size, height: size, depth: size });
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...TURN, 'XYZ'));
  const shift = new THREE.Vector3(size - overlapMm, 0, 0).applyQuaternion(q);
  return [
    makeObject('A', mesh, { name: 'A', rotation: TURN }),
    makeObject('B', mesh, { name: 'B', rotation: TURN, position: [shift.x, shift.y, shift.z] }),
  ];
}

describe('Comprobar encaje: diagnóstico del espesor del solape', () => {
  it('(a) cajas giradas solapadas 0,0001 mm no son choque', async () => {
    const r = await runFitCheck({ objects: await turnedPair(6, 0.0001) });
    const p = r.pairs[0];
    expect(p.status).not.toBe('interferes');
  });

  it('(b) cajas giradas solapadas 1 mm: la profundidad es 1 mm (±5 %)', async () => {
    const r = await runFitCheck({ objects: await turnedPair(10, 1) });
    const p = r.pairs[0];
    expect(p.status).toBe('interferes');
    expect(p.interference!.depthMm).toBeGreaterThan(0.95);
    expect(p.interference!.depthMm).toBeLessThan(1.05);
  });
});
