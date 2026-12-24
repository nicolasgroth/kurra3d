/**
 * @file src/components/__tests__/ExportDialogObjAxis.test.tsx
 * @description Diálogo de exportar en OBJ: el eje hacia arriba solo aparece con ese formato, parte en Z, llega a la
 * exportación (también con dos placas), se recuerda para la próxima vez y un valor guardado inválido vuelve a Z.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { STORAGE_OBJ_UP_AXIS_KEY } from '../../store/preferencesStorage';
import type { ExportFormat } from '../../store/modelIoActions';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import { ExportDialog, openExportDialog } from '../ExportDialog';

const radio = (axis: 'z' | 'y') => screen.getByRole('radio', { name: t('es', `dialog.export.objAxis.${axis}`) }) as HTMLInputElement;
const legend = () => screen.queryByRole('group', { name: t('es', 'dialog.export.objAxis.legend') });

function openWith(format: ExportFormat, plateRefs: string[] = []) {
  cleanup();
  const exportModel = vi.fn(async (_request: unknown) => true);
  const plates = plateRefs.map((id, i) => ({ id, name: `Placa ${i + 1}`, origin: [i * 300, 0] }));
  const objects = plateRefs.length ? plateRefs.map((plateRef, i) => ({ ...fakeBox(`o${i}`, `Pieza ${i}`), plateRef })) : [fakeBox('o', 'Pieza')];
  useKuraStore.setState({ objects, selectedIds: [], groups: [], plates, language: 'es', exportModel } as never);
  openExportDialog(format, 'scene');
  render(<ExportDialog open onClose={() => undefined} />);
  return exportModel;
}

async function submit(exportModel: ReturnType<typeof openWith>) {
  fireEvent.submit(document.querySelector('form')!);
  await vi.waitFor(() => expect(exportModel).toHaveBeenCalled());
  return exportModel.mock.calls[0][0] as Record<string, unknown>;
}

describe('ExportDialog: eje hacia arriba del OBJ', () => {
  beforeEach(() => {
    localStorage.clear();
    useKuraStore.setState({ activeDialog: null } as never);
  });

  it('solo aparece con OBJ, con Z elegido y una línea que explica cada opción', () => {
    openWith('stl');
    expect(legend()).toBeNull();
    fireEvent.click(document.querySelector('input[value="obj"]')!);
    expect(legend()).toBeTruthy();
    expect(radio('z').checked).toBe(true);
    for (const axis of ['z', 'y'] as const) {
      expect(document.getElementById(radio(axis).getAttribute('aria-describedby')!)?.textContent).toBe(t('es', `dialog.export.objAxis.${axis}.hint`));
    }
  });

  it('exporta con el eje elegido y lo recuerda la próxima vez; con otro formato no viaja', async () => {
    const first = openWith('obj');
    fireEvent.click(radio('y'));
    expect(await submit(first)).toMatchObject({ format: 'obj', objUpAxis: 'y' });
    const second = openWith('obj');
    expect(radio('y').checked).toBe(true);
    expect(await submit(second)).toMatchObject({ objUpAxis: 'y' });
    expect(await submit(openWith('stl'))).not.toHaveProperty('objUpAxis');
    expect(localStorage.getItem(STORAGE_OBJ_UP_AXIS_KEY)).toBe('y');
  });

  it('cerrar sin exportar no cambia lo recordado', () => {
    openWith('obj');
    fireEvent.click(radio('y'));
    openWith('obj');
    expect(radio('z').checked).toBe(true);
  });

  it('con piezas en dos placas también se elige y llega a la exportación', async () => {
    const exportModel = openWith('obj', ['p1', 'p2']);
    fireEvent.click(radio('y'));
    expect(await submit(exportModel)).toMatchObject({ format: 'obj', objUpAxis: 'y', plateMode: 'combined' });
  });

  it('un valor guardado que no existe vuelve a Z', () => {
    localStorage.setItem(STORAGE_OBJ_UP_AXIS_KEY, 'x');
    openWith('obj');
    expect(radio('z').checked).toBe(true);
  });
});
