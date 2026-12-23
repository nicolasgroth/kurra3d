/**
 * @file src/store/__tests__/importMixedOrientation.test.ts
 * @description El aviso de orientación mezclada que deja la importación queda ligado a sus piezas: ofrece reparar y se va
 * al repararlas por cualquier vía, también si entró como pieza negativa. Una pieza sana del mismo lote no lo retiene.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { useKuraStore } from '../useKuraStore';

const get = useKuraStore.getState;
let empty: ReturnType<typeof get>;

const V = [[0, 0, 0], [20, 0, 0], [20, 20, 0], [0, 20, 0], [0, 0, 20], [20, 0, 20], [20, 20, 20], [0, 20, 20]];
const T = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];

/** Cubo cerrado de 20 mm en OBJ; con `flipped`, ese triángulo queda al revés. */
function cube(flipped?: number): ArrayBuffer {
  const faces = T.map(([a, b, c], i) => (i === flipped ? [a, c, b] : [a, b, c]));
  const text = [...V.map((p) => `v ${p.join(' ')}`), ...faces.map((f) => `f ${f.map((i) => i + 1).join(' ')}`)].join('\n');
  const bytes = new TextEncoder().encode(`${text}\n`);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}
const file = (name: string, flipped?: number) => ({ name, read: async () => cube(flipped) });
const mixed = () => get().toastHistory.filter((x) => x.text.includes('orientación mezclada'));

beforeAll(async () => {
  await get().initEngine();
  empty = get();
});
beforeEach(() => useKuraStore.setState({ ...empty, objects: [], groups: [], plates: [], activePlateId: null, toasts: [], toastHistory: [], selectedIds: [] }, true));

describe('aviso de orientación mezclada', () => {
  it('ofrece «Reparar malla» sobre la pieza que la trae y se va al repararla', async () => {
    await get().importModelFiles([file('sano.obj'), file('mezcla.obj', 3)], { placement: 'bed' });
    const piece = get().objects.find((o) => o.name.startsWith('mezcla'))!;
    expect(mixed()).toHaveLength(1);
    expect(mixed()[0].objectIds).toEqual([piece.id]);
    expect(mixed()[0].actions?.map((a) => a.label)).toEqual(['Reparar malla']);
    // Reparar por otra vía (inspector, panel de Corte) también lo retira.
    const report = await get().repairObjectMesh(piece.id);
    expect(report?.after.closed).toBe(true);
    expect(mixed()).toEqual([]);
    expect(get().toasts.some((x) => x.text.includes('orientación mezclada'))).toBe(false);
  });

  it('con dos archivos, reparar uno deja solo el aviso del otro', async () => {
    await get().importModelFiles([file('uno.obj', 3), file('dos.obj', 5)], { placement: 'bed' });
    expect(mixed()).toHaveLength(2);
    await get().repairObjectMesh(get().objects.find((o) => o.name.startsWith('uno'))!.id);
    expect(mixed().map((x) => x.text.split(' ')[0])).toEqual(['dos.obj']);
  });

  it('una pieza negativa importada desde archivo también', async () => {
    const piece = await get().importModelAsModule({ name: 'hueco.obj', buffer: cube(3) }, 'negative');
    expect(mixed()[0].objectIds).toEqual([piece!.id]);
    await get().repairObjectMesh(piece!.id);
    expect(mixed()).toEqual([]);
  });
});
