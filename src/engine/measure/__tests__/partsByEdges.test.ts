/**
 * @file src/engine/measure/__tests__/partsByEdges.test.ts
 * @description Reparto de una malla soldada en partes cerradas (`../partsByEdges.ts`) y filtro que lo usa
 * (`../closedParts.ts`): por orden, por lámina, por ángulo con ruido de redondeo, caras dobles y cuerpos que no se
 * pueden separar; copias de un vértice que comparten tres partes, y 120 combinaciones de cajas al azar (semilla fija)
 * contra el volumen contado por celdas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData, Vec3 } from '../../../types/kura';
import { initManifoldEngine } from '../../manifoldKernel';
import { closedParts } from '../closedParts';
import { partsByEdges } from '../partsByEdges';
import { realVolumeWith } from '../realVolume';
import { boxTriangles, cubesAt, shuffled, weldedMesh, type Box } from './sharedCubesFixtures';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

const SEEDS = Array.from({ length: 30 }, (_, i) => 3 + 14 * i);
const split = (mesh: MeshData) => partsByEdges(mesh.positions, mesh.indices);

/** Los triángulos girados `angle` en dos ejes y en float32, como los deja un archivo. */
const turned = (tris: Vec3[][], angle: number): Vec3[][] => {
  const [ca, sa, cb, sb] = [Math.cos(angle), Math.sin(angle), Math.cos(0.6 * angle), Math.sin(0.6 * angle)];
  return tris.map((t) => t.map(([x, y, z]) => {
    const [u, v] = [ca * x - sa * y, sa * x + ca * y];
    return [Math.fround(u), Math.fround(cb * v - sb * z), Math.fround(sb * v + cb * z)] as Vec3;
  }));
};

/** Cada parte es cerrada: cada arista dirigida aparece tantas veces como su opuesta, contando solo sus triángulos. */
function expectClosed(mesh: MeshData, partOfTri: Int32Array): void {
  const net = new Map<string, number>();
  mesh.indices.forEach((a, h) => {
    const b = mesh.indices[h - (h % 3) + ((h + 1) % 3)], part = partOfTri[Math.floor(h / 3)];
    const key = `${part}:${Math.min(a, b)}:${Math.max(a, b)}`;
    net.set(key, (net.get(key) ?? 0) + (a < b ? 1 : -1));
  });
  expect([...net.values()].every((n) => n === 0)).toBe(true);
}

describe('partsByEdges', () => {
  it('en el orden del archivo: cada cubo con sus 12 caras, aunque compartan una cara o sean idénticos', () => {
    for (const at of [[[0, 0, 0], [20, 0, 0], [40, 0, 0]], [[0, 0, 0], [0, 0, 0], [0, 0, 0]]] as Vec3[][]) {
      const r = split(weldedMesh(boxTriangles(cubesAt(at))));
      expect(r).toMatchObject({ count: 3, welded: true });
      expect([...r!.partOfTri]).toEqual(Array.from({ length: 36 }, (_, t) => Math.floor(t / 12)));
    }
  });

  it('sin aristas compartidas no es soldada: partes separadas, o unidas solo por un punto', () => {
    for (const second of [[100, 0, 0], [40, 40, 40]] as Vec3[]) {
      expect(split(weldedMesh(boxTriangles(cubesAt([[0, 0, 0], second]))))).toMatchObject({ count: 2, welded: false });
    }
  });

  it('intercaladas y una dentro de otra con una arista en común: las láminas las separan', () => {
    const boxes: Box[] = [[[0, 0, 0], [40, 40, 40]], [[0, 0, 0], [40, 20, 20]]];
    for (const seed of SEEDS) expect(split(weldedMesh(shuffled(boxTriangles(boxes), seed)))?.count, String(seed)).toBe(2);
  });

  it('intercaladas, giradas y con una cara en común de distinta diagonal: el ángulo las separa pese al redondeo', () => {
    // La cara x = 40 de cada caja usa la otra diagonal: no son caras dobles, solo coplanares salvo el redondeo.
    const a = boxTriangles([[[0, 0, 0], [40, 30, 20]]]);
    const b = boxTriangles([[[0, 0, 0], [40, 30, 20]]]).map((t) => t.map(([x, y, z]) => [80 - x, y, z] as Vec3).reverse());
    const other = b.map((t) => t.map(([x, y, z]) => [x, 30 - y, z] as Vec3).reverse());
    for (const seed of SEEDS) {
      const mesh = weldedMesh(shuffled(turned([...a, ...other], 0.1 + seed / 400), seed));
      const r = split(mesh);
      expect(r, String(seed)).not.toBeNull();
      expectClosed(mesh, r!.partOfTri);
      expect(closedParts(mesh).verdict, String(seed)).not.toBe('unchecked');
    }
  });

  it('una cara de un cubo repetida dos veces, una en cada sentido (lámina sin volumen), intercalada: no hay nada que comprobar', () => {
    const cube = boxTriangles(cubesAt([[0, 0, 0]]));
    const tris = [...cube, cube[5], [...cube[5]].reverse()];
    for (const seed of SEEDS) expect(closedParts(weldedMesh(shuffled(tris, seed))).verdict, String(seed)).toBe('apart');
  });

  it('cubos idénticos intercalados: dos partes cerradas, aunque intercambien caras', () => {
    for (const seed of SEEDS) {
      const mesh = weldedMesh(shuffled(boxTriangles(cubesAt([[0, 0, 0], [0, 0, 0]])), seed));
      const r = split(mesh);
      expect(r?.count, String(seed)).toBe(2);
      expectClosed(mesh, r!.partOfTri);
    }
  });

  it('una caja que es la mitad exacta de otra, intercaladas: dos partes, o null si quedan pegadas; nunca una sola', () => {
    const boxes: Box[] = [[[0, 0, 0], [40, 20, 20]], [[20, 0, 0], [20, 20, 20]]];
    let undecided = 0;
    for (const seed of SEEDS) {
      const mesh = weldedMesh(shuffled(boxTriangles(boxes), seed));
      const r = split(mesh);
      if (r) expect(r.count, String(seed)).toBe(2);
      else undecided++;
      expect(closedParts(mesh).verdict, String(seed)).toBe(r ? 'check' : 'unchecked');
    }
    expect(undecided).toBeGreaterThan(0);
  });
});

