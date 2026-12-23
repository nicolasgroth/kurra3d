/**
 * @file src/components/__tests__/toastModalPlacement.test.tsx
 * @description Lugar de la pila de avisos con un diálogo modal que ocupa toda la altura: un error o una advertencia se
 * pinta dentro del diálogo, justo sobre su pie (sin tapar sus botones), o al borde inferior si no tiene pie; un
 * informativo queda detrás del velo.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { placeWithModal } from '../toastModalPlacement';

const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;

function tallModal(withFooter: boolean): HTMLElement {
  const modal = document.createElement('div');
  // El diálogo ocupa casi toda la ventana (768 px de alto): no queda sitio ni arriba ni abajo para la pila.
  modal.getBoundingClientRect = () => rect(100, 4, 700, 760);
  if (withFooter) {
    const footer = document.createElement('div');
    footer.className = 'kura-dialog-footer';
    footer.getBoundingClientRect = () => rect(100, 700, 700, 64);
    modal.appendChild(footer);
  }
  document.body.appendChild(modal);
  return modal;
}

describe('pila de avisos con un diálogo sin sitio libre', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 768 });
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('un error va en el flujo del diálogo, sobre el pie y con el ancho del diálogo', () => {
    const modal = tallModal(true);
    const placed = placeWithModal(modal, { width: 380, height: 60 }, true);
    expect(placed.flow).toBe(true);
    expect(placed.maxWidth).toBe(668);
  });

  it('un informativo espera detrás del velo', () => {
    const modal = tallModal(true);
    expect(placeWithModal(modal, { width: 380, height: 60 }, false).above).toBe(false);
  });

  it.each([true, false])('un informativo con «Deshacer» vigente va en el hueco del diálogo, con pie o sin él (pie: %s)', (pie) => {
    const modal = tallModal(pie);
    modal.insertAdjacentHTML('beforeend', '<div data-toast-slot=""></div>');
    expect(placeWithModal(modal, { width: 380, height: 60 }, false, true).flow).toBe(true);
  });

  it('un error en un diálogo sin pie baja al borde inferior, sobre el velo, para que se pueda leer y cerrar', () => {
    const modal = tallModal(false);
    expect(placeWithModal(modal, { width: 380, height: 60 }, true)).toEqual({ above: true, left: 12, bottom: 8, maxWidth: 1000 });
  });
});
