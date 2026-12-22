/**
 * @file src/components/__tests__/filamentSwatches.test.tsx
 * @description Leyenda de filamentos: dos colores con códigos distintos que reciben el mismo nombre comparten ficha,
 * pero la ficha muestra una muestra por cada código.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { fakeBox } from '../../test/fakeObjects';
import type { SceneObject } from '../../types/kura';
import { useKuraStore } from '../../store/useKuraStore';
import { colorName } from '../../utils/colorNames';
import { FilamentLegendCard } from '../inspector/FilamentLegendCard';

afterEach(cleanup);

describe('ficha de filamentos con el mismo nombre', () => {
  it('muestra una muestra por cada código del grupo', () => {
    // Los dos rojos se llaman igual (ver `colorNames.test`): una sola ficha con dos muestras.
    expect(colorName('es', '#ef4444')).toBe(colorName('es', '#ff0000'));
    const a = { ...fakeBox('a', 'A', 10), color: '#ef4444' } as SceneObject;
    const b = { ...fakeBox('b', 'B', 10), color: '#ff0000' } as SceneObject;
    useKuraStore.setState({ language: 'es', objects: [a, b], selectedIds: [] } as never);
    const { container } = render(<FilamentLegendCard />);
    const chips = container.querySelectorAll('.kura-filament-chip');
    expect(chips).toHaveLength(1);
    const dots = Array.from(chips[0].querySelectorAll<HTMLElement>('.kura-color-dot')).map((d) => d.dataset.hex);
    expect(dots).toEqual(['#ef4444', '#ff0000']);
    expect(screen.getByText(colorName('es', '#ef4444'))).toBeTruthy();
  });
});