describe('closedParts: la malla que recibe Manifold', () => {
  it('un vértice de tres partes que se cruzan en él se copia una vez por parte', () => {
    const boxes: Box[] = [[[0, 0, 0], [40, 40, 40]], [[0, 0, 0], [20, 30, 10]], [[0, 0, 0], [10, 20, 30]]];
    const { verdict, separated } = closedParts(weldedMesh(boxTriangles(boxes)));
    expect(verdict).toBe('check');
    expect(separated!.positions.length / 3).toBe(24);
    const verticesOf = (box: number) => new Set(separated!.indices.slice(36 * box, 36 * (box + 1)));
    const all = [0, 1, 2].flatMap((b) => [...verticesOf(b)]);
    expect(new Set(all).size).toBe(all.length);
    expect(realVolumeWith(w, weldedMesh(boxTriangles(boxes)))).toMatchObject({ kind: 'united', count: 3, realMm3: expect.closeTo(64_000, 3) });
  });
});

describe('Cajas al azar en una rejilla contra el volumen por celdas', () => {
  it('120 combinaciones: la unión si se cruzan, la suma si no; intercaladas, eso o aproximado', () => {
    let seed = 20261219;
    const rnd = (n: number): number => (seed = (seed * 16807) % 2147483647) % n;
    const count = { united: 0, none: 0, limit: 0 };
    for (let i = 0; i < 120; i++) {
      const boxes: Box[] = Array.from({ length: 2 + rnd(3) }, () => [[rnd(4), rnd(4), rnd(4)], [1 + rnd(3), 1 + rnd(3), 1 + rnd(3)]]);
      const cells = new Set<number>();
      let sum = 0;
      for (const [[x, y, z], [a, b, c]] of boxes) {
        sum += a * b * c;
        for (let n = 0; n < a * b * c; n++) cells.add((x + (n % a)) * 100 + (y + (Math.floor(n / a) % b)) * 10 + z + Math.floor(n / (a * b)));
      }
      const expected = cells.size < sum ? { kind: 'united', realMm3: expect.closeTo(cells.size, 3) } : { kind: 'none' };
      const tris = boxTriangles(boxes);
      expect(realVolumeWith(w, weldedMesh(tris)), JSON.stringify(boxes)).toMatchObject({ ...expected, sumMm3: expect.closeTo(sum, 3) });
      const mixed = realVolumeWith(w, weldedMesh(shuffled(tris, 1 + i)));
      count[mixed.kind as keyof typeof count]++;
      if (mixed.kind !== 'limit') expect(mixed, JSON.stringify(boxes)).toMatchObject(expected);
    }
    // Que la prueba cubra los tres casos y que intercalar no deje casi todo sin comprobar.
    expect(count.united).toBeGreaterThan(40);
    expect(count.none).toBeGreaterThan(10);
    expect(count.limit).toBeLessThan(40);
  });
});
