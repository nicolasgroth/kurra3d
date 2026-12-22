/**
 * @file src/components/__tests__/paletaDisposicion.test.tsx
 * @description Paleta «Disposición y piezas»: las cinco entradas «Disposición y piezas» en la paleta (texto en varios idiomas, destino
 * de Foco/Clásico, búsqueda por «disposición», ejecución) y su grupo en la lista de Atajos; F8 despacha el cambio.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { useFocoLayout } from '../../store/focoLayout';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import { CommandPalette } from '../CommandPalette';
import { ShortcutsModal } from '../dialogs/ShortcutsModal';
import { dispatchShortcut } from '../shell/dispatchShortcut';
import { scenePaletteItems } from '../scenePaletteItems';
import type { LanguageCode } from '../../types/kura';

const LANGS: LanguageCode[] = ['es', 'en', 'de', 'fr', 'hi', 'zh'];
const IDS = ['layout-toggle', 'scene-next-piece', 'scene-previous-piece', 'scene-toggle-list', 'scene-search'];

afterEach(() => {
  useFocoLayout.setState({ enabled: false });
  useKuraStore.setState({ commandPaletteOpen: false, objects: [], selectedIds: [] } as never);
});

describe('entradas de la paleta', () => {
  it('son cinco, con texto distinto de la clave en los 6 idiomas', () => {
    for (const lang of LANGS) {
      const items = scenePaletteItems(lang, 2);
      expect(items.map((i) => i.id)).toEqual(IDS);
      for (const i of items) {
        expect(i.label).not.toMatch(/^layoutPalette/);
        expect(i.keywords).not.toMatch(/layoutPalette/);
      }
    }
    expect(scenePaletteItems('es', 2).map((i) => i.label)).toEqual(['Cambiar de disposición (Clásico o Foco)', 'Pieza visible siguiente', 'Pieza visible anterior', 'Mostrar u ocultar la lista de piezas', 'Buscar en la escena (repetir: siguiente)']);
    expect(scenePaletteItems('en', 2)[1].label).toBe('Next visible part');
  });

  it('el cambio de disposición dice lo mismo en Clásico y en Foco (paridad de la paleta)', () => {
    expect(scenePaletteItems('es', 0)[0].label).toBe('Cambiar de disposición (Clásico o Foco)');
    useFocoLayout.setState({ enabled: true });
    expect(scenePaletteItems('es', 0)[0].label).toBe('Cambiar de disposición (Clásico o Foco)');
    useFocoLayout.setState({ enabled: false });
  });

  it('pieza siguiente/anterior quedan apagadas sin piezas', () => {
    const [, next, prev] = scenePaletteItems('es', 0);
    expect(next.unavailable).toBeTruthy();
    expect(prev.unavailable).toBeTruthy();
  });

  it('se encuentran buscando «disposición» y ejecutar cambia la disposición una vez', async () => {
    useKuraStore.setState({ commandPaletteOpen: true, language: 'es' } as never);
    render(<CommandPalette />);
    const input = screen.getByRole('combobox', { name: t('es', 'cmd.inputLabel') });
    const user = userEvent.setup();
    await user.type(input, 'disposición');
    const first = screen.getAllByRole('option')[0];
    expect(first.textContent).toContain('Cambiar de disposición');
    await user.keyboard('{Enter}');
    expect(useFocoLayout.getState().enabled).toBe(true);
  });

  it('Pieza siguiente cierra la paleta y selecciona la siguiente', async () => {
    const [a, b] = [fakeBox('a', 'A'), fakeBox('b', 'B')];
    useKuraStore.setState({ objects: [a, b], selectedIds: ['a'], lastPickedId: 'a', commandPaletteOpen: true, language: 'es' } as never);
    const [, next] = scenePaletteItems('es', 2);
    act(() => next.run());
    expect(useKuraStore.getState().commandPaletteOpen).toBe(false);
    expect(useKuraStore.getState().selectedIds).toEqual(['b']);
  });
});

describe('F8 despachado', () => {
  it('toggleLayout cambia la disposición sin tocar escena ni selección', () => {
    useKuraStore.setState({ objects: [fakeBox('a', 'A')], selectedIds: ['a'] } as never);
    dispatchShortcut({ type: 'toggleLayout' }, new KeyboardEvent('keydown', { key: 'F8' }), { revealRightSheet: vi.fn(), requestPrecision: vi.fn() });
    expect(useFocoLayout.getState().enabled).toBe(true);
    expect(useKuraStore.getState().objects).toHaveLength(1);
    expect(useKuraStore.getState().selectedIds).toEqual(['a']);
  });
});

describe('lista de Atajos', () => {
  it('agrupa F8, N, Mayús+N, O y F3 en «Disposición y piezas»', () => {
    useKuraStore.setState({ language: 'es' } as never);
    render(<ShortcutsModal open onClose={() => undefined} />);
    const title = screen.getByRole('heading', { name: 'Disposición y piezas' });
    const card = title.closest('section') as HTMLElement;
    const keys = Array.from(card.querySelectorAll('kbd')).map((k) => k.textContent);
    expect(keys).toEqual(['F8', 'N', 'Shift+N', 'O', 'F3']);
    expect(card.textContent).toContain('Pieza visible siguiente');
    expect(card.textContent).toContain('Pieza visible anterior');
    expect(card.textContent).toContain('Mostrar u ocultar la lista de piezas');
    // F8 dice lo mismo que la paleta y la nota de Mac va aparte.
    expect(card.textContent).toContain('Cambiar de disposición (Clásico o Foco)');
    expect(card.querySelector('[title="en Mac, F8 puede requerir Fn"]')).not.toBeNull();
  });
});
