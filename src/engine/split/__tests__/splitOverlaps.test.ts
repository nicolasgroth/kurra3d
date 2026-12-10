/**
 * @file src/engine/split/__tests__/splitOverlaps.test.ts
 * @description `buildBodies` con cuerpos solapados, con Manifold real sobre celdas armadas a mano.
 * - Los cuerpos de una celda que se solapan en cadena (A con B, B con C, A y C sin tocarse) quedan en uno solo, y lo
 *   que la malla contaba dos veces se informa en `overlapMm3`.
 * - Si el núcleo no deja la unión en un solo cuerpo (respaldo, simulado), quedan como estaban y se avisa
 *   `SPLIT_PIECES_OVERLAP` con los códigos y el solape.
 * - Un fragmento no se funde en una vecina si quedaría solapado con otra pieza: prueba la siguiente; si todas quedan
 *   bloqueadas, queda como pieza propia (`SPLIT_FRAGMENT_KEPT`) y se avisa cada solape que le quedó.
 * - Nunca deja la división sin piezas.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { MeshData, Vec3 } from '../../../types/kura';
import type { EngineWarning } from '../../engineErrors';
import { initManifoldEngine, manifoldToMeshData } from '../../manifoldKernel';
import * as cavities from '../../meshCavities';
import { buildBodies, type BuiltBodies, type Cell } from '../splitBodies';

// Delega en la implementación real; una prueba fuerza el respaldo de la unión una sola vez
vi.mock('../../meshCavities', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../meshCavities')>();
  return { ...real, solidBodyCount: vi.fn(real.solidBodyCount) };
});

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});
afterEach(() => {
  vi.mocked(cavities.solidBodyCount).mockClear();
});

type Box = { min: Vec3; max: Vec3 };
const cubeAt = (b: Box) => w.Manifold.cube([0, 1, 2].map((a) => b.max[a] - b.min[a]) as Vec3, false).translate(b.min);

/** Varias cajas cerradas en una sola malla, sin unir (se solapan como una malla que se cruza consigo misma). */
function shells(boxes: Box[]): Manifold {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const b of boxes) {
    const m = cubeAt(b);
    const d: MeshData = manifoldToMeshData(m);
    m.delete();
    const n0 = positions.length / 3;
    positions.push(...d.positions);
    indices.push(...Array.from(d.indices, (i) => i + n0));
  }
  const mesh = new w.Mesh({ numProp: 3, vertProperties: Float32Array.from(positions), triVerts: Uint32Array.from(indices) });
  return new w.Manifold(mesh);
}

const bounds = [[0, 10, 20, 30], [0, 10, 20], [0, 10]];
const opts = { minFragmentMm3: 500, usable: [200, 200, 200] as Vec3, codeOf: (c: Cell) => `A${c[0] + 1}${c[1] + 1}` };
const paramsOf = (warnings: EngineWarning[], code: string) => warnings.filter((q) => q.code === code).map((q) => q.params);
const volumes = (built: BuiltBodies) => [...built.bodies.values()].map((b) => b.m.volume()).sort((p, q) => q - p);

/** Corre `buildBodies` y libera todo al terminar `check`. */
function withBodies(cells: Array<{ cell: Cell; m: Manifold }>, minFragmentMm3: number, check: (b: BuiltBodies, warnings: EngineWarning[]) => void) {
  const warnings: EngineWarning[] = [];
  const built = buildBodies(w, cells, bounds, { ...opts, minFragmentMm3 }, warnings);
  try {
    check(built, warnings);
  } finally {
    built.cache.dispose();
    for (const b of built.bodies.values()) b.m.delete();
  }
}

describe('buildBodies: cuerpos solapados de una celda', () => {
  it('una cadena A∩B, B∩C (A y C sin tocarse) queda en un solo cuerpo', () => {
    // Tres cajas de 4 × 4 × 4 que se solapan 1 mm con la siguiente: 192 mm³ contados, 160 reales
    const m = shells([
      { min: [0, 0, 0], max: [4, 4, 4] },
      { min: [3, 0, 0], max: [7, 4, 4] },
      { min: [6, 0, 0], max: [10, 4, 4] },
    ]);
    withBodies([{ cell: [0, 0, 0], m }], 0, (built, warnings) => {
      expect(built.bodies.size).toBe(1);
      expect(volumes(built)[0]).toBeCloseTo(160, 6);
      expect(built.cutVolumeMm3).toBeCloseTo(192, 6);
      expect(built.overlapMm3).toBeCloseTo(32, 6);
      expect(warnings).toEqual([]);
    });
  });

  it('si el núcleo no deja la unión en un solo cuerpo, quedan como estaban y se avisa el solape', () => {
    vi.mocked(cavities.solidBodyCount).mockReturnValueOnce(2);
    const m = shells([
      { min: [0, 0, 0], max: [6, 6, 6] },
      { min: [4, 0, 0], max: [10, 6, 6] },
    ]);
    withBodies([{ cell: [0, 0, 0], m }], 0, (built, warnings) => {
      expect(built.bodies.size).toBe(2);
      expect(built.overlapMm3).toBe(0);
      expect(paramsOf(warnings, 'SPLIT_PIECES_OVERLAP')).toEqual([{ code: 'A11·1', other: 'A11·2', volume: 72 }]);
    });
  });
});

