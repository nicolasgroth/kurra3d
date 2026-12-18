/**
 * @file src/store/recentModelStorage.test.ts
 * @description Comprueba los límites de cantidad, bytes y materiales de los recientes.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { describe, expect, it } from 'vitest';
import { RECENT_MODELS_BYTES, recentWindow, type StoredModel } from './recentModelStorage';

function row(id: string, bytes = 12): StoredModel {
  const data = new Blob(['file']);
  Object.defineProperty(data, 'size', { value: bytes });
  return { id, time: 1, order: 0, asReference: false, file: { name: 'pieza.obj', data }, materials: [] };
}
describe('Límites de copias locales', () => {
  it('cuenta los MTL, descarta datos corruptos y conserva los orígenes distintos', () => {
    const large = row('1', RECENT_MODELS_BYTES - 5);
    large.materials = [{ name: 'color.mtl', data: new Blob(['abc']) }];
    const older = row('2', 3);
    const tiny = row('3', 2);
    expect(recentWindow([large, older, row('vacio', 0), tiny])).toEqual([large, tiny]);
  });
  it('admite seis entradas únicas y respeta el orden', () => {
    const rows = Array.from({ length: 8 }, (_, index) => row(String(index)));
    expect(recentWindow([rows[0], ...rows])).toEqual(rows.slice(0, 6));
  });
});
