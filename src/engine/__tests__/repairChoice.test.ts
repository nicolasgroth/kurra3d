/**
 * @file src/engine/__tests__/repairChoice.test.ts
 * @description Pruebas unitarias de la elección entre dos reparaciones (`chooseRepair`, `isPerfect`, `isReliableSolid`,
 * `reliableVolumeMm3`) y de la tolerancia de caras coincidentes (`coincidentFaceMm`) cerca y lejos del origen.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import type { MeshDiagnosisSummary, MeshRepairReport } from '../repair/meshRepair';
import { chooseRepair, isPerfect, isReliableSolid, reliableVolumeMm3, type RepairAttempt } from '../repair/repairChoice';
import { autoWeldMm, coincidentFaceMm } from '../repair/repairScale';
import { boxesMesh } from './repairFixtures';

const good: Partial<MeshDiagnosisSummary> = { closed: true, nonManifoldEdges: 0, clean: true, degenerateFaces: 0, duplicateFaces: 0, invertedShells: 0, unverifiedShells: 0 };

function attempt(after: Partial<MeshDiagnosisSummary> = {}, side = 10): RepairAttempt {
  const report = { after: { ...good, ...after } } as MeshRepairReport;
  return { result: { mesh: boxesMesh([{ c: [0, 0, 0], s: [side, side, side] }]), report }, error: null };
}
const failed = (): RepairAttempt => ({ result: null, error: new Error('x') });

describe('isPerfect e isReliableSolid', () => {
  it('perfecta solo si quedó cerrada, sin aristas de más de dos caras y limpia', () => {
    expect(isPerfect(attempt().result)).toBe(true);
    expect(isPerfect(attempt({ closed: false }).result)).toBe(false);
    expect(isPerfect(attempt({ nonManifoldEdges: 1 }).result)).toBe(false);
    expect(isPerfect(attempt({ clean: false }).result)).toBe(false);
    expect(isPerfect(null)).toBe(false);
  });

  it('sólido confiable: cerrado, sin partes al revés ni sin verificar; solo entonces hay volumen', () => {
    const d = { closed: true, invertedShells: 0, unverifiedShells: 0 };
    const mesh = boxesMesh([{ c: [0, 0, 0], s: [10, 10, 10] }]);
    expect(isReliableSolid(d)).toBe(true);
    expect(reliableVolumeMm3(d, mesh)).toBeCloseTo(1000, 6);
    for (const bad of [{ closed: false }, { invertedShells: 1 }, { unverifiedShells: 1 }]) {
      expect(isReliableSolid({ ...d, ...bad })).toBe(false);
      expect(reliableVolumeMm3({ ...d, ...bad }, mesh)).toBeNull();
    }
  });
});

describe('chooseRepair', () => {
  it('criterios en orden: cerrada, menos aristas de más de dos caras, menos caras degeneradas y duplicadas', () => {
    const open = attempt({ closed: false, nonManifoldEdges: 0 });
    const closedPinched = attempt({ nonManifoldEdges: 5, degenerateFaces: 9 });
    expect(chooseRepair(open, closedPinched, null)).toBe(closedPinched);
    expect(chooseRepair(closedPinched, open, null)).toBe(closedPinched);
    const fewer = attempt({ nonManifoldEdges: 1, degenerateFaces: 9 });
    expect(chooseRepair(closedPinched, fewer, null)).toBe(fewer);
    const dirty = attempt({ degenerateFaces: 1 });
    const dup = attempt({ duplicateFaces: 2 });
    expect(chooseRepair(dup, dirty, null)).toBe(dirty);
    const clean = attempt();
    expect(chooseRepair(dirty, clean, null)).toBe(clean);
  });

  it('el volumen desempata solo si la entrada era un sólido confiable', () => {
    const big = attempt({}, 11);
    const exact = attempt({}, 10);
    expect(chooseRepair(big, exact, 1000)).toBe(exact);
    expect(chooseRepair(exact, big, 1000)).toBe(exact);
    // Sin volumen confiable, empate: queda la primera.
    expect(chooseRepair(big, exact, null)).toBe(big);
  });

  it('un intento que falló pierde; si ambos fallaron queda el primero; un empate deja el primero', () => {
    const ok = attempt();
    const bad1 = failed();
    const bad2 = failed();
    expect(chooseRepair(bad1, ok, 1000)).toBe(ok);
    expect(chooseRepair(ok, bad2, 1000)).toBe(ok);
    expect(chooseRepair(bad1, bad2, 1000)).toBe(bad1);
    const twin = attempt();
    expect(chooseRepair(ok, twin, 1000)).toBe(ok);
  });
});

describe('coincidentFaceMm', () => {
  const cube = (offset: number) => boxesMesh([{ c: [offset, offset, offset], s: [10, 10, 10] }]).positions;

  it('modelo chico en el origen: la soldadura automática del tamaño del modelo', () => {
    expect(coincidentFaceMm(cube(0))).toBe(autoWeldMm(10));
  });

  it('modelo lejos del origen: crece con la precisión de float32 de sus coordenadas', () => {
    const tol = coincidentFaceMm(cube(1e5));
    expect(tol).toBeGreaterThan(autoWeldMm(10));
    expect(tol).toBeCloseTo(16 * 2 ** -24 * (1e5 + 5), 9);
  });
});
