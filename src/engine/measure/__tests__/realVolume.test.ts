/**
 * @file src/engine/measure/__tests__/realVolume.test.ts
 * @description Volumen real de un modelo cuyas partes se cruzan (`../realVolume.ts`, criterios 1 a 5 de
 * `docs/diseno/VOLUMEN_REAL_INSPECTOR.md`): dos cubos cruzados dan 1 640 mm³; esferas, cadena y esferas huecas dan el
 * volumen de la unión calculado aquí con Manifold directo (sin el código del lote); escala, giro y espejo; lo que no se
 * cruza sale `none` sin tocar Manifold; tope y unión que falla dejan la suma como aproximada.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData, Vec3 } from '../../../types/kura';
import { initManifoldEngine } from '../../manifoldKernel';
import { computeMeshStats } from '../../meshStats';
import { mirrorMeshAxis } from '../../mirror';
import { computeWorldStats } from '../../worldStats';
import {
  caseMesh, concat, disposeShells, hollowSphere, hollowSpheres, meshOfShells, oneSphere, realVolume as unionVolume,
  separateSpheres, twoSpheres, type ShellSpec,
} from '../../split/__tests__/crossedShellsFixtures';
import { computeRealVolume, realVolumeNeedsCheck, realVolumeWith, worldRealVolume } from '../realVolume';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

const rel = (a: number, b: number) => Math.abs(a - b) / b;

/** Dos cubos de 10 mm, el segundo desplazado 5, 1 y 2 mm (sin unir, una sola malla). */
function crossedCubes(): MeshData {
  const a = w.Manifold.cube([10, 10, 10], false);
  const b = w.Manifold.cube([10, 10, 10], false).translate([5, 1, 2]);
  try {
    return concat([{ m: a }, { m: b }]);
  } finally {
    a.delete();
    b.delete();
  }
}

/** Tres esferas en cadena: cada una cruza solo a su vecina. */
const chain = (x: ManifoldToplevel): ShellSpec[] =>
  [0, 40, 80].map((cx) => ({ solid: x.Manifold.sphere(25, 48).translate([cx, 3, -2]) }));

/** Caso, su malla y el volumen de la unión calculado con Manifold directo. */
function withUnion(make: (x: ManifoldToplevel) => ShellSpec[]): { mesh: MeshData; expected: number } {
  const shells = make(w);
  try {
    return { mesh: meshOfShells(shells), expected: unionVolume(w, shells) };
  } finally {
    disposeShells(shells);
  }
}

describe('Volumen real: dos cubos cruzados (criterio 1)', () => {
  it('1 640 mm³ unidos, 2 000 sumados, 2 partes', async () => {
    const r = await computeRealVolume(crossedCubes());
    expect(r.kind).toBe('united');
    expect(r.realMm3).toBeCloseTo(1640, 6);
    expect(r.sumMm3).toBeCloseTo(2000, 6);
    expect(r.count).toBe(2);
  });

  it('la suma es la misma que las estadísticas de hoy', async () => {
    const mesh = crossedCubes();
    const r = await computeRealVolume(mesh);
    expect(r.sumMm3).toBeCloseTo(computeMeshStats(mesh).volumeMm3, 9);
  });
});

describe('Volumen real contra la unión de Manifold (criterio 2)', () => {
  for (const [tag, make, count] of [
    ['dos esferas cruzadas', twoSpheres, 2],
    ['tres partes en cadena', chain, 3],
    ['dos esferas huecas cruzadas', hollowSpheres, 2],
  ] as const) {
    it(tag, () => {
      const { mesh, expected } = withUnion(make);
      const r = realVolumeWith(w, mesh);
      expect(r.kind).toBe('united');
      expect(r.count).toBe(count);
      expect(rel(r.realMm3!, expected)).toBeLessThanOrEqual(1e-6);
      expect(r.realMm3!).toBeLessThan(r.sumMm3);
    });
  }

  it('una cavidad nunca se rellena: las esferas huecas dan menos que las mismas esferas macizas', () => {
    const hollow = realVolumeWith(w, withUnion(hollowSpheres).mesh);
    const solid = realVolumeWith(w, withUnion(twoSpheres).mesh);
    // Mismas esferas exteriores; las dos cavidades de radio 22 (44 602 mm³ cada una) restan más de 50 000 mm³ aunque
    // la pared de cada esfera ocupe parte de la cavidad de la otra.
    expect(solid.realMm3! - hollow.realMm3!).toBeGreaterThan(50_000);
  });
});

