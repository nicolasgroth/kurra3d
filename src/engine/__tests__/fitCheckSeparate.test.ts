/**
 * @file src/engine/__tests__/fitCheckSeparate.test.ts
 * @description El consejo «separa» de «Comprobar encaje» deja el par sin choque y es el movimiento más corto por un eje
 * del usuario (ronda 1 del lote `fix/encaje-espesor-real`): solapes de más de media pieza, pasadores metidos a medias
 * en un agujero ciego, piezas encerradas dentro de otra, una lámina inclinada y una barra que atraviesa una pared. En
 * cada caso se aplica el consejo y se vuelve a comprobar. Piezas generadas con respuesta conocida.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold } from 'manifold-3d';
import { describe, expect, it } from 'vitest';
import type { SceneObject, Vec3 } from '../../types/kura';
import { internalDirectionOfUser, type AxisDirection } from '../../core/scene/displayAxes';
import { initManifoldEngine, manifoldToMeshData } from '../manifoldKernel';
import { runFitCheck } from '../fitCheck';
import { makeObject } from './geometryTestUtils';

/** Objeto desde un sólido Manifold (que se libera). */
function solid(id: string, m: Manifold, position: Vec3 = [0, 0, 0]): SceneObject {
  try {
    return makeObject(id, manifoldToMeshData(m), { name: id, position });
  } finally {
    m.delete();
  }
}

/** Mueve A lo que dice el consejo «separa» (dirección del usuario). */
function applySeparate(objects: SceneObject[], params: Record<string, string | number>): SceneObject[] {
  const internal = internalDirectionOfUser(params.direction as AxisDirection);
  const k = 'xyz'.indexOf(internal[1]);
  const position = [...objects[0].position] as Vec3;
  position[k] += (internal[0] === '-' ? -1 : 1) * Number(params.distanceMm);
  return [{ ...objects[0], position }, ...objects.slice(1)];
}

/** Comprueba, aplica «separa» y vuelve a comprobar: devuelve el consejo y el par movido. */
async function separateAndRecheck(objects: SceneObject[]) {
  const p = (await runFitCheck({ objects })).pairs[0];
  expect(p.status).toBe('interferes');
  expect(p.recommendation!.key).toBe('fitCheck.rec.separate');
  const params = p.recommendation!.params;
  const after = (await runFitCheck({ objects: applySeparate(objects, params) })).pairs[0];
  return { before: p, direction: String(params.direction), distanceMm: Number(params.distanceMm), after };
}

/** Bloque 20 × 10 × 20 (X, alto, fondo; alto interno Y de 0 a 10) con un agujero ciego de 8 mm desde arriba. */
async function blockWithHole(hole: (wasm: Awaited<ReturnType<typeof initManifoldEngine>>) => Manifold): Promise<SceneObject> {
  const wasm = await initManifoldEngine();
  const block = wasm.Manifold.cube([20, 10, 20], true).translate([0, 5, 0]);
  const h = hole(wasm);
  try {
    return solid('Bloque', block.subtract(h));
  } finally {
    block.delete();
    h.delete();
  }
}

/** Cilindro de radio `r` y alto `h` con el eje en Y interno (alto), centrado en `y`. */
function upright(wasm: Awaited<ReturnType<typeof initManifoldEngine>>, r: number, h: number, y: number): Manifold {
  const c = wasm.Manifold.cylinder(h, r, r, 64, true);
  try {
    return c.rotate([90, 0, 0]).translate([0, y, 0]);
  } finally {
    c.delete();
  }
}

describe('«separa» deja el par sin choque: solape de más de media pieza (caso 1)', () => {
  it.each([5.5, 6, 8, 9.5])('cubos de 10 mm solapados %s mm en X: depthMm sigue la definición, «separa» libera por −X', async (s) => {
    const wasm = await initManifoldEngine();
    const objects = [solid('A', wasm.Manifold.cube([10, 10, 10], true)), solid('B', wasm.Manifold.cube([10, 10, 10], true), [10 - s, 0, 0])];
    const r = await separateAndRecheck(objects);
    // El espesor real no cambia (definición de la especificación): lo que A se mete medido desde la superficie de B.
    expect(r.before.interference!.depthMm).toBeCloseTo(10 - s, 2);
    expect(r.direction).toBe('-x');
    expect(r.distanceMm).toBeCloseTo(s + 0.25, 2);
    expect(r.after.status).not.toBe('interferes');
    expect(r.after.clearanceMm!).toBeGreaterThanOrEqual(0.24);
  });
});

