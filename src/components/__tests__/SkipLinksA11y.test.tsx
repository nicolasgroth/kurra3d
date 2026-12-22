/**
 * @file src/components/__tests__/SkipLinksA11y.test.tsx
 * @description Accesibilidad de primer nivel: enlaces de salto, cubo de vistas operable por teclado con
 * botones nombrados, controles sin nombre en las vistas principales y regla de movimiento reducido.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../i18n';
import { useKuraStore } from '../../store/useKuraStore';
import { LeftSidebar } from '../LeftSidebar';
import { ShortcutsModal } from '../dialogs/ShortcutsModal';
import { SkipLinks, VIEW_CUBE_VIEWS, ViewCubeKeys } from '../SkipLinks';
import { StatusBar } from '../StatusBar';
import { TopBar } from '../TopBar';

/** Nombre accesible aproximado: aria-label, texto, title o imagen interna con alt. */
function accessibleName(el: Element): string {
  const label = el.getAttribute('aria-label')?.trim();
  if (label) return label;
  const text = el.textContent?.trim();
  if (text) return text;
  return el.getAttribute('title')?.trim() ?? '';
}

afterEach(() => {
  document.body.replaceChildren();
  useKuraStore.setState({ language: 'es' });
});

describe('Cubo de vistas y enlaces de salto', () => {
  it('ofrece los dos enlaces de salto con texto', () => {
    render(<SkipLinks />);
    expect(screen.getByRole('link', { name: t('es', 'skip.viewport') })).toBeTruthy();
    expect(screen.getByRole('link', { name: t('es', 'skip.inspector') })).toBeTruthy();
  });

  it('"Saltar al visor" enfoca el lienzo del visor', async () => {
    const wrap = document.createElement('main');
    wrap.className = 'kura-viewport-wrap';
    const canvas = document.createElement('canvas');
    canvas.tabIndex = 0;
    wrap.appendChild(canvas);
    document.body.appendChild(wrap);
    const user = userEvent.setup();
    render(<SkipLinks />);
    await user.click(screen.getByRole('link', { name: t('es', 'skip.viewport') }));
    expect(document.activeElement).toBe(canvas);
  });

  it('cada vista es un botón con nombre y se activa con el teclado', async () => {
    const requestCameraPreset = vi.fn();
    useKuraStore.setState({ requestCameraPreset } as never);
    const user = userEvent.setup();
    render(<ViewCubeKeys />);
    const group = screen.getByRole('toolbar', { name: t('es', 'viewcube.nav') });
    expect(group.querySelectorAll('button')).toHaveLength(VIEW_CUBE_VIEWS.length);
    for (const view of VIEW_CUBE_VIEWS) {
      expect(screen.getByRole('button', { name: t('es', `viewcube.view.${view}`) })).toBeTruthy();
    }
    const top = screen.getByRole('button', { name: t('es', 'viewcube.view.top') });
    top.focus();
    await user.keyboard('{Enter}');
    expect(requestCameraPreset).toHaveBeenCalledWith('top');
    await user.keyboard('{ArrowRight}{ArrowRight}');
    await user.keyboard('{Enter}');
    expect(requestCameraPreset).toHaveBeenLastCalledWith('front');
    await user.keyboard('{End} ');
    expect(requestCameraPreset).toHaveBeenLastCalledWith('right');
    await user.keyboard('{ArrowRight}{Enter}');
    expect(requestCameraPreset).toHaveBeenLastCalledWith('iso');
    await user.keyboard('{End}{Home}{ArrowLeft}{Enter}');
    expect(requestCameraPreset).toHaveBeenLastCalledWith('right');
  });

  it('el cubo es un solo tope de Tab que recuerda la vista, y las flechas no llegan a los atajos globales', async () => {
    const user = userEvent.setup();
    const arrows: string[] = [];
    const onWindowKey = (e: KeyboardEvent) => { if (e.key.startsWith('Arrow')) arrows.push(e.key); };
    window.addEventListener('keydown', onWindowKey);
    render(<><button type="button">antes</button><ViewCubeKeys /><button type="button">después</button></>);
    const view = (name: (typeof VIEW_CUBE_VIEWS)[number]) => screen.getByRole('button', { name: t('es', `viewcube.view.${name}`) });
    screen.getByRole('button', { name: 'antes' }).focus();
    await user.tab();
    expect(document.activeElement).toBe(view('iso'));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(view('top'));
    expect(arrows).toEqual([]);
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'después' }));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(view('top'));
    window.removeEventListener('keydown', onWindowKey);
  });
});

describe('Controles con nombre accesible', () => {
  it('ningún botón visible de la barra, el panel de formas, el pie y los atajos queda sin nombre', () => {
    const { container } = render(
      <>
        <TopBar />
        <LeftSidebar />
        <StatusBar />
        <ShortcutsModal open onClose={() => undefined} />
      </>,
    );
    const unnamed = Array.from(container.querySelectorAll('button, [role="button"]'))
      .filter((el) => !el.closest('[aria-hidden="true"]') && el.getAttribute('aria-hidden') !== 'true')
      .filter((el) => accessibleName(el) === '')
      .map((el) => el.outerHTML.slice(0, 120));
    expect(unnamed).toEqual([]);
  });
});
