/**
 * @file src/engine/measure/__tests__/realVolumeShared.test.ts
 * @description Volumen real con partes soldadas entre sí (comparten una cara, una arista o un punto; lote G de
 * `docs/diseno/CORRECCIONES_QA_CLASICO.md`): sale la unión o «aproximado», nunca la suma a secas cuando se cruzan; las
 * que solo se tocan siguen en `none`, sin Manifold; y una malla abierta tampoco lo toca.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Vec3 } from '../../../types/kura';
import { initManifoldEngine } from '../../manifoldKernel';
import { computeMeshStats } from '../../meshStats';
import { WELDED_CHECK_LIMIT } from '../../operationLimits';
import { closedParts } from '../closedParts';
import { realVolumeWith } from '../realVolume';
import { shownRealVolume } from '../realVolumeShown';
import { boxTriangles, cubesAt, looseMesh, shuffled, weldedMesh, type Box } from './sharedCubesFixtures';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});
/** Sin Manifold: cualquier uso lanza y saldría `failed`, así que `none` y `limit` vienen solo del filtro. */
const NO_MANIFOLD = null as unknown as ManifoldToplevel;
const FACE = cubesAt([[0, 0, 0], [20, 0, 0], [40, 0, 0]]);

/** Los triángulos de una caja al revés (una cavidad, dentro de otra). */
const flipped = (box: Box): Vec3[][] => boxTriangles([box]).map(([a, b, c]) => [a, c, b]);

describe('Partes que se cruzan y comparten vértices: el volumen de la unión', () => {
  const cases: Array<[string, Box[], number, number]> = [
    ['tres cubos, el primero y el tercero con una cara en común', FACE, 192_000, 128_000],
    ['tres cubos, dos comparten solo una arista', cubesAt([[0, 0, 0], [40, 40, 0], [20, 20, 10]]), 192_000, 168_000],
    ['cara común y el tercero corrido', cubesAt([[0, 0, 0], [20, 10, 5], [40, 0, 0]]), 192_000, 150_000],
    ['dos cubos idénticos encima', cubesAt([[0, 0, 0], [0, 0, 0]]), 128_000, 64_000],
    ['una caja dentro de otra con una arista entera en común', [[[0, 0, 0], [40, 40, 40]], [[0, 0, 0], [40, 20, 20]]], 80_000, 64_000],
    ['dos cubos que se cruzan y comparten solo una esquina', [[[0, 0, 0], [40, 40, 40]], [[0, 0, 0], [20, 20, 20]]], 72_000, 64_000],
    ['sin cara en común (como antes)', cubesAt([[0, 0, 0], [25, 0, 0], [50, 0, 0]]), 192_000, 144_000],
  ];
  for (const [tag, boxes, sum, union] of cases) {
    it(`${tag}: ${union}`, () => {
      for (const mesh of [weldedMesh(boxTriangles(boxes)), looseMesh(boxTriangles(boxes))]) {
        const r = realVolumeWith(w, mesh);
        expect(r.kind).toBe('united');
        expect(r.sumMm3).toBeCloseTo(sum, 3);
        expect(r.realMm3).toBeCloseTo(union, 3);
      }
    });
  }

  it('para las estadísticas la malla de la cara en común sigue sin ser cerrada (avisos y exportación no cambian)', () => {
    expect(computeMeshStats(weldedMesh(boxTriangles(FACE))).isManifold).toBe(false);
  });

  it('una cavidad que toca a la otra parte no se rellena', () => {
    // Caja de 40 con un hueco de 20 desde el centro, y otra caja que entra 10 y comparte la cara x = 10 del hueco.
    const tris = [...boxTriangles([[[0, 0, 0], [40, 40, 40]]]), ...flipped([[10, 10, 10], [20, 20, 20]]), ...boxTriangles([[[-10, 10, 10], [20, 20, 20]]])];
    const r = realVolumeWith(w, weldedMesh(tris));
    expect(r.kind).toBe('united');
    expect(r.realMm3).toBeCloseTo(64_000 - 8_000 + 4_000, 3);
  });

  it('con los triángulos intercalados en el archivo: la unión o aproximado, nunca la suma a secas', () => {
    for (const [tag, boxes, , union] of cases) {
      for (const seed of [3, 7, 11, 19, 101]) {
        const r = realVolumeWith(w, weldedMesh(shuffled(boxTriangles(boxes), seed)));
        expect(['united', 'limit'], `${tag}, ${seed}`).toContain(r.kind);
        if (r.kind === 'united') expect(r.realMm3, `${tag}, ${seed}`).toBeCloseTo(union, 3);
      }
    }
  });

  it('intercalados y con una sola arista en común: las láminas separan las partes y sale la unión', () => {
    const boxes: Box[] = [[[0, 0, 0], [40, 40, 40]], [[0, 0, 0], [40, 20, 20]]];
    for (const seed of [3, 7, 11, 19, 101]) {
      expect(realVolumeWith(w, weldedMesh(shuffled(boxTriangles(boxes), seed)))).toMatchObject({ kind: 'united', realMm3: expect.closeTo(64_000, 3) });
    }
  });
});

