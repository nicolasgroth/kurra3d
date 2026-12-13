/**
 * @file src/engine/split/__tests__/splitPaint.test.ts
 * @description «Dividir conserva la pintura por cara» (`docs/diseno/DIVIDIR_CONSERVA_PINTURA.md`), motor de Dividir por
 * cama y con cortes a mano: esfera de radio 30 mm con el color base y dos colores pintados. Criterios 1 y 2: las caras
 * originales de las piezas conservan su color (con la geometría del caso, sin contar las que tocan un borde entre
 * colores) y la superficie de cada color coincide con la del modelo (0,5 %). Criterio 3: tapas de corte y caras de
 * conectores en el color base; una pieza lleva `faceColors` solo si tiene caras de otro color. Criterio 6: dos esferas
 * pintadas que se cruzan se unen antes de cortar y cada cara exterior conserva el color de la esfera de la que viene.
 * Criterio 8: la caché de cortes distingue la pintura y se sigue reutilizando con un modelo pintado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Vec3 } from '../../../types/kura';
import { initManifoldEngine } from '../../manifoldKernel';
import { makeObject } from '../../__tests__/geometryTestUtils';
import {
  executeBedSplitGeometry, planBedSplit, type BedSplitExecuteOptions, type BedSplitPlanOptions, type BedSplitResult, type SplitConnectorOptions,
} from '..';
import { applyTransformToMesh } from '../../primitives';
import { cutGridKey } from '../splitCells';
import { cutKey, recallCut } from '../splitCutCache';
import { closeSplitMesh } from '../splitMeshClean';
import { unionKey } from '../splitShellUnion';
import { splitPaintOf } from '../splitPaint';
import {
  areaByColor, BASE, nearSphereBorder, paintedSphere, readPieceColors, sphereColorAt, worstAreaError, type PieceColorReport,
  GREEN, RADIUS, RED,
} from './paintFixtures';
import { disposeShells, meshOfShells, realVolume, twoSpheres } from './crossedShellsFixtures';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

const BED40 = { widthMm: 40, depthMm: 40, heightMm: 40 };
const BED200 = { widthMm: 200, depthMm: 200, heightMm: 200 };

async function split(bed: typeof BED40, plan: BedSplitPlanOptions = {}, exec: BedSplitExecuteOptions = {}) {
  const mesh = paintedSphere(w);
  const obj = makeObject('esfera', mesh, { color: BASE });
  const p = await planBedSplit(obj, bed, { maxPieces: 'auto', connector: null, ...plan });
  const res = await executeBedSplitGeometry(obj, p, { labels: 'none', ...exec });
  return { mesh, res };
}

function report(res: BedSplitResult): PieceColorReport {
  const pieces = res.parts.map((p) => ({ mesh: p.mesh, offset: p.assembly.position, color: BASE }));
  return readPieceColors(pieces, BASE, [[0, 0, 0]], sphereColorAt, nearSphereBorder);
}

/** Lo que piden los criterios 2 y 3 sobre un resultado. */
function expectPaintKept(mesh: ReturnType<typeof paintedSphere>, res: BedSplitResult): PieceColorReport {
  const r = report(res);
  expect(r.checkedOriginal).toBeGreaterThan(500);
  expect(r.wrongOriginal).toBe(0);
  expect(worstAreaError(areaByColor(mesh, BASE), r.originalArea)).toBeLessThan(0.005);
  expect(r.newFaces).toBeGreaterThan(0);
  expect(r.wrongNew).toBe(0);
  for (const p of res.parts) {
    const fc = p.mesh.faceColors;
    // Solo lleva pintura por cara si alguna cara no es del color base
    if (fc) {
      expect(fc).toHaveLength(p.mesh.indices.length / 3);
      expect(fc.some((c) => c !== BASE)).toBe(true);
    }
  }
  return r;
}

describe('Dividir conserva la pintura: por cama y con cortes a mano', () => {
  it('por cama de 40 × 40 × 40 mm: cada pieza conserva el color de sus caras (criterios 1 y 2)', async () => {
    const { mesh, res } = await split(BED40);
    expect(res.parts.length).toBe(8);
    expectPaintKept(mesh, res);
    expect(res.parts.filter((p) => p.mesh.faceColors).length).toBeGreaterThan(0);
  }, 240_000);

  it('con un corte a mano en X = 5: las dos piezas conservan la pintura (criterios 1 y 2)', async () => {
    const { mesh, res } = await split(BED200, { manualCuts: [{ axis: 'x', positionMm: 5 }] });
    expect(res.parts.length).toBe(2);
    expectPaintKept(mesh, res);
  }, 240_000);
});

