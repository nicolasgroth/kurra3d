/**
 * @file src/engine/__tests__/meshRepairClean.test.ts
 * @description Reparar no toca una malla limpia (criterios 1 a 3 de `docs/diseno/REPARAR_LIMPIAS_Y_GRIETAS.md`): sale con
 * los mismos vértices e índices y `changed: false`, en el motor y en la reparación verificada de la app; con «Quitar
 * diminutos» solo se van las partes diminutas; y una malla con aristas de más de dos caras ya no es limpia.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../types/kura';
import { diagnoseMesh, repairMeshData, repairMeshVerified } from '../repair';
import { boxesMesh, signedVolume, torusMesh, touchingCubesMesh } from './repairFixtures';
import { mergeMeshes, splitEdge } from './repairEdgeFixtures';

/** Cubo de 100 mm con una arista válida de 0,0001 mm: su primera arista partida a 0,0001 mm de una esquina. */
const microEdgeCube = (): MeshData => splitEdge(boxesMesh([{ c: [0, 0, 0], s: [100, 100, 100] }]), 0, [1e-6], [1e-6]);

describe('Reparar: una malla limpia no se toca', () => {
  it('1. una malla limpia sale con los mismos vértices e índices y changed: false (motor y app)', async () => {
    for (const m of [microEdgeCube(), torusMesh(30, 8, 48, 24), mergeMeshes(boxesMesh([{ c: [0, 0, 0], s: [10, 10, 10] }]), boxesMesh([{ c: [30, 0, 0], s: [10, 10, 10] }]))]) {
      const before = diagnoseMesh(m);
      expect(before.clean).toBe(true);
      const pos = Array.from(m.positions);
      const idx = Array.from(m.indices);
      const r = repairMeshData(m);
      expect(r.report.changed).toBe(false);
      expect(Array.from(r.mesh.positions)).toEqual(pos);
      expect(Array.from(r.mesh.indices)).toEqual(idx);
      expect(r.report.mergedVertices + r.report.splitVertices + r.report.removedDegenerate + r.report.filledHoles).toBe(0);
      const v = await repairMeshVerified(m);
      expect(v.report.changed).toBe(false);
      expect(Array.from(v.mesh.positions)).toEqual(pos);
      expect(Array.from(v.mesh.indices)).toEqual(idx);
      expect(v.warnings).toEqual([]);
    }
  });

  it('1b. la arista de 0,0001 mm de una malla limpia se conserva (antes la soldadura la colapsaba)', () => {
    const m = microEdgeCube();
    expect(m.indices.length).toBe(14 * 3);
    expect(repairMeshData(m).mesh.indices.length).toBe(14 * 3);
  });

  it('1c. un weldMm explícito sigue soldando aunque la malla esté limpia', () => {
    const r = repairMeshData(microEdgeCube(), { weldMm: 1e-3 });
    expect(r.report.changed).toBe(true);
    expect(r.report.mergedVertices).toBe(1);
    expect(r.mesh.indices.length).toBe(12 * 3);
  });

  it('2. con removeTinyShells solo se quitan las partes diminutas; el resto queda idéntico y en el mismo orden', async () => {
    const big = boxesMesh([{ c: [0, 0, 0], s: [100, 100, 100] }]);
    const tiny = boxesMesh([{ c: [80, 0, 0], s: [0.5, 0.5, 0.5] }]);
    const other = boxesMesh([{ c: [200, 0, 0], s: [40, 40, 40] }]);
    const m = mergeMeshes(big, tiny, other);
    m.faceColors = Array.from({ length: m.indices.length / 3 }, (_, t) => (t < 12 ? '#ff0000' : t < 24 ? '#00ff00' : '#0000ff'));
    expect(diagnoseMesh(m).clean).toBe(true);
    expect(diagnoseMesh(m).tinyShells).toBe(1);
    // Por defecto no se toca
    expect(repairMeshData(m).report.changed).toBe(false);
    const expected = mergeMeshes(big, other);
    for (const r of [repairMeshData(m, { removeTinyShells: true }), await repairMeshVerified(m, { removeTinyShells: true })]) {
      expect(r.report.changed).toBe(true);
      expect(r.report.removedShells).toBe(1);
      expect(r.report.removedTinyShells).toBe(1);
      expect(r.report.mergedVertices + r.report.splitVertices + r.report.flippedFaces + r.report.reorientedShells).toBe(0);
      expect(Array.from(r.mesh.positions)).toEqual(Array.from(expected.positions));
      expect(Array.from(r.mesh.indices)).toEqual(Array.from(expected.indices));
      expect(r.mesh.faceColors).toEqual([...Array(12).fill('#ff0000'), ...Array(12).fill('#0000ff')]);
      expect(r.report.after.clean).toBe(true);
      expect(signedVolume(r.mesh)).toBeCloseTo(1e6 + 64e3, 3);
    }
  });

  it('3. clean es falso con al menos una arista de más de dos caras (partes que se tocan), y Reparar las separa como antes', () => {
    const m = touchingCubesMesh(2, 1, 1, 10);
    const d = diagnoseMesh(m);
    expect(d.closed).toBe(true);
    expect(d.nonManifoldEdges).toBeGreaterThan(0);
    expect(d.clean).toBe(false);
    const r = repairMeshData(m);
    expect(r.report.changed).toBe(true);
    expect(r.report.after.nonManifoldEdges).toBe(0);
    expect(r.report.after.clean).toBe(true);
  });
});
