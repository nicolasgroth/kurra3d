/**
 * @file src/core/scene/__tests__/pieceLinks.test.ts
 * @description Vínculo de partes puro (lote fix/repartir-partes-juntas): nace por ítem de `<build>` de un 3MF con dos o
 * más partes (instancias e importaciones repetidas con vínculos distintos); bloques y parte principal; las copias
 * nunca quedan vinculadas a las originales y las copias juntas de varias partes quedan vinculadas entre sí (copia
 * simple, patrón y espejo); un objeto reconstruido con su identidad conserva el vínculo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it } from 'vitest';
import { computeMeshStats } from '../../../engine';
import type { SceneObject, Vec3 } from '../../../types/kura';
import { mirrorAcrossPlane, patternCopies } from '../../operations/patternOperations';
import { importPieceRefs, keepPieceRef, pieceBlocks, relinkCopies, withoutPieceRef } from '../pieceLinks';
import { linearSteps } from '../patterns';
import { createKeyedNaming } from '../resultNames';
import { APP_BUILD_POLICY, copySceneObject } from '../sceneObjects';

function cube() {
  return {
    positions: new Float32Array([0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0, 0, 0, 10, 10, 0, 10, 10, 10, 10, 0, 10, 10]),
    indices: new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]),
  };
}

function obj(id: string, extra: Partial<SceneObject> = {}, position: Vec3 = [0, 0, 0]): SceneObject {
  const mesh = cube();
  return {
    id, name: id, source: 'imported', position, rotation: [0, 0, 0], scale: [1, 1, 1], color: '#ff0000',
    role: 'solid', visible: true, locked: false, mesh, stats: computeMeshStats(mesh), ...extra,
  };
}

const counter = () => {
  let n = 0;
  return () => `piece_${++n}`;
};

describe('importPieceRefs', () => {
  it('un id por ítem con dos o más partes; uno de una parte, ninguno; solo 3MF', () => {
    const parts = [
      { model: 0, format: '3mf', group: 0 }, { model: 0, format: '3mf', group: 0 },
      { model: 0, format: '3mf', group: 1 },
      { model: 0, format: '3mf', group: 2 }, { model: 0, format: '3mf', group: 2 },
      { model: 1, format: 'obj', group: 0 }, { model: 1, format: 'obj', group: 0 },
    ];
    const refs = importPieceRefs(parts, counter());
    expect(refs).toEqual(['piece_1', 'piece_1', undefined, 'piece_2', 'piece_2', undefined, undefined]);
  });

  it('el mismo archivo dos veces en el lote (otro modelo) no comparte vínculo', () => {
    const refs = importPieceRefs([
      { model: 0, format: '3mf', group: 0 }, { model: 0, format: '3mf', group: 0 },
      { model: 1, format: '3mf', group: 0 }, { model: 1, format: '3mf', group: 0 },
    ], counter());
    expect(refs[0]).toBe(refs[1]);
    expect(refs[2]).toBe(refs[3]);
    expect(refs[0]).not.toBe(refs[2]);
  });
});

describe('pieceBlocks', () => {
  it('solo vínculos con dos o más partes no agregadas y con un sólido; la principal es la de mayor volumen', () => {
    const big = obj('big', { pieceRef: 'A', scale: [2, 2, 2] });
    const small = obj('small', { pieceRef: 'A' });
    const lone = obj('lone', { pieceRef: 'B' });
    const negs = [obj('n1', { pieceRef: 'C', role: 'negative' }), obj('n2', { pieceRef: 'C', role: 'negative' })];
    const blocks = pieceBlocks([small, big, lone, ...negs]);
    expect(blocks.get('small')?.principal.id).toBe('big');
    expect(blocks.get('big')?.others.map((o) => o.id)).toEqual(['small']);
    expect(blocks.has('lone')).toBe(false);
    expect(blocks.has('n1')).toBe(false);
  });
});

describe('copias y vínculo', () => {
  it('copySceneObject no hereda el vínculo salvo que el parche lo traiga', () => {
    const src = obj('a', { pieceRef: 'A' });
    expect('pieceRef' in copySceneObject(src, { id: 'b' })).toBe(false);
    expect(copySceneObject(src, { id: 'b', pieceRef: 'A' }).pieceRef).toBe('A');
  });

  it('relinkCopies: una copia suelta sin vínculo; dos partes juntas, un vínculo nuevo compartido', () => {
    const a = obj('a', { pieceRef: 'A' }), b = obj('b', { pieceRef: 'A' }), c = obj('c', { pieceRef: 'C' }), d = obj('d');
    const out = relinkCopies([a, b, c, d].map((s) => ({ source: s, copy: { ...s, id: `${s.id}'` } })), counter());
    expect(out.map((o) => o.pieceRef)).toEqual(['piece_1', 'piece_1', undefined, undefined]);
  });

  it('keepPieceRef y withoutPieceRef', () => {
    expect(keepPieceRef(obj('x'), { pieceRef: 'A' }).pieceRef).toBe('A');
    expect('pieceRef' in keepPieceRef(obj('x', { pieceRef: 'B' }), {})).toBe(false);
    const plain = obj('y');
    expect(withoutPieceRef(plain)).toBe(plain);
  });

  const ctx = (() => {
    let n = 0;
    return { policy: APP_BUILD_POLICY, newId: () => `n${++n}`, naming: createKeyedNaming((k) => k, { color: () => '', structure: () => '', shortMm: () => '' }) };
  })();

  it('patrón: las copias de una celda quedan vinculadas entre sí, con un vínculo por celda y nunca el original', () => {
    const sources = [obj('base', { pieceRef: 'A' }), obj('logo', { pieceRef: 'A' }, [0, 10, 0])];
    const res = patternCopies(ctx, { sources, steps: linearSteps({ count: 3, axis: 'x', mode: 'step', distanceMm: 20 }), nameOf: (s, k) => `${s.name} ${k}` });
    const [cell1, cell2] = res.cells.slice(1);
    expect(cell1[0].pieceRef).toMatch(/^piece_/);
    expect(cell1[0].pieceRef).toBe(cell1[1].pieceRef);
    expect(cell2[0].pieceRef).toBe(cell2[1].pieceRef);
    expect(new Set([cell1[0].pieceRef, cell2[0].pieceRef, 'A']).size).toBe(3);
    expect(res.change.added).toEqual(res.copies);
  });

  it('espejo con copia: los reflejos de dos partes quedan vinculados entre sí; de una sola, sin vínculo', () => {
    const both = mirrorAcrossPlane(ctx, { sources: [obj('base', { pieceRef: 'A' }), obj('logo', { pieceRef: 'A' })], plane: { index: 0, coord: 0 }, keepOriginal: true, nameOf: (s) => s.name });
    expect(both.copies[0].pieceRef).toBe(both.copies[1].pieceRef);
    expect(both.copies[0].pieceRef).not.toBe('A');
    expect(both.copies[0].pieceRef).toMatch(/^piece_/);
    const one = mirrorAcrossPlane(ctx, { sources: [obj('logo', { pieceRef: 'A' })], plane: { index: 0, coord: 0 }, keepOriginal: true, nameOf: (s) => s.name });
    expect(one.copies[0].pieceRef).toBeUndefined();
  });
});
