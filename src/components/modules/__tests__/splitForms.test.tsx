/**
 * @file src/components/modules/__tests__/splitForms.test.tsx
 * @description Formas de Dividir armadas desde el registro de módulos (criterios 3 y 5 del lote 3 de Dividir por zonas):
 * `splitFormEntries` (lo que el panel arma una sola vez) y el selector «Cómo cortar» que las recibe. Con los valores por
 * defecto solo está la rejilla; encender «Por las partes de la figura» la suma en su orden; «Cortes a mano» nunca entra
 * al selector (se elige en su grupo); apagar Dividir apaga sus formas por `requires`; un manifiesto de ejemplo agrega una
 * forma sin editar el panel ni el selector; una forma sin vista no se ofrece.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { t } from '../../../i18n';
import { MODULES } from '../../../core/modules/registry';
import type { ModuleManifest } from '../../../core/modules/moduleTypes';
import { disabledModules, setRequestedModule } from '../../../store/modules/moduleStore';
import { SplitStrategyField } from '../../split/SplitStrategyField';
import { splitFormView } from '../moduleComponents';
import { plannerStrategyOf, splitFormEntries, type SplitFormEntry, type SplitFormViews } from '../splitForms';

const select = () => screen.getByLabelText(t('es', 'split.strategy')) as HTMLSelectElement;
const options = () => Array.from(select().options).map((o) => o.value);
/** Formas activas como las arma el panel (registro de la app, o uno de ejemplo). */
const formsOf = (modules?: readonly ModuleManifest[], views: SplitFormViews = splitFormView) => splitFormEntries(disabledModules(), views, modules);
const ids = (forms: readonly SplitFormEntry[]) => forms.map((f) => f.form.id);

afterEach(() => {
  act(() => {
    setRequestedModule('kura.split-natural', false);
    setRequestedModule('kura.split-manual', false);
    setRequestedModule('kura.split', true);
  });
});

describe('formas de Dividir desde el registro', () => {
  it('por defecto solo la rejilla, con su ayuda; las formas experimentales no se ven', () => {
    expect(ids(formsOf())).toEqual(['grid']);
    render(<SplitStrategyField language="es" value="grid" onChange={() => undefined} plan={null} forms={formsOf()} />);
    expect(options()).toEqual(['grid']);
    expect(screen.getByText(t('es', 'split.strategy.gridHelp'))).toBeTruthy();
    expect(screen.queryByText(t('es', 'split.strategy.natural'))).toBeNull();
  });

  it('encender «Por las partes de la figura» la suma tras la rejilla; «Cortes a mano» no entra al selector', () => {
    act(() => {
      setRequestedModule('kura.split-natural', true);
      setRequestedModule('kura.split-manual', true);
    });
    expect(ids(formsOf())).toEqual(['grid', 'natural', 'manual']);
    render(<SplitStrategyField language="es" value="grid" onChange={() => undefined} plan={null} forms={formsOf()} />);
    expect(options()).toEqual(['grid', 'natural']);
  });

  it('si la forma elegida ya no está, el selector muestra la primera (la misma con la que calcula el panel)', () => {
    act(() => setRequestedModule('kura.split-natural', true));
    const { rerender } = render(<SplitStrategyField language="es" value="natural" onChange={() => undefined} plan={null} forms={formsOf()} />);
    expect(select().value).toBe('natural');
    expect(screen.getByText(t('es', 'split.strategy.naturalHelp'))).toBeTruthy();
    act(() => setRequestedModule('kura.split-natural', false));
    rerender(<SplitStrategyField language="es" value="natural" onChange={() => undefined} plan={null} forms={formsOf()} />);
    expect(options()).toEqual(['grid']);
    expect(select().value).toBe('grid');
    expect(screen.getByText(t('es', 'split.strategy.gridHelp'))).toBeTruthy();
  });

  it('apagar Dividir apaga sus formas por dependencia (`requires`) y el selector no se dibuja', () => {
    act(() => {
      setRequestedModule('kura.split-natural', true);
      setRequestedModule('kura.split', false);
    });
    expect(formsOf()).toEqual([]);
    const { container } = render(<SplitStrategyField language="es" value="grid" onChange={() => undefined} plan={null} forms={formsOf()} />);
    expect(container.innerHTML).toBe('');
  });

  it('un manifiesto de ejemplo agrega una forma en su orden, sin editar el panel ni el selector (criterio 5)', () => {
    const example: ModuleManifest = {
      id: 'test.example-form', name: 'split.open', description: 'modules.split.description', version: '0.1.0',
      status: 'stable', defaultEnabled: true, requires: ['kura.split'],
      contributes: { splitForms: [{ id: 'example', label: 'split.strategy.natural', order: 5 }] },
    };
    const views: SplitFormViews = (id) => (id === 'example' ? { compute: { strategy: 'natural' }, help: 'split.strategy.naturalHelp' } : splitFormView(id));
    const forms = formsOf([...MODULES, example], views);
    expect(ids(forms)).toEqual(['example', 'grid']);
    expect(plannerStrategyOf(forms, 'example')).toBe('natural');
    render(<SplitStrategyField language="es" value="grid" onChange={() => undefined} plan={null} forms={forms} />);
    expect(options()).toEqual(['example', 'grid']);
  });

  it('una forma sin vista no se sabe calcular: no se ofrece', () => {
    const loose: ModuleManifest = {
      id: 'test.loose-form', name: 'split.open', description: 'modules.split.description', version: '0.1.0',
      status: 'stable', defaultEnabled: true, requires: ['kura.split'],
      contributes: { splitForms: [{ id: 'loose', label: 'split.strategy.natural', order: 5 }] },
    };
    expect(ids(formsOf([...MODULES, loose]))).toEqual(['grid']);
  });
});
