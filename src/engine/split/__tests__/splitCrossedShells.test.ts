/**
 * @file src/engine/split/__tests__/splitCrossedShells.test.ts
 * @description Dividir un modelo con cáscaras que se cruzan (criterios 1 y 2 de `docs/diseno/VOLUMEN_CASCARAS_CRUZADAS.md`):
 * (a) dos esferas solapadas en cama de 40³ y (b) las mismas esferas atravesadas por barras finas en cama de 60³, sin
 * conector y con espigas. El volumen real es la unión de las cáscaras calculada aquí con Manifold. Sin conector: ningún
 * par de piezas se solapa más de `SPLIT_OVERLAP_EPS_MM3`, piezas + descartado = volumen real (1e-6), sin
 * `SPLIT_PIECES_OVERLAP` y `solidVolumeMm3` es el real. Con espigas: la suma difiere del real en 0,5 % o menos.
 * Con `KURA_DIAG=1`, cada caso deja en la consola el exceso por celda (pieza, cuerpos de la pieza y volumen real de su
 * celda).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Vec3 } from '../../../types/kura';
import { initManifoldEngine } from '../../manifoldKernel';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { executeBedSplitGeometry, planBedSplit, type BedSplitPlan, type BedSplitResult, type SplitConnectorOptions } from '..';
import { worldPositions } from '../assemblyVoxels';
import { gridOf } from '../splitCells';
import { SPLIT_OVERLAP_EPS_MM3 } from '../splitOverlaps';
import { disposeShells, meshOfShells, realVolume, spheresWithBars, twoSpheres, type ShellSpec } from './crossedShellsFixtures';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

const DOWEL: SplitConnectorOptions = { type: 'dowel', size: 3, depth: 6, tolerance: 0.2, count: 1 };

const partManifold = (p: BedSplitResult['parts'][number]): Manifold => new w.Manifold(new w.Mesh({
  numProp: 3, vertProperties: Float32Array.from(worldPositions(p.mesh, p.assembly.position, p.assembly.rotation)), triVerts: p.mesh.indices,
}));

/** Mayor volumen de intersección exacta entre dos piezas del armado (mm³). */
function maxPairOverlap(res: BedSplitResult): number {
  const ms = res.parts.map(partManifold);
  let worst = 0;
  try {
    for (let i = 0; i < ms.length; i++) {
      for (let j = i + 1; j < ms.length; j++) {
        const bi = ms[i].boundingBox();
        const bj = ms[j].boundingBox();
        if ([0, 1, 2].some((a) => Math.min(bi.max[a], bj.max[a]) <= Math.max(bi.min[a], bj.min[a]))) continue;
        const x = ms[i].intersect(ms[j]);
        worst = Math.max(worst, x.volume());
        x.delete();
      }
    }
  } finally {
    for (const m of ms) m.delete();
  }
  return worst;
}

const discarded = (res: BedSplitResult) => Number(res.warnings.find((x) => x.code === 'SPLIT_FRAGMENTS_DISCARDED')?.params.volume ?? 0);
const partsVolume = (res: BedSplitResult) => res.parts.reduce((s, p) => s + p.volumeMm3, 0);
const rel = (a: number, b: number) => Math.abs(a - b) / b;

/** Real de cada celda (unión de las cáscaras ∩ caja de la celda) frente a lo que suman sus piezas: dónde queda el exceso. */
function excessByCell(shells: ShellSpec[], plan: BedSplitPlan, res: BedSplitResult) {
  const net = shells.map((s) => (s.cavity ? s.solid.subtract(s.cavity) : s.solid.translate([0, 0, 0])));
  const real = w.Manifold.union(net);
  for (const m of net) m.delete();
  const { bounds } = gridOf(plan);
  const byCell = new Map<string, BedSplitResult['parts']>();
  for (const p of res.parts) byCell.set(p.cell.join(','), [...(byCell.get(p.cell.join(',')) ?? []), p]);
  const rows: Array<{ cell: string; codes: string; bodies: number; parts: number; real: number; excess: number }> = [];
  for (const [key, parts] of byCell) {
    const c = key.split(',').map(Number);
    const min = [0, 1, 2].map((a) => bounds[a][c[a]]) as Vec3;
    const size = [0, 1, 2].map((a) => bounds[a][c[a] + 1] - bounds[a][c[a]]) as Vec3;
    const box = w.Manifold.cube(size, false).translate(min);
    const x = real.intersect(box);
    const inCell = x.volume();
    x.delete();
    box.delete();
    const vol = parts.reduce((s, p) => s + p.volumeMm3, 0);
    const bodies = parts.reduce((s, p) => {
      const m = partManifold(p);
      const n = m.decompose();
      const count = n.length;
      for (const d of n) d.delete();
      m.delete();
      return s + count;
    }, 0);
    rows.push({ cell: key, codes: parts.map((p) => p.code).join(' '), bodies, parts: vol, real: inCell, excess: vol - inCell });
  }
  real.delete();
  return rows.filter((r) => Math.abs(r.excess) > 0.01).sort((p, q) => q.excess - p.excess);
}

