/**
 * @file src/components/__tests__/applyHolesButtons.test.tsx
 * @description Los botones de «Aplicar restas» (visor, Módulos, selección múltiple y resumen del proyecto) solo se muestran si en su alcance hay
 * restas y piezas que recortar: con dos sólidos elegidos nunca ofrecen «Aplicar 0 restas de la selección».
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import type { SceneObject } from '../../types/kura';
import { ProjectSummary } from '../contextPanel/ProjectSummary';
import { InspectorMulti } from '../inspector/InspectorMulti';
import { ModulesPanel } from '../inspector/ModulesPanel';
import { ViewportHudTop } from '../viewport/ViewportHudTop';

const negative = (id: string): SceneObject => ({ ...fakeBox(id, id, 10), role: 'negative' });
const select = (...selectedIds: string[]) => act(() => useKuraStore.setState({ selectedIds }));
const buttons = () => screen.queryAllByRole('button').filter((b) => /Aplicar .*(resta|hueco)/i.test(b.getAttribute('aria-label') ?? b.textContent ?? ''));

beforeEach(() => {
  useKuraStore.setState({
    language: 'es', objects: [fakeBox('a', 'A', 40), fakeBox('b', 'B', 40), negative('n')], selectedIds: [], toasts: [], busyOperation: null, activeTool: 'select',
  } as never);
});

describe('botones de aplicar restas', () => {
  it('visor: desaparece con dos sólidos elegidos y vuelve al incluir el negativo', () => {
    render(<ViewportHudTop />);
    expect(buttons()).toHaveLength(1);
    select('a', 'b');
    expect(buttons()).toHaveLength(0);
    select('a', 'n');
    expect(buttons().map((b) => b.getAttribute('aria-label'))).toEqual(['Aplicar 1 resta de la selección']);
  });

  it('selección múltiple: lo mismo en el inspector', () => {
    select('a', 'b');
    render(<InspectorMulti />);
    expect(buttons()).toHaveLength(0);
    select('a', 'n');
    expect(buttons()).toHaveLength(1);
  });

  it('Módulos: igual que el visor', () => {
    render(<ModulesPanel primary={useKuraStore.getState().objects[0]} ui={{ modularShape: 'box', setModularShape: () => undefined } as never} />);
    expect(buttons()).toHaveLength(1);
    select('a', 'b');
    expect(buttons()).toHaveLength(0);
  });

  it('resumen del proyecto: no lo ofrece si las piezas están bloqueadas', () => {
    render(<ProjectSummary />);
    expect(buttons()).toHaveLength(1);
    act(() => useKuraStore.setState((s) => ({ objects: s.objects.map((o) => (o.role === 'negative' ? o : { ...o, locked: true })) })));
    expect(buttons()).toHaveLength(0);
  });
});
