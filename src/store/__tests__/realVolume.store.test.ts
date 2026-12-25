/**
 * @file src/store/__tests__/realVolume.store.test.ts
 * @description Volumen real por el Command Bus y en Separar (`docs/diseno/VOLUMEN_REAL_INSPECTOR.md`, criterios 1, 5,
 * 7 y 8): dos cubos de 10 mm cruzados combinados sin unión dan 1 640 mm³ en `measure_object` (lo mismo que el camino
 * sin interfaz), las estadísticas siguen en 2 000; el recuerdo es por malla (mover no repite) y un fallo del Worker
 * resuelve aproximado; Separar cuerpos y por color entregan las mismas piezas que el motor de siempre y avisan
 * `PARTS_OVERLAP` solo si hay cruce. Un STL importado con partes que comparten una cara (lote G de
 * `CORRECCIONES_QA_CLASICO.md`) da la unión o sale aproximado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as engine from '../../engine';
import { computeRealVolume, type RealVolume } from '../../engine/measure';
import { boxTriangles, cubesAt, shuffled, stlOf, weldedMesh } from '../../engine/measure/__tests__/sharedCubesFixtures';
import { measureObjectUser } from '../../core/operations/measureOperations';
import { primeMeshBodies } from '../../core/scene/meshBodies';
import { concat } from '../../engine/split/__tests__/crossedShellsFixtures';
import type { KuraCommandRequest, SceneObject, Vec3 } from '../../types/kura';
import type { CommandBusResponse } from '../commandBus';
import { mayHaveCrossingParts, peekRealVolume, requestRealVolume, setRealVolumeRunner } from '../realVolumeRequest';
import { addBox, resetStore, store } from './storeTestUtils';

/** Un pedido del motor simulado a partir de una promesa. */
const job = (promise: Promise<RealVolume>) => ({ promise, cancel: () => true });

const run = (command: string, params: Record<string, unknown> = {}) =>
  store().executeCommand({ id: `t_${command}`, command: command as KuraCommandRequest['command'], params }, 'mcp') as Promise<CommandBusResponse>;

/** Dos cubos de 10 mm, el segundo desplazado (5, 1, 2), combinados sin unión booleana en un objeto. */
async function crossedCubes(offset: Vec3 = [5, 1, 2]): Promise<SceneObject> {
  const a = await addBox(10, [0, 0, 0]);
  const b = await addBox(10, offset);
  const combined = store().combineObjects([a.id, b.id], 'Cubos');
  if (!combined) throw new Error('No se pudo combinar');
  return combined;
}

afterEach(() => setRealVolumeRunner());

describe('measure_object con partes que se cruzan (criterios 1 y 8)', () => {
  beforeEach(() => resetStore());

  it('1 640 mm³ con la línea; la suma, en partsSumMm3; las estadísticas no cambian', async () => {
    const obj = await crossedCubes();
    const res = await run('measure_object', { id: obj.id });
    expect(res.ok, JSON.stringify(res)).toBe(true);
    expect(res.result).toMatchObject({
      volumeMm3: 1640, volumeMl: 1.64, volumeApproximate: false, partsSumMm3: 2000, crossingParts: 2,
      volumeNote: 'The parts of this model intersect; summed separately they would give 2000 mm³',
    });
    expect(store().objects[0].stats.volumeMm3).toBeCloseTo(2000, 6);
  });

  it('el mismo resultado que el camino sin interfaz (misma función en proceso)', async () => {
    const obj = await crossedCubes();
    const res = await run('measure_object', { id: obj.id });
    expect(res.result).toEqual(measureObjectUser(obj, await computeRealVolume(obj.mesh)));
  });

  it('separadas o una sola: el volumen de siempre, sin campos nuevos ni pedido al Worker', async () => {
    const runner = vi.fn((mesh: Parameters<typeof computeRealVolume>[0]) => job(computeRealVolume(mesh)));
    setRealVolumeRunner(runner);
    const one = await addBox(10, [0, 0, 0]);
    const far = await crossedCubes([30, 0, 0]);
    for (const id of [one.id, far.id]) {
      const r = (await run('measure_object', { id })).result as Record<string, unknown>;
      expect(r.volumeMm3).toBe(id === one.id ? 1000 : 2000);
      expect(r.volumeApproximate).toBe(false);
      expect(r).not.toHaveProperty('volumeNote');
      expect(r).not.toHaveProperty('partsSumMm3');
    }
    // Mallas chicas: el filtro del motor las descarta en el hilo principal (un cuerpo, o dos con cajas separadas).
    expect(runner).not.toHaveBeenCalled();
  });

  it('con la escala, el volumen real por |sx·sy·sz|', async () => {
    const obj = await crossedCubes();
    store().setObjectTransform(obj.id, { scale: [2, 1, 1.5] });
    expect(store().objects[0].scale).toEqual([2, 1, 1.5]);
    const r = (await run('measure_object', { id: obj.id })).result as { volumeMm3: number; partsSumMm3: number };
    expect(r.volumeMm3).toBeCloseTo(1640 * 3, 2);
    expect(r.partsSumMm3).toBeCloseTo(2000 * 3, 2);
  });
});

