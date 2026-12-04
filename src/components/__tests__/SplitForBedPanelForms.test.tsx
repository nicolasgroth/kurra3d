/**
 * @file src/components/__tests__/SplitForBedPanelForms.test.tsx
 * @description Panel «Dividir para imprimir» y las formas de los módulos: una forma de ejemplo (manifiesto y vista de
 * prueba, sin editar el panel) se calcula con la estrategia de su vista; apagar la forma elegida devuelve el plan a la
 * primera del selector; apagar «Cortes a mano» con el panel en «A mano» oculta su editor y vuelve al automático.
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

// Registro y vistas de la app más una forma de ejemplo, «example» (orden 40: tras la rejilla y la natural).
vi.mock('../../core/modules/registry', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../core/modules/registry')>();
  const example = {
    id: 'test.example-form', name: 'split.open', description: 'modules.split.description', version: '0.1.0',
    status: 'stable', defaultEnabled: true, requires: ['kura.split'],
    contributes: { splitForms: [{ id: 'example', label: 'split.strategy.natural', order: 40 }] },
  };
  return { ...real, MODULES: [...real.MODULES, example] };
});
vi.mock('../modules/moduleComponents', async (importOriginal) => {
  const real = await importOriginal<typeof import('../modules/moduleComponents')>();
  return {
    ...real,
    splitFormView: (id: string) => (id === 'example' ? { compute: { strategy: 'natural' } } : real.splitFormView(id)),
  };
});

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
  it('una forma de ejemplo se ofrece y se calcula con la estrategia de su vista, sin editar el panel', () => {
    render(<SplitForBedPanel open onClose={() => undefined} />);
    expect(Array.from(strategySelect().options).map((o) => o.value)).toEqual(['grid', 'example']);
    expect(lastOptions().strategy).toBe('grid');
    fireEvent.change(strategySelect(), { target: { value: 'example' } });
    expect(lastOptions().strategy).toBe('natural');
  });

  it('apagar la forma elegida devuelve el plan y el selector a la primera forma (la rejilla)', () => {
    act(() => setRequestedModule('kura.split-natural', true));
    render(<SplitForBedPanel open onClose={() => undefined} />);
    fireEvent.change(strategySelect(), { target: { value: 'natural' } });
    expect(lastOptions().strategy).toBe('natural');
    act(() => setRequestedModule('kura.split-natural', false));
    expect(lastOptions().strategy).toBe('grid');
    expect(strategySelect().value).toBe('grid');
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
