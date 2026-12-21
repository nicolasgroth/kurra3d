/**
 * @file src/store/__tests__/cancelPrompt.test.tsx
 * @description «¿Cancelar <operación>?» (lote J): confirmar corta; «Seguir» y Esc no; si la operación termina sola o cambia
 * la pregunta se cierra sin aviso; con el ajuste apagado o el tramo de Cancelar apagado no hay pregunta; una segunda
 * petición con la pregunta abierta no abre otra.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { CANCEL_DECISION, settleDecision, useDecisionStore } from '../../utils/confirmDialog';
import { STORAGE_CONFIRM_CANCEL_KEY, saveConfirmCancel } from '../cancelConfirmPreference';
import { requestCancelBusyOperation } from '../cancelPrompt';
import { useKuraStore } from '../useKuraStore';

const running = (extra: Record<string, unknown> = {}) => ({ name: 'hollow', phase: null, startedAt: 1000, cancellable: true, ...extra });
const flush = () => new Promise((r) => setTimeout(r, 0));
let cancel: ReturnType<typeof vi.fn>;

beforeEach(() => {
  localStorage.removeItem(STORAGE_CONFIRM_CANCEL_KEY);
  cancel = vi.fn(() => true);
  useKuraStore.setState({ language: 'es', busyOperation: 'hollow', busyProgress: running(), backgroundProgress: null, cancelBusyOperation: cancel } as never);
});
afterEach(async () => {
  settleDecision(CANCEL_DECISION);
  await flush();
  useKuraStore.setState({ busyOperation: null, busyProgress: null, backgroundProgress: null } as never);
});

describe('requestCancelBusyOperation', () => {
  it('pregunta con el nombre de la operación y no corta mientras tanto', () => {
    expect(requestCancelBusyOperation()).toBe(true);
    const request = useDecisionStore.getState().request!;
    expect(request.title).toBe(t('es', 'progress.cancelAsk.title', { op: t('es', 'progress.op.hollow') }));
    expect(request.safeId).toBe('keep');
    expect(request.actions.map((a) => [a.id, a.tone])).toEqual([['confirm', 'danger'], ['keep', undefined]]);
    expect(cancel).not.toHaveBeenCalled();
  });

  it('confirmar corta una sola vez', async () => {
    requestCancelBusyOperation();
    settleDecision('confirm');
    await flush();
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('«Seguir» y Esc (cerrar el diálogo) no cancelan', async () => {
    requestCancelBusyOperation();
    settleDecision('keep');
    await flush();
    requestCancelBusyOperation();
    settleDecision(CANCEL_DECISION);
    await flush();
    expect(cancel).not.toHaveBeenCalled();
  });

  it('un segundo Esc o Cancelar con la pregunta abierta no abre otra ni cancela', async () => {
    requestCancelBusyOperation();
    const first = useDecisionStore.getState().request!;
    expect(requestCancelBusyOperation()).toBe(true);
    expect(useDecisionStore.getState().request).toBe(first);
    expect(cancel).not.toHaveBeenCalled();
  });

  it('si la operación termina sola la pregunta se cierra sin cancelar ni avisar', async () => {
    requestCancelBusyOperation();
    useKuraStore.setState({ busyOperation: null, busyProgress: null } as never);
    await flush();
    expect(useDecisionStore.getState().request).toBeNull();
    expect(cancel).not.toHaveBeenCalled();
  });

  it('si otra operación toma el cuadro la pregunta se cierra y confirmar tarde no corta la nueva', async () => {
    requestCancelBusyOperation();
    useKuraStore.setState({ busyOperation: 'smooth', busyProgress: running({ name: 'smooth', startedAt: 2000 }) } as never);
    await flush();
    expect(useDecisionStore.getState().request).toBeNull();
    expect(cancel).not.toHaveBeenCalled();
  });

  it('con el ajuste apagado corta directo, sin pregunta', () => {
    saveConfirmCancel(false);
    expect(requestCancelBusyOperation()).toBe(true);
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(useDecisionStore.getState().request).toBeNull();
  });

  it('en el tramo con Cancelar apagado no hay pregunta ni corte', () => {
    cancel.mockReturnValue(false);
    useKuraStore.setState({ busyProgress: running({ cancellable: false, cancelBlocked: 'progress.blocked.write' }) } as never);
    expect(requestCancelBusyOperation()).toBe(false);
    expect(useDecisionStore.getState().request).toBeNull();
  });

  it('un análisis en segundo plano también pregunta', async () => {
    useKuraStore.setState({ busyOperation: null, busyProgress: null, backgroundProgress: running({ name: 'fit_check' }) } as never);
    requestCancelBusyOperation();
    expect(useDecisionStore.getState().request?.title).toContain(t('es', 'progress.op.fit_check'));
    settleDecision('confirm');
    await flush();
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});