/** Tres cubos de 40 importados por STL: el primero y el tercero comparten la cara x = 40, el segundo los cruza. */
async function importedSharedFace(at: Vec3[] = [[0, 0, 0], [20, 0, 0], [40, 0, 0]]): Promise<SceneObject> {
  const stl = stlOf(boxTriangles(cubesAt(at)));
  expect(await store().importModelFiles([{ name: 'tres.stl', read: async () => stl }], { placement: 'bed' })).toBe(true);
  return store().objects[store().objects.length - 1];
}

describe('STL importado con partes que comparten una cara (lote G)', () => {
  beforeEach(() => resetStore());

  it('se cruzan: la unión, 128 000 mm³, no la suma; la malla importada queda soldada y sin cerrar', async () => {
    const obj = await importedSharedFace();
    expect(obj.mesh.positions.length / 3).toBe(20);
    expect(obj.stats.isManifold).toBe(false);
    const r = (await run('measure_object', { id: obj.id })).result;
    expect(r).toMatchObject({ volumeMm3: 128_000, volumeApproximate: false, partsSumMm3: 192_000 });
    expect(r).toEqual(measureObjectUser(obj, await computeRealVolume(obj.mesh)));
  });

  it('si la unión no se puede calcular: la suma marcada como aproximada, nunca a secas', async () => {
    const obj = await importedSharedFace();
    setRealVolumeRunner((mesh) => job(computeRealVolume(mesh, { union: () => { throw new Error('union'); } })));
    expect((await run('measure_object', { id: obj.id })).result).toMatchObject({
      volumeMm3: 192_000, volumeApproximate: true, volumeNote: 'Approximate volume: the parts of this model intersect',
    });
  });

  it('32 000 triángulos, manifold y con un solo punto en común: la unión; el Worker decide', async () => {
    const w = await engine.initManifoldEngine();
    const a = w.Manifold.sphere(20, 180), b = a.translate([20, -20, 0]);
    // El vértice (0, 20, 0) de la segunda cae sobre el (20, 0, 0) de la primera: se sueldan, como al importar.
    const mesh = concat([{ m: a }, { m: b }]);
    const expected = w.Manifold.union([a, b]).volume();
    const at = (p: Vec3, from: number) => {
      for (let v = from; v < mesh.positions.length / 3; v++) if (p.every((x, d) => Math.abs(mesh.positions[3 * v + d] - x) < 1e-4)) return v;
      throw new Error('sin vértice en común');
    };
    const first = at([20, 0, 0], 0), second = at([20, 0, 0], a.numVert());
    mesh.indices.forEach((v, i) => v === second && (mesh.indices[i] = first));
    const stats = engine.computeMeshStats(mesh);
    expect(stats).toMatchObject({ isManifold: true });
    expect(stats.triangles).toBeGreaterThan(30_000);
    primeMeshBodies(mesh, 1);
    const r = await requestRealVolume({ mesh, stats });
    expect(r.kind).toBe('united');
    expect(r.realMm3! / expected).toBeCloseTo(1, 5);
  });

  it('malla chica cuyas partes no se pueden separar: se pide y sale aproximada, nunca la suma a secas', async () => {
    // Una caja es la mitad exacta de la otra, con los triángulos intercalados.
    const mesh = weldedMesh(shuffled(boxTriangles([[[0, 0, 0], [40, 20, 20]], [[20, 0, 0], [20, 20, 20]]]), 4));
    const piece = { mesh, stats: engine.computeMeshStats(mesh) };
    expect(mayHaveCrossingParts(piece)).toBe(true);
    expect((await requestRealVolume(piece)).kind).toBe('limit');
  });

  it('solo se tocan: la suma de siempre, sin nota ni pedido al Worker', async () => {
    const runner = vi.fn((mesh: Parameters<typeof computeRealVolume>[0]) => job(computeRealVolume(mesh)));
    setRealVolumeRunner(runner);
    const obj = await importedSharedFace([[0, 0, 0], [40, 0, 0]]);
    const r = (await run('measure_object', { id: obj.id })).result;
    expect(r).toMatchObject({ volumeMm3: 128_000, volumeApproximate: false });
    expect(r).not.toHaveProperty('volumeNote');
    expect(runner).not.toHaveBeenCalled();
  });

  it('separate_bodies: las mismas piezas que el motor y el aviso del cruce', async () => {
    const obj = await importedSharedFace();
    const expected = await engine.splitDisconnectedParts(obj);
    const res = await run('separate_bodies', { id: obj.id });
    expect(res.ok, JSON.stringify(res)).toBe(true);
    expect(meshesOf(store().objects)).toEqual(meshesOf(expected));
    expect(res.warnings?.find((x) => x.code === 'PARTS_OVERLAP')?.params).toEqual({ count: 3, extraMm3: 64_000 });
  });
});