describe('Dividir conserva la pintura: partes que se cruzan (criterio 6)', () => {
  const BLUE = '#2563eb';
  const A: Vec3 = [0, 0, 0];
  const B: Vec3 = [22, 12, 8];
  const off = (c: Vec3, s: Vec3) => Math.hypot(c[0] - s[0], c[1] - s[1], c[2] - s[2]) - RADIUS;
  /** Esfera A roja con un trazo azul abajo (y < −24), esfera B verde; el objeto es del color base. */
  const colorAt = (c: Vec3) => (Math.abs(off(c, A)) < Math.abs(off(c, B)) ? (c[1] < -24 ? BLUE : RED) : GREEN);
  const near = (c: Vec3) => (Math.abs(off(c, A)) < 1 && Math.abs(off(c, B)) < 1) || Math.abs(c[1] + 24) < 4.5;

  it('dos esferas pintadas solapadas: se unen, cada cara lleva el color de su esfera y el volumen es el real', async () => {
    const shells = twoSpheres(w);
    const mesh = meshOfShells(shells);
    const real = realVolume(w, shells);
    disposeShells(shells);
    const n = mesh.indices.length / 3;
    const centroid = (t: number): Vec3 => [0, 1, 2].map((a) => [0, 1, 2].reduce((sum, k) => sum + mesh.positions[3 * mesh.indices[3 * t + k] + a], 0) / 3) as Vec3;
    const first = n / 2;
    const faceColors = Array.from({ length: n }, (_, t) => (t < first ? (centroid(t)[1] < -24 ? BLUE : RED) : GREEN));
    const obj = makeObject('esferas', { ...mesh, faceColors }, { color: BASE });
    const plan = await planBedSplit(obj, BED40, { maxPieces: 'auto', connector: null });
    const res = await executeBedSplitGeometry(obj, plan, { labels: 'none' });
    expect(res.warnings.filter((x) => x.code.startsWith('SPLIT_SHELLS_'))).toEqual([{ code: 'SPLIT_SHELLS_UNITED', params: { count: 2 } }]);
    const total = res.parts.reduce((sum, p) => sum + p.volumeMm3, 0) + Number(res.warnings.find((x) => x.code === 'SPLIT_FRAGMENTS_DISCARDED')?.params.volume ?? 0);
    expect(Math.abs(total - real) / real).toBeLessThan(1e-6);
    const pieces = res.parts.map((p) => ({ mesh: p.mesh, offset: p.assembly.position, color: BASE }));
    const r = readPieceColors(pieces, BASE, [A, B], colorAt, near);
    expect(r.checkedOriginal).toBeGreaterThan(500);
    expect(r.wrongOriginal).toBe(0);
    expect(r.wrongNew).toBe(0);
    for (const c of [RED, GREEN, BLUE]) expect(r.originalArea.get(c) ?? 0).toBeGreaterThan(10);
  }, 240_000);
});

describe('Dividir conserva la pintura: caras nuevas y cierre (criterios 3 y 5)', () => {
  // Color base distinto de los pintados: una tapa o un conector pintado por casualidad no pasa
  const CONNECTORS: SplitConnectorOptions[] = [
    { type: 'dowel', size: 3, depth: 6, tolerance: 0.25, count: 2 },
    { type: 'peg', size: 3, depth: 6, tolerance: 0.25, count: 2 },
    { type: 'dovetail', size: 4, depth: 6, tolerance: 0.25, count: 1 },
    { type: 'lap', size: 3, depth: 6, tolerance: 0.25, count: 1, lapHeightMm: 4 },
    { type: 'loose-dowel', size: 3, depth: 6, tolerance: 0.2, count: 2 },
    { type: 'magnet', size: 3, depth: 3, tolerance: 0.1, count: 2 },
  ];
  for (const connector of CONNECTORS) {
    it(`${connector.type} con marca grabada: tapas, conectores y marcas del color base`, async () => {
      const { mesh, res } = await split(BED200, { manualCuts: [{ axis: 'x', positionMm: 5 }] }, { connector, labels: 'engraved' });
      expect(res.parts.length).toBe(2);
      const r = expectPaintKept(mesh, res);
      expect(r.newFaces).toBeGreaterThan(20);
      // Los tarugos sueltos salen lisos: sin pintura por cara
      for (const d of res.looseDowels) expect(d.mesh.faceColors).toBeUndefined();
      if (connector.type === 'loose-dowel') expect(res.looseDowels.length).toBeGreaterThan(0);
    }, 240_000);
  }

  it('cierre que pasa por la reparación: la pieza pintada conserva sus colores y el triángulo nuevo toma el de su vecino', () => {
    const mesh = paintedSphere(w);
    const paint = splitPaintOf(w, mesh, BASE)!;
    // Un agujero (se quita un triángulo pintado de rojo): ni el colapso ni Manifold lo cierran, solo «Reparar malla»
    const hole = mesh.faceColors!.findIndex((c, t) => c === RED && t > 10);
    const n = mesh.indices.length / 3;
    const keep = Array.from({ length: n }, (_, t) => t).filter((t) => t !== hole);
    const open = {
      positions: mesh.positions,
      indices: Uint32Array.from(keep.flatMap((t) => [mesh.indices[3 * t], mesh.indices[3 * t + 1], mesh.indices[3 * t + 2]])),
      faceColors: keep.map((t) => mesh.faceColors![t]),
    };
    const out = closeSplitMesh(w, open, paint);
    expect(out.closed).toBe(true);
    expect(out.repaired).toBe(true);
    const fc = out.mesh.faceColors!;
    expect(fc).toHaveLength(out.mesh.indices.length / 3);
    const r = readPieceColors([{ mesh: out.mesh, offset: [0, 0, 0], color: BASE }], BASE, [[0, 0, 0]], sphereColorAt, nearSphereBorder);
    expect(r.wrongOriginal).toBe(0);
    expect(fc.every((c) => c === BASE || c === RED || c === GREEN)).toBe(true);
    expect(worstAreaError(areaByColor(mesh, BASE), areaByColor(out.mesh, BASE))).toBeLessThan(0.005);
  });

  it('cierre que suelda vértices sueltos: conserva la pintura de cada triángulo', () => {
    const mesh = paintedSphere(w);
    const paint = splitPaintOf(w, mesh, BASE)!;
    // Cada triángulo con sus propios vértices: aristas sin pareja por índice; el colapso por distancia las suelda
    const n = mesh.indices.length / 3;
    const positions = new Float32Array(9 * n);
    for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) positions[9 * t + 3 * k + a] = mesh.positions[3 * mesh.indices[3 * t + k] + a];
    const loose = { positions, indices: Uint32Array.from({ length: 3 * n }, (_, i) => i), faceColors: [...mesh.faceColors!] };
    const out = closeSplitMesh(w, loose, paint);
    expect(out.closed).toBe(true);
    expect(worstAreaError(areaByColor(mesh, BASE), areaByColor(out.mesh, BASE))).toBeLessThan(0.005);
    const r = readPieceColors([{ mesh: out.mesh, offset: [0, 0, 0], color: BASE }], BASE, [[0, 0, 0]], sphereColorAt, nearSphereBorder);
    expect(r.wrongOriginal).toBe(0);
  });
});

