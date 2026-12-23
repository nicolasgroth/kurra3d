/**
 * @file src/store/__tests__/cutZonesNotice.test.ts
 * @description Tras un corte por plano con zonas donde no cabe un conector, o donde cabía pero no alcanzó la cantidad
 * pedida, el aviso con la cantidad de zonas queda a la vista junto al de «Corte completado»; sin zonas así, solo queda el resultado.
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

/** Prismas de 30 de alto repartidos en X: `[centro, escala de la base]`. En los de base 3 × 3 no cabe un conector de Ø4. */
function prisms(items: ReadonlyArray<readonly [x: number, scale: number]>): MeshData {
  const body = boxMesh(30);
  const positions: number[] = [];
  const indices: number[] = [];
  for (const [x, scale] of items) {
    const base = positions.length / 3;
    for (let i = 0; i < body.positions.length; i += 3) {
      positions.push(body.positions[i] * scale + x, body.positions[i + 1], body.positions[i + 2] * scale);
    }
    for (const i of body.indices) indices.push(base + i);
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) } as MeshData;
}
const boxWithColumns = (columns: number) => prisms([[0, 1], ...Array.from({ length: columns }, (_, c) => [30 + c * 10, 0.1] as const)]);
const LEGS = [[0, 1], [40, 1], [80, 1]] as const;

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

  it('tres zonas y 2 conectores: dice que una quedó lisa por cantidad, no porque no quepa', async () => {
    useKuraStore.setState({ objects: [makeObject('p', prisms(LEGS))] });
    expect(await store().planeCutObject('p', CUT)).toHaveLength(2);
    expect(shown()).toEqual([
      { kind: 'warning', text: 'En 1 de 3 zonas de la cara de corte cabía un conector, pero no alcanzó la cantidad pedida (2): esa zona quedó lisa, para pegar.' },
      { kind: 'success', text: expect.stringContaining('Corte por plano completado') },
    ]);
  });

  it('con 3 conectores quedan todas cubiertas y no se avisa nada', async () => {
    useKuraStore.setState({ objects: [makeObject('p', prisms(LEGS))] });
    await store().planeCutObject('p', { ...CUT, connectorCount: 3 });
    expect(shown()).toEqual([{ kind: 'success', text: expect.stringContaining('Corte por plano completado') }]);
  });

  it('las dos causas a la vez van en un solo mensaje, junto al resultado', async () => {
    useKuraStore.setState({ objects: [makeObject('p', prisms([...LEGS, [110, 0.1]]))] });
    expect(await store().planeCutObject('p', CUT)).toHaveLength(2);
    const text = shown()[0].text;
    // Primero el que se corrige subiendo la cantidad.
    expect(text).toMatch(/^En 1 de 4 zonas de la cara de corte cabía un conector.* En 1 de 4 zonas de la cara de corte no cabe un conector/);
    expect(shown().map((x) => x.kind)).toEqual(['warning', 'success']);
  });

  it('si el conector cabe en todas, solo queda el resultado', async () => {
    useKuraStore.setState({ objects: [makeObject('p', boxMesh(30))] });
    await store().planeCutObject('p', CUT);
    expect(shown()).toEqual([{ kind: 'success', text: expect.stringContaining('Corte por plano completado') }]);
  });
});
