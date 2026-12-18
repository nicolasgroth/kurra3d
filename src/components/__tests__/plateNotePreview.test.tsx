/**
 * @file src/components/__tests__/plateNotePreview.test.tsx
 * @description Vista previa de la nota de placa en la capa de ayuda: muestra la nota completa y conserva el enlace
 * accesible (`aria-describedby`) al cerrar con Escape.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { HelpTooltipLayer } from '../shell/HelpTooltipLayer';

it('muestra la nota completa y conserva su enlace accesible al cerrar con Escape', async () => {
  const note = 'Detalle '.repeat(60).trim();
  render(<><HelpTooltipLayer />
    <button data-help-note={note} data-help-heading="Placa 1" aria-describedby="original">Base</button>
    <span id="original">{note}</span>
  </>);
  const button = screen.getByText('Base');
  fireEvent.pointerOver(button);
  expect((await screen.findByRole('tooltip')).textContent).toContain(note);
  expect(button.getAttribute('aria-describedby')).toBe('original');
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('tooltip')).toBeNull();
  expect(button.getAttribute('aria-describedby')).toBe('original');
});
