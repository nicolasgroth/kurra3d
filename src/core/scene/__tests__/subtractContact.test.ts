/**
 * @file src/core/scene/__tests__/subtractContact.test.ts
 * @description Contacto real de un negativo con un sólido, con mallas del motor: cada respuesta se compara con el
 * volumen que quita la resta exacta. Incluye los casos en que las cajas se cruzan y las piezas no.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import { computeMeshStats, createPrimitiveMesh, runBooleanOperation } from '../../../engine';
import type { MeshData, SceneObject, Vec3 } from '../../../types/kura';
import { fakeBox } from '../../../test/fakeObjects';
import { boxesOverlap } from '../overlap';
import { CONTACT_MAX_TRIANGLES, subtractContact } from '../subtractContact';

let n = 0;
const place = (mesh: MeshData, position: Vec3 = [0, 0, 0], patch: Partial<SceneObject> = {}): SceneObject => ({
  ...fakeBox(`p${n += 1}`, 'pieza', 10), mesh, stats: computeMeshStats(mesh), position, rotation: [0, 0, 0], scale: [1, 1, 1], ...patch,
});
/** Volumen (mm³) que `hole` le quita a `solid` con la resta exacta. */
async function removed(solid: SceneObject, hole: SceneObject): Promise<number> {
  const before = await runBooleanOperation(solid, { ...hole, position: [1e4, 0, 0] }, 'subtract');
  const after = await runBooleanOperation(solid, hole, 'subtract');
  return computeMeshStats(before.mesh).volumeMm3 - computeMeshStats(after.mesh).volumeMm3;
}

const mesh = {} as Record<'tube' | 'plug' | 'bar' | 'cube' | 'sphere' | 'big' | 'drill' | 'rod', MeshData>;
beforeAll(async () => {
  const box = (width: number, height: number, depth: number) => createPrimitiveMesh('box', { width, height, depth });
  mesh.tube = await createPrimitiveMesh('tube', { outerRadius: 15, innerRadius: 10, height: 30 });
  mesh.plug = await createPrimitiveMesh('cylinder', { radius: 5.5, height: 40 });
  mesh.bar = await box(80, 10, 10);
  mesh.cube = await box(6, 6, 6);
  mesh.sphere = await createPrimitiveMesh('sphere', { radius: 20 });
  mesh.big = await box(40, 40, 40);
  mesh.drill = await createPrimitiveMesh('cylinder', { radius: 4, height: 60 });
  mesh.rod = await createPrimitiveMesh('cylinder', { radius: 4, height: 20 });
});

describe('las cajas se cruzan pero la resta no quita nada', () => {
  const cases: Record<string, () => [SceneObject, SceneObject]> = {
    'cilindro dentro del hueco de un tubo': () => [place(mesh.tube), place(mesh.plug)],
    'negativo en la esquina vacía de una barra girada 45°': () => [place(mesh.bar, [0, 0, 0], { rotation: [0, Math.PI / 4, 0] }), place(mesh.cube, [22, 2, 22])],
    'cubo en la esquina de la caja de una esfera': () => [place(mesh.sphere), place(mesh.cube, [16.5, 1, 16.5])],
  };
  it.each(Object.entries(cases))('%s', async (_name, pair) => {
    const [solid, hole] = pair();
    expect(boxesOverlap(solid, hole)).toBe(true);
    expect(await removed(solid, hole)).toBeCloseTo(0, 3);
    expect(subtractContact(solid, hole)).toBe('none');
  });
});

describe('la resta sí quita volumen', () => {
  const cases: Record<string, () => [SceneObject, SceneObject]> = {
    'el mismo cilindro cruzando la pared del tubo': () => [place(mesh.tube), place(mesh.plug, [6, 0, 0])],
    'el negativo sobre la barra girada': () => [place(mesh.bar, [0, 0, 0], { rotation: [0, Math.PI / 4, 0] }), place(mesh.cube, [22, 2, -22])],
    'el cubo entrando en la esfera': () => [place(mesh.sphere), place(mesh.cube, [12, 17, 5])],
    'contenido por completo en el sólido': () => [place(mesh.big), place(mesh.cube, [0, 10, 0])],
    'sólido contenido por completo en el negativo, escalado y espejado': () => [place(mesh.cube, [0, 10, 0]), place(mesh.cube, [0, 0, 0], { scale: [-8, 8, 8] })],
    'pasante y centrado': () => [place(mesh.big), place(mesh.drill, [0, -5, 0])],
    'ciego, con las bases en el mismo plano': () => [place(mesh.big), place(mesh.rod)],
    'del mismo tamaño que el sólido': () => [place(mesh.big), place(mesh.big)],
  };
  it.each(Object.entries(cases))('%s', async (_name, pair) => {
    const [solid, hole] = pair();
    // Si el negativo cubre al sólido la resta queda vacía (error tipado): también quita todo.
    const volume = await removed(solid, hole).catch((e: { code?: string }) => (e.code === 'BOOLEAN_EMPTY_RESULT' ? Infinity : Promise.reject(e)));
    expect(volume).toBeGreaterThan(1);
    expect(subtractContact(solid, hole)).toBe('cuts');
  });
});

