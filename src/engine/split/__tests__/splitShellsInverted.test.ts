/**
 * @file src/engine/split/__tests__/splitShellsInverted.test.ts
 * @description Aviso de Dividir cuando descarta una parte al revés (`SPLIT_SHELLS_INVERTED`, consulta 39): una cáscara
 * cerrada de volumen negativo que no está dentro de ninguna otra no es una cavidad, no entra en las piezas y el
 * resultado lo dice con la cantidad. Por cama de 40 mm y con un corte a mano; no aparece en modelos válidos (esferas
 * cruzadas, esfera ahuecada, sólido dentro de una cavidad, esferas separadas).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData } from '../../../types/kura';
import { localizeEngineWarning } from '../../engineErrors';
import { initManifoldEngine } from '../../manifoldKernel';
import { makeObject } from '../../__tests__/geometryTestUtils';
import { executeBedSplitGeometry, planBedSplit, type BedSplitResult } from '..';
import {
  caseMesh as caseMeshOf, damagedSpheres as damagedOf, disposeShells, hollowSphere, separateSpheres, solidInCavity, twoSpheres, type ShellSpec,
} from './crossedShellsFixtures';

let w: ManifoldToplevel;
beforeAll(async () => {
  w = await initManifoldEngine();
});

const BED40 = { widthMm: 40, depthMm: 40, heightMm: 40 };
const INVERTED = 'SPLIT_SHELLS_INVERTED';

const caseMesh = (make: (m: ManifoldToplevel) => ShellSpec[]): MeshData => caseMeshOf(w, make);
const damagedSpheres = (): MeshData => damagedOf(w);

async function split(mesh: MeshData, mode: 'bed' | 'manual'): Promise<BedSplitResult> {
  const obj = makeObject('caso', mesh);
  const opts = mode === 'bed' ? { maxPieces: 'auto' as const, connector: null } : { connector: null, manualCuts: [{ axis: 'x' as const, positionMm: 5 }] };
  const plan = await planBedSplit(obj, BED40, opts);
  return executeBedSplitGeometry(obj, plan, { labels: 'none' });
}

describe('Dividir avisa cuando descarta una parte al revés (criterio 8)', () => {
  it.each(['bed', 'manual'] as const)('dos esferas cruzadas con una invertida (%s): aviso con cantidad 1', async (mode) => {
    const res = await split(damagedSpheres(), mode);
    const warning = res.warnings.find((x) => x.code === INVERTED);
    expect(warning).toEqual({ code: INVERTED, params: { count: 1 } });
    expect(localizeEngineWarning('es', warning!)).toBe('1 parte del modelo está al revés (con las caras hacia dentro) y no se incluyó en las piezas. Repara la malla y vuelve a dividir.');
    expect(localizeEngineWarning('en', { code: INVERTED, params: { count: 2 } })).toMatch(/^2 parts of the model are inside out .* were not included/);
  });

  it.each(['bed', 'manual'] as const)('C1: con la parte al revés suelta (%s), las piezas son la esfera buena entera', async (mode) => {
    const good = twoSpheres(w);
    const goodVolume = good[0].solid.volume();
    disposeShells(good);
    const res = await split(damagedSpheres(), mode);
    const sum = res.parts.reduce((t, p) => t + p.volumeMm3, 0);
    expect(Math.abs(sum - goodVolume) / goodVolume).toBeLessThan(0.005);
    expect(res.solidVolumeMm3).toBeCloseTo(goodVolume, 0);
    expect(res.warnings.map((x) => x.code)).not.toContain('ASSEMBLY_VOLUME_MISMATCH');
  });

  it.each([
    ['esferas cruzadas válidas', twoSpheres],
    ['esfera ahuecada', hollowSphere],
    ['sólido dentro de una cavidad', solidInCavity],
    ['esferas separadas', separateSpheres],
  ] as const)('%s: sin aviso de parte al revés', async (_, make) => {
    const mesh = caseMesh(make);
    for (const mode of ['bed', 'manual'] as const) {
      const res = await split(mesh, mode);
      expect(res.warnings.map((x) => x.code)).not.toContain(INVERTED);
    }
  });
});
