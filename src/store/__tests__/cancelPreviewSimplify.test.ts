/**
 * @file src/store/__tests__/cancelPreviewSimplify.test.ts
 * @description Esc y «Cancelar» cortan también la vista previa de Simplificar (tiene su propio trabajo, fuera de la
 * operación ocupada): `cancelBusyOperation` la cancela y la cadena de Esc la cuenta como cálculo en curso.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { describe, expect, it, vi } from 'vitest';
import { readEscapeContext } from '../escapeChain';
import { useKuraStore } from '../useKuraStore';

describe('cancelar la vista previa de Simplificar', () => {
  it('sin nada en curso no cancela; con la vista previa calculando la cancela y Esc la cuenta como operación', () => {
    const cancelPreview = vi.fn();
    useKuraStore.setState({ simplifyPreview: null, cancelSimplifyPreview: cancelPreview });
    expect(useKuraStore.getState().cancelBusyOperation()).toBe(false);
    expect(readEscapeContext().operation).toBe(false);

    useKuraStore.setState({ simplifyPreview: { objectId: 'a', status: 'computing', phase: null } as never });
    expect(readEscapeContext().operation).toBe(true);
    expect(useKuraStore.getState().cancelBusyOperation()).toBe(true);
    expect(cancelPreview).toHaveBeenCalledTimes(1);

    useKuraStore.setState({ simplifyPreview: { objectId: 'a', status: 'ready', phase: null } as never });
    expect(useKuraStore.getState().cancelBusyOperation()).toBe(false);
    expect(readEscapeContext().operation).toBe(false);
    useKuraStore.setState({ simplifyPreview: null });
  });
});
