/**
 * @file src/components/__tests__/repairNotOfferedAgain.test.tsx
 * @description Tras una reparación que no cerró la malla, nadie la vuelve a ofrecer para esa malla: ni el aviso flotante, ni
 * Mensajes, ni los paneles de Simplificar y el inspector; dicen que no se pudo y qué hacer. Con otra malla se ofrece de
 * nuevo. La reparación con el motor real está en `store/__tests__/repairLeftOpen.store.test.ts`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeObject } from '../../engine/__tests__/geometryTestUtils';
import { EngineError } from '../../engine/engineErrors';
import { t } from '../../i18n';
import { noteRepairFailure } from '../../store/repairLeftOpen';
import type { ToastAction } from '../../store/storeTypes';
import { indexObjects, toastActionBlock } from '../../store/toastActionState';
import { useKuraStore } from '../../store/useKuraStore';
import type { MeshData } from '../../types/kura';
import { MeshRepairSummary } from '../inspector/MeshRepairSummary';
import { MeshStatusStat } from '../inspector/MeshStatusStat';
import { SimplifySection } from '../inspector/SimplifySection';
import { ToastItem } from '../ToastItem';

const store = () => useKuraStore.getState();
const triangle = () => ({ positions: new Float32Array([0, 0, 0, 40, 0, 0, 40, 40, 0]), indices: new Uint32Array([0, 1, 2]), normals: new Float32Array(9) }) as MeshData;
const LEFT_OPEN = t('es', 'repair.leftOpen');
const REPAIR = { name: t('es', 'repair.action') };

/** Aviso de malla abierta como el de importar, con su acción. */
const openNotice = (ids: string[]) =>
  act(() => void store().addToast('t tiene la malla abierta', 'warning', { label: REPAIR.name, run: () => undefined, targetIds: ids, watch: 'mesh', repairs: true }, { objectIds: ids }));
const showToast = () => render(<ToastItem toast={store().toasts.find((x) => x.kind === 'warning')!} language="es" onDismiss={() => {}} />);
const toastAction = () => store().toastHistory.find((x) => x.kind === 'warning')!.actions![0] as ToastAction;
const piece = () => store().objects[0];
/** Lo que deja una reparación que no cierra: la malla anotada y el store de vuelta en reposo. */
const repairFails = () => act(() => {
  noteRepairFailure(piece().mesh, new EngineError('MESH_REPAIR_FAILED'));
  useKuraStore.setState({ busyOperation: null });
});

beforeEach(() => {
  useKuraStore.setState({ language: 'es', toasts: [], toastHistory: [], past: [], future: [], objects: [makeObject('t', triangle())], selectedIds: ['t'] } as never);
});
afterEach(cleanup);

describe('una reparación que no cerró la malla', () => {
  it('el aviso flotante deja de ofrecerla y dice qué hacer; Mensajes apaga su botón con el motivo', () => {
    openNotice(['t']);
    showToast();
    expect(screen.getByRole('button', REPAIR)).toBeTruthy();
    repairFails();
    // Sin volver a dibujar a mano: la reparación pudo lanzarse desde Corte, que no toca los avisos.
    expect(screen.queryByRole('button', REPAIR)).toBeNull();
    expect(screen.getByTestId('toast-repair-failed').textContent).toBe(LEFT_OPEN);
    // También si se pulsó en el propio aviso: no se aplicó, falló.
    const action = toastAction();
    for (const pressed of [false, true]) {
      expect(toastActionBlock(action, pressed, indexObjects(store().objects))).toBe('repairFailed');
    }
    act(() => useKuraStore.setState({ objects: [{ ...piece(), mesh: triangle() }] }));
    expect(toastActionBlock(action, true, indexObjects(store().objects)), 'con la malla ya cambiada').toBe('applied');
  });

  it('con otra malla en la pieza se vuelve a ofrecer', () => {
    repairFails();
    act(() => useKuraStore.setState({ objects: [{ ...piece(), mesh: triangle() }] }));
    openNotice(['t']);
    showToast();
    expect(screen.getByRole('button', REPAIR)).toBeTruthy();
    expect(screen.queryByTestId('toast-repair-failed')).toBeNull();
  });

  it('Simplificar y el inspector dicen que no se pudo, sin botón', async () => {
    const panels = () => (
      <>
        <SimplifySection primary={piece()} toleranceMm={0.1} setToleranceMm={() => undefined} invalid={{ track: () => () => undefined, blocked: false }} />
        <MeshStatusStat primary={piece()} />
        <MeshRepairSummary primary={piece()} />
      </>
    );
    await act(async () => void render(panels()));
    expect(screen.getAllByRole('button', REPAIR)).toHaveLength(3);
    repairFails();
    expect(screen.queryAllByRole('button', REPAIR)).toHaveLength(0);
    expect(screen.getByTestId('simplify-open-mesh-text').textContent).toBe(LEFT_OPEN);
    expect(screen.getByTestId('mesh-status-notes').textContent).toContain(LEFT_OPEN);
    expect(screen.getByTestId('mesh-repair-failed').textContent).toBe(LEFT_OPEN);
  });
});
