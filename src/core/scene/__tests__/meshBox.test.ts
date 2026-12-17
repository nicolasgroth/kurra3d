/**
 * @file src/core/scene/__tests__/meshBox.test.ts
 * @description Criterio 1 de «importar sin pausa»: las cajas guardadas (`placedBox`, `exactWorldBounds`,
 * `meshLocalBox`) dan lo mismo que el recorrido completo de antes con piezas sin girar,
 * giradas, escaladas, en espejo y vacías, también tras mover y girar con la caché ya llena. El cálculo de antes está
 * copiado en `legacyBoxes.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../../../types/kura';
import { exactWorldBounds, meshLocalBox, meshLocalBox3, placedBox } from '../meshBox';
import { legacyWorldBounds, legacyWorldBox, type BoxedLike } from './legacyBoxes';

type Obj = BoxedLike & { position: Vec3; rotation: Vec3; scale: Vec3 };
const oldWorldBox = legacyWorldBox;
const oldWorldBounds = legacyWorldBounds;

/** Nube de puntos irregular (determinista) que no es simétrica en ningún eje. */
function cloud(n: number, seed = 7): Float32Array {
  const out = new Float32Array(3 * n);
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < out.length; i += 3) {
    out[i] = 12.3 + rnd() * 41.7;
    out[i + 1] = -3.1 + rnd() * 17.9;
    out[i + 2] = -55.5 + rnd() * 9.25;
  }
  return out;
}

const TOL = 1e-6;
const box6 = (b: THREE.Box3) => [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z];
const bounds6 = (b: ReturnType<typeof oldWorldBounds>) => [b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ];

function expectClose(a: number[], b: number[]) {
  expect(a).toHaveLength(b.length);
  a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThan(TOL));
}

function expectSame(obj: Obj) {
  const oldBox = oldWorldBox(obj);
  const newBox = placedBox(obj);
  if (!oldBox) expect(newBox).toBeNull();
  else expectClose(box6(newBox!), box6(oldBox));
  expectClose(bounds6(exactWorldBounds(obj)), bounds6(oldWorldBounds(obj)));
}

const POSES: Array<{ name: string; position: Vec3; rotation: Vec3; scale: Vec3 }> = [
  { name: 'sin girar', position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
  { name: 'sin girar, movida', position: [17.25, 3.5, -101.125], rotation: [0, 0, 0], scale: [1, 1, 1] },
  { name: 'giro -0', position: [1, 2, 3], rotation: [-0, 0, -0], scale: [1, 1, 1] },
  { name: 'girada en Y', position: [5, 0, -5], rotation: [0, Math.PI / 5, 0], scale: [1, 1, 1] },
  { name: 'girada en tres ejes', position: [-40, 12, 8], rotation: [0.3, -1.1, 2.7], scale: [1, 1, 1] },
  { name: 'escalada', position: [2, 0, 2], rotation: [0, 0, 0], scale: [2.5, 0.4, 1.75] },
  { name: 'escalada y girada', position: [2, 0, 2], rotation: [0.7, 0.2, -0.4], scale: [2.5, 0.4, 1.75] },
  { name: 'espejo X', position: [0, 0, 0], rotation: [0, 0, 0], scale: [-1, 1, 1] },
  { name: 'espejo en dos ejes, escalada', position: [9, 1, -3], rotation: [0, 0, 0], scale: [-1.5, 1, -0.25] },
  { name: 'espejo y girada', position: [9, 1, -3], rotation: [Math.PI / 2, 0, 0.5], scale: [1, -2, 1] },
  { name: 'escala cero en un eje', position: [0, 4, 0], rotation: [0, 0, 0], scale: [1, 0, 1] },
];

describe('meshBox: mismas cajas que el recorrido completo', () => {
  const positions = cloud(500);

  for (const pose of POSES) {
    it(`pieza ${pose.name}`, () => {
      expectSame({ mesh: { positions }, ...pose });
      // Segunda vez, con la caché ya llena.
      expectSame({ mesh: { positions }, ...pose });
    });
  }

  it('malla vacía: placedBox null, exactWorldBounds en ceros, sin caja local', () => {
    const empty = { mesh: { positions: new Float32Array() }, position: [3, 4, 5] as Vec3, rotation: [0.2, 0, 0] as Vec3, scale: [1, 1, 1] as Vec3 };
    expectSame(empty);
    expect(placedBox(empty)).toBeNull();
    expect(meshLocalBox(empty.mesh.positions)).toBeNull();
    const target = new THREE.Box3(new THREE.Vector3(1, 1, 1), new THREE.Vector3(2, 2, 2));
    expect(meshLocalBox3(empty.mesh.positions, target)).toBeNull();
    expect(target.isEmpty()).toBe(true);
  });

  it('un solo vértice', () => {
    expectSame({ mesh: { positions: new Float32Array([1, -2, 3]) }, position: [0, 1, 0], rotation: [0.1, 0.2, 0.3], scale: [2, 2, 2] });
  });

  it('mover y girar con la caché llena sigue igual al recorrido completo', () => {
    const obj: Obj = { mesh: { positions }, position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] };
    const steps: Array<Partial<Obj>> = [
      { position: [10, 0, 0] },
      { rotation: [0, 0.5, 0] },
      { position: [-20, 3, 7] },
      { rotation: [0, 0.5, 0.25] },
      { scale: [2, 2, 2] },
      { position: [0, 0, 0] },
      { rotation: [0, 0, 0] },
      { scale: [-1, 1, 1] },
      { rotation: [1, 0, 0] },
    ];
    for (const step of steps) {
      Object.assign(obj, step);
      expectSame({ ...obj });
    }
  });

  it('una malla nueva (otro arreglo) no hereda la caja de la anterior', () => {
    const a = cloud(50, 3);
    const b = new Float32Array(a);
    for (let i = 0; i < b.length; i++) b[i] += 100;
    const pose = { position: [0, 0, 0] as Vec3, rotation: [0.4, 0, 0] as Vec3, scale: [1, 1, 1] as Vec3 };
    expectSame({ mesh: { positions: a }, ...pose });
    expectSame({ mesh: { positions: b }, ...pose });
    expectSame({ mesh: { positions: a }, ...pose, rotation: [0, 0, 0] });
    expectSame({ mesh: { positions: b }, ...pose, rotation: [0, 0, 0] });
  });

  it('cada llamada devuelve un objeto nuevo y la caché no se puede mutar desde fuera', () => {
    const obj: Obj = { mesh: { positions }, position: [1, 2, 3], rotation: [0.3, 0, 0], scale: [1, 1, 1] };
    const first = exactWorldBounds(obj);
    first.minX -= 1000;
    expectClose(bounds6(exactWorldBounds(obj)), bounds6(oldWorldBounds(obj)));
    const placed = placedBox(obj)!;
    placed.min.x -= 1000;
    expectClose(box6(placedBox(obj)!), box6(oldWorldBox(obj)!));
    const local = meshLocalBox3(positions, new THREE.Box3())!;
    local.min.x -= 1000;
    expect(meshLocalBox(positions)!.min[0]).toBeCloseTo(new THREE.Box3().setFromArray(positions).min.x, 9);
    expect(Object.isFrozen(meshLocalBox(positions)!.min)).toBe(true);
  });

  it('la caja local coincide con Box3.setFromArray', () => {
    const local = meshLocalBox3(positions, new THREE.Box3())!;
    expectClose(box6(local), box6(new THREE.Box3().setFromArray(positions)));
  });
});