describe('Lo que solo se toca o está abierto sale con la suma, sin Manifold', () => {
  const touching: Array<[string, Box[]]> = [
    ['una cara en común', cubesAt([[0, 0, 0], [40, 0, 0]])],
    ['una arista en común', cubesAt([[0, 0, 0], [40, 40, 0]])],
    ['una esquina en común', cubesAt([[0, 0, 0], [40, 40, 40]])],
  ];
  for (const [tag, boxes] of touching) {
    it(`${tag}: none, 128 000, también con los triángulos intercalados`, () => {
      for (const tris of [boxTriangles(boxes), ...[3, 7, 11].map((s) => shuffled(boxTriangles(boxes), s))]) {
        expect(realVolumeWith(NO_MANIFOLD, weldedMesh(tris))).toEqual({ kind: 'none', sumMm3: expect.closeTo(128_000, 3) });
      }
    });
  }

  it('la malla de la cara en común con un triángulo menos, o con uno al revés: none', () => {
    const tris = boxTriangles(FACE);
    const oneFlipped = tris.map((t, i) => (i === 4 ? [t[0], t[2], t[1]] : t));
    for (const mesh of [weldedMesh(tris.slice(1)), looseMesh(tris.slice(1)), weldedMesh(oneFlipped)]) {
      expect(realVolumeWith(NO_MANIFOLD, mesh).kind).toBe('none');
    }
  });

  it('una lámina doble sin volumen pegada a un cubo (restos de otros programas): none, sin Manifold', () => {
    const flap: Vec3[][] = [[[0, 0, 0], [40, 0, 0], [20, -10, 0]], [[0, 0, 0], [20, -10, 0], [40, 0, 0]]];
    const cube = boxTriangles(cubesAt([[0, 0, 0]]));
    for (const tris of [[...cube, ...flap], [flap[0], ...cube, flap[1]], [flap[1], ...cube, flap[0]]]) {
      expect(realVolumeWith(NO_MANIFOLD, weldedMesh(tris))).toEqual({ kind: 'none', sumMm3: expect.closeTo(64_000, 3) });
    }
  });

  it('un triángulo colapsado no cambia nada: la unión', () => {
    const mesh = weldedMesh(boxTriangles(FACE));
    const r = realVolumeWith(w, { positions: mesh.positions, indices: Uint32Array.from([...mesh.indices, 0, 0, 1]) });
    expect(r.kind).toBe('united');
    expect(r.realMm3).toBeCloseTo(128_000, 3);
  });
});

