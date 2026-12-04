/**
 * @file src/components/__tests__/SplitForBedPanelForms.test.tsx
 * @description Panel «Dividir para imprimir» y las formas de los módulos, con el registro real: la forma elegida se calcula
 * con la estrategia de su vista; si su módulo se apaga, el plan y el selector pasan a la primera forma y esa queda
 * elegida (volver a encender el módulo no cambia el plan solo); apagar «Cortes a mano» con el panel en «A mano» oculta su
 * editor y vuelve al automático. La forma de ejemplo sin editar el panel la prueba `modules/__tests__/splitForms.test.tsx`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { setRequestedModule } from '../../store/modules/moduleStore';
import { fakeBox } from '../../test/fakeObjects';
import { SplitForBedPanel } from '../split/SplitForBedPanel';

const request = vi.fn();
const lastOptions = () => request.mock.calls.at(-1)![2] as { strategy: string; manualCuts?: unknown };
const strategySelect = () => screen.getByLabelText(t('es', 'split.strategy')) as HTMLSelectElement;
const manualRadio = () => screen.queryByRole('radio', { name: t('es', 'split.mode.manual'), hidden: true });

beforeEach(() => {
  request.mockReset();
  useKuraStore.setState({
    language: 'es',
    objects: [fakeBox('a', 'Bloque', 1000)],
    selectedIds: ['a'],
    customBedDimensions: { width: 256, depth: 256, height: 256 },
    requestSplitPlan: request,
    busyOperation: null,
  } as never);
});

afterEach(() => {
  act(() => {
    setRequestedModule('kura.split-natural', false);
    setRequestedModule('kura.split-manual', false);
  });
});

describe('panel Dividir: formas desde el registro', () => {
  it('apagar la forma elegida devuelve el plan y el selector a la rejilla, y volver a encenderla no cambia el plan solo', () => {
    act(() => setRequestedModule('kura.split-natural', true));
    render(<SplitForBedPanel open onClose={() => undefined} />);
    fireEvent.change(strategySelect(), { target: { value: 'natural' } });
    expect(lastOptions().strategy).toBe('natural');
    act(() => setRequestedModule('kura.split-natural', false));
    expect(lastOptions().strategy).toBe('grid');
    expect(strategySelect().value).toBe('grid');
    act(() => setRequestedModule('kura.split-natural', true));
    expect(Array.from(strategySelect().options).map((o) => o.value)).toEqual(['grid', 'natural']);
    expect(strategySelect().value).toBe('grid');
    expect(lastOptions().strategy).toBe('grid');
  });

  it('apagar «Cortes a mano» con el panel en «A mano» oculta su editor y vuelve al automático', () => {
    act(() => setRequestedModule('kura.split-manual', true));
    render(<SplitForBedPanel open onClose={() => undefined} />);
    fireEvent.click(manualRadio()!);
    expect(manualRadio()).toHaveProperty('checked', true);
    // En «A mano» el selector «Cómo cortar» no se muestra.
    expect(screen.queryByLabelText(t('es', 'split.strategy'))).toBeNull();
    act(() => setRequestedModule('kura.split-manual', false));
    expect(manualRadio()).toBeNull();
    expect(strategySelect().value).toBe('grid');
    expect(lastOptions().manualCuts).toBeUndefined();
  });
});
