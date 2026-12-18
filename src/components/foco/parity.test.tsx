/**
 * @file src/components/foco/parity.test.tsx
 * @description Paridad de acceso y disponibilidad. El resultado geométrico se prueba en el módulo de cada acción.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useKuraStore } from '../../store/useKuraStore';
import { useFocoLayout } from '../../store/focoLayout';
import { fakeBox } from '../../test/fakeObjects';
import { CommandPalette } from '../CommandPalette';
import { t } from '../../i18n';
import { DesignSwitch, FocoUtilities } from './FocoControls';
import { FocoDock } from './FocoDock';
import { useFocoWorkspace } from './useFocoWorkspace';

const state = useKuraStore.getState;
function Panel() {
  const { fullInspector } = useFocoWorkspace();
  return <><FocoUtilities /><FocoDock hidden={fullInspector} /></>;
}

beforeEach(() => {
  useKuraStore.setState({
    objects: [fakeBox('a', 'A'), fakeBox('b', 'B')], selectedIds: ['a'], language: 'es',
    activeTool: 'select', transformFocus: null, activeDialog: null, activeAction: null,
    rightCollapsed: false, projectBusy: false, busyOperation: null, past: [], future: [],
  });
  useFocoLayout.setState({ enabled: true, inspector: false, scene: false });
});
afterEach(() => {
  act(() => useFocoLayout.setState({ enabled: false, inspector: false, scene: false }));
});

function catalogue() {
  return Array.from(document.querySelectorAll<HTMLElement>('[role="listbox"] [role="option"]'), el => ({
    text: el.textContent,
    disabled: el.getAttribute('aria-disabled'), reason: el.title,
  }));
}

describe('Acceso a comandos en Clásico y Foco', () => {
  it.each(['vacío', 'una pieza', 'bloqueada', 'múltiple', 'ocupado'])('iguala la paleta en estado %s', kind => {
    const empty = kind === 'vacío';
    const objects = empty ? [] : state().objects.map(o => ({ ...o, locked: kind === 'bloqueada' }));
    useKuraStore.setState({
      objects, selectedIds: empty ? [] : kind === 'múltiple' ? ['a', 'b'] : ['a'],
      commandPaletteOpen: true, busyOperation: kind === 'ocupado' ? 'boolean' : null,
    });
    useFocoLayout.setState({ enabled: false });
    const first = render(<CommandPalette />);
    const classic = catalogue();
    first.unmount();
    const toggle = render(<DesignSwitch />);
    fireEvent.click(screen.getByTestId('layout-switch'));
    expect(useFocoLayout.getState().enabled).toBe(true);
    toggle.unmount();
    useKuraStore.setState({ commandPaletteOpen: true });
    render(<CommandPalette />);
    const foco = catalogue();
    expect(foco).toEqual(classic);
    const cutName = t('es', 'inspector.op.planeCut');
    const required = [
      t('es', 'fileProject.open'), t('es', 'fileProject.save'), t('es', 'topbar.importModel'),
      t('es', 'topbar.exportStl'), t('es', 'cmd.export.3mfModal'), t('es', 'topbar.importSvg'),
      t('es', 'sidebar.primitive.box'), t('es', 'cmd.pro.mirrorX'), cutName,
    ];
    for (const label of required) {
      expect(foco.some(item => item.text?.includes(label)), label).toBe(true);
    }
    const cut = screen.getByText(cutName).closest('[role="option"]')!;
    expect(cut).toBeTruthy();
    if (kind === 'una pieza' || kind === 'ocupado') {
      fireEvent.click(cut);
      expect(state().activeDialog).toBe(kind === 'ocupado' ? null : 'cut');
    }
  });

  it('pliega y reabre el inspector de varias piezas con el estado accesible correcto', () => {
    useKuraStore.setState({ selectedIds: ['a', 'b'] });
    render(<Panel />);
    const button = screen.getByLabelText('Inspector completo');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button);
    expect(state().rightCollapsed).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(button);
    expect(state().rightCollapsed).toBe(false);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    act(() => state().setSelection(['b']));
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  it('consultar el inspector completo conserva el borrador manual sin aplicarlo', () => {
    useKuraStore.setState({ transformFocus: 'translate', unitSystem: 'mm' });
    render(<Panel />);
    const auto = screen.getByLabelText('Aplicar automáticamente') as HTMLInputElement;
    if (auto.checked) fireEvent.click(auto);
    fireEvent.click(screen.getByLabelText('Aumentar Mover X'));
    const button = screen.getByLabelText('Inspector completo');
    fireEvent.click(button);
    expect(screen.getByTestId('foco-dock').hidden).toBe(true);
    fireEvent.click(button);
    expect(screen.getByTestId('foco-dock').hidden).toBe(false);
    expect((screen.getByLabelText('Mover X') as HTMLInputElement).value).toBe('1');
    expect(state().past).toHaveLength(0);
  });

  it('no pierde el lote al hacer clic en el fondo antes de volver a seleccionar', () => {
    useKuraStore.setState({ transformFocus: 'translate', unitSystem: 'mm' });
    render(<Panel />);
    const auto = screen.getByLabelText('Aplicar automáticamente') as HTMLInputElement;
    if (auto.checked) fireEvent.click(auto);
    fireEvent.click(screen.getByLabelText('Aumentar Mover X'));
    act(() => state().setSelection(['b']));
    fireEvent.click(screen.getByLabelText('Aumentar Mover X'));
    act(() => state().setSelection([]));
    expect(screen.getByTestId('foco-dock').hidden).toBe(true);
    act(() => state().setSelection(['a']));
    fireEvent.click(screen.getByRole('button', { name: /^Aplicar \(2\)/ }));
    expect(state().objects.map(o => o.position[0])).toEqual([1, 1]);
    expect(state().past).toHaveLength(1);
  });
});
