/**
 * @file src/components/__tests__/plateDetails.test.tsx
 * @description Editor de placas, acceso por teclado, descripción accesible y edición de la placa implícita.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MAX_PLATE_DESCRIPTION } from '../../core/scene/plates';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import { PlateStrip } from '../plates/PlateStrip';

beforeEach(() => {
  useKuraStore.setState({
    language: 'es', layout: 'print', freeView: false, busyOperation: null, plateSolo: false,
    objects: [], groups: [], past: [], future: [], selectedIds: [], activePlateId: 'b',
    plates: [{ id: 'a', name: 'Base', origin: [0, 0] }, { id: 'b', name: 'Tapa', origin: [300, 0] }],
  });
});
afterEach(cleanup);

describe('datos de la placa', () => {
  it('edita la activa por teclado, conserva el número, anuncia la descripción y devuelve el foco', async () => {
    const user = userEvent.setup();
    render(<PlateStrip />);
    const trigger = screen.getByRole('button', { name: 'Editar nombre y descripción de P2 · Tapa' });
    trigger.focus();
    await user.keyboard('{Enter}');
    const name = screen.getByLabelText('Nombre de la placa');
    expect(document.activeElement).toBe(name);
    await user.clear(name);
    await user.type(name, 'base');
    expect(screen.getByRole('alert').textContent).toContain('base');
    const save = screen.getByTestId('plate-details-save') as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    await user.clear(name);
    expect(save.disabled).toBe(true);
    await user.type(name, 'Patas');
    const note = screen.getByLabelText('Descripción (opcional)') as HTMLTextAreaElement;
    expect(note.maxLength).toBe(MAX_PLATE_DESCRIPTION);
    await user.type(note, 'Azul{Enter}PETG');
    await user.click(save);
    await waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(useKuraStore.getState().past).toHaveLength(1);
    expect(useKuraStore.getState().plates[1]).toMatchObject({ name: 'Patas', description: 'Azul\nPETG' });
    const chip = screen.getByRole('button', { name: /^Patas:/, description: /^P2 Azul\s+PETG$/, pressed: true });
    expect(within(chip).getByText('P2')).toBeTruthy();
    expect(within(chip).getByText('Azul PETG')).toBeTruthy();
    expect(chip.title).toContain('Azul\nPETG');
    await user.click(trigger);
    await user.clear(screen.getByLabelText('Descripción (opcional)'));
    await user.click(screen.getByText('Cancelar'));
    expect(useKuraStore.getState().plates[1].description).toBe('Azul\nPETG');
    expect(useKuraStore.getState().past).toHaveLength(1);
  });

  it('con una sola placa, permite describirla sin crear una segunda', async () => {
    useKuraStore.setState({ plates: [], activePlateId: null, objects: [fakeBox('a', 'A')] });
    const user = userEvent.setup();
    render(<PlateStrip />);
    await user.click(screen.getByTestId('plate-details-open'));
    await user.type(screen.getByLabelText('Descripción (opcional)'), 'Borrador');
    await user.click(screen.getByTestId('plate-details-save'));
    expect(useKuraStore.getState().plates).toHaveLength(1);
    const trigger = screen.getByTestId('plate-details-open');
    expect(within(trigger).getByText('P1')).toBeTruthy();
    expect(within(trigger).getByText('Borrador')).toBeTruthy();
    expect(screen.getByTestId('plate-add-first')).toBeTruthy();
  });
});
