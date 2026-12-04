/**
 * @file src/components/modules/__tests__/splitAccessPoints.test.tsx
 * @description Accesos a «Dividir para imprimir» que salen del manifiesto de `kura.split`: una sola entrada en la paleta
 * (la de su acción, con su tecla y sus palabras de siempre) y la fila de Shift+C en la ayuda de atajos. Con el módulo
 * apagado, ninguno de los dos aparece.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { t } from '../../../i18n';
import { actionName } from '../../../store/actionLabels';
import { setModuleEnabled } from '../../../store/modules/moduleActions';
import { disabledModules } from '../../../store/modules/moduleStore';
import { useKuraStore } from '../../../store/useKuraStore';
import { actionPaletteItems } from '../../actionPaletteItems';
import { CommandPalette } from '../../CommandPalette';
import { actionShortcutRows } from '../ModuleViewControls';

afterEach(() => {
  cleanup();
  setModuleEnabled('kura.split', true);
});

const NAME = () => actionName('es', 'splitForBed');
const search = (text: string) => {
  useKuraStore.setState({ commandPaletteOpen: true, language: 'es' } as never);
  render(<CommandPalette />);
  fireEvent.change(screen.getByRole('combobox', { name: t('es', 'cmd.inputLabel') }), { target: { value: text } });
  return screen.queryAllByRole('option').map((o) => o.textContent ?? '');
};

describe('Dividir: accesos desde el manifiesto', () => {
  it('la paleta trae una sola entrada, la de la acción, con Shift+C y las palabras de siempre', () => {
    const item = actionPaletteItems('es', useKuraStore.getState(), []).find((i) => i.id === 'action-splitForBed');
    expect(item).toMatchObject({ label: NAME(), shortcut: 'Shift+C' });
    expect(item!.keywords).toContain('dividir imprimir cama piezas trozos grande split bed tiles print');
    expect(search('trozos').filter((o) => o.includes(NAME()))).toHaveLength(1);
  });

  it('la ayuda de atajos lista Shift+C con su texto de siempre; apagado, no', () => {
    expect(actionShortcutRows('es', disabledModules())).toEqual([{ keys: ['Shift+C'], label: t('es', 'split.open') }]);
    setModuleEnabled('kura.split', false);
    expect(actionShortcutRows('es', disabledModules())).toEqual([]);
    expect(actionPaletteItems('es', useKuraStore.getState(), []).some((i) => i.id === 'action-splitForBed')).toBe(false);
    expect(search('trozos').some((o) => o.includes(NAME()))).toBe(false);
  });
});
