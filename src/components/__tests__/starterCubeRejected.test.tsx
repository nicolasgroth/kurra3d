/**
 * @file src/components/__tests__/starterCubeRejected.test.tsx
 * @description «Crear cubo de ejemplo» cuando crear se rechaza: el motivo sale por el centro de mensajes, el rechazo no
 * llega a quien lo pidió y el botón sigue sirviendo para volver a intentarlo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as engine from '../../engine';
import { EngineError } from '../../engine/engineErrors';
import { useKuraStore } from '../../store/useKuraStore';
import { EmptySceneOverlay } from '../viewport/EmptySceneOverlay';

const original = useKuraStore.getState().createPrimitive;

beforeEach(() => {
  useKuraStore.setState({ language: 'es', objects: [], toasts: [], engineReady: true } as never);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useKuraStore.setState({ createPrimitive: original } as never);
});

describe('Crear cubo de ejemplo rechazado', () => {
  it('el motor falla de verdad: un solo mensaje y el botón usable', async () => {
    vi.spyOn(engine, 'createPrimitiveMesh').mockRejectedValue(new EngineError('ENGINE_OUT_OF_MEMORY'));
    render(<EmptySceneOverlay />);
    const button = screen.getByRole('button', { name: 'Crear cubo de ejemplo' });
    fireEvent.click(button, { detail: 1 });
    await waitFor(() => expect(useKuraStore.getState().toasts.filter((x) => x.kind === 'error')).toHaveLength(1));
    expect(useKuraStore.getState().busyOperation).toBeNull();
    expect(useKuraStore.getState().objects).toEqual([]);
    expect(button.hasAttribute('disabled')).toBe(false);
  });

  it.each([undefined, null, {}, new Error('')])('un rechazo sin motivo (%s) da un mensaje legible', async (reason) => {
    useKuraStore.setState({ createPrimitive: vi.fn(() => Promise.reject(reason)) } as never);
    await useKuraStore.getState().createStarterCube();
    const [error] = useKuraStore.getState().toasts.filter((x) => x.kind === 'error');
    expect(error.text).toBe('Error: La operación no se completó y no dio un motivo.');
  });

  it('avisa con el motivo y deja el botón usable', async () => {
    const createPrimitive = vi.fn(async () => {
      throw new EngineError('ENGINE_OUT_OF_MEMORY');
    });
    useKuraStore.setState({ createPrimitive } as never);
    render(<EmptySceneOverlay />);
    const button = screen.getByRole('button', { name: 'Crear cubo de ejemplo' });
    for (const times of [1, 2]) {
      await act(async () => {
        fireEvent.click(button, { detail: 1 });
        await new Promise((r) => setTimeout(r, 0));
      });
      expect(createPrimitive).toHaveBeenCalledTimes(times);
      expect(button.hasAttribute('disabled')).toBe(false);
      expect(button.getAttribute('aria-disabled')).not.toBe('true');
    }
    const errors = useKuraStore.getState().toasts.filter((x) => x.kind === 'error');
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].text).toMatch(/memoria/i);
    await expect(useKuraStore.getState().createStarterCube()).resolves.toBeUndefined();
  });
});
