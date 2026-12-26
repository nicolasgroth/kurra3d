/**
 * @file src/engine/__tests__/meshRepairScale.test.ts
 * @description Reparar no depende de las unidades del archivo y conserva las partes chicas cerradas: la misma malla de
 * lado 1 y de lado 1000 se repara igual; una malla densa y limpia de lado 1 no cambia; las partes cerradas con volumen
 * quedan salvo que se pida `removeTinyShells`; los restos (abiertos, de menos de 4 triángulos o sin volumen) se siguen
 * quitando; nunca se borra todo y en 100 mm o más la soldadura sigue siendo de 0,001 mm.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { isEngineError } from '../engineErrors';
import { diagnoseMesh, isMeshClosed, repairMeshData, repairMeshVerified } from '../repair';
import { autoWeldMm, degenerateAreaMm2 } from '../repair/repairScale';
import { triangleArea } from '../repair/meshDiagnose';
import { boxesMesh, cubeWithSliver, plateBoxes, scaledMesh, signBoxes, signedVolume, torusMesh, torusWithSlivers, triangleSoup } from './repairFixtures';

let denseClean: MeshData;

const merge = (...meshes: MeshData[]): MeshData => {
  const pos: number[] = [];
  const idx: number[] = [];
  for (const m of meshes) {
    const base = pos.length / 3;
    pos.push(...m.positions);
    for (const i of m.indices) idx.push(i + base);
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx), normals: new Float32Array(pos.length) };
};

/** Lámina abierta de dos triángulos (no se puede cerrar como sólido con volumen). */
const openPatch = (x: number, s: number): MeshData => ({
  positions: new Float32Array([x, 0, 0, x + s, 0, 0, x, s, 0, x + s, s, s / 2]),
  indices: new Uint32Array([0, 1, 2, 1, 3, 2]),
  normals: new Float32Array(12),
});

/** Área de los triángulos agregados después de los `first` primeros, de 3 en 3 (las astillas `b, a, m`). */
const sliverAreas = (m: MeshData, first: number): number[] => {
  const out: number[] = [];
  for (let t = first + 1; t < m.indices.length / 3; t += 2) out.push(triangleArea(m.positions, m.indices[t * 3], m.indices[t * 3 + 1], m.indices[t * 3 + 2]));
  return out;
};

