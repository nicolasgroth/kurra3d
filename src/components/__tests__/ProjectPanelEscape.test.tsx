/**
 * @file src/components/__tests__/ProjectPanelEscape.test.tsx
 * @description Esc del panel «Proyecto» fijado: lo cierra por la cadena común desde el panel o su botón, suelta el
 * pin, devuelve el foco al botón y respeta el plegado, los campos en edición y los niveles con prioridad.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { panelContextOf } from '../../store/panelContext';
import { useKuraStore } from '../../store/useKuraStore';
import { fakeBox } from '../../test/fakeObjects';
import { ContextPanel } from '../contextPanel/ContextPanel';
import type { InspectorLocalState } from '../inspector/inspectorTypes';
import { ProjectButton } from '../ProjectButton';

const state = useKuraStore.getState;
const trigger = () => document.querySelector<HTMLButtonElement>('.kura-project-trigger')!;
const heading = () => screen.getByRole('heading', { name: t('es', 'panel.project.title') });

function open(extra: Record<string, unknown> = {}) {
  useKuraStore.setState({
    language: 'es', objects: [fakeBox('a', 'Pieza A')], selectedIds: ['a'], activeAction: null, activeTool: 'select',
    activeDialog: null, groupContextId: null, rightCollapsed: false, projectPanelPin: null, projectInfo: {},
    projectBusy: false, ...extra,
  } as never);
  render(<><ProjectButton /><ContextPanel ui={{} as InspectorLocalState} /></>);
  act(() => state().showProjectPanel());
}

describe('Esc del panel «Proyecto»', () => {
  beforeEach(() => document.body.replaceChildren());

  it.each([['panel', heading], ['botón', trigger]])('desde el %s: lo cierra, suelta el pin y deja el foco en el botón', async (_name, origin) => {
    const user = userEvent.setup();
    const appKey = vi.fn();
    const onWindow = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) appKey(); };
    window.addEventListener('keydown', onWindow);
    open();
    act(() => origin().focus());
    await user.keyboard('{Escape}');
    window.removeEventListener('keydown', onWindow);
    expect(state().projectPanelPin).toBeNull();
    expect(panelContextOf(state()).kind).toBe('object');
    expect(state().selectedIds).toEqual(['a']);
    expect(state().rightCollapsed).toBe(false);
    expect(document.activeElement).toBe(trigger());
    expect(trigger().hasAttribute('data-kura-focus')).toBe(true);
    expect(appKey).not.toHaveBeenCalled();
  });

  it('si estaba plegado al abrirlo, vuelve a plegarse (aunque se pulse dos veces)', async () => {
    const user = userEvent.setup();
    open({ rightCollapsed: true });
    act(() => state().showProjectPanel());
    act(() => trigger().focus());
    await user.keyboard('{Escape}');
    expect(state().rightCollapsed).toBe(true);
    expect(document.activeElement).toBe(trigger());
  });

  it('con el foco fuera del panel y de su botón no hace nada', async () => {
    const user = userEvent.setup();
    open();
    act(() => (document.activeElement as HTMLElement | null)?.blur());
    await user.keyboard('{Escape}');
    expect(state().projectPanelPin).not.toBeNull();
  });

  it('un grupo o un diálogo abierto tienen prioridad', async () => {
    const user = userEvent.setup();
    open({ groupContextId: 'g' });
    act(() => trigger().focus());
    await user.keyboard('{Escape}');
    expect(state().projectPanelPin).not.toBeNull();
    act(() => useKuraStore.setState({ groupContextId: null }));
    const dialog = document.body.appendChild(document.createElement('dialog'));
    dialog.open = true;
    await user.keyboard('{Escape}');
    expect(state().projectPanelPin).not.toBeNull();
  });

  it('en «Notas» Esc cierra el panel y conserva lo escrito', async () => {
    const user = userEvent.setup();
    open({ projectInfo: { notes: 'Antes. ' } });
    const notes = screen.getByTestId('project-info-notes') as HTMLTextAreaElement;
    act(() => notes.focus());
    await user.keyboard('texto largo');
    await user.keyboard('{Escape}');
    expect(state().projectInfo.notes).toContain('texto largo');
    expect(state().projectPanelPin).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('en un campo de una línea el primer Esc revierte y el segundo cierra', async () => {
    const user = userEvent.setup();
    open({ projectInfo: { author: 'Ana' } });
    for (const [id, before] of [['project-info-author', 'Ana'], ['project-info-description', '']]) {
      const field = screen.getByTestId(id) as HTMLInputElement;
      act(() => field.focus());
      await user.keyboard('xy');
      await user.keyboard('{Escape}');
      expect(field.value).toBe(before);
      expect(document.activeElement).toBe(field);
      expect(state().projectPanelPin).not.toBeNull();
    }
    await user.keyboard('{Escape}');
    expect(state().projectPanelPin).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('en el nombre el primer Esc cancela la edición y el panel sigue', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', { name: t('es', 'r3a.name.edit') }));
    // jsdom no enfoca con `select()` (el navegador sí).
    act(() => screen.getByRole('textbox', { name: t('es', 'r3a.name.field') }).focus());
    await user.keyboard('zzz{Escape}');
    expect(screen.queryByRole('textbox', { name: t('es', 'r3a.name.field') })).toBeNull();
    expect(state().projectPanelPin).not.toBeNull();
  });
});
