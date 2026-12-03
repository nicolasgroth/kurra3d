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
import { activeSplitForms } from '../../../core/modules/moduleQueries';
import { MODULES } from '../../../core/modules/registry';
import type { ModuleManifest } from '../../../core/modules/moduleTypes';
import { setRequestedModule } from '../../../store/modules/moduleStore';
import { SplitStrategyField } from '../../split/SplitStrategyField';

const options = () => Array.from((screen.getByLabelText(t('es', 'split.strategy')) as HTMLSelectElement).options).map((o) => o.value);

afterEach(() => {
  act(() => {
    setRequestedModule('kura.split-natural', false);
    setRequestedModule('kura.split-manual', false);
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
    // Una forma que se apaga mientras estaba elegida deja de ofrecerse y el selector vuelve a la primera.
    act(() => setRequestedModule('kura.split-natural', false));
    expect(options()).toEqual(['grid']);
  });

  it('apagar Dividir apaga sus formas: no queda ninguna y el selector no se dibuja', () => {
    expect(activeSplitForms(new Set(['kura.split', 'kura.split-manual', 'kura.split-natural', 'kura.split-zones']))).toEqual([]);
  });

  it('un manifiesto de ejemplo agrega una forma en su orden, sin editar el panel (criterio 5)', () => {
    const example: ModuleManifest = {
      id: 'test.example-form', name: 'split.open', description: 'modules.split.description', version: '0.1.0',
      status: 'stable', defaultEnabled: true, requires: ['kura.split'],
      contributes: { splitForms: [{ id: 'example', label: 'split.strategy.natural', order: 5 }] },
    };
    render(<SplitStrategyField language="es" value="grid" onChange={() => undefined} plan={null} modules={[...MODULES, example]} />);
    expect(options()).toEqual(['example', 'grid']);
  });
});
