/**
 * @file mcp-server/src/__tests__/transformParity.test.ts
 * @description `kura_transform_object` con la app conectada y sin ella: cada campo que declara la herramienta se aplica,
 * una pieza bloqueada solo acepta desbloquearse y la respuesta trae el estado que quedó, con la misma forma.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { useKuraStore } from '../../../src/store/useKuraStore';
import { MODES, openSide, type Side } from './liveParityTestUtils.js';
import { session } from './mcpSessionTestUtils.js';

/** Un valor distinto del que trae una pieza nueva para cada campo de la herramienta. */
const CHANGES: Record<string, unknown> = {
  position: [30, -10, 25],
  rotation: [0, 0, 0.5],
  scale: [2, 1, 1.5],
  name: 'Tapa',
  isHole: true,
  visible: false,
  locked: true,
};
const pieceIn = async (side: Side, id: string) =>
  (await side.call('kura_get_scene_state')).result.objects.find((o: { id: string }) => o.id === id);

describe('los campos de la herramienta', () => {
  it('la tabla de esta prueba los cubre todos', async () => {
    const { client } = await session();
    const tool = (await client.listTools()).tools.find((t) => t.name === 'kura_transform_object')!;
    expect(Object.keys(tool.inputSchema.properties!).sort()).toEqual(['objectId', ...Object.keys(CHANGES)].sort());
  });

  it.each(MODES)('%s: cada uno tiene efecto, solo y junto con `position`, y la respuesta lo trae', async (mode) => {
    const side = await openSide(mode);
    for (const [field, value] of Object.entries(CHANGES)) {
      for (const patch of [{ [field]: value }, { position: CHANGES.position, [field]: value }]) {
        const id = await side.box();
        const res = await side.call('kura_transform_object', { objectId: id, ...patch });
        expect(res.isError, `${field}: ${res.text}`).toBe(false);
        const scene = await pieceIn(side, id);
        for (const [key, wanted] of Object.entries(patch)) {
          for (const state of [res.result, scene]) {
            if (Array.isArray(wanted)) wanted.forEach((n, i) => expect(state[key][i], `${field} → ${key}`).toBeCloseTo(n, 6));
            else expect(state[key], `${field} → ${key}`).toBe(wanted);
          }
        }
      }
    }
  });

  it('responden la misma forma y los mismos valores con y sin la app', async () => {
    const [live, headless] = await Promise.all(MODES.map(async (mode) => {
      const side = await openSide(mode);
      const { id: _id, color: _color, ...state } = (await side.call('kura_transform_object', { objectId: await side.box(), ...CHANGES })).result;
      return state;
    }));
    expect(live).toEqual(headless);
    expect(headless).toMatchObject({ name: 'Tapa', visible: false, locked: true, isHole: true, role: 'negative' });
  });
});

describe.each(MODES)('una pieza bloqueada, %s', (mode) => {
  it('solo acepta desbloquearse: cualquier otro cambio responde `locked` y no la toca', async () => {
    const side = await openSide(mode);
    const id = await side.box();
    await side.call('kura_transform_object', { objectId: id, locked: true });
    const before = await pieceIn(side, id);
    for (const [field, value] of Object.entries(CHANGES).filter(([key]) => key !== 'locked')) {
      for (const patch of [{ [field]: value }, { [field]: value, locked: false }]) {
        expect(await side.call('kura_transform_object', { objectId: id, ...patch }), field).toMatchObject({ isError: true, code: 'locked' });
        expect(await pieceIn(side, id)).toEqual(before);
      }
    }
    expect((await side.call('kura_transform_object', { objectId: id, locked: false })).result).toMatchObject({ locked: false });
    expect((await side.call('kura_transform_object', { objectId: id, name: 'Tapa' })).result).toMatchObject({ name: 'Tapa' });
  });

  it('sin nada que cambiar responde `invalid-params`, no un éxito', async () => {
    const side = await openSide(mode);
    expect(await side.call('kura_transform_object', { objectId: await side.box() })).toMatchObject({ isError: true, code: 'invalid-params' });
  });
});

it('en la app, una llamada es un solo paso de deshacer aunque cambie posición y metadatos', async () => {
  const side = await openSide('con la app');
  const id = await side.box();
  const [before] = useKuraStore.getState().objects;
  for (const patch of [CHANGES, { name: 'Tapa', visible: false }, { position: [5, 5, 10], locked: true }]) {
    const steps = useKuraStore.getState().past.length;
    expect((await side.call('kura_transform_object', { objectId: id, ...patch })).isError).toBe(false);
    expect(useKuraStore.getState().past).toHaveLength(steps + 1);
    useKuraStore.getState().undo();
    expect(useKuraStore.getState().objects[0]).toEqual(before);
  }
});