describe('Volumen real con escala, giro y espejo (criterio 3)', () => {
  const united = () => realVolumeWith(w, crossedCubes());

  it('escala no uniforme: el local por |sx·sy·sz|', () => {
    const scale: Vec3 = [2, 0.5, 3];
    const r = worldRealVolume(united(), scale);
    expect(r.realMm3).toBeCloseTo(1640 * 3, 6);
    expect(r.sumMm3).toBeCloseTo(2000 * 3, 6);
    // Coincide con el volumen de la malla de mundo unida con Manifold directo.
    const mesh = crossedCubes();
    const world = computeWorldStats(mesh, [0, 0, 0], scale);
    expect(r.sumMm3).toBeCloseTo(world.volumeMm3, 4);
  });

  it('el giro no cambia el volumen (es por malla local)', () => {
    const mesh = crossedCubes();
    const rotated = computeWorldStats(mesh, [0.3, 1.1, -0.7], [1, 1, 1]);
    expect(rotated.volumeMm3).toBeCloseTo(2000, 3);
    expect(worldRealVolume(united(), [1, 1, 1]).realMm3).toBeCloseTo(1640, 6);
  });

  it('espejo: la malla reflejada da el mismo volumen, positivo; una escala negativa también', () => {
    const r = realVolumeWith(w, mirrorMeshAxis(crossedCubes(), 'x'));
    expect(r.kind).toBe('united');
    expect(r.realMm3).toBeCloseTo(1640, 6);
    const neg = worldRealVolume(united(), [-1, 1, 2]);
    expect(neg.realMm3).toBeCloseTo(3280, 6);
    expect(neg.sumMm3).toBeGreaterThan(0);
  });
});

describe('Lo que no se cruza sale como hoy (criterio 4)', () => {
  /** Cubo de 10 mm al que le falta un triángulo (malla abierta). */
  function openCubePair(): MeshData {
    const m = crossedCubes();
    return { positions: m.positions, indices: m.indices.slice(3) };
  }

  for (const [tag, mesh] of [
    ['una parte', () => caseMesh(w, oneSphere)],
    ['varias separadas', () => caseMesh(w, separateSpheres)],
    ['una ahuecada', () => caseMesh(w, hollowSphere)],
    ['malla abierta', openCubePair],
    ['malla vacía', () => ({ positions: new Float32Array(0), indices: new Uint32Array(0) })],
  ] as const) {
    it(`${tag}: none, sin tocar Manifold y con la suma de hoy`, () => {
      const m = mesh();
      expect(realVolumeNeedsCheck(m)).toBe(false);
      // Sin módulo de Manifold: si lo tocara, lanzaría.
      const r = realVolumeWith(null as unknown as ManifoldToplevel, m);
      expect(r).toEqual({ kind: 'none', sumMm3: expect.any(Number) });
      expect(r.sumMm3).toBeCloseTo(computeMeshStats(m).volumeMm3, 6);
    });
  }

  it('un sólido dentro de la cavidad de otro: se comprueba pero no se cruza (none)', () => {
    const shells: ShellSpec[] = [...hollowSphere(w), { solid: w.Manifold.sphere(10, 48) }];
    const mesh = meshOfShells(shells);
    disposeShells(shells);
    expect(realVolumeWith(w, mesh).kind).toBe('none');
  });
});

describe('Tope y unión que falla (criterio 5)', () => {
  it('sobre el tope: limit, con la suma y sin calcular la unión', () => {
    const r = realVolumeWith(w, crossedCubes(), { limits: { maxShells: 1, maxTriangles: 10, maxPairs: 10 } });
    expect(r.kind).toBe('limit');
    expect(r.realMm3).toBeUndefined();
    expect(r.sumMm3).toBeCloseTo(2000, 6);
  });

  it('sin pares de cajas no hay tope que valga: none (como Dividir)', () => {
    const r = realVolumeWith(w, caseMesh(w, separateSpheres), { limits: { maxShells: 0, maxTriangles: 0, maxPairs: 0 } });
    expect(r.kind).toBe('none');
  });

  it('la unión lanza: failed, con la suma', () => {
    const r = realVolumeWith(w, crossedCubes(), { union: () => { throw new Error('boom'); } });
    expect(r.kind).toBe('failed');
    expect(r.sumMm3).toBeCloseTo(2000, 6);
    expect(r.realMm3).toBeUndefined();
  });
});