describe('Reparar: escala y partes chicas', () => {
  beforeAll(() => {
    // Toro de lado 1 con ~200 000 triángulos y aristas de ~0,001 (milésimas de su tamaño)
    denseClean = torusMesh(0.495, 0.005, 3110, 32);
  });

  it('1. la misma malla densa de lado 1 y de lado 1000 se repara igual (sopa STL con agujeros)', () => {
    expect(denseClean.indices.length / 3).toBeGreaterThan(150_000);
    expect(denseClean.indices.length / 3).toBeLessThan(400_000);
    // Con astillas legítimas (área ~5e-11, entre 1e-14 y 1e-10) y triángulos colapsados (degenerados de verdad)
    const slivered = torusWithSlivers(0.495, 0.005, 3110, 32, 997, 1e-7);
    const withCollapsed = { ...slivered, indices: new Uint32Array([...slivered.indices, 0, 0, 1, 5, 6, 5]) };
    const unit = triangleSoup(withCollapsed, (t) => t % 9973 === 17);
    const big = scaledMesh(unit, 1000);
    const a = repairMeshData(unit);
    const b = repairMeshData(big);
    const counts = (r: typeof a.report) => [r.mergedVertices, r.removedDegenerate, r.removedDuplicate, r.removedLoose, r.filledHoles, r.addedTriangles, r.removedShells, r.splitVertices, r.droppedFaces];
    expect(a.report.filledHoles).toBeGreaterThan(10);
    expect(a.report.removedDegenerate).toBe(2);
    expect(counts(a.report)).toEqual(counts(b.report));
    expect(Array.from(a.mesh.indices)).toEqual(Array.from(b.mesh.indices));
    let worst = 0;
    for (let i = 0; i < a.mesh.positions.length; i++) worst = Math.max(worst, Math.abs(a.mesh.positions[i] * 1000 - b.mesh.positions[i]));
    expect(worst).toBeLessThan(1e-3);
    expect(a.report.after.closed).toBe(true);
    // Sin vértices fundidos de más: cada vértice de la sopa vuelve a su vértice del toro (con los de las astillas).
    expect(a.mesh.positions.length / 3).toBe(slivered.positions.length / 3);
    expect(a.report.after.degenerateFaces).toBe(0);
    expect(b.report.after.degenerateFaces).toBe(0);
  });

  it('2. una malla densa, cerrada y limpia de lado 1 no cambia', () => {
    const r = repairMeshData(denseClean);
    expect(r.report.changed).toBe(false);
    expect(r.report.mergedVertices).toBe(0);
    expect(r.mesh.indices.length).toBe(denseClean.indices.length);
    expect(r.report.removedShells + r.report.removedDegenerate + r.report.removedDuplicate + r.report.removedLoose + r.report.droppedFaces).toBe(0);
  });

  it('3. lado 1: una parte cerrada de 0,09 (9 % de la mayor, no diminuta) no cae bajo el piso de volumen; se conserva con y sin la opción', () => {
    const m = boxesMesh([{ c: [0, 0, 0], s: [1, 1, 1] }, { c: [2, 0, 0], s: [0.09, 0.09, 0.09] }]);
    for (const removeTinyShells of [undefined, true]) {
      const r = repairMeshData(m, removeTinyShells ? { removeTinyShells } : {});
      expect(r.report.removedShells).toBe(0);
      expect(r.mesh.indices.length).toBe(72);
    }
  });

  it('4. letrero de 200 mm con 60 puntos de 1,5 mm: por defecto no cambia nada', () => {
    const sign = boxesMesh(signBoxes(1.5));
    const r = repairMeshData(sign);
    expect(r.report.changed).toBe(false);
    expect(r.report.after.shells).toBe(61);
    expect(r.mesh).toBe(sign);
  });

  it('5. el mismo letrero con removeTinyShells pierde exactamente los 60 puntos; el diagnóstico dice 60', () => {
    const sign = boxesMesh(signBoxes(1.5));
    expect(diagnoseMesh(sign).tinyShells).toBe(60);
    const r = repairMeshData(sign, { removeTinyShells: true });
    expect(r.report.removedShells).toBe(60);
    expect(r.report.removedTinyShells).toBe(60);
    expect(r.report.after.shells).toBe(1);
    expect(r.mesh.indices.length).toBe(36);
    expect(signedVolume(r.mesh)).toBeCloseTo(200 * 60 * 3, 1);
  });

  it('6. placa de 225 cubos de 2 mm en 226 mm: nada se quita ni falla, con y sin la opción; 0 diminutos', async () => {
    const plate = boxesMesh(plateBoxes(15, 2, 16));
    expect(diagnoseMesh(plate).tinyShells).toBe(0);
    for (const removeTinyShells of [false, true]) {
      const r = await repairMeshVerified(plate, { removeTinyShells });
      expect(r.report.removedShells).toBe(0);
      expect(r.mesh.indices.length).toBe(225 * 36);
    }
  });

  it('7. cubo de 100 mm con un hueco interior de 0,8 mm: por defecto sigue hueco; con la opción se quita', () => {
    const m = boxesMesh([{ c: [0, 0, 0], s: [100, 100, 100] }, { c: [0, 0, 0], s: [0.8, 0.8, 0.8], inverted: true }]);
    const kept = repairMeshData(m);
    expect(kept.report.removedShells).toBe(0);
    expect(kept.report.reorientedShells).toBe(0);
    expect(signedVolume(kept.mesh)).toBeCloseTo(1e6 - 0.512, 2);
    const removed = repairMeshData(m, { removeTinyShells: true });
    expect(removed.report.removedShells).toBe(1);
    expect(signedVolume(removed.mesh)).toBeCloseTo(1e6, 2);
  });

  it('8. los restos se siguen quitando por defecto: diminuta abierta, menos de 4 triángulos y sin volumen', () => {
    const body = boxesMesh([{ c: [0, 0, 0], s: [10, 10, 10] }]);
    const lone = { positions: new Float32Array([20, 0, 0, 21, 0, 0, 20, 1, 0]), indices: new Uint32Array([0, 1, 2]), normals: new Float32Array(9) };
    // Cerrada pero plana: cuatro triángulos en un plano (volumen nulo)
    const flat = { positions: new Float32Array([30, 0, 0, 32, 0, 0, 30, 2, 0, 32, 2, 0]), indices: new Uint32Array([0, 1, 2, 1, 3, 2, 0, 2, 3, 0, 3, 1]), normals: new Float32Array(12) };
    const m = merge(body, openPatch(40, 0.05), lone, flat);
    const r = repairMeshData(m);
    expect(r.report.after.shells).toBe(1);
    expect(r.mesh.indices.length).toBe(36);
    expect(signedVolume(r.mesh)).toBeCloseTo(1000, 3);
  });

  it('9. si no queda ninguna parte, falla con MESH_REPAIR_EMPTY y la malla no cambia', async () => {
    const flat = { positions: new Float32Array([0, 0, 0, 2, 0, 0, 0, 2, 0, 2, 2, 0]), indices: new Uint32Array([0, 1, 2, 1, 3, 2, 0, 2, 3, 0, 3, 1]), normals: new Float32Array(12) };
    // Dos partes cerradas y planas (sin volumen): las dos son restos
    const other = { ...flat, positions: flat.positions.map((x, i) => (i % 3 === 0 ? x + 5 : x)) };
    const m = merge(flat, other);
    const copy = m.positions.slice();
    let code = '';
    try {
      repairMeshData(m);
    } catch (e) {
      code = isEngineError(e) ? e.code : String(e);
    }
    expect(code).toBe('MESH_REPAIR_EMPTY');
    await expect(repairMeshVerified(m)).rejects.toSatisfy((e: unknown) => isEngineError(e) && e.code === 'MESH_REPAIR_EMPTY');
    expect(Array.from(m.positions)).toEqual(Array.from(copy));
  });

  it('10. de 100 mm hacia arriba la soldadura es 0,001 mm: a 0,0005 se funden, a 0,002 no', () => {
    expect(autoWeldMm(100)).toBe(1e-3);
    expect(autoWeldMm(5000)).toBe(1e-3);
    expect(autoWeldMm(1)).toBe(1e-5);
    expect(autoWeldMm(0.01)).toBe(1e-6);
    // Cubo de 100 mm en el que una cara usa una copia de la esquina 1 (+x) corrida `gap` mm en x. La esquina queda a un
    // cuarto de celda del borde de la cuadrícula de soldadura para que el resultado dependa de la distancia y no del borde.
    const withCopy = (gap: number) => {
      const c = boxesMesh([{ c: [2.5e-4, 0, 0], s: [100, 100, 100] }]);
      const positions = new Float32Array([...c.positions, c.positions[3] - gap, c.positions[4], c.positions[5]]);
      const indices = c.indices.slice();
      const t = Array.from(indices).indexOf(1);
      indices[t] = 8;
      return { positions, indices, normals: new Float32Array(positions.length) };
    };
    const near = repairMeshData(withCopy(5e-4));
    expect(near.report.mergedVertices).toBe(1);
    expect(near.report.after.closed).toBe(true);
    expect(near.mesh.positions.length / 3).toBe(8);
    const far = repairMeshData(withCopy(2e-3));
    expect(far.report.mergedVertices).toBe(0);
  });

  it('área degenerada según el tamaño: 1e-10 de 100 mm hacia arriba, 1e-14 con lado 1, piso 1e-16', () => {
    expect(degenerateAreaMm2(100)).toBe(1e-10);
    expect(degenerateAreaMm2(5000)).toBe(1e-10);
    expect(degenerateAreaMm2(1)).toBeCloseTo(1e-14, 28);
    expect(degenerateAreaMm2(1e-3)).toBeCloseTo(1e-16, 30);
  });

  it('lado 1 con astillas legítimas (área entre 1e-14 y 1e-10): limpia y sin cambios; ×1000, las mismas cuentas', () => {
    const unit = torusWithSlivers(0.495, 0.005, 3110, 32, 97, 1e-7);
    const areas = sliverAreas(unit, 199_040);
    expect(areas.length).toBeGreaterThan(900);
    expect(Math.min(...areas)).toBeGreaterThan(1e-14);
    expect(Math.max(...areas)).toBeLessThan(1e-10);
    const d = diagnoseMesh(unit);
    expect(d.degenerateFaces).toBe(0);
    expect(d.clean).toBe(true);
    const r = repairMeshData(unit);
    expect(r.report.changed).toBe(false);
    expect(r.report.removedDegenerate).toBe(0);
    const big = repairMeshData(scaledMesh(unit, 1000));
    expect(big.report.changed).toBe(false);
    expect(diagnoseMesh(scaledMesh(unit, 1000)).degenerateFaces).toBe(0);
    const cube = cubeWithSliver(1, 1e-10);
    expect(diagnoseMesh(cube).clean).toBe(true);
    expect(repairMeshData(cube).report.changed).toBe(false);
  });

  it('de 100 mm hacia arriba no cambia: un triángulo de área 5e-11 es degenerado y Reparar lo quita', () => {
    const cube = cubeWithSliver(100, 1e-12);
    expect(sliverAreas(cube, 12)[0]).toBeCloseTo(5e-11, 17);
    expect(diagnoseMesh(cube).degenerateFaces).toBe(1);
    expect(repairMeshData(cube).report.removedDegenerate).toBeGreaterThanOrEqual(1);
  });

  it('piso de volumen con un modelo de 1 000 mm: un cubo cerrado suelto de 0,5 mm se quita por defecto; uno de 2 mm queda', () => {
    const m = boxesMesh([{ c: [0, 0, 0], s: [1000, 1000, 1000] }, { c: [800, 0, 0], s: [0.5, 0.5, 0.5] }, { c: [900, 0, 0], s: [2, 2, 2] }]);
    const r = repairMeshData(m);
    expect(r.report.removedShells).toBe(1);
    expect(r.report.removedTinyShells).toBe(0);
    expect(r.report.after.shells).toBe(2);
    expect(signedVolume(r.mesh)).toBeCloseTo(1e9 + 8, 0);
  });

  it('el piso de volumen de una parte abierta no depende de su posición: caja sin tapa se queda, lámina plana se va', () => {
    const body = boxesMesh([{ c: [0, 0, 0], s: [10, 10, 10] }]);
    // Caja de 10 mm sin la cara de arriba (triángulos 2 y 3 de `boxesMesh`); `maxHoleMm: 1` deja el agujero abierto.
    const openBox = (z: number) => {
      const b = boxesMesh([{ c: [30, 0, z], s: [10, 10, 10] }]);
      return { ...b, indices: Uint32Array.from(Array.from(b.indices).filter((_, i) => i < 6 || i >= 12)) };
    };
    const sheet = (z: number) => ({ positions: new Float32Array([30, 0, z, 40, 0, z, 30, 10, z, 40, 10, z]), indices: new Uint32Array([0, 1, 2, 1, 3, 2]), normals: new Float32Array(12) });
    for (const z of [5, -25, 25]) {
      const kept = repairMeshData(merge(body, openBox(z)), { maxHoleMm: 1 });
      expect(kept.report.removedShells).toBe(0);
      expect(kept.mesh.indices.length).toBe(36 + 30);
      const gone = repairMeshData(merge(body, sheet(z)), { maxHoleMm: 1 });
      expect(gone.report.removedShells).toBe(1);
      expect(gone.mesh.indices.length).toBe(36);
    }
  });
});
