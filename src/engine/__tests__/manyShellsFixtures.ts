/**
 * @file src/engine/__tests__/manyShellsFixtures.ts
 * @description Mallas de prueba con muchas cáscaras cerradas (cubos de 12 triángulos armados a mano, sin Manifold):
 * cubos de 20 mm con un hueco cúbico de 10 mm y cubos sueltos de 10 mm en una rejilla cuadrada, con la opción de
 * dar vuelta cáscaras sueltas o un cubo con hueco entero. Para el tope de trabajo del anidamiento (Reparar y
 * diagnóstico con más de 64 partes).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { MeshData, Vec3 } from '../../types/kura';

/** Un cubo de la malla: centro, lado (mm) y si va con las caras hacia dentro. */
export interface CubeSpec {
  center: Vec3;
  size: number;
  inward?: boolean;
}

/** Caras del cubo unidad (vértice `i` = bits x, y, z) y su normal hacia fuera. */
const FACES: Array<{ quad: [number, number, number, number]; n: Vec3 }> = [
  { quad: [0, 2, 3, 1], n: [0, 0, -1] },
  { quad: [4, 5, 7, 6], n: [0, 0, 1] },
  { quad: [0, 1, 5, 4], n: [0, -1, 0] },
  { quad: [2, 6, 7, 3], n: [0, 1, 0] },
  { quad: [0, 4, 6, 2], n: [-1, 0, 0] },
  { quad: [1, 3, 7, 5], n: [1, 0, 0] },
];

/** Une los cubos en una sola malla, sin soldar entre ellos. */
export function cubesMesh(cubes: readonly CubeSpec[]): MeshData {
  const positions = new Float32Array(cubes.length * 24);
  const indices = new Uint32Array(cubes.length * 36);
  cubes.forEach((c, k) => {
    const h = c.size / 2;
    for (let v = 0; v < 8; v++) {
      for (let a = 0; a < 3; a++) positions[k * 24 + v * 3 + a] = c.center[a] + ((v >> a) & 1 ? h : -h);
    }
    let t = k * 36;
    for (const { quad } of FACES) {
      for (const [a, b, d] of [[quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]]) {
        indices[t++] = k * 8 + a;
        indices[t++] = k * 8 + (c.inward ? d : b);
        indices[t++] = k * 8 + (c.inward ? b : d);
      }
    }
  });
  return { positions, indices };
}

/** Cubo de 20 mm con hueco de 10 mm en `at` (dos cáscaras); `reversed` da vuelta las dos. */
export const holedCube = (at: Vec3, reversed = false): CubeSpec[] => [
  { center: at, size: 20, inward: reversed },
  { center: at, size: 10, inward: !reversed },
];

/** `count` cubos sueltos de 10 mm en una rejilla cuadrada a partir de x = 30 mm (paso 15 mm). */
export function looseCubes(count: number, inward: (i: number) => boolean = () => false): CubeSpec[] {
  const side = Math.max(1, Math.ceil(Math.sqrt(count)));
  return Array.from({ length: count }, (_, i) => ({ center: [30 + 15 * (i % side), 15 * Math.floor(i / side), 0] as Vec3, size: 10, inward: inward(i) }));
}

/** Cubo con hueco en el origen más cubos sueltos hasta sumar `shells` cáscaras cerradas. */
export const holeAmongLoose = (shells: number): CubeSpec[] => [...holedCube([0, 0, 0]), ...looseCubes(shells - 2)];

/** Volumen con signo esperado de una lista de cubos (mm³). */
export const expectedVolume = (cubes: readonly CubeSpec[]): number => cubes.reduce((s, c) => s + (c.inward ? -1 : 1) * c.size ** 3, 0);