describe('buildBodies: fusión de fragmentos sin solapes', () => {
  it('si la vecina con más cara quedaría solapada, prueba la siguiente', () => {
    // Fragmento `f` (8 mm³) en la celda (1,0): toca a `a` (celda (0,0)) en 4 mm² y a `x` (celda (1,1)) en 2 mm². `x`
    // entra 1 mm en la celda de `f` y se solapa con él: fundido en `a`, `f` quedaría solapado con `x`; en `x`, no.
    const cells: Array<{ cell: Cell; m: Manifold }> = [
      { cell: [0, 0, 0], m: cubeAt({ min: [0, 0, 0], max: [10, 10, 10] }) },
      { cell: [1, 0, 0], m: cubeAt({ min: [10, 6, 0], max: [12, 10, 1] }) },
      { cell: [1, 1, 0], m: cubeAt({ min: [10, 9, 0], max: [12, 20, 1] }) },
    ];
    // minFragmentMm3 = 10: solo `f` es fragmento (`x` tiene 22 mm³); umbral de descarte: 1 mm³
    withBodies(cells, 10, (built, warnings) => {
      // `x` absorbió el fragmento (8 mm³, 2 de ellos ya dentro de `x`): 28 mm³; `a` quedó igual
      expect(volumes(built)).toHaveLength(2);
      expect(volumes(built)[0]).toBeCloseTo(1000, 6);
      expect(volumes(built)[1]).toBeCloseTo(28, 6);
      expect(paramsOf(warnings, 'SPLIT_FRAGMENT_MERGED').map((p) => p.code)).toEqual(['A22']);
      expect(paramsOf(warnings, 'SPLIT_FRAGMENT_KEPT')).toEqual([]);
      expect(paramsOf(warnings, 'SPLIT_PIECES_OVERLAP')).toEqual([]);
    });
  });

  it('si el solape bloquea todas las vecinas, queda como pieza propia y se avisa cada solape', () => {
    // Como el anterior, más `y` (celda (2,0), 19 mm³), que entra en `f` 1 mm³ sin tocar su cara: fundido en `a` o en
    // `x`, `f` quedaría solapado con otra pieza
    const cells: Array<{ cell: Cell; m: Manifold }> = [
      { cell: [0, 0, 0], m: cubeAt({ min: [0, 0, 0], max: [10, 10, 10] }) },
      { cell: [1, 0, 0], m: cubeAt({ min: [10, 6, 0], max: [12, 10, 1] }) },
      { cell: [1, 1, 0], m: cubeAt({ min: [10, 9, 0], max: [12, 20, 1] }) },
      { cell: [2, 0, 0], m: cubeAt({ min: [11, 6, 0], max: [30, 7, 1] }) },
    ];
    withBodies(cells, 10, (built, warnings) => {
      expect(built.bodies.size).toBe(4);
      expect(paramsOf(warnings, 'SPLIT_FRAGMENT_MERGED')).toEqual([]);
      expect(paramsOf(warnings, 'SPLIT_FRAGMENT_KEPT')).toEqual([{ code: 'A21', volume: 8 }]);
      const overlaps = paramsOf(warnings, 'SPLIT_PIECES_OVERLAP').sort((p, q) => String(p.other).localeCompare(String(q.other)));
      expect(overlaps).toEqual([
        { code: 'A21', other: 'A22', volume: 2 },
        { code: 'A21', other: 'A31', volume: 1 },
      ]);
    });
  });

  it('nunca deja la división sin piezas: si todo está bajo el umbral de descarte, no descarta nada', () => {
    withBodies([{ cell: [0, 0, 0], m: cubeAt({ min: [0, 0, 0], max: [0.5, 0.5, 0.5] }) }], 500, (built, warnings) => {
      expect(built.bodies.size).toBe(1);
      expect(paramsOf(warnings, 'SPLIT_FRAGMENTS_DISCARDED')).toEqual([]);
    });
  });
});