describe('Recuerdo por malla y fallos (criterio 5)', () => {
  beforeEach(() => resetStore());

  it('mover no repite el cálculo: es por malla local', async () => {
    const obj = await crossedCubes();
    const runner = vi.fn((mesh: Parameters<typeof computeRealVolume>[0]) => job(computeRealVolume(mesh)));
    setRealVolumeRunner(runner);
    await requestRealVolume(obj);
    store().setObjectTransform(obj.id, { position: [3, 0, 0], rotation: [0, 0.4, 0] });
    const moved = store().objects[0];
    expect(moved.mesh).toBe(obj.mesh);
    await requestRealVolume(moved);
    expect(runner).toHaveBeenCalledTimes(1);
    expect(peekRealVolume(obj.mesh)?.realMm3).toBeCloseTo(1640, 6);
  });

  it('un fallo del Worker resuelve aproximado con la suma, sin afirmar un cruce ni quedar pendiente', async () => {
    const obj = await crossedCubes();
    setRealVolumeRunner(() => job(Promise.reject(new Error('Engine worker unavailable'))));
    const r = await requestRealVolume(obj);
    expect(r).toEqual({ kind: 'unverified', sumMm3: obj.stats.volumeMm3 });
    const res = await run('measure_object', { id: obj.id });
    expect(res.result).toMatchObject({ volumeMm3: 2000, volumeApproximate: true, volumeNote: 'Approximate volume: could not check whether this model has parts that intersect' });
    expect(res.result).not.toHaveProperty('crossingParts');
    // No se recuerda: un pedido posterior lo intenta de nuevo.
    expect(peekRealVolume(obj.mesh)).toBeUndefined();
  });

  it('malla chica abierta o de una parte: no hace falta preguntar', async () => {
    const box = await addBox(10);
    expect(mayHaveCrossingParts(box)).toBe(false);
    const crossed = await crossedCubes();
    const open = { positions: crossed.mesh.positions, indices: crossed.mesh.indices.slice(3) };
    expect(mayHaveCrossingParts({ mesh: open, stats: engine.computeMeshStats(open) })).toBe(false);
  });

  it('malla grande: no se recorre en el hilo principal; si no es manifold decide el Worker, si lo es basta la cuenta de cuerpos', async () => {
    const box = await addBox(10);
    // Una malla que lanza si se lee: la respuesta sale solo de las estadísticas y de la cuenta guardada.
    const unreadable = (): SceneObject['mesh'] => new Proxy({} as SceneObject['mesh'], { get: () => { throw new Error('se recorrió la malla'); } });
    const big = (isManifold: boolean, mesh = unreadable()) => ({ mesh, stats: { ...box.stats, triangles: 2_000_000, isManifold } });
    expect(mayHaveCrossingParts(big(false))).toBe(true);
    const one = unreadable(), two = unreadable();
    primeMeshBodies(one, 1);
    primeMeshBodies(two, 2);
    // Partes soldadas por una cara cuentan como un solo cuerpo: sin ser manifold, se pide igual.
    expect(mayHaveCrossingParts(big(false, one))).toBe(true);
    expect(mayHaveCrossingParts(big(true, one))).toBe(false);
    expect(mayHaveCrossingParts(big(true, two))).toBe(true);
  });
});

