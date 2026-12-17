/**
 * @file src/components/__tests__/ExportDialogPieces.test.tsx
 * @description Casilla «Exportar cada pieza como un objeto con sus partes» del diálogo de exportación (lote
 * feat/exportar-piezas-3mf, criterio 7): aparece marcada solo en 3MF y si lo exportado tiene piezas de dos o más partes
 * (no con una sola parte visible, no en STL); desmarcada, la petición lleva `piecesAsObjects: false`.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import type { SceneObject } from '../../types/kura';
import { ExportDialog, openExportDialog } from '../ExportDialog';

const LABEL = t('es', 'dialog.export.piecesAsObjects');

function openWith(objects: SceneObject[], format: 'stl' | '3mf', selectedIds: string[] = []) {
  const exportModel = vi.fn(async (_request: unknown) => true);
  useKuraStore.setState({ objects, selectedIds, plates: [], groups: [], language: 'es', exportModel } as never);
  openExportDialog(format, selectedIds.length ? 'selection' : 'scene');
  render(<ExportDialog open onClose={() => undefined} />);
  return exportModel;
}

/** Dos piezas de dos partes (a, b) y una suelta. */
const scene = (): SceneObject[] => [
  { ...fakeBox('a1', 'Base A'), pieceRef: 'a' },
  { ...fakeBox('a2', 'Logo A'), pieceRef: 'a' },
  { ...fakeBox('b1', 'Base B'), pieceRef: 'b' },
  { ...fakeBox('b2', 'Logo B'), pieceRef: 'b' },
  fakeBox('s', 'Suelta'),
];

describe('ExportDialog: cada pieza como un objeto con sus partes', () => {
  beforeEach(() => useKuraStore.setState({ activeDialog: null } as never));
  afterEach(cleanup);

  it('3MF con piezas de dos partes: la casilla aparece marcada y viaja en la petición', async () => {
    const exportModel = openWith(scene(), '3mf');
    const box = screen.getByRole('checkbox', { name: LABEL }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    expect(box.getAttribute('aria-describedby')).toBeTruthy();
    fireEvent.submit(document.querySelector('form')!);
    await vi.waitFor(() => expect(exportModel).toHaveBeenCalled());
    expect(exportModel.mock.calls[0][0]).toMatchObject({ format: '3mf', piecesAsObjects: true });
  });

  it('desmarcada, la petición lleva piecesAsObjects en falso', async () => {
    const exportModel = openWith(scene(), '3mf');
    fireEvent.click(screen.getByRole('checkbox', { name: LABEL }));
    fireEvent.submit(document.querySelector('form')!);
    await vi.waitFor(() => expect(exportModel).toHaveBeenCalled());
    expect(exportModel.mock.calls[0][0]).toMatchObject({ format: '3mf', piecesAsObjects: false });
  });

  it('sin piezas de dos o más partes en lo exportado, o fuera de 3MF, no aparece', () => {
    // Sin vínculos.
    openWith([fakeBox('x', 'X'), fakeBox('y', 'Y')], '3mf');
    expect(screen.queryByRole('checkbox', { name: LABEL })).toBeNull();
    cleanup();
    // Una sola parte visible de cada pieza.
    openWith(scene().map((o) => (o.name.startsWith('Logo') ? { ...o, visible: false } : o)), '3mf');
    expect(screen.queryByRole('checkbox', { name: LABEL })).toBeNull();
    cleanup();
    // Solo una parte de la pieza seleccionada.
    openWith(scene(), '3mf', ['a1', 's']);
    expect(screen.queryByRole('checkbox', { name: LABEL })).toBeNull();
    cleanup();
    // STL.
    openWith(scene(), 'stl');
    expect(screen.queryByRole('checkbox', { name: LABEL })).toBeNull();
  });

  it('sin la casilla, la petición no lleva piecesAsObjects (queda el valor por defecto)', async () => {
    const exportModel = openWith([fakeBox('x', 'X')], '3mf');
    fireEvent.submit(document.querySelector('form')!);
    await vi.waitFor(() => expect(exportModel).toHaveBeenCalled());
    expect(exportModel.mock.calls[0][0]).not.toHaveProperty('piecesAsObjects');
  });
});