describe('sin prueba no afirma', () => {
  it('un tapón del diámetro exacto del hueco solo se apoya', async () => {
    const exact = place(await createPrimitiveMesh('cylinder', { radius: 10, height: 40, segments: 36 }));
    expect(await removed(place(mesh.tube), exact)).toBeCloseTo(0, 2);
    expect(subtractContact(place(mesh.tube), exact)).toBe('maybe');
  });

  it('una malla abierta que no se cruza', () => {
    expect(subtractContact(place(mesh.tube), place({ ...mesh.plug, positions: mesh.plug.positions.slice() }, [0, 0, 0], { stats: { ...computeMeshStats(mesh.plug), isManifold: false } }))).toBe('maybe');
  });

  it('una malla más densa que el tope, solo si las cajas se cruzan', () => {
    const dense: MeshData = { ...mesh.plug, indices: new Uint32Array((CONTACT_MAX_TRIANGLES + 1) * 3) };
    expect(subtractContact(place(mesh.tube), { ...place(mesh.plug), mesh: dense })).toBe('maybe');
    expect(subtractContact(place(mesh.tube), { ...place(mesh.plug, [500, 0, 0]), mesh: dense })).toBe('none');
  });
});

it('una parte suelta metida en el sólido cuenta aunque la primera quede afuera', async () => {
  const far = place(mesh.cube, [100, 10, 0]);
  const both = await runBooleanOperation(far, place(mesh.cube, [0, 10, 0]), 'union');
  expect(subtractContact(place(mesh.big), place(both.mesh, both.position))).toBe('cuts');
  expect(subtractContact(place(mesh.big), place(both.mesh, [both.position[0] + 300, both.position[1], 0]))).toBe('none');
});

it('mover las dos piezas juntas da lo mismo', () => {
  const at = (dx: number) => subtractContact(place(mesh.tube, [dx, 0, 7]), place(mesh.plug, [dx, 0, 7]));
  expect([at(0), at(33.3), at(-120.7)]).toEqual(['none', 'none', 'none']);
});

describe('piezas de varios cuerpos en una malla', () => {
  /** Las dos mallas en una, sin unirlas (como «Combinar»), con `b` corrida y, si se pide, con las caras al revés. */
  const joined = (a: MeshData, b: MeshData, offset: Vec3, flip = false): MeshData => {
    const base = a.positions.length / 3;
    const moved = Array.from(b.positions, (v, i) => v + offset[i % 3]);
    const faces = Array.from(b.indices, (_, i) => base + b.indices[flip ? i - (i % 3) + 2 - (i % 3) : i]);
    return { ...a, positions: Float32Array.from([...a.positions, ...moved]), indices: Uint32Array.from([...a.indices, ...faces]) };
  };

  it('enterrado donde se enciman dos cuerpos combinados: corta, en los dos sentidos', async () => {
    const pair = place(joined(mesh.big, mesh.big, [15, 0, 0]));
    const buried = place(mesh.cube, [8, 10, 0]);
    expect(await removed(pair, buried)).toBeGreaterThan(1);
    expect(subtractContact(pair, buried)).toBe('cuts');
    expect(subtractContact(buried, pair)).toBe('cuts');
  });

  it('dentro de la cavidad de una pieza hueca no toca nada', () => {
    const shell = place(joined(mesh.big, place(mesh.tube).mesh, [0, 5, 0], true));
    // El tubo es la cavidad: dentro de su pared no hay material; en su centro, sí.
    const small = (position: Vec3) => place(mesh.cube, position, { scale: [0.3, 0.3, 0.3] });
    expect(subtractContact(shell, small([12.5, 15, 0]))).toBe('none');
    expect(subtractContact(shell, small([0, 15, 0]))).toBe('cuts');
  });

  it('mismas posiciones con otros triángulos: no reutiliza la respuesta', () => {
    const both = joined(mesh.big, mesh.cube, [100, 0, 0]);
    const inner = place(mesh.cube, [0, 10, 0]);
    expect(subtractContact(place(both), inner)).toBe('cuts');
    // Mismo arreglo de posiciones y misma pose, sin los triángulos del cubo grande.
    expect(subtractContact(place({ ...both, indices: both.indices.slice(mesh.big.indices.length) }), inner)).toBe('none');
  });
});
