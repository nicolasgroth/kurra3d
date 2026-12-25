/**
 * @file src/components/__tests__/ImageTo3DDefaults.test.tsx
 * @description «Imagen a 3D»: el cortador abre con base 2 mm y relieve 12 mm (los del motor), los demás modos con 1,2 y 3,2;
 * un campo tocado se conserva al cambiar de modo, cada campo por separado, y el doble clic usa el valor del modo activo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OPERATION_DEFAULTS } from '../../engine/operationLimits';
import { useKuraStore } from '../../store/useKuraStore';
import { reliefDefaultsFor } from '../dialogs/imageTo3DDefaults';
import { ImageTo3DModal } from '../dialogs/ImageTo3DModal';

afterEach(cleanup);
beforeEach(() => useKuraStore.setState({ language: 'es' } as never));

const field = (id: string) => document.getElementById(id) as HTMLInputElement;
const mode = (m: string) => fireEvent.change(document.getElementById('img-shape-mode')!, { target: { value: m } });
const type = (id: string, v: string) => {
  const input = field(id);
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: v } });
  fireEvent.blur(input);
};

describe('Imagen a 3D: base y relieve por modo', () => {
  it('el cortador usa los valores del motor y los demás los suyos', () => {
    expect(reliefDefaultsFor('cutter')).toEqual({ baseMm: OPERATION_DEFAULTS.imageCutter.baseMm, reliefMm: OPERATION_DEFAULTS.imageCutter.bladeMm });
    expect(OPERATION_DEFAULTS.imageCutter).toEqual({ baseMm: 2, bladeMm: 12 });
    for (const m of ['flat', 'cylindrical', 'silhouette'] as const) expect(reliefDefaultsFor(m)).toEqual({ baseMm: 1.2, reliefMm: 3.2 });
  });

  it('cada modo abre con los valores que usa el motor si no se los dan', () => {
    render(<ImageTo3DModal open onClose={() => {}} />);
    const shown = (id: string) => Number(field(id).value.replace(',', '.'));
    for (const m of ['flat', 'cylindrical', 'silhouette'] as const) {
      mode(m);
      expect({ baseMm: shown('img-base'), reliefMm: shown('img-relief') }, m).toEqual(OPERATION_DEFAULTS.imageRelief);
    }
  });

  it('cambiar de modo muestra los valores propios mientras no se tocó el campo', () => {
    render(<ImageTo3DModal open onClose={() => {}} />);
    expect(field('img-base').value).toMatch(/^1[.,]2$/);
    mode('cutter');
    expect(field('img-base').value).toBe('2');
    expect(field('img-relief').value).toBe('12');
    mode('flat');
    expect(field('img-base').value).toMatch(/^1[.,]2$/);
    expect(field('img-relief').value).toMatch(/^3[.,]2$/);
  });

  it('un campo tocado se conserva y el otro sigue al modo', () => {
    render(<ImageTo3DModal open onClose={() => {}} />);
    type('img-relief', '5');
    mode('cutter');
    expect(field('img-relief').value).toBe('5');
    expect(field('img-base').value).toBe('2');
  });

  it('escribir y cancelar con Escape no cuenta como tocado: el cortador sigue abriendo con los suyos', () => {
    render(<ImageTo3DModal open onClose={() => {}} />);
    const input = field('img-base');
    input.focus();
    fireEvent.change(input, { target: { value: '5' } });
    expect(field('img-base').value).toBe('5');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(field('img-base').value).toMatch(/^1[.,]2$/);
    input.blur();
    mode('cutter');
    expect(field('img-base').value).toBe('2');
  });
});
