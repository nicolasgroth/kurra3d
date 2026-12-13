/**
 * @file src/engine/split/__tests__/splitShellUnion.test.ts
 * @description Unión de cáscaras que se cruzan antes de dividir (`splitShellUnion.ts`, criterios 4 a 8 de
 * `docs/diseno/VOLUMEN_CASCARAS_CRUZADAS.md`):
 * - Tabla de avisos: cruce y unión → `SPLIT_SHELLS_UNITED`; cruce sin unión → `SPLIT_SHELLS_NOT_UNITED`; sin cruce →
 *   ninguno; cáscaras con cajas separadas → ninguno, aunque el modelo pase el tope.
 * - Lo que no se cruza (una esfera, dos separadas, una ahuecada) se divide igual con y sin la unión.
 * - Cavidades: dos esferas huecas solapadas se unen respetando los huecos (piezas = volumen real).
 * - Pintura: con colores por cara no se une y sale el aviso.
 * - Tope inyectado: sobre él (cáscaras, triángulos o pares de cajas) no se comprueba ni se une (motivo `limit`).
 * - Unión que falla (lanza o su volumen no cuadra): motivo `failed` y Dividir sigue con el modelo original.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData } from '../../../types/kura';
import { localizeEngineWarning } from '../../engineErrors';
import { initManifoldEngine, meshDataToManifold } from '../../manifoldKernel';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { executeBedSplitGeometry, planBedSplit, type BedSplitResult } from '..';
import { isPainted, uniteCrossedShells, type ShellUnionOp } from '../splitShellUnion';
import {
  barGrid, disposeShells, hollowSphere, hollowSpheres, meshOfShells, oneSphere, realVolume, separateSpheres, twoSpheres, type ShellSpec,
} from './crossedShellsFixtures';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

const NO_UNION = { maxShells: 0, maxTriangles: 0, maxPairs: 0 };
const BED40 = { widthMm: 40, depthMm: 40, heightMm: 40 };
const rel = (a: number, b: number) => Math.abs(a - b) / b;
const discarded = (res: BedSplitResult) => Number(res.warnings.find((x) => x.code === 'SPLIT_FRAGMENTS_DISCARDED')?.params.volume ?? 0);
const shellCodes = (res: BedSplitResult) => res.warnings.filter((x) => x.code.startsWith('SPLIT_SHELLS_'));

/** Aviso de la unión de un caso (sin dividir), con el tope y la pintura dados. */
function unionWarning(shells: ShellSpec[], opts: Parameters<typeof uniteCrossedShells>[2] = {}) {
  const m = meshDataToManifold(w, meshOfShells(shells));
  try {
    const r = uniteCrossedShells(w, m, opts);
    if (r.solid !== m) r.solid.delete();
    return r.warning;
  } finally {
    m.delete();
    disposeShells(shells);
  }
}

async function split(mesh: MeshData, shellUnionLimits?: typeof NO_UNION, color?: string, shellUnionOp?: ShellUnionOp): Promise<BedSplitResult> {
  const obj = makeObject('caso', mesh, color ? { color } : {});
  const plan = await planBedSplit(obj, BED40, { maxPieces: 'auto', connector: null, shellUnionLimits, shellUnionOp });
  return executeBedSplitGeometry(obj, plan, { labels: 'none', shellUnionLimits, shellUnionOp });
}