/** Con `KURA_DIAG=1`, cada caso deja en la consola el exceso total y por celda (diagnóstico del criterio 1). */
const DIAG = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } }).process?.env?.KURA_DIAG === '1';

/** Divide el caso por cama; con `DIAG`, deja en la consola el exceso total y por celda. */
async function splitCase(name: string, shells: ShellSpec[], bed: number, connector: SplitConnectorOptions | null) {
  const obj = makeObject(name, meshOfShells(shells));
  const real = realVolume(w, shells);
  const plan = await planBedSplit(obj, { widthMm: bed, depthMm: bed, heightMm: bed }, { maxPieces: 'auto', connector });
  const res = await executeBedSplitGeometry(obj, plan, { labels: 'none' });
  const total = partsVolume(res) + discarded(res);
  if (!DIAG) return { res, real, total };
  const rows = excessByCell(shells, plan, res);
  console.info(`[cáscaras cruzadas] ${name}: ${res.parts.length} piezas, real ${real.toFixed(1)}, piezas+descartado ${total.toFixed(1)} `
    + `(${((100 * (total - real)) / real).toFixed(2)} %), source ${res.sourceVolumeMm3.toFixed(1)}, solid ${res.solidVolumeMm3?.toFixed(1)}, `
    + `avisos ${res.warnings.map((x) => x.code).join(',')}\n${rows.map((r) => `  celda ${r.cell} ${r.codes}: cuerpos ${r.bodies}, `
    + `piezas ${r.parts.toFixed(1)}, real ${r.real.toFixed(1)}, exceso ${r.excess.toFixed(1)}`).join('\n')}`);
  return { res, real, total };
}

describe('Dividir: cáscaras que se cruzan, sin conector (criterios 1 y 2)', () => {
  it('(a) dos esferas solapadas, cama 40³: piezas + descartado = volumen real, sin solapes entre piezas', async () => {
    const shells = twoSpheres(w);
    try {
      const { res, real, total } = await splitCase('esferas-40', shells, 40, null);
      expect(maxPairOverlap(res)).toBeLessThanOrEqual(SPLIT_OVERLAP_EPS_MM3);
      expect(res.warnings.filter((x) => x.code === 'SPLIT_PIECES_OVERLAP')).toEqual([]);
      expect(rel(total, real)).toBeLessThan(1e-6);
      expect(rel(res.solidVolumeMm3 ?? res.sourceVolumeMm3, real)).toBeLessThan(1e-6);
    } finally {
      disposeShells(shells);
    }
  }, 240_000);

  it('(b) esferas con barras finas, cama 60³: piezas + descartado = volumen real, sin solapes entre piezas', async () => {
    const shells = spheresWithBars(w);
    try {
      const { res, real, total } = await splitCase('barras-60', shells, 60, null);
      expect(maxPairOverlap(res)).toBeLessThanOrEqual(SPLIT_OVERLAP_EPS_MM3);
      expect(res.warnings.filter((x) => x.code === 'SPLIT_PIECES_OVERLAP')).toEqual([]);
      expect(rel(total, real)).toBeLessThan(1e-6);
      expect(rel(res.solidVolumeMm3 ?? res.sourceVolumeMm3, real)).toBeLessThan(1e-6);
    } finally {
      disposeShells(shells);
    }
  }, 240_000);
});

describe('Dividir: cáscaras que se cruzan, con espigas (criterio 2)', () => {
  it('(b) esferas con barras finas, cama 60³: la suma de las piezas difiere del real en 0,5 % o menos', async () => {
    const shells = spheresWithBars(w);
    try {
      const { res, real } = await splitCase('barras-60-espigas', shells, 60, DOWEL);
      expect(rel(partsVolume(res), real)).toBeLessThanOrEqual(0.005);
      // El control de volumen compara contra el real
      expect(rel(res.solidVolumeMm3 ?? res.sourceVolumeMm3, real)).toBeLessThan(1e-6);
    } finally {
      disposeShells(shells);
    }
  }, 240_000);
});
