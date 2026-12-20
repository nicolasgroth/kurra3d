/**
 * @file src/components/__tests__/helpTooltipEscape.test.tsx
 * @description QA28-5 (Historial): un tooltip cuyo control ya perdió el foco o el cursor (cierre pendiente) o que ya no
 * está en el documento se oculta sin consumir el Escape, que llega al menú o lista que lo necesita; un tooltip vigente
 * lo sigue consumiendo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useKuraStore } from '../../store/useKuraStore';
import { HelpTooltipLayer } from '../shell/HelpTooltipLayer';

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => useKuraStore.setState({ language: 'es' } as never));

const ui = (conBoton: boolean) => (
  <>
    <HelpTooltipLayer />
    {conBoton && <button type="button" data-help-note="Nota del botón" data-help-heading="Botón">Botón</button>}
    <ul role="listbox" aria-label="Lista" tabIndex={0}><li role="option" aria-selected="true">Uno</li></ul>
  </>
);
const mount = () => render(ui(true));
const tip = () => document.getElementById('kura-help-tooltip');
const escapeSeenByList = () => {
  const seen = vi.fn();
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') seen(); };
  document.addEventListener('keydown', onKey);
  const list = screen.getByRole('listbox');
  const ev = fireEvent.keyDown(list, { key: 'Escape' });
  document.removeEventListener('keydown', onKey);
  return { reached: seen.mock.calls.length === 1, notPrevented: ev };
};

async function showTooltip(button: HTMLElement) {
  fireEvent.pointerOver(button, { pointerType: 'mouse' });
  await act(async () => { await new Promise((r) => setTimeout(r, 450)); });
  expect(tip()).not.toBeNull();
}

describe('Escape y tooltip (QA28-5)', () => {
  it('con el cierre del tooltip pendiente (el control ya perdió el cursor) el Escape llega a la lista', async () => {
    mount();
    const button = screen.getByRole('button', { name: 'Botón' });
    await showTooltip(button);
    fireEvent.pointerOut(button, { pointerType: 'mouse', relatedTarget: document.body });
    // Menos de 120 ms después, el tooltip sigue «mostrado» pero ya no tiene dueño vigente.
    const r = escapeSeenByList();
    expect(r.reached).toBe(true);
    expect(r.notPrevented).toBe(true);
    expect(tip()).toBeNull();
  });

  it('con el control desmontado (p. ej. al cambiar de idioma) el Escape llega a la lista', async () => {
    const view = mount();
    const button = screen.getByRole('button', { name: 'Botón' });
    await showTooltip(button);
    view.rerender(ui(false));
    const r = escapeSeenByList();
    expect(r.reached).toBe(true);
    expect(r.notPrevented).toBe(true);
  });

  it('un tooltip vigente sigue consumiendo el Escape', async () => {
    mount();
    await showTooltip(screen.getByRole('button', { name: 'Botón' }));
    const r = escapeSeenByList();
    expect(r.reached).toBe(false);
    expect(r.notPrevented).toBe(false);
    expect(tip()).toBeNull();
  });
});
