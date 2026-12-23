/**
 * @file src/store/__tests__/negativeSpotCamera.store.test.ts
 * @description Una pieza recién creada que pasa a Negativo salta sobre el sólido que estaba seleccionado: la cámara
 * asegura que el negativo y su sólido queden a la vista por cualquiera de los tres caminos (inspector, tipo y tecla H).
 * Sin salto, la cámara no se mueve.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useKuraStore } from '../useKuraStore';
import { addBox, byId, resetStore, store } from './storeTestUtils';

const original = store().requestCameraPreset;
const camera = vi.fn();

async function solidAndNewPiece() {
  const solid = await addBox(40);
  useKuraStore.setState({ selectedIds: [solid.id] });
  const piece = (await store().createPrimitive('cylinder', { radius: 5, height: 60 }, { placement: 'free' }))!;
  camera.mockClear();
  return { solid, piece };
}

const WAYS: Array<[string, (id: string) => void]> = [
  ['updateObjectMeta', (id) => store().updateObjectMeta(id, { role: 'negative' })],
  ['setObjectsRole', (id) => store().setObjectsRole([id], 'negative')],
  ['toggleSelectionRole', (id) => {
    useKuraStore.setState({ selectedIds: [id] });
    store().toggleSelectionRole();
  }],
];

describe('cámara al pasar a Negativo una pieza recién creada', () => {
  beforeEach(async () => {
    await resetStore();
    useKuraStore.setState({ requestCameraPreset: camera });
  });
  afterEach(() => useKuraStore.setState({ requestCameraPreset: original }));

  for (const [name, toNegative] of WAYS) {
    it(`${name}: salta sobre su sólido y ambos quedan a la vista`, async () => {
      const { solid, piece } = await solidAndNewPiece();
      toNegative(piece.id);
      expect(byId(piece.id)!.position[0]).toBeCloseTo(0, 5);
      expect(camera).toHaveBeenCalledTimes(1);
      expect(camera).toHaveBeenCalledWith('ensure', [piece.id, solid.id]);
    });

    it(`${name}: movida a mano no salta ni mueve la cámara`, async () => {
      const { piece } = await solidAndNewPiece();
      store().setObjectTransform(piece.id, { position: [70, 0, 0] }, true);
      toNegative(piece.id);
      expect(byId(piece.id)!.role).toBe('negative');
      expect(byId(piece.id)!.position[0]).toBe(70);
      expect(camera).not.toHaveBeenCalled();
    });
  }
});
