/**
 * @file src/components/__tests__/SplitOverlays.test.tsx
 * @description El panel Dividir se abre y se cierra sin cambiar el orden de los hooks de `SplitOverlays`
 * (antes la lectura de módulos apagados quedaba detrás de un `&&` y React fallaba al abrirlo), y con el
 * módulo `kura.split` apagado no se abre aunque el diálogo activo sea el suyo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { setRequestedModule } from '../../store/modules/moduleStore';
import { fakeBox } from '../../test/fakeObjects';
import { SplitOverlays } from '../split/SplitOverlays';

const panelTitle = () => screen.queryByRole('heading', { name: t('es', 'split.title'), hidden: true });

beforeEach(() => {
  useKuraStore.setState({
    language: 'es',
    objects: [fakeBox('a', 'Tubería', 40)],
    selectedIds: ['a'],
    customBedDimensions: { width: 256, depth: 256, height: 256 },
    requestSplitPlan: vi.fn(),
    busyOperation: null,
    activeDialog: null,
    plates: [],
  } as never);
});

afterEach(() => setRequestedModule('kura.split', true));

describe('SplitOverlays', () => {
  it('abrir y cerrar el panel no rompe el orden de los hooks', () => {
    render(<SplitOverlays />);
    expect(panelTitle()).toBeNull();
    act(() => useKuraStore.setState({ activeDialog: 'splitForBed' } as never));
    expect(panelTitle()).not.toBeNull();
    act(() => useKuraStore.setState({ activeDialog: null } as never));
    expect(panelTitle()).toBeNull();
  });

  it('con Dividir apagado el panel no se abre', () => {
    setRequestedModule('kura.split', false);
    render(<SplitOverlays />);
    act(() => useKuraStore.setState({ activeDialog: 'splitForBed' } as never));
    expect(panelTitle()).toBeNull();
  });
});
