/**
 * @file src/components/modules/__tests__/splitForms.test.tsx
 * @description Selector de forma de Dividir armado desde el registro de módulos (criterios 3 y 5 del lote 3 de Dividir
 * por zonas): con los valores por defecto solo ofrece la rejilla; encender «Por las partes de la figura» la suma en su
 * orden; «Cortes a mano» nunca entra al selector (se elige en su grupo); y un manifiesto de ejemplo agrega una forma sin
 * editar el panel ni el selector.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { t } from '../../../i18n';
import { MODULES } from '../../../core/modules/registry';
import type { ModuleManifest } from '../../../core/modules/moduleTypes';
import { setRequestedModule } from '../../../store/modules/moduleStore';
import { SplitStrategyField } from '../../split/SplitStrategyField';
import { splitFormView } from '../moduleComponents';
import type { SplitFormViews } from '../splitForms';

const select = () => screen.getByLabelText(t('es', 'split.strategy')) as HTMLSelectElement;
const options = () => Array.from(select().options).map((o) => o.value);

afterEach(() => {
  act(() => {
    setRequestedModule('kura.split-natural', false);
    setRequestedModule('kura.split-manual', false);
    setRequestedModule('kura.split', true);
  });
});

describe('selector de forma desde el registro', () => {
  it('por defecto solo la rejilla, con su ayuda; las formas experimentales no se ven', () => {
    render(<SplitStrategyField language="es" value="grid" onChange={() => undefined} plan={null} />);
    expect(options()).toEqual(['grid']);
    expect(screen.getByText(t('es', 'split.strategy.gridHelp'))).toBeTruthy();
    expect(screen.queryByText(t('es', 'split.strategy.natural'))).toBeNull();
  });

  it('encender «Por las partes de la figura» la suma tras la rejilla; «Cortes a mano» no entra al selector', () => {
    render(<SplitStrategyField language="es" value="grid" onChange={() => undefined} plan={null} />);
    act(() => {
      setRequestedModule('kura.split-natural', true);
      setRequestedModule('kura.split-manual', true);
    });
    expect(options()).toEqual(['grid', 'natural']);
  });

  it('si la forma elegida se apaga, el selector muestra la primera (la misma con la que calcula el panel)', () => {
    act(() => setRequestedModule('kura.split-natural', true));
    render(<SplitStrategyField language="es" value="natural" onChange={() => undefined} plan={null} />);
    expect(select().value).toBe('natural');
    expect(screen.getByText(t('es', 'split.strategy.naturalHelp'))).toBeTruthy();
    act(() => setRequestedModule('kura.split-natural', false));
    expect(options()).toEqual(['grid']);
    expect(select().value).toBe('grid');
    expect(screen.getByText(t('es', 'split.strategy.gridHelp'))).toBeTruthy();
  });

  it('apagar Dividir apaga sus formas por dependencia (`requires`) y el selector no se dibuja', () => {
    act(() => {
      setRequestedModule('kura.split-natural', true);
      setRequestedModule('kura.split', false);
    });
    const { container } = render(<SplitStrategyField language="es" value="grid" onChange={() => undefined} plan={null} />);
    expect(container.innerHTML).toBe('');
  });

  it('un manifiesto de ejemplo agrega una forma en su orden, sin editar el panel (criterio 5)', () => {
    const example: ModuleManifest = {
      id: 'test.example-form', name: 'split.open', description: 'modules.split.description', version: '0.1.0',
      status: 'stable', defaultEnabled: true, requires: ['kura.split'],
      contributes: { splitForms: [{ id: 'example', label: 'split.strategy.natural', order: 5 }] },
    };
    const views: SplitFormViews = (id) => (id === 'example' ? { compute: { strategy: 'natural' }, help: 'split.strategy.naturalHelp' } : splitFormView(id));
    render(<SplitStrategyField language="es" value="grid" onChange={() => undefined} plan={null} modules={[...MODULES, example]} views={views} />);
    expect(options()).toEqual(['example', 'grid']);
  });

  it('una forma sin vista no se sabe calcular: no se ofrece', () => {
    const loose: ModuleManifest = {
      id: 'test.loose-form', name: 'split.open', description: 'modules.split.description', version: '0.1.0',
      status: 'stable', defaultEnabled: true, requires: ['kura.split'],
      contributes: { splitForms: [{ id: 'loose', label: 'split.strategy.natural', order: 5 }] },
    };
    render(<SplitStrategyField language="es" value="grid" onChange={() => undefined} plan={null} modules={[...MODULES, loose]} />);
    expect(options()).toEqual(['grid']);
  });
});
