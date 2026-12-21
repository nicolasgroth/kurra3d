/**
 * @file src/components/settings/__tests__/CancelConfirmSettings.test.tsx
 * @description Ajuste «Confirmar antes de cancelar una operación»: encendido por defecto, se apaga y se guarda como
 * preferencia de la app (localStorage), no en el proyecto.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from '../../../i18n';
import { STORAGE_CONFIRM_CANCEL_KEY, loadConfirmCancel } from '../../../store/cancelConfirmPreference';
import { useKuraStore } from '../../../store/useKuraStore';
import { CancelConfirmSettings } from '../CancelConfirmSettings';

beforeEach(() => {
  localStorage.removeItem(STORAGE_CONFIRM_CANCEL_KEY);
  useKuraStore.setState({ language: 'es' } as never);
});
afterEach(cleanup);

describe('CancelConfirmSettings', () => {
  it('nace encendido, se apaga y vuelve a encenderse guardando la preferencia', () => {
    render(<CancelConfirmSettings idPrefix="t" />);
    const box = screen.getByRole('checkbox', { name: t('es', 'settings.confirmCancel.label') }) as HTMLInputElement;
    expect(box.checked).toBe(true);
    expect(loadConfirmCancel()).toBe(true);
    fireEvent.click(box);
    expect(box.checked).toBe(false);
    expect(loadConfirmCancel()).toBe(false);
    fireEvent.click(box);
    expect(loadConfirmCancel()).toBe(true);
  });
});
