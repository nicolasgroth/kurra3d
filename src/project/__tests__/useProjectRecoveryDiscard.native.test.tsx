/**
 * @file src/project/__tests__/useProjectRecoveryDiscard.native.test.tsx
 * @description Descartar un borrador de recuperación en escritorio (entorno Tauri simulado) pregunta con el diálogo
 * propio (`askDecision`), igual que en la web, y no con el cuadro nativo `ask` del plugin: «Cancelar» lo conserva y
 * «Descartar» lo borra.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { settleDecision, useDecisionStore } from '../../utils/confirmDialog';
import { discardRecoveryDraft, type RecoveryDraftInfo } from '../projectRecoveryStorage';
import { useProjectRecovery } from '../useProjectRecovery';

const drafts: RecoveryDraftInfo[] = [{ id: 'uno', name: 'Uno', updatedAt: 2, objectCount: 2 }];
const nativeAsk = vi.fn();

vi.mock('@tauri-apps/plugin-dialog', () => ({ ask: nativeAsk, confirm: nativeAsk, message: nativeAsk }));
vi.mock('../projectRecoveryStorage', () => ({
  listRecoveryDrafts: vi.fn(async () => drafts),
  discardRecoveryDraft: vi.fn(async () => true),
}));
vi.mock('../projectRecoveryAutosave', () => ({
  startProjectRecovery: () => ({ stop: () => undefined, flushNow: async () => undefined, checkpointSoon: () => undefined, discardOnClose: async () => undefined }),
}));

describe('descartar un borrador en escritorio', () => {
  beforeEach(() => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    useKuraStore.setState({ engineReady: true, language: 'es' });
    vi.mocked(discardRecoveryDraft).mockClear();
    nativeAsk.mockReset();
  });
  afterEach(() => {
    settleDecision('cancel');
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    cleanup();
  });

  it('usa el diálogo propio: Cancelar conserva y Descartar borra', async () => {
    const { result } = renderHook(() => useProjectRecovery());
    await waitFor(() => expect(result.current.drafts.map((d) => d.id)).toEqual(['uno']));

    act(() => result.current.discard(result.current.drafts[0]));
    await waitFor(() => expect(useDecisionStore.getState().request).not.toBeNull());
    expect(useDecisionStore.getState().request?.title).toBe(t('es', 'recovery.discard.title'));
    await act(async () => settleDecision('cancel'));
    expect(discardRecoveryDraft).not.toHaveBeenCalled();

    await waitFor(() => expect(result.current.busy).toBe(false));
    act(() => result.current.discard(result.current.drafts[0]));
    await waitFor(() => expect(useDecisionStore.getState().request).not.toBeNull());
    await act(async () => settleDecision('discard'));
    await waitFor(() => expect(discardRecoveryDraft).toHaveBeenCalledWith('uno', 2));
    expect(nativeAsk).not.toHaveBeenCalled();
  });
});
