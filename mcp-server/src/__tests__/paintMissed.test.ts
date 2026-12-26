/**
 * @file mcp-server/src/__tests__/paintMissed.test.ts
 * @description `kura_paint_object` con un punto que no toca la pieza, con la app conectada y sin ella: responde el
 * motivo y no cambia nada (ni la malla, ni el color elegido en la app, ni el historial). Sobre la superficie pinta.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { useKuraStore } from '../../../src/store/useKuraStore';
import { MODES, openSide, type Side } from './liveParityTestUtils.js';

const RED = '#ff0000';
const paint = (side: Side, objectId: string, extra: Record<string, unknown> = {}) =>
  side.call('kura_paint_object', { objectId, color: RED, ...extra });
const scene = async (side: Side) => (await side.call('kura_get_scene_state')).result.objects;
/** Colores distintos en las caras de la única pieza (la escena que informa la app no los cuenta). */
const paintedColors = async (side: Side) => (side.mode === 'con la app'
  ? new Set(useKuraStore.getState().objects[0].mesh.faceColors).size
  : (await scene(side))[0].faceColorCount);

describe.each(MODES)('%s', (mode) => {
  it.each([
    ['lejos de la pieza', [100, 100, 100]],
    ['en el centro del cubo, a 10 mm de sus caras', [0, 0, 10]],
    ['a un poco más que el radio del pincel', [0, 0, 25.1]],
  ])('un punto %s responde el motivo y no cambia nada', async (_where, localPoint) => {
    const side = await openSide(mode);
    const id = await side.box();
    const before = await scene(side);
    const { past, paintColor, objects } = useKuraStore.getState();
    const res = await paint(side, id, { localPoint });
    expect(res).toMatchObject({ isError: true, code: 'precondition' });
    expect(res.text).toMatch(/^\[precondition\] The point does not touch ".+": it is more than 5 mm from its surface\./);
    expect(await scene(side)).toEqual(before);
    expect(useKuraStore.getState()).toMatchObject({ past, paintColor, objects });
  });

  it('un punto sobre la superficie pinta; repetirlo o pintar la pieza entera sigue siendo un éxito', async () => {
    const side = await openSide(mode);
    const id = await side.box();
    for (const localPoint of [[0, 0, 20], [0, 0, 20], [0, 0, 24.9]]) {
      expect((await paint(side, id, { localPoint })).isError).toBe(false);
      expect(await paintedColors(side)).toBe(2);
    }
    expect((await paint(side, id)).isError).toBe(false);
    expect(await paintedColors(side)).toBe(1);
    expect((await scene(side))[0].color).toBe(RED);
  });

  it('pinta con el pincel de 5 mm que declara, no con el que la persona dejó en su panel', async () => {
    const painted: number[] = [];
    for (const paintRadiusMm of [5, 1, 15]) {
      const side = await openSide(mode);
      const id = await side.box(40);
      useKuraStore.setState({ paintRadiusMm });
      expect((await paint(side, id, { localPoint: [0, 0, 40] })).isError).toBe(false);
      const { mesh } = side.objects()[0];
      let area = 0;
      for (let f = 0; f < mesh.indices.length; f += 3) {
        if (mesh.faceColors![f / 3] !== RED) continue;
        const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromArray(mesh.positions, mesh.indices[f + k] * 3));
        area += b.sub(a).cross(c.sub(a)).length() / 2;
      }
      painted.push(area);
    }
    // Un círculo de 5 mm: 78,5 mm² (el borde es de facetas).
    for (const area of painted) expect(area).toBeCloseTo(painted[0], 6);
    expect(painted[0]).toBeGreaterThan(65);
    expect(painted[0]).toBeLessThan(90);
  });

  it('una referencia no se pinta: responde el motivo', async () => {
    const side = await openSide(mode);
    const id = await side.box();
    await side.call('kura_set_object_role', { objectIds: [id], role: 'reference' });
    expect(await paint(side, id)).toMatchObject({ isError: true, code: 'precondition' });
  });
});