describe('Unión de cáscaras: tabla de avisos (criterio 8)', () => {
  it('cruce y unión: «se unió» con cuántas partes', () => {
    expect(unionWarning(twoSpheres(w))).toEqual({ code: 'SPLIT_SHELLS_UNITED', params: { count: 2 } });
  });

  it('cruce sin unión (pintura): «no se unió»', () => {
    expect(unionWarning(twoSpheres(w), { painted: true })).toEqual({ code: 'SPLIT_SHELLS_NOT_UNITED', params: { count: 2, reason: 'paint' } });
  });

  it('sin cruce: ningún aviso (una esfera, una ahuecada, dos separadas)', () => {
    expect(unionWarning(oneSphere(w))).toBeUndefined();
    expect(unionWarning(hollowSphere(w))).toBeUndefined();
    expect(unionWarning(separateSpheres(w))).toBeUndefined();
  });

  it('cáscaras con cajas separadas: ningún aviso aunque el modelo pase el tope', () => {
    expect(unionWarning(separateSpheres(w), { limits: NO_UNION })).toBeUndefined();
  });

  it('tope de pares: con más pares de cajas que el tope no se hace ninguna intersección (aviso sin comprobar)', () => {
    expect(unionWarning(barGrid(w, 3), { limits: { maxShells: 1e9, maxTriangles: 1e9, maxPairs: 8 } }))
      .toEqual({ code: 'SPLIT_SHELLS_NOT_UNITED', params: { count: 6, reason: 'limit' } });
    expect(unionWarning(barGrid(w, 3), { limits: { maxShells: 1e9, maxTriangles: 1e9, maxPairs: 9 } }))
      .toEqual({ code: 'SPLIT_SHELLS_UNITED', params: { count: 6 } });
  });

  it('unión que lanza o cuyo volumen no cuadra: «no se unió» con motivo failed', () => {
    const throws: ShellUnionOp = () => {
      throw new Error('falla inyectada');
    };
    const shrunk: ShellUnionOp = (parts) => parts[0].scale(0.5);
    for (const union of [throws, shrunk]) {
      expect(unionWarning(twoSpheres(w), { union })).toEqual({ code: 'SPLIT_SHELLS_NOT_UNITED', params: { count: 2, reason: 'failed' } });
    }
  });

  it('pintura: también cuenta una malla con todas las caras de un color que no es el del objeto', () => {
    const mesh: MeshData = { positions: new Float32Array(9), indices: Uint32Array.from([0, 1, 2]) };
    expect(isPainted({ ...mesh, faceColors: ['#22C55E'] }, '#38bdf8')).toBe(true);
    expect(isPainted({ ...mesh, faceColors: ['#38BDF8'] }, '#38bdf8')).toBe(false);
    expect(isPainted(mesh, '#38bdf8')).toBe(false);
  });

  it('tope inyectado: no se comprueba ni se une, y el texto dice que no se pudo comprobar', () => {
    const warning = unionWarning(twoSpheres(w), { limits: { maxShells: 50, maxTriangles: 100, maxPairs: 100 } });
    expect(warning).toEqual({ code: 'SPLIT_SHELLS_NOT_UNITED', params: { count: 2, reason: 'limit' } });
    expect(localizeEngineWarning('es', warning!)).toMatch(/demasiado grande para comprobarlo/);
    expect(localizeEngineWarning('es', { code: 'SPLIT_SHELLS_NOT_UNITED', params: { count: 2, reason: 'paint' } })).toMatch(/no se unió.*no conserva la pintura/);
    expect(localizeEngineWarning('es', { code: 'SPLIT_SHELLS_NOT_UNITED', params: { count: 2, reason: 'failed' } })).toMatch(/la unión previa falló/);
    expect(localizeEngineWarning('en', { code: 'SPLIT_SHELLS_NOT_UNITED', params: { count: 2, reason: 'paint' } })).toMatch(/does not keep per-face paint/);
  });
});

