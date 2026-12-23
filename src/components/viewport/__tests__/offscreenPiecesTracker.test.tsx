/**
 * @file src/components/viewport/__tests__/offscreenPiecesTracker.test.tsx
 * @description Piezas fuera de la vista: se recalculan si cambia lo que tapan las barras con la cámara quieta, y el
 * botón Restar solo apunta a la frase de alcance cuando esa frase se dibuja.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, render, renderHook } from '@testing-library/react';
import * as THREE from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useOffscreenPieces } from '../../../store/offscreenPieces';
import { useKuraStore } from '../../../store/useKuraStore';
import { fakeBox } from '../../../test/fakeObjects';
import { useBooleanPreview } from '../../booleanPreview/useBooleanPreview';
import { OffscreenPiecesTracker } from '../OffscreenPiecesTracker';

const three = vi.hoisted(() => ({ frame: (_state: unknown) => {}, insets: { top: 0, bottom: 0, left: 0, right: 0 } }));
vi.mock('@react-three/fiber', () => ({ useFrame: (fn: (state: unknown) => void) => void (three.frame = fn) }));
vi.mock('../viewportInsets', () => ({ measureViewportInsets: () => three.insets }));

const mesh = {
  positions: new Float32Array([-5, -5, -5, 5, -5, -5, 5, 5, 5, -5, 5, 5]),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
};
const piece = (id: string, x: number) => ({ ...fakeBox(id, id, 10), position: [x, 0, 0] as [number, number, number], mesh });

let now = 0;
beforeEach(() => {
  now = 1000;
  three.insets = { top: 0, bottom: 0, left: 0, right: 0 };
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  useKuraStore.setState({ objects: [piece('a', 0), piece('b', 80)], selectedIds: ['a', 'b'] });
});
afterEach(() => {
  vi.restoreAllMocks();
  useKuraStore.setState({ objects: [], selectedIds: [] });
});

it('un panel que se abre deja fuera de la vista lo que tapa, sin mover la cámara', () => {
  const camera = new THREE.OrthographicCamera(-100, 100, 100, -100, 1, 1000);
  camera.position.set(0, 0, 100);
  const state = { camera, size: { width: 800, height: 800 }, gl: { domElement: null } };
  render(<OffscreenPiecesTracker />);
  const frame = (ms: number) => act(() => {
    now += ms;
    three.frame(state);
  });
  frame(0);
  expect([...useOffscreenPieces.getState().ids]).toEqual([]);
  three.insets = { ...three.insets, right: 0.25 };
  frame(300);
  expect([...useOffscreenPieces.getState().ids]).toEqual(['b']);
  three.insets = { ...three.insets, right: 0 };
  frame(300);
  expect([...useOffscreenPieces.getState().ids]).toEqual([]);
});

it('Restar describe su alcance solo con base y herramienta', () => {
  const { result } = renderHook(() => useBooleanPreview());
  expect(result.current.buttonProps('subtract')['aria-describedby']).toBe(result.current.scopeId);
  expect(result.current.buttonProps('union')['aria-describedby']).toBeUndefined();
  act(() => useKuraStore.setState({ selectedIds: ['a'] }));
  expect(result.current.buttonProps('subtract')['aria-describedby']).toBeUndefined();
});
