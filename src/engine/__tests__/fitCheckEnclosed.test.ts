/**
 * @file src/engine/__tests__/fitCheckEnclosed.test.ts
 * @description Comprobar encaje con una pieza encerrada en una cavidad cerrada de otra que la roza por todos lados
 * (bola en un cascarón esférico cerrado, imán en un bolsillo cerrado dentro de un bloque). La intersección es hueca y
 * `decompose` la parte en la cáscara exterior y la superficie de la cavidad (volumen negativo): el informe debe dar el
 * volumen del cruce real y el espesor del solape, no los de la pieza encerrada entera. Solape de 0,005 mm (contacto
 * «Justo») y de 0,2 mm (choque) por todos lados; el consejo no promete un «separa» que no libera.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { Manifold } from 'manifold-3d';
import type { SceneObject } from '../../types/kura';
import { initManifoldEngine } from '../manifoldKernel';
import { runFitCheck } from '../fitCheck';
import { applySeparate, solidObject } from './fitCheckTestUtils';

const SEGMENTS = 96;

interface Enclosed {
  objects: [SceneObject, SceneObject];
  /** Volumen exacto de la intersección de las dos piezas (mm³). */
  realVolumeMm3: number;
}

/** Anfitrión (con la cavidad cerrada) primero y la pieza encerrada después; volumen real por Manifold. */
async function enclosed(build: (W: Awaited<ReturnType<typeof initManifoldEngine>>) => [Manifold, Manifold]): Promise<Enclosed> {
  const W = await initManifoldEngine();
  const [host, inner] = build(W);
  const inter = host.intersect(inner);
  const realVolumeMm3 = inter.volume();
  inter.delete();
  return { objects: [solidObject('Anfitrion', host), solidObject('Encerrada', inner)], realVolumeMm3 };
}

/** Bola de radio 5 en la cavidad esférica (radio 5 − d) de un cascarón de radio 8. */
const ballInShell = (d: number) => enclosed((W) => {
  const outer = W.Manifold.sphere(8, SEGMENTS);
  const cavity = W.Manifold.sphere(5 - d, SEGMENTS);
  const host = outer.subtract(cavity);
  outer.delete(); cavity.delete();
  return [host, W.Manifold.sphere(5, SEGMENTS)];
});

/** Imán 10 × 3 × 10 en un bolsillo cerrado (lado − 2d) en el centro de un bloque 20 × 20 × 10. */
const magnetInPocket = (d: number) => enclosed((W) => {
  const block = W.Manifold.cube([20, 20, 10], true);
  const pocket = W.Manifold.cube([10 - 2 * d, 3 - 2 * d, 10 - 2 * d], true);
  const host = block.subtract(pocket);
  block.delete(); pocket.delete();
  return [host, W.Manifold.cube([10, 3, 10], true)];
});

const within = (value: number, expected: number, fraction: number) => {
  expect(value).toBeGreaterThanOrEqual(expected * (1 - fraction));
  expect(value).toBeLessThanOrEqual(expected * (1 + fraction));
};

const CASES = [
  ['bola en un cascarón esférico cerrado', ballInShell],
  ['imán en un bolsillo cerrado', magnetInPocket],
] as const;

// Estado actual (it.fails): se mide solo la cáscara exterior; volumen = pieza encerrada entera (522,28 / 300 mm³) y,
// con 0,005 mm, choque con la profundidad de su caja (10 / 3 mm) en vez de contacto.
describe('Comprobar encaje: pieza encerrada en una cavidad cerrada', () => {
  it.fails.each(CASES)('%s, solape 0,2 mm por todos lados: choque con el volumen y el espesor del cruce real', async (_name, make) => {
    const { objects, realVolumeMm3 } = await make(0.2);
    const p = (await runFitCheck({ objects })).pairs[0];
    expect(p.status).toBe('interferes');
    within(p.interference!.volumeMm3, realVolumeMm3, 0.02);
    within(p.interference!.depthMm, 0.2, 0.05);
    // El consejo no promete un movimiento que no libera: si es «separa», moverse lo que dice deja el par sin choque.
    const key = p.recommendation!.key;
    if (key.startsWith('fitCheck.rec.separate')) {
      const after = (await runFitCheck({ objects: applySeparate(objects, p.recommendation!.params) })).pairs[0];
      expect(after.status).not.toBe('interferes');
    } else {
      expect(key).toMatch(/^fitCheck\.rec\.enlarge/);
    }
  });

  it.fails.each(CASES)('%s, solape 0,005 mm por todos lados: contacto «Justo» con holgura 0, sin choque', async (_name, make) => {
    const { objects } = await make(0.005);
    const r = await runFitCheck({ objects });
    const p = r.pairs[0];
    expect(p.status).toBe('tight');
    expect(p.interference).toBeNull();
    expect(p.clearanceMm).toBe(0);
    expect(p.recommendation!.key).toBe('fitCheck.rec.tight');
    expect(r.summary.interferes).toBe(0);
  });
});
