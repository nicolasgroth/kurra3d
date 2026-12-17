/**
 * @file src/engine/split/__tests__/splitRepairEmpty.test.ts
 * @description Pieza de Dividir cuyas partes son todas restos (dos láminas cerradas sin volumen y un triángulo suelto):
 * la reparación lanzaría `MESH_REPAIR_EMPTY`, pero `closeSplitMesh` devuelve la pieza intacta con `closed: false` y la
 * revisión de Dividir por zonas (`repairZonePieces`) la deja como estaba y la informa abierta, sin lanzar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import type { MeshData } from '../../../types/kura';
import type { EngineWarning } from '../../engineErrors';
import { initManifoldEngine } from '../../manifoldKernel';
import { repairMeshData } from '../../repair';
import { repairZonePieces } from '../../zones/zonePieceRepair';
import { closeSplitMesh } from '../splitMeshClean';
import type { SplitPart } from '../splitTypes';

/** Dos «tetraedros» planos (cerrados, sin volumen) y un triángulo suelto. */
function leftoversOnly(): MeshData {
  const flat = (x: number) => [x, 0, 0, x + 2, 0, 0, x, 2, 0, x + 2, 2, 0];
  const tet = [0, 1, 2, 1, 3, 2, 0, 2, 3, 0, 3, 1];
  const positions = new Float32Array([...flat(0), ...flat(5), 10, 0, 0, 11, 0, 0, 10, 1, 0]);
  const indices = new Uint32Array([...tet, ...tet.map((i) => i + 4), 8, 9, 10]);
  return { positions, indices, normals: new Float32Array(positions.length) };
}

describe('Dividir: pieza que la reparación vaciaría', () => {
  it('la reparación sola lanza MESH_REPAIR_EMPTY', () => {
    expect(() => repairMeshData(leftoversOnly())).toThrow('todas las partes');
  });

  it('closeSplitMesh devuelve la pieza intacta y sin cerrar', async () => {
    const wasm = await initManifoldEngine();
    const mesh = leftoversOnly();
    const out = closeSplitMesh(wasm, mesh);
    expect(out.closed).toBe(false);
    expect(out.mesh).toBe(mesh);
  });

  it('repairZonePieces la deja como estaba y la informa abierta', async () => {
    const mesh = leftoversOnly();
    const part = { code: 'A1', mesh, volumeMm3: 0 } as SplitPart;
    const parts = [part];
    const warnings: EngineWarning[] = [];
    const open = await repairZonePieces(parts, ['z1'], warnings);
    expect(parts[0].mesh).toBe(mesh);
    expect(open).toHaveLength(1);
    expect(warnings.map((w) => w.code)).toContain('SPLIT_PART_NOT_CLOSED');
  });
});