describe('Unión de cáscaras al dividir', () => {
  it('lo que no se cruza se divide igual con y sin la unión, sin aviso nuevo (criterio 4)', async () => {
    for (const make of [oneSphere, separateSpheres, hollowSphere]) {
      const shells = make(w);
      const mesh = meshOfShells(shells);
      disposeShells(shells);
      const a = await split(mesh);
      const b = await split(mesh, NO_UNION);
      expect(shellCodes(a)).toEqual([]);
      expect(a.parts.map((p) => [p.code, p.volumeMm3])).toEqual(b.parts.map((p) => [p.code, p.volumeMm3]));
      expect(a.warnings).toEqual(b.warnings);
      expect(a.sourceVolumeMm3).toBe(b.sourceVolumeMm3);
      expect(a.solidVolumeMm3).toBe(b.solidVolumeMm3);
    }
  }, 240_000);

  it('dos esferas huecas solapadas: se unen respetando las cavidades (criterio 5)', async () => {
    const shells = hollowSpheres(w);
    const real = realVolume(w, shells);
    const mesh = meshOfShells(shells);
    disposeShells(shells);
    const res = await split(mesh);
    expect(shellCodes(res)).toEqual([{ code: 'SPLIT_SHELLS_UNITED', params: { count: 2 } }]);
    const total = res.parts.reduce((s, p) => s + p.volumeMm3, 0) + discarded(res);
    expect(rel(total, real)).toBeLessThan(1e-6);
    expect(rel(res.solidVolumeMm3!, real)).toBeLessThan(1e-6);
  }, 240_000);

  it('dos esferas solapadas de distinto color y un trazo pintado: no se une y avisa (criterio 6)', async () => {
    const shells = twoSpheres(w);
    const first = meshOfShells([shells[0]]).indices.length / 3;
    const mesh = meshOfShells(shells);
    const real = realVolume(w, shells);
    disposeShells(shells);
    const n = mesh.indices.length / 3;
    const faceColors = Array.from({ length: n }, (_, t) => (t < first ? (t < 40 ? '#2563eb' : '#ef4444') : '#22c55e'));
    const res = await split({ ...mesh, faceColors }, undefined, '#ef4444');
    expect(shellCodes(res)).toEqual([{ code: 'SPLIT_SHELLS_NOT_UNITED', params: { count: 2, reason: 'paint' } }]);
    // Sin la unión, el volumen de las piezas queda como hoy (mayor que el real): de eso avisa
    expect(res.solidVolumeMm3 ?? res.sourceVolumeMm3).toBeGreaterThan(real);
  }, 240_000);

  it('unión que falla al dividir: «no se unió» (failed) y las mismas piezas que sin unión', async () => {
    const shells = twoSpheres(w);
    const mesh = meshOfShells(shells);
    disposeShells(shells);
    const throws: ShellUnionOp = () => {
      throw new Error('falla inyectada');
    };
    const failed = await split(mesh, undefined, undefined, throws);
    const original = await split(mesh, NO_UNION);
    expect(shellCodes(failed)).toEqual([{ code: 'SPLIT_SHELLS_NOT_UNITED', params: { count: 2, reason: 'failed' } }]);
    expect(failed.parts.map((p) => [p.code, p.volumeMm3])).toEqual(original.parts.map((p) => [p.code, p.volumeMm3]));
    const rest = (r: BedSplitResult) => r.warnings.filter((x) => !x.code.startsWith('SPLIT_SHELLS_'));
    expect(rest(failed)).toEqual(rest(original));
    expect(failed.solidVolumeMm3).toBe(original.solidVolumeMm3);
  }, 240_000);

  it('todas las caras de un color que no es el del objeto: no se une al dividir (pintura)', async () => {
    const shells = twoSpheres(w);
    const mesh = meshOfShells(shells);
    disposeShells(shells);
    const res = await split({ ...mesh, faceColors: Array.from({ length: mesh.indices.length / 3 }, () => '#22c55e') }, undefined, '#38bdf8');
    expect(shellCodes(res)).toEqual([{ code: 'SPLIT_SHELLS_NOT_UNITED', params: { count: 2, reason: 'paint' } }]);
  }, 240_000);

  it('tope inyectado al dividir: «no se unió» sin comprobar y Dividir sigue como hoy (criterio 7)', async () => {
    const shells = twoSpheres(w);
    const mesh = meshOfShells(shells);
    disposeShells(shells);
    const res = await split(mesh, NO_UNION);
    expect(shellCodes(res)).toEqual([{ code: 'SPLIT_SHELLS_NOT_UNITED', params: { count: 2, reason: 'limit' } }]);
    expect(res.parts.length).toBeGreaterThan(0);
  }, 240_000);
});