/** Posiciones de las piezas (en orden), para comparar con lo que entrega el motor de siempre. */
const meshesOf = (parts: Array<{ mesh: { positions: Float32Array } }>) => parts.map((p) => Array.from(p.mesh.positions));

describe('Separar cuerpos y por color avisan si hay cruce (criterio 7)', () => {
  beforeEach(() => resetStore());

  it('separate_bodies: las mismas piezas que el motor y el aviso con 2 partes y 360 mm³ de más', async () => {
    const obj = await crossedCubes();
    const expected = await engine.splitDisconnectedParts(obj);
    const res = await run('separate_bodies', { id: obj.id });
    expect(res.ok, JSON.stringify(res)).toBe(true);
    expect(Array.isArray(res.result)).toBe(true);
    expect(res.result).toHaveLength(2);
    expect(meshesOf(store().objects)).toEqual(meshesOf(expected));
    expect(store().objects.map((o) => o.stats.volumeMm3)).toEqual(expected.map((p) => engine.computeMeshStats(p.mesh).volumeMm3));
    const warning = res.warnings?.find((w) => w.code === 'PARTS_OVERLAP');
    expect(warning?.params).toEqual({ count: 2, extraMm3: 360 });
    expect(warning?.message).toBe('2 parts intersect: together they add up to 360 mm³ more than the model.');
    expect(store().toasts.some((t) => t.text === '2 partes se cruzan: juntas suman 360 mm³ más que el modelo.')).toBe(true);
  });

  it('split_disconnected con partes separadas: mismas piezas y sin aviso', async () => {
    const obj = await crossedCubes([30, 0, 0]);
    const res = await run('split_disconnected', { id: obj.id });
    expect(res.result).toHaveLength(2);
    expect(res.warnings?.some((w) => w.code === 'PARTS_OVERLAP') ?? false).toBe(false);
  });

  it('split_by_color: avisa el cruce de las partes del modelo', async () => {
    const obj = await crossedCubes();
    expect((await run('paint_object', { id: obj.id, color: '#ff0000', localPoint: [0, 5, 0] })).ok).toBe(true);
    const res = await run('split_by_color', { id: obj.id });
    expect(res.ok, JSON.stringify(res)).toBe(true);
    expect(res.warnings?.find((w) => w.code === 'PARTS_OVERLAP')?.params).toEqual({ count: 2, extraMm3: 360 });
  }, 60_000);
});
