/**
 * @file src/store/__tests__/repeatParamsLoss.test.ts
 * @description Pregunta de «Repetir» según la acción guardada: qué piezas perderían los parámetros en cada una y cuándo
 * no corresponde preguntar (bloqueadas, referencias, tipos mezclados o una acción que no los quita).
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it } from 'vitest';
import type { SceneObject } from '../../types/kura';
import { publishOffscreenPieces } from '../offscreenPieces';
import type { RepeatRecord } from '../quickActionsTypes';
import { repeatLossRequest } from '../repeatParamsLoss';
import { fakeBox } from '../../test/fakeObjects';

/** Cubo de lado 1 centrado en el origen, escalado: el alcance de las restas se mide con la malla. */
const CUBE = {
  positions: new Float32Array([-0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, -0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5]),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0]),
};
const piece = (id: string, patch: Partial<SceneObject> = {}): SceneObject => ({
  ...fakeBox(id, id, 20), role: 'solid', position: [0, 0, 0], scale: [20, 20, 20], mesh: CUBE, ...patch,
});
const a = piece('a');
const b = piece('b', { position: [200, 0, 0] });
const locked = piece('locked', { locked: true });
const reference = piece('ref', { role: 'reference' });
const negative = piece('neg', { role: 'negative' });
const all = [a, b, locked, reference, negative];

const ask = (rec: unknown, selectedIds: string[], objects = all) => repeatLossRequest(rec as RepeatRecord, { language: 'es', objects, selectedIds });
const ids = (request: ReturnType<typeof ask>) => request?.pieces.map((o) => o.id);

afterEach(() => publishOffscreenPieces([]));

describe('repetir', () => {
  it('ahuecar: las elegidas sin bloqueadas ni referencias', () => {
    const r = ask({ kind: 'hollow', wallThickness: 2 }, ['a', 'locked', 'ref', 'b']);
    expect(r).toMatchObject({ operation: 'rediseno.action.hollow', ignoreLock: false });
    expect(ids(r)).toEqual(['a', 'b']);
  });

  it('espejar: también con una operación en curso, como la acción', () => {
    const r = ask({ kind: 'mirror', axis: 'x' }, ['a', 'locked', 'neg']);
    expect(r).toMatchObject({ operation: 'menu.mirror', ignoreLock: true });
    expect(ids(r)).toEqual(['a', 'neg']);
  });

  it('simplificar: todas las elegidas que no están bloqueadas', () => {
    const r = ask({ kind: 'simplify', toleranceMm: 0.1 }, ['a', 'b', 'locked']);
    expect(r).toMatchObject({ operation: 'rediseno.action.simplify', ignoreLock: false });
    expect(ids(r)).toEqual(['a', 'b']);
  });

  it('cortar: solo la primera, y ninguna si es una referencia', () => {
    const rec = { kind: 'planeCut', options: {} };
    expect(ids(ask(rec, ['locked', 'b', 'a']))).toEqual(['a']);
    expect(ids(ask(rec, ['ref'], [reference, a]))).toEqual([]);
    expect(ids(ask(rec, ['locked']))).toEqual([]);
    expect(ask(rec, ['a'])?.operation).toBe('dialog.cut.title');
  });

  describe('aplicar restas', () => {
    const rec = { kind: 'applyHoles' };

    it('solo los sólidos que toca un negativo, con la frase de alcance', () => {
      publishOffscreenPieces(['a']);
      const r = ask(rec, [], [a, b, negative]);
      expect(r?.operation).toBe('rediseno.action.applyHoles');
      expect(ids(r)).toEqual(['a']);
      expect(r?.detail).toBe('Restará neg de a. Fuera de la vista: a.');
    });

    it('incluye la pieza del poste tocado', () => {
      const post = piece('post', { metadata: { addon: { kind: 'screw_boss', part: 'post', hostId: 'b' } } as never });
      expect(ids(ask(rec, [], [b, post, negative]))).toEqual(['b', 'post']);
    });

    it('sin sólidos o sin negativos no hay pregunta', () => {
      expect(ask(rec, [], [a, b])).toBeNull();
      expect(ask(rec, [], [negative])).toBeNull();
    });
  });

  describe('combinar', () => {
    const rec = { kind: 'combine' };

    it('todas las elegidas', () => {
      const r = ask(rec, ['a', 'b']);
      expect(r?.operation).toBe('rediseno.action.combine');
      expect(ids(r)).toEqual(['a', 'b']);
    });

    it.each([
      ['una sola', ['a']],
      ['una bloqueada', ['a', 'locked']],
      ['una referencia', ['a', 'ref']],
      ['tipos mezclados', ['a', 'neg']],
    ])('%s: la acción la rechaza, no se pregunta', (_name, selected) => expect(ask(rec, selected)).toBeNull());
  });

  it.each(['duplicate', 'nudge', 'transform', 'color', 'dropToBed', 'group', 'addPiece'])('%s no quita parámetros', (kind) =>
    expect(ask({ kind }, ['a', 'b'])).toBeNull());
});
