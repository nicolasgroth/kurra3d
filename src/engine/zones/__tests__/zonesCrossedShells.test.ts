/**
 * @file src/engine/zones/__tests__/zonesCrossedShells.test.ts
 * @description Dividir por zonas con cáscaras que se cruzan (`zoneShellUnion.ts`): dos esferas solapadas (una zona
 * cada una, dos árboles sin frontera) se unen antes de cortar y quedan en un solo árbol y una pieza con el volumen
 * real; una esfera chica metida entera en otra desaparece en la unión y su zona se queda sin pieza, sin romper el corte;
 * con pintura (también todas las caras de un color que no es el del objeto) se une igual; sobre el tope no se une y sale
 * el aviso.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData } from '../../../types/kura';
import { initManifoldEngine, meshDataToManifold } from '../../manifoldKernel';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { concat, disposeShells, meshOfShells, realVolume, twoSpheres, type ShellSpec } from '../../split/__tests__/crossedShellsFixtures';
import type { ZoneSolid } from '../zoneSolid';
import { uniteZoneShells } from '../zoneShellUnion';
import type { ZoneRecipe } from '../zoneTypes';
import { splitObjectByZones } from '../zoneSplit';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

const BRANCHES: ZoneRecipe = { method: 'branches', sensitivity: 0.1, edits: [] };
const NO_UNION = { maxShells: 0, maxTriangles: 0, maxPairs: 0 };
const rel = (a: number, b: number) => Math.abs(a - b) / b;

function caseOf(make: (w: ManifoldToplevel) => ShellSpec[]): { mesh: MeshData; real: number } {
  const shells = make(w);
  try {
    return { mesh: meshOfShells(shells), real: realVolume(w, shells) };
  } finally {
    disposeShells(shells);
  }
}

async function split(mesh: MeshData, execute: Record<string, unknown> = {}, color?: string) {
  const obj = makeObject('esferas', mesh, color ? { color } : {});
  return splitObjectByZones(obj, BRANCHES, { execute: { connector: null, ...execute } });
}

const shellWarnings = (warnings: Array<{ code: string; params: Record<string, unknown> }>) => warnings.filter((x) => x.code.startsWith('SPLIT_SHELLS_'));
const partsVolume = (parts: Array<{ volumeMm3: number }>) => parts.reduce((s, p) => s + p.volumeMm3, 0);

describe('Dividir por zonas: cáscaras que se cruzan', () => {
  it('dos esferas solapadas: sus zonas terminan en un solo árbol y una pieza con el volumen real', async () => {
    const { mesh, real } = caseOf(twoSpheres);
    const { plan, split: res } = await split(mesh);
    expect(plan.zones.length).toBeGreaterThanOrEqual(2);
    expect(shellWarnings(res.warnings)).toEqual([{ code: 'SPLIT_SHELLS_UNITED', params: { count: 2 } }]);
    expect(rel(res.solidVolumeMm3!, real)).toBeLessThan(1e-6);
    expect(rel(partsVolume(res.parts), real)).toBeLessThan(1e-6);
    // Sin la unión, las dos esferas quedan como dos piezas que se solapan
    const { split: before } = await split(mesh, { shellUnionLimits: NO_UNION });
    expect(before.parts.length).toBeGreaterThan(res.parts.length);
    expect(shellWarnings(before.warnings).map((x) => x.params.reason)).toEqual(['limit']);
  }, 240_000);

  it('una esfera metida entera en otra: su zona se queda sin pieza y el corte sigue', async () => {
    const { mesh, real } = caseOf((m) => [{ solid: m.Manifold.sphere(30, 48) }, { solid: m.Manifold.sphere(10, 32).translate([5, 3, 2]) }]);
    const { split: res } = await split(mesh);
    expect(shellWarnings(res.warnings)).toEqual([{ code: 'SPLIT_SHELLS_UNITED', params: { count: 2 } }]);
    expect(res.parts).toHaveLength(1);
    expect(rel(partsVolume(res.parts), real)).toBeLessThan(1e-6);
  }, 240_000);

  it('con pintura (todas las caras de un color que no es el del objeto) se une igual y las piezas conservan el color', async () => {
    const { mesh } = caseOf(twoSpheres);
    const painted = { ...mesh, faceColors: Array.from({ length: mesh.indices.length / 3 }, () => '#22c55e') };
    const { split: res } = await split(painted, {}, '#38bdf8');
    expect(shellWarnings(res.warnings)).toEqual([{ code: 'SPLIT_SHELLS_UNITED', params: { count: 2 } }]);
    // Sin cortes la pieza queda toda verde; con tapas, también del color base
    for (const p of res.parts) expect(p.mesh.faceColors?.includes('#22c55e') && p.mesh.faceColors.every((c) => c === '#22c55e' || c === '#38bdf8')).toBe(true);
  }, 240_000);

  it('sobre el tope no se une y avisa sin comprobar', async () => {
    const { mesh } = caseOf(twoSpheres);
    const { split: res } = await split(mesh, { shellUnionLimits: { maxShells: 1, maxTriangles: 1e9, maxPairs: 1e9 } });
    expect(shellWarnings(res.warnings)).toEqual([{ code: 'SPLIT_SHELLS_NOT_UNITED', params: { count: 2, reason: 'limit' } }]);
  }, 240_000);
});

describe('Dividir por zonas: huecos que se cruzan dentro de una parte', () => {
  const crossedHoles = (): MeshData => {
    const body = w.Manifold.cube([40, 40, 40], true), h1 = w.Manifold.cube([30, 10, 10], true), h2 = w.Manifold.cube([10, 30, 10], true);
    try {
      return concat([{ m: body }, { m: h1, flip: true }, { m: h2, flip: true }]);
    } finally {
      for (const m of [body, h1, h2]) m.delete();
    }
  };

  it('el sólido de las zonas lleva el aviso de volumen aproximado', () => {
    const solid = meshDataToManifold(w, crossedHoles());
    const { cavitiesWarning, zs } = uniteZoneShells(w, { solid } as ZoneSolid, new Int32Array(1), {});
    zs.solid.delete();
    expect(cavitiesWarning).toMatchObject({ code: 'CAVITIES_CROSSED', params: { count: 2 } });
  });

  it('no entrega piezas cuyo volumen no cuadra: se detiene y pide reparar', async () => {
    await expect(split(crossedHoles())).rejects.toMatchObject({ code: 'ZONES_CUT_FAILED' });
  }, 60_000);
});