describe('«separa» deja el par sin choque: pasador metido a medias en un agujero ciego (caso 2)', () => {
  // Pasadores de 12 mm con 5 mm dentro: el centro queda fuera del bloque (con el centro en la boca del agujero, los
  // rayos de «agrandar» tocan las paredes y el consejo es agrandar, que esta ronda no cambia).
  it('pasador cuadrado de 5,1 mm en agujero de 5 mm con 5 mm dentro: hacia afuera, unos 5,25 mm', async () => {
    const block = await blockWithHole((w) => w.Manifold.cube([5, 8, 5], true).translate([0, 6 + 0.5, 0]));
    const wasm = await initManifoldEngine();
    const pin = solid('Pasador', wasm.Manifold.cube([5.1, 12, 5.1], true).translate([0, 11, 0]));
    const r = await separateAndRecheck([pin, block]);
    // Arriba del usuario (+Z) es +Y interno: hacia afuera del agujero.
    expect(r.direction).toBe('+z');
    expect(r.distanceMm).toBeCloseTo(5.25, 2);
    expect(r.after.status).not.toBe('interferes');
  });

  it('eje redondo r 2,55 en agujero r 2,5 con 5 mm dentro: hacia afuera, unos 5,25 mm', async () => {
    const block = await blockWithHole((w) => upright(w, 2.5, 8.002, 6 + 0.001 + 0.5));
    const wasm = await initManifoldEngine();
    const shaft = solid('Eje', upright(wasm, 2.55, 12, 11));
    const r = await separateAndRecheck([shaft, block]);
    expect(r.direction).toBe('+z');
    expect(r.distanceMm).toBeCloseTo(5.25, 2);
    expect(r.after.status).not.toBe('interferes');
  });
});

describe('«separa» deja el par sin choque: pieza encerrada dentro de otra (caso 3)', () => {
  it('cubo de 4 dentro de un cubo macizo de 20, sin tocar su superficie: unos 12,25 mm', async () => {
    const wasm = await initManifoldEngine();
    const r = await separateAndRecheck([solid('Chico', wasm.Manifold.cube([4, 4, 4], true)), solid('Grande', wasm.Manifold.cube([20, 20, 20], true))]);
    expect(r.distanceMm).toBeCloseTo(12.25, 2);
    expect(r.after.status).not.toBe('interferes');
  });

  it('el mismo par con el cubo grande como A: también unos 12,25 mm', async () => {
    const wasm = await initManifoldEngine();
    const r = await separateAndRecheck([solid('Grande', wasm.Manifold.cube([20, 20, 20], true)), solid('Chico', wasm.Manifold.cube([4, 4, 4], true))]);
    expect(r.distanceMm).toBeCloseTo(12.25, 2);
    expect(r.after.status).not.toBe('interferes');
  });

  it('esfera r 5 dentro de un bloque de 20: sale entera, unos 15,25 mm', async () => {
    const wasm = await initManifoldEngine();
    const r = await separateAndRecheck([solid('Esfera', wasm.Manifold.sphere(5, 64)), solid('Bloque', wasm.Manifold.cube([20, 20, 20], true))]);
    expect(r.distanceMm).toBeGreaterThan(14.5);
    expect(r.distanceMm).toBeLessThanOrEqual(15.26);
    expect(r.after.status).not.toBe('interferes');
  });
});

describe('«separa» no crece sin necesidad', () => {
  it('lámina inclinada (cubos girados 45° sobre la vertical, solapados 1 mm): la cifra de la lámina y libera', async () => {
    const wasm = await initManifoldEngine();
    const turn = (m: Manifold) => {
      try {
        return m.rotate([0, 45, 0]);
      } finally {
        m.delete();
      }
    };
    const c = Math.SQRT1_2;
    // B corrido 9 mm por su X propio (girado 45° sobre Y interno): lámina de 1 mm cuya normal va en diagonal X–Z.
    const objects = [solid('A', turn(wasm.Manifold.cube([10, 10, 10], true))), solid('B', turn(wasm.Manifold.cube([10, 10, 10], true)), [9 * c, 0, -9 * c])];
    const r = await separateAndRecheck(objects);
    expect(r.before.interference!.depthMm).toBeCloseTo(1, 2);
    // Espesor ÷ componente del eje (1 ÷ cos 45°) más la holgura: no más.
    expect(r.distanceMm).toBeLessThanOrEqual(1 / c + 0.25 + 0.01);
    expect(r.after.status).not.toBe('interferes');
  });
});
