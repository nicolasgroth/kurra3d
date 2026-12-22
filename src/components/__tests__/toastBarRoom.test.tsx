/**
 * @file src/components/__tests__/toastBarRoom.test.tsx
 * @description La pila de avisos no tapa la barra flotante: conserva su lugar si no la toca, baja compacta hasta el
 * Consejo si ahí cabe y, si no, sube sobre la barra. Con la barra oculta o en Foco no se mueve.
 * @author Nicolás Groth <ngroth@gmail.com>
 * @organization ISGROTH — Innovación y Soluciones GROTH
 * @license AGPL-3.0-or-later
 */

import { afterEach, describe, expect, it } from 'vitest';
import { BAR_ROOM_GAP_PX, placeStackAroundBar } from '../useToastBarRoom';

const rect = (left: number, top: number, right: number, bottom: number) =>
  ({ left, top, right, bottom, width: right - left, height: bottom - top, x: left, y: top, toJSON: () => ({}) }) as DOMRect;

/** Medidas reales a 1280×720: visor de y 52 a 647, Consejo desde 526, pila a 148 px del fondo. */
function escena({ barTop, normal, compact, foco = false }: { barTop: number; normal: number; compact: number; foco?: boolean }) {
  document.body.innerHTML = `<div ${foco ? 'data-foco' : ''}><main class="kura-viewport-wrap"><div class="kura-hud-top-stack"></div>
    <div class="kura-floating-bar" data-placed="true" data-busy="false" data-offscreen="false"></div>
    <div class="kura-protip-wrap"></div><div class="kura-toast-stack"></div></main></div>`;
  const q = (s: string) => document.querySelector<HTMLElement>(s)!;
  const zone = q('.kura-viewport-wrap');
  const stack = q('.kura-toast-stack');
  const bar = q('.kura-floating-bar');
  zone.getBoundingClientRect = () => rect(344, 52, 984, 647);
  q('.kura-hud-top-stack').getBoundingClientRect = () => rect(356, 64, 972, 106);
  q('.kura-protip-wrap').getBoundingClientRect = () => rect(356, 526, 972, 560);
  bar.getBoundingClientRect = () => rect(559, barTop, 769, barTop + 40);
  stack.getBoundingClientRect = () => {
    const bottom = 647 - (parseFloat(stack.style.getPropertyValue('--kura-toast-bar-bottom')) || 148);
    return rect(356, bottom - (stack.dataset.barRoom ? compact : normal), 684, bottom);
  };
  return { zone, stack, bar };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('placeStackAroundBar', () => {
  it('sin tocar la barra conserva su lugar', () => {
    const { stack, zone } = escena({ barTop: 181, normal: 88, compact: 72 });
    placeStackAroundBar(stack, zone);
    expect(stack.dataset.barRoom).toBeUndefined();
  });

  it('dos avisos de una línea bajan compactos entre la barra y el Consejo', () => {
    const { stack, zone } = escena({ barTop: 400, normal: 88, compact: 72 });
    placeStackAroundBar(stack, zone);
    expect(stack.dataset.barRoom).toBe('low');
    expect(stack.getBoundingClientRect().bottom).toBe(526 - BAR_ROOM_GAP_PX);
    expect(stack.getBoundingClientRect().top).toBeGreaterThan(440);
  });

  it('si no caben abajo suben sobre la barra, y vuelven a su lugar cuando la barra se va', () => {
    const { stack, zone, bar } = escena({ barTop: 400, normal: 150, compact: 130 });
    placeStackAroundBar(stack, zone);
    expect(stack.dataset.barRoom).toBe('high');
    expect(stack.getBoundingClientRect().bottom).toBe(400 - BAR_ROOM_GAP_PX);
    bar.dataset.busy = 'true';
    placeStackAroundBar(stack, zone);
    expect(stack.dataset.barRoom).toBeUndefined();
    expect(stack.style.getPropertyValue('--kura-toast-bar-bottom')).toBe('');
  });

  it('sin sitio arriba ni abajo se queda abajo', () => {
    const { stack, zone } = escena({ barTop: 200, normal: 330, compact: 300 });
    placeStackAroundBar(stack, zone);
    expect(stack.dataset.barRoom).toBe('low');
  });

  it('en la disposición Foco no se mueve', () => {
    const { stack, zone } = escena({ barTop: 400, normal: 88, compact: 72, foco: true });
    placeStackAroundBar(stack, zone);
    expect(stack.dataset.barRoom).toBeUndefined();
  });
});
