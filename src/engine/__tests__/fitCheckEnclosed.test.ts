/**
 * @file src/engine/__tests__/fitCheckEnclosed.test.ts
 * @description Comprobar encaje con una pieza encerrada en una cavidad cerrada de otra que la roza por todos lados
 * (bola en un cascarón esférico cerrado, imán en un bolsillo cerrado dentro de un bloque). La intersección es hueca y
 * `decompose` la parte en la cáscara exterior y la superficie de la cavidad (volumen negativo): el informe debe dar el
 * volumen del cruce real y el espesor del solape, no los de la pieza encerrada entera. Solape de 0,005 mm (contacto
 * «Justo», con un consejo que no ofrece separar: `fitCheck.rec.tightEnclosed`) y de 0,2 mm (choque) por todos lados;
 * el consejo no promete un «separa» que no libera; un roce entre cubos sueltos sigue ofreciendo separar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { Manifold } from 'manifold-3d';
import type { SceneObject } from '../../types/kura';
import { initManifoldEngine } from '../manifoldKernel';
import { runFitCheck } from '../fitCheck';
import { intersectionParts } from '../fitCheck/intersectionParts';
import { applySeparate, cubePair, solidObject, TURN } from './fitCheckTestUtils';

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

describe('Comprobar encaje: pieza encerrada en una cavidad cerrada', () => {
  it.each(CASES)('%s, solape 0,2 mm por todos lados: choque con el volumen y el espesor del cruce real', async (_name, make) => {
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

  it.each(CASES)('%s, solape 0,005 mm por todos lados: contacto «Justo» con holgura 0, sin choque', async (_name, make) => {
    const { objects } = await make(0.005);
    const r = await runFitCheck({ objects });
    const p = r.pairs[0];
    expect(p.status).toBe('tight');
    expect(p.interference).toBeNull();
    expect(p.clearanceMm).toBe(0);
    // Moverla por un eje no la saca de la cavidad (choca del otro lado): el consejo no ofrece separar.
    expect(p.recommendation!.key).toBe('fitCheck.rec.tightEnclosed');
    expect(p.recommendation!.params).not.toHaveProperty('direction');
    expect(r.summary.interferes).toBe(0);
  });

  it('un roce de 0,005 mm entre dos cubos (no encerrados) sigue ofreciendo separar', async () => {
    const p = (await runFitCheck({ objects: await cubePair(6, 0.005, TURN) })).pairs[0];
    expect(p.status).toBe('tight');
    expect(p.clearanceMm).toBe(0);
    expect(p.recommendation!.key).toBe('fitCheck.rec.tight');
    expect(p.recommendation!.params.direction).toMatch(/^[+-][xyz]$/);
  });
});

describe('Comprobar encaje: partes de la intersección', () => {
  it('las astillas delgadas quedan detrás de un cruce chico pero grueso (no consumen el tope de partes)', async () => {
    const W = await initManifoldEngine();
    // 20 láminas de 10 × 10 × 0,001 mm (0,1 mm³ cada una, más que el cubo) y un cubo de 0,3 mm (0,027 mm³).
    const pieces = Array.from({ length: 20 }, (_, i) => W.Manifold.cube([10, 10, 0.001]).translate([0, 0, 2 * i]));
    pieces.push(W.Manifold.cube([0.3, 0.3, 0.3]).translate([20, 0, 0]));
    const all = W.Manifold.compose(pieces);
    const comps = all.decompose();
    try {
      const parts = intersectionParts(comps, 1e-6, 16);
      expect(parts).toHaveLength(16);
      expect(parts[0].volume).toBeCloseTo(0.027, 6);
      expect(parts[0].box.min.x).toBeCloseTo(20, 6);
    } finally {
      for (const m of [...pieces, all, ...comps]) m.delete();
    }
  });

  it('una cavidad vuelve al cuerpo que la encierra: volumen neto, área de las dos superficies y superficie combinada', async () => {
    const W = await initManifoldEngine();
    const outer = W.Manifold.cube([10, 10, 10], true);
    const hole = W.Manifold.cube([8, 8, 8], true);
    const shell = outer.subtract(hole);
    const comps = shell.decompose();
    try {
      expect(comps).toHaveLength(2);
      const parts = intersectionParts(comps, 1e-6, 16);
      expect(parts).toHaveLength(1);
      expect(parts[0].volume).toBeCloseTo(1000 - 512, 4);
      expect(parts[0].area).toBeCloseTo(600 + 384, 4);
      const surface = parts[0].surface();
      expect(surface.triVerts.length / 3).toBe(24);
    } finally {
      for (const m of [outer, hole, shell, ...comps]) m.delete();
    }
  });
});