describe('Dividir conserva la pintura: caché de cortes (criterio 8)', () => {
  const swap = (c: string) => (c === RED ? GREEN : c === GREEN ? RED : c);
  const keyOf = (obj: ReturnType<typeof makeObject>, plan: Awaited<ReturnType<typeof planBedSplit>>) =>
    cutKey(applyTransformToMesh(obj.mesh, obj.position, obj.rotation, obj.scale), obj.color, cutGridKey(plan), unionKey(obj.mesh, obj.color));

  it('el corte del plan se reutiliza con el modelo pintado, y no con otra pintura', async () => {
    const mesh = paintedSphere(w);
    const obj = makeObject('esfera', mesh, { color: BASE });
    const repainted = makeObject('esfera', { ...mesh, faceColors: mesh.faceColors!.map(swap) }, { color: BASE });
    const plan = await planBedSplit(obj, BED40, { maxPieces: 'auto', connector: null });
    expect(recallCut(keyOf(repainted, plan))).toBeNull();
    const hit = recallCut(keyOf(obj, plan));
    expect(hit).not.toBeNull();
    for (const c of hit!.cells) c.m.delete();
    // Se ejecuta con el corte guardado: la pintura llega igual
    expectPaintKept(mesh, await executeBedSplitGeometry(obj, plan, { labels: 'none' }));
  }, 240_000);

  it('después de dividir, cambiar la pintura y volver a dividir da la pintura nueva', async () => {
    const mesh = paintedSphere(w);
    const obj = makeObject('esfera', mesh, { color: BASE });
    const plan = await planBedSplit(obj, BED40, { maxPieces: 'auto', connector: null });
    await executeBedSplitGeometry(obj, plan, { labels: 'none' });
    const swapped = { ...mesh, faceColors: mesh.faceColors!.map(swap) };
    const repainted = makeObject('esfera', swapped, { color: BASE });
    // Plan del modelo anterior (su corte en la caché) y ejecución con la pintura nueva
    const plan2 = await planBedSplit(obj, BED40, { maxPieces: 'auto', connector: null });
    const res = await executeBedSplitGeometry(repainted, plan2, { labels: 'none' });
    const pieces = res.parts.map((p) => ({ mesh: p.mesh, offset: p.assembly.position, color: BASE }));
    const r = readPieceColors(pieces, BASE, [[0, 0, 0]], (c) => swap(sphereColorAt(c)), nearSphereBorder);
    expect(r.checkedOriginal).toBeGreaterThan(500);
    expect(r.wrongOriginal).toBe(0);
    expect(worstAreaError(areaByColor(swapped, BASE), r.originalArea)).toBeLessThan(0.005);
  }, 240_000);
});
