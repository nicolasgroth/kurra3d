/**
 * @file src/engine/repair/__tests__/repairHonestReport.test.ts
 * @description El informe de Reparar cuenta solo lo que queda en la malla final (criterios 1 a 3 de
 * `docs/diseno/REPARAR_REMATE.md`): una tapa que se quitó después con su parte no es un agujero cerrado, no suma
 * triángulos agregados ni dispara el aviso de agujero grande; una parte abierta que al taparse queda como pieza válida se
 * conserva y su agujero sí cuenta. Se mira el motor (`repairMeshVerified`) y el texto que muestra la app
 * (`repairSummaryText`, que lee el mismo informe que entrega el Worker).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { t, type TranslationKey } from '../../../i18n';
import { repairSummaryText } from '../../../store/slices/repairSlice';
import type { MeshData } from '../../../types/kura';
import { boxesMesh } from '../../__tests__/repairFixtures';
import { diagnoseMesh, repairMeshData } from '../index';
import { repairMeshVerified } from '../index';

/** Une mallas en una sola (índices corridos). */
function joined(...parts: Pick<MeshData, 'positions' | 'indices'>[]): MeshData {
  const positions = new Float32Array(parts.reduce((n, m) => n + m.positions.length, 0));
  const indices = new Uint32Array(parts.reduce((n, m) => n + m.indices.length, 0));
  let pv = 0;
  let pi = 0;
  for (const m of parts) {
    positions.set(m.positions, pv);
    indices.set(Array.from(m.indices, (i) => i + pv / 3), pi);
    pv += m.positions.length;
    pi += m.indices.length;
  }
  return { positions, indices, normals: new Float32Array(positions.length) };
}

const cube = () => boxesMesh([{ c: [0, 0, 0], s: [100, 100, 100] }]);

/** Cubo de 100 mm sin la cara de arriba (triángulos 2 y 3 de `boxesMesh`): un agujero de 100 mm. */
function openCube(): MeshData {
  const c = cube();
  return { ...c, indices: Uint32Array.from(Array.from(c.indices).filter((_, i) => ((i / 3) | 0) !== 2 && ((i / 3) | 0) !== 3)) };
}

/** Cuadrado abierto suelto de 60 mm (2 triángulos), lejos del cubo. */
function looseSquare(): Pick<MeshData, 'positions' | 'indices'> {
  const positions = new Float32Array([200, 0, 0, 260, 0, 0, 260, 60, 0, 200, 60, 0]);
  return { positions, indices: new Uint32Array([0, 1, 2, 0, 2, 3]) };
}

/** Tetraedro de 20 mm sin su cara inclinada (3 triángulos): al taparlo queda una pieza cerrada con volumen. */
function openTetra(): Pick<MeshData, 'positions' | 'indices'> {
  const o = [-200, 0, 0];
  const positions = new Float32Array([...o, o[0] + 20, o[1], o[2], o[0], o[1] + 20, o[2], o[0], o[1], o[2] + 20]);
  return { positions, indices: new Uint32Array([0, 2, 1, 0, 1, 3, 0, 3, 2]) };
}

const summary = (r: Parameters<typeof repairSummaryText>[2]) =>
  repairSummaryText((key, params) => t('es', key as TranslationKey, params), 'es', r);

describe('Reparar cuenta solo lo que queda en la malla', () => {
  it('1. cubo + cuadrado suelto: ningún agujero cerrado ni aviso; la parte se quita', async () => {
    const m = joined(cube(), looseSquare());
    const v = await repairMeshVerified(m);
    expect(v.report.removedShells).toBe(1);
    expect(v.report.filledHoles).toBe(0);
    expect(v.report.addedTriangles).toBe(0);
    expect(v.report.cappedHoleSizesMm).toEqual([]);
    expect(v.warnings.map((w) => w.code)).not.toContain('REPAIR_LARGE_HOLES_FILLED');
    expect(v.mesh.indices.length / 3).toBe(12);
    // Lo que muestra la app: la parte quitada, sin agujeros cerrados.
    const text = summary(v.report);
    expect(text).not.toMatch(/agujero/);
    expect(text).toMatch(/1/);
  });

  it('2. cubo sin una cara + cuadrado suelto: un agujero de 100 mm, avisado una vez', async () => {
    const m = joined(openCube(), looseSquare());
    const v = await repairMeshVerified(m);
    expect(v.report.removedShells).toBe(1);
    expect(v.report.filledHoles).toBe(1);
    expect(v.report.addedTriangles).toBe(2);
    expect(v.report.cappedHoleSizesMm).toEqual([expect.closeTo(100, 4)]);
    const large = v.warnings.filter((w) => w.code === 'REPAIR_LARGE_HOLES_FILLED');
    expect(large).toHaveLength(1);
    expect(large[0].params).toMatchObject({ count: 1, sizeMm: expect.closeTo(100, 4) });
    expect(summary(v.report)).toMatch(/^1 agujero cerrado/);
  });

  it('3. una parte abierta que al taparse queda válida se conserva y su agujero cuenta', async () => {
    const m = joined(cube(), openTetra());
    const v = await repairMeshVerified(m);
    expect(v.report.removedShells).toBe(0);
    expect(v.report.filledHoles).toBe(1);
    expect(v.report.addedTriangles).toBe(1);
    expect(v.report.cappedHoleSizesMm).toEqual([expect.closeTo(20, 4)]);
    expect(v.mesh.indices.length / 3).toBe(16);
    const d = diagnoseMesh(v.mesh);
    expect(d.closed).toBe(true);
    expect(d.shells).toBe(2);
  });

  it('el camino sin verificar (repairMeshData) da los mismos conteos', () => {
    const r = repairMeshData(joined(cube(), looseSquare())).report;
    expect([r.filledHoles, r.addedTriangles, r.removedShells, r.changed]).toEqual([0, 0, 1, true]);
  });
});