describe('Tope de trabajo de una malla soldada, decidido en el filtro', () => {
  // 200 cubos que se cruzan todos: 2 400 triángulos y 19 900 pares de unos 0,8 ms.
  const many = cubesAt(Array.from({ length: 200 }, (_, i): Vec3 => [i * 0.01, i * 0.013, i * 0.017]));
  /** Las mismas cajas, cada una con sus propios vértices: la malla cerrada de siempre. */
  const closedMesh = (boxes: Box[]) => {
    const meshes = boxes.map((b) => weldedMesh(boxTriangles([b])));
    return {
      positions: Float32Array.from(meshes.flatMap((m) => [...m.positions])),
      indices: Uint32Array.from(meshes.flatMap((m, i) => [...m.indices].map((v) => v + 8 * i))),
    };
  };
  const sharing: Box[] = [...many, [[-40, 0, 0], [40, 40, 40]]];

  it('muchas parejas en una malla soldada: «podrían cruzarse», sin Manifold', () => {
    const mesh = weldedMesh(boxTriangles(sharing));
    expect(computeMeshStats(mesh).isManifold).toBe(false);
    expect(closedParts(mesh).verdict).toBe('unchecked');
    expect(realVolumeWith(NO_MANIFOLD, mesh)).toEqual({ kind: 'limit', sumMm3: expect.any(Number) });
  });

  it('las mismas partes en una malla cerrada no tienen ese tope: se comprueban, con los de Dividir', () => {
    expect(closedParts(closedMesh(sharing)).verdict).toBe('check');
    expect(closedParts(closedMesh(FACE), 0).verdict).toBe('check');
  });

  it('el tope cuenta la malla y la raíz de los triángulos de cada pareja', () => {
    const mesh = weldedMesh(boxTriangles(FACE));
    const ms = 36 * WELDED_CHECK_LIMIT.msPerTriangle + 2 * WELDED_CHECK_LIMIT.msPerPairRoot * Math.sqrt(24);
    expect(closedParts(mesh, ms * 1.001).verdict).toBe('check');
    expect(closedParts(mesh, ms * 0.999).verdict).toBe('unchecked');
    // Si solo se tocan no hay parejas: el tope no importa.
    expect(closedParts(weldedMesh(boxTriangles(cubesAt([[0, 0, 0], [40, 0, 0]]))), 0).verdict).toBe('apart');
  });
});

describe('La cara en común cuando la unión no se puede calcular: aproximado, nunca la suma a secas', () => {
  const mesh = weldedMesh(boxTriangles(FACE));
  const shown = (r: ReturnType<typeof realVolumeWith>) => shownRealVolume(r.sumMm3, r, [1, 1, 1]);

  it('la unión lanza o no cuadra: «se cruzan»', () => {
    for (const union of [() => { throw new Error('boom'); }, () => w.Manifold.cube([1, 1, 1])]) {
      const r = realVolumeWith(w, mesh, { union });
      expect(r).toMatchObject({ kind: 'failed', sumMm3: expect.closeTo(192_000, 3) });
      expect(shown(r)).toMatchObject({ approximate: true, noteKey: 'realVolume.failed', volumeMm3: expect.closeTo(192_000, 3) });
    }
  });

  it('Manifold rechaza la malla o se pasa el tope: no se comprobó, «podrían cruzarse»', () => {
    const rejecting = { Mesh: class {}, Manifold: class { status = () => 'NotManifold'; isEmpty = () => true; delete = () => {}; } } as unknown as ManifoldToplevel;
    const overLimit = { limits: { maxShells: 1, maxTriangles: 10, maxPairs: 10 } };
    for (const r of [realVolumeWith(rejecting, mesh), realVolumeWith(w, mesh, overLimit)]) {
      expect(shown(r)).toMatchObject({ approximate: true, noteKey: 'realVolume.limit' });
    }
  });

  it('partes superpuestas que no se pueden separar (una es la mitad exacta de la otra, intercaladas): «podrían cruzarse», sin Manifold', () => {
    const half = weldedMesh(shuffled(boxTriangles([[[0, 0, 0], [40, 20, 20]], [[20, 0, 0], [20, 20, 20]]]), 4));
    expect(closedParts(half).verdict).toBe('unchecked');
    const r = realVolumeWith(NO_MANIFOLD, half);
    expect(r).toEqual({ kind: 'limit', sumMm3: expect.closeTo(24_000, 3) });
  });
});
