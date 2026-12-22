/**
 * @file src/components/__tests__/ExportDialogStart.test.tsx
 * @description Exportar desde el diálogo, ronda 2 del lote J: el diálogo se cierra al empezar para que el cuadro de avance (con su Cancelar y Esc) quede a la vista; Esc y Cancelar mientras se cierra cancelan la exportación en curso, y el foco vuelve al botón que abrió Exportar.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import { ExportDialog, openExportDialog } from '../ExportDialog';
import { takeProgressReturnFocus } from '../viewport/operationProgressFocus';

function Host({ exportModel }: { exportModel: () => Promise<boolean> }) {
  const [open, setOpen] = React.useState(true);
  useKuraStore.setState({ exportModel } as never);
  return <ExportDialog open={open} onClose={() => setOpen(false)} />;
}
import React from 'react';

describe('ExportDialog: se cierra al empezar a exportar', () => {
  beforeEach(() => useKuraStore.setState({ objects: [fakeBox('a', 'Pieza A')], selectedIds: [], plates: [], groups: [], language: 'es', activeDialog: null } as never));
  afterEach(cleanup);

  it('con una exportación en curso no se abre otro diálogo encima: avisa (doble Enter que cae en el botón de la barra)', () => {
    useKuraStore.setState({ toasts: [], backgroundProgress: { name: 'export', phase: 'export:build', startedAt: Date.now(), cancellable: true } } as never);
    openExportDialog();
    expect(useKuraStore.getState().activeDialog).toBe(null);
    expect(useKuraStore.getState().toasts.map((x) => x.text)).toContain(t('es', 'export.alreadyRunning'));
    useKuraStore.setState({ backgroundProgress: null } as never);
    openExportDialog();
    expect(useKuraStore.getState().activeDialog).toBe('export');
  });

  it('cierra el diálogo antes de que termine la exportación y anuncia el control al que vuelve el foco', async () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    openExportDialog('stl', 'scene');
    let finish: (ok: boolean) => void = () => undefined;
    const exportModel = vi.fn(() => new Promise<boolean>((r) => (finish = r)));
    render(<Host exportModel={exportModel} />);
    fireEvent.submit(document.querySelector('form')!);
    await vi.waitFor(() => expect(exportModel).toHaveBeenCalled());
    expect(document.querySelector('dialog')?.hasAttribute('open') ?? false).toBe(false);
    expect(takeProgressReturnFocus()).toBe(opener);
    await act(async () => finish(true));
    opener.remove();
  });

  it('Esc mientras el diálogo se cierra y la exportación sigue la cancela', async () => {
    openExportDialog('stl', 'scene');
    const cancel = vi.fn(() => true);
    useKuraStore.setState({ cancelBusyOperation: cancel } as never);
    let finish: (ok: boolean) => void = () => undefined;
    const exportModel = vi.fn(() => new Promise<boolean>((r) => (finish = r)));
    render(<Host exportModel={exportModel} />);
    fireEvent.submit(document.querySelector('form')!);
    await vi.waitFor(() => expect(exportModel).toHaveBeenCalled());
    await vi.waitFor(() => expect(cancel.mock.calls.length).toBe(0));
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(cancel).toHaveBeenCalledTimes(1);
    await act(async () => finish(false));
  });

  it('con el diálogo abierto, Cancelar solo lo cierra: no toca una exportación ajena', () => {
    openExportDialog('stl', 'scene');
    const cancel = vi.fn(() => true);
    useKuraStore.setState({ cancelBusyOperation: cancel } as never);
    render(<ExportDialog open onClose={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: t('es', 'dialog.cancel'), hidden: true }));
    expect(cancel).not.toHaveBeenCalled();
  });
});
