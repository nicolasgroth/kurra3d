/**
 * @file src/store/__tests__/cutZonesNotice.test.ts
 * @description Tras un corte por plano con zonas donde no cabe un conector, el aviso con la cantidad de zonas queda a la
 * vista junto al de «Corte completado»; sin zonas así, solo queda el resultado.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { makeObject } from '../../engine/__tests__/geometryTestUtils';
import { boxMesh } from '../../engine/section/__tests__/sectionFixtures';
import type { MeshData, PlaneCutOptions } from '../../types/kura';
import { useKuraStore } from '../useKuraStore';
import { resetStore, store } from './storeTestUtils';

const CUT: PlaneCutOptions = {
  axis: 'y', offset: 0, connectorType: 'dowel', connectorSize: 2, connectorDepth: 4, tolerance: 0.2, connectorCount: 2, keepMode: 'both',
};

/** Cubo de 30 y columnas finas (3 × 3 × 30) separadas en X: en ellas no cabe un conector de Ø4. */
function boxWithColumns(columns: number): MeshData {
  const body = boxMesh(30);
  const positions = [...body.positions];
  const indices = [...body.indices];
  for (let c = 0; c < columns; c++) {
    const base = positions.length / 3;
    for (let i = 0; i < body.positions.length; i += 3) {
      positions.push(body.positions[i] / 10 + 30 + c * 10, body.positions[i + 1], body.positions[i + 2] / 10);
    }
    for (const i of body.indices) indices.push(base + i);
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) } as MeshData;
}

const shown = () => store().toasts.map((x) => ({ kind: x.kind, text: x.text }));

beforeEach(async () => {
  await resetStore();
  store().resetMessages();
});

describe('zonas sin conector al cortar', () => {
  it('8 de 9 zonas: el aviso y «Corte completado» quedan los dos a la vista', async () => {
    useKuraStore.setState({ objects: [makeObject('p', boxWithColumns(8))] });
    expect(await store().planeCutObject('p', CUT)).toHaveLength(2);
    expect(shown()).toEqual([
      { kind: 'warning', text: expect.stringContaining('En 8 de 9 zonas de la cara de corte no cabe un conector') },
      { kind: 'success', text: expect.stringContaining('Corte por plano completado') },
    ]);
  });

  it('con una sola mitad conservada el aviso también queda', async () => {
    useKuraStore.setState({ objects: [makeObject('p', boxWithColumns(1))] });
    expect(await store().planeCutObject('p', { ...CUT, keepMode: 'positive', keptHalfPlacement: 'dropToBed' })).toHaveLength(1);
    expect(shown()).toContainEqual({ kind: 'warning', text: expect.stringContaining('En 1 de 2 zonas') });
    expect(shown().at(-1)!.kind).toBe('success');
  });

  it('si el conector cabe en todas, solo queda el resultado', async () => {
    useKuraStore.setState({ objects: [makeObject('p', boxMesh(30))] });
    await store().planeCutObject('p', CUT);
    expect(shown()).toEqual([{ kind: 'success', text: expect.stringContaining('Corte por plano completado') }]);
  });
});
