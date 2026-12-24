/**
 * @file src/components/__tests__/operationFailureMesh.test.tsx
 * @description Molde y Proyectar en superficie: el aviso de una operación que falló por la malla se va cuando esa malla
 * cambia (se reparó), vuelve si la reparación se deshace y sigue si la pieza solo cambia de nombre. En Corte por plano lo prueba PlaneCutConnectorCheck.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { setStoreEngineClient } from '../../store/storeContext';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import { stubEngineClient } from '../../test/stubEngineClient';
import { MoldModal } from '../dialogs/MoldModal';
import { SurfaceProjectModal } from '../dialogs/SurfaceProjectModal';

const MESSAGE = 'La malla no es válida: usa «Reparar malla».';
const original = useKuraStore.getState();
const failing = (result: unknown) => vi.fn(async () => {
  useKuraStore.setState({ lastOperationError: MESSAGE });
  return result;
});

beforeEach(() => {
  setStoreEngineClient(stubEngineClient(() => new Promise(() => undefined)));
  useKuraStore.setState({
    objects: [fakeBox('a', 'Cubo 1', 40)], selectedIds: ['a'],
    generateMoldForObject: failing([]), projectOnObjectSurface: failing(null),
  } as never);
});
afterEach(() => useKuraStore.setState({
  generateMoldForObject: original.generateMoldForObject, projectOnObjectSurface: original.projectOnObjectSurface, lastOperationError: null,
}));

it.each([
  ['Molde', MoldModal, 'dialog.mold.execute'],
  ['Proyectar en superficie', SurfaceProjectModal, 'dialog.project.execute'],
] as const)('%s: el aviso de la malla anterior se va al repararla y vuelve al deshacer', async (_name, Modal, execute) => {
  render(<Modal open onClose={() => undefined} />);
  fireEvent.click(screen.getByRole('button', { name: t('es', execute), hidden: true }));
  await waitFor(() => expect(screen.getByText(MESSAGE)).toBeTruthy());
  act(() => useKuraStore.setState((s) => ({ objects: s.objects.map((o) => ({ ...o, name: 'Otro' })) })));
  expect(screen.getByText(MESSAGE)).toBeTruthy();
  const broken = useKuraStore.getState().objects;
  const fixed = broken.map((o) => ({ ...o, mesh: { ...o.mesh } }));
  act(() => useKuraStore.setState({ objects: fixed }));
  expect(screen.queryByText(MESSAGE)).toBeNull();
  act(() => useKuraStore.setState({ objects: broken }));
  expect(screen.getByText(MESSAGE)).toBeTruthy();
  act(() => useKuraStore.setState({ objects: fixed }));
  expect(screen.queryByText(MESSAGE)).toBeNull();
});
