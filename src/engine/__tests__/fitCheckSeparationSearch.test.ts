/**
 * @file src/engine/__tests__/fitCheckSeparationSearch.test.ts
 * @description Búsqueda de «separa» de «Comprobar encaje» (ronda 2 del lote `fix/encaje-espesor-real`): un movimiento
 * libera con el mismo criterio que clasifica un choque (espesor real bajo el mínimo es contacto), el tope de pruebas
 * vuelve a la cota segura, la cancelación se revisa entre pruebas, la cifra se redondea hacia arriba a la centésima y
 * la holgura deseada queda entera salvo que ninguna dirección la logre (caras que siguen apoyadas). Piezas generadas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import type { Manifold } from 'manifold-3d';
import { describe, expect, it } from 'vitest';
import { initManifoldEngine } from '../manifoldKernel';
import { FitCheckCancelledError, runFitCheck } from '../fitCheck';
import { interferenceRecommendation } from '../fitCheck/fitRecommendations';
import { MAX_SEPARATION_PROBES, shortestSeparation, type SeparationSolids } from '../fitCheck/separationSearch';
import type { PreparedBody } from '../fitCheck/fitBodies';
import { separateAndRecheck, solidObject as solid } from './fitCheckTestUtils';

function bvhOf(m: Manifold): MeshBVH {
  const mesh = m.getMesh();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(mesh.vertProperties), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(mesh.triVerts), 1));
  return new MeshBVH(g);
}

/** Sólidos del par con sus superficies y un contador de las pruebas de intersección. */
function solidsOf(a: Manifold, b: Manifold) {
  const counter = { probes: 0 };
  const surfaces = [bvhOf(a), bvhOf(b)] as const;
  const solids: SeparationSolids = { a, b, surfaces: () => surfaces, beforeProbe: () => void counter.probes++ };
  return { solids, counter };
}

const box3 = (min: number[], max: number[]) => new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max));

describe('«separa»: un solo criterio de «libre»', () => {
  it('un movimiento que deja una lámina de 0,008 mm (bajo el mínimo de contacto) libera, como en la clasificación', async () => {
    const wasm = await initManifoldEngine();
    const a = wasm.Manifold.cube([10, 10, 10], true);
    const b = a.translate([9, 0, 0]);
    try {
      const { solids } = solidsOf(a, b);
      // Sin holgura: A queda metido 0,008 mm en B (2·volumen ÷ área ≈ 0,008, sobre la mitad del mínimo: antes no liberaba).
      const r = shortestSeparation(solids, box3([4, -5, -5], [5, 5, 5]), { axis: 0, sign: -1, distanceMm: 0.992 }, 0);
      expect(r.direction).toBe('-x');
      expect(r.distanceMm).toBeCloseTo(0.992, 6);
    } finally {
      a.delete(); b.delete();
    }
  });
});

describe('«separa»: tope de pruebas y cancelación', () => {
  it(`con ${MAX_SEPARATION_PROBES} pruebas que no liberan vuelve a la cota segura (A entero más allá de la caja de B)`, async () => {
    const wasm = await initManifoldEngine();
    const a = wasm.Manifold.cube([4, 4, 4], true);
    const b = wasm.Manifold.cube([20, 20, 20], true);
    try {
      const { solids, counter } = solidsOf(a, b);
      // Zona corrida respecto de A: candidatos distintos en cada dirección (más que el tope), ninguno saca a A de B.
      const r = shortestSeparation(solids, box3([-3, -3, -3], [1, 1, 1]), { axis: 0, sign: 1, distanceMm: 1 }, 0.25);
      expect(counter.probes).toBe(MAX_SEPARATION_PROBES);
      expect(r.direction).toBe('+x');
      expect(r.distanceMm).toBeCloseTo(12 + 0.25, 6);
    } finally {
      a.delete(); b.delete();
    }
  });

  it('la cancelación se revisa entre pruebas de «separa»', async () => {
    const wasm = await initManifoldEngine();
    const objects = [solid('Chico', wasm.Manifold.cube([4, 4, 4], true)), solid('Grande', wasm.Manifold.cube([20, 20, 20], true))];
    let calls = 0;
    // Preparar 2 cuerpos y entrar al par: 3 revisiones; la 4.ª es la primera prueba de «separa».
    await expect(runFitCheck({ objects }, { shouldCancel: () => ++calls >= 4 })).rejects.toBeInstanceOf(FitCheckCancelledError);
    expect(calls).toBe(4);
  });
});

describe('«separa»: cifra y holgura', () => {
  const body = { name: 'P' } as PreparedBody;
  const separate = (distanceMm: number) => interferenceRecommendation({ a: 'A', b: 'B' }, 5, [0, 0, 0], { kind: 'separate', direction: '+x', distanceMm });

  it('redondea hacia arriba a la centésima (sin subir un valor que ya es exacto)', () => {
    expect(separate(1.2549).params.distanceMm).toBe(1.26);
    expect(separate(1.2502).params.distanceMm).toBe(1.26);
    // Ruido de float32 (bajo 0,0001 mm) no sube la cifra.
    expect(separate(5.25 + 2e-5).params.distanceMm).toBe(5.25);
    expect(separate(5.25 + 1e-12).params.distanceMm).toBe(5.25);
    expect(separate(5.25 - 1e-12).params.distanceMm).toBe(5.25);
  });

  it('«agrandar» sigue con el redondeo de siempre', () => {
    const rec = interferenceRecommendation({ a: 'A', b: 'B' }, 5, [0, 0, 0], { kind: 'enlarge', inner: body, outer: body, perSideMm: 1.2549, axes: ['x'] });
    expect(rec.params.perSideMm).toBe(1.25);
  });

  it('pedir 0,26 mm de holgura deja 0,26 mm tras aplicar el consejo (cubos alineados solapados 1 mm)', async () => {
    const wasm = await initManifoldEngine();
    const objects = [solid('A', wasm.Manifold.cube([10, 10, 10], true)), solid('B', wasm.Manifold.cube([10, 10, 10], true), [9, 0, 0])];
    const r = await separateAndRecheck(objects, { clearanceTargetMm: 0.26 });
    expect(r.distanceMm).toBeCloseTo(1.26, 6);
    expect(r.after.clearanceMm!).toBeGreaterThanOrEqual(0.26 - 1e-4);
  });

  it('cubo apoyado en el piso de una escuadra y metido 1 mm en su pared: libera sin alargar (la holgura con el piso sigue en 0)', async () => {
    const wasm = await initManifoldEngine();
    // Escuadra: piso 20 × 2 × 20 (Y interno 0 a 2) y pared 2 × 20 × 20 en X −10 a −8. Cubo de 4 apoyado en el piso
    // (Y 2 a 6) y metido 1 mm en la pared (X −9 a −5).
    const floor = wasm.Manifold.cube([20, 2, 20], true).translate([0, 1, 0]);
    const wall = wasm.Manifold.cube([2, 20, 20], true).translate([-9, 10, 0]);
    const bracket = solid('Escuadra', floor.add(wall));
    floor.delete(); wall.delete();
    const cube = solid('Cubo', wasm.Manifold.cube([4, 4, 4], true), [-7, 4, 0]);
    const r = await separateAndRecheck([cube, bracket]);
    expect(r.direction).toBe('+x');
    expect(r.distanceMm).toBeCloseTo(1.25, 6);
    expect(r.after.status).toBe('tight');
    expect(r.after.clearanceMm).toBe(0);
  });
});
